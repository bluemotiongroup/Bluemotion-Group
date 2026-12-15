"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Field, Input, Textarea } from "@/components/ui";
import { connectWebhookAction, replyAction, saveConfigAction } from "./actions";
import { ActionButton, ActionForm } from "@/components/forms";

/** Atualiza a conversa sozinha (mensagens novas e respostas do agente). */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => router.refresh(), seconds * 1000); return () => clearInterval(t); }, [router, seconds]);
  return null;
}

export function ReplyForm({ id }: { id: string }) {
  return (
    <ActionForm action={replyAction.bind(null, id)} submitLabel="Enviar pelo WhatsApp" pendingLabel="Enviando…" resetOnSuccess>
      {(e) => <Field label="Sua resposta" error={e.text}><Textarea name="text" required maxLength={4000} placeholder="Escreva como a Bluemotion. Ao enviar, você assume a conversa." /></Field>}
    </ActionForm>
  );
}

type Cfg = {
  autoReply: boolean; knowledge: string; monthlyCap: string; appPauseHours: number;
  followup: { enabled: boolean; templateName: string; language: string; useName: boolean; afterHours: number; maxPerContact: number };
  rates: { service: string; utility: string; marketing: string };
};
const check = "h-4 w-4 accent-[var(--color-motion)]";

export function ConfigForm({ cfg, canManage }: { cfg: Cfg; canManage: boolean }) {
  return (
    <ActionForm action={saveConfigAction} submitLabel="Salvar configuração">
      {(e) => (
        <fieldset disabled={!canManage} className="space-y-6">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="autoReply" defaultChecked={cfg.autoReply} className={check} />Os agentes respondem sozinhos quem escrever para a Bluemotion</label>

          <Field label="O que o atendimento pode informar" hint="Horário, endereço, portfólio, cidades atendidas, preços que podem ser divulgados. O agente não inventa nada além disto, dos serviços cadastrados e das telas de LED com preço." error={e.knowledge}>
            <Textarea name="knowledge" defaultValue={cfg.knowledge} className="min-h-48" maxLength={8000} />
          </Field>

          <Field label="Quando alguém da equipe responde pelo celular, o agente fica quieto naquela conversa por (horas)" hint="Depois disso, se a pessoa escrever de novo, o agente volta a responder." error={e.appPauseHours}>
            <Input name="appPauseHours" type="number" min={1} max={168} defaultValue={cfg.appPauseHours} className="max-w-32" />
          </Field>

          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Teto de gasto por mês (R$)" hint="Vazio = sem teto. No teto, os agentes param e a equipe é avisada." error={e.monthlyCap}><Input name="monthlyCap" defaultValue={cfg.monthlyCap} inputMode="decimal" placeholder="ex.: 100,00" /></Field>
            <Field label="Resposta (R$ por mensagem)" hint="Estimativa; confira na fatura da Meta"><Input name="rateService" defaultValue={cfg.rates.service} inputMode="decimal" /></Field>
            <Field label="Aviso (R$ por mensagem)"><Input name="rateUtility" defaultValue={cfg.rates.utility} inputMode="decimal" /></Field>
            <Field label="Marketing (R$ por mensagem)"><Input name="rateMarketing" defaultValue={cfg.rates.marketing} inputMode="decimal" /></Field>
          </div>

          <div className="space-y-3 rounded-lg border border-line p-4">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="followupEnabled" defaultChecked={cfg.followup.enabled} className={check} />Retomar conversas paradas (só com quem aceitou receber mensagens)</label>
            <p className="text-xs text-ink-3">Envia um modelo aprovado no WhatsApp Manager, de segunda a sábado das 9h às 18h. Exige um teto mensal.</p>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Nome do modelo" error={e.templateName}><Input name="templateName" defaultValue={cfg.followup.templateName} placeholder="retomar_conversa" /></Field>
              <Field label="Idioma do modelo" error={e.language}><Input name="language" defaultValue={cfg.followup.language} /></Field>
              <Field label="Depois de quantas horas sem resposta" error={e.afterHours}><Input name="afterHours" type="number" min={24} max={720} defaultValue={cfg.followup.afterHours} /></Field>
              <Field label="Máximo por pessoa" error={e.maxPerContact}><Input name="maxPerContact" type="number" min={1} max={3} defaultValue={cfg.followup.maxPerContact} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="useName" defaultChecked={cfg.followup.useName} className={check} />O modelo tem a variável {"{{1}}"} para o primeiro nome</label>
          </div>
        </fieldset>
      )}
    </ActionForm>
  );
}

export function ConnectWebhookButton({ label }: { label: string }) {
  return <ActionButton action={connectWebhookAction}>{label}</ActionButton>;
}
