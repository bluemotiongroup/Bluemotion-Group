import Link from "next/link";

/** Registro ou endereço que não existe, dentro do sistema (menu e topo continuam). */
export default function AppNotFound() {
  return (
    <div className="glass bm-enter relative overflow-hidden rounded-[var(--radius-panel)] px-7 py-10 sm:px-10">
      <span aria-hidden className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-[url(/marca/lua-azul-800.webp)] bg-cover opacity-40 [mask-image:radial-gradient(circle_at_70%_40%,#000_45%,transparent_72%)]" />
      <p className="eyebrow eyebrow-lit">Erro 404</p>
      <h1 className="title-lunar mt-3 text-[30px] font-semibold leading-tight tracking-[-0.03em]">Não encontramos isso por aqui.</h1>
      <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-ink-2">O registro pode ter sido excluído, ou o endereço está incompleto. Use o menu ou volte à sede.</p>
      <div className="mt-7"><Link href="/" className="btn btn-primary">Voltar à sede</Link></div>
    </div>
  );
}
