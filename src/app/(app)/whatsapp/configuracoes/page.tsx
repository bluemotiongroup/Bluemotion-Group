import Link from "next/link";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { MAX_AGENT_REPLIES_PER_DAY, getWaConfig, whatsappOverview } from "@/server/whatsapp/conversations";
import { missingWhatsAppVars } from "@/server/whatsapp/cloud";
import { Badge, KeyValues, Notice, PageHeader, Panel } from "@/components/ui";
import { formatBRL, formatDateTime } from "@/lib/format";
import { ConfigForm } from "../forms";
import { e4ToInput } from "../labels";

export const metadata = { title: "WhatsApp · configurações" };

export default async function WhatsAppConfigPage() {
  const actor = await requirePage("whatsapp.manage");
  const db = getDb();
  const [cfg, o] = await Promise.all([getWaConfig(db), whatsappOverview(db, actor)]);
  const missing = missingWhatsAppVars();
  const base = (process.env.APP_URL || "").replace(/\/$/, "");
  return (
    <div className="space-y-6">
      <PageHeader title="Configurações do WhatsApp" subtitle={<><Link href="/whatsapp" className="hover:text-ink">WhatsApp</Link> · API oficial da Meta</>} />

      <Panel title="Conexão">
        {missing.length === 0
          ? <Notice tone="done"><b>Número conectado.</b> {o.lastInboundAt ? `Última mensagem recebida em ${formatDateTime(o.lastInboundAt)}.` : "Ainda não chegou nenhuma mensagem: confira o webhook no painel da Meta."}</Notice>
          : <Notice tone="pending"><b>Falta configurar no servidor:</b> {missing.join(", ")}. Os valores ficam nas variáveis dos serviços web e worker no Railway, nunca aqui.</Notice>}
        <div className="mt-4">
          <KeyValues items={[
            { label: "Endereço do webhook (Callback URL)", value: <code className="break-all text-xs">{base}/api/whatsapp/webhook</code> },
            { label: "Token de verificação", value: "o mesmo valor de WHATSAPP_VERIFY_TOKEN" },
            { label: "Campo a assinar", value: <code className="text-xs">messages</code> },
            { label: "Gasto estimado no mês", value: `${formatBRL(Math.round(o.spendE4 / 100))}${cfg.monthlyCapCents !== null ? ` de ${formatBRL(cfg.monthlyCapCents)}` : " (sem teto)"}` },
            { label: "Retomada de conversas", value: cfg.followup.enabled ? <Badge tone="done">Ligada · {cfg.followup.templateName}</Badge> : <Badge>Desligada</Badge> },
          ]} />
        </div>
      </Panel>

      <Panel title="Atendimento">
        <ConfigForm canManage cfg={{
          autoReply: cfg.autoReply, knowledge: cfg.knowledge,
          monthlyCap: cfg.monthlyCapCents === null ? "" : (cfg.monthlyCapCents / 100).toFixed(2).replace(".", ","),
          followup: cfg.followup,
          rates: { service: e4ToInput(cfg.ratesE4.service), utility: e4ToInput(cfg.ratesE4.utility), marketing: e4ToInput(cfg.ratesE4.marketing) },
        }} />
      </Panel>

      <Panel title="Regras que o sistema segue sozinho">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
          <li>O agente se apresenta como assistente virtual, usa só as informações desta página, dos serviços cadastrados e das telas de LED com preço, e não fecha negócio, não dá desconto nem promete prazo.</li>
          <li>Quem escreve SAIR, PARAR ou STOP deixa de receber mensagens da empresa na hora.</li>
          <li>A empresa só inicia conversa (retomada) com quem aceitou receber mensagens, sempre com modelo aprovado pela Meta.</li>
          <li>Depois de {MAX_AGENT_REPLIES_PER_DAY} respostas automáticas em 24 h para a mesma pessoa, ou no teto do mês, a conversa passa para a equipe.</li>
          <li>Preços por mensagem são estimativas da tabela da Meta para o Brasil (marketing R$ 0,3217; utilidade e serviço R$ 0,0350). O valor real está na fatura da Meta.</li>
        </ul>
      </Panel>
    </div>
  );
}
