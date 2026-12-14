"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { AREA_COLOR, STATE_COLOR, computeLayout, type Room } from "@/lib/office-layout";
import type { CompanyState } from "@/server/agents/state";
import { Badge } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { AGENT_STATE, CAPABILITY, pct, usd } from "../labels";

type Agent = CompanyState["agents"][number];
type SceneApi = { update(s: CompanyState): void; focus(slug: string | null): void; select(key: string | null): void; dispose(): void };

const AREA_NAME: Record<string, string> = { diretoria: "Diretoria executiva", receita: "Receita e clientes", entrega: "Produção e entrega", financas: "Finanças e controle", suporte: "Suporte e dados" };
const LINK_COLOR: Record<string, string> = { delegation: "#2F5BFF", escalation: "#F59E0B", report: "#22C55E" };
const POLL_MS = 5000;

/** Placa de texto (sprite) desenhada num canvas; quebra em duas linhas se passar da largura máxima (unidades da cena). */
function textSprite(text: string, o: { height?: number; color?: string; bg?: string; weight?: number; maxWidth?: number } = {}) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const px = 44, lineH = 60, pad = 22;
  const font = `${o.weight ?? 600} ${px}px Manrope, "Segoe UI", system-ui, sans-serif`;
  ctx.font = font;
  const h = o.height ?? 0.8; // altura de uma linha, em unidades da cena
  const unitsPerPx = h / (lineH + 12);
  let lines = [text];
  const widthOf = (t: string) => ctx.measureText(t).width + pad * 2;
  if (o.maxWidth && widthOf(text) * unitsPerPx > o.maxWidth) {
    const words = text.split(" ");
    let best = [text], bestW = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
      const w = Math.max(widthOf(a), widthOf(b));
      if (w < bestW) { bestW = w; best = [a, b]; }
    }
    lines = best;
  }
  const w = Math.ceil(Math.max(...lines.map(widthOf)));
  canvas.width = w; canvas.height = lines.length * lineH + 12;
  ctx.font = font;
  if (o.bg) { ctx.fillStyle = o.bg; ctx.beginPath(); ctx.roundRect(2, 2, w - 4, canvas.height - 4, 18); ctx.fill(); }
  ctx.fillStyle = o.color ?? "#0F172A";
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, pad, 6 + lineH * i + lineH / 2 + 2));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  let sw = w * unitsPerPx, sh = canvas.height * unitsPerPx;
  if (o.maxWidth && sw > o.maxWidth) { const k = o.maxWidth / sw; sw *= k; sh *= k; }
  sprite.scale.set(sw, sh, 1);
  return sprite;
}

const tint = (hex: string, amount: number) => new THREE.Color(hex).lerp(new THREE.Color("#FFFFFF"), amount);

type Entity = {
  key: string; group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; orb: THREE.Mesh; screen: THREE.Mesh; ring: THREE.Mesh; label: THREE.Sprite;
  baseColor: THREE.Color; state: string; planned: boolean; seed: number;
};

function buildScene(container: HTMLDivElement, initial: CompanyState, onSelect: (key: string | null) => void, onReady: () => void): SceneApi {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("aria-hidden", "true");

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#EDF1F7");
  scene.fog = new THREE.Fog("#EDF1F7", 160, 320);

  const layout = computeLayout(initial.departments, initial.agents.map((a) => ({ key: a.key, department: a.department })));
  const { center, bounds } = layout;
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);

  const PANEL = 312;
  const camera = new THREE.PerspectiveCamera(36, container.clientWidth / container.clientHeight, 0.5, 500);
  // Enquadra a planta inteira (esfera que a envolve) no campo de visão mais estreito, de cima e em diagonal.
  const radius = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  const fitDistance = (aspect: number) => {
    const v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hz = Math.atan(Math.tan(v) * aspect);
    return (radius / Math.sin(Math.min(v, hz))) * 0.86;
  };
  const viewDir = new THREE.Vector3(0.08, 1.15, 0.72).normalize();
  // O painel de detalhes cobre a direita do canvas: desloca o centro óptico para o meio da área livre.
  // Com deslocamento, o "aspect" da câmera é o da vista completa (canvas + painel); o canvas mostra a parte da direita dela.
  const applyViewOffset = (w: number, h: number) => {
    if (w > PANEL * 2) { camera.aspect = (w + PANEL) / h; camera.setViewOffset(w + PANEL, h, PANEL, 0, w, h); }
    else { camera.aspect = w / h; camera.clearViewOffset(); }
    camera.updateProjectionMatrix();
  };
  applyViewOffset(container.clientWidth, container.clientHeight);
  const target0 = new THREE.Vector3(center.x, 0, center.z + 2);
  const visibleAspect = Math.max(0.6, (container.clientWidth - (container.clientWidth > PANEL * 2 ? PANEL : 0)) / Math.max(1, container.clientHeight));
  const home = { pos: target0.clone().add(viewDir.clone().multiplyScalar(fitDistance(visibleAspect))), target: target0 };
  camera.position.copy(home.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(home.target);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2.2;
  controls.minDistance = 8;
  controls.maxDistance = fitDistance(visibleAspect) * 1.6;
  controls.update();

  scene.add(new THREE.HemisphereLight("#FFFFFF", "#B8C2D3", 1.15));
  const sun = new THREE.DirectionalLight("#FFFFFF", 1.6);
  sun.position.set(center.x + 25, 45, center.z + 20);
  sun.target.position.set(center.x, 0, center.z);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -span * 0.75; sc.right = span * 0.75; sc.top = span * 0.75; sc.bottom = -span * 0.75; sc.far = 140;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 4, span * 4), new THREE.MeshStandardMaterial({ color: "#E3E8F0", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  ground.position.set(center.x, -0.01, center.z);
  scene.add(ground);

  // Salas
  const wallMat = new THREE.MeshStandardMaterial({ color: "#F8FAFC", roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({ color: "#DCE7F5", roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.45 });
  const roomBySlug = new Map<string, Room>();
  for (const r of layout.rooms) {
    roomBySlug.set(r.slug, r);
    const color = AREA_COLOR[r.area] ?? AREA_COLOR.suporte;
    const g = new THREE.Group();
    g.position.set(r.x, 0, r.z);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.12, r.d), new THREE.MeshStandardMaterial({ color: tint(color, 0.72), roughness: 0.9 }));
    floor.position.y = 0.06; floor.receiveShadow = true; g.add(floor);
    const wall = (w: number, d: number, x: number, z: number, mat = wallMat, h = 1.5) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, 0.12 + h / 2, z); m.castShadow = mat === wallMat; m.receiveShadow = true; g.add(m);
    };
    wall(r.w, 0.16, 0, -r.d / 2, wallMat, 2.2);
    wall(0.16, r.d, -r.w / 2, 0);
    wall(0.16, r.d, r.w / 2, 0);
    const door = 2.4, seg = (r.w - door) / 2;
    wall(seg, 0.1, -r.w / 2 + seg / 2, r.d / 2, glassMat, 1.1);
    wall(seg, 0.1, r.w / 2 - seg / 2, r.d / 2, glassMat, 1.1);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.14, 0.2), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    accent.position.set(0, 2.39, -r.d / 2); g.add(accent);
    const sign = textSprite(r.name, { height: r.area === "diretoria" ? 1.7 : 1.25, bg: "rgba(255,255,255,0.94)", maxWidth: r.w - 0.6 });
    sign.position.set(0, 3.0 + sign.scale.y / 2, -r.d / 2 + 0.2); g.add(sign);
    scene.add(g);
  }
  // Ponto do proprietário (destino dos escalonamentos para pessoas)
  const board = layout.rooms.find((r) => r.area === "diretoria");
  const ownerPos = new THREE.Vector3(board ? board.x + board.w / 2 + 3.2 : center.x, 0, board ? board.z : bounds.minZ - 4);
  {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.5, 32), new THREE.MeshStandardMaterial({ color: "#E9C46A", roughness: 0.4, metalness: 0.3 }));
    ped.position.copy(ownerPos).setY(0.25); ped.castShadow = true; scene.add(ped);
    const tag = textSprite("Você (proprietário)", { height: 1.1, bg: "rgba(255,255,255,0.94)" });
    tag.position.copy(ownerPos).setY(1.9); scene.add(tag);
  }

  // Agentes: mesa, cadeira e personagem, ligados ao estado real
  const skin = new THREE.MeshStandardMaterial({ color: "#E8B98A", roughness: 0.7 });
  const deskMat = new THREE.MeshStandardMaterial({ color: "#CBD5E1", roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: "#1E293B", roughness: 0.5 });
  const entities = new Map<string, Entity>();
  const pickables: THREE.Object3D[] = [];
  initial.agents.forEach((a, idx) => {
    const desk = layout.desks.find((d) => d.key === a.key);
    if (!desk) return;
    const room = roomBySlug.get(desk.slug)!;
    const areaColor = AREA_COLOR[room.area] ?? AREA_COLOR.suporte;
    const planned = a.capability === "planned";
    const group = new THREE.Group();
    group.position.set(desk.x, 0.12, desk.z);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.1), deskMat);
    top.position.set(0, 0.78, 0.55); top.castShadow = true; top.receiveShadow = true; group.add(top);
    for (const [lx, lz] of [[-1.05, 0.1], [1.05, 0.1], [-1.05, 1.0], [1.05, 1.0]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.76, 0.06), darkMat); leg.position.set(lx, 0.38, lz); group.add(leg);
    }
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.05), darkMat);
    monitor.position.set(0, 1.18, 0.85); monitor.castShadow = true; group.add(monitor);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.5), new THREE.MeshStandardMaterial({ color: "#0B1220", emissive: new THREE.Color("#60A5FA"), emissiveIntensity: 0 }));
    screen.position.set(0, 1.18, 0.82); screen.rotation.y = Math.PI; group.add(screen);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 20), darkMat); seat.position.set(0, 0.5, -0.35); group.add(seat);

    const shirt = new THREE.MeshStandardMaterial({ color: planned ? "#94A3B8" : areaColor, roughness: 0.6, transparent: planned, opacity: planned ? 0.28 : 1 });
    const headMat = planned ? new THREE.MeshStandardMaterial({ color: "#94A3B8", transparent: true, opacity: 0.28 }) : skin.clone();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.55, 6, 16), shirt);
    body.position.set(0, 0.98, -0.35); body.castShadow = !planned; group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16), headMat);
    head.position.set(0, 1.62, -0.35); head.castShadow = !planned; group.add(head);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12), new THREE.MeshStandardMaterial({ color: STATE_COLOR.idle, emissive: new THREE.Color(STATE_COLOR.idle), emissiveIntensity: 0.6 }));
    orb.position.set(0, 2.12, -0.35); orb.visible = !planned; group.add(orb);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 40), new THREE.MeshBasicMaterial({ color: "#2F5BFF", side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.02, -0.35); ring.visible = false; group.add(ring);
    const label = textSprite(a.name, { height: 0.62, bg: "rgba(15,23,42,0.88)", color: "#FFFFFF" });
    label.position.set(0, 2.75, -0.35); label.visible = false; group.add(label);
    for (const m of [body, head, top, monitor]) { m.userData.agentKey = a.key; pickables.push(m); }
    scene.add(group);
    entities.set(a.key, { key: a.key, group, body, head, orb, screen, ring, label, baseColor: new THREE.Color(planned ? "#94A3B8" : areaColor), state: a.state, planned, seed: idx * 1.7 });
  });

  // Ligações: mensagens reais entre agentes nos últimos minutos
  const linkGroup = new THREE.Group();
  scene.add(linkGroup);
  let pulses: { curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; offset: number }[] = [];
  const posOf = (key: string | null) => {
    if (!key) return null;
    if (key === "owner") return ownerPos.clone().setY(1.2);
    const e = entities.get(key);
    return e ? e.group.position.clone().add(new THREE.Vector3(0, 1.8, -0.35)) : null;
  };
  const disposeGroup = (g: THREE.Object3D) => g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); });
  });
  const setLinks = (links: CompanyState["links"]) => {
    disposeGroup(linkGroup);
    linkGroup.clear();
    pulses = [];
    const seen = new Set<string>();
    links.forEach((l, i) => {
      const id = `${l.from}|${l.to}|${l.kind}`;
      if (seen.has(id)) return;
      seen.add(id);
      const a = posOf(l.from), b = posOf(l.to);
      if (!a || !b || a.distanceTo(b) < 0.5) return;
      const mid = a.clone().lerp(b, 0.5); mid.y += 4 + a.distanceTo(b) * 0.18;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const color = LINK_COLOR[l.kind] ?? "#2F5BFF";
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.05, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }));
      linkGroup.add(tube);
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color }));
      linkGroup.add(pulse);
      pulses.push({ curve, mesh: pulse, offset: i * 0.37 });
    });
  };

  const applyState = (s: CompanyState) => {
    for (const a of s.agents) {
      const e = entities.get(a.key);
      if (!e) continue;
      e.state = a.state;
      const c = new THREE.Color(STATE_COLOR[a.state] ?? STATE_COLOR.idle);
      const om = e.orb.material as THREE.MeshStandardMaterial;
      om.color.copy(c); om.emissive.copy(c);
      const shirt = e.body.material as THREE.MeshStandardMaterial;
      shirt.color.copy(a.state === "paused" && !e.planned ? new THREE.Color("#9CA3AF") : e.baseColor);
    }
    setLinks(s.links);
  };
  applyState(initial);

  let selected: string | null = null;
  const select = (key: string | null) => {
    selected = key;
    for (const e of entities.values()) { e.ring.visible = e.key === key; e.label.visible = e.key === key || e.key === hovered; }
  };

  // Clique e foco
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down: { x: number; y: number } | null = null;
  let hovered: string | null = null;
  const pick = (ev: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickables, false)[0];
    return (hit?.object.userData.agentKey as string | undefined) ?? null;
  };
  const onDown = (ev: PointerEvent) => { down = { x: ev.clientX, y: ev.clientY }; };
  const onUp = (ev: PointerEvent) => {
    if (!down) return;
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
    down = null;
    if (moved > 6) return;
    const key = pick(ev);
    select(key);
    onSelect(key);
  };
  const onMove = (ev: PointerEvent) => {
    const key = pick(ev);
    if (key !== hovered) {
      hovered = key;
      renderer.domElement.style.cursor = key ? "pointer" : "grab";
      for (const e of entities.values()) e.label.visible = e.key === key || e.key === selected;
    }
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  renderer.domElement.addEventListener("pointermove", onMove);

  let fly: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; start: number } | null = null;
  const focus = (slug: string | null) => {
    const r = slug ? roomBySlug.get(slug) : null;
    const tTo = r ? new THREE.Vector3(r.x, 0.8, r.z) : home.target.clone();
    // De cima e da frente, a uma distância proporcional ao tamanho da sala (as placas das salas da frente ficam abaixo da câmera).
    const to = r ? new THREE.Vector3(r.x + 1.5, Math.max(r.w, r.d) * 1.45 + 3, r.z + r.d * 1.3 + 2) : home.pos.clone();
    fly = { from: camera.position.clone(), to, tFrom: controls.target.clone(), tTo, start: performance.now() };
  };

  const resize = new ResizeObserver(() => {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h); applyViewOffset(w, h);
  });
  resize.observe(container);

  const clock = new THREE.Clock();
  let frame = 0;
  let readySent = false;
  const loop = () => {
    frame = requestAnimationFrame(loop);
    const t = clock.getElapsedTime();
    if (fly) {
      const k = Math.min(1, (performance.now() - fly.start) / 900);
      const ease = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(fly.from, fly.to, ease);
      controls.target.lerpVectors(fly.tFrom, fly.tTo, ease);
      if (k >= 1) fly = null;
    }
    for (const e of entities.values()) {
      if (e.planned) continue;
      const s = e.state, ph = t + e.seed;
      const sm = e.screen.material as THREE.MeshStandardMaterial;
      const om = e.orb.material as THREE.MeshStandardMaterial;
      e.body.rotation.x = 0; e.head.rotation.x = 0; e.orb.scale.setScalar(1);
      e.body.position.y = 0.98; e.head.position.y = 1.62; e.body.scale.y = 1;
      if (s === "working") {
        e.body.position.y = 0.98 + Math.sin(ph * 9) * 0.025;
        e.head.position.y = 1.62 + Math.sin(ph * 9) * 0.025;
        e.head.rotation.x = 0.18 + Math.sin(ph * 2.2) * 0.06;
        sm.emissiveIntensity = 0.9 + Math.sin(ph * 6) * 0.25;
        e.orb.rotation.y = ph * 3; om.emissiveIntensity = 1.1;
      } else if (s === "waiting_approval" || s === "blocked") {
        sm.emissiveIntensity = 0.25;
        e.head.rotation.x = -0.2;
        e.orb.scale.setScalar(1 + Math.max(0, Math.sin(ph * 4)) * 0.45); om.emissiveIntensity = 1.2;
      } else if (s === "error") {
        e.body.rotation.x = 0.32; e.head.rotation.x = 0.45; e.head.position.y = 1.55;
        sm.emissiveIntensity = 0; om.emissiveIntensity = Math.sin(ph * 7) > 0 ? 1.6 : 0.3;
      } else if (s === "paused") {
        e.body.rotation.x = 0.12; sm.emissiveIntensity = 0; om.emissiveIntensity = 0.4;
      } else {
        e.body.scale.y = 1 + Math.sin(ph * 1.6) * 0.012;
        sm.emissiveIntensity = 0.05; om.emissiveIntensity = 0.5;
      }
    }
    for (const p of pulses) p.mesh.position.copy(p.curve.getPoint((t * 0.28 + p.offset) % 1));
    controls.update();
    renderer.render(scene, camera);
    if (!readySent) { readySent = true; onReady(); }
  };
  loop();

  // Ganchos para os testes de navegador: posição real de um personagem na tela.
  (window as unknown as { __bmOffice?: unknown }).__bmOffice = {
    screenPositionOf(key: string) {
      const e = entities.get(key);
      if (!e) return null;
      const v = e.group.position.clone().add(new THREE.Vector3(0, 1.0, -0.35)).project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
    },
    stateOf: (key: string) => entities.get(key)?.state ?? null,
    links: () => pulses.length,
  };

  return {
    update: applyState,
    focus,
    select,
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointermove", onMove);
      controls.dispose();
      disposeGroup(scene);
      renderer.dispose();
      renderer.domElement.remove();
      delete (window as unknown as { __bmOffice?: unknown }).__bmOffice;
    },
  };
}

export default function Office3D({ initial }: { initial: CompanyState }) {
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<SceneApi | null>(null);
  const [state, setState] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    try {
      api.current = buildScene(mount.current!, initial, setSelected, () => setReady(true));
    } catch (e) {
      setWebglError((e as Error).message || "WebGL indisponível");
    }
    return () => { api.current?.dispose(); api.current = null; };
  }, [initial]);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch("/api/empresa/estado", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const s = (await r.json()) as CompanyState;
        if (!stop) { setState(s); setOffline(false); }
      } catch { if (!stop) setOffline(true); }
    };
    const id = setInterval(tick, POLL_MS);
    return () => { stop = true; clearInterval(id); };
  }, []);

  useEffect(() => { api.current?.update(state); }, [state]);

  const agent: Agent | undefined = useMemo(() => state.agents.find((a) => a.key === selected), [state, selected]);
  const byArea = useMemo(() => {
    const out: { area: string; depts: CompanyState["departments"] }[] = [];
    for (const area of ["diretoria", "receita", "entrega", "financas", "suporte"]) out.push({ area, depts: state.departments.filter((d) => d.area === area) });
    return out;
  }, [state.departments]);
  const choose = (key: string | null) => { setSelected(key); api.current?.select(key); };

  return (
    <div className="grid gap-4 xl:grid-cols-[230px_1fr]">
      <nav aria-label="Departamentos" className="max-h-[74vh] overflow-y-auto rounded-[var(--radius-panel)] border border-line bg-panel p-3 text-sm">
        <button type="button" className="mb-2 w-full rounded-md px-2 py-1.5 text-left font-semibold hover:bg-canvas" onClick={() => { api.current?.focus(null); choose(null); }}>Visão geral do escritório</button>
        {byArea.map(({ area, depts }) => (
          <div key={area} className="mb-3">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-ink-3">{AREA_NAME[area]}</p>
            {depts.map((d) => (
              <div key={d.slug}>
                <button type="button" className="w-full rounded-md px-2 py-1 text-left font-medium hover:bg-canvas" onClick={() => api.current?.focus(d.slug)}>{d.name}</button>
                {state.agents.filter((a) => a.department === d.slug).map((a) => (
                  <button key={a.key} type="button" data-agent-item={a.key} onClick={() => { api.current?.focus(d.slug); choose(a.key); }}
                    className="flex w-full items-center gap-2 rounded-md py-0.5 pl-5 pr-2 text-left text-[13px] text-ink-2 hover:bg-canvas">
                    <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: a.capability === "planned" ? "transparent" : STATE_COLOR[a.state], border: a.capability === "planned" ? "1px dashed #94A3B8" : undefined }} />
                    <span className="truncate">{a.name}</span>
                    <span className="sr-only">: {a.capability === "planned" ? "vaga planejada" : AGENT_STATE[a.state].label}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </nav>

      <div>
        <div className="relative h-[74vh] min-h-[460px] overflow-hidden rounded-[var(--radius-panel)] border border-line bg-[#EDF1F7]">
          <div ref={mount} data-testid="office-canvas" data-ready={ready ? "true" : "false"} data-agents={state.agents.length} className="absolute inset-0" />
          {webglError && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-ink-2">O navegador não conseguiu iniciar o 3D ({webglError}). A lista ao lado e a tela Empresa mostram as mesmas informações.</div>}
        <aside aria-live="polite" className="absolute right-3 top-3 max-h-[calc(100%-24px)] w-[300px] overflow-y-auto rounded-[var(--radius-panel)] border border-line bg-panel/95 p-4 text-sm shadow-sm backdrop-blur" data-testid="office-panel">
          {agent ? (
            <div className="space-y-3">
              <div>
                <p className="text-xs text-ink-3">{state.departments.find((d) => d.slug === agent.department)?.name}</p>
                <p className="text-base font-semibold">{agent.name}</p>
                <p className="text-ink-2">{agent.title}</p>
                <p className="mt-2 flex flex-wrap gap-1.5"><Badge tone={CAPABILITY[agent.capability].tone}>{CAPABILITY[agent.capability].label}</Badge>{agent.capability !== "planned" && <Badge tone={AGENT_STATE[agent.state].tone}>{AGENT_STATE[agent.state].label}</Badge>}</p>
              </div>
              {agent.stateReason && <p className="text-[13px] text-ink-2">{agent.stateReason}</p>}
              <div>
                <p className="text-xs font-semibold text-ink-3">Tarefa atual</p>
                {agent.currentTask ? <Link className="font-medium hover:underline" href={`/empresa/tarefas/${agent.currentTask.id}`}>#{agent.currentTask.number} {agent.currentTask.title}</Link> : <p>Nenhuma</p>}
              </div>
              <div>
                <p className="text-xs font-semibold text-ink-3">Responsabilidades</p>
                <ul className="list-disc pl-5">{agent.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
              {agent.capability === "planned" ? <p className="text-[13px] text-ink-2">Depende de: {agent.dependsOn}</p> : (
                <>
                  <p className="text-xs font-semibold text-ink-3">Últimos 30 dias</p>
                  {agent.metrics && <ul className="grid grid-cols-2 gap-1 text-[13px]">
                    <li>Concluídas: <b>{agent.metrics.done}</b></li><li>Falhas: <b>{agent.metrics.failed}</b></li>
                    <li>Escaladas: <b>{agent.metrics.escalated}</b></li><li>Em aberto: <b>{agent.metrics.open}</b></li>
                    <li>Sucesso: <b>{pct(agent.metrics.successRate)}</b></li><li>Custo IA: <b>{usd(agent.metrics.costUsd)}</b></li>
                  </ul>}
                  <p className="text-[13px] text-ink-2">{agent.tools.length} ferramentas do cargo · teto de autonomia {agent.autonomyCeiling}</p>
                  {agent.dependsOn && <p className="text-[13px] text-ink-3">Limitação: {agent.dependsOn}</p>}
                </>
              )}
              <Link className="inline-block font-semibold text-motion hover:underline" href={`/empresa/agentes/${agent.key}`}>Abrir ficha completa</Link>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-base font-semibold">Escritório da Bluemotion</p>
              <p className="text-ink-2">Cada personagem é um agente. A postura e a luz sobre a cabeça mostram o estado registrado no sistema; nada é animado sem um fato por trás.</p>
              <ul className="space-y-1 text-[13px]">
                <li>Na fila: <b>{state.queue.queued}</b> · em execução: <b>{state.queue.running}</b></li>
                <li>Aguardando aprovação: <b>{state.queue.waiting_approval}</b></li>
                <li>Autonomia real (30 dias): <b>{pct(state.totals.autonomyRate)}</b></li>
                <li>Mensagens entre agentes (15 min): <b>{state.links.length}</b></li>
              </ul>
              {!state.ai.available && <p className="rounded-md bg-pending-soft px-3 py-2 text-[13px]">IA não configurada: os agentes não executam tarefas até a chave ser definida.</p>}
              <p className="text-[13px] text-ink-3">Linhas no ar: azul = delegação, amarelo = escalonamento, verde = relatório.</p>
            </div>
          )}
        </aside>
          <div className="pointer-events-none absolute bottom-3 left-3 flex max-w-[calc(100%-340px)] flex-wrap gap-x-3 gap-y-1 rounded-md bg-white/90 px-3 py-2 text-[12px] text-ink-2 shadow-sm">
            {(["working", "idle", "waiting_approval", "error", "paused"] as const).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: STATE_COLOR[s] }} />{AGENT_STATE[s].label}</span>
            ))}
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-ink-3" />Vaga planejada</span>
          </div>
        </div>
        <p className="mt-2 text-[12px] text-ink-3">Arraste para girar, role para aproximar, clique num personagem para ver os detalhes. Atualizado a cada {POLL_MS / 1000} s {offline ? "— sem conexão com o servidor agora" : `— ${formatDateTime(state.at)}`}.</p>
      </div>
    </div>
  );
}
