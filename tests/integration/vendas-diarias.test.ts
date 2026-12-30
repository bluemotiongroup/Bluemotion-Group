import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { activities, agentTasks, agents, approvals, companies, contacts, integrationConnections, notifications, opportunities, pipelineStages, salesMessages } from "@/server/db/schema";
import { setProviderOverride } from "@/server/ai/router";
import { ensureToolsRegistered } from "@/server/ai/tools";
import { dispatchAgents } from "@/server/agents/runtime";
import { runAutomation } from "@/server/automations/runner";
import { decideApproval } from "@/server/modules/approvals-decide";
import { createCompany } from "@/server/modules/companies";
import { createOpportunity, moveOpportunity } from "@/server/modules/crm";
import { SETTING_KEYS, setSetting } from "@/server/modules/settings";
import { editSalesMessage, markAnswered, newContactsToday, optOutCompany, pickToday, prepareSalesMessage, recordReply, recordSent, salesDesk, setWeeklyTarget, skipSalesMessage } from "@/server/sales/messages";
import { queueReplyDraft, queueToday } from "@/server/sales/queue";
import { addBusinessDays } from "@/server/sales/calendar";
import { checkReplies, sendByOutlook } from "@/server/sales/outlook";
import { encrypt } from "@/server/crypto";
import { todayISO } from "@/lib/format";
import type { Actor } from "@/server/auth/rbac";
import { ScriptedProvider, call, lastToolResult, makeUser, text, uid } from "../helpers";

/**
 * VENDAS DO DIA: escolha das empresas, rascunho do agente, aprovação, envio registrado, retornos e respostas.
 * Banco real; só o modelo de IA e o Microsoft Graph são simulados. Nada sai para fora.
 */
const db = () => getDb();
let dono: Actor;

beforeEach(async () => {
  ensureToolsRegistered();
  dono = await makeUser("admin");
  await db().update(agentTasks).set({ status: "cancelled" }).where(sql`${agentTasks.status} in ('queued','running','waiting_approval','waiting_subtasks')`);
  await db().update(agents).set({ state: "idle", enabled: true, consecutiveFailures: 0, currentTaskId: null, stateReason: null });
  // Cada teste começa com o funil só dele: as oportunidades dos outros arquivos ficam fora da escolha do dia.
  await db().update(opportunities).set({ deletedAt: new Date() }).where(sql`${opportunities.deletedAt} is null`);
  await db().delete(salesMessages);
  await setWeeklyTarget(db(), dono, 20);
});
afterEach(async () => { setProviderOverride(null); vi.unstubAllGlobals(); });
afterAll(() => { for (const k of ["MS_TENANT_ID", "MS_CLIENT_ID", "MS_CLIENT_SECRET", "MS_REDIRECT_URI"]) delete process.env[k]; });

async function lead(o: { nome?: string; email?: string; website?: string; phone?: string; semCanal?: boolean; cliente?: boolean; strategic?: boolean; stageKey?: string; nextActionDate?: string } = {}) {
  const nome = o.nome ?? `Alfa${uid()} Indústria`;
  const c = await createCompany(db(), dono, { name: nome, city: "Sumaré", email: o.email, website: o.website, phone: o.phone ?? (o.semCanal || o.email || o.website ? undefined : "(19) 3333-0000"), isStrategic: o.strategic, status: o.cliente ? "client" : "lead" });
  const opp = await createOpportunity(db(), dono, { title: `Lançamento — ${nome}`, companyId: c.id, stageKey: o.stageKey, nextActionDate: o.nextActionDate ?? todayISO() });
  await db().insert(activities).values({ companyId: c.id, opportunityId: opp.id, type: "note", subject: "Qualificação da prospecção", body: "Gatilho público: nova unidade\nFonte: https://exemplo.com/x", userId: dono.userId, createdVia: "import" });
  return { c, opp, nome };
}
const TEXTS = [
  "A notícia da nova unidade em Sumaré chamou nossa atenção. Inaugurar bem costuma pedir convite, cobertura em vídeo e estrutura no mesmo dia, e é isso que fazemos aqui na cidade. Quem cuida da abertura por aí?",
  "Percebi que a expansão de vocês vai mexer com a rotina de quem compra na região. Trabalhamos o ano inteiro com conteúdo e telas de LED para marcas locais. Faz sentido conversarmos quinze minutos na próxima semana?",
  "Vocês participam das principais feiras do setor, e montar estande com equipe própria muda o resultado da visita. Gostaria de entender como organizam isso hoje e mostrar um jeito mais leve de fazer. Podemos marcar?",
];
const body = (nome: string, i = 0) => `Olá, equipe da ${nome}. ${TEXTS[i]}`;
const prepare = (l: { opp: { id: string }; nome: string }, i = 0) => prepareSalesMessage(db(), dono, { opportunityId: l.opp.id, subject: "Abertura da nova unidade", body: body(l.nome, i) });
const msg = async (id: string) => (await db().select().from(salesMessages).where(eq(salesMessages.id, id)))[0];
const opp = async (id: string) => (await db().select({ o: opportunities, stage: pipelineStages.key }).from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId)).where(eq(opportunities.id, id)))[0];
const approve = async (id: string) => decideApproval(db(), dono, (await msg(id)).approvalId!, "approve");
async function send(l: Awaited<ReturnType<typeof lead>>, i = 0) { const m = await prepare(l, i); await approve(m.id); await db().transaction((tx) => recordSent(tx, dono, m.id, "pessoa")); return m; }

describe("Escolha das empresas do dia", () => {
  it("respeita a meta da semana, os dias que restam e a fila parada; estratégicas primeiro; uma mensagem por empresa", async () => {
    await setWeeklyTarget(db(), dono, 40);
    expect(await newContactsToday(db(), "2027-01-11")).toBe(8); // segunda: 40 em 5 dias úteis
    expect(await newContactsToday(db(), "2027-01-15")).toBe(40); // sexta: falta tudo
    expect(await newContactsToday(db(), "2026-12-28")).toBe(10); // semana com 01/01: 4 dias úteis
    const a = await lead(), b = await lead({ strategic: true, email: "contato@b.test" });
    await createOpportunity(db(), dono, { title: "Segunda oportunidade", companyId: b.c.id, nextActionDate: todayISO() });
    await lead({ nextActionDate: "2099-01-01" });
    const r = await pickToday(db(), { novas: 5 });
    expect(r.picks.map((p) => p.company)).toEqual([b.nome, a.nome]);
    expect(r.stock).toBe(2);
    await prepare(a);
    expect(await newContactsToday(db(), "2027-01-11")).toBe(7); // a que espera aprovação ocupa uma vaga
    await expect(setWeeklyTarget(db(), dono, 500)).rejects.toThrow(/teto/);
    await expect(setWeeklyTarget(db(), await makeUser("comercial"), 30)).rejects.toThrow();
  });

  it("a rotina das 8h cria tarefas em lotes, o agente escreve e nada passa da aprovação", async () => {
    const ls = [await lead({ email: "um@a.test" }), await lead({ website: "https://dois.test" }), await lead({ email: "tres@a.test" }), await lead(), await lead(), await lead()];
    await setWeeklyTarget(db(), dono, 50);
    const q = await db().transaction((tx) => queueToday(tx, { novas: 6 })).catch((e) => e);
    expect(q.skip).toMatch(/IA não configurada/);

    let ids: string[] = [];
    const provider = new ScriptedProvider([
      (req) => { ids = [...JSON.stringify(req.messages[0]).matchAll(/oportunidade ([0-9a-f-]{36})/g)].map((m) => m[1]); return [call("c1", "fichas_de_venda", { oportunidades: ids })]; },
      (req) => {
        const f = lastToolResult(req).dados.fichas as { oportunidadeId: string; empresa: string; historico: { texto: string }[] }[];
        expect(f).toHaveLength(5);
        expect(f[0].historico[0].texto).toContain("Gatilho público");
        return f.slice(0, 3).map((x, i) => call(`m${i}`, "preparar_mensagem_venda", { oportunidade_id: x.oportunidadeId, assunto: "Abertura da nova unidade", mensagem: i === 2 ? `${body(x.empresa, i)} Sai por R$ 1.000 por mês.` : body(x.empresa, i), por_que_agora: "Nova unidade anunciada" }));
      },
      (req) => {
        const errors = req.messages.at(-1)!.content.filter((b) => b.type === "tool_result" && (b as { isError?: boolean }).isError);
        expect(errors).toHaveLength(1);
        expect(JSON.stringify(errors[0])).toMatch(/cita preço/);
        return [text("Duas mensagens prontas; uma recusada.")];
      },
    ]);
    setProviderOverride({ provider });
    const r = await db().transaction((tx) => queueToday(tx, { novas: 6 }));
    if ("skip" in r) throw new Error(r.skip);
    expect(r.picks).toHaveLength(6);
    expect(r.tasks).toHaveLength(2); // 5 + 1
    expect(await db().transaction((tx) => queueToday(tx))).toMatchObject({ skip: expect.stringMatching(/ainda não terminou/) });

    const d = await dispatchAgents({ workerId: "t", maxTasks: 1 });
    expect(d.ran[0].status).toBe("done"); // a aprovação não prende a tarefa do agente
    const made = await db().select().from(salesMessages);
    expect(made).toHaveLength(2);
    for (const m of made) {
      expect(m).toMatchObject({ status: "pendente", kind: "primeiro_contato", preparedByAgent: "comercial", sentAt: null });
      expect(m.body).toMatch(/preferir não receber contato/);
      expect(m.body.trim().endsWith("Bluemotion")).toBe(true);
    }
    // O destinatário vem do cadastro, nunca do modelo.
    const byCompany = new Map(made.map((m) => [m.companyId, m]));
    for (const l of ls) { const m = byCompany.get(l.c.id); if (m) expect(m.recipient).toBe(l.c.email ?? l.c.website ?? null); }
    expect(await db().select().from(notifications).where(and(eq(notifications.kind, "sales_ready"), eq(notifications.link, "/comercial/vendas")))).not.toHaveLength(0);
  });
});

describe("Aprovação e envio", () => {
  it("só envia depois de aprovada por quem pode; o envio move o funil, registra a atividade e agenda o retorno", async () => {
    const l = await lead({ email: "contato@empresa.test" });
    const m = await prepare(l);
    await expect(db().transaction((tx) => recordSent(tx, dono, m.id, "pessoa"))).rejects.toThrow(/Aprove a mensagem/);
    await expect(prepare(l)).rejects.toThrow(/mensagem em aberto/);
    const vendedor = await makeUser("comercial");
    await expect(decideApproval(db(), vendedor, m.approvalId!, "approve")).rejects.toThrow(/approvals.decide/);
    await expect(db().transaction((tx) => editSalesMessage(tx, vendedor, m.id, { subject: "x", body: "y".repeat(50), recipient: "z@z.test" }))).rejects.toThrow(/outro responsável/);

    await db().transaction((tx) => editSalesMessage(tx, dono, m.id, { subject: "Assunto novo", body: "Texto ajustado por mim antes de aprovar.", recipient: "novo@empresa.test" }));
    const [a] = await db().select().from(approvals).where(eq(approvals.id, m.approvalId!));
    expect(a.recipients).toEqual(["novo@empresa.test"]);
    await approve(m.id);
    expect(await msg(m.id)).toMatchObject({ status: "aprovada", approvedBy: dono.userId, sentAt: null });
    await expect(db().transaction((tx) => editSalesMessage(tx, dono, m.id, { subject: "z", body: "Mudança depois de aprovada.", recipient: "a@a.test" }))).rejects.toThrow(/ainda espera aprovação/);

    await db().transaction((tx) => recordSent(tx, dono, m.id, "pessoa"));
    expect(await msg(m.id)).toMatchObject({ status: "enviada", sentVia: "pessoa", sentBy: dono.userId, body: "Texto ajustado por mim antes de aprovar." });
    const o = await opp(l.opp.id);
    expect(o.stage).toBe("primeiro_contato");
    expect(o.o.nextActionDate).toBe(addBusinessDays(todayISO(), 3));
    const acts = await db().select().from(activities).where(and(eq(activities.opportunityId, l.opp.id), eq(activities.type, "email")));
    expect(acts).toHaveLength(1);
    await expect(db().transaction((tx) => recordSent(tx, dono, m.id, "pessoa"))).rejects.toThrow(/não está pronta/);
  });

  it("sem canal oficial não aprova; o canal informado vai para o cadastro", async () => {
    const l = await lead({ semCanal: true });
    const m = await prepare(l);
    expect(m.channel).toBe("sem_canal");
    await expect(approve(m.id)).rejects.toThrow(/Falta o canal/);
    expect(await msg(m.id)).toMatchObject({ status: "pendente" }); // a decisão inteira foi desfeita
    await db().transaction((tx) => editSalesMessage(tx, dono, m.id, { subject: m.subject, body: m.body, recipient: "empresa.test/contato" }));
    expect((await db().select().from(companies).where(eq(companies.id, l.c.id)))[0].website).toBe("https://empresa.test/contato");
    await approve(m.id);
    expect(await msg(m.id)).toMatchObject({ status: "aprovada", channel: "site" });
  });

  it("recusa o mesmo texto para outra empresa e não guarda nada", async () => {
    const a = await lead(), b = await lead();
    await prepare(a);
    await expect(prepare(b)).rejects.toThrow(/quase igual/);
    expect(await db().select().from(salesMessages)).toHaveLength(1);
  });
});

describe("Retornos, saídas da fila e respostas", () => {
  it("retorna duas vezes e para; o limite vai para a decisão de uma pessoa", async () => {
    const l = await lead({ email: "a@a.test" });
    for (const [i, days] of [[0, 3], [1, 5], [2, 5]] as const) {
      const m = await send(l, i);
      expect((await msg(m.id))).toMatchObject({ step: i + 1, kind: i ? "retorno" : "primeiro_contato" });
      expect((await opp(l.opp.id)).o.nextActionDate).toBe(addBusinessDays(todayISO(), days));
      expect((await pickToday(db(), { novas: 5 })).picks).toHaveLength(0); // ainda não venceu
      await db().update(opportunities).set({ nextActionDate: todayISO() }).where(eq(opportunities.id, l.opp.id));
    }
    expect((await pickToday(db(), { novas: 5 })).picks).toHaveLength(0);
    await expect(prepare(l)).rejects.toThrow(/3 mensagens sem resposta/);
    expect((await salesDesk(db(), dono)).waiting[0].m.step).toBe(3);
  });

  it("não enviar: reescrever volta com a correção, adiar espera 30 dias, já falei conta como contato e não contatar encerra", async () => {
    const a = await lead(), b = await lead(), c = await lead(), d = await lead();
    const [ma, mb, mc, md] = [await prepare(a, 0), await prepare(b, 1), await prepare(c, 2), await prepareSalesMessage(db(), dono, { opportunityId: d.opp.id, subject: "Assunto quatro", body: `Bom dia, ${d.nome}. Li sobre a mudança de sede e fiquei curioso para saber como pretendem contar essa história aos clientes. Temos estúdio e equipe a poucos minutos daí; quer trocar uma ideia rápida na quinta?` })];
    const skip = (id: string, x: object) => db().transaction((tx) => skipSalesMessage(tx, dono, id, x));
    await expect(skip(ma.id, { motivo: "reescrever" })).rejects.toThrow(/precisa mudar/);
    await skip(ma.id, { motivo: "reescrever", detalhe: "Fale da feira" });
    setProviderOverride({ provider: new ScriptedProvider([]) });
    expect(await db().transaction((tx) => queueReplyDraft(tx, a.opp.id))).toBe(true);
    const { salesBriefs } = await import("@/server/sales/messages");
    expect((await salesBriefs(db(), dono, [a.opp.id]))[0].mensagens[0].correcaoPedida).toBe("Fale da feira");

    await skip(mb.id, { motivo: "adiar" });
    expect((await opp(b.opp.id)).o.nextActionDate! > todayISO()).toBe(true);
    await skip(mc.id, { motivo: "ja_falei", detalhe: "Liguei ontem" });
    expect((await opp(c.opp.id)).stage).toBe("primeiro_contato");
    await skip(md.id, { motivo: "nao_contatar" });
    expect((await opp(d.opp.id)).stage).toBe("perdido");
    await expect(prepare(d)).rejects.toThrow();
    const rows = await db().select({ s: approvals.status }).from(approvals).where(inArray(approvals.id, [ma, mb, mc, md].map((m) => m.approvalId!)));
    expect(rows.every((r) => r.s === "cancelled")).toBe(true);
    expect((await pickToday(db(), { novas: 9 })).picks.map((p) => p.company)).toEqual([a.nome]);
  });

  it("resposta com interesse move para negociação e pede o rascunho; recusa, reunião, depois e descadastro têm o seu desfecho", async () => {
    const [a, b, c, d, e] = [await lead(), await lead(), await lead(), await lead(), await lead()].map((x) => x);
    for (const x of [a, b, c, d, e]) await db().update(companies).set({ email: `${uid()}@x.test` }).where(eq(companies.id, x.c.id));
    // Mensagens já enviadas, gravadas direto: o caminho de aprovação está coberto acima.
    const sent = async (l: typeof a) => (await db().insert(salesMessages).values({ opportunityId: l.opp.id, companyId: l.c.id, kind: "primeiro_contato", channel: "email", recipient: "x@x.test", body: "Olá", status: "enviada", sentAt: new Date(Date.now() - 86400_000), sentBy: dono.userId, sentVia: "pessoa" }).returning())[0];
    const reply = async (l: typeof a, x: object) => { const m = await sent(l); return { m, r: await db().transaction((tx) => recordReply(tx, dono, m.id, x)) }; };

    const ra = await reply(a, { resultado: "interessada", texto: "Pode me mandar mais informações?" });
    expect(ra.r).toEqual({ draftReply: true, asksAi: false });
    expect((await opp(a.opp.id)).stage).toBe("em_negociacao");
    expect((await pickToday(db(), { novas: 0 })).picks[0]).toMatchObject({ company: a.nome, kind: "resposta" });
    // Classificar a mesma resposta depois não derruba o rascunho que já existe.
    const draft = await prepareSalesMessage(db(), dono, { opportunityId: a.opp.id, subject: "Re: informações", body: `Obrigado pelo retorno! ${TEXTS[1]}` });
    expect(draft.kind).toBe("resposta");
    expect((await db().transaction((tx) => recordReply(tx, dono, ra.m.id, { resultado: "interessada" }))).draftReply).toBe(false);
    expect((await msg(draft.id)).status).toBe("pendente");
    // Mas se a pessoa já respondeu por fora, para de cobrar.
    await db().transaction((tx) => skipSalesMessage(tx, dono, draft.id, { motivo: "ja_falei" }));
    expect((await salesDesk(db(), dono)).replied).toHaveLength(0);

    expect((await reply(b, { resultado: "interessada", texto: "Isso é um robô?" })).r).toEqual({ draftReply: false, asksAi: true });
    expect((await opp(b.opp.id)).o.nextAction).toMatch(/pessoalmente/);
    await expect(prepare(b)).rejects.toThrow(/de uma pessoa/);
    const mb = (await salesDesk(db(), dono)).replied[0];
    expect(mb.company).toBe(b.nome);
    await db().transaction((tx) => markAnswered(tx, dono, mb.m.id, "Expliquei pessoalmente"));
    expect((await salesDesk(db(), dono)).replied).toHaveLength(0);

    await reply(c, { resultado: "reuniao", data: "2099-02-01" });
    expect(await opp(c.opp.id)).toMatchObject({ stage: "reuniao_agendada", o: { nextActionDate: "2099-02-01" } });
    await expect(reply(d, { resultado: "mais_tarde" })).rejects.toThrow(/quando/);
    await db().delete(salesMessages).where(eq(salesMessages.companyId, d.c.id));
    await reply(d, { resultado: "sem_interesse", texto: "Já temos agência" });
    expect(await opp(d.opp.id)).toMatchObject({ stage: "perdido", o: { lostReason: "Já temos agência" } });
    await reply(e, { resultado: "nao_contatar" });
    expect((await opp(e.opp.id)).stage).toBe("perdido");
    expect((await db().select().from(companies).where(eq(companies.id, e.c.id)))[0].contactOptOutAt).toBeTruthy();
  });

  it("empresa sem canal não ocupa vaga e aparece para informar o contato; quem já foi cliente vem primeiro", async () => {
    const semCanal = await lead({ semCanal: true, strategic: true }), antigo = await lead({ semCanal: true, cliente: true });
    const novo = await lead({ website: "https://novo.test", strategic: true }), cliente = await lead({ phone: "(19) 3333-1111", cliente: true });
    const r = await pickToday(db(), { novas: 2 });
    expect(r.picks.map((p) => p.company)).toEqual([cliente.nome, novo.nome]);
    expect(r.stock).toBe(2);
    expect(r.noChannel.map((c) => [c.company, c.client])).toEqual([[antigo.nome, true], [semCanal.nome, false]]);
    expect((await salesDesk(db(), dono)).noChannel).toHaveLength(2);
    // Um contato com e-mail também vale como canal.
    await db().insert(contacts).values({ companyId: antigo.c.id, name: "Compras", email: "compras@antigo.test" });
    expect((await pickToday(db(), { novas: 1 })).picks[0].company).toBe(antigo.nome);
  });

  it("descadastro vale para a empresa inteira, em qualquer etapa", async () => {
    const l = await lead({ email: "a@a.test", stageKey: "proposta_enviada" });
    expect((await pickToday(db())).picks).toHaveLength(1);
    await optOutCompany(db(), dono, l.c.id, "Pediu por telefone");
    expect((await pickToday(db())).picks).toHaveLength(0);
    expect((await opp(l.opp.id)).stage).toBe("proposta_enviada"); // negócio em andamento não é perdido sozinho
  });
});

describe("Outlook (simulado)", () => {
  async function connect() {
    Object.assign(process.env, { MS_TENANT_ID: "t", MS_CLIENT_ID: "c", MS_CLIENT_SECRET: "s", MS_REDIRECT_URI: "http://localhost/cb" });
    await db().insert(integrationConnections).values({ provider: "microsoft", userId: dono.userId!, accountEmail: "dono@bluemotion.test", externalId: uid(), tenantId: "t", accessTokenEnc: encrypt("AT"), expiresAt: new Date(Date.now() + 3600_000), status: "active" });
  }
  const graphStub = (fn: (url: string, init?: RequestInit) => Response) => { const f = vi.fn(async (u: string, i?: RequestInit) => fn(String(u), i)); vi.stubGlobal("fetch", f); return f; };

  it("envia só a aprovada, uma vez; recusa volta para a fila; falha incerta espera conferência", async () => {
    await connect();
    const l = await lead({ email: "destino@empresa.test" });
    const m = await prepare(l);
    const f = graphStub(() => new Response(null, { status: 202 }));
    await expect(sendByOutlook(db(), dono, m.id)).rejects.toThrow(/aprovada/);
    expect(f).not.toHaveBeenCalled();
    await approve(m.id);

    graphStub(() => new Response(JSON.stringify({ error: { message: "endereço inválido" } }), { status: 400 }));
    await expect(sendByOutlook(db(), dono, m.id)).rejects.toThrow(/endereço inválido/);
    expect(await msg(m.id)).toMatchObject({ status: "aprovada", error: expect.stringContaining("endereço inválido") });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("rede caiu"); }));
    await expect(sendByOutlook(db(), dono, m.id)).rejects.toThrow(/Itens enviados/);
    expect((await msg(m.id)).status).toBe("enviando");
    await expect(sendByOutlook(db(), dono, m.id)).rejects.toThrow(/aprovada/); // nunca reenvia sozinha
    await db().update(salesMessages).set({ status: "aprovada" }).where(eq(salesMessages.id, m.id));

    const ok = graphStub(() => new Response(null, { status: 202 }));
    await sendByOutlook(db(), dono, m.id);
    expect(ok).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(ok.mock.calls[0][1]!.body));
    expect(payload.message.toRecipients).toEqual([{ emailAddress: { address: "destino@empresa.test" } }]);
    expect(await msg(m.id)).toMatchObject({ status: "enviada", sentVia: "outlook" });
  });

  it("acha a resposta na caixa, ignora resposta automática e avisa", async () => {
    await connect();
    setProviderOverride({ provider: new ScriptedProvider([]) });
    const l = await lead({ email: "destino@empresa.test" });
    const m = await send(l);
    graphStub(() => new Response(JSON.stringify({ value: [{ id: "1", subject: "Resposta automática: férias", receivedDateTime: new Date().toISOString(), bodyPreview: "Volto dia 10" }] }), { status: 200 }));
    expect((await checkReplies(db())).respostas).toBe(0);
    const f = graphStub(() => new Response(JSON.stringify({ value: [{ id: "2", subject: "RE: Abertura", receivedDateTime: new Date().toISOString(), uniqueBody: { content: "Vamos conversar na terça" } }] }), { status: 200 }));
    expect((await checkReplies(db())).respostas).toBe(1);
    expect(decodeURIComponent(String(f.mock.calls[0][0]))).toContain("from/emailAddress/address eq 'destino@empresa.test'");
    expect(await msg(m.id)).toMatchObject({ replyText: "Vamos conversar na terça", replyOutcome: null });
    expect((await opp(l.opp.id)).stage).toBe("em_negociacao");
    const [t] = await db().select().from(agentTasks).where(and(eq(agentTasks.relatedEntityType, "sales"), eq(agentTasks.relatedEntityId, l.opp.id)));
    expect(t).toMatchObject({ status: "queued", priority: "urgent" });
    expect(t.instructions).not.toContain("Vamos conversar na terça"); // texto de terceiro nunca vira instrução
    expect((await checkReplies(db())).verificadas).toBe(0);
  });
});

describe("Resumo e prospecção", () => {
  it("o resumo das 18h conta só o que foi registrado e vai para quem aprova", async () => {
    await send(await lead({ email: "a@a.test" }), 0);
    await prepare(await lead(), 1);
    const r = await runAutomation("comercial.resumo_vendas", "test");
    const resumo = (r.result as { detalhes: { resumo: string } }).detalhes.resumo;
    expect(resumo).toContain("1 enviada(s), 0 resposta(s)");
    expect(resumo).toContain("1 para aprovar");
    expect(await db().select().from(notifications).where(and(eq(notifications.userId, dono.userId!), eq(notifications.kind, "sales_summary")))).toHaveLength(1);
  });

  it("com poucas empresas: sem pesquisa web avisa; com ela, pede empresas novas e só cadastra com fonte", async () => {
    const off = await runAutomation("agentes.prospeccao_diaria", "test");
    expect(JSON.stringify(off.result)).toMatch(/pesquisa web dos agentes está desligada/);
    expect((off.result as { notificacoes: number }).notificacoes).toBeGreaterThan(0);

    const nome = `Nova${uid()} Alimentos`;
    const good = { empresa: nome, segmento: "Indústria", cidade: "Paulínia", gatilho: "Nova fábrica anunciada em 10/12/2026", oferta: "Inauguração da fábrica", argumento: "Estrutura própria a poucos minutos", fonte: "https://exemplo.com/fabrica", frentes: ["eventos"] };
    setProviderOverride({ provider: new ScriptedProvider([
      () => [call("a", "cadastrar_empresa_prospectada", good), call("b", "cadastrar_empresa_prospectada", { ...good, empresa: "Sem fonte", fonte: "ouvi dizer" }), call("c", "cadastrar_empresa_prospectada", good)],
      (req) => {
        const res = req.messages.at(-1)!.content as { isError?: boolean; content: string }[];
        expect(res.map((x) => !!x.isError)).toEqual([false, true, false]);
        expect(res[2].content).toContain('"cadastrada":false');
        return [text("Uma empresa nova.")];
      },
    ]) });
    await setSetting(db(), dono, SETTING_KEYS.agentsWebSearch, true);
    const on = await runAutomation("agentes.prospeccao_diaria", "test");
    expect((on.result as { itens: number }).itens).toBe(1);
    expect((await dispatchAgents({ workerId: "t", maxTasks: 1 })).ran[0].status).toBe("done");
    await setSetting(db(), dono, SETTING_KEYS.agentsWebSearch, false);
    const [c] = await db().select().from(companies).where(eq(companies.name, nome));
    expect(c).toMatchObject({ status: "lead", source: "Prospecção do agente", email: null, phone: null });
  });

  it("negócio ganho ou perdido sai da rotina", async () => {
    const l = await lead({ email: "a@a.test" });
    await moveOpportunity(db(), dono, l.opp.id, "fechado");
    expect((await pickToday(db(), { novas: 5 })).picks).toHaveLength(0);
  });
});
