"use client";
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { LoaderCircle, Upload } from "lucide-react";
import { Badge, Button, Field, Input, Notice, Table, td, th } from "@/components/ui";
import { importLeadsAction, previewLeadsAction } from "./actions";

type Preview = { line: number; empresa: string; title: string; status: "nova_empresa" | "empresa_existente" | "duplicada"; existingCompany: string | null };
type Result = { companiesCreated: number; companiesReused: number; opportunitiesCreated: number; skipped: { line: number; empresa: string; reason: string }[]; errors: { line: number; empresa: string; message: string }[] };

const STATUS: Record<Preview["status"], { label: string; tone: "done" | "motion" | "neutral" }> = {
  nova_empresa: { label: "Empresa nova", tone: "done" },
  empresa_existente: { label: "Empresa já cadastrada", tone: "motion" },
  duplicada: { label: "Será pulada (já existe)", tone: "neutral" },
};

export function LeadImport({ limit }: { limit: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{ fileName: string; rows: unknown[]; errors: { line: number; message: string }[]; ignoredColumns: string[]; preview: Preview[] } | null>(null);
  const [source, setSource] = useState("Prospecção");
  const [result, setResult] = useState<Result | null>(null);

  const read = (f: File | undefined) => {
    if (!f || pending) return;
    setError(null); setResult(null); setData(null);
    const fd = new FormData();
    fd.set("arquivo", f);
    start(async () => {
      const r = await previewLeadsAction(fd);
      if (r?.ok && r.data) setData(r.data as never);
      else setError(r?.message ?? "Não foi possível ler o arquivo.");
    });
  };

  const save = () => {
    if (!data) return;
    start(async () => {
      const r = await importLeadsAction(data.rows, source);
      if (r?.ok && r.data) { setResult(r.data.result as Result); setData(null); }
      else setError(r?.message ?? "A importação falhou.");
    });
  };

  const willCreate = data?.preview.filter((p) => p.status !== "duplicada").length ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" onClick={() => input.current?.click()} disabled={pending}>
          {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}Escolher planilha
        </Button>
        <input ref={input} type="file" accept=".csv,.xlsx,.xls" className="sr-only" aria-label="Planilha de prospecção" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
        <p className="text-sm text-ink-2">CSV ou Excel · até {limit} linhas</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rec/30 bg-rec-soft px-4 py-2.5 text-sm font-medium text-rec">{error}</p>}

      {data && (
        <div className="space-y-4">
          <p className="text-sm"><b>{data.fileName}</b>: {data.preview.length} linha(s) válida(s){data.errors.length > 0 && `, ${data.errors.length} com erro`}.
            {data.ignoredColumns.length > 0 && <span className="text-ink-3"> Colunas ignoradas: {data.ignoredColumns.join(", ")}.</span>}</p>
          {data.errors.length > 0 && (
            <Notice tone="rec"><b>Linhas que não serão importadas:</b> {data.errors.map((e) => `linha ${e.line} (${e.message})`).join("; ")}</Notice>
          )}
          <Table>
            <thead><tr><th className={th}>Linha</th><th className={th}>Empresa</th><th className={th}>Oportunidade</th><th className={th}>O que acontece</th></tr></thead>
            <tbody>
              {data.preview.map((p) => (
                <tr key={p.line}>
                  <td className={td}>{p.line}</td>
                  <td className={td}>{p.empresa}{p.existingCompany && p.existingCompany !== p.empresa && <span className="block text-xs text-ink-3">cadastrada como {p.existingCompany}</span>}</td>
                  <td className={td}>{p.title}</td>
                  <td className={td}><Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge></td>
                </tr>
              ))}
            </tbody>
          </Table>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Origem registrada nas oportunidades" className="w-72"><Input value={source} onChange={(e) => setSource(e.target.value)} maxLength={120} /></Field>
            <Button type="button" onClick={save} disabled={pending || willCreate === 0}>{pending ? "Importando…" : `Importar ${willCreate} lead(s)`}</Button>
            <Button type="button" variant="ghost" onClick={() => setData(null)} disabled={pending}>Cancelar</Button>
          </div>
        </div>
      )}

      {result && (
        <Notice tone="done">
          <b>{result.opportunitiesCreated} oportunidade(s) criada(s)</b> · {result.companiesCreated} empresa(s) nova(s) · {result.companiesReused} reaproveitada(s)
          {result.skipped.length > 0 && <> · {result.skipped.length} pulada(s): {result.skipped.map((s) => `${s.empresa} (${s.reason})`).join("; ")}</>}
          {result.errors.length > 0 && <> · {result.errors.length} com erro: {result.errors.map((s) => `linha ${s.line} ${s.empresa}: ${s.message}`).join("; ")}</>}
          {" "}<Link href="/comercial" className="font-semibold underline">Ver no funil</Link>
        </Notice>
      )}
    </div>
  );
}
