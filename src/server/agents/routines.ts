import { and, asc, eq, gte, isNull, notInArray, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { agentTasks, automations, companies, opportunities, pipelineStages } from "../db/schema";
import { actorForUser, can, usersWithEffectivePermission } from "../auth/rbac";
import { SETTING_KEYS, getSetting, isAiPaused } from "../modules/settings";
import { notify } from "../modules/notifications";
import { pickToday, weekStart, weeklyTarget } from "../sales/messages";
import { queueToday } from "../sales/queue";
import { aiStatus } from "../ai/router";
import { addDaysISO, todayISO } from "@/lib/format";
import { assignTask, TERMINAL } from "./tasks";

/**
 * Rotinas dos agentes: automações que colocam trabalho real na fila dos agentes em horários fixos.
 * Regras: só criam tarefa quando existe o que fazer (dado real no sistema); nunca duas tarefas abertas da
 * mesma rotina; o mandante é a direção (quem responde pela empresa), então as permissões e a matriz de
 * autonomia valem como se ela tivesse pedido. Nada sai para fora da empresa sem aprovação.
 */

export type RoutineResult = { notificacoes: number; itens: number; detalhes?: unknown };

const tz = () => process.env.AUTOMATIONS_TIMEZONE || "America/Sao_Paulo";
const skipped = (motivo: string): RoutineResult => ({ notificacoes: 0, itens: 0, detalhes: { motivo } });

const OUTBOUND_RULES = `Regras desta rotina: trabalhe só com os dados do sistema; não invente empresas, contatos, preços nem resultados; nada sai para fora da empresa (mensagem, e-mail, publicação): cada comunicação externa vira um rascunho com preparar_acao_humana para a direção aprovar e enviar; não assuma compromissos comerciais nem gastos. Termine com um resumo objetivo do que fez e do que ficou pendente.`;

/** Cria a tarefa da rotina, se não houver bloqueio. */
async function enqueue(tx: Tx, key: string, spec: { agentKey: string; title: string; instructions: string; priority?: "low" | "medium" | "high" }): Promise<RoutineResult> {
  if (await isAiPaused(tx)) return skipped("IA pausada pelo administrador");
  if (await getSetting<boolean>(tx, SETTING_KEYS.agentsPaused, false)) return skipped("Agentes autônomos pausados");
  const st = aiStatus();
  if (!st.available) return skipped(`IA não configurada: ${st.reason}`);

  const [open] = await tx.select({ id: agentTasks.id }).from(agentTasks)
    .where(and(eq(agentTasks.relatedEntityType, "automation"), eq(agentTasks.relatedEntityId, key), notInArray(agentTasks.status, TERMINAL))).limit(1);
  if (open) return skipped("A tarefa anterior desta rotina ainda não terminou");

  const [auto] = await tx.select({ ownerId: automations.ownerId }).from(automations).where(eq(automations.key, key));
  const ownerId = auto?.ownerId ?? (await usersWithEffectivePermission(tx, "company.manage"))[0]?.id;
  if (!ownerId) return skipped("Sem pessoa da direção para ser a mandante da rotina");
  const actor = await actorForUser(tx, ownerId, { type: "automation", agentKey: key });
  if (!can(actor, "company.assign")) return skipped("A mandante da rotina não pode atribuir tarefas a agentes");

  try {
    const { task } = await assignTask(tx, actor, {
      agentKey: spec.agentKey, title: spec.title, instructions: `${spec.instructions}\n\n${OUTBOUND_RULES}`,
      priority: spec.priority ?? "medium", relatedEntityType: "automation", relatedEntityId: key,
    });
    return { notificacoes: 0, itens: 1, detalhes: { tarefa: task.id, agente: spec.agentKey } };
  } catch (e) {
    return skipped((e as Error).message);
  }
}

export const ROUTINE_HANDLERS: Record<string, (tx: Tx, params: Record<string, unknown>) => Promise<RoutineResult>> = {
  /**
   * Todo dia útil: escolhe as empresas do dia (quem respondeu, retornos vencidos e primeiros contatos) e pede ao Agente
   * Comercial uma mensagem própria para cada uma. As mensagens esperam aprovação em Vendas do dia.
   */
  "agentes.comercial_diario": async (tx, p) => {
    const r = await queueToday(tx, { retornos: p.retornos === undefined ? undefined : Number(p.retornos) });
    if ("skip" in r) return skipped(r.skip);
    return { notificacoes: 0, itens: r.picks.length, detalhes: { tarefa: r.tasks[0], tarefas: r.tasks, agente: "comercial", empresas: r.picks.map((x) => ({ empresa: x.company, tipo: x.kind })) } };
  },

  /** Todo dia útil: se faltam empresas para a próxima semana e a pesquisa web está ligada, o agente procura novas com fonte pública. */
  "agentes.prospeccao_diaria": async (tx) => {
    const [target, { stock }] = await Promise.all([weeklyTarget(tx), pickToday(tx, { novas: 0, retornos: 0 })]);
    if (stock >= target) return skipped(`Há ${stock} empresas esperando o primeiro contato: suficiente para a semana`);
    if (!(await getSetting<boolean>(tx, SETTING_KEYS.agentsWebSearch, false))) {
      let n = 0;
      if (stock < target / 2) for (const u of await usersWithEffectivePermission(tx, "company.manage")) {
        if (await notify(tx, { userId: u.id, kind: "sales_stock", title: `Restam ${stock} empresa(s) para o primeiro contato`, body: "Importe uma lista nova ou ligue a pesquisa web dos agentes em Configurações › Sistema para o Agente Comercial procurar empresas.", link: "/comercial/importar", dedupeKey: `sales-stock:${u.id}:${weekStart(todayISO(tz()))}` })) n++;
      }
      return { ...skipped("A pesquisa web dos agentes está desligada"), notificacoes: n };
    }
    const want = Math.min(8, target - stock);
    return enqueue(tx, "agentes.prospeccao_diaria", {
      agentKey: "comercial", title: `Prospecção: até ${want} empresas novas`,
      instructions: `Encontre até ${want} empresas médias ou grandes de Sumaré, Campinas, Hortolândia, Americana, Nova Odessa, Paulínia e região metropolitana de Campinas com um fato público dos últimos 6 meses que torne a Bluemotion útil agora: inauguração, expansão, lançamento, feira, campanha, aniversário, mudança de marca ou contratação de marketing. Setores com prioridade: indústria, varejo, concessionárias, incorporadoras e construtoras, saúde, franquias, distribuidoras, tecnologia e energia. Prefira quem pode ter contrato contínuo de 6 a 12 meses.\nPara cada uma: pesquise na web, confirme o fato na página da fonte, use buscar_cliente para ver se já está no sistema e, se não estiver, use cadastrar_empresa_prospectada com o gatilho, a data e o endereço da fonte. Só cadastre o que a pesquisa mostrou: sem fonte, não cadastre. Não registre dados de pessoas. Entregar menos empresas, todas verdadeiras, é melhor do que completar o número.`,
    });
  },

  /** Toda segunda: leads novos ou ainda sem qualificação recebem oferta, argumento e próximo passo. */
  "agentes.qualificacao_semanal": async (tx, p) => {
    const limit = Number(p.max ?? 20);
    const rows = await tx.select({ id: opportunities.id, number: opportunities.number, company: companies.name, city: companies.city, segment: companies.segment })
      .from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId)).innerJoin(companies, eq(companies.id, opportunities.companyId))
      .where(and(isNull(opportunities.deletedAt), eq(pipelineStages.key, "lead")))
      .orderBy(asc(opportunities.createdAt)).limit(limit);
    if (!rows.length) return skipped("Nenhum lead na etapa inicial do funil");
    const list = rows.map((r) => `- #${r.number} (${r.id}) · ${r.company}${r.segment ? ` · ${r.segment}` : ""}${r.city ? ` · ${r.city}` : ""}`).join("\n");
    return enqueue(tx, "agentes.qualificacao_semanal", {
      agentKey: "comercial", title: `Qualificação semanal de leads (${rows.length})`,
      instructions: `Leads na etapa inicial do funil:\n${list}\n\nPara cada lead: confira a qualificação registrada (gatilho público, oferta, argumento, fonte); se a pesquisa web estiver disponível para você, confirme o gatilho e o canal oficial de contato da empresa (só dados corporativos públicos; nunca colete dados pessoais de funcionários); escolha a oferta de entrada mais adequada; registre um argumento personalizado e a próxima ação com data. Leads sem gatilho verificável: proponha descartá-los, com o motivo.`,
    });
  },

  /** Toda segunda: pautas da semana para os canais da própria Bluemotion. */
  "agentes.conteudo_semanal": async (tx) => {
    const today = todayISO(tz());
    return enqueue(tx, "agentes.conteudo_semanal", {
      agentKey: "marketing", title: `Pautas de conteúdo da semana de ${today.split("-").reverse().join("/")}`,
      instructions: `Prepare as pautas da semana (${today} a ${addDaysISO(today, 6)}) para os canais da Bluemotion: 3 publicações de feed (Reels ou carrossel) e uma ideia de stories por dia útil. Posicionamento: parceira estratégica premium que integra marketing, audiovisual, eventos e estrutura própria (LED, som, luz, totens) em Sumaré e região. Para cada pauta: formato, gancho dos 3 primeiros segundos, roteiro em tópicos, objetivo e material necessário. Use cases só se estiverem registrados no sistema ou na memória; nunca invente clientes, números ou depoimentos. Entregue as pautas para aprovação da direção com preparar_acao_humana.`,
    });
  },

  /** Toda segunda: radar de oportunidades (missão contínua do proprietário, 16/12/2026). Sempre há o que analisar. */
  "agentes.radar_semanal": async (tx) => {
    const today = todayISO(tz());
    return enqueue(tx, "agentes.radar_semanal", {
      agentKey: "mercado", title: `Radar de oportunidades da semana de ${today.split("-").reverse().join("/")}`,
      instructions: `Entregue o radar de oportunidades desta semana, seguindo a diretriz estratégica do proprietário.
1. Antes, use "acompanhar_tarefas" para ver os radares anteriores e não repita oportunidades já apresentadas; atualize-as só se houver fato novo.
2. Traga de 3 a 5 oportunidades, misturando ganhos rápidos e apostas de longo prazo: novas receitas, serviços que aumentem o ticket médio, receitas recorrentes, monetização das telas de LED (ParkCity Sumaré, shopping de Mogi Mirim e painel do centro de Sumaré), dos equipamentos e estruturas de eventos e dos pacotes audiovisuais, produtos escaláveis (inclusive a própria tecnologia do BLUEMOTION OS), parcerias e novos mercados.
3. Para cada uma: nome e posicionamento; proposta de valor; público ideal; estrutura de entrega; preço sugerido; margem estimada; estratégia de aquisição; possibilidade de automação e escala; investimento necessário; potencial de faturamento mensal; prazo de retorno; e notas de 1 a 5 para potencial financeiro, facilidade de implementação, velocidade até o primeiro dinheiro e impacto estratégico.
4. Ordene pelo que gera dinheiro mais rápido. Para a primeira da lista, proponha o primeiro passo que pode ser feito nesta semana dentro das permissões existentes.
5. Use os dados do sistema (CRM, propostas, mídia, histórico) e, se a pesquisa web estiver disponível para você, referências de mercado com a fonte. Marque cada número como DADO CONFIRMADO, ESTIMATIVA ou HIPÓTESE.`,
    });
  },

  /** Dia 1 de cada mês: relatório do funil do mês anterior, etapa por etapa. */
  "agentes.relatorio_mensal": async (tx) => {
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(opportunities)
      .where(and(isNull(opportunities.deletedAt), gte(opportunities.updatedAt, new Date(Date.now() - 62 * 86400_000))));
    if (!n) return skipped("Nenhuma movimentação comercial nos últimos dois meses");
    return enqueue(tx, "agentes.relatorio_mensal", {
      agentKey: "bi", title: "Relatório comercial do mês",
      instructions: `Monte o relatório comercial do mês anterior com os dados do sistema, separando sempre: atividade registrada, oportunidades abertas, propostas enviadas, negociações em andamento, contratos fechados e dinheiro recebido (este só conta o que foi registrado como recebido). Calcule a conversão de cada etapa para a seguinte quando houver base, compare com as metas se estiverem definidas e aponte os 3 gargalos principais com uma ação concreta para cada. Não estime o que não está registrado.`,
    });
  },
};
