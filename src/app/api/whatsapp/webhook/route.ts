import { after } from "next/server";
import { getDb } from "@/server/db/client";
import { logger } from "@/server/logger";
import { verifyChallenge, webhookAuthOk } from "@/server/whatsapp/cloud";
import { handleWebhook, processContact, type WebhookPayload } from "@/server/whatsapp/conversations";

export const dynamic = "force-dynamic";

/** Verificação do webhook pela Meta (hub.mode, hub.verify_token, hub.challenge). Na 360dialog não é usada. */
export async function GET(req: Request) {
  const challenge = verifyChallenge(new URL(req.url).searchParams);
  if (challenge === null) return new Response("forbidden", { status: 403 });
  return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
}

/**
 * Mensagens, situações de entrega e mensagens enviadas pelo aplicativo do celular (coexistência). Só aceita chamadas
 * autenticadas: assinatura X-Hub-Signature-256 (Meta direto) ou o cabeçalho secreto do sistema (360dialog).
 * Grava e responde 200 na hora; a resposta do agente sai logo depois (alguns segundos, para juntar mensagens seguidas).
 * Se ela não sair, a automação de mensagens pendentes responde em até 2 minutos.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!webhookAuthOk(raw, req.headers)) return Response.json({ error: "não autorizado" }, { status: 401 });
  let payload: WebhookPayload;
  try { payload = JSON.parse(raw); } catch { return Response.json({ error: "json inválido" }, { status: 400 }); }
  const db = getDb();
  try {
    const r = await handleWebhook(db, payload);
    if (r.toReply.length) {
      after(async () => {
        await new Promise((res) => setTimeout(res, 4000));
        for (const id of r.toReply) await processContact(db, id).catch((e) => logger.warn({ err: (e as Error).message, id }, "resposta do WhatsApp falhou"));
      });
    }
    return Response.json({ received: true });
  } catch (e) {
    logger.error({ err: (e as Error).message }, "webhook do WhatsApp falhou");
    return Response.json({ error: "falha ao processar" }, { status: 500 });
  }
}
