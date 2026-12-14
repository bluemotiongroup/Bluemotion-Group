/** Rótulos e tons da tela Empresa e do escritório 3D (compartilhados entre servidor e navegador). */
export const AGENT_STATE = {
  idle: { label: "Disponível", tone: "neutral" },
  working: { label: "Trabalhando", tone: "motion" },
  waiting_approval: { label: "Aguardando aprovação", tone: "pending" },
  blocked: { label: "Bloqueado (IA indisponível)", tone: "pending" },
  error: { label: "Última execução falhou", tone: "rec" },
  paused: { label: "Pausado", tone: "rec" },
} as const;

export const CAPABILITY = {
  operational: { label: "Operacional", tone: "done" },
  limited: { label: "Limitado", tone: "pending" },
  planned: { label: "Vaga planejada", tone: "neutral" },
} as const;

export const TASK_STATUS = {
  queued: { label: "Na fila", tone: "neutral" },
  running: { label: "Em execução", tone: "motion" },
  waiting_approval: { label: "Aguardando aprovação", tone: "pending" },
  waiting_subtasks: { label: "Aguardando subtarefas", tone: "motion" },
  done: { label: "Concluída", tone: "done" },
  failed: { label: "Falhou", tone: "rec" },
  escalated: { label: "Escalada", tone: "pending" },
  cancelled: { label: "Cancelada", tone: "neutral" },
} as const;

export const ORIGIN = { owner: "Pessoa", jarvis: "Jarvis (conversa)", agent: "Delegação de agente", automation: "Automação" } as const;
export const MESSAGE_KIND = { delegation: "Delegação", report: "Relatório", escalation: "Escalonamento", info: "Registro", approval: "Aprovação" } as const;
export const PRIORITY = { low: "Baixa", medium: "Média", high: "Alta", urgent: "Urgente" } as const;

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "sem dados" : `${Math.round(v * 100)}%`);
export const usd = (v: number) => `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
