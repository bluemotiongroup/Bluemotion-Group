import Link from "next/link";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { agents, toolAutonomy } from "@/server/db/schema";
import { can } from "@/server/auth/rbac";
import { ensureToolsRegistered } from "@/server/ai/tools";
import { AUTONOMY_LABEL, allTools, defaultLevel, type AutonomyLevel } from "@/server/ai/tools/registry";
import { AGENTS } from "@/server/ai/agents/definitions";
import { ORG_AGENT_TOOLS } from "@/server/ai/tools/org";
import { Badge, PageHeader, Panel, Table, td, th } from "@/components/ui";
import { ToolLevelSelect } from "./ToolLevelSelect";

export const metadata = { title: "Matriz de autonomia" };
export const dynamic = "force-dynamic";

const RISK = { read: "Consulta", write: "Altera dados internos", sensitive: "Efeito externo" } as const;

export default async function AutonomyPage() {
  const actor = await requirePage("company.view");
  ensureToolsRegistered();
  const db = getDb();
  const [overrides, rows] = await Promise.all([db.select().from(toolAutonomy), db.select().from(agents)]);
  const over = new Map(overrides.map((o) => [o.toolName, o.level]));
  const canManage = can(actor, "company.manage");
  const tools = allTools().sort((a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name));
  const ceilings = new Map(rows.map((r) => [r.key, r.autonomyCeiling]));
  const users = (name: string) => AGENTS.filter((a) => a.capability !== "planned" && ([...a.tools, ...ORG_AGENT_TOOLS] as string[]).includes(name));

  return (
    <>
      <PageHeader title="Matriz de autonomia" subtitle={<>O que cada agente pode fazer sozinho numa tarefa autônoma. <Link className="underline" href="/empresa">Voltar para Agentes de IA</Link></>} />
      <Panel className="mb-6" title="Como funciona">
        <ul className="space-y-1.5 text-sm">
          <li><b>{AUTONOMY_LABEL[1]}</b>: consultas e ações internas reversíveis. O agente executa e registra.</li>
          <li><b>{AUTONOMY_LABEL[2]}</b>: alterações internas com efeito no negócio. Executa se o teto do agente for 2 ou mais, sempre com as permissões de quem pediu.</li>
          <li><b>{AUTONOMY_LABEL[3]}</b>: efeito externo ou acima do teto do agente. Vai para a central de aprovações; nada é executado antes da decisão.</li>
          <li><b>{AUTONOMY_LABEL[4]}</b>: atos legais, pagamentos, notas, decisões societárias, presença física. Nunca é executado pelo sistema: o agente prepara e vira pendência de uma pessoa.</li>
          <li className="text-ink-2">Na conversa com o Jarvis (pessoa presente) valem as regras de sempre: ações sensíveis vão para aprovação e o nível 4 é recusado.</li>
        </ul>
      </Panel>

      <Panel title={`Ferramentas (${tools.length})`} padded={false} className="mb-6">
        <Table>
          <thead><tr><th className={th}>Ferramenta</th><th className={th}>Área</th><th className={th}>Tipo</th><th className={th}>Nível</th><th className={th}>Agentes que usam</th></tr></thead>
          <tbody>
            {tools.map((t) => {
              const def = defaultLevel(t);
              const cur = (over.get(t.name) ?? def) as AutonomyLevel;
              const who = users(t.name);
              return (
                <tr key={t.name}>
                  <td className={td}><code className="text-[13px]">{t.name}</code>{t.taskOnly && <span className="ml-1 text-xs text-ink-3">(só em tarefas)</span>}</td>
                  <td className={td}>{t.domain}</td>
                  <td className={td}>{RISK[t.risk]}</td>
                  <td className={td}>{canManage ? <ToolLevelSelect tool={t.name} value={over.get(t.name) ?? null} defaultLevel={def} sensitive={t.risk === "sensitive"} /> : <Badge tone={cur >= 4 ? "rec" : cur === 3 ? "pending" : "neutral"}>Nível {cur}</Badge>}</td>
                  <td className={td}><span className="text-[13px] text-ink-2">{who.length === AGENTS.filter((a) => a.capability !== "planned").length ? "todos" : who.map((a) => a.key).join(", ") || "só o Jarvis na conversa"}</span></td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Panel>

      <Panel title="Teto de autonomia por agente" padded={false}>
        <Table>
          <thead><tr><th className={th}>Agente</th><th className={th}>Cargo</th><th className={th}>Teto</th></tr></thead>
          <tbody>{AGENTS.filter((a) => a.capability !== "planned").map((a) => (
            <tr key={a.key}><td className={td}><Link className="font-medium hover:underline" href={`/empresa/agentes/${a.key}`}>{a.name}</Link></td><td className={td}>{a.title}</td><td className={td}>{AUTONOMY_LABEL[(ceilings.get(a.key) ?? a.autonomyCeiling) as AutonomyLevel]}</td></tr>
          ))}</tbody>
        </Table>
        {canManage && <p className="px-5 py-3 text-[13px] text-ink-3">Para mudar o teto de um agente, abra a ficha dele.</p>}
      </Panel>
    </>
  );
}
