// Roteiro de edição: trechos do voo pela sede (tempo do roteiro T0→T1) com duração em compassos da trilha (92 BPM),
// para que cada corte caia no tempo forte da música.
export const FPS = 30;
export const BAR = (60 / 92) * 4; // 2,6087 s
export const H = 5; // meia transição (quadros) de cada lado do corte

export const SEGS = [
  { key: "abertura", T0: 0, T1: 20.0, bars: 7 },
  { key: "recepcao", T0: 20.0, T1: 30.5, bars: 3, card: { n: "01", title: "Recepção", eyebrow: "A entrada da sede", sub: "Daqui se vê a empresa inteira", accent: "#5C80FF" } },
  { key: "diretoria", T0: 31.0, T1: 50.0, bars: 5, card: { n: "02", title: "Diretoria", eyebrow: "Centro de comando", sub: "Jarvis, o CEO de IA, e o Agente de Estratégia", accent: "#3D66F5" } },
  { key: "comercial", T0: 67.0, T1: 87.0, bars: 5, card: { n: "03", title: "Comercial", eyebrow: "Prospecção, relacionamento e vendas", sub: "Agente Comercial e Agente de Inteligência de Mercado", accent: "#14B8A6" } },
  { key: "marketing", T0: 103.0, T1: 119.5, bars: 4, card: { n: "04", title: "Marketing", eyebrow: "Estratégia, conteúdo e campanhas", sub: "Agente de Marketing", accent: "#EC4899" } },
  { key: "criacao", T0: 137.5, T1: 149.5, bars: 4, card: { n: "05", title: "Criação e design", eyebrow: "Identidade, peças e materiais das marcas", sub: "", accent: "#A855F7" } },
  { key: "estudio", T0: 168.0, T1: 177.0, bars: 3, card: { n: "06", title: "Estúdio audiovisual", eyebrow: "Gravações, edição e podcasts", sub: "Agente Audiovisual", accent: "#8B5CF6" } },
  { key: "eventos", T0: 213.0, T1: 231.0, bars: 5, card: { n: "07", title: "Eventos e Mídia LED", eyebrow: "Palco, som, luz, ativações e painéis de LED", sub: "Agente de Eventos e Agente de Mídia", accent: "#F97316" } },
  { key: "financeiro", T0: 249.0, T1: 262.0, bars: 4, card: { n: "08", title: "Financeiro", eyebrow: "Receitas, custos e rentabilidade", sub: "Agente Financeiro e Agente de Controladoria", accent: "#0EA5E9" } },
  { key: "tecnologia", T0: 283.0, T1: 300.5, bars: 5, card: { n: "09", title: "Tecnologia e IA", eyebrow: "Agentes, automações e o próprio sistema", sub: "Agente de Tecnologia, Agente de BI e Agente de Conhecimento", accent: "#06B6D4" } },
  { key: "final", T0: 313.0, T1: 342.0, bars: 8 },
  { key: "fim", T0: 342.0, T1: 342.0, bars: 2, still: true },
];

let cum = 0;
for (const s of SEGS) { s.F0 = Math.round(cum * BAR * FPS); cum += s.bars; s.F1 = Math.round(cum * BAR * FPS); s.t0 = s.F0 / FPS; s.t1 = s.F1 / FPS; }
export const N = SEGS[SEGS.length - 1].F1;
export const DURATION = N / FPS;

/** Quadros que o arquivo do trecho k contém (com meia transição antes e depois). */
export function rangeOf(k) {
  const s = SEGS[k];
  return [Math.max(0, s.F0 - (k > 0 ? H : 0)), Math.min(N, s.F1 + (k < SEGS.length - 1 ? H : 0))];
}
export function tourTime(k, f) {
  const s = SEGS[k];
  if (s.still) return s.T0;
  return s.T0 + ((f - s.F0) / (s.F1 - s.F0)) * (s.T1 - s.T0);
}
