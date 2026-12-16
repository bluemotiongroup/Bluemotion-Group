import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DEPARTMENTS, ZONE_DESTINATION, deptHome, locate } from "@/lib/agency";
import { ZONE_BY_KEY } from "@/lib/hq-layout";
import { PERMISSIONS } from "@/server/auth/permissions";

/**
 * A agência como sistema: o mapa de departamentos é a navegação inteira. Toda estação aponta para uma tela que existe,
 * toda tela do sistema pertence a um departamento (sala da sede) e as portas da sede levam a destinos reais.
 */
const APP = join(process.cwd(), "src/app/(app)");
const pageFor = (href: string) => { const path = href.split("?")[0]; return join(APP, path === "/" ? "" : path, "page.tsx"); };

function allPages(dir: string, base = ""): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...allPages(full, `${base}/${name}`));
    else if (name === "page.tsx") out.push(base || "/");
  }
  return out;
}

describe("Agência como sistema", () => {
  it("cada departamento fica numa sala da sede e cada estação abre uma tela que existe, com permissão válida", () => {
    for (const d of DEPARTMENTS) {
      expect(ZONE_BY_KEY.has(d.zone), d.key).toBe(true);
      for (const m of d.modules) {
        expect(existsSync(pageFor(m.href)), m.href).toBe(true);
        if (m.perm) expect(Object.keys(PERMISSIONS)).toContain(m.perm);
      }
    }
  });

  it("nenhuma rota pertence a dois departamentos", () => {
    const hrefs = DEPARTMENTS.flatMap((d) => d.modules.map((m) => m.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("toda tela do sistema tem departamento (a faixa da sala e o caminho Sede › Departamento › Módulo funcionam em todas)", () => {
    const pages = allPages(APP).map((p) => p.replace(/\[[^\]]+\]/g, "x"));
    const semDepto = pages.filter((p) => !["/sem-acesso", "/sede", "/empresa/escritorio", "/departamentos/x"].includes(p)).filter((p) => {
      const where = locate(p);
      return where.dept.key === "recepcao" && p !== "/" && p !== "/notificacoes";
    });
    expect(semDepto).toEqual([]);
  });

  it("o módulo mais específico vence e as páginas de sala são reconhecidas", () => {
    expect(locate("/comercial/resultados").module?.label).toBe("Resultados e metas");
    expect(locate("/comercial/123").module?.label).toBe("Funil");
    expect(locate("/propostas/servicos").dept.key).toBe("comercial");
    expect(locate("/projetos/importar/abc").module?.label).toBe("Importar projetos");
    expect(locate("/departamentos/estudio").dept.key).toBe("estudio");
    expect(locate("/").dept.key).toBe("recepcao");
    expect(deptHome("recepcao")).toBe("/");
    expect(deptHome("financeiro")).toBe("/departamentos/financeiro");
  });

  it("as portas da sede levam a destinos que existem", () => {
    for (const [zone, dest] of Object.entries(ZONE_DESTINATION)) {
      expect(ZONE_BY_KEY.has(zone as never), zone).toBe(true);
      const href = dest!.href;
      if (href.startsWith("/departamentos/")) expect(DEPARTMENTS.some((d) => deptHome(d.key) === href)).toBe(true);
      else expect(existsSync(pageFor(href)), href).toBe(true);
    }
  });
});
