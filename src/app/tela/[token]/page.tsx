import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { getDb } from "@/server/db/client";
import { screenByToken } from "@/server/media/bookings";
import { Player } from "./Player";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tela", robots: { index: false, follow: false } };

/**
 * Player da tela de LED: o software da tela abre este endereço em tela cheia. Mostra os anúncios pagos no ar hoje,
 * preenche as vagas livres com "Anuncie aqui" e envia o comprovante de exibição. Sem login: o segredo é o token.
 */
export default async function ScreenPlayer({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await screenByToken(getDb(), token);
  if (!r || !r.s.active) notFound();
  const base = (process.env.APP_URL || "").replace(/\/$/, "");
  const url = `${base}/anuncie`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#0E1A3B", light: "#FFFFFF" } });
  return <Player token={token} qrSvg={qr} url={url.replace(/^https?:\/\//, "")} vertical={r.s.heightPx > r.s.widthPx} />;
}
