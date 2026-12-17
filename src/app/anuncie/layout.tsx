import Link from "next/link";
import { BrandLogo } from "@/components/ui";

export const metadata = { title: { default: "Anuncie nas telas de LED", template: "%s · Bluemotion" }, robots: { index: true, follow: true } };

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-[linear-gradient(180deg,rgb(6_7_20/0.85),rgb(6_7_20/0.65))] text-white backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <Link href="/anuncie" className="flex items-center gap-3" aria-label="Bluemotion: anuncie nas telas de LED">
            <BrandLogo width={150} priority />
            <span className="hidden border-l border-line-strong pl-3 font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-studio-ink sm:inline">Mídia LED</span>
          </Link>
          <Link href="/anuncie/termos" className="text-sm text-studio-ink transition-colors hover:text-white">Termos de veiculação</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
      <footer className="mx-auto max-w-6xl px-5 pb-10 text-xs text-ink-3">Bluemotion · Sumaré (SP) · Os dados informados na reserva são usados só para veicular o anúncio, cobrar e emitir a nota fiscal.</footer>
    </div>
  );
}
