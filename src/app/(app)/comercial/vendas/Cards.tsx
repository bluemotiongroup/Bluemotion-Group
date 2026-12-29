"use client";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, Copy, ExternalLink, Mail, Pencil, Phone, Send } from "lucide-react";
import { Button, Field, FormMessage, Input, Select, Textarea } from "@/components/ui";
import { ActionButton, ReasonButton } from "@/components/forms";
import type { ActionState } from "@/server/web/action";
import { answeredAction, approveAction, approveAndSendAction, editAction, notSentAction, prepareNowAction, replyAction, sendAction, sentAction, skipAction } from "./actions";

type Channel = "email" | "site" | "telefone" | "sem_canal";
const wide = "w-full justify-center sm:w-auto";

/** Diálogo com formulário ligado a uma ação de servidor; fecha quando dá certo. */
function DialogForm({ label, title, action, children, submit, variant = "ghost", icon }: {
  label: string; title: string; action: (s: ActionState, fd: FormData) => Promise<ActionState>; children: ReactNode; submit: string; variant?: "primary" | "secondary" | "ghost"; icon?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState(action, null);
  useEffect(() => { if (state?.ok) ref.current?.close(); }, [state]);
  return (
    <>
      <Button type="button" variant={variant} className={wide} onClick={() => ref.current?.showModal()}>{icon}{label}</Button>
      <dialog ref={ref} className="glass-strong m-auto w-[min(94vw,520px)] rounded-[var(--radius-panel)] p-0 text-ink shadow-[0_40px_90px_-30px_rgb(0_0_0/0.95),0_0_0_1px_rgb(140_145_255/0.15)]">
        <form action={formAction} className="space-y-4 p-5" noValidate>
          <h2 className="text-base font-semibold">{title}</h2>
          {children}
          {state && !state.ok && <FormMessage state={{ ok: false, message: Object.values(state.fieldErrors ?? {})[0] ?? state.message }} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>Voltar</Button>
            <Button type="submit" disabled={pending}>{pending ? "Aguarde…" : submit}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function SkipButton({ id }: { id: string }) {
  const [why, setWhy] = useState("reescrever");
  return (
    <DialogForm label="Não enviar" title="O que fazer com esta empresa?" action={skipAction.bind(null, id)} submit="Confirmar">
      <Field label="Motivo">
        <Select name="motivo" value={why} onChange={(e) => setWhy(e.target.value)}>
          <option value="reescrever">Reescrever a mensagem</option>
          <option value="adiar">Deixar para daqui a 30 dias</option>
          <option value="ja_falei">Já falei com esta empresa por fora</option>
          <option value="nao_contatar">Não contatar mais esta empresa</option>
        </Select>
      </Field>
      <Field label={why === "reescrever" ? "O que mudar" : "Detalhe (opcional)"}><Textarea name="detalhe" placeholder={why === "reescrever" ? "Ex.: fale do estande, não do vídeo" : ""} /></Field>
    </DialogForm>
  );
}

export function PendingActions({ id, subject, body, recipient, channel, canApprove, outlook }: {
  id: string; subject: string | null; body: string; recipient: string | null; channel: Channel; canApprove: boolean; outlook: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(editAction.bind(null, id), null);
  useEffect(() => { if (state?.ok) setEditing(false); }, [state]);
  if (editing) return (
    <form action={formAction} className="mt-4 space-y-3 border-t border-line pt-4" noValidate>
      <Field label="Para" hint="E-mail, página ou telefone oficial da empresa" error={state?.fieldErrors?.recipient}><Input name="recipient" defaultValue={recipient ?? ""} /></Field>
      <Field label="Assunto" error={state?.fieldErrors?.subject}><Input name="subject" defaultValue={subject ?? ""} /></Field>
      <Field label="Mensagem" error={state?.fieldErrors?.body}><Textarea name="body" defaultValue={body} rows={12} /></Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending} className={wide}>{pending ? "Salvando…" : "Salvar"}</Button>
        <Button type="button" variant="ghost" className={wide} onClick={() => setEditing(false)}>Voltar</Button>
        {state && !state.ok && <FormMessage state={state} />}
      </div>
    </form>
  );
  const send = outlook && channel === "email";
  return (
    <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:flex-wrap sm:items-center">
      {canApprove ? channel === "sem_canal" ? <p className="text-sm text-pending">Falta o canal oficial. Toque em Editar e informe o e-mail, a página ou o telefone.</p>
        : <ActionButton variant="primary" className={wide} action={(send ? approveAndSendAction : approveAction).bind(null, id)}>{send ? <><Send size={15} />Aprovar e enviar</> : <><Check size={15} />Aprovar</>}</ActionButton>
        : <p className="text-sm text-ink-3">Espera a aprovação da direção.</p>}
      <Button type="button" variant="secondary" className={wide} onClick={() => setEditing(true)}><Pencil size={15} />Editar</Button>
      <SkipButton id={id} />
    </div>
  );
}

function CopyText({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <Button type="button" variant="secondary" className={wide} onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }); }}><Copy size={15} />{ok ? "Copiado" : "Copiar mensagem"}</Button>;
}

export function ReadyActions({ id, subject, body, recipient, channel, status, outlook }: {
  id: string; subject: string | null; body: string; recipient: string | null; channel: Channel; status: string; outlook: boolean;
}) {
  if (status === "enviando") return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <p className="text-sm text-pending">O Outlook não confirmou este envio. Confira a pasta Itens enviados e diga o que aconteceu.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <ActionButton variant="primary" className={wide} action={sentAction.bind(null, id)}>A mensagem saiu</ActionButton>
        <ActionButton className={wide} action={notSentAction.bind(null, id)}>Não saiu</ActionButton>
      </div>
    </div>
  );
  const link = `btn btn-primary ${wide}`;
  const mail = `mailto:${encodeURIComponent(recipient ?? "").replace("%40", "@")}?subject=${encodeURIComponent(subject ?? "")}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;
  return (
    <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:flex-wrap sm:items-center">
      {channel === "email" && outlook && <ActionButton variant="primary" className={wide} action={sendAction.bind(null, id)}><Send size={15} />Enviar agora</ActionButton>}
      {channel === "email" && !outlook && <a className={link} href={mail}><Mail size={15} />Abrir e-mail pronto</a>}
      {channel === "site" && <><CopyText text={body} /><a className={link} href={recipient ?? "#"} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />Abrir a página</a></>}
      {channel === "telefone" && <a className={link} href={`tel:${(recipient ?? "").replace(/[^\d+]/g, "")}`}><Phone size={15} />Ligar</a>}
      <ActionButton className={wide} action={sentAction.bind(null, id)}><Check size={15} />{channel === "telefone" ? "Já liguei" : "Já enviei"}</ActionButton>
      <SkipButton id={id} />
    </div>
  );
}

export function ReplyButton({ id, label = "Respondeu", text, today }: { id: string; label?: string; text?: string | null; today: string }) {
  const [out, setOut] = useState("interessada");
  return (
    <DialogForm label={label} title="O que a empresa respondeu?" action={replyAction.bind(null, id)} submit="Registrar" variant="secondary">
      <Field label="Resultado">
        <Select name="resultado" value={out} onChange={(e) => setOut(e.target.value)}>
          <option value="interessada">Quer conversar ou fez uma pergunta</option>
          <option value="reuniao">Aceitou uma reunião</option>
          <option value="mais_tarde">Pediu para falar depois</option>
          <option value="sem_interesse">Não tem interesse</option>
          <option value="nao_contatar">Pediu para não receber contato</option>
        </Select>
      </Field>
      {(out === "reuniao" || out === "mais_tarde") && <Field label={out === "reuniao" ? "Data da reunião (se já marcou)" : "Retomar em"}><Input type="date" name="data" min={today} /></Field>}
      <Field label="Texto da resposta" hint={out === "interessada" ? "Cole a resposta para o agente preparar o rascunho da sua" : undefined}><Textarea name="texto" defaultValue={text ?? ""} rows={6} /></Field>
    </DialogForm>
  );
}

export function AnsweredButton({ id }: { id: string }) {
  return <ReasonButton action={answeredAction.bind(null, id)} title="Você já respondeu a esta empresa?" fieldLabel="O que foi combinado" required={false} confirmLabel="Já respondi">Já respondi</ReasonButton>;
}

export function PrepareNow() {
  const [state, setState] = useState<ActionState>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => setState(await prepareNowAction()))}>{pending ? "Aguarde…" : "Preparar mensagens agora"}</Button>
      <FormMessage state={state} />
    </span>
  );
}
