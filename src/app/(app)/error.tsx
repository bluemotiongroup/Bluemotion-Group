"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";

/** Erro dentro de uma tela: explica, deixa tentar de novo e não derruba o resto do sistema (menu e topo continuam). */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="glass bm-enter relative overflow-hidden rounded-[var(--radius-panel)] px-7 py-10 sm:px-10">
      <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[url(/marca/lua-prata-800.webp)] bg-cover opacity-30 [mask-image:radial-gradient(circle_at_70%_40%,#000_45%,transparent_72%)]" />
      <p className="eyebrow eyebrow-lit" style={{ ["--dept" as string]: "var(--color-rec)" }}>Algo não saiu como esperado</p>
      <h1 className="title-lunar mt-3 max-w-xl text-[30px] font-semibold leading-tight tracking-[-0.03em]">Esta tela saiu de órbita.</h1>
      <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-ink-2">Não foi possível carregar o conteúdo agora. Seus dados estão seguros: nada foi alterado. Tente de novo ou volte à sede.</p>
      {error.digest && <p className="mt-3 text-xs text-ink-3">Código para o suporte: <span className="font-mono">{error.digest}</span></p>}
      <div className="mt-7 flex flex-wrap gap-2">
        <Button onClick={() => reset()}>Tentar de novo</Button>
        <Link href="/" className="btn btn-secondary">Voltar à sede</Link>
      </div>
    </div>
  );
}
