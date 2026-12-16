import Link from "next/link";
import { Box, ShieldCheck } from "lucide-react";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { can } from "@/server/auth/rbac";
import { getCompanyState } from "@/server/agents/state";
import { listAgentTasks, pendingForUser } from "@/server/agents/tasks";
import { AREA_LABEL, type OrgArea } from "@/server/agents/org";
import { Badge, ButtonLink, EmptyState, Notice, PageHeader, Panel, Stat, cx } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { AGENT_STATE, CAPABILITY, TASK_STATUS, pct, usd } from "./labels";
import { AssignForm, type AssignableAgent } from "./AssignForm";
import { RunQueueButton } from "./RunQueueButton";

export const metadata = { title: "Agentes de IA" };
export const dynamic = "force-dynamic";

const AREAS: OrgArea[] = ["diretoria", "receita", "entrega", "financas", "suporte"];

export default async function CompanyPage() {
  const actor = await requirePage("company.view");
  const db = getDb();
  const [s, recent, pending] = await Promise.all([getCompanyState(db, actor), listAgentTasks(db, actor, { limit: 15 }), pendingForUser(db, actor)]);
  const deptName = new Map(s.departments.map((d) => [d.slug, d.name]));
  const assignable: AssignableAgent[] = s.agents.filter((a) => a.capability !== "planned" && a.enabled && a.state !== "paused")
    .map((a) => ({ key: a.key, label: `${a.name} — ${a.title}`, group: deptName.get(a.department) ?? a.department, limited: a.capability === "limited" }));
  const working = s.agents.filter((a) => a.capability !== "planned").length;
  const pendingCount = pending.approvals.length + pending.escalated.length + pending.human.length;
  const last = s.lastDispatch;

  return (
    <>
      <PageHeader title="Agentes de IA" subtitle="Departamentos, agentes e o trabalho deles. Tudo aqui é lido dos registros do sistema: estados, tarefas, custos e indicadores."
        actions={<>
          <ButtonLink href="/?sala=tecnologia" variant="secondary"><Box size={15} />Ver na sede</ButtonLink>
          <ButtonLink href="/empresa/autonomia" variant="secondary"><ShieldCheck size={15} />Matriz de autonomia</ButtonLink>
          {can(actor, "company.manage") && <RunQueueButton />}
        </>} />

      <div className="mb-5 space-y-2">
        {!s.ai.available && <Notice tone="pending">A IA não está configurada neste servidor ({s.ai.reason}). As tarefas ficam na fila, sem gastar tentativas, até a chave ser definida.</Notice>}
        {s.ai.paused && <Notice tone="rec">O Jarvis e os agentes estão <b>pausados</b> pelo interruptor geral (Configurações › Sistema).</Notice>}
        {s.agentsPaused && <Notice tone="pending">Os agentes autônomos estão <b>pausados</b>. A conversa com o Jarvis continua funcionando.</Notice>}
        <p className="text-[13px] text-ink-3">
          {last ? <>Última passagem do worker pela fila: {formatDateTime(last.at)}{last.skipped ? ` — não processou: ${last.skipped}` : ` — ${last.ran} tarefa(s) executada(s)`}.</>
            : <>O worker ainda não passou pela fila. Em produção ele roda como serviço separado (<code>npm run worker</code>), a cada minuto.</>}
        </p>
      </div>

      <Panel className="mb-6">
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-6">
          <Stat label="Agentes com ferramentas" value={`${working} de ${s.agents.length}`} note={`${s.agents.length - working} vagas planejadas`} />
          <Stat label="Na fila" value={s.queue.queued} note={`${s.queue.waiting_subtasks} aguardando subtarefas`} />
          <Stat label="Em execução" value={s.queue.running} />
          <Stat label="Dependem de você" value={pendingCount} tone={pendingCount ? "pending" : undefined} note="aprovações, escalonamentos, ações humanas" />
          <Stat label="Autonomia real (30 dias)" value={pct(s.totals.autonomyRate)} note={s.totals.done ? `${s.totals.autonomousDone} de ${s.totals.done} concluídas sem pessoa` : "nenhuma tarefa concluída ainda"} />
          <Stat label="Custo de IA dos agentes" value={usd(s.totals.costAutonomousUsd)} note={`taxa de sucesso: ${pct(s.totals.successRate)}`} />
        </div>
      </Panel>

      <div className="mb-8 grid gap-6 xl:grid-cols-[1fr_1fr]">
        <div className="space-y-6">
          <Panel title="Precisa de você" padded={false}>
            {pendingCount === 0 ? <p className="px-5 py-4 text-sm text-ink-2">Nada pendente com você agora.</p> : (
              <ul>
                {pending.approvals.map((a) => <li key={a.id} className="border-b border-line px-5 py-3 text-sm last:border-0"><Badge tone="pending">Aprovação</Badge> <Link className="font-medium hover:underline" href="/aprovacoes">{a.title}</Link> <span className="text-ink-3">· preparada por {a.agent}</span></li>)}
                {pending.escalated.map((t) => <li key={t.id} className="border-b border-line px-5 py-3 text-sm last:border-0"><Badge tone="rec">Escalada</Badge> <Link className="font-medium hover:underline" href={`/empresa/tarefas/${t.id}`}>#{t.number} {t.title}</Link> <span className="text-ink-3">· {t.agentName}</span></li>)}
                {pending.human.map((h) => <li key={h.id} className="border-b border-line px-5 py-3 text-sm last:border-0"><Badge>Ação humana</Badge> <Link className="font-medium hover:underline" href="/tarefas">{h.title}</Link>{h.dueDate && <span className="text-ink-3"> · prazo {formatDate(h.dueDate)}</span>}</li>)}
              </ul>
            )}
          </Panel>
          {can(actor, "company.assign") && (
            <Panel title="Atribuir tarefa">
              <AssignForm agents={assignable} />
            </Panel>
          )}
        </div>
        <Panel title="Tarefas recentes dos agentes" padded={false}>
          {recent.length === 0 ? <div className="p-5"><EmptyState title="Nenhuma tarefa ainda" description="Atribua uma tarefa aqui ou peça ao Jarvis, por exemplo: “Jarvis, precisamos aumentar o faturamento em 30%”." /></div> : (
            <ul>
              {recent.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-2.5 text-sm last:border-0">
                  <Link href={`/empresa/tarefas/${t.id}`} className="min-w-0 flex-1 font-medium hover:underline">{t.depth > 0 && <span className="text-ink-3">↳ </span>}#{t.number} {t.title}</Link>
                  <span className="text-[13px] text-ink-2">{t.agentName}</span>
                  <Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <h2 className="mb-3 text-lg font-semibold">Organograma</h2>
      <div className="space-y-6">
        {AREAS.map((area) => {
          const depts = s.departments.filter((d) => d.area === area);
          return (
            <section key={area}>
              <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">{AREA_LABEL[area]}</h3>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {depts.flatMap((d) => s.agents.filter((a) => a.department === d.slug).map((a) => {
                  const st = AGENT_STATE[a.state];
                  const cap = CAPABILITY[a.capability];
                  return (
                    <Link key={a.key} href={`/empresa/agentes/${a.key}`} data-agent={a.key}
                      className={cx("block rounded-[var(--radius-panel)] border bg-panel p-4 transition-colors hover:border-ink-3", a.capability === "planned" ? "border-dashed border-line-strong opacity-75" : "border-line")}>
                      <p className="text-xs text-ink-3">{d.name}</p>
                      <p className="mt-0.5 font-semibold">{a.name}</p>
                      <p className="text-[13px] text-ink-2">{a.title}</p>
                      <p className="mt-2 flex flex-wrap gap-1.5"><Badge tone={cap.tone}>{cap.label}</Badge>{a.capability !== "planned" && <Badge tone={st.tone}>{st.label}</Badge>}</p>
                      {a.currentTask && <p className="mt-2 text-[13px]">Agora: #{a.currentTask.number} {a.currentTask.title}</p>}
                      {a.capability === "planned" ? <p className="mt-2 text-[13px] text-ink-3">Depende de: {a.dependsOn}</p>
                        : a.metrics && <p className="mt-2 text-xs text-ink-3">30 dias: {a.metrics.done} concluída(s) · {a.metrics.failed} falha(s) · sucesso {pct(a.metrics.successRate)} · {usd(a.metrics.costUsd)}</p>}
                    </Link>
                  );
                }))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
