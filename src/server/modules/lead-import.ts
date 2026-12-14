import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import type { getDb, Tx } from "../db/client";
import { activities, opportunities, pipelineStages } from "../db/schema";
import { assertCan, type Actor } from "../auth/rbac";
import { audit } from "../audit";
import { ValidationError } from "../errors";
import { addDaysISO, normalizeCompanyName, parseBRLToCents, todayISO } from "@/lib/format";
import type { Cell, SheetData } from "@/lib/project-import/types";
import { createCompany, findDuplicateCompany } from "./companies";
import { createOpportunity } from "./crm";

/**
 * Importação de prospecção: cada linha vira (ou reaproveita) uma empresa como lead e abre uma oportunidade
 * na primeira etapa do funil, com responsável, próxima ação e data. Nada é sobrescrito: empresa existente é
 * reaproveitada e oportunidade aberta com o mesmo título é pulada. Cada linha é gravada isoladamente.
 */

export const LEAD_IMPORT_LIMIT = 500;

type ColumnKey =
  | "empresa" | "segmento" | "cidade" | "uf" | "site" | "instagram" | "telefone" | "email" | "oportunidade"
  | "gatilho" | "oferta" | "argumento" | "frentes" | "valor" | "potencial" | "prioridade" | "proximaAcao"
  | "dataProximaAcao" | "fonte" | "observacoes";

/** Nomes de coluna aceitos (já normalizados: minúsculos, sem acento, só letras e números). */
export const LEAD_COLUMNS: Record<ColumnKey, string[]> = {
  empresa: ["empresa", "nome da empresa", "cliente", "razao social", "nome", "prospect"],
  segmento: ["segmento", "setor", "ramo", "area de atuacao"],
  cidade: ["cidade", "municipio"],
  uf: ["uf", "estado"],
  site: ["site", "website", "url", "pagina"],
  instagram: ["instagram", "redes", "redes sociais", "rede social"],
  telefone: ["telefone", "fone", "whatsapp", "contato comercial", "contato comercial publico", "telefone comercial"],
  email: ["email", "e mail", "email comercial"],
  oportunidade: ["oportunidade", "titulo", "titulo da oportunidade"],
  gatilho: ["gatilho", "gatilho publico", "motivo", "oportunidade identificada", "oportunidades"],
  oferta: ["oferta", "servico", "servico bluemotion", "o que a bluemotion oferece", "servico recomendado"],
  argumento: ["argumento", "argumento personalizado", "abordagem"],
  frentes: ["frentes", "linhas", "linha de negocio", "frente", "area"],
  valor: ["valor", "valor estimado", "potencial r", "valor estimado r"],
  potencial: ["potencial", "potencial estimado", "potencial estimado de contrato"],
  prioridade: ["prioridade"],
  proximaAcao: ["proxima acao", "proximo passo", "proxima acao recomendada"],
  dataProximaAcao: ["data da proxima acao", "data proxima acao", "prazo da proxima acao", "data"],
  fonte: ["fonte", "fontes", "link da fonte", "fonte publica"],
  observacoes: ["observacoes", "observacao", "obs", "notas"],
};

const BUSINESS_LINE_WORDS: Record<string, "marketing" | "audiovisual" | "eventos" | "midia" | "tecnologia"> = {
  marketing: "marketing", branding: "marketing", redes: "marketing", trafego: "marketing", conteudo: "marketing",
  audiovisual: "audiovisual", video: "audiovisual", filmagem: "audiovisual", fotografia: "audiovisual", foto: "audiovisual", drone: "audiovisual",
  eventos: "eventos", evento: "eventos", feira: "eventos", feiras: "eventos", inauguracao: "eventos", ativacao: "eventos",
  midia: "midia", led: "midia", indoor: "midia", paineis: "midia",
  tecnologia: "tecnologia", site: "tecnologia", sites: "tecnologia", totem: "tecnologia", totens: "tecnologia", landing: "tecnologia",
};

export function normalizeHeader(h: string): string {
  return h.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function cellText(c: Cell | undefined): string {
  if (c === null || c === undefined) return "";
  if (typeof c === "object") return c.d;
  return String(c).trim();
}

/** Aceita AAAA-MM-DD, DD/MM/AAAA e datas reais do Excel. */
export function parseDateCell(c: Cell | undefined): string | null {
  if (c && typeof c === "object") return c.d;
  const s = cellText(c);
  if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return s;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

function businessLinesOf(s: string) {
  const out = new Set<"marketing" | "audiovisual" | "eventos" | "midia" | "tecnologia">();
  for (const w of normalizeHeader(s).split(" ")) if (BUSINESS_LINE_WORDS[w]) out.add(BUSINESS_LINE_WORDS[w]);
  return [...out];
}

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const opt = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullish());

export const leadRowSchema = z.object({
  line: z.number().int().min(1),
  empresa: z.string().trim().min(2, "Sem nome de empresa").max(200),
  segmento: opt(200), cidade: opt(120), uf: z.preprocess(emptyToNull, z.string().trim().length(2).nullish()),
  site: opt(300), instagram: opt(300), telefone: opt(60),
  email: z.preprocess(emptyToNull, z.string().trim().email().nullish().catch(null)),
  oportunidade: opt(200), gatilho: opt(1000), oferta: opt(500), argumento: opt(1000),
  frentes: z.array(z.enum(["marketing", "audiovisual", "eventos", "midia", "tecnologia"])).default([]),
  valorCents: z.number().int().nonnegative().nullish(),
  potencial: opt(60), prioridade: opt(20), proximaAcao: opt(500),
  dataProximaAcao: z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish()),
  fonte: opt(1000), observacoes: opt(1000),
});
export type LeadRow = z.infer<typeof leadRowSchema>;

export type LeadParse = { rows: LeadRow[]; errors: { line: number; message: string }[]; ignoredColumns: string[]; sheet: string };

/** Lê a primeira aba que tem a coluna da empresa. O cabeçalho é a primeira linha preenchida. */
export function parseLeadSheets(sheets: SheetData[]): LeadParse {
  for (const sheet of sheets) {
    const headerIdx = sheet.rows.findIndex((r) => r.some((c) => cellText(c)));
    if (headerIdx < 0) continue;
    const headers = sheet.rows[headerIdx].map((c) => normalizeHeader(cellText(c)));
    const map = new Map<number, ColumnKey>();
    const ignored: string[] = [];
    headers.forEach((h, i) => {
      if (!h) return;
      const key = (Object.keys(LEAD_COLUMNS) as ColumnKey[]).find((k) => LEAD_COLUMNS[k].includes(h));
      if (key && ![...map.values()].includes(key)) map.set(i, key);
      else ignored.push(cellText(sheet.rows[headerIdx][i]));
    });
    if (![...map.values()].includes("empresa")) continue;

    const rows: LeadRow[] = [];
    const errors: { line: number; message: string }[] = [];
    const body = sheet.rows.slice(headerIdx + 1);
    if (body.length > LEAD_IMPORT_LIMIT) throw new ValidationError(`A planilha tem ${body.length} linhas; o limite por importação é ${LEAD_IMPORT_LIMIT}.`);
    body.forEach((r, i) => {
      const line = headerIdx + i + 2;
      if (!r.some((c) => cellText(c))) return;
      const get = (k: ColumnKey) => { for (const [col, key] of map) if (key === k) return r[col]; return undefined; };
      const raw = {
        line, empresa: cellText(get("empresa")), segmento: cellText(get("segmento")), cidade: cellText(get("cidade")),
        uf: cellText(get("uf")).toUpperCase(), site: cellText(get("site")), instagram: cellText(get("instagram")),
        telefone: cellText(get("telefone")), email: cellText(get("email")), oportunidade: cellText(get("oportunidade")),
        gatilho: cellText(get("gatilho")), oferta: cellText(get("oferta")), argumento: cellText(get("argumento")),
        frentes: businessLinesOf(`${cellText(get("frentes"))} ${cellText(get("oferta"))}`),
        valorCents: (() => { const v = get("valor"); if (typeof v === "number") return Math.round(v * 100); const t = cellText(v); return t ? parseBRLToCents(t) : null; })(),
        potencial: cellText(get("potencial")), prioridade: cellText(get("prioridade")), proximaAcao: cellText(get("proximaAcao")),
        dataProximaAcao: parseDateCell(get("dataProximaAcao")), fonte: cellText(get("fonte")), observacoes: cellText(get("observacoes")),
      };
      const parsed = leadRowSchema.safeParse(raw);
      if (parsed.success) rows.push(parsed.data);
      else errors.push({ line, message: parsed.error.issues.map((x) => `${x.path.join(".") || "linha"}: ${x.message}`).join("; ") });
    });
    return { rows, errors, ignoredColumns: ignored, sheet: sheet.name };
  }
  throw new ValidationError('Nenhuma aba tem a coluna "Empresa". Use o modelo de importação de prospecção.');
}

const titleOf = (r: LeadRow) => (r.oportunidade || `${r.oferta ? r.oferta.split(/[,(;]/)[0].trim() : "Prospecção"} — ${r.empresa}`).slice(0, 200);

export type LeadPreviewItem = { line: number; empresa: string; title: string; status: "nova_empresa" | "empresa_existente" | "duplicada"; existingCompany: string | null };

/** Mostra o que acontecerá com cada linha, sem gravar nada. */
export async function previewLeads(tx: Tx, actor: Actor, rows: LeadRow[]): Promise<LeadPreviewItem[]> {
  assertCan(actor, "crm.edit");
  assertCan(actor, "clients.create");
  const out: LeadPreviewItem[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const title = titleOf(r);
    const dup = await findDuplicateCompany(tx, r.empresa);
    const key = `${normalizeCompanyName(r.empresa)}|${normalizeCompanyName(title)}`;
    let status: LeadPreviewItem["status"] = dup ? "empresa_existente" : "nova_empresa";
    if (seen.has(key) || (dup && (await openOpportunityWithTitle(tx, dup.id, title)))) status = "duplicada";
    seen.add(key);
    out.push({ line: r.line, empresa: r.empresa, title, status, existingCompany: dup?.name ?? null });
  }
  return out;
}

async function openOpportunityWithTitle(tx: Tx, companyId: string, title: string) {
  const rows = await tx.select({ title: opportunities.title }).from(opportunities)
    .innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId))
    .where(and(eq(opportunities.companyId, companyId), isNull(opportunities.deletedAt), eq(pipelineStages.kind, "open")));
  const norm = normalizeCompanyName(title);
  return rows.some((o) => normalizeCompanyName(o.title) === norm);
}

function qualification(r: LeadRow): string {
  return [
    r.gatilho && `Gatilho público: ${r.gatilho}`,
    r.oferta && `Oferta recomendada: ${r.oferta}`,
    r.argumento && `Argumento: ${r.argumento}`,
    (r.potencial || r.prioridade) && `Potencial: ${r.potencial ?? "não informado"}${r.prioridade ? ` · Prioridade: ${r.prioridade}` : ""}`,
    r.fonte && `Fonte: ${r.fonte}`,
    r.observacoes && `Observações: ${r.observacoes}`,
  ].filter(Boolean).join("\n");
}

export type LeadImportResult = {
  companiesCreated: number; companiesReused: number; opportunitiesCreated: number;
  skipped: { line: number; empresa: string; reason: string }[];
  errors: { line: number; empresa: string; message: string }[];
};

/** Grava as linhas. Cada linha em sua própria transação: um erro não desfaz as demais. */
export async function importLeads(db: ReturnType<typeof getDb>, actor: Actor, raw: unknown[], opts: { source?: string } = {}): Promise<LeadImportResult> {
  assertCan(actor, "crm.edit");
  assertCan(actor, "clients.create");
  if (!Array.isArray(raw) || raw.length === 0) throw new ValidationError("Nenhuma linha para importar.");
  if (raw.length > LEAD_IMPORT_LIMIT) throw new ValidationError(`O limite por importação é ${LEAD_IMPORT_LIMIT} linhas.`);
  const rows = z.array(leadRowSchema).parse(raw);
  const result: LeadImportResult = { companiesCreated: 0, companiesReused: 0, opportunitiesCreated: 0, skipped: [], errors: [] };
  const today = todayISO();
  const seen = new Set<string>();

  for (const r of rows) {
    const title = titleOf(r);
    const key = `${normalizeCompanyName(r.empresa)}|${normalizeCompanyName(title)}`;
    if (seen.has(key)) { result.skipped.push({ line: r.line, empresa: r.empresa, reason: "Linha repetida na planilha" }); continue; }
    seen.add(key);
    try {
      const outcome = await db.transaction(async (tx) => {
        const existing = await findDuplicateCompany(tx, r.empresa);
        if (existing && (await openOpportunityWithTitle(tx, existing.id, title))) return "duplicada" as const;
        const company = existing ?? await createCompany(tx, actor, {
          name: r.empresa, segment: r.segmento, website: r.site, instagram: r.instagram, phone: r.telefone, email: r.email,
          city: r.cidade, state: r.uf, status: "lead", isStrategic: r.prioridade?.trim() === "1", source: opts.source ?? "Prospecção",
        }, "import");
        const opp = await createOpportunity(tx, actor, {
          title, companyId: company.id, stageKey: "lead", source: (r.fonte ? `${opts.source ?? "Prospecção"} · ${r.fonte}` : opts.source ?? "Prospecção").slice(0, 2000),
          businessLines: r.frentes, estimatedValueCents: r.valorCents ?? null,
          nextAction: r.proximaAcao ?? "Qualificar e preparar o primeiro contato pelo canal oficial",
          nextActionDate: r.dataProximaAcao ?? addDaysISO(today, 1),
        }, "import");
        const body = qualification(r);
        if (body) {
          await tx.insert(activities).values({ companyId: company.id, opportunityId: opp.id, type: "note", subject: "Qualificação da prospecção", body, userId: actor.userId, createdVia: "import" });
        }
        return existing ? "reaproveitada" as const : "nova" as const;
      });
      if (outcome === "duplicada") result.skipped.push({ line: r.line, empresa: r.empresa, reason: "Já existe oportunidade aberta com este título" });
      else {
        result.opportunitiesCreated++;
        if (outcome === "nova") result.companiesCreated++; else result.companiesReused++;
      }
    } catch (e) {
      result.errors.push({ line: r.line, empresa: r.empresa, message: (e as Error).message });
    }
  }
  await audit(db, actor, "crm.lead_import", { entityType: "opportunity", metadata: { ...result, total: rows.length } });
  return result;
}
