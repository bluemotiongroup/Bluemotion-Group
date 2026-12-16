import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import type { Cue, Dive, Key } from "./tour";

/**
 * Diretor de câmera: transforma o roteiro em um voo contínuo.
 * - Posição e alvo seguem curvas Catmull-Rom (centrípetas: sem laços nem atalhos nos cantos) que passam exatamente
 *   por cada ponto do roteiro.
 * - A velocidade muda de forma contínua entre os pontos (rampa linear de v_i para v_{i+1}), então não há trancos.
 * - Pausas (hold) param a câmera no ponto; os mergulhos em telas acontecem durante a pausa.
 * - Tudo é função do tempo: pausar, voltar, avançar e pular de capítulo dão sempre o mesmo quadro.
 */

type Span =
  | { kind: "move"; i: number; t0: number; t1: number; v0: number; v1: number; len: number; cum: number[] }
  | { kind: "hold"; i: number; t0: number; t1: number };

export type Frame = {
  t: number;
  pos: Vector3;
  look: Vector3;
  fov: number;
  scene: number;
  /** Mergulho em andamento: progresso 0..1 dentro da pausa. */
  dive: { key: number; dive: Dive; progress: number; duration: number } | null;
};

const DEFAULT_V = 2.5, DEFAULT_FOV = 46, SUB = 48;

export class Director {
  readonly keys: Key[];
  readonly duration: number;
  readonly chapters: { scene: number; t: number }[];
  private pos: CatmullRomCurve3;
  private look: CatmullRomCurve3;
  private spans: Span[] = [];
  private keyTimes: number[] = [];

  constructor(keys: Key[]) {
    this.keys = keys;
    this.pos = new CatmullRomCurve3(keys.map((k) => new Vector3(...k.p)), false, "centripetal");
    this.look = new CatmullRomCurve3(keys.map((k) => new Vector3(...k.l)), false, "centripetal");
    const n = keys.length;
    let t = 0;
    const tmpA = new Vector3(), tmpB = new Vector3();
    for (let i = 0; i < n; i++) {
      this.keyTimes[i] = t;
      const hold = keys[i].hold ?? 0;
      if (hold > 0) { this.spans.push({ kind: "hold", i, t0: t, t1: t + hold }); t += hold; }
      if (i === n - 1) break;
      // comprimento do trecho entre os pontos i e i+1 (tabela acumulada para andar por distância, não por parâmetro)
      let len = 0;
      const cum = [0];
      this.pos.getPoint(i / (n - 1), tmpA);
      for (let s = 1; s <= SUB; s++) { this.pos.getPoint((i + s / SUB) / (n - 1), tmpB); len += tmpA.distanceTo(tmpB); cum.push(len); tmpA.copy(tmpB); }
      // Num ponto com pausa a câmera chega quase parando (e sai devagar), para não frear de uma vez.
      const speedAt = (k: Key) => (k.hold ? Math.min(0.25, k.v ?? 0.25) : Math.max(0.05, k.v ?? DEFAULT_V));
      const v0 = speedAt(keys[i]), v1 = speedAt(keys[i + 1]);
      const dur = len / ((v0 + v1) / 2);
      this.spans.push({ kind: "move", i, t0: t, t1: t + dur, v0, v1, len, cum });
      t += dur;
    }
    this.duration = t;
    this.chapters = [];
    for (let i = 0; i < n; i++) if (i === 0 || keys[i].scene !== keys[i - 1].scene) this.chapters.push({ scene: keys[i].scene, t: this.keyTimes[i] });
  }

  /** Quadro do voo no instante t (segundos desde o início). */
  frame(time: number, out?: Frame): Frame {
    const t = MathUtils.clamp(time, 0, this.duration);
    const n = this.keys.length;
    const f: Frame = out ?? { t: 0, pos: new Vector3(), look: new Vector3(), fov: DEFAULT_FOV, scene: 0, dive: null };
    f.t = t; f.dive = null;
    const span = this.spanAt(t);
    let u: number, k0: number, k1: number, w = 0;
    if (span.kind === "hold") {
      u = span.i / (n - 1); k0 = k1 = span.i;
      const d = this.keys[span.i].dive;
      if (d) f.dive = { key: span.i, dive: d, progress: (t - span.t0) / (span.t1 - span.t0), duration: span.t1 - span.t0 };
    } else {
      const T = span.t1 - span.t0, s = t - span.t0;
      // distância percorrida com velocidade em rampa linear de v0 para v1
      const dist = MathUtils.clamp(span.v0 * s + ((span.v1 - span.v0) * s * s) / (2 * T), 0, span.len);
      w = dist / span.len;
      // distância percorrida → parâmetro da curva, pela tabela de comprimento acumulado
      const c = span.cum;
      let lo = 0, hi = c.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c[mid] <= dist) lo = mid; else hi = mid; }
      const frac = c[hi] > c[lo] ? (dist - c[lo]) / (c[hi] - c[lo]) : 0;
      const param = (lo + frac) / (c.length - 1);
      u = (span.i + param) / (n - 1); k0 = span.i; k1 = span.i + 1;
    }
    this.pos.getPoint(u, f.pos);
    this.look.getPoint(u, f.look);
    const fov0 = this.keys[k0].fov ?? this.prevFov(k0), fov1 = this.keys[k1].fov ?? this.prevFov(k1);
    const e = w * w * (3 - 2 * w);
    f.fov = fov0 + (fov1 - fov0) * e;
    f.scene = this.keys[w > 0.5 ? k1 : k0].scene;
    return f;
  }

  /** Marcas de som (portas, subidas, revelações) atravessadas entre dois instantes. */
  cuesBetween(a: number, b: number): Cue[] {
    if (b <= a) return [];
    const out: Cue[] = [];
    this.keys.forEach((k, i) => { if (k.cue && this.keyTimes[i] > a && this.keyTimes[i] <= b) out.push(k.cue); });
    return out;
  }

  timeOfKey(i: number) { return this.keyTimes[i]; }
  /** Janelas de tempo em que a câmera atravessa uma tela (para testes e marcas na linha do tempo). */
  diveWindows() { return this.spans.filter((s) => s.kind === "hold" && this.keys[s.i].dive).map((s) => ({ t0: s.t0, t1: s.t1, label: this.keys[s.i].dive!.label, scene: this.keys[s.i].scene })); }
  chapterAt(t: number) { let c = 0; for (let i = 0; i < this.chapters.length; i++) if (this.chapters[i].t <= t + 1e-6) c = i; return c; }

  private prevFov(i: number) { for (let j = i; j >= 0; j--) if (this.keys[j].fov) return this.keys[j].fov!; return DEFAULT_FOV; }
  private spanAt(t: number): Span {
    let lo = 0, hi = this.spans.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.spans[mid].t0 <= t) lo = mid; else hi = mid - 1; }
    return this.spans[lo];
  }
}
