import "dotenv/config";
import { eq, sql, count } from "drizzle-orm";
import { getDb, closeDb, type Tx } from "./client";
import { approvalPolicies, automations, departments, mediaPoints, pipelineStages, rolePermissions, roles, services, settings, users } from "./schema";
import { DEFAULT_POINTS } from "../media/bookings";
import { ALL_PERMISSIONS, DEFAULT_DEPARTMENTS, DEFAULT_ROLES, PERMISSION_GRANTS } from "../auth/permissions";
import { syncOrganization } from "../agents/tasks";
import { DEFAULT_STAGES } from "../modules/crm";
import { DEFAULT_POLICIES } from "../modules/approvals";
import { AUTOMATION_DEFINITIONS } from "../automations/definitions";
import { createUser } from "../modules/users";
import { randomToken } from "../crypto";
import { createPasswordResetToken } from "../auth/session";

/**
 * Dados de referência do sistema (não são dados de negócio fictícios):
 * perfis, permissões, departamentos, etapas do funil, políticas de aprovação, automações
 * e os pacotes audiovisuais oficiais informados pela Bluemotion (sem preços).
 * Idempotente: pode ser executado várias vezes sem duplicar nem sobrescrever personalizações.
 */
export async function bootstrapReferenceData(tx: Tx) {
  for (const d of DEFAULT_DEPARTMENTS) await tx.insert(departments).values(d).onConflictDoNothing();

  for (const [key, def] of Object.entries(DEFAULT_ROLES)) {
    const [existing] = await tx.select().from(roles).where(eq(roles.key, key));
    if (!existing) {
      const [r] = await tx.insert(roles).values({ key, name: def.name, description: def.description }).returning();
      await tx.insert(rolePermissions).values(def.permissions.map((permission) => ({ roleId: r.id, permission })));
    } else if (key === "admin") {
      // O administrador sempre recebe permissões novas criadas em atualizações do sistema.
      await tx.insert(rolePermissions).values(ALL_PERMISSIONS.map((permission) => ({ roleId: existing.id, permission }))).onConflictDoNothing();
    }
  }

  const [{ n: stageCount }] = await tx.select({ n: count() }).from(pipelineStages);
  if (stageCount === 0) {
    await tx.insert(pipelineStages).values(DEFAULT_STAGES.map((s, i) => ({ key: s.key, name: s.name, kind: s.kind, defaultProbability: s.p, position: i + 1 })));
  }

  // Permissões criadas em versões novas: concedidas uma única vez aos perfis indicados (remoções posteriores são respeitadas).
  const [grantsRow] = await tx.select().from(settings).where(eq(settings.key, "bootstrap.permission_grants"));
  const applied = new Set<string>((grantsRow?.value as string[] | undefined) ?? []);
  for (const g of PERMISSION_GRANTS) {
    if (applied.has(g.id)) continue;
    for (const roleKey of g.roles) {
      const [r] = await tx.select().from(roles).where(eq(roles.key, roleKey));
      if (r) await tx.insert(rolePermissions).values(g.permissions.map((permission) => ({ roleId: r.id, permission }))).onConflictDoNothing();
    }
    applied.add(g.id);
  }
  await tx.insert(settings).values({ key: "bootstrap.permission_grants", value: [...applied] as never })
    .onConflictDoUpdate({ target: settings.key, set: { value: [...applied] as never, updatedAt: new Date() } });

  // Estrutura da empresa: departamentos (missão e área) e agentes, a partir do código.
  await syncOrganization(tx);

  for (const p of DEFAULT_POLICIES) await tx.insert(approvalPolicies).values(p).onConflictDoNothing();
  for (const a of AUTOMATION_DEFINITIONS) {
    await tx.insert(automations).values({ key: a.key, name: a.name, description: a.description, category: a.category, scheduleCron: a.scheduleCron, params: a.params, autonomyLevel: a.autonomyLevel })
      // Nome e descrição acompanham o código; horário, parâmetros e liga/desliga ajustados na tela ficam como estão.
      .onConflictDoUpdate({ target: automations.key, set: { name: a.name, description: a.description } });
  }

  // Pontos de mídia LED informados pelo proprietário (as telas e os preços são cadastrados por ele).
  for (const p of DEFAULT_POINTS) await tx.insert(mediaPoints).values({ ...p, applyShoppingRestriction: true }).onConflictDoNothing();

  // Pacotes audiovisuais oficiais (informados pela Bluemotion). Preços não são preenchidos.
  const packages = [
    { code: "AV-BLUE-START", name: "Blue Start", description: "Pacote de produção audiovisual — 4 horas de captação", unit: "pacote" },
    { code: "AV-BLUE-FLOW", name: "Blue Flow", description: "Pacote de produção audiovisual — 8 horas de captação", unit: "pacote" },
    { code: "AV-BLUE-MOTION", name: "Blue Motion", description: "Pacote de produção audiovisual — 2 diárias de 8 horas", unit: "pacote" },
  ];
  for (const p of packages) await tx.insert(services).values({ ...p, businessLine: "audiovisual" }).onConflictDoNothing();
}

async function main() {
  const db = getDb();
  await db.transaction(async (tx) => {
    await bootstrapReferenceData(tx);
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(users);
    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
    if (n === 0) {
      if (!email) { console.log("ℹ Nenhum usuário ainda. Defina BOOTSTRAP_ADMIN_EMAIL e BOOTSTRAP_ADMIN_NAME no .env e rode de novo."); return; }
      const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || `Bm-${randomToken(9)}9`;
      await createUser(tx, null, { email, name: process.env.BOOTSTRAP_ADMIN_NAME || "Administrador", roleKey: "admin", departmentSlug: "direcao", password });
      console.log(`✔ Administrador criado: ${email}`);
      if (!process.env.BOOTSTRAP_ADMIN_PASSWORD) console.log(`  Senha inicial (mostrada só agora — troque após entrar): ${password}`);
    } else if (process.env.BOOTSTRAP_RESET_LINK === "1") {
      // Acesso de emergência (o administrador esqueceu a senha e ninguém está logado para gerar o link):
      // cria um link de redefinição para o administrador (BOOTSTRAP_ADMIN_EMAIL, ou o primeiro administrador ativo)
      // e mostra no log deste deploy. O link vale 1 hora e serve uma vez; a senha nunca passa pelo log.
      // Depois de usar, desligue a variável (BOOTSTRAP_RESET_LINK=0): com ela ligada, cada deploy gera um link novo.
      const [adm] = email
        ? await tx.select({ id: users.id, email: users.email }).from(users).where(sql`lower(${users.email}) = lower(${email})`)
        : await tx.select({ id: users.id, email: users.email }).from(users).innerJoin(roles, eq(roles.id, users.roleId))
            .where(sql`${roles.key} = 'admin' and ${users.status} = 'active'`).orderBy(users.createdAt).limit(1);
      if (!adm) { console.log("✖ Link de redefinição: administrador não encontrado."); return; }
      const token = await createPasswordResetToken(tx, adm.id, null);
      const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
      console.log(`✔ Link de redefinição de senha para ${adm.email} (vale 1 hora, uso único): ${base}/redefinir-senha/${token}`);
    }
  });
  console.log("✔ Dados de referência conferidos");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(closeDb).catch(async (e) => { console.error("✖ Bootstrap falhou:", e); await closeDb(); process.exit(1); });
}
