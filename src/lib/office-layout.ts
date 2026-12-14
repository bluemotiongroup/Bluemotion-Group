/**
 * Planta do escritório 3D: posição das salas (uma por departamento) e das mesas dos agentes.
 * Função pura, sem Three.js, para ser testada. Unidades em metros da cena.
 *
 * Diretoria na frente, ocupando o centro; atrás dela, as áreas em colunas (até MAX_ROWS salas por coluna),
 * na ordem receita → entrega → finanças → suporte.
 */
export type LayoutDept = { slug: string; name: string; area: string };
export type LayoutAgent = { key: string; department: string };
export type Room = { slug: string; name: string; area: string; x: number; z: number; w: number; d: number };
export type Desk = { key: string; slug: string; x: number; z: number };

export const ROOM_W = 9;
export const ROOM_D = 8;
export const CORRIDOR = 2.2;
export const MAX_ROWS = 5;
export const AREA_ORDER = ["receita", "entrega", "financas", "suporte"] as const;

export const AREA_COLOR: Record<string, string> = {
  diretoria: "#2F5BFF",
  receita: "#14B8A6",
  entrega: "#8B5CF6",
  financas: "#0EA5E9",
  suporte: "#64748B",
};

/** Cores dos estados reais dos agentes (indicador sobre a cabeça). */
export const STATE_COLOR: Record<string, string> = {
  working: "#22C55E",
  waiting_approval: "#F59E0B",
  blocked: "#F59E0B",
  error: "#EF4444",
  paused: "#991B1B",
  idle: "#94A3B8",
};

export function computeLayout(depts: LayoutDept[], agents: LayoutAgent[]) {
  const rooms: Room[] = [];
  const columns: LayoutDept[][] = [];
  for (const area of AREA_ORDER) {
    const list = depts.filter((d) => d.area === area);
    for (let i = 0; i < list.length; i += MAX_ROWS) columns.push(list.slice(i, i + MAX_ROWS));
  }
  // Departamentos de área desconhecida não somem: vão para uma coluna própria no fim.
  const other = depts.filter((d) => d.area !== "diretoria" && !(AREA_ORDER as readonly string[]).includes(d.area));
  for (let i = 0; i < other.length; i += MAX_ROWS) columns.push(other.slice(i, i + MAX_ROWS));

  const totalW = columns.length * ROOM_W + Math.max(0, columns.length - 1) * CORRIDOR;
  const left = -totalW / 2;
  columns.forEach((col, ci) => {
    col.forEach((d, ri) => {
      rooms.push({ slug: d.slug, name: d.name, area: d.area, w: ROOM_W, d: ROOM_D, x: left + ci * (ROOM_W + CORRIDOR) + ROOM_W / 2, z: ri * (ROOM_D + CORRIDOR) + ROOM_D / 2 });
    });
  });
  const board = depts.filter((d) => d.area === "diretoria");
  board.forEach((d, i) => {
    const w = ROOM_W * 2 + CORRIDOR;
    rooms.push({ slug: d.slug, name: d.name, area: "diretoria", w, d: ROOM_D, x: (i - (board.length - 1) / 2) * (w + CORRIDOR), z: -(ROOM_D / 2 + CORRIDOR * 2) });
  });

  const desks: Desk[] = [];
  for (const r of rooms) {
    const here = agents.filter((a) => a.department === r.slug);
    here.forEach((a, i) => {
      const spread = r.w / (here.length + 1);
      desks.push({ key: a.key, slug: r.slug, x: r.x - r.w / 2 + spread * (i + 1), z: r.z - 0.6 });
    });
  }
  const xs = rooms.flatMap((r) => [r.x - r.w / 2, r.x + r.w / 2]);
  const zs = rooms.flatMap((r) => [r.z - r.d / 2, r.z + r.d / 2]);
  const bounds = rooms.length ? { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) } : { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  return { rooms, desks, bounds, center: { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 } };
}

/** Duas salas se sobrepõem? (usado nos testes da planta) */
export function overlaps(a: Room, b: Room) {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.z - b.z) * 2 < a.d + b.d;
}
