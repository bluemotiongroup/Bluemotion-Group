import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { agentTasks, agents } from "@/server/db/schema";
import { getHeadquartersState } from "@/server/hq/state";
import { assignTask } from "@/server/agents/tasks";
import { LAST_DISPATCH_KEY } from "@/server/agents/runtime";
import { setSetting } from "@/server/modules/settings";
import { ZONES } from "@/lib/hq-layout";
import { makeUser } from "../helpers";

/**
 * SEDE DIGITAL (0.13.0): o estado da sede 3D sai dos registros reais. Cada sala tem painel com números do sistema,
 * os links levam a telas que existem, quem não pode ver valores não vê, e o "worker ativo" depende do último ciclo real.
 */
const db = () => getDb();

describe("Sede digital", () => {
  it("todas as 13 salas têm painel com dados reais e links para telas do sistema", async () => {
    const owner = await makeUser("direcao");
    const s = await getHeadquartersState(db(), owner);
    expect(Object.keys(s.panels).sort()).toEqual(ZONES.map((z) => z.key).sort());
    for (const z of ZONES) {
      const p = s.panels[z.key];
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.kpis.length).toBeGreaterThan(0);
      for (const l of p.links) expect(l.href.startsWith("/")).toBe(true);
    }
    expect(s.money).toBe(true);
    expect(s.agents).toHaveLength(23);
    expect(typeof s.integrations.ai).toBe("boolean");
    // Sem chave de IA no ambiente de teste: a sede registra a dependência em vez de fingir que a IA está ativa.
    expect(s.integrations.ai).toBe(false);
  });

  it("o estado e o histórico de cada agente vêm do banco", async () => {
    const owner = await makeUser("direcao");
    const { task } = await assignTask(db(), owner, { agentKey: "comercial", title: "Levantar oportunidades da sede", instructions: "Listar as oportunidades abertas para a sede digital." });
    await db().update(agentTasks).set({ status: "done", finishedAt: new Date() }).where(eq(agentTasks.id, task.id));
    await db().update(agents).set({ state: "error", stateReason: "Falha registrada no teste" }).where(eq(agents.key, "eventos"));
    try {
      const s = await getHeadquartersState(db(), owner);
      expect(s.history.comercial?.[0]).toMatchObject({ id: task.id, status: "done", title: "Levantar oportunidades da sede" });
      const ev = s.agents.find((a) => a.key === "eventos")!;
      expect(ev.state).toBe("error");
      expect(ev.stateReason).toBe("Falha registrada no teste");
      expect(s.history.juridico).toBeUndefined(); // vaga planejada não tem histórico inventado
    } finally {
      await db().update(agents).set({ state: "idle", stateReason: null }).where(eq(agents.key, "eventos"));
    }
  });

  it("quem não pode ver valores financeiros não recebe valores em reais nos painéis", async () => {
    const ops = await makeUser("operacoes");
    const s = await getHeadquartersState(db(), ops);
    expect(s.money).toBe(false);
    expect(JSON.stringify(s.panels)).not.toMatch(/R\$\s?\d/);
    expect(JSON.stringify(s.panels)).toContain("sem permissão");
  });

  it("os servidores só aparecem ativos quando o worker rodou nos últimos minutos", async () => {
    const owner = await makeUser("direcao");
    const admin = await makeUser("admin");
    await setSetting(db(), admin, LAST_DISPATCH_KEY, { at: new Date(Date.now() - 10 * 60_000).toISOString(), ran: 0, skipped: null });
    expect((await getHeadquartersState(db(), owner)).workerOk).toBe(false);
    await setSetting(db(), admin, LAST_DISPATCH_KEY, { at: new Date().toISOString(), ran: 1, skipped: null });
    expect((await getHeadquartersState(db(), owner)).workerOk).toBe(true);
  });
});
