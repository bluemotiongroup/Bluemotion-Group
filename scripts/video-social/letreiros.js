// Letreiros do vídeo vertical, desenhados pela página a cada quadro (sem animação CSS): window.__draw(t).
// A camada sai com fundo transparente e é sobreposta às imagens 3D na montagem, então dá para revisar
// os textos sem gravar a sede de novo.
(() => {
  const cfg = window.__cfg; // { shots: [{key,t0,t1,accent}], texts: {...}, duration }
  const root = document.getElementById("root");
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const eo = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const el = (tag, cls, parent = root) => { const e = document.createElement(tag); if (cls) e.className = cls; parent.appendChild(e); return e; };

  // Faixas escuras suaves (topo e base) para o texto ler bem sobre o céu claro ou o piso
  const scrimTop = el("div", "scrim top");
  const scrimBot = el("div", "scrim bot");
  const veil = el("div", "veil");

  // Marca discreta no topo
  const bug = el("div", "bug"); bug.innerHTML = 'bluemotion<span class="dot">.</span>';

  /** Bloco de texto com revelação palavra a palavra. */
  function block(cls, lines) {
    const b = el("div", "block " + cls);
    const items = lines.map((ln) => {
      const line = el("div", "line " + (ln.cls ?? ""), b);
      // Palavras com "~" na frente saem na cor de destaque
      const words = ln.text.split(" ").map((w) => { const s = el("span", "w" + (w.startsWith("~") ? " hl" : ""), line); s.textContent = w.replace(/^~/, ""); return s; });
      return { line, words, at: ln.at ?? 0 };
    });
    return { b, items };
  }
  function reveal(blk, t, t0, t1, fadeOut = 0.16) {
    const local = t - t0, left = t1 - t;
    if (local < 0 || left <= 0) { blk.b.style.display = "none"; return 0; }
    blk.b.style.display = "block";
    const out = clamp(left / fadeOut);
    blk.b.style.opacity = String(out);
    let vis = 0;
    for (const it of blk.items) {
      it.words.forEach((w, i) => {
        const k = eo((local - it.at - i * 0.055) / 0.42);
        w.style.opacity = String(k);
        w.style.transform = `translateY(${(1 - k) * 34}px)`;
        w.style.filter = k < 1 ? `blur(${(1 - k) * 6}px)` : "none";
        vis = Math.max(vis, k);
      });
    }
    return vis * out;
  }

  const T = cfg.texts;
  const blocks = {};
  for (const s of cfg.shots) {
    const tx = T[s.key];
    if (!tx) continue;
    if (tx.kind === "statement") {
      blocks[s.key] = block("statement", [
        ...(tx.eyebrow ? [{ text: tx.eyebrow, cls: "eyebrow", at: 0.05 }] : []),
        ...tx.lines.map((l) => ({ text: l.text, cls: "big", at: l.at })),
      ]);
    } else if (tx.kind === "card") {
      const blk = block("card", [{ text: tx.eyebrow, cls: "eyebrow", at: 0.08 }, { text: tx.title, cls: "title", at: 0.14 }, { text: tx.sub, cls: "sub", at: 0.5 }]);
      blk.bar = el("div", "bar", blk.b); blk.b.insertBefore(blk.bar, blk.b.firstChild);
      blk.b.style.setProperty("--acc", s.accent ?? "#5C80FF");
      blocks[s.key] = blk;
    }
  }

  // Cartão final
  const fin = el("div", "final");
  const logo = el("div", "logo", fin); logo.innerHTML = 'bluemotion<span class="dot">.</span>';
  const tag1 = el("div", "tag", fin); tag1.textContent = T.fim.tag1;
  const tag2 = el("div", "tag", fin); tag2.textContent = T.fim.tag2;
  const cta = el("div", "cta", fin); cta.textContent = T.fim.cta;

  window.__draw = (t) => {
    let top = 0, bot = 0;
    for (const s of cfg.shots) {
      const blk = blocks[s.key]; if (!blk) continue;
      const v = reveal(blk, t, s.t0 + (T[s.key].delay ?? 0.18), s.t1);
      if (T[s.key].kind === "statement") top = Math.max(top, v); else bot = Math.max(bot, v);
      if (blk.bar) { const k = eo((t - s.t0 - 0.12) / 0.35); blk.bar.style.transform = `scaleY(${k})`; }
    }
    scrimTop.style.opacity = String(top * 0.9);
    scrimBot.style.opacity = String(bot);
    const f = cfg.shots[cfg.shots.length - 1];
    const lf = t - f.t0;
    bug.style.opacity = String(clamp(t / 0.4) * (lf > -0.2 ? clamp(-lf / 0.2) : 1) * 0.92);
    if (lf < 0) { fin.style.display = "none"; veil.style.opacity = "0"; return; }
    fin.style.display = "flex";
    veil.style.opacity = String(eo(lf / 0.5) * 0.5);
    const k = eo((lf - 0.15) / 0.7);
    logo.style.opacity = String(k); logo.style.transform = `scale(${0.93 + 0.07 * k})`; logo.style.filter = k < 1 ? `blur(${(1 - k) * 10}px)` : "none";
    const k2 = eo((lf - 0.7) / 0.5), k3 = eo((lf - 0.9) / 0.5), k4 = eo((lf - 1.35) / 0.5);
    tag1.style.opacity = String(k2); tag1.style.transform = `translateY(${(1 - k2) * 20}px)`;
    tag2.style.opacity = String(k3); tag2.style.transform = `translateY(${(1 - k3) * 20}px)`;
    cta.style.opacity = String(k4); cta.style.transform = `translateY(${(1 - k4) * 20}px)`;
  };
})();
