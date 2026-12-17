"use client";

/** Último recurso: falha na própria moldura do sistema. Estilos embutidos para funcionar mesmo sem o CSS. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#04050E", color: "#EEF0FA", fontFamily: "system-ui, sans-serif" }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/bluemotion-logo.png" alt="Bluemotion marketing" width={200} height={47} />
          <h1 style={{ fontSize: 22, marginTop: 40 }}>O sistema encontrou um problema.</h1>
          <p style={{ color: "#AFB4D3", fontSize: 14 }}>Nada foi alterado nos seus dados. Tente carregar de novo.</p>
          <button onClick={() => reset()} style={{ marginTop: 20, background: "#2E2EE0", color: "#fff", border: 0, borderRadius: 11, padding: "10px 18px", fontWeight: 600, cursor: "pointer" }}>Tentar de novo</button>
        </div>
      </body>
    </html>
  );
}
