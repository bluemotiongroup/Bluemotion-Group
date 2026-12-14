import { describe, expect, it } from "vitest";
import { ORG_DEPARTMENTS } from "@/server/agents/org";
import { AGENTS } from "@/server/ai/agents/definitions";
import { AREA_COLOR, MAX_ROWS, STATE_COLOR, computeLayout, overlaps } from "@/lib/office-layout";

describe("Planta do escritório 3D", () => {
  const depts = ORG_DEPARTMENTS.map((d) => ({ slug: d.slug, name: d.name, area: d.area }));
  const agents = AGENTS.map((a) => ({ key: a.key, department: a.departmentSlug }));
  const l = computeLayout(depts, agents);

  it("tem uma sala por departamento, sem sobreposição", () => {
    expect(l.rooms).toHaveLength(22);
    expect(new Set(l.rooms.map((r) => r.slug)).size).toBe(22);
    for (let i = 0; i < l.rooms.length; i++) for (let j = i + 1; j < l.rooms.length; j++) expect(overlaps(l.rooms[i], l.rooms[j]), `${l.rooms[i].slug} × ${l.rooms[j].slug}`).toBe(false);
  });

  it("cada agente tem uma mesa dentro da sala do seu departamento", () => {
    expect(l.desks).toHaveLength(23);
    for (const d of l.desks) {
      const r = l.rooms.find((x) => x.slug === d.slug)!;
      expect(Math.abs(d.x - r.x)).toBeLessThan(r.w / 2);
      expect(Math.abs(d.z - r.z)).toBeLessThan(r.d / 2);
    }
    const board = l.desks.filter((d) => d.slug === "direcao");
    expect(board.map((d) => d.key).sort()).toEqual(["ceo", "jarvis"]);
  });

  it("nenhuma coluna passa do limite de salas e todo estado real tem cor", () => {
    const perColumn = new Map<number, number>();
    for (const r of l.rooms.filter((x) => x.area !== "diretoria")) perColumn.set(r.x, (perColumn.get(r.x) ?? 0) + 1);
    expect(Math.max(...perColumn.values())).toBeLessThanOrEqual(MAX_ROWS);
    for (const s of ["idle", "working", "waiting_approval", "blocked", "error", "paused"]) expect(STATE_COLOR[s]).toMatch(/^#/);
    for (const a of ["diretoria", "receita", "entrega", "financas", "suporte"]) expect(AREA_COLOR[a]).toMatch(/^#/);
  });

  it("um departamento de área desconhecida ainda aparece", () => {
    const x = computeLayout([...depts, { slug: "novo", name: "Novo", area: "outra" }], agents);
    expect(x.rooms.some((r) => r.slug === "novo")).toBe(true);
  });
});
