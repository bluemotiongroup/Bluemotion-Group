"use client";
import { ActionForm } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { addReceiptAction } from "../actions";

export function ReceiptForm({ opportunityId, today }: { opportunityId: string; today: string }) {
  return (
    <ActionForm action={addReceiptAction.bind(null, opportunityId)} submitLabel="Registrar recebimento" resetOnSuccess>
      {(e) => (
        <div className="grid gap-3 sm:grid-cols-[140px_150px_1fr]">
          <Field label="Valor (R$)" error={e.amount}><Input name="amount" inputMode="decimal" required aria-invalid={!!e.amount} placeholder="0,00" /></Field>
          <Field label="Recebido em" error={e.receivedOn}><Input name="receivedOn" type="date" defaultValue={today} required aria-invalid={!!e.receivedOn} /></Field>
          <Field label="Observação"><Input name="note" placeholder="Ex.: 1ª parcela, PIX" maxLength={500} /></Field>
        </div>
      )}
    </ActionForm>
  );
}
