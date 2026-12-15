import { createHmac } from "node:crypto";
import { safeEqual } from "../crypto";
import { logger } from "../logger";

/**
 * Cliente mínimo da API oficial do WhatsApp (Cloud API da Meta). Consultado em 14/12/2026 em
 * developers.facebook.com/documentation/business-messaging/whatsapp: POST /{PHONE_NUMBER_ID}/messages com token Bearer,
 * verificação do webhook por hub.verify_token/hub.challenge e assinatura X-Hub-Signature-256 (HMAC-SHA256 com o segredo do app).
 * Os segredos ficam só nas variáveis do servidor.
 */
export class WhatsAppError extends Error {
  constructor(message: string, public status: number | null, public code: number | null = null) { super(message); }
}

let fetchOverride: typeof fetch | null = null;
/** Usado nos testes para simular a Meta sem rede. */
export function setWhatsAppFetch(f: typeof fetch | null) { fetchOverride = f; }

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN);
}

export function missingWhatsAppVars() {
  return ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"].filter((k) => !process.env[k]);
}

const version = () => process.env.WHATSAPP_GRAPH_VERSION || "v26.0";

/** Confere a assinatura do webhook contra o corpo bruto. Sem segredo configurado, nada é aceito. */
export function signatureOk(rawBody: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return safeEqual(header.slice(7), expected);
}

export function verifyChallenge(params: URLSearchParams): string | null {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token) return null;
  if (params.get("hub.mode") !== "subscribe") return null;
  const given = params.get("hub.verify_token") ?? "";
  if (!safeEqual(given, token)) return null;
  return params.get("hub.challenge");
}

async function post<T>(body: unknown): Promise<T> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) throw new WhatsAppError("WhatsApp não configurado", null);
  const f = fetchOverride ?? fetch;
  let res: Response;
  try {
    res = await f(`https://graph.facebook.com/${version()}/${encodeURIComponent(phoneId)}/messages`, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body),
    });
  } catch (e) {
    throw new WhatsAppError(`Falha de rede com o WhatsApp: ${(e as Error).message}`, null);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    const err = json.error as { message?: string; code?: number; error_data?: { details?: string } } | undefined;
    const msg = err?.error_data?.details || err?.message || res.statusText;
    logger.warn({ status: res.status, code: err?.code, msg }, "WhatsApp recusou o envio");
    throw new WhatsAppError(`WhatsApp ${res.status}: ${msg}`, res.status, err?.code ?? null);
  }
  return json as T;
}

type SendResult = { messages?: { id: string }[] };
const idOf = (r: SendResult) => r.messages?.[0]?.id ?? null;

/** Texto livre: só dentro da janela de 24 h aberta pela última mensagem do cliente. */
export async function sendText(to: string, body: string) {
  const r = await post<SendResult>({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: true, body: body.slice(0, 4096) } });
  return idOf(r);
}

/** Modelo aprovado no WhatsApp Manager: única forma de a empresa iniciar conversa (e só com permissão da pessoa). */
export async function sendTemplate(to: string, name: string, language: string, params: string[]) {
  const components = params.length ? [{ type: "body", parameters: params.map((t) => ({ type: "text", text: t })) }] : [];
  const r = await post<SendResult>({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "template", template: { name, language: { code: language }, components } });
  return idOf(r);
}

/** Marca como lida (os dois tiques azuis). Falha aqui não interrompe nada. */
export async function markRead(messageId: string) {
  try { await post({ messaging_product: "whatsapp", status: "read", message_id: messageId }); } catch { /* sem efeito no atendimento */ }
}
