import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/web/session";
import { msConfigured } from "@/server/integrations/microsoft/oauth";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  microsoft: "Não foi possível entrar com a Microsoft. Verifique se sua conta está cadastrada no sistema.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string }> }) {
  if (await getCurrentActor()) redirect("/");
  const sp = await searchParams;
  return (
    <div className="relative isolate min-h-dvh overflow-hidden">
      {/* A sede vista do alto: quem entra no sistema chega pela porta da agência */}
      <div aria-hidden className="absolute inset-0 -z-20 bg-cover bg-center" style={{ backgroundImage: "url(/sede/sede-aerea.jpg)" }} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(6_10_23/0.55)_0%,rgb(6_10_23/0.35)_45%,rgb(6_10_23/0.92)_72%,rgb(6_10_23/0.98)_100%)]" />
      <div className="grid min-h-dvh lg:grid-cols-[1.25fr_1fr]">
        <section className="relative hidden flex-col justify-between p-12 lg:flex">
          <p className="font-display text-[24px] font-semibold tracking-[-0.03em] text-white">bluemotion<span className="text-motion-dark">.</span></p>
          <div className="max-w-lg">
            <p className="eyebrow text-studio-ink">Sede digital</p>
            <p className="mt-3 font-display text-[44px] font-semibold leading-[1.05] tracking-[-0.03em] text-white">Marketing, audiovisual, eventos e mídia. Uma agência inteira, funcionando.</p>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-2">Entre pela recepção, acompanhe os agentes de IA trabalhando e chegue a qualquer departamento em um clique.</p>
          </div>
          <p className="text-xs text-ink-3">Acesso restrito à equipe Bluemotion.</p>
        </section>
        <section className="flex items-center justify-center px-6 py-12">
          <div className="glass-strong bm-enter w-full max-w-sm rounded-3xl p-8">
            <p className="font-display text-[20px] font-semibold tracking-[-0.03em] text-white lg:hidden">bluemotion<span className="text-motion-dark">.</span></p>
            <h1 className="mt-4 text-2xl font-semibold lg:mt-0">Entrar na sede</h1>
            <p className="mb-6 mt-1.5 text-sm text-ink-2">Use o e-mail cadastrado pelo administrador.</p>
            {sp.erro && <p role="alert" className="mb-4 text-sm font-medium text-rec">{ERRORS[sp.erro] ?? "Não foi possível entrar."}</p>}
            <LoginForm next={sp.next} msEnabled={msConfigured()} />
            <p className="mt-6 text-xs text-ink-3">Esqueceu a senha? Peça ao administrador um link de redefinição.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
