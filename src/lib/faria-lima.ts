/**
 * Planta do entorno da sede na Av. Brigadeiro Faria Lima (metros, mesmos eixos da planta da sede):
 * a frente do pavilhão (+z) dá para o norte e para a avenida; x aponta para o oeste.
 * Inspirada na região (avenida larga com canteiro central arborizado e ciclovia, calçadas largas, torres
 * corporativas de vidro), sem reproduzir nenhum edifício real. Função pura, sem Three.js.
 */
import { BUILDING } from "./hq-layout";

export const PLAZA = { z0: BUILDING.z1, z1: 34 } as const;
export const SIDEWALK_NEAR = { z0: 34, z1: 40 } as const;
export const AVENUE = {
  z0: 40, z1: 66,
  /** Pistas do lado da sede: sentido leste (-x). Pistas do outro lado: sentido oeste (+x). Mão à direita. */
  near: [41.75, 45.25, 48.75], far: [57.25, 60.75, 64.25],
  median: { z0: 50.5, z1: 55.5, bike: { z0: 51.7, z1: 54.3 } },
} as const;
export const SIDEWALK_FAR = { z0: 66, z1: 72 } as const;
/** Rua transversal a oeste, com semáforo no cruzamento. */
export const CROSS = { x0: 60, x1: 72, lanes: { south: 63, north: 69 } } as const; // sentido +z em x=63, sentido -z em x=69
export const STOP = { westbound: CROSS.x0 - 3.5, eastbound: CROSS.x1 + 3.5, northbound: AVENUE.z0 - 3.5, southbound: AVENUE.z1 + 3.5 } as const;
/** Torre do empreendimento, atrás do pavilhão (o pavilhão é o embasamento comercial onde fica a agência). */
export const TOWER = { x0: -22, x1: 18, z0: -64, z1: -38, h: 148 } as const;
/** Praça arborizada em frente, do outro lado da avenida (deixa a vista da sede aberta para a cidade). */
export const PARK = { x0: -44, x1: 34, z0: 72, z1: 112 } as const;

export type Lot = { x0: number; x1: number; z0: number; z1: number; h: number; style: 0 | 1 | 2 | 3; podium: number };

function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Lotes com torres em volta (quadras ao longo da avenida e um anel distante de horizonte). Determinístico. */
export function cityLots(): Lot[] {
  const r = rng(2026);
  const lots: Lot[] = [];
  const push = (x0: number, x1: number, z0: number, z1: number, hMin: number, hMax: number) => {
    lots.push({ x0, x1, z0, z1, h: Math.round(hMin + r() * (hMax - hMin)), style: Math.floor(r() * 4) as Lot["style"], podium: r() < 0.6 ? 6 + Math.round(r() * 6) : 0 });
  };
  // Do outro lado da avenida, dos dois lados da praça
  for (const [x0, x1] of [[34, 58], [76, 104], [108, 140], [-72, -48], [-108, -78], [-142, -112]] as const) push(x0, x1, SIDEWALK_FAR.z1 + 6, SIDEWALK_FAR.z1 + 6 + 26 + r() * 10, 70, 160);
  // Atrás da praça, segunda fileira
  for (let x = -120; x < 130; x += 34 + r() * 8) push(x, x + 24 + r() * 8, PARK.z1 + 8, PARK.z1 + 34 + r() * 10, 60, 170);
  // Do lado da sede: vizinhos a leste e a oeste (depois da rua transversal)
  push(-80, -56, -30, 18, 90, 150);
  push(-118, -90, -40, 20, 70, 140);
  push(CROSS.x1 + 8, CROSS.x1 + 36, -20, 22, 80, 150);
  push(CROSS.x1 + 44, CROSS.x1 + 74, -34, 22, 60, 130);
  // Atrás da torre do empreendimento
  for (let x = -110; x < 120; x += 36 + r() * 10) if (x + 26 < TOWER.x0 - 10 || x > TOWER.x1 + 10) push(x, x + 22 + r() * 8, -92 - r() * 10, -66 - r() * 6, 50, 140);
  for (let x = -100; x < 110; x += 40 + r() * 10) push(x, x + 24 + r() * 8, -150 - r() * 10, -118, 60, 180);
  // Anel de horizonte (silhuetas distantes, na névoa)
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r() * 0.08, rad = 260 + r() * 180;
    const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad + 20, w = 18 + r() * 22, d = 18 + r() * 22;
    push(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, 40, 190);
  }
  return lots;
}
