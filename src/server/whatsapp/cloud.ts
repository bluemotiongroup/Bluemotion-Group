import { createHmac } from "node:crypto";
import { safeEqual } from "../crypto";
import { logger } from "../logger";

/**
 * Cliente mínimo da API oficial do WhatsApp (Cloud API). Dois caminhos:
 * - "meta": direto na Meta (developers.facebook.com/documentation/business-messaging/whatsapp, consultado em 14/12/2026):
 *   POST graph.facebook.com/{versão}/{PHONE_NUMBER_ID}/messages com token Bearer; webhook verificado por hub.verify_token e
 *   assinado com X-Hub-Signature-256 (HMAC-SHA256 com o segredo do app).
 * - "360dialog": parceiro oficial da Meta, necessário para usar o número que já está no aplicativo WhatsApp Business
 *   (coexistência). docs.360dialog.com, consultado em 15/12/2026: POST waba-v2.360dialog.io/messages com o cabeçalho
 *   D360-API-KEY, mesmo formato de mensagem da Cloud API; webhook configurado por POST /v1/configs/webhook com url e
 *   cabeçalhos — o sistema envia um cabeçalho secreto e só aceita chamadas que o tragam.
 * Os segredos ficam só nas variáveis do servidor.
 */
export class WhatsAppError extends Error {
  constructor(message: string, public status: number | null, public code: number | null = null) { super(message); }
}

let fetchOverride: typeof fetch | null = null;
/** Usado nos testes para simular a Meta/360dialog sem rede. */
export function setWhatsAppFetch(f: typeof fetch | null) { fetchOverride = f; }

export type WaProvider = "meta" | "360dialog";
/** WHATSAPP_PROVIDER decide; sem ela, a chave da 360dialog presente já escolhe a 360dialog. */
export const waProvider = (): WaProvider => {
  const p = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase();
  if (p === "360dialog" || p === "meta") return p;
  return process.env.WHATSAPP_D360_API_KEY ? "360dialog" : "meta";
};
export const PROVIDER_LABEL: Record<WaProvider, string> = { meta: "Meta (direto)", "360dialog": "360dialog (parceiro oficial da Meta)" };
const D360 = "https://waba-v2.360dialog.io";
/** Cabeçalho secreto que a 360dialog envia em cada chamada do webhook (definido pelo próprio sistema ao conectar). */
export const WEBHOOK_HEADER = "x-bluemotion-webhook";

/**
 * Segredo do webhook da 360dialog: WHATSAPP_WEBHOOK_SECRET, se definido; senão, derivado da chave da API com a ENCRYPTION_KEY
 * do servidor (ninguém precisa inventar nem copiar). Se a chave da API mudar, a 360dialog apaga o webhook e o botão
 * "Conectar" grava o segredo novo.
 */
export function webhookSecret(): string | null {
  const explicit = process.env.WHATSAPP_WEBHOOK_SECRET;
  if (explicit) return explicit.length >= 16 ? explicit : null;
  const key = process.env.WHATSAPP_D360_API_KEY, base = process.env.ENCRYPTION_KEY;
  if (!key || !base) return null;
  return createHmac("sha256", base).update(`whatsapp-webhook:${key}`).digest("hex").slice(0, 48);
}

export function missingWhatsAppVars(p: WaProvider = waProvider()) {
  if (p === "360dialog") {
    if (!process.env.WHATSAPP_D360_API_KEY) return ["WHATSAPP_D360_API_KEY"];
    return webhookSecret() ? [] : ["WHATSAPP_WEBHOOK_SECRET (16+ caracteres) ou ENCRYPTION_KEY"];
  }
  return ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"].filter((k) => !process.env[k]);
}
export const whatsappConfigured = () => missingWhatsAppVars().length === 0;

const version = () => process.env.WHATSAPP_GRAPH_VERSION || "v26.0";

/** Confere a assinatura da Meta contra o corpo bruto. Sem segredo configurado, nada é aceito. */
export function signatureOk(rawBody: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return safeEqual(header.slice(7), expected);
}

/** Autentica a chamada do webhook conforme o provedor. */
export function webhookAuthOk(rawBody: string, headers: Headers) {
  if (waProvider() === "360dialog") {
    const secret = webhookSecret();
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

async function call<T>(url: string, body: unknown): Promise<T> {
  const p = waProvider();
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (p === "360dialog") {
    const key = process.env.WHATSAPP_D360_API_KEY;
    if (!key) throw new WhatsAppError("WhatsApp não configurado", null);
    headers["D360-API-KEY"] = key;
  } else {
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    if (!token) throw new WhatsAppError("WhatsApp não configurado", null);
    headers.authorization = `Bearer ${token}`;
  }
  const f = fetchOverride ?? fetch;
  let res: Response;
  try {
    res = await f(url, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (e) {
    throw new WhatsAppError(`Falha de rede com o WhatsApp: ${(e as Error).message}`, null);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    const err = (json.error ?? json.meta) as { message?: string; code?: number; error_data?: { details?: string }; developer_message?: string } | undefined;
    const msg = err?.error_data?.details || err?.message || err?.developer_message || res.statusText || JSON.stringify(json).slice(0, 200);
    logger.warn({ status: res.status, code: err?.code, msg, provider: p }, "WhatsApp recusou a chamada");
    throw new WhatsAppError(`WhatsApp ${res.status}: ${msg}`, res.status, err?.code ?? null);
  }
  return json as T;
}

function messagesUrl() {
  if (waProvider() === "360dialog") return `${D360}/messages`;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneId) throw new WhatsAppError("WhatsApp não configurado", null);
  return `https://graph.facebook.com/${version()}/${encodeURIComponent(phoneId)}/messages`;
}

type SendResult = { messages?: { id: string }[] };
const idOf = (r: SendResult) => r.messages?.[0]?.id ?? null;

/** Texto livre: só dentro da janela de 24 h aberta pela última mensagem do cliente. */
export async function sendText(to: string, body: string) {
  const r = await call<SendResult>(messagesUrl(), { messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: true, body: body.slice(0, 4096) } });
  return idOf(r);
}

/** Modelo aprovado no WhatsApp Manager: única forma de a empresa iniciar conversa (e só com permissão da pessoa). */
export async function sendTemplate(to: string, name: string, language: string, params: string[]) {
  const components = params.length ? [{ type: "body", parameters: params.map((t) => ({ type: "text", text: t })) }] : [];
  const r = await call<SendResult>(messagesUrl(), { messaging_product: "whatsapp", recipient_type: "individual", to, type: "template", template: { name, language: { code: language }, components } });
  return idOf(r);
}

/** Marca como lida (os dois tiques azuis). Falha aqui não interrompe nada. */
export async function markRead(messageId: string) {
  try { await call(messagesUrl(), { messaging_product: "whatsapp", status: "read", message_id: messageId }); } catch { /* sem efeito no atendimento */ }
}

/** 360dialog: aponta o webhook do número para este sistema, com o cabeçalho secreto. */
export async function connectD360Webhook(url: string) {
  if (waProvider() !== "360dialog") throw new WhatsAppError("Só se aplica ao provedor 360dialog", null);
  const secret = webhookSecret();
  if (!secret) throw new WhatsAppError("Falta o segredo do webhook: defina ENCRYPTION_KEY ou WHATSAPP_WEBHOOK_SECRET (16+ caracteres)", null);
  await call(`${D360}/v1/configs/webhook`, { url, headers: { [WEBHOOK_HEADER]: secret } });
}
