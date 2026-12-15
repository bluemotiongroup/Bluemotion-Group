import { getDb } from "@/server/db/client";
import { handleAsaasEvent, webhookTokenOk } from "@/server/media/bookings";
import { logger } from "@/server/logger";

export const dynamic = "force-dynamic";

/**
 * Notificações de pagamento do Asaas. Autenticadas pelo token configurado no webhook (header asaas-access-token).
 * Responde rápido; eventos repetidos são ignorados pelo id. Erro interno devolve 500 para o Asaas reenviar.
 */
export async function POST(req: Request) {
  if (!webhookTokenOk(req.headers.get("asaas-access-token"))) return Response.json({ error: "token inválido" }, { status: 401 });
  let body: unknown;
  try { body = await req.json(); } catch { return Response.json({ error: "json inválido" }, { status: 400 }); }
  try {
    const r = await handleAsaasEvent(getDb(), body as never);
    return Response.json({ received: true, ...r });
  } catch (e) {
    logger.error({ err: (e as Error).message }, "webhook do Asaas falhou");
    return Response.json({ error: "falha ao processar" }, { status: 500 });
  }
}
