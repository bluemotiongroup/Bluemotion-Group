import { createHmac } from "node:crypto";
import { safeEqual } from "../crypto";
import { logger } from "../logger";

/**
 * Cliente mínimo da API oficial do WhatsApp (Cloud API). Três caminhos:
 * - "meta": direto na Meta (developers.facebook.com/documentation/business-messaging/whatsapp, consultado em 14/12/2026):
 *   POST graph.facebook.com/{versão}/{PHONE_NUMBER_ID}/messages com token Bearer; webhook verificado por hub.verify_token e
 *   assinado com X-Hub-Signature-256 (HMAC-SHA256 com o segredo do app).
 * - "360dialog": parceiro oficial da Meta (docs.360dialog.com, 15/12/2026): POST waba-v2.360dialog.io/messages com o cabeçalho
 *   D360-API-KEY; webhook por POST /v1/configs/webhook com um cabeçalho secreto do sistema.
 * - "zernio": parceira oficial da Meta usada pela Bluemotion para o número do aplicativo WhatsApp Business (coexistência).
 *   docs.zernio.com e SDK @zernio/node 0.4.193, consultados em 15/12/2026: base https://zernio.com/api, Authorization Bearer;
 *   resposta em POST /v1/inbox/conversations/{conversationId}/messages {accountId, message}; conversa nova (modelo) em
 *   POST /v1/inbox/conversations {accountId, participantId, templateName, templateLanguage, templateParams}; webhook criado em
 *   /v1/webhooks/settings com um segredo nosso e assinado em X-Zernio-Signature (HMAC-SHA256 hex do corpo bruto).
 * Os segredos ficam só nas variáveis do servidor.
 */
export class WhatsAppError extends Error {
  constructor(message: string, public status: number | null, public code: number | string | null = null) { super(message); }
}

let fetchOverride: typeof fetch | null = null;
let zernioAccountCache: { id: string; name: string } | null = null;
/** Usado nos testes para simular a Meta/parceiros sem rede. */
export function setWhatsAppFetch(f: typeof fetch | null) { fetchOverride = f; zernioAccountCache = null; }

export type WaProvider = "meta" | "360dialog" | "zernio";
/** WHATSAPP_PROVIDER decide; sem ela, a chave de um parceiro presente escolhe o parceiro. */
export const waProvider = (): WaProvider => {
  const p = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase();
  if (p === "360dialog" || p === "meta" || p === "zernio") return p;
  if (process.env.WHATSAPP_ZERNIO_API_KEY) return "zernio";
  if (process.env.WHATSAPP_D360_API_KEY) return "360dialog";
  return "meta";
};
export const PROVIDER_LABEL: Record<WaProvider, string> = { meta: "Meta (direto)", "360dialog": "360dialog (parceiro oficial da Meta)", zernio: "Zernio (parceira oficial da Meta)" };
const D360 = "https://waba-v2.360dialog.io";
const zernioBase = () => (process.env.ZERNIO_API_BASE || "https://zernio.com/api").replace(/\/$/, "");
/** Cabeçalho secreto que a 360dialog envia em cada chamada do webhook (definido pelo próprio sistema ao conectar). */
export const WEBHOOK_HEADER = "x-bluemotion-webhook";
export const ZERNIO_EVENTS = ["message.received", "message.sent", "message.delivered", "message.read", "message.failed"] as const;

const partnerKey = (p: WaProvider) => (p === "zernio" ? process.env.WHATSAPP_ZERNIO_API_KEY : p === "360dialog" ? process.env.WHATSAPP_D360_API_KEY : undefined);

/**
 * Segredo do webhook dos parceiros: WHATSAPP_WEBHOOK_SECRET, se definido; senão, derivado da chave do parceiro com a
 * ENCRYPTION_KEY do servidor (ninguém precisa inventar nem copiar). Se a chave mudar, basta clicar em "Conectar" de novo.
 */
export function webhookSecret(p: WaProvider = waProvider()): string | null {
  const explicit = process.env.WHATSAPP_WEBHOOK_SECRET;
  if (explicit) return explicit.length >= 16 ? explicit : null;
  const key = partnerKey(p), base = process.env.ENCRYPTION_KEY;
  if (!key || !base) return null;
  return createHmac("sha256", base).update(`whatsapp-webhook:${p}:${key}`).digest("hex").slice(0, 48);
}

export function missingWhatsAppVars(p: WaProvider = waProvider()) {
  if (p === "zernio" || p === "360dialog") {
    const keyVar = p === "zernio" ? "WHATSAPP_ZERNIO_API_KEY" : "WHATSAPP_D360_API_KEY";
    if (!process.env[keyVar]) return [keyVar];
    return webhookSecret(p) ? [] : ["WHATSAPP_WEBHOOK_SECRET (16+ caracteres) ou ENCRYPTION_KEY"];
  }
  return ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"].filter((k) => !process.env[k]);
}
export const whatsappConfigured = () => missingWhatsAppVars().length === 0;

const version = () => process.env.WHATSAPP_GRAPH_VERSION || "v26.0";
const hmacHex = (secret: string, raw: string) => createHmac("sha256", secret).update(raw, "utf8").digest("hex");

/** Confere a assinatura da Meta contra o corpo bruto. Sem segredo configurado, nada é aceito. */
export function signatureOk(rawBody: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  return safeEqual(header.slice(7), hmacHex(secret, rawBody));
}

/** Autentica a chamada do webhook conforme o provedor. */
export function webhookAuthOk(rawBody: string, headers: Headers) {
  const p = waProvider();
  if (p === "zernio") {
    const secret = webhookSecret(p);
    const sig = headers.get("x-zernio-signature") ?? headers.get("x-late-signature") ?? "";
    return Boolean(secret && sig && safeEqual(sig.toLowerCase(), hmacHex(secret, rawBody)));
  }
  if (p === "360dialog") {
    const secret = webhookSecret(p);
    return Boolean(secret && safeEqual(headers.get(WEBHOOK_HEADER) ?? "", secret));
  }
  return signatureOk(rawBody, headers.get("x-hub-signature-256"));
}

export function verifyChallenge(params: URLSearchParams): string | null {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token) return null;
  if (params.get("hub.mode") !== "subscribe") return null;
  const given = params.get("hub.verify_token") ?? "";
  if (!safeEqual(given, token)) return null;
  return params.get("hub.challenge");
}

async function call<T>(url: string, body?: unknown, method = "POST"): Promise<T> {
  const p = waProvider();
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (p === "zernio" || p === "360dialog") {
    const key = partnerKey(p);
    if (!key) throw new WhatsAppError("WhatsApp não configurado", null);
    if (p === "zernio") headers.authorization = `Bearer ${key}`;
    else headers["D360-API-KEY"] = key;
  } else {
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    if (!token) throw new WhatsAppError("WhatsApp não configurado", null);
    headers.authorization = `Bearer ${token}`;
  }
  const f = fetchOverride ?? fetch;
  let res: Response;
  try {
    res = await f(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new WhatsAppError(`Falha de rede com o WhatsApp: ${(e as Error).message}`, null);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    // Meta/360dialog: { error: { message, code, error_data } }. Zernio: { error: "texto", code, platformError, details }.
    const err = typeof json.error === "object" && json.error ? json.error : (json.meta as Record<string, any> | undefined);
    const platform = json.platformError as Record<string, any> | undefined;
    const msg = (typeof json.error === "string" ? json.error : null) || err?.error_data?.details || err?.message || err?.developer_message
      || platform?.message || res.statusText || JSON.stringify(json).slice(0, 200);
    const code = err?.code ?? platform?.code ?? json.code ?? null;
    logger.warn({ status: res.status, code, msg, provider: p }, "WhatsApp recusou a chamada");
    throw new WhatsAppError(`WhatsApp ${res.status}: ${msg}${code && !String(msg).includes(String(code)) ? ` (${code})` : ""}`, res.status, code);
  }
  return json as T;
}

function messagesUrl() {
  if (waProvider() === "360dialog") return `${D360}/messages`;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneId) throw new WhatsAppError("WhatsApp não configurado", null);
  return `https://graph.facebook.com/${version()}/${encodeURIComponent(phoneId)}/messages`;
}

/** Conta do WhatsApp na Zernio: WHATSAPP_ZERNIO_ACCOUNT_ID ou a única conta de WhatsApp ativa da chave (descoberta uma vez). */
export async function zernioAccount(): Promise<{ id: string; name: string }> {
  const fixed = process.env.WHATSAPP_ZERNIO_ACCOUNT_ID;
  if (fixed) return { id: fixed, name: fixed };
  if (zernioAccountCache) return zernioAccountCache;
  const r = await call<{ accounts?: { _id: string; platform: string; isActive?: boolean; displayName?: string; username?: string }[] }>(`${zernioBase()}/v1/accounts?platform=whatsapp`, undefined, "GET");
  const list = (r.accounts ?? []).filter((a) => a.platform === "whatsapp" && a.isActive !== false);
  if (list.length === 0) throw new WhatsAppError("Nenhuma conta de WhatsApp ativa nesta chave da Zernio", null);
  if (list.length > 1) throw new WhatsAppError(`Há ${list.length} contas de WhatsApp na Zernio: defina WHATSAPP_ZERNIO_ACCOUNT_ID com a da Bluemotion`, null);
  zernioAccountCache = { id: list[0]._id, name: list[0].displayName || list[0].username || list[0]._id };
  return zernioAccountCache;
}

/** Para quem enviar: o número (Meta/360dialog) e, na Zernio, a conversa já existente. */
export type WaTarget = { waId: string; conversationId?: string | null };
export type SendOutcome = { id: string | null; conversationId: string | null };
type MetaSend = { messages?: { id: string }[] };
type ZernioSend = { data?: { messageId?: string; conversationId?: string } };
const fromZernio = (r: ZernioSend, fallback: string | null | undefined): SendOutcome => ({ id: r.data?.messageId ?? null, conversationId: r.data?.conversationId ?? fallback ?? null });

/** Texto livre: só dentro da janela de 24 h aberta pela última mensagem do cliente. */
export async function sendText(to: WaTarget, body: string): Promise<SendOutcome> {
  const text = body.slice(0, 4096);
  if (waProvider() === "zernio") {
    const { id: accountId } = await zernioAccount();
    if (to.conversationId) {
      return fromZernio(await call<ZernioSend>(`${zernioBase()}/v1/inbox/conversations/${encodeURIComponent(to.conversationId)}/messages`, { accountId, message: text }), to.conversationId);
    }
    return fromZernio(await call<ZernioSend>(`${zernioBase()}/v1/inbox/conversations`, { accountId, participantId: to.waId, message: text }), null);
  }
  const r = await call<MetaSend>(messagesUrl(), { messaging_product: "whatsapp", recipient_type: "individual", to: to.waId, type: "text", text: { preview_url: true, body: text } });
  return { id: r.messages?.[0]?.id ?? null, conversationId: null };
}

/** Modelo aprovado no WhatsApp Manager: única forma de a empresa iniciar conversa (e só com permissão da pessoa). */
export async function sendTemplate(to: WaTarget, name: string, language: string, params: string[]): Promise<SendOutcome> {
  const components = params.length ? [{ type: "body", parameters: params.map((t) => ({ type: "text", text: t })) }] : [];
  if (waProvider() === "zernio") {
    const { id: accountId } = await zernioAccount();
    if (to.conversationId) {
      return fromZernio(await call<ZernioSend>(`${zernioBase()}/v1/inbox/conversations/${encodeURIComponent(to.conversationId)}/messages`, { accountId, template: { elements: [{ name, language, components }] } }), to.conversationId);
    }
    return fromZernio(await call<ZernioSend>(`${zernioBase()}/v1/inbox/conversations`, { accountId, participantId: to.waId, templateName: name, templateLanguage: language, templateParams: params }), null);
  }
  const r = await call<MetaSend>(messagesUrl(), { messaging_product: "whatsapp", recipient_type: "individual", to: to.waId, type: "template", template: { name, language: { code: language }, components } });
  return { id: r.messages?.[0]?.id ?? null, conversationId: null };
}

/**
 * Marca como lida (os dois tiques azuis). Na Zernio não faz nada: em número de coexistência quem controla a leitura é o
 * aplicativo do celular, e marcar no painel esconderia o não lido da equipe. Falha aqui não interrompe nada.
 */
export async function markRead(messageId: string) {
  if (waProvider() === "zernio") return;
  try { await call(messagesUrl(), { messaging_product: "whatsapp", status: "read", message_id: messageId }); } catch { /* sem efeito no atendimento */ }
}

/** 360dialog: aponta o webhook do número para este sistema, com o cabeçalho secreto. */
export async function connectD360Webhook(url: string) {
  if (waProvider() !== "360dialog") throw new WhatsAppError("Só se aplica ao provedor 360dialog", null);
  const secret = webhookSecret("360dialog");
  if (!secret) throw new WhatsAppError("Falta o segredo do webhook: defina ENCRYPTION_KEY ou WHATSAPP_WEBHOOK_SECRET (16+ caracteres)", null);
  await call(`${D360}/v1/configs/webhook`, { url, headers: { [WEBHOOK_HEADER]: secret } });
}

/** Zernio: cria (ou atualiza, se já existir para este endereço) o webhook com o segredo do sistema e manda um evento de teste. */
export async function connectZernioWebhook(url: string) {
  if (waProvider() !== "zernio") throw new WhatsAppError("Só se aplica ao provedor Zernio", null);
  const secret = webhookSecret("zernio");
  if (!secret) throw new WhatsAppError("Falta o segredo do webhook: defina ENCRYPTION_KEY ou WHATSAPP_WEBHOOK_SECRET (16+ caracteres)", null);
  const account = await zernioAccount();
  const base = zernioBase();
  const list = await call<{ webhooks?: { _id?: string; url?: string }[] }>(`${base}/v1/webhooks/settings`, undefined, "GET");
  const existing = (list.webhooks ?? []).find((w) => w.url === url);
  const body = { name: "BluemotionOS", url, secret, events: [...ZERNIO_EVENTS], accountIds: [account.id] };
  let webhookId: string | undefined;
  if (existing?._id) {
    await call(`${base}/v1/webhooks/settings`, { webhookId: existing._id, ...body, isActive: true }, "PUT");
    webhookId = existing._id;
  } else {
    const created = await call<{ webhook?: { _id?: string } }>(`${base}/v1/webhooks/settings`, body);
    webhookId = created.webhook?._id;
  }
  if (webhookId) await call(`${base}/v1/webhooks/test`, { webhookId }).catch(() => undefined);
  return { account: account.name, webhookId: webhookId ?? null, updated: Boolean(existing) };
}
