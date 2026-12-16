import Link from "next/link";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { getAgentTaskDetail, TERMINAL } from "@/server/agents/tasks";
import { Badge, KeyValues, Notice, Panel } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { RichText } from "@/components/RichText";
import { formatDate, formatDateTime } from "@/lib/format";
import { MESSAGE_KIND, ORIGIN, PRIORITY, TASK_STATUS, usd } from "../../labels";
import { cancelAgentTaskAction, requeueAgentTaskAction } from "../../actions";

export const metadata = { title: "Tarefa de agente" };
export const dynamic = "force-dynamic";

const TOOL_STATUS = { success: "done", error: "rec", denied: "rec", pending_approval: "pending", invalid: "rec" } as const;

export default async function AgentTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("company.view");
  const { id } = await params;
  const d = await getAgentTaskDetail(getDb(), actor, id);
  const t = d.t;
  const st = TASK_STATUS[t.status];
  const terminal = TERMINAL.includes(t.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-ink-3"><Link href="/empresa" className="hover:text-ink">Agentes de IA</Link> / Tarefa #{t.number}</p>
          <h1 className="mt-1 text-[26px] font-semibold leading-tight">{t.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2"><Badge tone={st.tone}>{st.label}</Badge><span className="text-sm text-ink-2">com <Link className="font-medium hover:underline" href={`/empresa/agentes/${d.agentKey}`}>{d.agentName}</Link> ({d.agentTitle})</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {d.canManage && !terminal && t.status !== "running" && <ActionButton variant="danger" confirm="Cancelar esta tarefa e as subtarefas abertas?" action={cancelAgentTaskAction.bind(null, t.id)}>Cancelar</ActionButton>}
          {d.canRequeue && ["failed", "escalated", "cancelled"].includes(t.status) && <ActionButton action={requeueAgentTaskAction.bind(null, t.id)}>Devolver à fila</ActionButton>}
        </div>
      </div>

      {t.status === "queued" && t.error && <Notice tone="pending">Aguardando nova tentativa ({formatDateTime(t.runAfter)}). Último erro: {t.error}</Notice>}
      {t.status === "failed" && <Notice tone="rec">Falhou após {t.attempts} tentativa(s): {t.error}</Notice>}
      {t.status === "waiting_approval" && <Notice tone="pending">Uma ação preparada nesta tarefa aguarda decisão na <Link className="font-semibold underline" href="/aprovacoes">central de aprovações</Link>. Nada foi executado ainda.</Notice>}
      {t.status === "escalated" && <Notice tone="pending">Escalada para {t.escalatedTo === "owner" ? "a pessoa que pediu" : t.escalatedTo}.</Notice>}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="Resultado">
          {t.result ? <RichText text={t.result} /> : <p className="text-sm text-ink-2">{terminal ? "Sem relatório." : "Ainda em andamento."}</p>}
        </Panel>
        <Panel title="Detalhes">
          <KeyValues items={[
            { label: "Mandante (permissões)", value: d.requesterName },
            { label: "Origem", value: `${ORIGIN[t.origin]}${t.requestedByAgentKey ? ` · ${t.requestedByAgentKey}` : ""}` },
            { label: "Prioridade", value: PRIORITY[t.priority] },
            { label: "Prazo", value: t.dueDate ? formatDate(t.dueDate) : "—" },
            { label: "Tentativas", value: `${t.attempts} de ${t.maxAttempts}` },
            { label: "Ferramentas usadas", value: t.steps },
            { label: "Intervenções humanas", value: t.humanInterventions },
            { label: "Custo de IA", value: `${usd(d.cost.usd)} · ${d.cost.calls} chamada(s)` },
            { label: "Criada", value: formatDateTime(t.createdAt) },
            { label: "Encerrada", value: t.finishedAt ? formatDateTime(t.finishedAt) : "—" },
            { label: "Tarefa de origem", value: t.parentTaskId ? <Link className="hover:underline" href={`/empresa/tarefas/${t.parentTaskId}`}>abrir</Link> : "—" },
            { label: "Nível de delegação", value: t.depth },
          ]} />
        </Panel>
      </div>

      <Panel title="Instruções"><p className="whitespace-pre-line text-sm">{t.instructions}</p></Panel>

      {d.children.length > 0 && (
        <Panel title={`Subtarefas (${d.children.length})`} padded={false}>
          <ul>{d.children.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 border-b border-line px-5 py-2.5 text-sm last:border-0">
              <Link href={`/empresa/tarefas/${c.id}`} className="min-w-0 flex-1 font-medium hover:underline">#{c.number} {c.title}</Link>
              <span className="text-[13px] text-ink-2">{c.agentName}</span>
              <Badge tone={TASK_STATUS[c.status].tone}>{TASK_STATUS[c.status].label}</Badge>
            </li>
          ))}</ul>
        </Panel>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Comunicação" padded={false}>
          <ul>{d.messages.map((m) => (
            <li key={m.id} className="border-b border-line px-5 py-3 text-sm last:border-0">
              <p className="text-xs text-ink-3">{formatDateTime(m.createdAt)} · {MESSAGE_KIND[m.kind]} · {m.fromAgentKey ?? m.userName ?? "sistema"}{m.toAgentKey ? ` → ${m.toAgentKey === "owner" ? "pessoa que pediu" : m.toAgentKey}` : ""}</p>
              <p className="mt-0.5 whitespace-pre-line">{m.body}</p>
            </li>
          ))}</ul>
        </Panel>
        <Panel title="Ferramentas executadas" padded={false}>
          {d.tools.length === 0 ? <p className="px-5 py-4 text-sm text-ink-2">Nenhuma.</p> : (
            <ul>{d.tools.map((x, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 border-b border-line px-5 py-2 text-sm last:border-0">
                <code className="min-w-0 flex-1 text-[13px]">{x.tool_name}</code>
                {x.error && <span className="text-xs text-rec">{x.error.slice(0, 120)}</span>}
                <Badge tone={TOOL_STATUS[x.status as keyof typeof TOOL_STATUS] ?? "neutral"}>{x.status}</Badge>
              </li>
            ))}</ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
