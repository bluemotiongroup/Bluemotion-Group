export const CONSENT = {
  aceito: { label: "Aceitou mensagens", tone: "done" },
  recusado: { label: "Não quer mensagens", tone: "rec" },
  nao_informado: { label: "Permissão não pedida", tone: "neutral" },
} as const;

export const AUTHOR: Record<string, string> = { cliente: "Cliente", agente: "Agente de atendimento", equipe: "Equipe (pelo sistema)", app: "Equipe (pelo celular)", painel: "Equipe (pelo painel da Zernio)", sistema: "Automático" };
export const STATUS: Record<string, string> = { recebida: "recebida", enviada: "enviada", entregue: "entregue", lida: "lida", falhou: "não entregue" };

/** Valores em décimos de milésimo de real. */
export const e4ToBRL = (e4: number) => (e4 / 10_000).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const e4ToInput = (e4: number) => (e4 / 10_000).toFixed(4).replace(".", ",");
