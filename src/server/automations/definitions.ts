/**
 * Catálogo das automações disponíveis. A lógica fica em runner.ts.
 * Nível de autonomia: 1 consultivo (só alerta/recomenda) · 2 preparatório · 3 execução autorizada · 4 supervisionada.
 * As automações de alerta são nível 1: identificam e notificam, sem alterar dados de negócio.
 * As rotinas dos agentes (categoria Agentes) são nível 2: colocam uma tarefa na fila de um agente quando há
 * trabalho real a fazer; o agente prepara, e o que sai para fora da empresa passa pela aprovação da direção.
 */
export const AUTOMATION_DEFINITIONS = [
  {
    key: "comercial.proposta_sem_retorno", category: "Comercial", name: "Propostas sem retorno",
    description: "Avisa o responsável quando uma proposta enviada passa do prazo sem decisão do cliente.",
    scheduleCron: "0 9 * * 1-5", params: { days: 5 }, autonomyLevel: 1,
  },
  {
    key: "comercial.oportunidade_parada", category: "Comercial", name: "Oportunidades paradas",
    description: "Identifica oportunidades abertas sem movimentação nem atividade e sugere follow-up ao responsável.",
    scheduleCron: "0 9 * * 1", params: { days: 14 }, autonomyLevel: 1,
  },
  {
    key: "comercial.proxima_acao", category: "Comercial", name: "Próximas ações do dia",
    description: "Lembra cada responsável das próximas ações comerciais marcadas para hoje ou atrasadas.",
    scheduleCron: "30 8 * * 1-5", params: {}, autonomyLevel: 1,
  },
  {
    key: "comercial.verificar_respostas", category: "Comercial", name: "Respostas às mensagens de venda",
    description: "A cada 20 minutos, das 7h às 20h: procura no Outlook conectado as respostas das empresas contatadas, registra, move o funil e pede o rascunho da resposta. Sem o Microsoft 365 conectado, as respostas são registradas em Vendas do dia.",
    scheduleCron: "*/20 7-20 * * *", params: {}, autonomyLevel: 2,
  },
  {
    key: "comercial.resumo_vendas", category: "Comercial", name: "Resumo das vendas do dia",
    description: "Dias úteis às 18h: avisa a direção quantas mensagens foram preparadas, aprovadas e enviadas, quem respondeu, o que ainda espera decisão e quantas empresas restam.",
    scheduleCron: "0 18 * * 1-5", params: {}, autonomyLevel: 1,
  },
  {
    key: "operacoes.tarefas_atrasadas", category: "Operações", name: "Tarefas atrasadas",
    description: "Avisa o responsável (ou o dono do projeto, se a tarefa estiver sem responsável) sobre tarefas vencidas.",
    scheduleCron: "0 8 * * 1-5", params: {}, autonomyLevel: 1,
  },
  {
    key: "operacoes.projetos_em_risco", category: "Operações", name: "Projetos em risco de atraso",
    description: "Alerta o responsável quando o projeto vence em até N dias e ainda tem tarefas abertas, ou já passou do prazo.",
    scheduleCron: "15 8 * * 1-5", params: { days: 3 }, autonomyLevel: 1,
  },
  {
    key: "direcao.resumo_diario", category: "Direção", name: "Resumo diário da operação",
    description: "Todas as manhãs prepara um resumo com dados reais (tarefas atrasadas, propostas aguardando, aprovações, projetos em risco) para a direção.",
    scheduleCron: "0 7 * * 1-5", params: {}, autonomyLevel: 1,
  },
  {
    key: "agentes.comercial_diario", category: "Agentes", name: "Rotina diária do Agente Comercial",
    description: "Dias úteis às 8h: escolhe as empresas do dia (quem respondeu, retornos vencidos e primeiros contatos, dentro da meta da semana) e o Agente Comercial escreve uma mensagem para cada uma. Tudo espera aprovação em Vendas do dia; nada é enviado sozinho.",
    scheduleCron: "0 8 * * 1-5", params: {}, autonomyLevel: 2,
  },
  {
    key: "agentes.prospeccao_diaria", category: "Agentes", name: "Prospecção de empresas novas",
    description: "Dias úteis às 6h30: quando faltam empresas para a semana, o Agente Comercial procura novas na web, com fonte pública, e as cadastra no funil. Depende da pesquisa web ligada; sem ela, avisa a direção que a lista está acabando.",
    scheduleCron: "30 6 * * 1-5", params: {}, autonomyLevel: 2,
  },
  {
    key: "agentes.qualificacao_semanal", category: "Agentes", name: "Qualificação semanal de leads",
    description: "Segundas às 9h: se houver leads na etapa inicial do funil, o Agente Comercial confere gatilho, oferta, argumento e próxima ação de cada um.",
    scheduleCron: "0 9 * * 1", params: { max: 20 }, autonomyLevel: 2,
  },
  {
    key: "agentes.conteudo_semanal", category: "Agentes", name: "Pautas de conteúdo da semana",
    description: "Segundas às 8h30: o Agente de Marketing prepara as pautas da semana para os canais da Bluemotion e as envia para aprovação.",
    scheduleCron: "30 8 * * 1", params: {}, autonomyLevel: 2,
  },
  {
    key: "agentes.relatorio_mensal", category: "Agentes", name: "Relatório comercial do mês",
    description: "Dia 1 às 8h: o Agente de BI monta o relatório do funil do mês anterior, etapa por etapa, sem confundir atividade com faturamento.",
    scheduleCron: "0 8 1 * *", params: {}, autonomyLevel: 2,
  },
  {
    key: "agentes.radar_semanal", category: "Agentes", name: "Radar de oportunidades da semana",
    description: "Segundas às 10h: o Agente de Inteligência de Mercado entrega de 3 a 5 oportunidades de receita, produto, tecnologia ou expansão, estruturadas e classificadas, priorizando o que gera dinheiro mais rápido (missão contínua do proprietário).",
    scheduleCron: "0 10 * * 1", params: {}, autonomyLevel: 2,
  },
  {
    key: "midia.verificar_anuncios", category: "Mídia LED", name: "Verificar anúncios e criar cobranças",
    description: "A cada 5 minutos: analisa as artes em espera (regras + IA), recusa o que não pode ser veiculado e cria no Asaas a cobrança do que foi aprovado.",
    scheduleCron: "*/5 * * * *", params: { max: 5 }, autonomyLevel: 3,
  },
  {
    key: "midia.expirar_reservas", category: "Mídia LED", name: "Liberar vagas não pagas",
    description: "De hora em hora: reservas não pagas até o dia seguinte ao vencimento expiram, a vaga volta a ficar livre e a cobrança é removida no Asaas.",
    scheduleCron: "7 * * * *", params: {}, autonomyLevel: 3,
  },
  {
    key: "midia.telas_fora_do_ar", category: "Mídia LED", name: "Telas fora do ar",
    description: "A cada 15 minutos, no horário de funcionamento: avisa a direção quando uma tela para de buscar a programação.",
    scheduleCron: "*/15 * * * *", params: {}, autonomyLevel: 1,
  },
  {
    key: "whatsapp.responder_pendentes", category: "WhatsApp", name: "Responder mensagens pendentes",
    description: "A cada 2 minutos: o agente de atendimento responde mensagens do WhatsApp que ficaram sem resposta (rede de segurança; a resposta normal sai na hora).",
    scheduleCron: "*/2 * * * *", params: { max: 10 }, autonomyLevel: 3,
  },
  {
    key: "whatsapp.retomar_conversas", category: "WhatsApp", name: "Retomar conversas paradas",
    description: "De hora em hora, de segunda a sábado das 9h às 18h: envia o modelo aprovado a quem aceitou receber mensagens e parou de responder. Desligada até a direção ligar e definir um teto.",
    scheduleCron: "20 9-18 * * 1-6", params: { max: 20 }, autonomyLevel: 3,
  },
] as const;

/** Rotinas que não rodam em feriado nacional (o agendamento já exclui o fim de semana). */
export const BUSINESS_DAY_ONLY: readonly string[] = ["agentes.comercial_diario", "agentes.prospeccao_diaria", "comercial.resumo_vendas"];

export type AutomationKey = (typeof AUTOMATION_DEFINITIONS)[number]["key"];
