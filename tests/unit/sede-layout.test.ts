import { describe, expect, it } from "vitest";
import { BUILDING, ZONES, ZONE_BY_KEY, collide, computeDesks, computeWalls, isWalkable, routeBetween, routeLength, zoneForDepartment } from "@/lib/hq-layout";
import { ORG_DEPARTMENTS } from "@/server/agents/org";
import { AGENTS } from "@/server/ai/agents/definitions";

const agents = AGENTS.map((a) => ({ key: a.key, department: a.departmentSlug, area: ORG_DEPARTMENTS.find((d) => d.slug === a.departmentSlug)?.area }));

describe("Sede digital: planta", () => {
  it("as salas não se sobrepõem e ficam dentro do prédio", () => {
    for (const z of ZONES) {
      expect(z.x0).toBeGreaterThanOrEqual(BUILDING.x0); expect(z.x1).toBeLessThanOrEqual(BUILDING.x1);
      expect(z.z0).toBeGreaterThanOrEqual(BUILDING.z0); expect(z.z1).toBeLessThanOrEqual(BUILDING.z1);
      for (const o of ZONES) if (o !== z) expect(z.x0 < o.x1 && z.x1 > o.x0 && z.z0 < o.z1 && z.z1 > o.z0).toBe(false);
    }
  });

  it("todo departamento do sistema tem sala (inclusive os criados no futuro, pela área)", () => {
    for (const d of ORG_DEPARTMENTS) expect(ZONE_BY_KEY.has(zoneForDepartment(d.slug, d.area))).toBe(true);
    expect(zoneForDepartment("novo-depto", "financas")).toBe("financeiro");
    expect(zoneForDepartment("sem-area", null)).toBe("operacoes");
  });

  it("cada um dos 23 agentes tem mesa dentro da própria sala, sem duas mesas no mesmo lugar", () => {
    const desks = computeDesks(agents);
    expect(desks).toHaveLength(AGENTS.length);
    for (const d of desks) {
      const z = ZONE_BY_KEY.get(d.zone)!;
      for (const [x, zz] of [[d.x, d.z], [d.seatX, d.seatZ], [d.standX, d.standZ]]) {
        expect(x).toBeGreaterThan(z.x0 + 0.5); expect(x).toBeLessThan(z.x1 - 0.5);
        expect(zz).toBeGreaterThan(z.z0 + 0.5); expect(zz).toBeLessThan(z.z1 - 0.5);
      }
    }
    for (let i = 0; i < desks.length; i++) for (let j = i + 1; j < desks.length; j++) {
      expect(Math.hypot(desks[i].x - desks[j].x, desks[i].z - desks[j].z)).toBeGreaterThan(2);
    }
    expect(desks.find((d) => d.agentKey === "jarvis")!.zone).toBe("diretoria");
    expect(desks.find((d) => d.agentKey === "comercial")!.zone).toBe("comercial");
    expect(desks.find((d) => d.agentKey === "audiovisual")!.zone).toBe("estudio");
  });

  it("as rotas entre salas passam só por salas, portas e corredores", () => {
    const desks = computeDesks(agents);
    const at = (k: string) => { const d = desks.find((x) => x.agentKey === k)!; return { zone: d.zone, x: d.standX, z: d.standZ }; };
    const pairs: [string, string][] = [["jarvis", "comercial"], ["comercial", "jarvis"], ["audiovisual", "financeiro"], ["operacoes", "tecnologia"], ["marketing", "atendimento"]];
    for (const [a, b] of pairs) {
      const r = routeBetween(at(a), at(b));
      expect(r.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < r.length; i++) {
        for (let k = 0; k <= 10; k++) {
          const p = { x: r[i - 1].x + (r[i].x - r[i - 1].x) * (k / 10), z: r[i - 1].z + (r[i].z - r[i - 1].z) * (k / 10) };
          expect(isWalkable(p), `${a}→${b} passa fora (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBe(true);
        }
      }
      expect(routeLength(r)).toBeLessThan(160);
    }
  });

  it("as paredes deixam o vão da porta de cada sala e seguram quem caminha", () => {
    const walls = computeWalls();
    expect(walls.length).toBeGreaterThan(20);
    for (const z of ZONES) {
      // O meio da porta não encosta em nenhuma parede.
      const p = collide({ x: z.door.x, z: z.door.wall === "s" ? z.z1 : z.z0 }, 0.35, walls);
      expect(Math.abs(p.x - z.door.x)).toBeLessThan(0.01);
    }
    // Encostado na parede de vidro entre Comercial e Atendimento (x = -17): é empurrado para fora dela.
    const pushed = collide({ x: -17.1, z: 0 }, 0.35, walls);
    expect(Math.abs(pushed.x + 17)).toBeGreaterThanOrEqual(0.42);
  });
});
