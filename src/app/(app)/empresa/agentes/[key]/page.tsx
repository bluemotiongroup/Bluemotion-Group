import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, or } from "drizzle-orm";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { agentMessages, agentTasks, toolAutonomy } from "@/server/db/schema";
import { can } from "@/server/auth/rbac";
import { getCompanyState } from "@/server/agents/state";
import { listAgentTasks } from "@/server/agents/tasks";
import { getAgent } from "@/server/ai/agents/definitions";
import { ensureToolsRegistered } from "@/server/ai/tools";
import { AUTONOMY_LABEL, defaultLevel, getTool, type AutonomyLevel } from "@/server/ai/tools/registry";
import { ORG_AGENT_TOOLS } from "@/server/ai/tools/org";
import { Badge, KeyValues, Notice, Panel, Stat } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { AGENT_STATE, CAPABILITY, MESSAGE_KIND, TASK_STATUS, pct, usd } from "../../labels";
import { AgentConfig } from "../../AgentConfig";
import { AssignForm } from "../../AssignForm";

export const metadata = { title: "Agente" };
export const dynamic = "force-dynamic";

export default async function AgentPage({ params }: { params: Promise<{ key: string }> }) {
  const actor = await requirePage("company.view");
  const { key } = await params;
  ensureToolsRegistered();
  const db = getDb();
  const s = await getCompanyState(db, actor);
  const a = s.agents.find((x) => x.key === key);
  const def = getAgent(key);
  if (!a || !def) notFound();
  const dept = s.departments.find((d) => d.slug === a.department);
  const superior = a.reportsTo ? s.agents.find((x) => x.key === a.reportsTo) : null;
  const team = s.agents.filter((x) => x.reportsTo === a.key);
  const [history, overrides, messages] = await Promise.all([
    listAgentTasks(db, actor, { agentKey: key, limit: 20 }),
    db.select().from(toolAutonomy),
    db.select({ m: agentMessages, taskNumber: agentTasks.number, taskId: agentTasks.id }).from(agentMessages).innerJoin(agentTasks, eq(agentTasks.id, agentMessages.taskId))
      .where(or(eq(agentMessages.fromAgentKey, key), eq(agentMessages.toAgentKey, key))).orderBy(desc(agentMessages.createdAt)).limit(15),
  ]);
  const levelOf = new Map(overrides.map((o) => [o.toolName, o.level as AutonomyLevel]));
  const tools = a.capability === "planned" ? [] : [...def.tools, ...ORG_AGENT_TOOLS].map((name) => {
    const t = getTool(name);
    const level = t ? levelOf.get(name) ?? defaultLevel(t) : null;
    return { name, level, description: t?.description.split(". ")[0] ?? "", needsApproval: level !== null && (level >= 3 || level > a.autonomyCeiling) };
  });
  const st = AGENT_STATE[a.state];
  const m = a.metrics;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-ink-3"><Link href="/empresa" className="hover:text-ink">Agentes de IA</Link> / {dept?.name}</p>
        <h1 className="mt-1 text-[26px] font-semibold leading-tight">{a.name}</h1>
        <p className="text-sm text-ink-2">{a.title}</p>
        <p className="mt-2 flex flex-wrap gap-1.5"><Badge tone={CAPABILITY[a.capability].tone}>{CAPABILITY[a.capability].label}</Badge>{a.capability !== "planned" && <Badge tone={st.tone}>{st.label}</Badge>}</p>
      </div>
      {a.capability === "planned" && <Notice tone="pending">Vaga planejada: este cargo ainda não tem ferramentas e não recebe tarefas. Depende de: {a.dependsOn}.</Notice>}
      {a.stateReason && a.capability !== "planned" && <Notice tone={a.state === "paused" || a.state === "error" ? "rec" : "pending"}>{a.stateReason}</Notice>}
      {a.capability !== "planned" && a.enabled && can(actor, "company.assign") && (
        <div id="atribuir" className="scroll-mt-24">
          <Panel title={`Atribuir tarefa a ${a.name}`}>
            <AssignForm agents={[{ key: a.key, label: `${a.name} — ${a.title}`, group: dept?.name ?? a.department, limited: a.capability === "limited" }]} defaultAgent={a.key} />
          </Panel>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Panel title="Cargo">
          <KeyValues items={[
            { label: "Departamento", value: dept ? `${dept.name} — ${dept.mission}` : a.department },
            { label: "Responde a", value: superior ? <Link className="hover:underline" href={`/empresa/agentes/${superior.key}`}>{superior.name} ({superior.title})</Link> : "Proprietário da empresa" },
            { label: "Tarefa atual", value: a.currentTask ? <Link className="hover:underline" href={`/empresa/tarefas/${a.currentTask.id}`}>#{a.currentTask.number} {a.currentTask.title}</Link> : "Nenhuma" },
            { label: "Última atividade", value: a.lastActiveAt ? formatDateTime(a.lastActiveAt) : "Ainda não trabalhou" },
            { label: "Teto de autonomia", value: AUTONOMY_LABEL[a.autonomyCeiling as AutonomyLevel] },
            { label: "Limitação conhecida", value: a.dependsOn ?? "Nenhuma" },
            { label: "Equipe direta", value: team.length ? team.map((x) => x.name).join(", ") : "—" },
            { label: "Versão das instruções", value: def.version },
          ]} />
          <h3 className="mt-5 text-[13px] font-semibold text-ink-3">Responsabilidades</h3>
          <ul className="mt-1 list-disc pl-5 text-sm">{a.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
          {can(actor, "company.manage") && <div className="mt-5 border-t border-line pt-4"><AgentConfig agentKey={a.key} ceiling={a.autonomyCeiling} enabled={a.enabled} planned={a.capability === "planned"} /></div>}
        </Panel>
        <Panel title="Indicadores (30 dias)">
          {m ? (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
              <Stat label="Concluídas" value={m.done} tone={m.done ? "done" : undefined} />
              <Stat label="Falhas" value={m.failed} tone={m.failed ? "rec" : undefined} />
              <Stat label="Escaladas" value={m.escalated} />
              <Stat label="Em aberto" value={m.open} />
              <Stat label="Intervenções humanas" value={m.interventions} />
              <Stat label="Taxa de sucesso" value={pct(m.successRate)} />
              <Stat label="Custo de IA" value={usd(m.costUsd)} note="conversas + tarefas" />
            </div>
          ) : <p className="text-sm text-ink-2">Sem registros.</p>}
        </Panel>
      </div>

      {tools.length > 0 && (
        <Panel title={`Ferramentas (${tools.length})`} padded={false}>
          <ul>
            {tools.map((t) => (
              <li key={t.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-2 text-sm last:border-0">
                <code className="w-56 shrink-0 text-[13px]">{t.name}</code>
                <span className="min-w-0 flex-1 text-[13px] text-ink-2">{t.description}</span>
                {t.level && <Badge tone={t.level >= 4 ? "rec" : t.needsApproval ? "pending" : "neutral"}>{t.level >= 4 ? "Nível 4 · nunca executa" : t.needsApproval ? `Nível ${t.level} · pede aprovação` : `Nível ${t.level} · executa`}</Badge>}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Histórico de tarefas" padded={false}>
          {history.length === 0 ? <p className="px-5 py-4 text-sm text-ink-2">Nenhuma tarefa.</p> : (
            <ul>{history.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 border-b border-line px-5 py-2.5 text-sm last:border-0">
                <Link href={`/empresa/tarefas/${t.id}`} className="min-w-0 flex-1 font-medium hover:underline">#{t.number} {t.title}</Link>
                <span className="text-xs text-ink-3">{formatDateTime(t.createdAt)}</span>
                <Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge>
              </li>
            ))}</ul>
          )}
        </Panel>
        <Panel title="Comunicação" padded={false}>
          {messages.length === 0 ? <p className="px-5 py-4 text-sm text-ink-2">Nenhuma mensagem.</p> : (
            <ul>{messages.map(({ m: msg, taskNumber, taskId }) => (
              <li key={msg.id} className="border-b border-line px-5 py-2.5 text-sm last:border-0">
                <p className="text-xs text-ink-3">{formatDateTime(msg.createdAt)} · {MESSAGE_KIND[msg.kind]} · {msg.fromAgentKey ?? "pessoa/sistema"} → {msg.toAgentKey ?? "registro"} · <Link className="hover:underline" href={`/empresa/tarefas/${taskId}`}>#{taskNumber}</Link></p>
                <p className="mt-0.5 line-clamp-3 whitespace-pre-line">{msg.body}</p>
              </li>
            ))}</ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
