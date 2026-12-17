"use client";
import { useEffect } from "react";

/**
 * Reflexo que segue o ponteiro nos painéis de vidro (.glass): a luz desliza pela superfície como num material real.
 * Um único ouvinte para a página inteira, atualizado uma vez por quadro; só com mouse (no toque não há ponteiro).
 */
export function PointerLight() {
  useEffect(() => {
    let el: HTMLElement | null = null, raf = 0, x = 0, y = 0, target: EventTarget | null = null;
    const off = (e: HTMLElement | null) => { if (e) { e.style.removeProperty("--mx"); e.style.removeProperty("--my"); } };
    const apply = () => {
      raf = 0;
      const next = target instanceof Element ? (target.closest(".glass, .glass-strong") as HTMLElement | null) : null;
      if (next !== el) { off(el); el = next; }
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${x - r.left}px`);
      el.style.setProperty("--my", `${y - r.top}px`);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY; target = e.target;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const leave = () => { off(el); el = null; };
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => { window.removeEventListener("pointermove", move); document.removeEventListener("pointerleave", leave); if (raf) cancelAnimationFrame(raf); off(el); };
  }, []);
  return null;
}
