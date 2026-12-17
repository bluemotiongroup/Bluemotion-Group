import { chromium } from "../../node_modules/playwright/index.mjs";
// Trilha do vídeo vertical: a composição original da Bluemotion Experience (Web Audio), tocada fora de tempo real
// (OfflineAudioContext) a 104 BPM, com o arranjo das redes: já começa com groove, cresce pelos departamentos,
// respira na noite e volta para o final. Os cortes caem no compasso (plano.mjs).
import { SHOTS, DURATION } from "./plano.mjs";
import fs from "node:fs";
const OUT = process.env.OUT ?? "/tmp/social";
const at = (k) => SHOTS.find((s) => s.key === k);

const ev = [];
ev.push({ t: 0.05, k: "sfx", v: "reveal" });
ev.push({ t: at("fachada").t0 - 0.4, k: "int", v: 0.66 });
ev.push({ t: at("entrada").t0 - 0.4, k: "int", v: 0.72 });
ev.push({ t: at("entrada").t0 + 0.9, k: "sfx", v: "door" });
ev.push({ t: at("maquete").t0 - 2.5, k: "sfx", v: "rise" });
ev.push({ t: at("maquete").t0, k: "sfx", v: "reveal" });
ev.push({ t: at("maquete").t0 - 0.3, k: "int", v: 0.86 });
const INT = { diretoria: 0.86, marketing: 0.9, estudio: 0.93, eventos: 0.97, tecnologia: 1 };
for (const [k, v] of Object.entries(INT)) { ev.push({ t: at(k).t0 - 0.55, k: "sfx", v: "corridor" }); ev.push({ t: at(k).t0 - 0.3, k: "int", v }); }
ev.push({ t: at("noite").t0, k: "intNow", v: 0.36 });
ev.push({ t: at("noite").t0, k: "sfx", v: "reveal" });
ev.push({ t: at("subida").t0 - 0.2, k: "sfx", v: "rise" });
ev.push({ t: at("subida").t0 + 0.4, k: "int", v: 1 });
ev.push({ t: at("fim").t0, k: "sfx", v: "logo" });
ev.push({ t: at("fim").t0 + 0.2, k: "finale" });
for (const e of ev) e.t += 0.1; // a trilha começa 0,1 s depois (primeira nota); a montagem corta esse atraso
ev.sort((a, b) => a.t - b.t);

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME_PATH || undefined });
const page = await browser.newPage();
await page.setContent("<html><body></body></html>");
await page.addScriptTag({ content: fs.readFileSync(`${OUT}/score.js`, "utf8") });
const chunks = await page.evaluate(async ({ ev, dur }) => {
  const sr = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
  const realResume = ctx.resume.bind(ctx);
  ctx.resume = () => Promise.resolve();
  window.AudioContext = function () { return ctx; };
  let tick = null; const si = window.setInterval; window.setInterval = (fn) => { tick = fn; return 0; };
  // Arranjo do vídeo (só aqui): base contínua, pads com ataque mais curto e bateria que cresce até o bumbo em quatro.
  const P = BM.Score.prototype;
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const CH = [{ bass: 45, pad: [57, 60, 64, 71] }, { bass: 41, pad: [57, 60, 64, 67] }, { bass: 48, pad: [55, 59, 64, 67] }, { bass: 47, pad: [55, 59, 62, 64] }];
  P.pad = function (t, f, dur) {
    const g = this.ctx.createGain(); g.connect(this.padFilter);
    this.env(g, t, 0.7, 0.034, Math.max(0.1, dur - 0.7), 3.2);
    const end = t + dur + 3.3;
    this.osc("sawtooth", f, t, end, g, -7); this.osc("sawtooth", f, t, end, g, 7);
    const lo = this.ctx.createGain(); lo.gain.value = 0.6; lo.connect(g); this.osc("sine", f / 2, t, end, lo);
  };
  P.sub = function (t, f, dur) {
    const g = this.ctx.createGain(); g.connect(this.music);
    this.env(g, t, 0.5, this.intensity < 0.25 ? 0.12 : 0.06, Math.max(0.1, dur - 0.5), 1.6); this.osc("sine", f, t, t + dur + 1.7, g);
  };
  P.playStep = function (step, t, s16) {
    const i = this.intensity, bar16 = step % 16, chordLen = 32;
    const chord = CH[Math.floor(step / chordLen) % CH.length];
    if (step % chordLen === 0) {
      const dur = chordLen * s16;
      for (const n of chord.pad) this.pad(t, midi(n), dur);
      this.sub(t, midi(chord.bass - 12), dur);
      if (i >= 0.85) for (const n of chord.pad) this.shimmer(t, midi(n + 24), dur);
    }
    if (i >= 0.25 && step % 2 === 0) this.bass(t, midi(chord.bass - 12), s16 * 1.6, bar16 === 0 ? 0.26 : 0.19);
    if (i >= 0.42) { const tones = chord.pad.map((n) => n + 12); this.arp(t, midi(tones[(step * 3) % tones.length]), s16); }
    if (i >= 0.5 && bar16 % 4 === 2) this.hat(t);
    if (i >= 0.72 && bar16 % 4 === 0) this.hat(t);
    if (i >= 0.6 && (bar16 === 0 || bar16 === 8)) this.kick(t);
    if (i >= 0.82 && (bar16 === 4 || bar16 === 12)) this.kick(t);
    if (i >= 0.76 && (bar16 === 4 || bar16 === 12)) this.clap(t);
  };
  const s = new BM.Score();
  s.bpm = 104;
  s.intensity = 0.62; s.target = 0.62;
  await s.start();
  s.music.gain.cancelScheduledValues(0); s.music.gain.setValueAtTime(0.9, 0); // já entra no volume cheio
  window.setInterval = si; ctx.resume = realResume;
  let i = 0;
  const apply = (now) => {
    while (i < ev.length && ev[i].t <= now + 1e-6) {
      const e = ev[i++];
      if (e.k === "int") s.setIntensity(e.v);
      else if (e.k === "intNow") { s.intensity = e.v; s.target = e.v; }
      else if (e.k === "sfx") s.sfx(e.v);
      else if (e.k === "finale") s.finale();
    }
    tick();
  };
  apply(0);
  for (let t = 0.025; t < dur - 0.03; t += 0.025) ctx.suspend(t).then(() => { apply(ctx.currentTime); realResume(); });
  const buf = await ctx.startRendering();
  // WAV 16 bits estéreo
  const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1);
  const data = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o, str) => { for (let k = 0; k < str.length; k++) data.setUint8(o + k, str.charCodeAt(k)); };
  w(0, "RIFF"); data.setUint32(4, 36 + n * 4, true); w(8, "WAVE"); w(12, "fmt "); data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); data.setUint16(22, 2, true); data.setUint32(24, sr, true); data.setUint32(28, sr * 4, true);
  data.setUint16(32, 4, true); data.setUint16(34, 16, true); w(36, "data"); data.setUint32(40, n * 4, true);
  let peak = 0;
  for (let k = 0; k < n; k++) {
    const l = Math.max(-1, Math.min(1, L[k])), r = Math.max(-1, Math.min(1, R[k]));
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    data.setInt16(44 + k * 4, l * 32767, true); data.setInt16(46 + k * 4, r * 32767, true);
  }
  const bytes = new Uint8Array(data.buffer), out = [];
  for (let o = 0; o < bytes.length; o += 3 * 1024 * 1024) {
    let bin = ""; const sub = bytes.subarray(o, o + 3 * 1024 * 1024);
    for (let k = 0; k < sub.length; k += 0x8000) bin += String.fromCharCode.apply(null, sub.subarray(k, k + 0x8000));
    out.push(btoa(bin));
  }
  console.log("peak", peak);
  return out;
}, { ev, dur: DURATION + 0.5 });
fs.writeFileSync(`${OUT}/trilha-raw.wav`, Buffer.concat(chunks.map((c) => Buffer.from(c, "base64"))));
console.log("ok", chunks.length);
await browser.close();
