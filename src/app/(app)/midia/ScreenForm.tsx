"use client";
import { ActionForm } from "@/components/forms";
import { Field, Input, Select } from "@/components/ui";
import { saveScreenAction } from "./actions";

type ScreenValues = { id: string; pointId: string; name: string; placement: string; widthPx: number; heightPx: number; slotSeconds: number; loopSeconds: number; openTime: string; closeTime: string; weeklyPriceCents: number | null; active: boolean };
const brl = (c: number | null | undefined) => (c === null || c === undefined ? "" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }));

export function ScreenForm({ points, screen }: { points: { id: string; name: string }[]; screen?: ScreenValues }) {
  return (
    <ActionForm action={saveScreenAction.bind(null, screen?.id ?? null)} submitLabel={screen ? "Salvar tela" : "Cadastrar tela"} resetOnSuccess={!screen}>
      {(e) => (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Ponto" error={e.pointId}><Select name="pointId" defaultValue={screen?.pointId ?? points[0]?.id}>{points.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="Nome da tela" error={e.name}><Input name="name" required defaultValue={screen?.name} placeholder="Ex.: Entrada principal" /></Field>
            <Field label="Posição"><Select name="placement" defaultValue={screen?.placement ?? "interna"}><option value="interna">Interna</option><option value="externa">Externa</option></Select></Field>
            <Field label="Preço por semana (R$)" error={e.weeklyPrice} hint="Uma inserção por ciclo. Vazio = não vende."><Input name="weeklyPrice" inputMode="decimal" defaultValue={brl(screen?.weeklyPriceCents)} /></Field>
            <Field label="Largura (px)" error={e.widthPx}><Input name="widthPx" inputMode="numeric" required defaultValue={screen?.widthPx} /></Field>
            <Field label="Altura (px)" error={e.heightPx}><Input name="heightPx" inputMode="numeric" required defaultValue={screen?.heightPx} /></Field>
            <Field label="Inserção (segundos)" error={e.slotSeconds}><Input name="slotSeconds" inputMode="numeric" defaultValue={screen?.slotSeconds ?? 15} /></Field>
            <Field label="Ciclo (segundos)" error={e.loopSeconds} hint="Vagas = ciclo ÷ inserção"><Input name="loopSeconds" inputMode="numeric" defaultValue={screen?.loopSeconds ?? 180} /></Field>
            <Field label="Liga às"><Input name="openTime" type="time" defaultValue={screen?.openTime ?? "10:00"} /></Field>
            <Field label="Desliga às"><Input name="closeTime" type="time" defaultValue={screen?.closeTime ?? "22:00"} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={screen?.active ?? true} className="h-4 w-4 accent-[var(--color-motion)]" />Tela ativa (à venda, se tiver preço)</label>
        </>
      )}
    </ActionForm>
  );
}
