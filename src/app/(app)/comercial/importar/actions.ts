"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { runAction, type ActionState } from "@/server/web/action";
import { assertCan } from "@/server/auth/rbac";
import { ValidationError } from "@/server/errors";
import { IMPORT_LIMITS, readSpreadsheet } from "@/server/imports/read-file";
import { importLeads, parseLeadSheets, previewLeads } from "@/server/modules/lead-import";

/** Lê a planilha de prospecção e mostra o que acontecerá com cada linha. Nada é gravado aqui. */
export async function previewLeadsAction(fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    assertCan(actor, "crm.edit");
    assertCan(actor, "clients.create");
    const f = fd.get("arquivo");
    if (!(f instanceof File) || !f.name) throw new ValidationError("Escolha um arquivo .csv, .xlsx ou .xls.");
    if (f.size > IMPORT_LIMITS.maxBytes) throw new ValidationError("O arquivo passa de 10 MB.");
    const file = await readSpreadsheet(f.name, new Uint8Array(await f.arrayBuffer()));
    const parsed = parseLeadSheets(file.sheets);
    const preview = await previewLeads(getDb(), actor, parsed.rows);
    return { ok: true, data: { fileName: f.name, rows: parsed.rows, errors: parsed.errors, ignoredColumns: parsed.ignoredColumns, preview } };
  });
}

/** Grava as linhas conferidas: empresa (nova ou existente) + oportunidade com próxima ação. */
export async function importLeadsAction(rows: unknown[], source: string): Promise<ActionState> {
  return runAction(async (actor) => {
    const label = typeof source === "string" && source.trim() ? source.trim().slice(0, 120) : "Prospecção";
    const result = await importLeads(getDb(), actor, rows, { source: label });
    revalidatePath("/comercial");
    revalidatePath("/clientes");
    return { ok: true, data: { result } };
  });
}
