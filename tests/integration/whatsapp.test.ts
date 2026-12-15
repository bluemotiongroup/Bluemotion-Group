import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { activities, companies, notifications, opportunities, pipelineStages, settings, waContacts, waMessages } from "@/server/db/schema";
import { setProviderOverride } from "@/server/ai/router";
import { WEBHOOK_HEADER, ZERNIO_EVENTS, connectD360Webhook, connectZernioWebhook, sendTemplate, sendText, setWhatsAppFetch, signatureOk, verifyChallenge, waProvider, webhookAuthOk, webhookSecret, whatsappConfigured } from "@/server/whatsapp/cloud";
import {
  APP_PAUSE_REASON, WA_CONFIG_KEY, handleWebhook, handleZernioEvent, isOptOut, monthSpendE4, getWaConfig, parseAgentReply, processContact, processPendingConversations,
  releaseToAgent, replyAsHuman, runFollowups, saveWaConfig, takeOver, type WebhookPayload,
} from "@/server/whatsapp/conversations";
import { ForbiddenError, ValidationError } from "@/server/errors";
import { ScriptedProvider, makeUser, text, uid } from "../helpers";

/**
 * WHATSAPP (0.9.0): webhook assinado, atendimento pelo agente (IA roteirizada), lead no CRM, passagem para a equipe,
 * descadastro, custo por mensagem, teto, janela de 24 h e retomada só com permissão. A Meta é simulada, sem rede.
 */
const db = () => getDb();
const PHONE_ID = "106540352242922";
type Call = { url: string; body: any; headers: Record<string, string>; method: string };
let calls: Call[] = [];
let seq = 0;
let zernioWebhooks: { _id: string; url: string }[] = [];
function mockMeta(opts: { fail?: boolean } = {}) {
  calls = [];
  setWhatsAppFetch((async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : null;
    const u = String(url);
    calls.push({ url: u, body, headers: (init.headers ?? {}) as Record<string, string>, method: init.method ?? "GET" } as Call);
    const ok = (j: unknown, status = 200) => new Response(JSON.stringify(j), { status });
    if (u.startsWith("https://zernio.com/api/")) {
      if (opts.fail) return ok({ error: "Outside the 24h window", code: "platform_api_error", platformError: { code: 131047, message: "Re-engagement message" } }, 403);
      if (u.endsWith("/v1/accounts?platform=whatsapp")) return ok({ accounts: [{ _id: "acc-zernio-1", platform: "whatsapp", isActive: true, displayName: "Marketing Bluemotion" }] });
      if (u.endsWith("/v1/webhooks/settings")) return init.method === "GET" ? ok({ webhooks: zernioWebhooks }) : ok({ success: true, webhook: { _id: "wh-1" } });
      if (u.endsWith("/v1/webhooks/test")) return ok({ success: true });
      const conv = u.match(/\/v1\/inbox\/conversations\/([^/]+)\/messages$/);
      if (conv) return ok({ success: true, data: { messageId: `wamid.out.${++seq}`, conversationId: decodeURIComponent(conv[1]) } });
      if (u.endsWith("/v1/inbox/conversations")) return ok({ success: true, data: { messageId: `wamid.out.${++seq}`, conversationId: `conv-new-${seq}`, participantId: body?.participantId } }, 201);
      return ok({ error: "Not found" }, 404);
    }
    if (body?.status === "read") return ok({ success: true });
    if (opts.fail) return ok({ error: { message: "(#131047) Re-engagement message", code: 131047 } }, 400);
    return ok({ messaging_product: "whatsapp", contacts: [{ input: body?.to, wa_id: body?.to }], messages: [{ id: `wamid.out.${++seq}` }] });
  }) as unknown as typeof fetch);
}
const sends = () => calls.filter((c) => c.body?.type);

const phone = () => `5519${String(Math.floor(Math.random() * 1e9)).padStart(9, "9")}`;
function inbound(waId: string, body: string, o: { id?: string; at?: number; name?: string; type?: string } = {}): WebhookPayload {
  const at = o.at ?? Date.now();
  const msg: any = { from: waId, id: o.id ?? `wamid.in.${uid()}`, timestamp: String(Math.floor(at / 1000)), type: o.type ?? "text" };
  if ((o.type ?? "text") === "text") msg.text = { body };
  return { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: PHONE_ID }, contacts: [{ wa_id: waId, profile: { name: o.name ?? "Maria Teste" } }], messages: [msg] } }] }] };
}
function status(id: string, st: string, extra: Record<string, unknown> = {}): WebhookPayload {
  return { entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: PHONE_ID }, statuses: [{ id, status: st, ...extra } as never] } }] }] };
}
const reply = (o: Record<string, unknown>) => () => [text(JSON.stringify({ resposta: "", transferir: false, avisar_equipe: false, motivo: null, nome: null, empresa: null, interesse: null, linha: null, consentimento: null, perguntou_consentimento: false, ...o }))];
async function contactOf(waId: string) { const [c] = await db().select().from(waContacts).where(eq(waContacts.waId, waId)); return c; }
async function messagesOf(contactId: string) { return db().select().from(waMessages).where(eq(waMessages.contactId, contactId)).orderBy(waMessages.createdAt); }

let owner: Awaited<ReturnType<typeof makeUser>>;
let seller: Awaited<ReturnType<typeof makeUser>>;

beforeAll(async () => {
  Object.assign(process.env, { WHATSAPP_ACCESS_TOKEN: "EAAG-teste", WHATSAPP_PHONE_NUMBER_ID: PHONE_ID, WHATSAPP_APP_SECRET: "segredo-do-app-de-teste", WHATSAPP_VERIFY_TOKEN: "verifica-123" });
  owner = await makeUser("direcao", { name: "Dono WhatsApp" });
  seller = await makeUser("comercial", { name: "Vendedora WhatsApp" });
});
beforeEach(async () => { await db().delete(settings).where(eq(settings.key, WA_CONFIG_KEY)); mockMeta(); });
afterEach(() => setProviderOverride(null));
afterAll(() => setWhatsAppFetch(null));

describe("segurança do webhook", () => {
  it("aceita só corpo assinado com o segredo do app e responde ao desafio com o token certo", () => {
    const raw = JSON.stringify({ a: 1 });
    const sig = "sha256=" + createHmac("sha256", "segredo-do-app-de-teste").update(raw).digest("hex");
    expect(signatureOk(raw, sig)).toBe(true);
    expect(signatureOk(raw + " ", sig)).toBe(false);
    expect(signatureOk(raw, "sha256=00")).toBe(false);
    expect(signatureOk(raw, null)).toBe(false);
    expect(verifyChallenge(new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "verifica-123", "hub.challenge": "42" }))).toBe("42");
    expect(verifyChallenge(new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "errado", "hub.challenge": "42" }))).toBeNull();
  });

  it("reconhece pedidos de descadastro e o formato da resposta da IA", () => {
    expect(isOptOut("SAIR")).toBe(true);
    expect(isOptOut(" Parar! ")).toBe(true);
    expect(isOptOut("quero sair do plano atual")).toBe(false);
    expect(parseAgentReply("nada aqui")).toBeNull();
    expect(parseAgentReply('{"resposta":"","transferir":false}')).toBeNull();
    expect(parseAgentReply('ok {"resposta":"Oi","linha":"inventada","consentimento":"talvez"}')).toMatchObject({ resposta: "Oi", linha: null, consentimento: null });
  });
});

describe("atendimento pelo agente", () => {
  it("grava a mensagem (sem duplicar), responde com a IA e marca como lida", async () => {
    const wa = phone();
    const p = inbound(wa, "Oi, vocês fazem vídeo institucional?", { id: `wamid.in.dup.${uid()}` });
    const r1 = await handleWebhook(db(), p);
    const r2 = await handleWebhook(db(), p);
    expect(r1.received).toBe(1);
    expect(r2.received).toBe(0);
    const c = await contactOf(wa);
    expect(r1.toReply).toEqual([c.id]);
    expect(c.profileName).toBe("Maria Teste");

    const ai = new ScriptedProvider([reply({ resposta: "Olá! Sou o assistente virtual da Bluemotion. Fazemos sim. Qual é o seu nome?" })]);
    setProviderOverride({ provider: ai });
    expect(await processContact(db(), c.id)).toBe("respondido");
    const sys = ai.requests[0].system as string;
    expect(sys).toContain("assistente virtual");
    expect(sys).toContain("Blue Start");
    expect(JSON.stringify(ai.requests[0].messages)).toContain("vídeo institucional");
    expect(sends()).toHaveLength(1);
    expect(sends()[0].body).toMatchObject({ to: wa, type: "text" });
    expect(calls.some((x) => x.body.status === "read")).toBe(true);
    const msgs = await messagesOf(c.id);
    expect(msgs.map((m) => m.author)).toEqual(["cliente", "agente"]);
    expect(msgs[1].waMessageId).toMatch(/^wamid\.out\./);
    // Sem mensagem nova, não responde de novo.
    expect(await processContact(db(), c.id)).toBe("nada");
  });

  it("registra o lead no CRM e avisa a equipe", async () => {
    const wa = phone();
    const empresa = `Padaria Sol ${uid()}`;
    await handleWebhook(db(), inbound(wa, "Sou a Ana, da " + empresa + ", quero vídeos para o Instagram"));
    const c = await contactOf(wa);
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Obrigado, Ana! A equipe comercial vai te chamar por aqui para montar a proposta.", nome: "Ana", empresa, interesse: "Vídeos para o Instagram", linha: "audiovisual", avisar_equipe: true, motivo: "Ana quer vídeos para o Instagram da padaria." })]) });
    expect(await processContact(db(), c.id)).toBe("respondido");
    const after = await contactOf(wa);
    expect(after.name).toBe("Ana");
    const [co] = await db().select().from(companies).where(eq(companies.id, after.companyId!));
    expect(co).toMatchObject({ name: empresa, status: "lead", source: "WhatsApp", phone: `+${wa}`, createdVia: "integration" });
    const [opp] = await db().select({ o: opportunities, stage: pipelineStages.key }).from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId)).where(eq(opportunities.id, after.opportunityId!));
    expect(opp.stage).toBe("primeiro_contato");
    expect(opp.o.businessLines).toEqual(["audiovisual"]);
    const acts = await db().select().from(activities).where(and(eq(activities.companyId, co.id), eq(activities.type, "whatsapp")));
    expect(acts.map((a) => a.subject)).toEqual(expect.arrayContaining(["Primeiro contato pelo WhatsApp", "Resumo do atendimento pelo WhatsApp"]));
    const n = await db().select().from(notifications).where(and(eq(notifications.userId, seller.userId!), eq(notifications.entityId, c.id)));
    expect(n.some((x) => x.kind === "whatsapp_lead")).toBe(true);
    expect(after.mode).toBe("agente"); // avisar a equipe não tira o agente da conversa
  });

  it("passa para a equipe quando o agente pede e fica quieto depois", async () => {
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Quero falar com uma pessoa, tenho uma reclamação"));
    const c = await contactOf(wa);
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Entendi. Alguém da equipe vai continuar por aqui.", transferir: true, motivo: "Reclamação; pediu atendimento humano." })]) });
    expect(await processContact(db(), c.id)).toBe("transferido");
    expect((await contactOf(wa)).mode).toBe("humano");
    const r = await handleWebhook(db(), inbound(wa, "Alô?"));
    expect(r.toReply).toEqual([]);
    const n = await db().select().from(notifications).where(and(eq(notifications.userId, owner.userId!), eq(notifications.entityId, c.id)));
    expect(n.map((x) => x.kind)).toEqual(expect.arrayContaining(["whatsapp_handoff", "whatsapp_message"]));
  });

  it("SAIR descadastra na hora e só confirma", async () => {
    const wa = phone();
    const r = await handleWebhook(db(), inbound(wa, "SAIR"));
    expect(r.toReply).toEqual([]);
    const c = await contactOf(wa);
    expect(c.consent).toBe("recusado");
    expect(sends()).toHaveLength(1);
    expect(sends()[0].body.text.body).toContain("não vai mais receber");
  });

  it("registra a permissão só quando a pessoa aceita", async () => {
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Pode sim, manda novidades"));
    const c = await contactOf(wa);
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Combinado! Para parar, é só escrever SAIR.", consentimento: "aceitou", perguntou_consentimento: true })]) });
    await processContact(db(), c.id);
    const after = await contactOf(wa);
    expect(after.consent).toBe("aceito");
    expect(after.consentSource).toContain("Aceitou");
    expect(after.consentAskedAt).not.toBeNull();
  });

  it("resposta fora do formato ou envio recusado: a conversa vai para a equipe", async () => {
    const wa1 = phone();
    await handleWebhook(db(), inbound(wa1, "Oi"));
    setProviderOverride({ provider: new ScriptedProvider([() => [text("Claro, posso ajudar!")]]) });
    expect(await processContact(db(), (await contactOf(wa1)).id)).toBe("transferido");
    expect(sends()).toHaveLength(0);

    const wa2 = phone();
    await handleWebhook(db(), inbound(wa2, "Oi"));
    mockMeta({ fail: true });
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Olá!" })]) });
    const c2 = await contactOf(wa2);
    expect(await processContact(db(), c2.id)).toBe("transferido");
    const out = (await messagesOf(c2.id)).find((m) => m.direction === "out")!;
    expect(out.status).toBe("falhou");
    expect(out.error).toContain("131047");
    expect((await contactOf(wa2)).mode).toBe("humano");
  });

  it("não responde fora da janela de 24 h, nem a equipe consegue", async () => {
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Oi", { at: Date.now() - 25 * 3_600_000 }));
    const c = await contactOf(wa);
    setProviderOverride({ provider: new ScriptedProvider([]) });
    expect(await processContact(db(), c.id)).toBe("janela_fechada");
    await expect(replyAsHuman(db(), seller, c.id, "Olá")).rejects.toThrow(ValidationError);
  });

  it("a rede de segurança do worker responde o que ficou pendente", async () => {
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Tem horário amanhã?", { at: Date.now() - 60_000 }));
    const pending = await contactOf(wa);
    expect(await processPendingConversations(db(), 50)).not.toHaveProperty("respondido"); // chegou agora: a resposta imediata cuida
    await db().update(waMessages).set({ createdAt: new Date(Date.now() - 60_000) }).where(eq(waMessages.contactId, pending.id));
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Vou verificar com a equipe." }), reply({ resposta: "x" }), reply({ resposta: "x" }), reply({ resposta: "x" })]) });
    const r = await processPendingConversations(db(), 50);
    expect(r.respondido ?? 0).toBeGreaterThanOrEqual(1);
    const c = await contactOf(wa);
    expect((await messagesOf(c.id)).some((m) => m.author === "agente")).toBe(true);
  });
});

describe("custo, teto e equipe", () => {
  it("custo vem da Meta por mensagem; situação não regride", async () => {
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Oi"));
    const c = await contactOf(wa);
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Olá!" })]) });
    await processContact(db(), c.id);
    const out = (await messagesOf(c.id)).find((m) => m.direction === "out")!;
    await handleWebhook(db(), status(out.waMessageId!, "read"));
    await handleWebhook(db(), status(out.waMessageId!, "delivered", { pricing: { billable: true, pricing_model: "PMP", category: "service", type: "regular" } }));
    const [m] = await db().select().from(waMessages).where(eq(waMessages.id, out.id));
    expect(m).toMatchObject({ status: "lida", pricingCategory: "service", pricingType: "regular", costE4: 350 });

    await handleWebhook(db(), inbound(wa, "Obrigada"));
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Por nada!" })]) });
    await processContact(db(), c.id);
    const out2 = (await messagesOf(c.id)).filter((x) => x.direction === "out").at(-1)!;
    await handleWebhook(db(), status(out2.waMessageId!, "sent", { pricing: { category: "service", type: "free_customer_service" } }));
    const [m2] = await db().select().from(waMessages).where(eq(waMessages.id, out2.id));
    expect(m2.costE4).toBe(0);
  });

  it("no teto do mês o agente para, sem chamar a IA, e a equipe é avisada", async () => {
    await saveWaConfig(db(), owner, { autoReply: true, monthlyCap: "0,01", followupEnabled: false } as never);
    const cfg = await getWaConfig(db());
    expect(cfg.monthlyCapCents).toBe(1);
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Oi"));
    const c = await contactOf(wa);
    // Garante gasto acima de R$ 0,01 no mês.
    await db().insert(waMessages).values({ contactId: c.id, direction: "out", kind: "text", body: "antiga", author: "agente", status: "entregue", costE4: 3217, createdAt: new Date(Date.now() - 3_600_000) });
    expect(await monthSpendE4(db(), cfg)).toBeGreaterThanOrEqual(3217);
    // A mensagem antiga é anterior à do cliente? Garante que a última é a dele.
    await handleWebhook(db(), inbound(wa, "Alguém aí?"));
    const ai = new ScriptedProvider([]);
    setProviderOverride({ provider: ai });
    expect(await processContact(db(), c.id)).toBe("teto");
    expect(ai.requests).toHaveLength(0);
    expect((await contactOf(wa)).mode).toBe("humano");
  });

  it("equipe assume, responde e devolve; só a direção configura", async () => {
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Preciso de um orçamento"));
    const c = await contactOf(wa);
    await db().transaction((tx) => takeOver(tx, seller, c.id));
    expect((await contactOf(wa)).mode).toBe("humano");
    await replyAsHuman(db(), seller, c.id, "Oi! Aqui é a Carla, do comercial.");
    const last = (await messagesOf(c.id)).at(-1)!;
    expect(last).toMatchObject({ author: "equipe", userId: seller.userId, status: "enviada" });
    await db().transaction((tx) => releaseToAgent(tx, seller, c.id));
    expect((await contactOf(wa)).mode).toBe("agente");
    await expect(db().transaction((tx) => saveWaConfig(tx, seller, { autoReply: false, followupEnabled: false } as never))).rejects.toThrow(ForbiddenError);
  });

  it("retomada: desligada por padrão, exige modelo e teto, e só alcança quem aceitou", async () => {
    expect((await runFollowups(db())).skipped).toBe("desligada");
    await expect(saveWaConfig(db(), owner, { autoReply: true, followupEnabled: true, templateName: "retomar_conversa", monthlyCap: "" } as never)).rejects.toThrow(ValidationError);
    await expect(saveWaConfig(db(), owner, { autoReply: true, followupEnabled: true, templateName: "Retomar Conversa", monthlyCap: "50" } as never)).rejects.toThrow(ValidationError);
    await saveWaConfig(db(), owner, { autoReply: true, followupEnabled: true, templateName: "retomar_conversa", language: "pt_BR", useName: true, afterHours: 48, maxPerContact: 1, monthlyCap: "1.000,00" } as never);

    const yes = phone(), no = phone();
    const old = Date.now() - 50 * 3_600_000;
    await handleWebhook(db(), inbound(yes, "Oi", { at: old, name: "Joana Silva" }));
    await handleWebhook(db(), inbound(no, "Oi", { at: old }));
    await db().update(waContacts).set({ consent: "aceito", consentAt: new Date(old) }).where(eq(waContacts.waId, yes));
    calls = [];
    const r = await runFollowups(db(), 500);
    const mine = sends().filter((s) => s.body.to === yes || s.body.to === no);
    expect(mine).toHaveLength(1);
    expect(mine[0].body).toMatchObject({ to: yes, type: "template", template: { name: "retomar_conversa", language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: "Joana" }] }] } });
    expect(r.sent).toBeGreaterThanOrEqual(1);
    calls = [];
    await runFollowups(db(), 500);
    expect(sends().filter((s) => s.body.to === yes)).toHaveLength(0); // uma vez só
  });
});

describe("número no aplicativo WhatsApp Business (coexistência) e 360dialog", () => {
  function echo(to: string, body: string, id = `wamid.echo.${uid()}`): WebhookPayload {
    return { entry: [{ changes: [{ field: "smb_message_echoes", value: { metadata: { phone_number_id: PHONE_ID }, message_echoes: [{ from: "5519000000000", to, id, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body } } as never] } }] }] };
  }

  it("resposta da equipe pelo celular entra na conversa, cala o agente e ele volta depois da pausa", async () => {
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Bom dia, quanto custa o painel?"));
    const c = await contactOf(wa);
    const id = `wamid.echo.${uid()}`;
    const r = await handleWebhook(db(), echo(wa, "Bom dia! Já te mando a tabela.", id));
    expect(r.echoes).toBe(1);
    expect((await handleWebhook(db(), echo(wa, "Bom dia! Já te mando a tabela.", id))).echoes).toBe(0); // repetido
    const paused = await contactOf(wa);
    expect(paused.mode).toBe("humano");
    expect(paused.handoffReason).toContain("aplicativo");
    expect(paused.autoResumeAt!.getTime()).toBeGreaterThan(Date.now() + 11 * 3_600_000);
    const last = (await messagesOf(c.id)).at(-1)!;
    expect(last).toMatchObject({ direction: "out", author: "app", costE4: 0, pricingType: "app" });
    // Respondida: o agente não responde a mensagem que a equipe já respondeu.
    setProviderOverride({ provider: new ScriptedProvider([]) });
    expect(await processContact(db(), c.id)).toBe("humano");

    // Dentro da pausa, mensagem nova vai para a equipe.
    expect((await handleWebhook(db(), inbound(wa, "Obrigado!"))).toReply).toEqual([]);
    // Pausa vencida: mensagem nova volta para o agente.
    await db().update(waContacts).set({ autoResumeAt: new Date(Date.now() - 1000) }).where(eq(waContacts.id, c.id));
    const back = await handleWebhook(db(), inbound(wa, "Ainda está aí?"));
    expect(back.toReply).toEqual([c.id]);
    expect((await contactOf(wa))).toMatchObject({ mode: "agente", autoResumeAt: null });

    // Assumir pelo sistema é definitivo: sem volta automática.
    await handleWebhook(db(), echo(wa, "Oi de novo"));
    await db().transaction((tx) => takeOver(tx, seller, c.id));
    expect((await contactOf(wa)).autoResumeAt).toBeNull();
  });

  it("pausa configurável pela direção", async () => {
    await saveWaConfig(db(), owner, { autoReply: true, followupEnabled: false, appPauseHours: 2 } as never);
    const wa = phone();
    await handleWebhook(db(), inbound(wa, "Oi"));
    await handleWebhook(db(), echo(wa, "Oi, tudo bem?"));
    const c = await contactOf(wa);
    expect(c.autoResumeAt!.getTime()).toBeLessThan(Date.now() + 2 * 3_600_000 + 5_000);
    expect(c.autoResumeAt!.getTime()).toBeGreaterThan(Date.now() + 2 * 3_600_000 - 60_000);
  });

  it("360dialog só com a chave: escolhe o provedor e gera o segredo do webhook sozinho", async () => {
    const saved = process.env.WHATSAPP_ACCESS_TOKEN;
    process.env.WHATSAPP_D360_API_KEY = "d360-so-a-chave";
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    try {
      expect(whatsappConfigured()).toBe(true);
      await connectD360Webhook("https://exemplo.up.railway.app/api/whatsapp/webhook");
      const secret = calls[0].body.headers[WEBHOOK_HEADER] as string;
      expect(secret).toMatch(/^[0-9a-f]{48}$/);
      expect(webhookAuthOk("{}", new Headers({ [WEBHOOK_HEADER]: secret }))).toBe(true);
      expect(webhookAuthOk("{}", new Headers({ [WEBHOOK_HEADER]: secret.slice(1) + "0" }))).toBe(false);
      process.env.WHATSAPP_D360_API_KEY = "outra-chave";
      expect(webhookAuthOk("{}", new Headers({ [WEBHOOK_HEADER]: secret }))).toBe(false); // chave nova, segredo novo
    } finally {
      delete process.env.WHATSAPP_D360_API_KEY;
      process.env.WHATSAPP_ACCESS_TOKEN = saved;
    }
  });

  it("360dialog: envia pela API do parceiro, aceita só o webhook com o cabeçalho secreto e conecta o webhook", async () => {
    const saved = { ...process.env };
    Object.assign(process.env, { WHATSAPP_PROVIDER: "360dialog", WHATSAPP_D360_API_KEY: "d360-chave-teste", WHATSAPP_WEBHOOK_SECRET: "segredo-do-webhook-1234567890" });
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    try {
      expect(whatsappConfigured()).toBe(true);
      const h = new Headers({ [WEBHOOK_HEADER]: "segredo-do-webhook-1234567890" });
      expect(webhookAuthOk("{}", h)).toBe(true);
      expect(webhookAuthOk("{}", new Headers({ [WEBHOOK_HEADER]: "errado" }))).toBe(false);
      expect(webhookAuthOk("{}", new Headers())).toBe(false);

      await sendText({ waId: "5519999990000" }, "Olá");
      expect(calls[0].url).toBe("https://waba-v2.360dialog.io/messages");
      expect(calls[0].headers["D360-API-KEY"]).toBe("d360-chave-teste");
      expect(calls[0].headers.authorization).toBeUndefined();

      await connectD360Webhook("https://exemplo.up.railway.app/api/whatsapp/webhook");
      expect(calls[1].url).toBe("https://waba-v2.360dialog.io/v1/configs/webhook");
      expect(calls[1].body).toEqual({ url: "https://exemplo.up.railway.app/api/whatsapp/webhook", headers: { [WEBHOOK_HEADER]: "segredo-do-webhook-1234567890" } });
    } finally {
      for (const k of ["WHATSAPP_PROVIDER", "WHATSAPP_D360_API_KEY", "WHATSAPP_WEBHOOK_SECRET"]) delete process.env[k];
      Object.assign(process.env, { WHATSAPP_ACCESS_TOKEN: saved.WHATSAPP_ACCESS_TOKEN });
    }
  });
});

describe("Zernio (parceira usada pela Bluemotion)", () => {
  const withZernio = async (fn: () => Promise<void>) => {
    process.env.WHATSAPP_ZERNIO_API_KEY = "zk_teste_123";
    try { mockMeta(); await fn(); } finally { delete process.env.WHATSAPP_ZERNIO_API_KEY; setWhatsAppFetch(null); mockMeta(); zernioWebhooks = []; }
  };
  const received = (waId: string, conv: string, text: string, wamid = `wamid.z.in.${uid()}`) => ({
    id: `evt-${uid()}`, event: "message.received", timestamp: new Date().toISOString(),
    message: { id: `m-${uid()}`, conversationId: conv, platform: "whatsapp", platformMessageId: wamid, direction: "incoming" as const, text, attachments: [], sentAt: new Date().toISOString(), sender: { id: waId, name: "Carla Souza", phoneNumber: `+${waId}` } },
    conversation: { id: conv, participantId: waId, participantName: "Carla Souza" }, account: { id: "acc-zernio-1", accountId: "acc-zernio-1", platform: "whatsapp" },
  });
  const sent = (conv: string, waId: string, wamid: string, extra: Record<string, unknown>) => ({
    id: `evt-${uid()}`, event: "message.sent",
    message: { id: `m-${uid()}`, conversationId: conv, platform: "whatsapp", platformMessageId: wamid, direction: "outgoing" as const, text: "Oi! Já te respondo.", attachments: [], sentAt: new Date().toISOString(), sender: { id: "acc-zernio-1" }, ...extra },
    conversation: { id: conv, participantId: waId }, account: { id: "acc-zernio-1", platform: "whatsapp" },
  });

  it("recebe pela Zernio, responde na conversa certa, ignora o eco do próprio envio e pausa quando a equipe responde no celular", () => withZernio(async () => {
    expect(waProvider()).toBe("zernio");
    expect(whatsappConfigured()).toBe(true);
    const wa = phone(), conv = `conv-${uid()}`;
    const ev = received(wa, conv, "Oi, quero anunciar no painel do shopping");
    const raw = JSON.stringify(ev);
    const sig = createHmac("sha256", webhookSecret("zernio")!).update(raw).digest("hex");
    expect(webhookAuthOk(raw, new Headers({ "x-zernio-signature": sig }))).toBe(true);
    expect(webhookAuthOk(raw, new Headers({ "x-zernio-signature": sig.replace(/.$/, sig.endsWith("0") ? "1" : "0") }))).toBe(false);
    expect(webhookAuthOk(raw, new Headers())).toBe(false);

    const r = await handleZernioEvent(db(), ev);
    expect(r.received).toBe(1);
    expect((await handleZernioEvent(db(), ev)).received).toBe(0); // repetido
    const c = await contactOf(wa);
    expect(c).toMatchObject({ providerConversationId: conv, profileName: "Carla Souza" });
    expect(r.toReply).toEqual([c.id]);

    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Olá, Carla! Sou o assistente virtual da Bluemotion." })]) });
    expect(await processContact(db(), c.id)).toBe("respondido");
    const post = calls.find((x) => x.url.endsWith(`/v1/inbox/conversations/${conv}/messages`))!;
    expect(post.body).toEqual({ accountId: "acc-zernio-1", message: "Olá, Carla! Sou o assistente virtual da Bluemotion." });
    expect(post.headers.authorization).toBe("Bearer zk_teste_123");
    expect(calls.some((x) => x.body?.status === "read")).toBe(false); // coexistência: a leitura é do celular
    const out = (await messagesOf(c.id)).find((m) => m.author === "agente")!;
    expect(out.waMessageId).toMatch(/^wamid\.out\./);

    // O eco do envio do próprio sistema (sentVia api) não conta como resposta da equipe.
    expect((await handleZernioEvent(db(), sent(conv, wa, out.waMessageId!, { source: "cloud_api", sentVia: "api" }))).echoes).toBe(0);
    expect((await contactOf(wa)).mode).toBe("agente");
    // Entrega com custo.
    await handleZernioEvent(db(), { ...sent(conv, wa, out.waMessageId!, {}), event: "message.delivered", pricing: { billable: true, category: "service", type: "regular" } } as never);
    const [m] = await db().select().from(waMessages).where(eq(waMessages.id, out.id));
    expect(m).toMatchObject({ status: "entregue", costE4: 350 });

    // Resposta pelo celular: entra como equipe e cala o agente.
    expect((await handleZernioEvent(db(), sent(conv, wa, `wamid.app.${uid()}`, { source: "whatsapp_business_app", sentVia: null }))).echoes).toBe(1);
    const paused = await contactOf(wa);
    expect(paused).toMatchObject({ mode: "humano", handoffReason: APP_PAUSE_REASON });
    expect((await messagesOf(c.id)).at(-1)).toMatchObject({ author: "app", costE4: 0 });
    // Resposta pelo painel da Zernio também.
    await handleZernioEvent(db(), sent(conv, wa, `wamid.panel.${uid()}`, { source: "cloud_api", sentVia: "human" }));
    expect((await messagesOf(c.id)).at(-1)).toMatchObject({ author: "painel" });
  }));

  it("falha de envio na Zernio passa a conversa para a equipe com o motivo", () => withZernio(async () => {
    const wa = phone(), conv = `conv-${uid()}`;
    await handleZernioEvent(db(), received(wa, conv, "Oi"));
    mockMeta({ fail: true });
    setProviderOverride({ provider: new ScriptedProvider([reply({ resposta: "Olá!" })]) });
    const c = await contactOf(wa);
    expect(await processContact(db(), c.id)).toBe("transferido");
    const failed = (await messagesOf(c.id)).find((m) => m.direction === "out")!;
    expect(failed.status).toBe("falhou");
    expect(failed.error).toContain("131047");
  }));

  it("conecta o webhook na Zernio (cria e depois atualiza) e abre conversa com modelo quando não há conversa", () => withZernio(async () => {
    const url = "https://exemplo.up.railway.app/api/whatsapp/webhook";
    const r1 = await connectZernioWebhook(url);
    expect(r1).toMatchObject({ account: "Marketing Bluemotion", webhookId: "wh-1", updated: false });
    const created = calls.find((x) => x.url.endsWith("/v1/webhooks/settings") && x.method === "POST")!;
    expect(created.body).toEqual({ name: "BluemotionOS", url, secret: webhookSecret("zernio"), events: [...ZERNIO_EVENTS], accountIds: ["acc-zernio-1"] });
    expect(calls.some((x) => x.url.endsWith("/v1/webhooks/test") && x.body.webhookId === "wh-1")).toBe(true);

    zernioWebhooks = [{ _id: "wh-9", url }];
    calls = [];
    const r2 = await connectZernioWebhook(url);
    expect(r2.updated).toBe(true);
    expect(calls.find((x) => x.method === "PUT")!.body).toMatchObject({ webhookId: "wh-9", isActive: true });

    calls = [];
    const t = await sendTemplate({ waId: "5519977776666" }, "retomar_conversa", "pt_BR", ["Ana"]);
    expect(t.conversationId).toMatch(/^conv-new-/);
    expect(calls.at(-1)!.body).toEqual({ accountId: "acc-zernio-1", participantId: "5519977776666", templateName: "retomar_conversa", templateLanguage: "pt_BR", templateParams: ["Ana"] });
  }));
});
