import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";

/**
 * Fotografia da sede: oclusão de ambiente (GTAO, os cantos e os pés dos móveis escurecem como na vida real),
 * brilho nas luzes e telas (bloom) e antisserrilhado. No modo cinema entram também a profundidade de campo
 * focada no assunto, a vinheta e o grão de filme. Se a máquina não aguentar, as camadas mais pesadas se
 * desligam sozinhas (alta → média → leve), e no nível leve a cena desenha direto, sem pós-processamento.
 */
const FilmShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, time: { value: 0 }, vignette: { value: 0.32 }, grain: { value: 0.035 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float grain; varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.1, 1.0)));
      c.rgb *= mix(1.0 - vignette, 1.0, v);
      c.rgb += (rand(vUv * 1000.0 + time) - 0.5) * grain;
      gl_FragColor = c;
    }`,
};

export type Quality = "alta" | "media" | "leve";

export class CinemaPost {
  readonly composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private bokeh: BokehPass;
  private film: ShaderPass;
  private ao: GTAOPass | null = null;
  private smaa: SMAAPass;
  private frameTimes: number[] = [];
  private filmOn = false;
  quality: Quality;

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number, quality: Quality = "alta") {
    this.quality = quality;
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, quality === "alta" ? 1.5 : 1.25));
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(scene, camera));
    this.ao = new GTAOPass(scene, camera, w, h);
    this.ao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.ao.blendIntensity = 0.85;
    this.composer.addPass(this.ao);
    this.bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0003, maxblur: 0.0045 });
    this.composer.addPass(this.bokeh);
    // Só os pontos mais quentes (telas, luzes, janelas à noite) brilham: o limiar fica acima do branco iluminado.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.4, 3.2);
    this.composer.addPass(this.bloom);
    this.film = new ShaderPass(FilmShader);
    this.composer.addPass(this.film);
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
    this.composer.addPass(new OutputPass());
    this.apply();
  }

  /** Liga/desliga a fotografia de cinema (profundidade de campo, vinheta e grão). */
  setFilm(on: boolean) { this.filmOn = on; this.apply(); }

  private apply() {
    const q = this.quality;
    if (this.ao) this.ao.enabled = q === "alta";
    this.bloom.enabled = q !== "leve";
    this.bokeh.enabled = this.filmOn && q === "alta";
    this.film.enabled = this.filmOn;
    this.smaa.enabled = q !== "leve";
  }

  /** O nível leve desenha direto (sem composição), exceto no filme. */
  get active() { return this.quality !== "leve" || this.filmOn; }

  setSize(w: number, h: number) { this.composer.setSize(w, h); this.bloom.resolution.set(w, h); this.ao?.setSize(w, h); }

  render(dt: number, time: number, focusDistance: number) {
    // Profundidade de campo proporcional à distância de foco: perto, o fundo desfoca; nas vistas aéreas, quase nada.
    const focus = THREE.MathUtils.clamp(focusDistance, 0.6, 120);
    const u = this.bokeh.uniforms as Record<string, THREE.IUniform>;
    u.focus.value = focus;
    u.aperture.value = 0.0022 / focus;
    this.film.uniforms.time.value = time;
    this.composer.render(dt);
    this.watch(dt);
  }

  private locked = false;
  /** Fixa a qualidade (gravação quadro a quadro). */
  lock(q: Quality) { this.locked = true; this.quality = q; this.apply(); }

  /** Mede o ritmo dos quadros e alivia a fotografia se a máquina estiver sofrendo (mais de ~40 ms por quadro). */
  private watch(dt: number) {
    if (this.locked || dt <= 0) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 120) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (avg > 0.042 && this.quality === "alta") { this.quality = "media"; this.apply(); }
    else if (avg > 0.042 && this.quality === "media") { this.quality = "leve"; this.apply(); }
  }

  dispose() { this.composer.dispose(); this.bloom.dispose(); this.bokeh.dispose?.(); this.ao?.dispose(); this.smaa.dispose?.(); void this.renderer; }
}
