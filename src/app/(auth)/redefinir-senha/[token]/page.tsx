import { ResetForm } from "./ResetForm";
import { BrandLogo } from "@/components/ui";
export const metadata = { title: "Definir senha" };
export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-5">
      <div aria-hidden className="pointer-events-none absolute -z-10 left-1/2 top-[-22vh] h-[min(120vw,820px)] w-[min(120vw,820px)] -translate-x-1/2 rounded-full bg-[url(/marca/lua-azul-1600.webp)] bg-cover opacity-45 [mask-image:radial-gradient(circle,#000_50%,transparent_70%)]" />
      <div className="w-full max-w-[400px]">
        <BrandLogo width={210} priority className="mx-auto mb-10" />
        <div className="glass-strong bm-enter rounded-[28px] p-8">
          <h1 className="title-lunar text-[26px] font-semibold tracking-[-0.03em]">Definir senha</h1>
          <p className="mb-6 mt-2 text-sm leading-relaxed text-ink-2">Mínimo de 10 caracteres, com letras e números. Este link vale por 1 hora e só pode ser usado uma vez.</p>
          <ResetForm token={token} />
        </div>
      </div>
    </div>
  );
}
