import { ZONE_BY_KEY, type Desk, type ZoneKey } from "../hq-layout";

/**
 * BLUEMOTION EXPERIENCE — roteiro do voo de câmera pela sede.
 * Tudo é calculado da planta real (salas, portas, painéis e mesas de lib/hq-layout): a câmera passa pelo eixo dos
 * corredores e pelo centro das portas, abaixo da altura das paredes só dentro das salas e corredores, e sobe acima
 * delas quando atravessa a sede pelo alto. tests/unit/experiencia.test.ts confere que nenhum trecho atravessa parede.
 */

export type V3 = [number, number, number];
export type Cue = "door" | "rise" | "reveal" | "logo" | "corridor";
export type Dive = {
  /** Painel da sala (a tela grande) ou o monitor de um agente. */
  target: { kind: "panel"; zone: ZoneKey } | { kind: "monitor"; agent: string };
  /** Tela real do sistema revelada ao atravessar a tela (a primeira que a pessoa puder abrir). */
  routes: string[];
  label: string;
};
export type Key = {
  p: V3;
  /** Para onde a câmera olha. */
  l: V3;
  /** Velocidade ao passar por este ponto (m/s). */
  v?: number;
  /** Pausa neste ponto (s): a câmera para e respira, ou atravessa a tela. */
  hold?: number;
  fov?: number;
  scene: number;
  cue?: Cue;
  dive?: Dive;
};

export type Scene = { key: string; title: string; zone: ZoneKey | null; intensity: number; tagline: string };

export const SCENES: Scene[] = [
  { key: "abertura", title: "Bluemotion", zone: null, intensity: 0.12, tagline: "Marketing, audiovisual, eventos e tecnologia" },
  { key: "recepcao", title: "Recepção", zone: "recepcao", intensity: 0.22, tagline: "A entrada da sede" },
  { key: "diretoria", title: "Diretoria", zone: "diretoria", intensity: 0.32, tagline: "O centro de comando da empresa" },
  { key: "comercial", title: "Comercial", zone: "comercial", intensity: 0.42, tagline: "Prospecção, relacionamento e vendas" },
  { key: "marketing", title: "Marketing", zone: "marketing", intensity: 0.5, tagline: "Estratégia, conteúdo e campanhas" },
  { key: "criacao", title: "Criação e design", zone: "criacao", intensity: 0.56, tagline: "Identidade, peças e materiais das marcas" },
  { key: "estudio", title: "Estúdio audiovisual", zone: "estudio", intensity: 0.68, tagline: "Gravações, edição e podcasts" },
  { key: "eventos", title: "Eventos e Mídia LED", zone: "eventos", intensity: 0.8, tagline: "Palco, som, luz, ativações e painéis de LED" },
  { key: "financeiro", title: "Financeiro", zone: "financeiro", intensity: 0.74, tagline: "Receitas, custos e rentabilidade" },
  { key: "tecnologia", title: "Tecnologia e IA", zone: "tecnologia", intensity: 0.9, tagline: "Agentes, automações e o próprio sistema" },
  { key: "final", title: "Bluemotion", zone: null, intensity: 1, tagline: "Uma agência inteira, funcionando" },
];

const PANEL_FOV = 50, MONITOR_FOV = 40, FILL = 0.72;
const rad = (d: number) => (d * Math.PI) / 180;

/** Ponto de frente para o painel de uma sala, perto o bastante para a tela ocupar a maior parte do quadro. */
export function panelShot(zone: ZoneKey, fov = PANEL_FOV): { p: V3; l: V3 } {
  const z = ZONE_BY_KEY.get(zone)!;
  const d = z.panel.h / (2 * Math.tan(rad(fov / 2))) / FILL;
  const nx = Math.sin(z.panel.rotY), nz = Math.cos(z.panel.rotY);
  return { p: [z.panel.x + nx * d, z.panel.y + 0.05, z.panel.z + nz * d], l: [z.panel.x, z.panel.y, z.panel.z] };
}

/** Geometria do monitor de um agente (a mesma usada pela cena): centro, direção para onde a tela olha e tamanho. */
export function monitorOf(desk: Desk) {
  const exec = desk.agentKey === "jarvis";
  const fx = Math.sin(desk.rotY), fz = Math.cos(desk.rotY);
  return { c: [desk.x + fx * 0.18, 1.12, desk.z + fz * 0.18] as V3, n: [-fx, -fz] as [number, number], w: exec ? 0.86 : 0.58, h: exec ? 0.46 : 0.34 };
}

/** Pontos para entrar numa sala pela porta (corredor → vão da porta → logo dentro), na altura de voo baixa. */
function through(zone: ZoneKey, y = 1.8): { corridor: V3; wall: V3; inside: V3 } {
  const z = ZONE_BY_KEY.get(zone)!;
  const wallZ = z.door.wall === "s" ? z.z1 : z.z0;
  return { corridor: [z.door.x, y + 0.05, z.door.z], wall: [z.door.x, y, wallZ], inside: [z.door.inside.x, y + 0.2, z.door.inside.z] };
}

/**
 * O roteiro completo. `desks` vem da mesma planta usada pela cena (para o monitor do Agente Comercial).
 * Velocidades em m/s; pausas em segundos. As telas reais de cada mergulho dependem da permissão de quem assiste.
 */
export function buildTour(desks: Desk[]): Key[] {
  const K: Key[] = [];
  // Ritmo geral do voo: as velocidades do roteiro são multiplicadas por este fator (as aproximações lentas ficam como estão).
  const PACE = 1.22;
  const add = (scene: number, p: V3, l: V3, o: Partial<Key> = {}) => K.push({ scene, p, l, ...o, v: o.v !== undefined && o.v > 0.6 ? o.v * PACE : o.v });

  // ABERTURA — fachada ao entardecer, aproximação lenta do letreiro da entrada
  add(0, [-26, 24, 98], [0, 4, 22], { v: 1.2, fov: 32 });
  add(0, [-9, 10, 58], [0, 3.4, 24], { v: 7.5, fov: 36 });
  add(0, [-1.5, 3.6, 38], [0, 2.8, 23], { v: 4.5, fov: 40 });
  add(0, [0, 1.75, 31.2], [0, 2.4, 20], { v: 1.6, fov: 44, hold: 1.6, cue: "reveal" });

  // CENA 1 — RECEPÇÃO: entra pela porta principal, contorna o balcão e encara o telão da recepção
  add(1, [0, 1.9, 22.6], [0, 1.7, 15], { v: 2.6, fov: 48, cue: "door" });
  add(1, [-4.6, 1.95, 18.2], [0, 1.15, 14.8], { v: 2.0 });
  add(1, [-3.2, 2.55, 13.0], [0, 2.6, 10.45], { v: 1.2, hold: 2.2 });
  add(1, [0.6, 2.0, 9.4], [12, 1.9, 8.5], { v: 3.2, cue: "corridor" });

  // CENA 2 — DIRETORIA: corrida pelo corredor sul, espinha leste, corredor norte e entrada no centro de comando
  add(2, [24, 1.9, 8.5], [34.5, 1.9, 7], { v: 7 });
  add(2, [33.0, 1.9, 7.75], [34.5, 1.9, 0], { v: 4.5 });
  add(2, [34.5, 1.9, 3.5], [34.5, 1.9, -6.5], { v: 5.5 });
  add(2, [34.0, 1.9, -5.6], [26, 1.9, -6.5], { v: 4.2 });
  { const t = through("diretoria");
    add(2, [25.2, 1.85, -6.5], [22, 1.8, -9], { v: 3 });
    add(2, t.corridor, [22, 1.8, -12], { v: 2.2 });
    add(2, t.wall, [24, 1.8, -14], { v: 2.2, cue: "door" });
    add(2, [22.6, 2.25, -10.6], [27.5, 1.4, -15.6], { v: 1.8 }); }
  add(2, [25.2, 2.1, -12.4], [29, 1.25, -15.6], { v: 1.0 });
  { const s = panelShot("diretoria");
    add(2, s.p, s.l, { v: 0.3, fov: PANEL_FOV, hold: 10, dive: { target: { kind: "panel", zone: "diretoria" }, routes: ["/diretoria", "/departamentos/diretoria"], label: "Painel executivo" } }); }
  add(2, [24.2, 2.2, -12.2], [22, 1.8, -6], { v: 2.4, fov: 48 });
  { const t = through("diretoria");
    add(2, t.wall, [21, 1.8, -5], { v: 2.6, cue: "door" });
    add(2, [20.0, 1.85, -6.5], [0, 1.85, -6.5], { v: 4.5 }); }

  // CENA 3 — COMERCIAL: corredor norte inteiro para o oeste, espinha oeste e o monitor do Agente Comercial
  add(3, [-18, 1.9, -6.5], [-34.5, 1.9, -6.5], { v: 8, cue: "corridor" });
  add(3, [-33.1, 1.9, -6.0], [-34.5, 1.9, 2], { v: 4.5 });
  add(3, [-34.5, 1.9, -2.5], [-34.5, 1.9, 8.5], { v: 5.2 });
  add(3, [-34.0, 1.9, 7.9], [-27, 1.9, 8.5], { v: 4.2 });
  { const t = through("comercial");
    add(3, [-28.4, 1.85, 8.5], [-25, 1.8, 6], { v: 3 });
    add(3, t.corridor, [-25, 1.7, 4], { v: 2.2 });
    add(3, t.wall, [-25.5, 1.5, 1], { v: 2.0, cue: "door" });
    add(3, [-25.4, 2.25, 4.6], [-27.5, 1.2, 0], { v: 1.6 }); }
  { const desk = desks.find((d) => d.agentKey === "comercial");
    if (desk) {
      const m = monitorOf(desk);
      const [cx, cy, cz] = m.c, [nx, nz] = m.n;
      const fx = -nx, fz = -nz; // frente da mesa (para onde a pessoa olha)
      const seatX = desk.x - fx * 0.8, seatZ = desk.z - fz * 0.8;
      const awayX = -fz, awayZ = fx; // lado oposto ao ponto onde o agente fica de pé
      add(3, [seatX + awayX * 1.2 - fx * 0.9, 2.3, seatZ + awayZ * 1.2 - fz * 0.9], [cx, cy, cz], { v: 1.0 });
      add(3, [cx + nx * 0.28, 1.72, cz + nz * 0.28], [cx, cy, cz], { v: 0.5 });
      const d = m.h / (2 * Math.tan(rad(MONITOR_FOV / 2))) / FILL;
      add(3, [cx + nx * d, cy, cz + nz * d], [cx, cy, cz], { v: 0.2, fov: MONITOR_FOV, hold: 10, dive: { target: { kind: "monitor", agent: "comercial" }, routes: ["/comercial", "/departamentos/comercial"], label: "Funil comercial (CRM)" } });
      add(3, [seatX + awayX * 1.3 - fx * 1.6, 2.1, seatZ + awayZ * 1.3 - fz * 1.6], [-25, 1.8, 7], { v: 1.6, fov: 48 });
    } else {
      const s = panelShot("comercial");
      add(3, s.p, s.l, { v: 0.3, fov: PANEL_FOV, hold: 10, dive: { target: { kind: "panel", zone: "comercial" }, routes: ["/comercial", "/departamentos/comercial"], label: "Funil comercial (CRM)" } });
    } }
  { const t = through("comercial");
    add(3, t.wall, [-24, 1.8, 9], { v: 2.4, cue: "door" });
    add(3, [-21.5, 1.85, 8.5], [-1, 1.85, 8.5], { v: 5 }); }

  // CENA 4 — MARKETING: passa pelo Atendimento e entra no Marketing
  { const t = through("marketing");
    add(4, [-4.6, 1.85, 8.5], [-1, 1.8, 6], { v: 3 });
    add(4, t.corridor, [-1, 1.7, 4], { v: 2.2 });
    add(4, t.wall, [-1, 1.6, 0], { v: 2.0, cue: "door" });
    add(4, [0.6, 2.6, 3.8], [-1, 1.35, -1], { v: 1.4 }); }
  add(4, [-4.6, 2.4, 2.6], [-1.2, 1.2, -0.6], { v: 1.2 });
  { const s = panelShot("marketing");
    add(4, [s.p[0], s.p[1] + 0.05, s.p[2]], s.l, { v: 0.3, fov: PANEL_FOV, hold: 9, dive: { target: { kind: "panel", zone: "marketing" }, routes: ["/departamentos/marketing"], label: "Sala de Marketing" } }); }
  add(4, [0.6, 2.2, 4.4], [-1, 1.8, 9], { v: 2.2, fov: 48 });
  { const t = through("marketing");
    add(4, t.wall, [1, 1.8, 9], { v: 2.6, cue: "door" });
    add(4, [3.4, 1.85, 8.5], [11.5, 1.85, 8.5], { v: 3.6 }); }

  // CENA 5 — CRIAÇÃO E DESIGN: travelling pelas estações criativas
  { const t = through("criacao");
    add(5, [8.4, 1.85, 8.5], [11.5, 1.8, 6], { v: 2.8 });
    add(5, t.corridor, [11.5, 1.7, 4], { v: 2.0 });
    add(5, t.wall, [11.5, 1.4, 1], { v: 1.8, cue: "door" });
    add(5, [13.6, 2.0, 4.2], [11.5, 1.0, 1.2], { v: 1.3 }); }
  add(5, [8.6, 1.72, 3.6], [11.8, 1.0, 0.9], { v: 1.2 });
  { const s = panelShot("criacao");
    add(5, s.p, s.l, { v: 0.3, fov: PANEL_FOV, hold: 9, dive: { target: { kind: "panel", zone: "criacao" }, routes: ["/departamentos/criacao"], label: "Sala de Criação e design" } }); }
  add(5, [13.0, 2.1, 4.0], [11.5, 1.8, 9], { v: 2.0, fov: 48 });
  { const t = through("criacao");
    add(5, t.wall, [11.5, 2.4, 10], { v: 2.4, cue: "door" });
    add(5, [11.0, 3.0, 8.6], [-6, 2.5, -4], { v: 3.2, cue: "rise" }); }

  // CENA 6 — ESTÚDIO: sobe acima da sede, cruza pelo alto e mergulha no estúdio
  add(6, [6.0, 6.0, 7.6], [-14, 2, -10], { v: 5 });
  add(6, [-9, 10.0, -0.5], [-25, 1, -16], { v: 7 });
  add(6, [-21.5, 6.8, -11.6], [-25, 1.2, -18], { v: 4.2 });
  add(6, [-20.6, 2.6, -13.4], [-26, 1.4, -18], { v: 2.0, cue: "reveal" });
  add(6, [-27.0, 1.78, -10.6], [-26, 1.45, -18], { v: 1.3 });
  add(6, [-32.2, 2.9, -12.0], [-25.5, 1.25, -17.8], { v: 1.3 });
  add(6, [-22.0, 2.05, -12.8], [-26, 1.3, -18.3], { v: 1.4 });
  { const s = panelShot("estudio");
    add(6, s.p, s.l, { v: 0.3, fov: PANEL_FOV, hold: 9, dive: { target: { kind: "panel", zone: "estudio" }, routes: ["/departamentos/estudio"], label: "Estúdio audiovisual" } }); }
  add(6, [-23.6, 2.1, -11.2], [-25, 1.8, -6], { v: 2.0, fov: 48 });
  { const t = through("estudio");
    add(6, t.wall, [-24, 1.8, -5], { v: 2.6, cue: "door" });
    add(6, [-21.5, 1.85, -6.5], [-6, 1.85, -6.5], { v: 4.8 }); }

  // CENA 7 — EVENTOS: porta aberta para o palco, empurrão lento entre as mesas de operação, telão de LED
  { const t = through("eventos");
    add(7, [-9.2, 1.85, -6.5], [-6, 1.8, -9], { v: 2.8 });
    add(7, t.corridor, [-6, 2.0, -14], { v: 2.0 });
    add(7, t.wall, [-6, 2.2, -20], { v: 1.6, cue: "door" }); }
  add(7, [-6, 2.0, -11.6], [-6, 2.3, -22], { v: 1.1, cue: "reveal" });
  add(7, [-10.6, 2.6, -15.8], [-6, 2.0, -21.6], { v: 1.2 });
  { const s = panelShot("eventos");
    add(7, s.p, s.l, { v: 0.3, fov: PANEL_FOV, hold: 10, dive: { target: { kind: "panel", zone: "eventos" }, routes: ["/midia", "/departamentos/eventos"], label: "Mídia LED" } }); }
  add(7, [-5.0, 2.3, -12.0], [-6, 1.9, -6], { v: 2.0, fov: 48 });
  { const t = through("eventos");
    add(7, t.wall, [-5, 2.2, -5], { v: 2.6, cue: "door" });
    add(7, [-3.6, 2.6, -6.5], [6, 4, -2], { v: 3.0, cue: "rise" }); }

  // CENA 8 — FINANCEIRO: sobe de novo e desce no financeiro pelo alto
  add(8, [4.5, 8.6, -2.2], [20, 2, 2], { v: 6 });
  add(8, [18.2, 7.0, 2.2], [24, 1.2, 0], { v: 4.2 });
  add(8, [21.0, 3.8, 4.5], [25, 1.2, 0], { v: 2.6 });
  add(8, [21.0, 2.4, 4.6], [25, 1.15, -0.2], { v: 1.4 });
  add(8, [29.5, 2.05, 4.8], [25, 1.1, -0.2], { v: 1.4 });
  { const s = panelShot("financeiro");
    add(8, [s.p[0], s.p[1] + 0.05, s.p[2]], s.l, { v: 0.3, fov: PANEL_FOV, hold: 9, dive: { target: { kind: "panel", zone: "financeiro" }, routes: ["/historico", "/departamentos/financeiro"], label: "Visão financeira" } }); }
  add(8, [26.6, 2.15, 4.4], [25, 1.8, 9], { v: 2.0, fov: 48 });
  { const t = through("financeiro");
    add(8, t.wall, [26, 1.8, 10], { v: 2.6, cue: "door" });
    add(8, [28.5, 1.85, 8.5], [34.5, 1.85, 8.5], { v: 5 }); }

  // CENA 9 — TECNOLOGIA E IA: espinha leste, corredor norte, servidores (só piscam com o worker rodando) e agentes
  add(9, [33.0, 1.9, 7.75], [34.5, 1.9, 0], { v: 4.5, cue: "corridor" });
  add(9, [34.5, 1.9, 3.0], [34.5, 1.9, -6.5], { v: 5.5 });
  add(9, [34.0, 1.9, -5.6], [24, 1.9, -6.5], { v: 4.2 });
  { const t = through("tecnologia");
    add(9, [24, 1.85, -6.5], [10, 1.85, -6.5], { v: 6.5 });
    add(9, [13.2, 1.85, -6.5], [10, 1.8, -9], { v: 3 });
    add(9, t.corridor, [10, 1.8, -12], { v: 2.2 });
    add(9, t.wall, [9.5, 1.8, -16], { v: 2.0, cue: "door" }); }
  add(9, [8.6, 2.6, -11.0], [4, 1.4, -20], { v: 1.5 });
  add(9, [5.6, 2.35, -16.4], [3.6, 1.2, -20.6], { v: 1.2 });
  { const s = panelShot("tecnologia");
    add(9, s.p, s.l, { v: 0.3, fov: PANEL_FOV, hold: 9, dive: { target: { kind: "panel", zone: "tecnologia" }, routes: ["/empresa", "/departamentos/tecnologia"], label: "Agentes de IA" } }); }

  // CENA FINAL — a câmera sobe e se afasta, revelando a agência inteira com os agentes nos seus lugares
  add(10, [10, 4.6, -14.5], [4, 1, -6], { v: 2.2, fov: 46, cue: "rise" });
  add(10, [3, 14, 5], [0, 0, -2], { v: 5 });
  add(10, [-20, 32, 56], [-1, 0, 0], { v: 6, fov: 38 });
  add(10, [-34, 44, 78], [-2, 0, -2], { v: 0.3, fov: 36, hold: 6, cue: "logo" });
  return K;
}
