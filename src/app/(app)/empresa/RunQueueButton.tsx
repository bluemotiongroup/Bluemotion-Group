"use client";
import { useState, useTransition } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui";
import { runQueueNowAction } from "./actions";

export function RunQueueButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => { setMsg(null); const r = await runQueueNowAction(); setMsg({ ok: !!r?.ok, text: r?.message ?? "" }); })}>
        <Play size={14} />{pending ? "Executando…" : "Processar próxima tarefa"}
      </Button>
      {msg?.text && <span role="status" className={msg.ok ? "text-xs font-medium text-done" : "text-xs font-medium text-rec"}>{msg.text}</span>}
    </span>
  );
}
