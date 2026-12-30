import Link from "next/link";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { can } from "@/server/auth/rbac";
import { KIND_LABEL, salesCounts, salesDesk, weekStart } from "@/server/sales/messages";
import { MAX_UNANSWERED } from "@/server/sales/rules";
import { outlookReady } from "@/server/sales/outlook";
import { Badge, EmptyState, Notice, PageHeader, Panel, Stat } from "@/components/ui";
import { SelectAction } from "@/components/forms";
import { formatDate, todayISO } from "@/lib/format";
import { AnsweredButton, PendingActions, PrepareNow, ReadyActions, ReplyButton } from "./Cards";
import { targetAction } from "./actions";

export const metadata = { title: "Vendas do dia" };
const CHANNEL = { email: "E-mail", site: "Página da empresa", telefone: "Telefone", sem_canal: "Sem canal" } as const;
const TARGETS = [0, 10, 20, 30, 40, 50];

type Row = Awaited<ReturnType<typeof salesDesk>>["pending"][number];

function Message({ r, children }: { r: Row; children: React.ReactNode }) {
  const { m } = r;
  return (
    <li>
      <Panel>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/comercial/${m.opportunityId}`} className="text-[16px] font-semibold hover:underline">{r.company}</Link>
          <Badge tone={m.kind === "resposta" ? "pending" : "motion"}>{KIND_LABEL[m.kind]}{m.step > 1 && ` · ${m.step}ª mensagem`}</Badge>
        </div>
        <p className="mt-0.5 text-[13px] text-ink-3">{[r.segment, r.city].filter(Boolean).join(" · ")}</p>
        {m.reason && <p className="mt-3 text-sm text-ink-2"><b className="font-semibold text-ink">Por que agora:</b> {m.reason}</p>}
        {r.note && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer font-semibold text-ink-2">Conferir o que se sabe da empresa</summary>
            <p className="mt-2 whitespace-pre-line break-words text-ink-2">{r.note}</p>
          </details>
        )}
        <div className="mt-4 rounded-[var(--radius-control)] bg-canvas/70 p-4 text-sm">
          <p className="break-words text-[13px] text-ink-3">{CHANNEL[m.channel]}{m.recipient && `: ${m.recipient}`}</p>
          {m.subject && <p className="mt-2 font-semibold">{m.subject}</p>}
          <p className="mt-2 whitespace-pre-line break-words leading-relaxed">{m.body}</p>
        </div>
        {m.error && m.status === "aprovada" && <p role="alert" className="mt-3 text-sm text-rec">O envio não saiu: {m.error}</p>}
        {children}
      </Panel>
    </li>
  );
}

export default async function SalesDay() {
  const actor = await requirePage("crm.view");
  const db = getDb();
  const today = todayISO();
  const [d, week, outlook] = await Promise.all([salesDesk(db, actor), salesCounts(db, weekStart(today), today), outlookReady(db, actor.userId!)]);
  const canApprove = can(actor, "approvals.decide");
  const editable = can(actor, "crm.edit");
  const limit = d.waiting.filter((r) => r.m.step >= MAX_UNANSWERED && (r.nextActionDate ?? "") <= today);
  const waiting = d.waiting.filter((r) => !limit.includes(r));

  return (
    <div className="space-y-8">
      <PageHeader title="Vendas do dia" subtitle="O agente escolhe as empresas e escreve. Você lê, ajusta e aprova uma a uma: nada sai sem a sua aprovação."
        actions={can(actor, "company.manage") && <PrepareNow />} />

      <Panel>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <Stat label="Para aprovar" value={d.pending.length} tone={d.pending.length ? "pending" : undefined} />
          <Stat label="Enviadas na semana" value={week.sent} />
          <Stat label="Respostas na semana" value={week.replies} tone={week.replies ? "done" : undefined} note={week.meetings ? `${week.meetings} reunião(ões)` : undefined} />
          <Stat label="Sem primeiro contato" value={d.stock} note={d.noChannel.length ? `prontas; ${d.noChannel.length} sem contato` : "empresas na fila"} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm text-ink-2">
          <span>Meta de primeiros contatos por semana:</span>
          {can(actor, "settings.manage")
            ? <SelectAction label="Meta de primeiros contatos por semana" value={String(d.target)} action={targetAction} options={[...new Set([...TARGETS, d.target])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: n ? String(n) : "Pausar" }))} />
            : <b className="tabular text-ink">{d.target}</b>}
        </div>
      </Panel>

      {d.stock < d.target && d.target > 0 && (
        <Notice tone="pending">A fila tem {d.stock} empresa(s) sem primeiro contato, menos do que a meta de uma semana. <Link href="/comercial/importar" className="font-semibold underline">Importe uma lista</Link> ou ligue a pesquisa web dos agentes em <Link href="/configuracoes/sistema" className="font-semibold underline">Sistema</Link>.</Notice>
      )}

      <section aria-labelledby="aprovar">
        <h2 id="aprovar" className="mb-3 text-lg font-semibold">Para aprovar ({d.pending.length})</h2>
        {d.pending.length === 0 ? <EmptyState title="Nenhuma mensagem espera aprovação" description="As mensagens do dia ficam prontas a partir das 8h, nos dias úteis." />
          : <ul className="space-y-4">{d.pending.map((r) => <Message key={r.m.id} r={r}>{editable && <PendingActions id={r.m.id} subject={r.m.subject} body={r.m.body} recipient={r.m.recipient} channel={r.m.channel} canApprove={canApprove} outlook={outlook && can(actor, "email.send")} />}</Message>)}</ul>}
      </section>

      {d.ready.length > 0 && (
        <section aria-labelledby="enviar">
          <h2 id="enviar" className="mb-1 text-lg font-semibold">Aprovadas, falta enviar ({d.ready.length})</h2>
          <p className="mb-3 text-sm text-ink-2">{outlook ? "Os e-mails saem pelo seu Outlook." : "Abra o e-mail ou a página, envie e toque em Já enviei. O retorno é agendado a partir daí."}</p>
          <ul className="space-y-4">{d.ready.map((r) => <Message key={r.m.id} r={r}>{editable && <ReadyActions id={r.m.id} subject={r.m.subject} body={r.m.body} recipient={r.m.recipient} channel={r.m.channel} status={r.m.status} outlook={outlook && can(actor, "email.send")} />}</Message>)}</ul>
        </section>
      )}

      {d.replied.length > 0 && (
        <section aria-labelledby="responderam">
          <h2 id="responderam" className="mb-3 text-lg font-semibold">Responderam ({d.replied.length})</h2>
          <ul className="space-y-4">{d.replied.map((r) => (
            <li key={r.m.id}><Panel>
              <Link href={`/comercial/${r.m.opportunityId}`} className="text-[16px] font-semibold hover:underline">{r.company}</Link>
              <p className="mt-0.5 text-[13px] text-ink-3">Respondeu em {formatDate(r.m.repliedAt)} · {r.stage}</p>
              {r.m.replyText && <p className="mt-3 whitespace-pre-line break-words rounded-[var(--radius-control)] bg-canvas/70 p-4 text-sm">{r.m.replyText}</p>}
              {editable && <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4"><AnsweredButton id={r.m.id} /><ReplyButton id={r.m.id} label="Classificar" text={r.m.replyText} today={today} /></div>}
            </Panel></li>
          ))}</ul>
        </section>
      )}

      {d.noChannel.length > 0 && (
        <section aria-labelledby="sem-contato">
          <h2 id="sem-contato" className="mb-1 text-lg font-semibold">Falta o contato ({d.noChannel.length})</h2>
          <p className="mb-3 text-sm text-ink-2">O agente só escreve quando há um e-mail, uma página ou um telefone da empresa no cadastro. Quem já foi cliente vem primeiro.</p>
          <Panel padded={false}><ul>{d.noChannel.map((c) => (
            <li key={c.companyId} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-0">
              <span className="min-w-0"><Link href={`/comercial/${c.opportunityId}`} className="block font-semibold hover:underline">{c.company}</Link>{c.client && <span className="text-[13px] text-ink-3">Já foi cliente</span>}</span>
              {can(actor, "clients.edit") && <Link href={`/clientes/${c.companyId}/editar`} className="text-sm font-semibold underline">Informar contato</Link>}
            </li>
          ))}</ul></Panel>
        </section>
      )}

      {limit.length > 0 && (
        <section aria-labelledby="decidir">
          <h2 id="decidir" className="mb-3 text-lg font-semibold">{MAX_UNANSWERED} mensagens sem resposta: decida ({limit.length})</h2>
          <Panel padded={false}><ul>{limit.map((r) => (
            <li key={r.m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-0">
              <span className="min-w-0"><Link href={`/comercial/${r.m.opportunityId}`} className="block font-semibold hover:underline">{r.company}</Link><span className="text-[13px] text-ink-3">Abra para encerrar, ou ligue para a empresa</span></span>
              {editable && <ReplyButton id={r.m.id} today={today} />}
            </li>
          ))}</ul></Panel>
        </section>
      )}

      {waiting.length > 0 && (
        <section aria-labelledby="esperando">
          <h2 id="esperando" className="mb-3 text-lg font-semibold">Esperando resposta ({waiting.length})</h2>
          <Panel padded={false}><ul>{waiting.map((r) => (
            <li key={r.m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-0">
              <span className="min-w-0"><Link href={`/comercial/${r.m.opportunityId}`} className="block font-semibold hover:underline">{r.company}</Link>
                <span className="text-[13px] text-ink-3">{KIND_LABEL[r.m.kind]} em {formatDate(r.m.sentAt)}{r.nextActionDate && ` · próximo passo em ${formatDate(r.nextActionDate)}`}</span></span>
              {editable && <ReplyButton id={r.m.id} today={today} />}
            </li>
          ))}</ul></Panel>
        </section>
      )}
    </div>
  );
}
