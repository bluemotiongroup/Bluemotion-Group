/**
 * Planta da Sede Digital Bluemotion (3D). Função pura, sem Three.js, para ser testada.
 * Unidades em metros. Eixo X: oeste → leste. Eixo Z: fundo (negativo) → frente/entrada (positivo).
 *
 * Três linhas de salas ligadas por um corredor em anel:
 *   fundo  (z -24…-8):  Estúdio audiovisual · Eventos e Mídia LED · Tecnologia e IA · Diretoria
 *   meio   (z  -5… 7):  Comercial · Atendimento · Marketing · Criação e design · Financeiro
 *   frente (z  10…24):  Convivência · Recepção (entrada) · Sala de reuniões · Operações
 * Corredores: norte z -8…-5, sul z 7…10, espinhas oeste x -36…-33 e leste x 33…36.
 */

export type ZoneKey =
  | "recepcao" | "convivencia" | "reunioes" | "operacoes"
  | "comercial" | "atendimento" | "marketing" | "criacao" | "financeiro"
  | "estudio" | "eventos" | "tecnologia" | "diretoria";

export type Zone = {
  key: ZoneKey;
  name: string;
  /** Retângulo da sala (piso). */
  x0: number; x1: number; z0: number; z1: number;
  /** Ponto da porta no eixo do corredor (por onde se entra) e ponto logo dentro da sala. */
  door: { x: number; z: number; inside: { x: number; z: number }; wall: "n" | "s" };
  /** Painel principal da sala: centro, largura e para onde olha (rotação Y). */
  panel: { x: number; y: number; z: number; w: number; h: number; rotY: number };
  /** Cor de destaque da sala. */
  accent: string;
  /** Departamentos do sistema que trabalham nesta sala. */
  departments: string[];
  /** Salas sem departamento (recepção, convivência, reuniões, criação) ficam fora do roteamento de agentes por padrão. */
  social?: boolean;
};

export type Desk = { agentKey: string; zone: ZoneKey; x: number; z: number; rotY: number; seatX: number; seatZ: number; standX: number; standZ: number };
export type Wall = { x0: number; z0: number; x1: number; z1: number; kind: "glass" | "solid" | "facade" };
export type Point = { x: number; z: number };

export const BUILDING = { x0: -36, x1: 36, z0: -24, z1: 24 } as const;
export const CORRIDOR_N = -6.5;
export const CORRIDOR_S = 8.5;
export const SPINE_W = -34.5;
export const SPINE_E = 34.5;
export const DOOR_W = 2.2;
/** Pé-direito livre (do piso ao forro): as divisórias vão até o forro, como num escritório de verdade. */
export const CEILING_H = 4.2;
export const WALL_H = CEILING_H;
/** Altura externa do pavilhão (forro + entreforro + platibanda). */
export const ROOF_H = 5.4;

const BRAND = "#2F5BFF";

export const ZONES: Zone[] = [
  // Fundo
  { key: "estudio", name: "Estúdio audiovisual", x0: -36, x1: -14, z0: -24, z1: -8, accent: "#8B5CF6", departments: ["audiovisual"],
    door: { x: -25, z: CORRIDOR_N, inside: { x: -25, z: -9.4 }, wall: "s" }, panel: { x: -18.5, y: 2.1, z: -23.6, w: 5.2, h: 2.9, rotY: 0 } },
  { key: "eventos", name: "Eventos e Mídia LED", x0: -14, x1: 2, z0: -24, z1: -8, accent: "#F97316", departments: ["eventos", "midia"],
    door: { x: -6, z: CORRIDOR_N, inside: { x: -6, z: -9.4 }, wall: "s" }, panel: { x: -6, y: 2.1, z: -23.6, w: 6.4, h: 3.2, rotY: 0 } },
  { key: "tecnologia", name: "Tecnologia e IA", x0: 2, x1: 18, z0: -24, z1: -8, accent: "#06B6D4", departments: ["tecnologia", "bi", "conhecimento", "pd"],
    door: { x: 10, z: CORRIDOR_N, inside: { x: 10, z: -9.4 }, wall: "s" }, panel: { x: 10, y: 2.1, z: -23.6, w: 6.4, h: 3.2, rotY: 0 } },
  { key: "diretoria", name: "Diretoria", x0: 18, x1: 36, z0: -24, z1: -8, accent: BRAND, departments: ["direcao"],
    door: { x: 22, z: CORRIDOR_N, inside: { x: 22, z: -9.4 }, wall: "s" }, panel: { x: 27, y: 2.2, z: -23.6, w: 8.4, h: 3.6, rotY: 0 } },
  // Meio
  { key: "comercial", name: "Comercial", x0: -33, x1: -17, z0: -5, z1: 7, accent: "#14B8A6", departments: ["comercial", "mercado", "expansao"],
    door: { x: -25, z: CORRIDOR_S, inside: { x: -25, z: 5.6 }, wall: "s" }, panel: { x: -25, y: 2.0, z: -4.6, w: 6.4, h: 3.0, rotY: 0 } },
  { key: "atendimento", name: "Atendimento", x0: -17, x1: -8, z0: -5, z1: 7, accent: "#10B981", departments: ["atendimento"],
    door: { x: -12.5, z: CORRIDOR_S, inside: { x: -12.5, z: 5.6 }, wall: "s" }, panel: { x: -12.5, y: 2.0, z: -4.6, w: 5.0, h: 2.6, rotY: 0 } },
  { key: "marketing", name: "Marketing", x0: -8, x1: 6, z0: -5, z1: 7, accent: "#EC4899", departments: ["marketing"],
    door: { x: -1, z: CORRIDOR_S, inside: { x: -1, z: 5.6 }, wall: "s" }, panel: { x: -1, y: 2.0, z: -4.6, w: 6.0, h: 3.0, rotY: 0 } },
  { key: "criacao", name: "Criação e design", x0: 6, x1: 17, z0: -5, z1: 7, accent: "#A855F7", departments: [], social: true,
    door: { x: 11.5, z: CORRIDOR_S, inside: { x: 11.5, z: 5.6 }, wall: "s" }, panel: { x: 11.5, y: 2.0, z: -4.6, w: 5.2, h: 2.7, rotY: 0 } },
  { key: "financeiro", name: "Financeiro", x0: 17, x1: 33, z0: -5, z1: 7, accent: "#0EA5E9", departments: ["financeiro", "controladoria", "juridico", "riscos"],
    door: { x: 25, z: CORRIDOR_S, inside: { x: 25, z: 5.6 }, wall: "s" }, panel: { x: 25, y: 2.0, z: -4.6, w: 6.4, h: 3.0, rotY: 0 } },
  // Frente
  { key: "convivencia", name: "Convivência", x0: -36, x1: -14, z0: 10, z1: 24, accent: "#EAB308", departments: [], social: true,
    door: { x: -25, z: CORRIDOR_S, inside: { x: -25, z: 11.4 }, wall: "n" }, panel: { x: -18.6, y: 2.0, z: 10.45, w: 5.4, h: 2.8, rotY: 0 } },
  { key: "recepcao", name: "Recepção", x0: -14, x1: 14, z0: 10, z1: 24, accent: BRAND, departments: [], social: true,
    door: { x: 0, z: CORRIDOR_S, inside: { x: 0, z: 11.4 }, wall: "n" }, panel: { x: 0, y: 2.35, z: 10.45, w: 9.6, h: 3.4, rotY: 0 } },
  { key: "reunioes", name: "Sala de reuniões", x0: 14, x1: 26, z0: 10, z1: 24, accent: "#6366F1", departments: [], social: true,
    door: { x: 17, z: CORRIDOR_S, inside: { x: 17, z: 11.4 }, wall: "n" }, panel: { x: 25.55, y: 1.9, z: 17, w: 4.8, h: 2.6, rotY: -Math.PI / 2 } },
  { key: "operacoes", name: "Operações", x0: 26, x1: 36, z0: 10, z1: 24, accent: "#64748B", departments: ["operacoes", "qualidade", "compras", "patrimonio", "rh"],
    door: { x: 31, z: CORRIDOR_S, inside: { x: 31, z: 11.4 }, wall: "n" }, panel: { x: 35.55, y: 1.9, z: 17.5, w: 5.0, h: 2.6, rotY: -Math.PI / 2 } },
];

export const ZONE_BY_KEY = new Map(ZONES.map((z) => [z.key, z]));

/** Área → sala, para departamentos criados no futuro sem sala própria (nada some da sede). */
const AREA_FALLBACK: Record<string, ZoneKey> = { diretoria: "diretoria", receita: "comercial", entrega: "operacoes", financas: "financeiro", suporte: "tecnologia" };

export function zoneForDepartment(slug: string, area?: string | null): ZoneKey {
  const z = ZONES.find((zz) => zz.departments.includes(slug));
  if (z) return z.key;
  return AREA_FALLBACK[area ?? ""] ?? "operacoes";
}

/**
 * Mesas dos agentes, em fileiras de frente para o painel da sala. Convenção: rotY é para onde a pessoa olha
 * (frente = (sen rotY, cos rotY) no plano XZ). A mesa fica à frente da pessoa; o assento, 0,75 m atrás da mesa;
 * o lugar "em pé" (agente ocioso), ao lado do assento. Jarvis tem a mesa executiva da Diretoria.
 */
export function computeDesks(agents: { key: string; department: string; area?: string | null }[]): Desk[] {
  const byZone = new Map<ZoneKey, string[]>();
  for (const a of agents) {
    const z = zoneForDepartment(a.department, a.area);
    if (!byZone.has(z)) byZone.set(z, []);
    byZone.get(z)!.push(a.key);
  }
  const desks: Desk[] = [];
  for (const [zk, keys] of byZone) {
    const z = ZONE_BY_KEY.get(zk)!;
    const ordered = zk === "diretoria" ? [...keys].sort((a, b) => (a === "jarvis" ? -1 : b === "jarvis" ? 1 : 0)) : keys;
    const others = ordered.filter((k) => !(zk === "diretoria" && k === "jarvis"));
    const margin = 2.4, ux0 = z.x0 + margin, ux1 = z.x1 - margin;
    const perRow = Math.max(1, Math.min(others.length || 1, Math.floor((ux1 - ux0) / 3.4)));
    for (const key of ordered) {
      let x: number, dz: number, rotY = Math.PI;
      const i = others.indexOf(key);
      if (zk === "diretoria" && key === "jarvis") { x = (z.x0 + z.x1) / 2 + 2; dz = z.z0 + 8.4; }
      else if (zk === "diretoria") { x = z.x0 + 3.4 + (i % 2) * 3.4; dz = z.z0 + 11.2 + Math.floor(i / 2) * 2.8; }
      else if (zk === "operacoes") { x = z.x0 + 3.4 + (i % 2) * 3.4; dz = z.z0 + 4.4 + Math.floor(i / 2) * 3.2; rotY = Math.PI / 2; }
      else if (zk === "estudio") { x = z.x1 - 3.6 - (i % 3) * 3.4; dz = z.z1 - 4.6 - Math.floor(i / 3) * 3; }
      else {
        const row = Math.floor(i / perRow), col = i % perRow;
        const inRow = Math.min(perRow, others.length - row * perRow);
        const spacing = (ux1 - ux0) / inRow;
        x = ux0 + spacing * (col + 0.5);
        const start = zk === "tecnologia" ? 9.2 : Math.min(5.6, (z.z1 - z.z0) * 0.4);
        dz = z.z0 + start + row * 3.1;
      }
      const fx = Math.sin(rotY), fz = Math.cos(rotY);
      const seatX = x - fx * 0.8, seatZ = dz - fz * 0.8;
      const standX = seatX + fz * 1.05, standZ = seatZ - fx * 1.05;
      desks.push({ agentKey: key, zone: zk, x, z: dz, rotY, seatX, seatZ, standX, standZ });
    }
  }
  return desks;
}

/** Paredes da sede (segmentos no plano XZ), com vãos de porta. Usadas no 3D e na colisão do modo caminhar. */
export function computeWalls(): Wall[] {
  const walls: Wall[] = [];
  const push = (x0: number, z0: number, x1: number, z1: number, kind: Wall["kind"]) => {
    if (Math.hypot(x1 - x0, z1 - z0) > 0.05) walls.push({ x0, z0, x1, z1, kind });
  };
  // Fachada de vidro (envelope), com a entrada principal no centro da frente.
  const B = BUILDING;
  push(B.x0, B.z0, B.x1, B.z0, "facade");
  push(B.x0, B.z0, B.x0, B.z1, "facade");
  push(B.x1, B.z0, B.x1, B.z1, "facade");
  push(B.x0, B.z1, -3, B.z1, "facade");
  push(3, B.z1, B.x1, B.z1, "facade");
  for (const z of ZONES) {
    const solid: Wall["kind"] = z.key === "estudio" ? "solid" : "glass";
    // Parede da porta com vão; as outras inteiras (as paredes externas já são a fachada).
    const sides: { a: Point; b: Point; side: "n" | "s" | "w" | "e" }[] = [
      { a: { x: z.x0, z: z.z0 }, b: { x: z.x1, z: z.z0 }, side: "n" },
      { a: { x: z.x0, z: z.z1 }, b: { x: z.x1, z: z.z1 }, side: "s" },
      { a: { x: z.x0, z: z.z0 }, b: { x: z.x0, z: z.z1 }, side: "w" },
      { a: { x: z.x1, z: z.z0 }, b: { x: z.x1, z: z.z1 }, side: "e" },
    ];
    for (const s of sides) {
      const onFacade = (s.side === "n" && z.z0 === B.z0) || (s.side === "s" && z.z1 === B.z1) || (s.side === "w" && z.x0 === B.x0) || (s.side === "e" && z.x1 === B.x1);
      if (onFacade) continue;
      if (z.key === "recepcao" && s.side === "n") {
        // Recepção aberta para o corredor: só dois trechos de vidro nas pontas.
        push(z.x0, z.z0, -6, z.z0, "glass"); push(6, z.z0, z.x1, z.z0, "glass");
        continue;
      }
      if (s.side === z.door.wall) {
        const dx = z.door.x;
        push(s.a.x, s.a.z, dx - DOOR_W / 2, s.b.z, solid);
        push(dx + DOOR_W / 2, s.a.z, s.b.x, s.b.z, solid);
      } else {
        // Paredes compartilhadas entre salas vizinhas aparecem uma só vez (a de oeste/norte desenha).
        const shared = ZONES.some((o) => o !== z && (
          (s.side === "e" && o.x0 === z.x1 && o.z0 < z.z1 && o.z1 > z.z0) ||
          (s.side === "s" && o.z0 === z.z1 && o.x0 < z.x1 && o.x1 > z.x0)));
        if (shared) continue;
        push(s.a.x, s.a.z, s.b.x, s.b.z, solid);
      }
    }
  }
  return walls;
}

/**
 * Rota a pé entre duas mesas (ou salas), pelos corredores: mesa → dentro da porta → porta (eixo do corredor)
 * → [espinha mais curta, se os corredores forem diferentes] → porta de destino → dentro → mesa de destino.
 */
export function routeBetween(from: { zone: ZoneKey; x: number; z: number }, to: { zone: ZoneKey; x: number; z: number }): Point[] {
  const a = ZONE_BY_KEY.get(from.zone)!, b = ZONE_BY_KEY.get(to.zone)!;
  const pts: Point[] = [{ x: from.x, z: from.z }];
  if (a.key === b.key) { pts.push({ x: to.x, z: to.z }); return pts; }
  pts.push(a.door.inside, { x: a.door.x, z: a.door.z });
  if (a.door.z !== b.door.z) {
    const viaW = Math.abs(a.door.x - SPINE_W) + Math.abs(b.door.x - SPINE_W);
    const viaE = Math.abs(a.door.x - SPINE_E) + Math.abs(b.door.x - SPINE_E);
    const sx = viaW <= viaE ? SPINE_W : SPINE_E;
    pts.push({ x: sx, z: a.door.z }, { x: sx, z: b.door.z });
  }
  pts.push({ x: b.door.x, z: b.door.z }, b.door.inside, { x: to.x, z: to.z });
  return pts;
}

export function routeLength(pts: Point[]) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return d;
}

/** Ponto dentro de alguma sala ou corredor? (usado nos testes das rotas) */
export function isWalkable(p: Point) {
  const inZone = ZONES.some((z) => p.x >= z.x0 - 0.01 && p.x <= z.x1 + 0.01 && p.z >= z.z0 - 0.01 && p.z <= z.z1 + 0.01);
  const inCorridor = (p.z >= -8 && p.z <= -5) || (p.z >= 7 && p.z <= 10) || (p.x <= -33 && p.x >= BUILDING.x0) || (p.x >= 33 && p.x <= BUILDING.x1);
  return (inZone || inCorridor) && p.x >= BUILDING.x0 && p.x <= BUILDING.x1 && p.z >= BUILDING.z0 && p.z <= BUILDING.z1;
}

/** Colisão de um círculo (pessoa no modo caminhar) com as paredes. Devolve a posição corrigida. */
export function collide(p: Point, radius: number, walls: Wall[]): Point {
  let { x, z } = p;
  for (const w of walls) {
    const vx = w.x1 - w.x0, vz = w.z1 - w.z0;
    const len2 = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - w.x0) * vx + (z - w.z0) * vz) / len2));
    const cx = w.x0 + vx * t, cz = w.z0 + vz * t;
    const dx = x - cx, dz = z - cz;
    const d = Math.hypot(dx, dz);
    const min = radius + 0.08;
    if (d < min) {
      if (d < 1e-6) { x += min; continue; }
      x = cx + (dx / d) * min; z = cz + (dz / d) * min;
    }
  }
  return { x, z };
}
