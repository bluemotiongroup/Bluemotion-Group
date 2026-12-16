import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import type { DB } from "../db/client";
import { agentTasks, agents, automationRuns, projects, services, waContacts } from "../db/schema";
import { can, type Actor } from "../auth/rbac";
import { getCompanyState } from "../agents/state";
import { pendingForUser } from "../agents/tasks";
import { getDashboard } from "../modules/dashboard";
import { currentMonthSaoPaulo, getCommercialResults } from "../modules/commercial-results";
import { mediaOverview, salesStatus } from "../media/bookings";
import { asaasConfigured } from "../media/asaas";
import { missingWhatsAppVars, waProvider } from "../whatsapp/cloud";
import { monthSpendUsd } from "../ai/router";
import { formatBRL, todayISO } from "@/lib/format";
import type { ZoneKey } from "@/lib/hq-layout";

/**
 * Estado da Sede Digital: o estado real da empresa (agentes, tarefas, mensagens) e, para cada sala, o painel com
 * números reais do sistema. Cada número respeita as permissões de quem olha: sem permissão, o painel diz isso
 * em vez de mostrar o valor. Módulos que ainda não existem aparecem como dependência, nunca com número inventado.
 */

export type Tone = "ok" | "warn" | "bad" | "muted" | "brand";
export type Kpi = { label: string; value: string; tone?: Tone; hint?: string };
export type Panel = {
  title: string;
  kpis: Kpi[];
  bars?: { label: string; value: number }[];
  feed?: { text: string; tone?: Tone }[];
  note?: string;
  links: { label: string; href: string }[];
};

const n = (v: number) => new Intl.NumberFormat("pt-BR").format(v);
const usd = (v: number) => `US$ ${v.toFixed(2).replace(".", ",")}`;
const hidden: Kpi = { label: "Valores", value: "sem permissão", tone: "muted" };

/** Executa uma leitura opcional: se falhar (módulo indisponível, permissão), o painel mostra o aviso e a sede continua. */
async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try { return await fn(); } catch { return null; }
}

export async function getHeadquartersState(db: DB, actor: Actor) {
  const company = await getCompanyState(db, actor); // exige company.view
  const money = can(actor, "dashboard.view_financial");
  const month = currentMonthSaoPaulo();
  const since24h = new Date(Date.now() - 24 * 3600_000);

  const [dash, results, media, sales, wa, spend, autos, recent, pending, byLine, avPackages] = await Promise.all([
    can(actor, "dashboard.view") ? safe(() => getDashboard(db, actor, "30d")) : null,
    can(actor, "crm.view") ? safe(() => getCommercialResults(db, actor, month)) : null,
    can(actor, "media.view") ? safe(() => mediaOverview(db, actor)) : null,
    can(actor, "media.view") ? safe(() => salesStatus(db)) : null,
    can(actor, "whatsapp.view") ? safe(async () => {
      const [r] = await db.select({
        total: sql<number>`count(*)::int`,
        agente: sql<number>`count(*) filter (where ${waContacts.mode} = 'agente')::int`,
        humano: sql<number>`count(*) filter (where ${waContacts.mode} = 'humano')::int`,
        hoje: sql<number>`count(*) filter (where ${waContacts.lastInboundAt} >= ${new Date(`${todayISO()}T00:00:00-03:00`).toISOString()})::int`,
      }).from(waContacts);
      return r;
    }) : null,
    safe(() => monthSpendUsd()),
    can(actor, "automations.view") ? safe(async () => {
      const rows = await db.select({ status: automationRuns.status, n: sql<number>`count(*)::int` }).from(automationRuns)
        .where(gte(automationRuns.startedAt, since24h)).groupBy(automationRuns.status);
      return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Record<string, number>;
    }) : null,
    safe(() => db.select({ number: agentTasks.number, title: agentTasks.title, status: agentTasks.status, finishedAt: agentTasks.finishedAt, agentName: agents.name })
      .from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId))
      .where(inArray(agentTasks.status, ["done", "failed", "escalated"])).orderBy(desc(agentTasks.finishedAt)).limit(6)),
    safe(() => pendingForUser(db, actor)),
    can(actor, "projects.view") ? safe(async () => {
      const today = todayISO();
      const rows = await db.select({
        line: projects.businessLine,
        active: sql<number>`count(*) filter (where ${projects.status} in ('planning','active','on_hold'))::int`,
        late: sql<number>`count(*) filter (where ${projects.status} in ('planning','active','on_hold') and ${projects.dueDate} < ${today})::int`,
      }).from(projects).where(isNull(projects.deletedAt)).groupBy(projects.businessLine);
      return Object.fromEntries(rows.map((r) => [r.line, { active: r.active, late: r.late }])) as Record<string, { active: number; late: number }>;
    }) : null,
    safe(() => db.select({ name: services.name, description: services.description }).from(services).where(and(eq(services.businessLine, "audiovisual"), eq(services.isActive, true))).limit(4)),
  ]);

  const line = (k: string) => byLine?.[k] ?? { active: 0, late: 0 };
  const agentsIn = (depts: string[]) => company.agents.filter((a) => depts.includes(a.department));
  const working = (depts: string[]) => agentsIn(depts).filter((a) => a.state === "working").length;
  const tasksOf = (depts: string[]) => agentsIn(depts).reduce((s, a) => s + (a.metrics?.done ?? 0), 0);
  const pendingCount = pending ? pending.human.length + pending.escalated.length + pending.approvals.length : null;
  const budget = Number(process.env.AI_MONTHLY_BUDGET_USD ?? 150);
  const lastPass = company.lastDispatch?.at ? new Date(company.lastDispatch.at) : null;
  const workerOk = lastPass ? Date.now() - lastPass.getTime() < 3 * 60_000 : false;
  const msOk = Boolean(process.env.MS_TENANT_ID && process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET);
  const waOk = missingWhatsAppVars(waProvider()).length === 0;
  const asaasOk = asaasConfigured();
  const c = dash?.commercial ?? null;
  const f = dash?.financial ?? null;

  const panels: Record<ZoneKey, Panel> = {
    recepcao: {
      title: "Bluemotion · agora",
      kpis: [
        { label: "Agentes trabalhando", value: n(company.agents.filter((a) => a.state === "working").length), tone: company.agents.some((a) => a.state === "working") ? "ok" : "muted" },
        { label: "Tarefas na fila", value: n(company.queue.queued) },
        { label: "Oportunidades abertas", value: c ? n(c.openOpportunities) : "—", tone: "brand" },
        { label: "Projetos em andamento", value: dash?.operational ? n(dash.operational.activeProjects) : "—" },
      ],
      note: company.ai.available ? (company.ai.paused ? "Jarvis pausado pelo administrador" : "Jarvis e agentes ativos") : "IA não configurada no servidor",
      links: [{ label: "Visão geral", href: "/" }, { label: "Empresa", href: "/empresa" }],
    },
    diretoria: {
      title: "Centro de comando",
      kpis: [
        money && results ? { label: "Recebido no mês", value: formatBRL(results.received.valueCents ?? 0), tone: "ok", hint: `${results.received.n} recebimento(s) registrados` } : hidden,
        money && f ? { label: "Contratado (30 dias)", value: formatBRL(f.contractedCents), hint: `${f.contractedCount} proposta(s) aceitas` } : { label: "Contratado (30 dias)", value: "sem permissão", tone: "muted" },
        c ? { label: "Funil aberto", value: money && c.pipelineValueCents != null ? formatBRL(c.pipelineValueCents) : `${n(c.openOpportunities)} oport.`, hint: `${n(c.openOpportunities)} oportunidades` } : { label: "Funil", value: "—", tone: "muted" },
        { label: "Pendências suas", value: pendingCount == null ? "—" : n(pendingCount), tone: pendingCount ? "warn" : "ok" },
        { label: "Autonomia das IAs (30 dias)", value: company.totals.autonomyRate == null ? "sem dados" : `${Math.round(company.totals.autonomyRate * 100)}%` },
        { label: "Custo de IA no mês", value: spend == null ? "—" : `${usd(spend)} de ${usd(budget)}`, tone: spend != null && spend > budget * 0.8 ? "warn" : undefined },
      ],
      feed: pending ? [
        ...pending.human.slice(0, 3).map((t) => ({ text: `Ação sua: ${t.title}`, tone: "warn" as Tone })),
        ...pending.approvals.slice(0, 2).map((a) => ({ text: `Aprovação: ${a.title}`, tone: "warn" as Tone })),
        ...pending.escalated.slice(0, 2).map((t) => ({ text: `Escalada #${t.number}: ${t.title}`, tone: "bad" as Tone })),
      ] : undefined,
      note: f && !f.financeModuleConnected ? "Faturamento realizado e fluxo de caixa dependem da integração financeira (pendente)." : undefined,
      links: [{ label: "Visão geral", href: "/" }, { label: "Resultados comerciais", href: "/comercial/resultados" }, { label: "Tarefas", href: "/tarefas" }, { label: "Aprovações", href: "/aprovacoes" }],
    },
    comercial: {
      title: "Funil comercial",
      kpis: c ? [
        { label: "Leads", value: n(c.leads) },
        { label: "Oportunidades abertas", value: n(c.openOpportunities), tone: "brand" },
        { label: "Propostas enviadas (30 dias)", value: n(c.proposalsSent) },
        { label: "Ganhos (30 dias)", value: n(c.wonCount), tone: c.wonCount ? "ok" : undefined },
      ] : [{ label: "Funil", value: "sem permissão", tone: "muted" }],
      bars: c?.funnel.map((s) => ({ label: s.name, value: s.n })),
      note: working(["comercial", "mercado"]) ? `${working(["comercial", "mercado"])} agente(s) trabalhando agora` : undefined,
      links: [{ label: "Funil", href: "/comercial" }, { label: "Clientes", href: "/clientes" }, { label: "Propostas", href: "/propostas" }, { label: "Importar leads", href: "/comercial/importar" }],
    },
    atendimento: {
      title: "Atendimento",
      kpis: wa ? [
        { label: "Conversas no WhatsApp", value: n(wa.total) },
        { label: "Com o agente", value: n(wa.agente), tone: "ok" },
        { label: "Com a equipe", value: n(wa.humano), tone: wa.humano ? "warn" : undefined },
        { label: "Mensagens recebidas hoje", value: n(wa.hoje) },
      ] : [{ label: "WhatsApp", value: "sem permissão", tone: "muted" }],
      note: waOk ? undefined : "WhatsApp ainda não conectado no servidor (falta a chave do provedor).",
      links: [{ label: "WhatsApp", href: "/whatsapp" }, { label: "Clientes", href: "/clientes" }],
    },
    marketing: {
      title: "Marketing",
      kpis: [
        { label: "Projetos de marketing ativos", value: byLine ? n(line("marketing").active) : "—" },
        { label: "Atrasados", value: byLine ? n(line("marketing").late) : "—", tone: line("marketing").late ? "bad" : undefined },
        { label: "Tarefas concluídas pelo agente (30 dias)", value: n(tasksOf(["marketing"])) },
      ],
      note: "Campanhas, calendário editorial e métricas de anúncios: módulo ainda não existe (roadmap).",
      links: [{ label: "Projetos", href: "/projetos" }, { label: "Empresa", href: "/empresa" }],
    },
    criacao: {
      title: "Criação e design",
      kpis: [
        { label: "Projetos de marketing e audiovisual em produção", value: byLine ? n(line("marketing").active + line("audiovisual").active) : "—" },
        { label: "Com prazo vencido", value: byLine ? n(line("marketing").late + line("audiovisual").late) : "—", tone: (line("marketing").late + line("audiovisual").late) ? "bad" : undefined },
      ],
      note: "Nenhum agente de IA alocado nesta sala. Arquivos de criação dependem da fonte oficial de documentos (Drive ou SharePoint).",
      links: [{ label: "Projetos", href: "/projetos" }],
    },
    financeiro: {
      title: "Financeiro",
      kpis: money ? [
        { label: "Recebido no mês", value: results ? formatBRL(results.received.valueCents ?? 0) : "—", tone: "ok" },
        { label: "Contratado (30 dias)", value: f ? formatBRL(f.contractedCents) : "—" },
        { label: "Aguardando o cliente", value: f ? formatBRL(f.awaitingResponseCents) : "—", hint: f ? `${f.awaitingResponseCount} proposta(s)` : undefined },
        { label: "Mídia LED recebida no mês", value: media ? formatBRL(media.revenueMonthCents) : "—" },
      ] : [hidden],
      note: "Contas a pagar e receber e fluxo de caixa: integração com o sistema financeiro pendente.",
      links: [{ label: "Histórico financeiro", href: "/historico" }, { label: "Resultados", href: "/comercial/resultados" }],
    },
    estudio: {
      title: "Estúdio audiovisual",
      kpis: [
        { label: "Projetos audiovisuais ativos", value: byLine ? n(line("audiovisual").active) : "—" },
        { label: "Com prazo vencido", value: byLine ? n(line("audiovisual").late) : "—", tone: line("audiovisual").late ? "bad" : undefined },
      ],
      feed: avPackages?.map((p) => ({ text: `${p.name}${p.description ? ` — ${p.description.replace(/^Pacote de produção audiovisual — /, "")}` : ""}` })),
      note: "Agenda de gravações e equipamentos: módulo ainda não existe (roadmap).",
      links: [{ label: "Projetos", href: "/projetos" }],
    },
    eventos: {
      title: "Eventos e Mídia LED",
      kpis: [
        { label: "Eventos em andamento", value: byLine ? n(line("eventos").active) : "—", hint: byLine && line("eventos").late ? `${line("eventos").late} atrasado(s)` : undefined },
        media ? { label: "Telas de LED", value: `${n(media.screens.filter((s) => s.online).length)} de ${n(media.screens.length)} no ar`, tone: media.screens.length ? "ok" : "muted" } : { label: "Telas de LED", value: "sem permissão", tone: "muted" },
        media ? { label: "Reservas em análise / a pagar", value: `${n(media.pipeline.review)} / ${n(media.pipeline.waiting)}` } : { label: "Reservas", value: "—", tone: "muted" },
        media && money ? { label: "Mídia recebida no mês", value: formatBRL(media.revenueMonthCents), tone: "ok" } : { label: "Receita da mídia", value: media ? "sem permissão" : "—", tone: "muted" },
      ],
      note: sales ? (sales.open ? "Venda automática aberta em /anuncie." : `Venda automática fechada: ${sales.reasons.join("; ")}.`) : undefined,
      links: [{ label: "Mídia LED", href: "/midia" }, { label: "Página pública", href: "/anuncie" }, { label: "Projetos", href: "/projetos" }],
    },
    tecnologia: {
      title: "Tecnologia e IA",
      kpis: [
        { label: "IA", value: company.ai.available ? (company.ai.paused ? "pausada" : "ativa") : "não configurada", tone: company.ai.available && !company.ai.paused ? "ok" : "bad" },
        { label: "Worker (fila e automações)", value: lastPass ? (workerOk ? "rodando" : "sem passar há mais de 3 min") : "sem registro", tone: workerOk ? "ok" : "warn" },
        { label: "Automações nas últimas 24 h", value: autos ? `${n(autos.success ?? 0)} ok · ${n(autos.failed ?? 0)} falha(s)` : "—", tone: autos?.failed ? "warn" : undefined },
        { label: "Custo de IA no mês", value: spend == null ? "—" : `${usd(spend)} de ${usd(budget)}` },
      ],
      feed: [
        { text: `Asaas (cobrança da mídia): ${asaasOk ? "conectado" : "falta configurar"}`, tone: asaasOk ? "ok" : "warn" },
        { text: `WhatsApp: ${waOk ? "conectado" : "falta configurar"}`, tone: waOk ? "ok" : "warn" },
        { text: `Microsoft 365: ${msOk ? "conectado" : "aguardando registro do app"}`, tone: msOk ? "ok" : "warn" },
      ],
      links: [{ label: "Automações", href: "/automacoes" }, { label: "Sistema e IA", href: "/configuracoes/sistema" }, { label: "Custos de IA", href: "/configuracoes/custos-ia" }],
    },
    operacoes: {
      title: "Operações",
      kpis: dash?.operational ? [
        { label: "Projetos em andamento", value: n(dash.operational.activeProjects) },
        { label: "Projetos atrasados", value: n(dash.operational.lateProjects), tone: dash.operational.lateProjects ? "bad" : "ok" },
        { label: "Tarefas atrasadas", value: dash.tasks ? n(dash.tasks.overdue) : "—", tone: dash.tasks?.overdue ? "warn" : undefined },
      ] : [{ label: "Projetos", value: "sem permissão", tone: "muted" }],
      links: [{ label: "Projetos", href: "/projetos" }, { label: "Tarefas", href: "/tarefas" }],
    },
    reunioes: {
      title: "Sala de reuniões",
      kpis: money && f ? [{ label: "Propostas aguardando o cliente", value: n(f.awaitingResponseCount), hint: formatBRL(f.awaitingResponseCents) }] : [{ label: "Propostas aguardando o cliente", value: dash?.financial === null ? "sem permissão" : "—", tone: "muted" }],
      note: msOk ? "Agenda do Outlook disponível pelo Jarvis." : "Agenda de reuniões depende da integração com o Microsoft 365 (aguardando registro do app).",
      links: [{ label: "Propostas", href: "/propostas" }, { label: "Jarvis", href: "/jarvis" }],
    },
    convivencia: {
      title: "Mural da equipe",
      kpis: [{ label: "Tarefas concluídas pelos agentes (30 dias)", value: n(company.totals.done ?? 0) }],
      feed: recent?.map((r) => ({ text: `${r.agentName}: #${r.number} ${r.title}`, tone: r.status === "done" ? "ok" as Tone : r.status === "failed" ? "bad" as Tone : "warn" as Tone })),
      links: [{ label: "Empresa", href: "/empresa" }],
    },
  };

  // Histórico curto de cada agente (as 3 últimas tarefas encerradas), para a ficha na sede.
  const hist = await safe(() => db.select({ id: agentTasks.id, number: agentTasks.number, title: agentTasks.title, status: agentTasks.status, finishedAt: agentTasks.finishedAt, agentKey: agents.key })
    .from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId))
    .where(inArray(agentTasks.status, ["done", "failed", "escalated"])).orderBy(desc(agentTasks.finishedAt)).limit(150));
  const history: Record<string, { id: string; number: number; title: string; status: string; finishedAt: string | null }[]> = {};
  for (const h of hist ?? []) {
    const list = (history[h.agentKey] ??= []);
    if (list.length < 3) list.push({ id: h.id, number: h.number, title: h.title, status: h.status, finishedAt: h.finishedAt?.toISOString() ?? null });
  }

  return { ...company, panels, money, history, workerOk, integrations: { ai: company.ai.available, asaas: asaasOk, whatsapp: waOk, microsoft: msOk } };
}

export type HeadquartersState = Awaited<ReturnType<typeof getHeadquartersState>>;
