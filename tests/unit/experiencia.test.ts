import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BUILDING, CEILING_H, WALL_H, computeDesks, computeWalls, type Wall } from "@/lib/hq-layout";
import { AGENTS } from "@/server/ai/agents/definitions";
import { SCENES, buildTour } from "@/lib/experience/tour";
import { Director } from "@/lib/experience/director";

/**
 * BLUEMOTION EXPERIENCE — o voo da câmera respeita a arquitetura: abaixo da altura das paredes ela só passa
 * por corredores e vãos de porta, nunca através de uma parede; visita todos os departamentos, na ordem do roteiro,
 * e cada mergulho numa tela revela uma tela real do sistema.
 */
const desks = computeDesks(AGENTS.map((a) => ({ key: a.key, department: a.departmentSlug })));
const tour = buildTour(desks);
const director = new Director(tour);
const walls = computeWalls();

function segmentsCross(ax: number, az: number, bx: number, bz: number, w: Wall) {
  const d = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  const d1 = d(w.x0, w.z0, w.x1, w.z1, ax, az), d2 = d(w.x0, w.z0, w.x1, w.z1, bx, bz);
  const d3 = d(ax, az, bx, bz, w.x0, w.z0), d4 = d(ax, az, bx, bz, w.x1, w.z1);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
function distToWall(x: number, z: number, w: Wall) {
  const vx = w.x1 - w.x0, vz = w.z1 - w.z0, len2 = vx * vx + vz * vz;
  const t = Math.max(0, Math.min(1, ((x - w.x0) * vx + (z - w.z0) * vz) / len2));
  return Math.hypot(x - (w.x0 + vx * t), z - (w.z0 + vz * t));
}

describe("Bluemotion Experience — roteiro de câmera", () => {
  it("visita todas as cenas, na ordem, com duração de filme curto", () => {
    expect(director.chapters.map((c) => c.scene)).toEqual(SCENES.map((_, i) => i));
    expect(director.duration).toBeGreaterThan(180);
    expect(director.duration).toBeLessThan(360);
  });

  it("abaixo da altura das paredes a câmera nunca atravessa parede e mantém distância delas", () => {
    const step = 0.04;
    let prev = director.frame(0).pos.clone();
    const problems: string[] = [];
    for (let t = step; t <= director.duration; t += step) {
      const p = director.frame(t).pos.clone();
      const low = Math.min(p.y, prev.y) < WALL_H + 0.25;
      if (low) {
        for (const w of walls) {
          if (segmentsCross(prev.x, prev.z, p.x, p.z, w)) problems.push(`atravessa parede em t=${t.toFixed(2)} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
          const inside = p.x > BUILDING.x0 - 1 && p.x < BUILDING.x1 + 1 && p.z > BUILDING.z0 - 1 && p.z < BUILDING.z1 + 1;
          if (inside && p.y < WALL_H + 0.25 && distToWall(p.x, p.z, w) < 0.3) problems.push(`a menos de 30 cm de uma parede em t=${t.toFixed(2)} (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
        }
      }
      prev = p;
    }
    expect(problems.slice(0, 8)).toEqual([]);
  });

  it("dentro do prédio a câmera fica abaixo do forro (não atravessa o teto)", () => {
    const problems: string[] = [];
    for (let t = 0; t <= director.duration; t += 0.05) {
      const p = director.frame(t).pos;
      const inside = p.x > BUILDING.x0 + 0.2 && p.x < BUILDING.x1 - 0.2 && p.z > BUILDING.z0 + 0.2 && p.z < BUILDING.z1 - 0.2;
      if (inside && p.y > CEILING_H - 0.3) problems.push(`acima do forro em t=${t.toFixed(2)} (${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)})`);
    }
    expect(problems.slice(0, 6)).toEqual([]);
  });

  it("a câmera anda com velocidade suave (sem saltos entre quadros)", () => {
    const dt = 1 / 30;
    let prev = director.frame(dt).pos.clone(), prevSpeed = director.frame(dt).pos.distanceTo(director.frame(0).pos) / dt, worst = 0;
    for (let t = 2 * dt; t <= director.duration; t += dt) {
      const p = director.frame(t).pos.clone();
      const speed = p.distanceTo(prev) / dt;
      worst = Math.max(worst, Math.abs(speed - prevSpeed));
      prev = p; prevSpeed = speed;
    }
    expect(worst).toBeLessThan(0.9); // variação máxima de velocidade entre dois quadros a 30 fps (m/s)
  });

  it("cada departamento tem um mergulho numa tela real do sistema", () => {
    const dives = tour.filter((k) => k.dive);
    const scenesWithDive = new Set(dives.map((k) => k.scene));
    for (const s of ["diretoria", "comercial", "marketing", "criacao", "estudio", "eventos", "financeiro", "tecnologia"]) expect(scenesWithDive.has(SCENES.findIndex((x) => x.key === s))).toBe(true);
    const app = join(process.cwd(), "src/app/(app)");
    for (const k of dives) for (const r of k.dive!.routes) {
      const file = r.startsWith("/departamentos/") ? join(app, "departamentos/[key]/page.tsx") : join(app, r, "page.tsx");
      expect(existsSync(file), r).toBe(true);
    }
    expect(tour.find((k) => k.dive?.target.kind === "monitor")?.dive?.target).toEqual({ kind: "monitor", agent: "comercial" });
  });

  it("pausar, voltar e pular de capítulo dão sempre o mesmo quadro", () => {
    const t = director.chapters[5].t + 3.3;
    const a = director.frame(t).pos.clone(), b = director.frame(t).pos.clone();
    expect(a.distanceTo(b)).toBe(0);
    expect(director.chapterAt(director.chapters[7].t + 0.01)).toBe(7);
  });
});
