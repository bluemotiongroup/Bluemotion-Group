"use client";
import { useEffect, useMemo, useRef, useState } from "react";

type Schedule = {
  screen: { name: string; point: string; slotSeconds: number; loopSeconds: number; openTime: string; closeTime: string };
  ads: { bookingId: string; image: string }[];
  capacity: number;
};

const KEY = (t: string) => `bm-tela:${t}`;

/** Distribui os anúncios pagos de forma uniforme no ciclo; as vagas livres mostram "Anuncie aqui". */
export function buildLoop(ads: Schedule["ads"], capacity: number): (string | null)[] {
  const total = Math.max(1, capacity);
  const n = Math.min(ads.length, total);
  const out: (string | null)[] = Array(total).fill(null);
  for (let k = 0; k < n; k++) out[Math.floor((k * total) / n)] = ads[k].bookingId;
  return out;
}

export function Player({ token, qrSvg, url, vertical }: { token: string; qrSvg: string; url: string; vertical: boolean }) {
  const [sched, setSched] = useState<Schedule | null>(null);
  const [i, setI] = useState(0);
  const plays = useRef<Record<string, number>>({});

  // Programação: busca ao abrir e a cada minuto; sem internet, usa a última recebida.
  useEffect(() => {
    let alive = true;
    try { const cached = localStorage.getItem(KEY(token)); if (cached) setSched(JSON.parse(cached)); } catch { /* armazenamento indisponível */ }
    const load = async () => {
      try {
        const r = await fetch(`/api/telas/${token}/programacao`, { cache: "no-store" });
        if (!r.ok) return;
        const s = (await r.json()) as Schedule;
        if (!alive) return;
        setSched(s);
        try { localStorage.setItem(KEY(token), JSON.stringify(s)); } catch { /* ignora */ }
        for (const ad of s.ads) { const im = new Image(); im.src = ad.image; }
      } catch { /* sem conexão: segue com a programação anterior */ }
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [token]);

  // Comprovante de exibição: envia as contagens a cada minuto; se falhar, acumula para o próximo envio.
  useEffect(() => {
    const t = setInterval(async () => {
      const counts = Object.entries(plays.current).map(([bookingId, n]) => ({ bookingId, plays: n }));
      if (!counts.length) return;
      try {
        const r = await fetch(`/api/telas/${token}/exibicoes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ counts }) });
        if (r.ok) for (const c of counts) { plays.current[c.bookingId] = Math.max(0, (plays.current[c.bookingId] ?? 0) - c.plays); if (!plays.current[c.bookingId]) delete plays.current[c.bookingId]; }
      } catch { /* tenta de novo no próximo minuto */ }
    }, 60_000);
    return () => clearInterval(t);
  }, [token]);

  const loop = useMemo(() => (sched ? buildLoop(sched.ads, sched.capacity) : [null]), [sched]);
  const slotMs = (sched?.screen.slotSeconds ?? 15) * 1000;
  const current = loop[i % loop.length];

  useEffect(() => {
    if (current) plays.current[current] = (plays.current[current] ?? 0) + 1;
    const t = setTimeout(() => setI((x) => (x + 1) % Math.max(1, loop.length)), slotMs);
    return () => clearTimeout(t);
  }, [i, current, loop.length, slotMs]);

  const ad = current && sched ? sched.ads.find((a) => a.bookingId === current) : null;

  return (
    <main style={{ position: "fixed", inset: 0, background: "#000", cursor: "none", overflow: "hidden" }} data-slot={current ?? "anuncie"}>
      {ad ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ad.image} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      ) : (
        <div style={{ height: "100%", display: "flex", flexDirection: vertical ? "column" : "row", alignItems: "center", justifyContent: "center", gap: "4vmin", background: "radial-gradient(120% 90% at 85% 10%, #2323BE 0%, #121262 38%, #04050E 78%)", color: "#fff", fontFamily: "Sora, sans-serif", padding: "5vmin", textAlign: vertical ? "center" : "left" }}>
          <div>
            {/* Logo oficial (wordmark branco, para fundo escuro) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/marca/bluemotion-logo.png" alt="Bluemotion marketing" style={{ width: "34vmin", height: "auto", display: "block", margin: vertical ? "0 auto 1vmin" : "0 0 1vmin" }} />
            <p style={{ fontSize: "9vmin", fontWeight: 700, lineHeight: 1.05, margin: "1vmin 0" }}>Sua marca<br />nesta tela</p>
            <p style={{ fontSize: "3.6vmin", margin: 0 }}>Reserve em minutos: {url}</p>
          </div>
          <div style={{ width: "34vmin", height: "34vmin", background: "#fff", padding: "1.5vmin", borderRadius: "2vmin" }} dangerouslySetInnerHTML={{ __html: qrSvg }} />
        </div>
      )}
    </main>
  );
}
