import type { salesMessages } from "../db/schema";
import { normalizeCompanyName } from "@/lib/format";

/**
 * Regras da rotina de vendas, sem banco: quem recebe mensagem hoje, em que cadência e o que um texto pode dizer.
 * Valem para o agente e para as telas; o modelo de IA não decide nenhuma delas.
 */
export type SalesMessage = typeof salesMessages.$inferSelect;
export type Kind = SalesMessage["kind"];

/** Mensagens seguidas sem resposta antes de o sistema parar e devolver a decisão para uma pessoa. */
export const MAX_UNANSWERED = 3;
/** Dias úteis até o próximo retorno, depois da 1ª e da 2ª mensagem. Depois da 3ª, é o prazo para uma pessoa decidir. */
export const FOLLOW_UP_DAYS = [3, 5, 5];
/** Primeiros contatos por semana: começa em 20 e a direção ajusta na tela, até o teto. */
export const DEFAULT_NEW_PER_WEEK = 20;
export const MAX_NEW_PER_WEEK = 50;
export const DEFAULT_FOLLOW_UPS_PER_DAY = 10;
/** Teto de mensagens preparadas por dia, somando respostas, retornos e primeiros contatos. */
export const MAX_PER_DAY = 24;
/** Empresas por tarefa do agente: lotes pequenos mantêm cada texto próprio e cabem nas rodadas da tarefa. */
export const BATCH_SIZE = 5;

/** Etapas em que a venda depende de uma pessoa (reunião, briefing, proposta, fechamento): o agente não escreve. */
export const HUMAN_STAGES = ["reuniao_agendada", "briefing", "proposta_preparacao", "negociacao_final"];

export type Move = { kind: Kind; step: number; reason: string } | { blocked: string };
export const canMove = (m: Move): m is Extract<Move, { kind: Kind }> => "kind" in m;

/** A pessoa perguntou se fala com uma IA: a resposta é de uma pessoa, nunca um rascunho do agente. */
export function asksIfAi(text: string | null | undefined): boolean {
  if (!text) return false;
  const t = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /\b(robo|bot|chatbot|chat ?gpt|inteligencia artificial|i\.?a\.?|mensagem automatica|automatizad[ao]|pessoa de verdade|pessoa real|e humano|voce e human[ao])\b/.test(t) && /\?/.test(t);
}

type MoveInput = {
  stageKey: string; stageKind: string; nextActionDate: string | null; optedOut: boolean; today: string;
  /** Mensagens desta oportunidade (qualquer ordem). */
  messages: Pick<SalesMessage, "status" | "kind" | "sentAt" | "repliedAt" | "replyOutcome" | "replyText">[];
};

/** O próximo passo de uma oportunidade, ou por que não há nenhum hoje. */
export function nextMove(i: MoveInput): Move {
  if (i.stageKind !== "open") return { blocked: "Oportunidade encerrada" };
  if (i.optedOut) return { blocked: "A empresa pediu para não ser contatada" };
  if (i.messages.some((m) => ["pendente", "aprovada", "enviando"].includes(m.status))) return { blocked: "Já existe uma mensagem em aberto" };
  if (HUMAN_STAGES.includes(i.stageKey)) return { blocked: "Esta etapa depende de uma pessoa da equipe" };

  const sent = i.messages.filter((m) => m.status === "enviada" && m.sentAt).sort((a, b) => a.sentAt!.getTime() - b.sentAt!.getTime());
  const last = sent.at(-1);
  const due = !i.nextActionDate || i.nextActionDate <= i.today;

  if (last?.repliedAt) {
    if (last.replyOutcome === "sem_interesse" || last.replyOutcome === "nao_contatar") return { blocked: "A empresa recusou" };
    if (last.replyOutcome === "reuniao") return { blocked: "A reunião é com uma pessoa da equipe" };
    if (last.replyOutcome === "mais_tarde") return due ? { kind: "retomada", step: 1, reason: "Pediu para falar depois, e a data combinada chegou" } : { blocked: "Pediu para falar depois" };
    if (asksIfAi(last.replyText)) return { blocked: "Perguntou se fala com uma IA: a resposta é de uma pessoa" };
    return { kind: "resposta", step: 1, reason: "Respondeu à nossa mensagem e espera retorno" };
  }
  if (last) {
    const lastReply = sent.map((m) => !!m.repliedAt).lastIndexOf(true);
    const unanswered = sent.length - 1 - lastReply;
    if (unanswered >= MAX_UNANSWERED) return { blocked: `${unanswered} mensagens sem resposta: decida se encerra ou tenta outro caminho` };
    if (!due) return { blocked: "Aguardando resposta" };
    return { kind: "retorno", step: unanswered + 1, reason: `Sem resposta à ${unanswered}ª mensagem` };
  }
  if (!due) return { blocked: "Marcada para outra data" };
  if (i.stageKey === "lead") return { kind: "primeiro_contato", step: 1, reason: "Ainda não foi contatada" };
  if (!i.nextActionDate) return { blocked: "Sem próxima ação marcada" };
  return { kind: "retomada", step: 1, reason: "A próxima ação está vencida ou é para hoje" };
}

/** Ordem dos primeiros contatos: prioridade da prospecção, canal que funciona e gatilho público confirmado. */
export function leadScore(c: { isClient?: boolean; isStrategic: boolean; email: string | null; website: string | null; phone: string | null; hasTrigger: boolean; valueCents: number | null }): number {
  return (c.isClient ? 8 : 0) + (c.isStrategic ? 4 : 0) + (c.email ? 3 : c.website ? 2 : c.phone ? 1 : 0) + (c.hasTrigger ? 3 : 0) + (c.valueCents ? Math.min(2, c.valueCents / 2_500_000) : 0);
}

// ---------------------------------------------------------------------------
// O que o texto do agente pode dizer
// ---------------------------------------------------------------------------
const FORBIDDEN: [RegExp, string][] = [
  [/r\$\s*\d|\b\d[\d.,]*\s*(mil\s+)?reais\b/i, "cita preço: preço só sai em proposta aprovada"],
  [/\bdescontos?\b|\bgr[áa]tis\b|\bgratuit|\bsem custo\b|\bcortesia\b/i, "oferece desconto ou gratuidade, que dependem de autorização"],
  [/\bgarant(imos|o|ia|ido|ida)\b|\d+\s*%/i, "promete resultado ou percentual"],
  [/\b(em|segue|seguem)\s+(em\s+)?anexo|\banexei\b/i, "cita anexo, e a mensagem não leva arquivo"],
  [/\[[^\]]*\]|\{\{|\bx{3,}\b|\bfulan[oa]\b/i, "tem campo por preencher"],
  [/https?:\/\/|www\./i, "tem link: descreva em palavras"],
];

const words = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function shingles(text: string, companyName: string): Set<string> {
  const drop = new Set(words(companyName));
  const w = words(text).filter((x) => !drop.has(x));
  return new Set(w.slice(0, -2).map((_, i) => w.slice(i, i + 3).join(" ")));
}

/** Semelhança de 0 a 1 entre dois textos, ignorando o nome de cada empresa. */
export function similarity(a: { body: string; company: string }, b: { body: string; company: string }): number {
  const x = shingles(a.body, a.company), y = shingles(b.body, b.company);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const s of x) if (y.has(s)) both++;
  return both / (x.size + y.size - both);
}
export const MAX_SIMILARITY = 0.5;

export type Draft = { kind: Kind; channel: SalesMessage["channel"]; subject: string | null; body: string; company: string };

/** Problemas do rascunho do agente (lista vazia = pode ir para aprovação). Quem aprova pode editar livremente. */
export function draftProblems(d: Draft, others: { body: string; company: string }[] = []): string[] {
  const out: string[] = [];
  const text = `${d.subject ?? ""}\n${d.body}`;
  if (d.body.length < 120) out.push("está curta demais para ser pessoal (mínimo de 120 caracteres)");
  if (d.body.length > 1100) out.push("está longa demais (máximo de 1.100 caracteres)");
  if (d.channel !== "telefone" && (d.subject?.length ?? 0) < 5) out.push("está sem assunto");
  if ((d.subject?.length ?? 0) > 90) out.push("tem assunto com mais de 90 caracteres");
  for (const [re, why] of FORBIDDEN) if (re.test(text)) out.push(why);
  if (d.kind === "primeiro_contato") {
    const key = normalizeCompanyName(d.company).split(" ").find((w) => w.length >= 3 && !["construtora", "incorporadora", "grupo", "empresa"].includes(w)) ?? normalizeCompanyName(d.company);
    if (!normalizeCompanyName(text).includes(key)) out.push(`não cita ${d.company}: o primeiro contato precisa ser feito para a empresa`);
  }
  const twin = others.find((o) => similarity(d, o) > MAX_SIMILARITY);
  if (twin) out.push(`está quase igual à mensagem para ${twin.company}: escreva algo próprio desta empresa`);
  return out;
}
