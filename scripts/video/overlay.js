// Camada de letreiros do vídeo, desenhada pela própria página a cada quadro (sem animações CSS: tudo vem do tempo t).
(() => {
  const cfg = window.__ovcfg;
  const BARH = 104;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const easeIO = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const win = (t, a, b, fi, fo) => clamp((t - a) / fi) * clamp((b - t) / fo);
  const el = (tag, style, html = "") => { const e = document.createElement(tag); e.style.cssText = style; e.innerHTML = html; return e; };
  const D = "font-family: var(--font-display);", S = "font-family: var(--font-sans);";

  const root = el("div", "position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden;color:#fff;-webkit-font-smoothing:antialiased;");
  // fundo escuro para legibilidade
  const glowC = el("div", "position:absolute;inset:0;background:radial-gradient(ellipse 52% 46% at 50% 50%, rgba(3,6,16,.62), transparent 72%);opacity:0;");
  const glowL = el("div", `position:absolute;left:0;bottom:${BARH}px;width:1500px;height:620px;background:radial-gradient(ellipse 62% 70% at 6% 100%, rgba(3,6,16,.82), rgba(3,6,16,.35) 55%, transparent 78%);opacity:0;`);
  root.append(glowC, glowL);

  // abertura
  const open = el("div", "position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;text-align:center;");
  const oEy = el("div", `${D}font-weight:600;font-size:24px;letter-spacing:.5em;text-transform:uppercase;color:rgba(226,232,255,.95);position:absolute;top:50%;left:0;right:0;margin-top:-16px;text-align:center;`, "Bluemotion apresenta");
  const oWm = el("div", `${D}font-weight:700;font-size:176px;letter-spacing:-.055em;line-height:1;`, 'bluemotion<span style="color:#5C80FF">.</span>');
  const oTg = el("div", `${S}font-weight:500;font-size:30px;letter-spacing:.08em;color:rgba(238,242,255,.9);margin-top:30px;`, "Marketing&nbsp;&nbsp;·&nbsp;&nbsp;Audiovisual&nbsp;&nbsp;·&nbsp;&nbsp;Eventos&nbsp;&nbsp;·&nbsp;&nbsp;Tecnologia");
  open.append(oWm, oTg); root.append(oEy, open);

  // cartão do departamento
  const card = el("div", `position:absolute;left:132px;bottom:${BARH + 96}px;max-width:1300px;`);
  const cBar = el("div", "height:4px;width:72px;border-radius:2px;transform-origin:left center;");
  const cEy = el("div", `${D}font-weight:600;font-size:20px;letter-spacing:.3em;text-transform:uppercase;color:rgba(240,244,255,.95);margin-top:24px;white-space:nowrap;`);
  const cTi = el("div", `${D}font-weight:700;font-size:96px;letter-spacing:-.045em;line-height:1.02;margin-top:14px;white-space:nowrap;text-shadow:0 4px 40px rgba(0,0,0,.35);`);
  const cSu = el("div", `${S}font-weight:500;font-size:26px;color:rgba(238,242,255,.84);margin-top:18px;white-space:nowrap;`);
  card.append(cBar, cEy, cTi, cSu); root.append(card);

  // números da agência
  const stmt = el("div", "position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);display:flex;justify-content:center;gap:150px;text-align:center;");
  const items = cfg.stmt.map(([n, l]) => {
    const w = el("div", "");
    w.append(el("div", `${D}font-weight:700;font-size:140px;letter-spacing:-.05em;line-height:1;`, n), el("div", `${D}font-weight:600;font-size:22px;letter-spacing:.3em;text-transform:uppercase;color:rgba(226,232,255,.95);margin-top:16px;`, l));
    stmt.append(w); return w;
  });
  root.append(stmt);

  // final
  const fin = el("div", "position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;text-align:center;");
  const fWm = el("div", `${D}font-weight:700;font-size:184px;letter-spacing:-.055em;line-height:1;`, 'bluemotion<span style="color:#5C80FF">.</span>');
  const fTg = el("div", `${S}font-weight:500;font-size:36px;color:rgba(238,242,255,.94);margin-top:30px;`, "Uma agência inteira, funcionando.");
  fin.append(fWm, fTg); root.append(fin);

  // faixas de cinema e fade
  const barT = el("div", `position:absolute;left:0;right:0;top:0;height:${BARH}px;background:#000;`);
  const barB = el("div", `position:absolute;left:0;right:0;bottom:0;height:${BARH}px;background:#000;`);
  const fade = el("div", "position:absolute;inset:0;background:#000;opacity:1;");
  root.append(barT, barB, fade);
  (document.fullscreenElement ?? document.body).append(root);

  const set = (e, a, y = 0, extra = "") => { e.style.opacity = String(a); e.style.transform = `translateY(${y}px) ${extra}`; e.style.visibility = a > 0.001 ? "visible" : "hidden"; };

  window.__overlay = (t) => {
    const segs = cfg.segs, end = cfg.duration;
    // fade de abertura e de encerramento
    fade.style.opacity = String(Math.max(1 - ease(t / 1.8), clamp((t - (end - 2.2)) / 1.8)));

    // abertura
    const a0 = win(t, 1.3, 5.0, 1.0, 0.8);
    oEy.style.opacity = String(a0); oEy.style.letterSpacing = `${0.62 - 0.14 * ease((t - 1.3) / 3.7)}em`; oEy.style.display = a0 > 0 ? "block" : "none";
    const aW = win(t, 5.4, 12.6, 1.5, 1.0);
    oWm.style.opacity = String(aW); oWm.style.filter = `blur(${(1 - ease((t - 5.4) / 1.6)) * 16}px)`;
    oWm.style.transform = `scale(${1.07 - 0.07 * ease((t - 5.4) / 2.4)})`; oWm.style.letterSpacing = `${-0.02 - 0.035 * ease((t - 5.4) / 2.4)}em`;
    const aT = win(t, 6.8, 12.6, 1.2, 1.0);
    set(oTg, aT, (1 - ease((t - 6.8) / 1.2)) * 14);
    open.style.display = aW > 0 || aT > 0 ? "flex" : "none";

    // cartões
    let cardA = 0;
    for (const s of segs) {
      if (!s.card) continue;
      const a = s.t0 + 0.75, b = Math.min(s.t1 - 0.55, a + 5.4);
      if (t < a - 0.01 || t > b + 0.01) continue;
      const p = t - a, q = clamp((t - (b - 0.55)) / 0.55);
      cBar.style.background = s.card.accent;
      cBar.style.transform = `scaleX(${ease(p / 0.6) * (1 - q)})`;
      cEy.textContent = `${s.card.n}  ·  ${s.card.eyebrow}`;
      set(cEy, ease((p - 0.12) / 0.6) * (1 - q), (1 - ease((p - 0.12) / 0.6)) * 10 + q * 8);
      cTi.textContent = s.card.title;
      const w = ease((p - 0.25) / 0.75);
      cTi.style.clipPath = `inset(-20% ${100 - w * 100}% -20% 0)`;
      set(cTi, (1 - q), (1 - w) * 18 + q * 10);
      cSu.textContent = s.card.sub;
      set(cSu, ease((p - 0.6) / 0.7) * (1 - q) * (s.card.sub ? 1 : 0), (1 - ease((p - 0.6) / 0.7)) * 10 + q * 8);
      cardA = Math.max(cardA, ease(p / 0.7) * (1 - q));
    }
    card.style.display = cardA > 0 ? "block" : "none";
    glowL.style.opacity = String(cardA);

    // números e final
    const fs = segs.find((s) => s.key === "final");
    const st0 = fs.t0 + 1.0, st1 = fs.t0 + 7.6;
    let sA = 0;
    items.forEach((w, i) => {
      const a = st0 + i * 0.4;
      const x = win(t, a, st1, 0.8, 0.7);
      set(w, x, (1 - ease((t - a) / 0.8)) * 26 - clamp((t - (st1 - 0.7)) / 0.7) * 10);
      sA = Math.max(sA, x);
    });
    stmt.style.display = sA > 0 ? "flex" : "none";
    const f0 = fs.t0 + 9.0;
    const fA = clamp((t - f0) / 1.4);
    fWm.style.opacity = String(fA); fWm.style.filter = `blur(${(1 - ease((t - f0) / 1.6)) * 14}px)`;
    fWm.style.transform = `scale(${1.06 - 0.06 * ease((t - f0) / 2.6)})`;
    const fT = clamp((t - (f0 + 1.3)) / 1.2);
    set(fTg, fT, (1 - ease((t - (f0 + 1.3)) / 1.2)) * 14);
    fin.style.display = fA > 0 ? "flex" : "none";

    glowC.style.opacity = String(Math.max(aW, aT, a0 * 0.7, sA, fA));
  };
})();
