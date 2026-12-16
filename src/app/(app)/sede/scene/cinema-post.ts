import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/**
 * Fotografia do modo cinema: brilho nas telas e luzes (bloom), profundidade de campo focada no assunto,
 * vinheta e grão de filme bem sutis. Só existe enquanto a experiência está aberta; a navegação normal da sede
 * continua desenhando direto, sem custo extra. Se a máquina não aguentar, as camadas mais pesadas se desligam sozinhas.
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

export class CinemaPost {
  readonly composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private bokeh: BokehPass;
  private film: ShaderPass;
  private frameTimes: number[] = [];
  quality: "alta" | "media" | "leve" = "alta";

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number) {
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0003, maxblur: 0.0045 });
    this.composer.addPass(this.bokeh);
    // Só os pontos mais quentes (telas, luzes) brilham: o limiar fica acima do branco iluminado das paredes.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.2, 0.4, 1.9);
    this.composer.addPass(this.bloom);
    this.film = new ShaderPass(FilmShader);
    this.composer.addPass(this.film);
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number) { this.composer.setSize(w, h); this.bloom.resolution.set(w, h); }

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
  lock(q: "alta" | "media" | "leve") {
    this.locked = true; this.quality = q;
    this.bokeh.enabled = q === "alta"; this.bloom.enabled = q !== "leve";
  }

  /** Mede o ritmo dos quadros e alivia a fotografia se a máquina estiver sofrendo (mais de ~40 ms por quadro). */
  private watch(dt: number) {
    if (this.locked) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (avg > 0.04 && this.quality === "alta") { this.quality = "media"; this.bokeh.enabled = false; }
    else if (avg > 0.04 && this.quality === "media") { this.quality = "leve"; this.bloom.enabled = false; }
  }

  dispose() { this.composer.dispose(); this.bloom.dispose(); this.bokeh.dispose?.(); }
}
