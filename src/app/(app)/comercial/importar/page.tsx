import Link from "next/link";
import { Download } from "lucide-react";
import { requirePage } from "@/server/web/session";
import { assertCan } from "@/server/auth/rbac";
import { ButtonLink, PageHeader, Panel } from "@/components/ui";
import { LEAD_IMPORT_LIMIT } from "@/server/modules/lead-import";
import { LeadImport } from "./LeadImport";

export const metadata = { title: "Importar prospecção" };

export default async function ImportLeadsPage() {
  const actor = await requirePage("crm.edit");
  assertCan(actor, "clients.create");
  return (
    <div className="space-y-6">
      <PageHeader title="Importar prospecção"
        subtitle={<><Link href="/comercial" className="hover:text-ink">Comercial</Link> · cada linha vira um lead com oportunidade, responsável e próxima ação</>}
        actions={<ButtonLink variant="ghost" href="/comercial/importar/modelo"><Download size={15} />Planilha-modelo</ButtonLink>} />
      <Panel>
        <LeadImport limit={LEAD_IMPORT_LIMIT} />
      </Panel>
      <Panel title="Como funciona">
        <ul className="grid gap-2 text-sm text-ink-2 md:grid-cols-2">
          <li>A coluna <b>Empresa</b> é obrigatória. As demais são reconhecidas pelo nome (Segmento, Cidade, Site, Gatilho, Oferta, Argumento, Próxima ação, Fonte…).</li>
          <li>Empresa que já existe é reaproveitada, nunca sobrescrita. Oportunidade aberta com o mesmo título é pulada.</li>
          <li>Gatilho, oferta, argumento, potencial e fonte ficam registrados no histórico da oportunidade.</li>
          <li>Sem próxima ação na planilha, o sistema marca &quot;qualificar e preparar o primeiro contato&quot; para o dia seguinte. A rotina do Agente Comercial e os avisos usam essa data.</li>
          <li>Nomes de pessoas não são importados: o contato entra no cadastro quando alguém da empresa responder, com a base LGPD anotada.</li>
          <li>Você confere tudo antes de gravar. Limite de {LEAD_IMPORT_LIMIT} linhas por arquivo.</li>
        </ul>
      </Panel>
    </div>
  );
}
