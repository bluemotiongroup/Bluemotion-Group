import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowUpRight, Box, Footprints, Hammer } from "lucide-react";
import { and, eq, inArray } from "drizzle-orm";
import { requireActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";
import { getDb } from "@/server/db/client";
import { services } from "@/server/db/schema";
import { getHeadquartersState } from "@/server/hq/state";
import { listProjects } from "@/server/modules/projects";
import { getPipelineBoard } from "@/server/modules/crm";
import { DEPT_BY_KEY, type DeptKey } from "@/lib/agency";
import { zoneForDepartment } from "@/lib/hq-layout";
import { formatBRL, formatDate, BUSINESS_LINES } from "@/lib/format";
import { Badge, Kpi, cx } from "@/components/ui";
import { iconFor } from "@/components/shell/icons";
import { RoomCrew } from "./RoomCrew";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return { title: DEPT_BY_KEY.get(key as DeptKey)?.name ?? "Departamento" };
}

async function safe<T>(fn: () => Promise<T>): Promise<T | null> { try { return await fn(); } catch { return null; } }

const PROJECT_STATUS: Record<string, string> = { planning: "Planejamento", active: "Em andamento", on_hold: "Pausado" };
const TONE = { ok: "done", warn: "pending", bad: "rec", muted: "muted", brand: undefined } as const;

/**
 * Página de entrada de um departamento: entrar na sala. Mostra a sala da sede, os números reais do painel dela,
 * as estações de trabalho (os módulos do sistema que ficam ali), a equipe de IA com o estado de agora e,
 * nas áreas de produção, os projetos, oportunidades e serviços da linha de negócio. O que não existe aparece como "a construir".
 */
export default async function DepartmentPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const dept = DEPT_BY_KEY.get(key as DeptKey);
  if (!dept) notFound();
  if (dept.key === "recepcao") redirect("/");
  const actor = await requireActor();
  const db = getDb();
  const modules = dept.modules.filter((m) => !m.perm || can(actor, m.perm));
  const lines = dept.lines ?? [];

  const [hq, projects, board, svc] = await Promise.all([
    can(actor, "company.view") ? safe(() => getHeadquartersState(db, actor)) : null,
    lines.length && can(actor, "projects.view") ? safe(() => listProjects(db, actor, { status: "open" })) : null,
    lines.length && can(actor, "crm.view") ? safe(() => getPipelineBoard(db, actor)) : null,
    lines.length && can(actor, "proposals.view") ? safe(() => db.select({ id: services.id, name: services.name, description: services.description, line: services.businessLine, priceCents: services.defaultPriceCents })
      .from(services).where(and(eq(services.isActive, true), inArray(services.businessLine, lines))).limit(12)) : null,
  ]);
  if (!modules.length && !hq && !projects && !board) redirect("/sem-acesso");

  const panel = hq?.panels[dept.zone] ?? null;
  const areaOf = new Map(hq?.departments.map((d) => [d.slug, d.area]) ?? []);
  const crew = (hq?.agents ?? []).filter((a) => zoneForDepartment(a.department, areaOf.get(a.department)) === dept.zone);
  const activity = crew.flatMap((a) => (hq?.history[a.key] ?? []).map((h) => ({ ...h, agent: a.name }))).sort((x, y) => (y.finishedAt ?? "").localeCompare(x.finishedAt ?? "")).slice(0, 6);
  const lineProjects = (projects ?? []).filter((p) => lines.includes(p.businessLine as never));
  const lineOpps = (board ?? []).filter((c) => c.stage.kind === "open").flatMap((c) => c.items.map((i) => ({ ...i, stage: c.stage.name }))).filter((o) => o.businessLines.some((l) => lines.includes(l as never)));
  const Icon = iconFor(dept.icon);
  const lineNames = lines.map((l) => BUSINESS_LINES[l as keyof typeof BUSINESS_LINES] ?? l).join(" e ");

  return (
    <div className="space-y-8" style={{ ["--dept" as string]: dept.accent }}>
      {/* A sala */}
      <section className="bm-enter relative isolate overflow-hidden rounded-[28px] border border-line">
        <div aria-hidden className="absolute inset-0 -z-10 bg-cover bg-center" style={{ backgroundImage: `url(/sede/salas/${dept.zone}.jpg)` }} />
        <div aria-hidden className="absolute inset-0 -z-10" style={{ background: `linear-gradient(100deg, rgb(6 10 23 / 0.96) 0%, rgb(6 10 23 / 0.82) 38%, rgb(6 10 23 / 0.25) 75%, rgb(6 10 23 / 0.05) 100%), radial-gradient(600px 300px at 0% 100%, color-mix(in srgb, ${dept.accent} 35%, transparent), transparent 70%)` }} />
        <div className="flex min-h-[320px] flex-col justify-end gap-5 p-7 sm:p-10">
          <div className="max-w-xl">
            <p className="eyebrow flex items-center gap-2" style={{ color: dept.accent }}><span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `color-mix(in srgb, ${dept.accent} 25%, transparent)` }}><Icon size={13} className="text-white" /></span>Sala da Bluemotion</p>
            <h1 className="mt-3 text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-[48px]">{dept.name}</h1>
            <p className="mt-3 text-[15.5px] leading-relaxed text-ink-2">{dept.tagline}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/?sala=${dept.zone}`} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-canvas hover:bg-white/90"><Box size={15} />Ver a sala em 3D</Link>
            {modules[0] && <Link href={modules[0].href} className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-4 py-2 text-[13px] font-semibold text-white backdrop-blur hover:bg-white/[0.12]">Abrir {modules[0].label}<ArrowUpRight size={14} /></Link>}
            <Link href={`/?sala=${dept.zone}&caminhar=1`} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-[13px] font-semibold text-ink-2 hover:text-white"><Footprints size={14} />Caminhar até aqui</Link>
          </div>
        </div>
      </section>

      {/* Números do painel da sala */}
      {panel && (
        <section aria-label="Números da sala">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {panel.kpis.slice(0, 4).map((k) => <Kpi key={k.label} label={k.label} value={k.value} hint={k.hint} tone={k.tone ? TONE[k.tone] : undefined} />)}
          </div>
          {panel.note && <p className="mt-3 text-[13px] text-ink-3">{panel.note}</p>}
        </section>
      )}

      {/* Estações de trabalho */}
      {modules.length > 0 && (
        <section>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div><p className="eyebrow">Estações de trabalho</p><h2 className="mt-1 text-xl font-semibold">O que se faz nesta sala</h2></div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {modules.map((m, i) => {
              const MI = iconFor(m.icon);
              return (
                <li key={m.href} className="bm-enter" style={{ animationDelay: `${i * 40}ms` }}>
                  <Link href={m.href} className="glass dept-line group flex h-full items-start gap-4 rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-line-strong hover:bg-raised/70">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${dept.accent} 18%, transparent)`, color: dept.accent }}><MI size={19} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-display text-[15.5px] font-semibold text-ink group-hover:text-white">{m.label}<ArrowUpRight size={14} className="text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" /></span>
                      <span className="mt-1 block text-[13px] leading-snug text-ink-3">{m.description}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          {/* Produção da linha de negócio */}
          {lines.length > 0 && projects && (
            <section className="glass rounded-2xl">
              <header className="flex items-center justify-between border-b border-line px-5 py-4">
                <div><p className="eyebrow">Em produção</p><h2 className="mt-0.5 text-[16px] font-semibold">Projetos de {lineNames}</h2></div>
                <Link href="/projetos" className="text-[13px] font-semibold text-ink-3 hover:text-ink">Todos os projetos</Link>
              </header>
              {lineProjects.length ? (
                <ul className="divide-y divide-line">
                  {lineProjects.slice(0, 8).map((p) => (
                    <li key={p.id}>
                      <Link href={`/projetos/${p.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-white/[0.025]">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-ink">{p.name}</span>
                          <span className="block truncate text-[12.5px] text-ink-3">{p.companyName} · {PROJECT_STATUS[p.status] ?? p.status}{p.dueDate ? ` · entrega ${formatDate(p.dueDate)}` : ""}</span>
                        </span>
                        {p.isLate && <Badge tone="rec">Atrasado</Badge>}
                        <span className="text-[12px] text-ink-3 tabular">{p.doneTasks}/{p.doneTasks + p.openTasks} tarefas</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 py-6 text-sm text-ink-3">Nenhum projeto de {lineNames} em andamento.</p>}
            </section>
          )}
          {lines.length > 0 && board && (
            <section className="glass rounded-2xl">
              <header className="flex items-center justify-between border-b border-line px-5 py-4">
                <div><p className="eyebrow">Vindo pelo comercial</p><h2 className="mt-0.5 text-[16px] font-semibold">Oportunidades de {lineNames}</h2></div>
                <Link href="/comercial" className="text-[13px] font-semibold text-ink-3 hover:text-ink">Abrir o funil</Link>
              </header>
              {lineOpps.length ? (
                <ul className="divide-y divide-line">
                  {lineOpps.slice(0, 8).map((o) => (
                    <li key={o.id}>
                      <Link href={`/comercial/${o.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-white/[0.025]">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-ink">{o.title}</span>
                          <span className="block truncate text-[12.5px] text-ink-3">{o.companyName} · {o.stage}{o.nextAction ? ` · próximo passo: ${o.nextAction}` : ""}</span>
                        </span>
                        {o.estimatedValueCents != null && <span className="text-[13px] font-semibold tabular text-ink">{formatBRL(o.estimatedValueCents)}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 py-6 text-sm text-ink-3">Nenhuma oportunidade aberta de {lineNames} no funil.</p>}
            </section>
          )}
          {lines.length > 0 && svc && (
            <section className="glass rounded-2xl">
              <header className="flex items-center justify-between border-b border-line px-5 py-4">
                <div><p className="eyebrow">O que vendemos</p><h2 className="mt-0.5 text-[16px] font-semibold">Serviços de {lineNames}</h2></div>
                <Link href="/propostas/servicos" className="text-[13px] font-semibold text-ink-3 hover:text-ink">Catálogo</Link>
              </header>
              {svc.length ? (
                <ul className="grid gap-px bg-line sm:grid-cols-2">
                  {svc.map((s) => (
                    <li key={s.id} className="bg-panel px-5 py-3.5">
                      <p className="font-medium text-ink">{s.name}</p>
                      {s.description && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-3">{s.description}</p>}
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 py-6 text-sm text-ink-3">Nenhum serviço de {lineNames} no catálogo.</p>}
            </section>
          )}
          {/* A construir */}
          {dept.pending && dept.pending.length > 0 && (
            <section className="rounded-2xl border border-dashed border-line-strong bg-white/[0.015] p-5">
              <p className="eyebrow flex items-center gap-2"><Hammer size={13} />A construir nesta sala</p>
              <p className="mt-2 text-[13.5px] text-ink-2">Estas estações ainda não existem no sistema. Nada aqui é simulado: quando forem criadas, aparecem como as demais.</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {dept.pending.map((p) => <li key={p} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-ink-3">{p}</li>)}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section>
            <div className="mb-3 flex items-end justify-between"><div><p className="eyebrow">Equipe de IA</p><h2 className="mt-1 text-[16px] font-semibold">Quem trabalha aqui</h2></div>{can(actor, "company.view") && <Link href="/empresa" className="text-[13px] font-semibold text-ink-3 hover:text-ink">Todos os agentes</Link>}</div>
            {hq ? <RoomCrew zone={dept.zone} seed={crew} /> : <p className="text-sm text-ink-3">Sem permissão para ver os agentes.</p>}
          </section>
          {hq && (
            <section className="glass rounded-2xl p-5">
              <p className="eyebrow">Atividade recente da sala</p>
              {activity.length ? (
                <ul className="mt-3 space-y-3">
                  {activity.map((h) => (
                    <li key={h.id} className="flex gap-3 text-[13px]">
                      <span aria-hidden className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", h.status === "done" ? "bg-done" : h.status === "failed" ? "bg-rec" : "bg-pending")} />
                      <span className="min-w-0"><Link href={`/empresa/tarefas/${h.id}`} className="font-medium text-ink hover:underline">#{h.number} {h.title}</Link><span className="block text-[12px] text-ink-3">{h.agent}{h.finishedAt ? ` · ${formatDate(h.finishedAt.slice(0, 10))}` : ""}</span></span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-[13px] text-ink-3">Nenhuma tarefa encerrada pelos agentes desta sala ainda.</p>}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
