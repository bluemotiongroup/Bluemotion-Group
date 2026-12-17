import Link from "next/link";
import { getDb } from "@/server/db/client";
import { getRestrictions, publicCatalog, salesStatus, earliestStart } from "@/server/media/bookings";
import { AD_CATEGORIES, GLOBAL_FORBIDDEN } from "@/server/media/rules";
import { formatBRL } from "@/lib/format";
import { BookingForm } from "./BookingForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Anuncie nas telas de LED", description: "Reserve seu anúncio nas telas de LED da Bluemotion em Sumaré e Mogi Mirim: escolha a tela, envie a arte e pague online." };

export default async function AdvertisePage() {
  const db = getDb();
  const [status, catalog, restrictions] = await Promise.all([salesStatus(db), publicCatalog(db), getRestrictions(db)]);
  return (
    <div className="space-y-8">
      <section className="max-w-3xl">
        <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.02em]">Sua marca nas telas de LED de Sumaré e Mogi Mirim</h1>
        <p className="mt-3 text-[15px] text-ink-2">Escolha as telas e o período, envie a arte e pague por Pix, boleto ou cartão. O anúncio entra na programação sozinho no dia marcado, e você acompanha quantas vezes ele passou.</p>
        <ol className="mt-5 grid gap-3 text-sm sm:grid-cols-4">
          {["Escolha telas e semanas", "Envie a arte (PNG ou JPG)", "Verificação automática das regras", "Pague e o anúncio entra no ar"].map((t, i) => (
            <li key={t} className="rounded-[var(--radius-panel)] border border-line bg-panel p-3"><span className="font-display text-motion-dark">{i + 1}</span> · {t}</li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="font-display text-xl font-semibold">Telas disponíveis</h2>
        {catalog.length === 0 ? <p className="mt-2 text-sm text-ink-2">As telas estão sendo cadastradas. Volte em breve.</p> : (
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {catalog.map((p) => (
              <div key={p.id} className="rounded-[var(--radius-panel)] border border-line bg-panel p-4">
                <p className="font-semibold">{p.name} <span className="text-sm font-normal text-ink-3">· {p.city}</span></p>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {p.screens.map((s) => (
                    <li key={s.id} className="flex justify-between gap-3"><span>{s.name} <span className="text-ink-3">({s.placement}, {s.widthPx}×{s.heightPx}, inserção de {s.slotSeconds} s a cada {s.loopSeconds} s, {s.openTime}–{s.closeTime})</span></span><b className="tabular whitespace-nowrap">{formatBRL(s.weeklyPriceCents)}/semana</b></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-[var(--radius-panel)] border border-line bg-panel p-4 text-sm">
          <h2 className="font-semibold">Não veiculamos</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">{GLOBAL_FORBIDDEN.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
        <div className="rounded-[var(--radius-panel)] border border-line bg-panel p-4 text-sm">
          <h2 className="font-semibold">Nas telas dos shoppings (e no painel do centro)</h2>
          <p className="mt-1 text-ink-2">Não anunciamos nada que é vendido nos shoppings, nem pelas próprias lojas. Aceitamos serviços. Ficam de fora:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">{restrictions.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      </section>

      <section id="reservar">
        <h2 className="font-display text-xl font-semibold">Reservar</h2>
        {status.open ? (
          <BookingForm catalog={catalog} categories={[...AD_CATEGORIES]} minDate={earliestStart()} />
        ) : (
          <p className="mt-2 rounded-[var(--radius-panel)] border border-line bg-panel p-4 text-sm text-ink-2">As reservas online abrem em breve. Enquanto isso, conheça as telas e as regras acima.</p>
        )}
        <p className="mt-3 text-xs text-ink-3">Ao reservar, você concorda com os <Link href="/anuncie/termos" className="underline">termos de veiculação</Link>. Nada é cobrado se a arte não for aprovada.</p>
      </section>
    </div>
  );
}
