"use client";
import { ActionForm } from "@/components/forms";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { assignTaskAction } from "./actions";

export type AssignableAgent = { key: string; label: string; group: string; limited: boolean };

/** Atribui uma tarefa a um agente. A execução acontece no worker, em segundo plano. */
export function AssignForm({ agents, defaultAgent = "jarvis" }: { agents: AssignableAgent[]; defaultAgent?: string }) {
  const groups = [...new Set(agents.map((a) => a.group))];
  return (
    <ActionForm action={assignTaskAction} submitLabel="Colocar na fila" pendingLabel="Enviando…" resetOnSuccess>
      {(e) => (
        <>
          <Field label="Responsável" error={e.agentKey} hint="Vagas planejadas não aparecem: ainda não têm ferramentas.">
            <Select name="agentKey" defaultValue={defaultAgent} required>
              {groups.map((g) => (
                <optgroup key={g} label={g}>
                  {agents.filter((a) => a.group === g).map((a) => <option key={a.key} value={a.key}>{a.label}{a.limited ? " (limitado)" : ""}</option>)}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Título" error={e.title}><Input name="title" required maxLength={200} placeholder="Ex.: Plano para aumentar o faturamento em 30%" /></Field>
          <Field label="Instruções" error={e.instructions} hint="Contexto, critério de pronto e prazo. O agente não pode fazer perguntas: se faltar algo, ele escala.">
            <Textarea name="instructions" required rows={4} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Prioridade" error={e.priority}>
              <Select name="priority" defaultValue="medium">
                <option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option><option value="urgent">Urgente</option>
              </Select>
            </Field>
            <Field label="Prazo" error={e.dueDate}><Input type="date" name="dueDate" /></Field>
          </div>
        </>
      )}
    </ActionForm>
  );
}
