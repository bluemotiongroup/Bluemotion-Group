import { requireActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";

/** Planilha-modelo da prospecção (CSV com ";" e acentos, abre direto no Excel brasileiro). */
export async function GET() {
  const actor = await requireActor();
  if (!can(actor, "crm.edit")) return new Response("Sem permissão", { status: 403 });
  const linhas = [
    ["Empresa", "Segmento", "Cidade", "UF", "Site", "Instagram", "Telefone", "E-mail", "Gatilho", "Oferta", "Argumento", "Frentes", "Potencial", "Prioridade", "Próxima ação", "Data da próxima ação", "Fonte", "Observações"],
    ["Nome da empresa", "Varejo", "Sumaré", "SP", "empresa.com.br", "@empresa", "", "", "Fato público recente (inauguração, lançamento…)", "Inauguração completa", "Por que a Bluemotion resolve", "eventos, audiovisual", "Alto", "1", "Localizar canal de marketing", "16/12/2026", "https://link-da-fonte", "Exemplo — apague esta linha"],
  ];
  const csv = "﻿" + linhas.map((l) => l.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(";")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="modelo-prospeccao.csv"', "cache-control": "no-store" },
  });
}
