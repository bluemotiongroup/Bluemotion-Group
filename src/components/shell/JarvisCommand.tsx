"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";

/** Barra de comando do Jarvis, presente em todas as telas (atalho Ctrl/⌘ + J). */
export function JarvisCommand({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!enabled) return <div className="flex-1" />;
  return (
    <form className="relative w-full min-w-0 max-w-xl" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { router.push(`/jarvis?q=${encodeURIComponent(q.trim())}`); setQ(""); } }}>
      <Sparkles size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-motion-dark" />
      <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pedir ao Jarvis"
        placeholder="Peça ao Jarvis: “o que está atrasado?”, “crie uma tarefa para…”"
        className="h-10 w-full rounded-full border border-line bg-white/[0.04] pl-10 pr-16 text-sm text-ink placeholder:text-ink-3 transition-colors hover:border-line-strong focus:border-motion-dark focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-motion/30" />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-white/[0.04] px-1.5 py-px font-sans text-[10.5px] text-ink-3 sm:block">Ctrl J</kbd>
    </form>
  );
}
