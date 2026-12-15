"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { createBookingAction } from "./actions";

type Screen = { id: string; name: string; widthPx: number; heightPx: number; aspect: string; weeklyPriceCents: number };
type Point = { id: string; name: string; city: string; screens: Screen[] };

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ratio = (w: number, h: number) => w / h;
const close = (a: number, b: number) => Math.abs(a - b) / b <= 0.08;

export function BookingForm({ catalog, categories, minDate }: { catalog: Point[]; categories: string[]; minDate: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [weeks, setWeeks] = useState(1);
  const [art, setArt] = useState<{ url: string; w: number; h: number } | null>(null);

  const screens = useMemo(() => catalog.flatMap((p) => p.screens.map((s) => ({ ...s, point: p.name }))), [catalog]);
  const chosen = screens.filter((s) => selected.includes(s.id));
  const total = chosen.reduce((a, s) => a + s.weeklyPriceCents * weeks, 0);
  const mixed = chosen.some((s) => !close(ratio(s.widthPx, s.heightPx), ratio(chosen[0].widthPx, chosen[0].heightPx)));
  const artMismatch = art && chosen.length > 0 && !close(ratio(art.w, art.h), ratio(chosen[0].widthPx, chosen[0].heightPx));

  const pickArt = (f: File | undefined) => {
    if (!f) { setArt(null); return; }
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => setArt({ url, w: im.naturalWidth, h: im.naturalHeight });
    im.src = url;
  };

  const submit = (fd: FormData) => {
    setError(null);
    start(async () => {
      const r = await createBookingAction(fd);
      if (r?.ok && r.token) router.push(`/anuncie/pedido/${r.token}`);
      else setError(r?.message ?? "Não foi possível registrar a reserva.");
    });
  };

  return (
    <form action={submit} className="mt-3 space-y-5 rounded-[var(--radius-panel)] border border-line bg-panel p-5">
      <fieldset>
        <legend className="text-sm font-semibold">1. Telas</legend>
        <div className="mt-2 grid gap-3 md:grid-cols-2">
          {catalog.map((p) => (
            <div key={p.id}>
              <p className="text-[13px] font-semibold text-ink-2">{p.name}</p>
              {p.screens.map((s) => (
                <label key={s.id} className="mt-1 flex items-center gap-2 text-sm">
                  <input type="checkbox" name="screenIds" value={s.id} className="h-4 w-4 accent-[var(--color-motion)]"
                    onChange={(e) => setSelected((cur) => (e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id)))} />
                  <span>{s.name} <span className="text-ink-3">· {s.widthPx}×{s.heightPx} ({s.aspect}) · {brl(s.weeklyPriceCents)}/semana</span></span>
                </label>
              ))}
            </div>
          ))}
        </div>
        {mixed && <p className="mt-2 text-sm text-rec">Escolha telas com a mesma proporção: a mesma arte vai para todas. Para formatos diferentes, faça uma reserva para cada um.</p>}
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-1 text-sm font-semibold sm:col-span-3">2. Período</legend>
        <Field label="Início"><Input type="date" name="startDate" min={minDate} defaultValue={minDate} required /></Field>
        <Field label="Semanas">
          <Select name="weeks" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} semana{n > 1 ? "s" : ""}</option>)}
          </Select>
        </Field>
        <div className="self-end pb-2 text-sm">Total: <b className="text-lg tabular" data-testid="total">{brl(total)}</b></div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold">3. Arte do anúncio</legend>
        <p className="text-[13px] text-ink-2">PNG, JPG ou WebP até 5 MB, na proporção da tela{chosen[0] ? ` (ideal ${chosen[0].widthPx}×${chosen[0].heightPx})` : ""}. Imagem parada, sem som.</p>
        <input type="file" name="arte" accept="image/png,image/jpeg,image/webp" required aria-label="Arte do anúncio" className="mt-2 text-sm" onChange={(e) => pickArt(e.target.files?.[0])} />
        {art && (
          <div className="mt-2 flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={art.url} alt="Prévia da arte" className="max-h-40 rounded border border-line" />
            <p className={artMismatch ? "text-sm text-rec" : "text-sm text-ink-2"}>{art.w}×{art.h}{artMismatch ? " — proporção diferente da tela escolhida" : ""}</p>
          </div>
        )}
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-semibold sm:col-span-2">4. Anunciante e conteúdo</legend>
        <Field label="Nome ou razão social"><Input name="advertiserName" required maxLength={200} /></Field>
        <Field label="CPF ou CNPJ"><Input name="doc" required inputMode="numeric" maxLength={18} /></Field>
        <Field label="E-mail"><Input name="email" type="email" required maxLength={200} /></Field>
        <Field label="Telefone (opcional)"><Input name="phone" inputMode="tel" maxLength={30} /></Field>
        <Field label="Categoria" className="sm:col-span-2">
          <Select name="category" required defaultValue=""><option value="" disabled>Escolha</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
        </Field>
        <Field label="O que o anúncio divulga" hint="Ex.: matrículas abertas para o curso técnico de enfermagem." className="sm:col-span-2"><Textarea name="adDescription" required minLength={10} maxLength={500} className="min-h-20" /></Field>
      </fieldset>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acceptTerms" required className="mt-0.5 h-4 w-4 accent-[var(--color-motion)]" />
        <span>Li e aceito os <a href="/anuncie/termos" target="_blank" className="underline">termos de veiculação</a> e as regras de conteúdo. Sei que a arte é verificada automaticamente e que nada é cobrado se ela for recusada.</span>
      </label>

      {error && <p role="alert" className="rounded-lg border border-rec/30 bg-rec-soft px-4 py-2.5 text-sm font-medium text-rec">{error}</p>}
      <Button type="submit" disabled={pending || !selected.length || mixed}>{pending ? "Enviando…" : `Reservar e verificar a arte${total ? ` · ${brl(total)}` : ""}`}</Button>
    </form>
  );
}
