/**
 * Trilha original da Bluemotion Experience, composta e tocada ao vivo pelo navegador (Web Audio): não há arquivo
 * de música nem licença de terceiros. Tonalidade de lá menor, 92 BPM, progressão Am9 – Fmaj9 – Cmaj7 – G6/B.
 * A música cresce em camadas conforme a intensidade de cada cena (pad → baixo → arpejo → chimbal → bumbo → palmas
 * → brilho), e os efeitos marcam portas, subidas, revelações e a entrada nas telas do sistema.
 */

export type Sfx = "door" | "corridor" | "rise" | "reveal" | "logo" | "dive-in" | "dive-out";

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS: { bass: number; pad: number[] }[] = [
  { bass: 45, pad: [57, 60, 64, 71] }, // Am9
  { bass: 41, pad: [57, 60, 64, 67] }, // Fmaj9
  { bass: 48, pad: [55, 59, 64, 67] }, // Cmaj7
  { bass: 47, pad: [55, 59, 62, 64] }, // G6/B
];

export class Score {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfxBus!: GainNode;
  private reverb!: ConvolverNode;
  private reverbSend!: GainNode;
  private delay!: DelayNode;
  private padFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private analyser!: AnalyserNode;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private intensity = 0.1;
  private target = 0.1;
  private fading = false;
  private muted = false;
  readonly bpm = 92;

  get running() { return this.ctx?.state === "running"; }
  get isMuted() { return this.muted; }

  /** Precisa ser chamado num clique (política de reprodução automática dos navegadores). */
  async start() {
    if (this.ctx) { await this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.82;
    comp.connect(this.master).connect(ctx.destination);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 1024; comp.connect(this.analyser);
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(comp);
    this.music.gain.setTargetAtTime(0.9, ctx.currentTime, 2.5); // entra suave
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.55; this.sfxBus.connect(comp);
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.impulse(3.4);
    this.reverbSend = ctx.createGain(); this.reverbSend.gain.value = 0.32;
    this.reverbSend.connect(this.reverb).connect(comp);
    this.delay = ctx.createDelay(2); this.delay.delayTime.value = (60 / this.bpm) * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const delayOut = ctx.createGain(); delayOut.gain.value = 0.5;
    this.delay.connect(fb).connect(this.delay); this.delay.connect(delayOut).connect(this.music); delayOut.connect(this.reverbSend);
    this.padFilter = ctx.createBiquadFilter(); this.padFilter.type = "lowpass"; this.padFilter.Q.value = 0.6; this.padFilter.frequency.value = 500;
    this.padFilter.connect(this.music); this.padFilter.connect(this.reverbSend);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.nextTime = ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = setInterval(() => this.tick(), 25);
    await ctx.resume();
  }

  /** Nível do som produzido agora (0..1), antes do volume geral: usado pelo teste e pelo indicador de áudio. */
  level() {
    if (!this.ctx || !this.analyser) return 0;
    const buf = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(buf);
    let sum = 0; for (const v of buf) sum += v * v;
    return Math.sqrt(sum / buf.length);
  }

  setIntensity(x: number) { this.target = Math.max(0, Math.min(1, x)); }
  async pause() { await this.ctx?.suspend(); }
  async resume() { await this.ctx?.resume(); }
  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.82, this.ctx.currentTime, 0.08);
  }
  /** Fim do filme: a música termina num acorde longo. */
  finale() {
    if (!this.ctx || this.fading) return;
    this.fading = true;
    this.music.gain.setTargetAtTime(0, this.ctx.currentTime + 4, 2.2);
  }
  /** Reinício: volta a música para o começo, sem fechar o áudio. */
  reset() {
    if (!this.ctx) return;
    this.fading = false; this.intensity = this.target = 0.1;
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setTargetAtTime(0.9, this.ctx.currentTime, 1.5);
  }
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const ctx = this.ctx; this.ctx = null;
    if (ctx) { try { await ctx.close(); } catch { /* já fechado */ } }
  }

  sfx(kind: Sfx) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    switch (kind) {
      case "door": this.whoosh(t, 0.7, 500, 2200, 0.35); break;
      case "corridor": this.whoosh(t, 1.5, 300, 2800, 0.42); break;
      case "rise": this.riser(t, 2.6); this.whoosh(t + 1.8, 1.4, 400, 3200, 0.4); break;
      case "reveal": this.impact(t, 0.55); break;
      case "logo": this.impact(t, 0.9); this.stab(t + 0.02, CHORDS[0].pad.map((n) => n + 12), 6); break;
      case "dive-in": this.chime(t, [88, 95], 0.09); this.whoosh(t, 0.9, 800, 5200, 0.28); break;
      case "dive-out": this.chime(t, [83, 76], 0.075); this.whoosh(t, 0.9, 4200, 600, 0.25); break;
    }
  }

  // ---- composição ----
  private tick() {
    const ctx = this.ctx; if (!ctx) return;
    this.intensity += (this.target - this.intensity) * 0.02;
    this.padFilter.frequency.setTargetAtTime(380 + 2600 * Math.pow(this.intensity, 1.3), ctx.currentTime, 0.4);
    const sixteenth = 60 / this.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      if (!this.fading) this.playStep(this.step, this.nextTime, sixteenth);
      this.nextTime += sixteenth; this.step++;
    }
  }

  private playStep(step: number, t: number, s16: number) {
    const i = this.intensity;
    const bar16 = step % 16, chordLen = 32;
    const chord = CHORDS[Math.floor(step / chordLen) % CHORDS.length];
    if (step % chordLen === 0) {
      const dur = chordLen * s16;
      for (const n of chord.pad) this.pad(t, midi(n), dur);
      if (i < 0.25) this.sub(t, midi(chord.bass - 12), dur);
      if (i >= 0.85) for (const n of chord.pad) this.shimmer(t, midi(n + 24), dur);
    }
    if (i >= 0.25 && step % 2 === 0) this.bass(t, midi(chord.bass - 12), s16 * 1.6, bar16 === 0 ? 0.24 : 0.17);
    if (i >= 0.42) { const tones = chord.pad.map((n) => n + 12); this.arp(t, midi(tones[(step * 3) % tones.length]), s16); }
    if (i >= 0.5 && bar16 % 4 === 2) this.hat(t);
    if (i >= 0.62 && (bar16 === 0 || bar16 === 8)) this.kick(t);
    if (i >= 0.78 && (bar16 === 4 || bar16 === 12)) this.clap(t);
  }

  private env(g: GainNode, t: number, a: number, peak: number, hold: number, r: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, dest: AudioNode, detune = 0) {
    const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(end + 0.05); return o;
  }
  private pad(t: number, f: number, dur: number) {
    const g = this.ctx!.createGain(); g.connect(this.padFilter);
    this.env(g, t, 1.6, 0.045, Math.max(0.1, dur - 1.6), 2.6);
    const end = t + dur + 2.7;
    this.osc("sawtooth", f, t, end, g, -7); this.osc("sawtooth", f, t, end, g, 7);
    const lo = this.ctx!.createGain(); lo.gain.value = 0.6; lo.connect(g); this.osc("sine", f / 2, t, end, lo);
  }
  private sub(t: number, f: number, dur: number) {
    const g = this.ctx!.createGain(); g.connect(this.music);
    this.env(g, t, 1.2, 0.16, Math.max(0.1, dur - 1.2), 2); this.osc("sine", f, t, t + dur + 2.1, g);
  }
  private shimmer(t: number, f: number, dur: number) {
    const g = this.ctx!.createGain(); g.connect(this.reverbSend); g.connect(this.music);
    this.env(g, t, 2.5, 0.012, Math.max(0.1, dur - 2.5), 3); this.osc("sine", f, t, t + dur + 3.1, g);
  }
  private bass(t: number, f: number, len: number, peak: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.connect(this.music);
    const g = ctx.createGain(); g.connect(lp); this.env(g, t, 0.008, peak, len * 0.25, len * 0.75);
    this.osc("triangle", f, t, t + len + 0.1, g); this.osc("sine", f / 2, t, t + len + 0.1, g);
  }
  private arp(t: number, f: number, len: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200 + 2000 * this.intensity; lp.connect(this.music); lp.connect(this.delay);
    const pan = ctx.createStereoPanner(); pan.pan.value = Math.sin(t * 1.7) * 0.45; pan.connect(lp);
    const g = ctx.createGain(); g.connect(pan); this.env(g, t, 0.005, 0.045, 0.02, len * 1.4);
    this.osc("triangle", f, t, t + len * 1.6, g);
  }
  private noiseSrc(t: number, dur: number, dest: AudioNode) {
    const src = this.ctx!.createBufferSource(); src.buffer = this.noise; src.connect(dest);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05); return src;
  }
  private hat(t: number) {
    const ctx = this.ctx!;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 7500; hp.connect(this.music);
    const g = ctx.createGain(); g.connect(hp); this.env(g, t, 0.002, 0.05, 0.005, 0.045); this.noiseSrc(t, 0.06, g);
  }
  private kick(t: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain(); g.connect(this.music); this.env(g, t, 0.004, 0.55, 0.02, 0.32);
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    o.connect(g); o.start(t); o.stop(t + 0.4);
  }
  private clap(t: number) {
    const ctx = this.ctx!;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1700; bp.Q.value = 0.8; bp.connect(this.music); bp.connect(this.reverbSend);
    const g = ctx.createGain(); g.connect(bp); this.env(g, t, 0.003, 0.14, 0.01, 0.16); this.noiseSrc(t, 0.2, g);
  }

  // ---- efeitos ----
  private whoosh(t: number, dur: number, f0: number, f1: number, peak: number) {
    const ctx = this.ctx!;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.55); bp.frequency.exponentialRampToValueAtTime(Math.max(200, f0 * 0.8), t + dur);
    const pan = ctx.createStereoPanner(); pan.pan.setValueAtTime(-0.6, t); pan.pan.linearRampToValueAtTime(0.6, t + dur);
    const g = ctx.createGain(); this.env(g, t, dur * 0.45, peak, 0.01, dur * 0.5);
    bp.connect(pan).connect(g); g.connect(this.sfxBus); g.connect(this.reverbSend);
    this.noiseSrc(t, dur, bp);
  }
  private riser(t: number, dur: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 6;
    lp.frequency.setValueAtTime(220, t); lp.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    lp.connect(g); g.connect(this.sfxBus); g.connect(this.reverbSend);
    this.noiseSrc(t, dur + 0.3, lp);
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(440, t + dur);
    const og = ctx.createGain(); og.gain.value = 0.25; o.connect(og).connect(lp); o.start(t); o.stop(t + dur + 0.3);
  }
  private impact(t: number, peak: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain(); g.connect(this.sfxBus); g.connect(this.reverbSend); this.env(g, t, 0.006, peak, 0.05, 1.6);
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.9);
    o.connect(g); o.start(t); o.stop(t + 1.8);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
    const ng = ctx.createGain(); this.env(ng, t, 0.004, peak * 0.4, 0.02, 0.7); lp.connect(ng); ng.connect(this.sfxBus); ng.connect(this.reverbSend);
    this.noiseSrc(t, 0.8, lp);
  }
  private chime(t: number, notes: number[], peak: number) {
    notes.forEach((n, k) => {
      const g = this.ctx!.createGain(); g.connect(this.sfxBus); g.connect(this.reverbSend);
      this.env(g, t + k * 0.09, 0.005, peak, 0.03, 0.9); this.osc("sine", midi(n), t + k * 0.09, t + k * 0.09 + 1, g);
    });
  }
  private stab(t: number, notes: number[], dur: number) {
    for (const n of notes) {
      const g = this.ctx!.createGain(); g.connect(this.sfxBus); g.connect(this.reverbSend);
      this.env(g, t, 0.02, 0.05, 0.4, dur); this.osc("triangle", midi(n), t, t + dur + 0.5, g);
    }
  }
  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    return buf;
  }
}
