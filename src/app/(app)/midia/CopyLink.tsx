"use client";
import { useState } from "react";

export function CopyLink({ url }: { url: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="text-[13px] font-semibold text-motion-dark underline" onClick={() => { void navigator.clipboard?.writeText(url).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }); }}>
      {ok ? "Copiado" : "Copiar link do player"}
    </button>
  );
}
