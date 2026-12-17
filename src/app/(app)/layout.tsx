import Link from "next/link";
import { eq } from "drizzle-orm";
import { Bell, LogOut } from "lucide-react";
import { requireActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";
import { getDb } from "@/server/db/client";
import { approvals, roles } from "@/server/db/schema";
import { unreadCount } from "@/server/modules/notifications";
import { DEPARTMENTS } from "@/lib/agency";
import { DeptRail, type RailDept } from "@/components/shell/DeptRail";
import { AgencyLiveProvider } from "@/components/shell/AgencyLive";
import { Breadcrumb, MainArea } from "@/components/shell/Wayfinding";
import { JarvisCommand } from "@/components/shell/JarvisCommand";
import { JumpPalette } from "@/components/shell/JumpPalette";
import { logoutAction } from "./actions";
import { BrandLogo } from "@/components/ui";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor();
  const db = getDb();
  // Departamentos que a pessoa enxerga: os que têm algum módulo permitido ou, nas áreas de produção
  // (marketing, criação, estúdio, eventos), quem pode ver projetos ou o funil.
  const depts: RailDept[] = DEPARTMENTS.map((d) => ({
    key: d.key, name: d.name, accent: d.accent, icon: d.icon, zone: d.zone,
    modules: d.modules.filter((m) => !m.perm || can(actor, m.perm)).map((m) => ({ href: m.href, label: m.label, icon: m.icon })),
    visible: d.modules.some((m) => m.perm && can(actor, m.perm)) || (!!d.lines?.length && (can(actor, "projects.view") || can(actor, "crm.view"))) || d.key === "recepcao",
  })).filter((d) => d.visible).map(({ visible: _v, ...d }) => d);
  const [{ n: pending }] = can(actor, "approvals.decide") || can(actor, "proposals.approve") || can(actor, "jarvis.authorize_agents")
    ? await db.select({ n: sql<number>`count(*)::int` }).from(approvals).where(eq(approvals.status, "pending"))
    : [{ n: 0 }];
  const unread = await unreadCount(db, actor.userId!);
  const [role] = actor.roleKey ? await db.select({ name: roles.name }).from(roles).where(eq(roles.key, actor.roleKey)) : [];

  return (
    <AgencyLiveProvider enabled={can(actor, "company.view")}>
      <div className="min-h-dvh">
        <DeptRail depts={depts} pendingApprovals={pending} />
        <div className="transition-[padding] duration-300 lg:pl-[var(--rail)]">
          <header className="bm-chrome sticky top-0 z-20 border-b border-line bg-[linear-gradient(180deg,rgb(6_7_20/0.82),rgb(6_7_20/0.62))] backdrop-blur-xl after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-[linear-gradient(90deg,transparent,rgb(140_145_255/0.28)_60%,rgb(214_218_255/0.35)_85%,transparent)]">
            <div className="flex h-16 items-center gap-4 pl-16 pr-4 sm:pr-6 lg:px-8">
              <Link href="/" aria-label="Bluemotion: voltar à sede" className="shrink-0 lg:hidden"><BrandLogo width={104} /></Link>
              <Breadcrumb />
              <div className="flex min-w-0 flex-1 items-center justify-end gap-2"><JumpPalette depts={depts} /><JarvisCommand enabled={can(actor, "jarvis.use")} /></div>
              <Link href="/notificacoes" className="relative rounded-full p-2 text-ink-2 transition-colors hover:bg-white/[0.06] hover:text-ink" aria-label={`Notificações (${unread} não lidas)`}>
                <Bell size={19} />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rec shadow-[0_0_10px_var(--color-rec)] ring-2 ring-canvas" />}
              </Link>
              <div className="hidden items-center gap-2.5 sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[radial-gradient(circle_at_70%_30%,#6E70FF,#1E1EAF_60%,#0B0B4A)] font-display text-[12px] font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_0_0_1px_rgb(140_145_255/0.4),0_0_16px_-4px_rgb(46_46_224/0.9)]">{actor.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>
                <div className="hidden text-left xl:block">
                  <p className="text-[13px] font-semibold leading-tight">{actor.name}</p>
                  <p className="text-[11.5px] leading-tight text-ink-3">{role?.name}</p>
                </div>
              </div>
              <form action={logoutAction}>
                <button className="rounded-full p-2 text-ink-3 transition-colors hover:bg-white/[0.06] hover:text-ink" aria-label="Sair"><LogOut size={17} /></button>
              </form>
            </div>
          </header>
          <MainArea>{children}</MainArea>
        </div>
      </div>
    </AgencyLiveProvider>
  );
}
