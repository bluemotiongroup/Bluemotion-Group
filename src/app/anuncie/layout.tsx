import Link from "next/link";

export const metadata = { title: { default: "Anuncie nas telas de LED", template: "%s · Bluemotion" }, robots: { index: true, follow: true } };

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-studio text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/anuncie" className="flex items-baseline gap-1.5"><span className="font-display text-xl font-semibold tracking-[-0.02em]">bluemotion</span><span className="text-sm text-studio-ink">mídia LED</span></Link>
          <Link href="/anuncie/termos" className="text-sm text-studio-ink hover:text-white">Termos de veiculação</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
      <footer className="mx-auto max-w-6xl px-5 pb-10 text-xs text-ink-3">Bluemotion · Sumaré (SP) · Os dados informados na reserva são usados só para veicular o anúncio, cobrar e emitir a nota fiscal.</footer>
    </div>
  );
}
