"use client";
import { ActionForm } from "@/components/forms";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { savePointAction, setRestrictionsAction } from "../actions";

export function RestrictionsForm({ value }: { value: string }) {
  return (
    <ActionForm action={setRestrictionsAction} submitLabel="Salvar lista">
      {() => <Textarea name="lista" defaultValue={value} className="min-h-72 font-mono text-[13px]" aria-label="Itens proibidos nos shoppings" />}
    </ActionForm>
  );
}

type Point = { id: string; name: string; city: string; venueType: "shopping" | "rua"; description: string | null; applyShoppingRestriction: boolean; active: boolean };
export function PointForm({ point }: { point: Point }) {
  return (
    <ActionForm action={savePointAction.bind(null, point.id)} submitLabel="Salvar ponto">
      {(e) => (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Nome" error={e.name}><Input name="name" defaultValue={point.name} required /></Field>
            <Field label="Cidade" error={e.city}><Input name="city" defaultValue={point.city} required /></Field>
            <Field label="Tipo"><Select name="venueType" defaultValue={point.venueType}><option value="shopping">Shopping</option><option value="rua">Rua</option></Select></Field>
            <Field label="Descrição"><Input name="description" defaultValue={point.description ?? ""} /></Field>
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="applyShoppingRestriction" defaultChecked={point.applyShoppingRestriction} className="h-4 w-4 accent-[var(--color-motion)]" />Aplicar a restrição de produtos dos shoppings</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={point.active} className="h-4 w-4 accent-[var(--color-motion)]" />Ponto ativo</label>
          </div>
        </>
      )}
    </ActionForm>
  );
}
