import { Orbit, Skeleton } from "@/components/ui";

/** Carregamento entre telas: o esqueleto da próxima tela com a lua em órbita (sem tela branca, sem spinner genérico). */
export default function Loading() {
  return (
    <div aria-busy="true" className="animate-[bm-fade_.3s_ease_.12s_both]">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-full" />
        </div>
        <Orbit label="Carregando a tela" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="glass rounded-[var(--radius-panel)] p-4"><Skeleton className="h-3 w-20" /><Skeleton className="mt-3 h-7 w-24" /></div>)}
      </div>
      <div className="glass rounded-[var(--radius-panel)] p-5">
        <Skeleton className="h-4 w-40" />
        <div className="mt-5 space-y-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      </div>
    </div>
  );
}
