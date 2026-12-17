import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { daylight, sunDirection, sunPosition } from "@/lib/solar";
import type { RoomLight } from "./architecture";

/**
 * Céu, sol e luz da sede conforme a hora de São Paulo:
 * - céu físico (espalhamento de Rayleigh/Mie) com o sol na posição real; à noite, cúpula escura com o brilho
 *   alaranjado da cidade no horizonte e estrelas;
 * - sol direcional com sombras suaves (desliga abaixo do horizonte), luz de céu (hemisfério) e luzes internas;
 * - mapa de ambiente (reflexos e luz difusa de todo o cenário) gerado do próprio céu e regenerado quando a hora muda;
 * - exposição que se adapta entre dia e noite.
 */

export type TimePreset = "agora" | "manha" | "meio-dia" | "tarde" | "fim-de-tarde" | "por-do-sol" | "noite";
export const TIME_LABEL: Record<TimePreset, string> = { agora: "Agora", manha: "Manhã", "meio-dia": "Meio-dia", tarde: "Tarde", "fim-de-tarde": "Fim de tarde", "por-do-sol": "Pôr do sol", noite: "Noite" };

/** Hora local (São Paulo) de cada predefinição; o pôr do sol é calculado para o dia (elevação de ~2°). */
export function presetDate(p: TimePreset, now = new Date()): Date {
  if (p === "agora") return now;
  const local = new Date(now.getTime() - 3 * 3_600_000);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const at = (h: number) => new Date(day + (h + 3) * 3_600_000);
  if (p === "manha") return at(9.25);
  if (p === "meio-dia") return at(12.5);
  if (p === "tarde") return at(16.25);
  if (p === "noite") return at(21);
  // pôr do sol (~2,5° do horizonte) e fim de tarde (luz dourada, ~11°): procura a hora da tarde de hoje
  const target = p === "fim-de-tarde" ? 11 : 2.5;
  let best = 18, bd = 99;
  for (let h = 14; h <= 20; h += 1 / 30) { const e = (sunPosition(at(h)).elevation * 180) / Math.PI; if (Math.abs(e - target) < bd) { bd = Math.abs(e - target); best = h; } }
  return at(best);
}

export class SkyRig {
  readonly sun = new THREE.DirectionalLight("#FFF1DE", 3);
  readonly hemi = new THREE.HemisphereLight("#BCD3F2", "#4A4238", 0.6);
  readonly rooms: THREE.PointLight[] = [];
  night = 0;
  /** Exposição de base da hora (a cena multiplica pela adaptação do olho, dentro ou fora do prédio). */
  exposure = 0.5;
  private sky = new Sky();
  private envSky = new Sky();
  private dome: THREE.Mesh; private envDome: THREE.Mesh;
  private stars: THREE.Points;
  private envScene = new THREE.Scene();
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private lastKey = "";
  private sunDir = new THREE.Vector3(0, 1, 0);

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, roomLights: RoomLight[], quality: "alta" | "media" | "leve") {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    for (const s of [this.sky, this.envSky]) {
      s.scale.setScalar(2000);
      const u = s.material.uniforms;
      u.turbidity.value = 5.5; u.rayleigh.value = 1.35; u.mieCoefficient.value = 0.0042; u.mieDirectionalG.value = 0.82;
    }
    // Cúpula da noite (gradiente com a poluição luminosa da cidade) e estrelas
    const domeMat = () => new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { opacity: { value: 0 } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `uniform float opacity; varying vec3 vP;
        void main(){ float h = clamp(vP.y, -0.2, 1.0);
          vec3 zenith = vec3(0.012, 0.018, 0.045), mid = vec3(0.03, 0.04, 0.09), horizon = vec3(0.32, 0.17, 0.10);
          vec3 c = mix(horizon, mid, smoothstep(0.0, 0.18, h)); c = mix(c, zenith, smoothstep(0.18, 0.75, h));
          gl_FragColor = vec4(c, opacity); }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), domeMat());
    this.envDome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), domeMat());
    const starPos: number[] = [];
    let s = 1; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 1400; i++) { const a = r() * Math.PI * 2, y = 0.08 + r() * 0.92, rr = Math.sqrt(1 - y * y); starPos.push(Math.cos(a) * rr * 1700, y * 1700, Math.sin(a) * rr * 1700); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: "#FFFFFF", size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(this.sky, this.dome, this.stars);
    this.envScene.add(this.envSky, this.envDome);

    // Sol com sombras suaves, cobrindo o pavilhão, a praça e a calçada
    this.sun.castShadow = true;
    const map = quality === "alta" ? 4096 : quality === "media" ? 2048 : 1024;
    this.sun.shadow.mapSize.set(map, map);
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -62; sc.right = 62; sc.top = 62; sc.bottom = -62; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.00025; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = 3; this.sun.shadow.blurSamples = 12;
    this.sun.target.position.set(0, 0, 6);
    scene.add(this.sun, this.sun.target, this.hemi);

    // Luzes internas (sem sombra): uma por sala grande; menos no nível médio, nenhuma no leve
    const max = quality === "alta" ? 14 : quality === "media" ? 6 : 0;
    const chosen = [...roomLights].filter((l) => l.zone !== "corredor").sort((a, b) => b.power - a.power).slice(0, max);
    for (const l of chosen) {
      const p = new THREE.PointLight(l.warm ? "#FFD9AE" : "#FFF0DC", 0, 15, 2);
      p.position.set(l.x, l.y, l.z); p.userData.power = l.power;
      scene.add(p); this.rooms.push(p);
    }
  }

  /** Aplica a hora: céu, sol, luzes, névoa, exposição e (quando mudou o bastante) o mapa de ambiente. */
  setTime(date: Date) {
    const [x, y, z] = sunDirection(date);
    this.sunDir.set(x, y, z);
    const elev = Math.asin(Math.max(-1, Math.min(1, y)));
    const day = daylight(elev);
    this.night = 1 - day;
    const sunPos = this.sunDir.clone().multiplyScalar(450000);
    for (const sk of [this.sky, this.envSky]) sk.material.uniforms.sunPosition.value.copy(sunPos);
    for (const d of [this.dome, this.envDome]) (d.material as THREE.ShaderMaterial).uniforms.opacity.value = THREE.MathUtils.smoothstep(this.night, 0.35, 1);
    (this.stars.material as THREE.PointsMaterial).opacity = THREE.MathUtils.smoothstep(this.night, 0.75, 1) * 0.85;

    // Sol: quente perto do horizonte, branco ao meio-dia; some ao anoitecer
    const low = THREE.MathUtils.clamp(elev / 0.5, 0, 1);
    this.sun.color.setRGB(1, 0.72 + low * 0.24, 0.5 + low * 0.42);
    this.sun.intensity = THREE.MathUtils.smoothstep(elev, -0.02, 0.12) * (1.6 + low * 2.0);
    this.sun.castShadow = elev > 0;
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir.clone().setY(Math.max(0.08, y)).normalize(), 160);
    this.hemi.intensity = 0.1 + day * 0.32;
    this.hemi.color.setRGB(0.55 + day * 0.2, 0.62 + day * 0.2, 0.85 + day * 0.1);
    this.hemi.groundColor.setRGB(0.2 + day * 0.12, 0.17 + day * 0.1, 0.14 + day * 0.08);
    for (const p of this.rooms) p.intensity = (6 + this.night * 34) * (p.userData.power as number);
    // Névoa da cidade: azulada de dia, alaranjada/escura de noite
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      fog.color.setRGB(THREE.MathUtils.lerp(0.62, 0.07, this.night), THREE.MathUtils.lerp(0.7, 0.06, this.night), THREE.MathUtils.lerp(0.8, 0.08, this.night));
      fog.near = THREE.MathUtils.lerp(180, 120, this.night); fog.far = THREE.MathUtils.lerp(900, 620, this.night);
    }
    this.exposure = THREE.MathUtils.lerp(0.5, 1.2, this.night);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.32, 0.22, this.night);
    // Mapa de ambiente: só quando o sol andou ~1,5° ou a noite mudou
    const key = `${Math.round(elev * 40)}|${Math.round(Math.atan2(x, z) * 20)}|${Math.round(this.night * 12)}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 4000);
      this.envRT?.dispose(); this.envRT = rt;
      this.scene.environment = rt.texture;
    }
    return { night: this.night, day };
  }

  dispose() {
    this.envRT?.dispose(); this.pmrem.dispose();
    for (const o of [this.sky, this.envSky, this.dome, this.envDome]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.stars.geometry.dispose(); (this.stars.material as THREE.Material).dispose();
  }
}
