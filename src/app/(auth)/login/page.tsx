import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/web/session";
import { msConfigured } from "@/server/integrations/microsoft/oauth";
import { LoginForm } from "./LoginForm";
import { BrandLogo } from "@/components/ui";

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
      {/* A lua da marca nasce atrás do acesso, com a luz vindo da direita como no símbolo da logo */}
      <div aria-hidden className="pointer-events-none absolute -z-10 left-1/2 top-[-18vh] h-[min(120vw,760px)] w-[min(120vw,760px)] -translate-x-1/2 lg:left-auto lg:right-[-8vw] lg:top-1/2 lg:h-[min(96vh,1000px)] lg:w-[min(96vh,1000px)] lg:-translate-y-1/2 lg:translate-x-0">
        <div className="absolute inset-0 rounded-full bg-[url(/marca/lua-azul-1600.webp)] bg-cover opacity-70 shadow-[0_0_160px_-20px_rgb(46_46_224/0.75)] animate-[bm-moon_2.4s_var(--ease-out-expo)_both]" />
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_50%,rgb(4_5_14/0.85),transparent_60%)]" />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[40vh] bg-[linear-gradient(0deg,rgb(4_5_14/0.95),transparent)]" />
      <div className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
        <section className="relative hidden flex-col justify-between p-12 xl:p-16 lg:flex">
          <BrandLogo width={300} priority className="animate-[sede-in_1.2s_var(--ease-out-expo)_both] drop-shadow-[0_0_30px_rgb(46_46_224/0.35)]" />
          <div className="max-w-xl animate-[sede-in_1.4s_var(--ease-out-expo)_.2s_both]">
            <p className="eyebrow eyebrow-lit text-studio-ink">Sistema operacional</p>
            <p className="title-lunar mt-5 font-display text-[50px] font-semibold leading-[1.02] tracking-[-0.045em]">Marketing, audiovisual, eventos e mídia. Uma agência inteira, funcionando.</p>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ink-2">Entre pela recepção, acompanhe os agentes de IA trabalhando e chegue a qualquer departamento em um clique.</p>
          </div>
          <p className="text-xs text-ink-3">Acesso restrito à equipe Bluemotion.</p>
        </section>
        <section className="flex items-center justify-center px-5 py-12 sm:px-6">
          <div className="w-full max-w-[400px]">
            <BrandLogo width={220} priority className="mx-auto mb-10 lg:hidden" />
            <div className="glass-strong w-full rounded-[28px] p-8 shadow-[0_50px_100px_-40px_rgb(0_0_0/0.95),0_0_0_1px_rgb(140_145_255/0.14)] animate-[bm-rise_.9s_var(--ease-out-expo)_.15s_both]">
              <h1 className="title-lunar text-[26px] font-semibold tracking-[-0.03em]">Entrar na sede</h1>
              <p className="mb-7 mt-2 text-sm text-ink-2">Use o e-mail cadastrado pelo administrador.</p>
              {sp.erro && <p role="alert" className="mb-4 text-sm font-medium text-rec">{ERRORS[sp.erro] ?? "Não foi possível entrar."}</p>}
              <LoginForm next={sp.next} msEnabled={msConfigured()} />
              <p className="mt-7 border-t border-line pt-5 text-xs leading-relaxed text-ink-3">Esqueceu a senha? Peça ao administrador um link de redefinição.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
