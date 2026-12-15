export const BOOKING_STATUS: Record<string, { label: string; tone: "done" | "pending" | "rec" | "neutral" | "motion" }> = {
  em_analise: { label: "Em análise", tone: "motion" },
  recusado: { label: "Recusado", tone: "rec" },
  aguardando_pagamento: { label: "Aguardando pagamento", tone: "pending" },
  pago: { label: "Pago", tone: "done" },
  cancelado: { label: "Cancelado", tone: "neutral" },
  expirado: { label: "Expirado", tone: "neutral" },
};
