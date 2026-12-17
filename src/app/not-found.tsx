import Link from "next/link";
import { BrandLogo } from "@/components/ui";

export const metadata = { title: "Página não encontrada" };

/** 404 fora do sistema: a lua cheia ao fundo, a logo oficial e o caminho de volta. */
export default function NotFound() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-6">
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[min(110vw,880px)] w-[min(110vw,880px)] -translate-x-1/2 -translate-y-[58%] rounded-full bg-[url(/marca/lua-azul-1600.webp)] bg-cover opacity-35 [mask-image:radial-gradient(circle,#000_50%,transparent_70%)]" />
      <div className="relative text-center">
        <BrandLogo width={220} className="mx-auto" priority />
        <p className="mt-12 font-display text-[88px] font-semibold leading-none tracking-[-0.05em] title-lunar">404</p>
        <h1 className="mt-3 text-[22px] font-semibold">Esta página está fora de órbita.</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-2">O endereço não existe ou foi movido.</p>
        <Link href="/" className="btn btn-primary mt-8">Voltar ao início</Link>
      </div>
    </main>
  );
}
