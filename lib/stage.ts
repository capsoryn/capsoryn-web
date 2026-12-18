/**
 * The machine: a solid cube of metal blocks around a core of light. The blocks are the agent's saved
 * state and the core is the model running it, so each scene is something that happens to one or the other.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type Scene = "run" | "kill" | "switch" | "move" | "fork" | "prove";
/** Beside the home page's headline, beside a scene's words, or filling a panel in the app. */
export type Slot = "hero" | "story" | "panel";

const SIDE = 8; // the cube is this many cells wide
const UNIT = 0.27; // one cell, in world units
const HALF = SIDE / 2;
const COPIES = 3; // one machine, plus two that only appear when it forks

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Block = { at: THREE.Vector3; size: THREE.Vector3; out: THREE.Vector3; seed: number; burst: THREE.Vector3; spin: THREE.Euler; order: number };

/** Cut the cube into uneven boxes, and keep the ones that reach its surface. */
function cut(): Block[] {
  const r = rng(11);
  const blocks: Block[] = [];
  const split = (lo: number[], hi: number[]) => {
    const d = [0, 1, 2].map((a) => hi[a] - lo[a]);
    const long = d.indexOf(Math.max(...d));
    if (d[long] > 3 || (d[long] > 1 && r() < (d[long] === 3 ? 0.82 : 0.42))) {
      const at = lo[long] + 1 + Math.floor(r() * (d[long] - 1));
      const mid = [...hi], from = [...lo];
      mid[long] = at; from[long] = at;
      split(lo, mid); split(from, hi);
      return;
    }
    if (![0, 1, 2].some((a) => lo[a] === 0 || hi[a] === SIDE)) return;
    const at = new THREE.Vector3(...[0, 1, 2].map((a) => (lo[a] + hi[a]) / 2 - HALF) as [number, number, number]);
    const sides = [0, 1, 2].filter((a) => lo[a] === 0 || hi[a] === SIDE);
    const a = sides[Math.floor(r() * sides.length)];
    const out = new THREE.Vector3().setComponent(a, lo[a] === 0 ? -1 : 1);
    blocks.push({
      at, out, seed: r(), order: 0, size: new THREE.Vector3(...(d as [number, number, number])),
      burst: at.clone().multiplyScalar(0.35 + r() * 0.75).add(new THREE.Vector3(r() - 0.5, r() * 0.8, r() - 0.5).multiplyScalar(2.2)),
      spin: new THREE.Euler((r() - 0.5) * 1.6, (r() - 0.5) * 1.6, (r() - 0.5) * 1.6),
    });
  };
  split([0, 0, 0], [SIDE, SIDE, SIDE]);
  [...blocks].sort((a, b) => a.at.x + a.at.y * 0.6 - (b.at.x + b.at.y * 0.6)).forEach((b, i, all) => (b.order = i / all.length));
  return blocks;
}

const VERT_HEAD = `
attribute vec3 aSize; attribute float aSeed;
varying vec3 vCube; varying vec3 vLocal; varying vec3 vFace; varying vec3 vSize; flat varying float vSeed;`;
const VERT_BODY = `
vec3 transformed = position + sign(position) * (aSize - 1.0) * 0.5;
vLocal = transformed; vFace = normal; vSize = aSize; vSeed = aSeed;
vCube = (instanceMatrix * vec4(transformed, 1.0)).xyz;`;
const FRAG_HEAD = `
uniform vec3 uCore; uniform float uPower; uniform float uTime; uniform float uSweep; uniform float uSpill;
varying vec3 vCube; varying vec3 vLocal; varying vec3 vFace; varying vec3 vSize; flat varying float vSeed;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float within(float d, float w) { float f = fwidth(d) * 0.75; return 1.0 - smoothstep(w - f, w + f, d); }`;
/* light on the metal: what leaks up the seams from the core, and the small lamps and grooves cut into some faces */
const FRAG_LIGHT = `
{
  vec3 af = abs(vFace);
  vec2 p = af.x > af.y && af.x > af.z ? vLocal.zy : af.y > af.z ? vLocal.xz : vLocal.xy;
  vec2 s = af.x > af.y && af.x > af.z ? vSize.zy : af.y > af.z ? vSize.xz : vSize.xy;
  float flat_ = step(0.98, max(af.x, max(af.y, af.z)));
  float inner = max(abs(vCube.x), max(abs(vCube.y), abs(vCube.z)));
  float leak = smoothstep(${(HALF - 0.02).toFixed(2)}, ${(HALF - 0.75).toFixed(2)}, inner) * uSpill;
  totalEmissiveRadiance += uCore * leak * leak * 1.5 * uPower;
  float kind = hash(vSeed * 91.0);
  float lamp = 0.0;
  if (kind < 0.16) { // a slit along the longer side
    vec2 q = s.x >= s.y ? p : p.yx; vec2 e = s.x >= s.y ? s : s.yx;
    lamp = within(abs(q.y + e.y * 0.5 - 0.24), 0.035) * within(abs(q.x), e.x * 0.5 - 0.24);
    lamp *= 0.55 + 0.45 * step(fract(q.x * 0.35 - uTime * (0.16 + 0.2 * hash(vSeed)) + vSeed), 0.6);
  } else if (kind < 0.3) { // a row of status lamps
    vec2 q = p + s * 0.5 - vec2(0.26);
    float i = floor(q.x / 0.24);
    vec2 c = vec2(q.x - i * 0.24 - 0.12, q.y - 0.03);
    lamp = within(max(abs(c.x), abs(c.y)), 0.05) * step(0.0, i) * step(i, 1.5 + floor(s.x));
    lamp *= step(0.35, hash(i + vSeed * 40.0 + floor(uTime * (0.6 + vSeed) + i * 0.37)));
  } else if (kind < 0.52) { // cooling grooves
    float g = smoothstep(0.35, 0.5, abs(fract((s.x >= s.y ? p.x : p.y) * 3.5) - 0.5));
    float in_ = step(abs(p.x), s.x * 0.5 - 0.17) * step(abs(p.y), s.y * 0.5 - 0.17);
    outgoingDark = 1.0 - g * in_ * flat_ * 0.85;
  }
  totalEmissiveRadiance += uCore * lamp * flat_ * 2.4 * uPower;
  float band = 1.0 - smoothstep(0.0, 0.16, abs(vCube.y / ${(SIDE * 1.9).toFixed(1)} + 0.5 - uSweep));
  totalEmissiveRadiance += uCore * band * (0.14 + lamp * 3.0) * step(0.0, uSweep);
}`;

/* the core is a lattice of cells, so it still has a shape when the machine is open */
const CORE_VERT = `
varying vec3 vAt; varying vec3 vFace;
void main() { vFace = normal; vAt = position * vec3(length(modelMatrix[0]), length(modelMatrix[1]), length(modelMatrix[2])) / ${UNIT.toFixed(3)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CORE_FRAG = `
uniform vec3 uCore; uniform float uPower; uniform float uTime; varying vec3 vAt; varying vec3 vFace;
void main() {
  vec3 af = abs(vFace);
  vec2 p = (af.x > 0.5 ? vAt.zy : af.y > 0.5 ? vAt.xz : vAt.xy) * 1.5;
  vec2 cell = floor(p), g = abs(fract(p) - 0.5);
  float gap = smoothstep(0.36, 0.44, max(g.x, g.y));
  float live = 0.5 + 0.5 * sin(dot(cell, vec2(1.7, 2.9)) + uTime * 1.4);
  gl_FragColor = vec4(uCore * uPower * mix(0.5 + 0.6 * live, 0.16, gap), 1.0);
}`;

const FLOOR_FRAG = `
uniform vec3 uCore; uniform vec3 uLine; uniform float uPower; uniform float uShow; varying vec2 vAt;
void main() {
  vec2 g = abs(fract(vAt + 0.5) - 0.5) / fwidth(vAt);
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  float d = max(abs(vAt.x), abs(vAt.y)), r = length(vAt);
  float pool = exp(-max(d - ${HALF.toFixed(1)}, 0.0) * 0.75);
  float edge = exp(-max(d - ${HALF.toFixed(1)}, 0.0) * 5.0);
  vec3 c = uLine * line * exp(-r * 0.11) * 0.55 + uCore * uPower * (pool * (0.10 + line * 0.35) + edge * 0.5);
  gl_FragColor = vec4(c * uShow, 1.0);
}`;

export class CapsuleStage {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 80);
  private root = new THREE.Group(); // where the machine stands on screen
  private rig = new THREE.Group(); // turns it; inside, one unit is one cell
  private blocks = cut();
  private mesh: THREE.InstancedMesh;
  private metal: THREE.MeshStandardMaterial;
  private cores: THREE.Mesh[] = [];
  private coreMat: THREE.ShaderMaterial;
  private floors: THREE.Mesh[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private env: THREE.Texture;
  private light = { uCore: { value: new THREE.Color() }, uPower: { value: 1 }, uTime: { value: 0 }, uSweep: { value: -1 }, uSpill: { value: 1 } };
  private heats: THREE.Color[]; // a colour of light per model
  private alarm: THREE.Color;
  private now: Float32Array; // each block's position, eased towards where its scene wants it
  private turn: Float32Array; // how far it has tumbled
  private mode: Scene = "run";
  private slot: Slot = "hero";
  private since = 0;
  private time = 0;
  private cap = 0; // which model is in the core
  private swapped = false;
  private narrow = false;
  private pointer = { x: 0, y: 0 };
  private lean = { x: 0, y: 0 };
  private at = { x: 0, y: 0, s: 1 };
  private anchor = 0.25;
  private raf = 0;
  private last = 0;
  private still: boolean;

  constructor(private canvas: HTMLCanvasElement, opts: { still: boolean }) {
    this.still = opts.still;
    const css = getComputedStyle(canvas);
    const tone = (name: string, fallback: string) => new THREE.Color(css.getPropertyValue(name).trim() || fallback);
    const ground = tone("--ground", "#0a0a0c");
    this.heats = [tone("--glow", "#ff6420"), tone("--glow-2", "#ffe2c4").multiplyScalar(0.55), tone("--glow-3", "#a89c90").multiplyScalar(0.6)];
    this.alarm = tone("--metal", "#343947").multiplyScalar(0.6); // a killed process goes dark

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.scene.background = ground;
    this.camera.position.set(0, 0, 14);
    const small = window.innerWidth < 760 || canvas.clientWidth < 600;

    const pm = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.03).texture;
    room.dispose(); pm.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.2;
    const key = new THREE.DirectionalLight(tone("--key", "#dfe6ff"), 3.4);
    key.position.set(-5, 8, 6);
    const rim = new THREE.DirectionalLight(tone("--rim", "#9fb0ff"), 2.2);
    rim.position.set(7, 3, -5);
    this.scene.add(key, rim, this.root);
    this.root.add(this.rig);

    const box = new RoundedBoxGeometry(1, 1, 1, 1, 0.045);
    const n = this.blocks.length * COPIES;
    const size = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const b = this.blocks[i % this.blocks.length];
      size.set([b.size.x - 0.075, b.size.y - 0.075, b.size.z - 0.075], i * 3);
      seed[i] = b.seed;
    }
    box.setAttribute("aSize", new THREE.InstancedBufferAttribute(size, 3));
    box.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 1));
    this.metal = new THREE.MeshStandardMaterial({ color: tone("--metal", "#31343f"), metalness: 0.82, roughness: 0.42 });
    this.metal.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.light);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>${VERT_HEAD}`).replace("#include <begin_vertex>", VERT_BODY);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>${FRAG_HEAD}`)
        .replace("#include <emissivemap_fragment>", `float outgoingDark = 1.0;${FRAG_LIGHT}`)
        .replace("#include <opaque_fragment>", "outgoingLight = outgoingLight * outgoingDark;\n#include <opaque_fragment>");
    };
    this.mesh = new THREE.InstancedMesh(box, this.metal, n);
    this.mesh.frustumCulled = false;
    this.rig.add(this.mesh);

    const heart = new THREE.BoxGeometry(1, 1, 1);
    this.coreMat = new THREE.ShaderMaterial({ vertexShader: CORE_VERT, fragmentShader: CORE_FRAG, uniforms: this.light });
    const plane = new THREE.PlaneGeometry(64, 64).rotateX(-Math.PI / 2);
    this.geos.push(box, heart, plane);
    for (let i = 0; i < COPIES; i++) {
      const core = new THREE.Mesh(heart, this.coreMat);
      const floor = new THREE.Mesh(plane, new THREE.ShaderMaterial({
        vertexShader: "varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: FLOOR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uCore: this.light.uCore, uPower: this.light.uPower, uLine: { value: tone("--floor", "#3b4258") }, uShow: { value: i ? 0 : 1 } },
      }));
      this.cores.push(core); this.floors.push(floor);
      this.rig.add(core, floor);
    }

    this.now = new Float32Array(n * 3);
    this.turn = new Float32Array(n);
    const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.5, 0.75, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resize();
    this.place(1);
    this.arrange(1);
  }

  private broken() {
    // in the app it stays apart until the agent is really back
    return this.mode === "kill" && (this.slot === "panel" || this.since % 7 < 3);
  }

  /** Centre and scale of machine `c` in this scene, in cells. */
  private stand(c: number, out: { x: number; y: number; z: number; s: number }) {
    out.x = out.y = out.z = 0;
    out.s = c ? 0 : 1;
    if (this.mode === "fork") {
      out.s = 0.56;
      const at = this.narrow ? [[-3.6, 2.6], [3.6, 2.6], [0, -3.6]] : [[0, -5], [-3.4, 2.6], [3.6, 3]];
      out.x = at[c][0]; out.z = at[c][1];
      if (this.narrow) { out.x = [-3.1, 3.1, 0][c]; out.z = [-2.2, -2.2, 3.6][c]; }
      out.y = -HALF * (1 - out.s);
    }
    return out;
  }
  private spot = { x: 0, y: 0, z: 0, s: 1 };

  /** Ease every block towards where the scene wants it. `k` = 1 goes straight there. */
  private arrange(k: number) {
    const { blocks, mode, spot, now } = this;
    const broken = this.broken();
    const lid = mode === "switch" ? ease(this.since / 0.9) * (1 - ease((this.since - 1.9) / 0.9)) : 0;
    const trip = mode === "move" ? (this.since % 9) : 0;
    const q = this.q, m = this.m, p = this.p, s = this.s;
    for (let c = 0; c < COPIES; c++) {
      this.stand(c, spot);
      for (let j = 0; j < blocks.length; j++) {
        const b = blocks[j], i = c * blocks.length + j, o = i * 3;
        // at work, blocks slide out and back like pistons
        const beat = Math.sin(this.time * (0.35 + b.seed * 0.5) + b.seed * 40);
        const push = mode === "switch" || mode === "prove" ? 0 : Math.max(0, beat - 0.25) * (0.35 + b.seed * 0.75);
        let x = b.at.x + b.out.x * push, y = b.at.y + b.out.y * (b.out.y < 0 ? 0 : push), z = b.at.z + b.out.z * push;
        if (broken) { x += b.burst.x; y += Math.max(b.burst.y, -HALF - b.at.y + 0.4) ; z += b.burst.z; }
        if (mode === "switch" && b.at.y > 0.5) y += lid * 3.4;
        if (mode === "prove") y *= 1.75;
        if (mode === "move") {
          const go = trip < 4.5 ? ease((trip - 0.7 - b.order * 1.9) / 0.9) : 1 - ease((trip - 5.2 - (1 - b.order) * 1.9) / 0.9);
          x += (go * 2 - 1) * 5.6;
          y += Math.sin(go * Math.PI) * 2.6;
        }
        x = x * spot.s + spot.x; y = y * spot.s + spot.y; z = z * spot.s + spot.z;
        const rate = k === 1 ? 1 : 1 - Math.pow(1 - k, 0.55 + b.seed * 0.9);
        now[o] += (x - now[o]) * rate; now[o + 1] += (y - now[o + 1]) * rate; now[o + 2] += (z - now[o + 2]) * rate;
        this.turn[i] += ((broken ? 1 : 0) - this.turn[i]) * rate;
        this.grow[c] += (spot.s - this.grow[c]) * (j ? 0 : k);
        const w = this.turn[i];
        this.e.set(b.spin.x * w, b.spin.y * w, b.spin.z * w);
        m.compose(p.set(now[o], now[o + 1], now[o + 2]), q.setFromEuler(this.e), s.setScalar(Math.max(this.grow[c], 1e-4)));
        this.mesh.setMatrixAt(i, m);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;

    // the core, and the light it throws
    if (mode === "switch" && !this.swapped && this.since > 1.3) { this.cap++; this.swapped = true; }
    const hot = broken ? this.alarm : this.heats[this.cap % this.heats.length];
    this.light.uCore.value.lerp(hot, Math.min(1, k * 1.6));
    const flicker = this.still ? 1 : 0.94 + 0.06 * Math.sin(this.time * 2.1);
    const power = broken ? 0.35 : mode === "move" ? 0.9 : flicker;
    this.light.uPower.value += (power - this.light.uPower.value) * k;
    this.light.uTime.value = this.time;
    this.light.uSweep.value = mode === "prove" ? (this.still ? 0.6 : (this.since * 0.22) % 1.3 - 0.1) : -1;
    // the leak is measured from the whole cube's centre, so it only makes sense while the cube is whole
    const whole = mode === "run" || mode === "switch" || (mode === "kill" && !broken);
    this.light.uSpill.value += ((whole ? 1 : 0) - this.light.uSpill.value) * k;
    this.bloom.strength += ((lid > 0.05 ? 0.22 : 0.5) - this.bloom.strength) * k;
    this.cores.forEach((core, c) => {
      this.stand(c, spot);
      const tall = mode === "prove" ? 1.75 : 1;
      const w = (mode === "prove" ? 1.2 : mode === "move" ? 0 : broken ? 2.2 : SIDE - 1.5) * spot.s;
      const g = this.coreSize[c];
      g.x += (w - g.x) * k; g.y += ((mode === "prove" ? SIDE * tall : w) - g.y) * k;
      core.scale.set(Math.max(g.x, 1e-4), Math.max(g.y, 1e-4), Math.max(g.x, 1e-4));
      core.position.set(spot.x, spot.y, spot.z);
      core.visible = g.x > 0.02;
      const floor = this.floors[c], u = (floor.material as THREE.ShaderMaterial).uniforms;
      const low = mode === "prove" ? -HALF * 1.75 : -HALF;
      floor.position.set(spot.x, (floor.position.y || low) + (low - 0.12 - (floor.position.y || low)) * k, spot.z);
      floor.scale.setScalar(Math.max(spot.s, 0.01));
      u.uShow.value += ((spot.s ? (mode === "fork" && c ? 0.6 : mode === "move" ? 0.5 : 1) : 0) - u.uShow.value) * k;
      floor.visible = u.uShow.value > 0.01;
    });
  }
  private grow = [1, 0, 0];
  private coreSize = [0, 1, 2].map(() => ({ x: 0, y: 0 }));
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  /** Beside the text on wide screens, above it on narrow ones. */
  private place(k: number) {
    const viewH = 2 * 14 * Math.tan((13 * Math.PI) / 180), viewW = viewH * this.camera.aspect;
    const wide = this.mode === "move" ? 0.6 : this.mode === "prove" ? 0.66 : this.mode === "fork" ? 0.95 : this.mode === "kill" ? 0.82 : 1;
    const t = this.slot === "panel"
      ? { x: 0, y: 0, s: Math.min(1.3, viewW / 4.9) * wide }
      : this.narrow
      ? this.slot === "hero"
        ? { x: 0, y: (0.5 - this.anchor) * viewH, s: Math.min(0.5, viewW / 5.4) * wide }
        : { x: 0, y: viewH * 0.2, s: Math.min(0.95, viewW / 4.3) * wide }
      : this.slot === "hero"
        ? { x: viewW * 0.235, y: -0.1, s: Math.min(1.62, viewW / 6.6) * wide }
        : { x: viewW * 0.21, y: 0, s: Math.min(1.42, viewW / 7.4) * wide };
    this.at.x += (t.x - this.at.x) * k;
    this.at.y += (t.y - this.at.y) * k;
    this.at.s += (t.s - this.at.s) * k;
    this.lean.x += (this.pointer.x * 0.14 - this.lean.x) * Math.min(1, k);
    this.lean.y += (this.pointer.y * 0.06 - this.lean.y) * Math.min(1, k);
    this.root.position.set(this.at.x, this.at.y, 0);
    this.root.scale.setScalar(this.at.s * UNIT);
    const sway = this.still ? 0 : Math.sin(this.time * 0.22) * 0.12;
    this.rig.rotation.set(0.5 + this.lean.y, -0.66 + this.lean.x + sway, 0, "XYZ");
  }

  /** Show the light of the agent's current model without playing the swap. */
  setCap(i: number) {
    this.cap = i;
    if (this.still) this.settle();
  }

  set(mode: Scene, slot: Slot) {
    if (this.mode === "switch" && mode !== "switch" && !this.swapped) this.cap++;
    if (slot !== "panel" && mode !== "run" && mode !== "switch") this.cap = 0;
    this.slot = slot;
    this.mode = mode;
    this.since = 0;
    this.swapped = false;
    if (this.still) this.settle();
  }

  point(x: number, y: number) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  /** On phones the hero's machine stands above the headline: `y` is where, as a share of the screen. */
  beside(y: number) {
    this.anchor = y;
    if (this.still) this.settle();
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.narrow = w / h < 0.95;
    const ratio = Math.min(window.devicePixelRatio || 1, this.quality);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.still) this.settle();
  }

  /** Reduced motion: go straight to the scene's resting picture. */
  private settle() {
    this.since = this.mode === "kill" ? 1.5 : this.mode === "switch" ? 1.5 : this.mode === "move" ? 2.2 : 0;
    this.place(1);
    this.arrange(1);
    this.composer.render();
  }

  start() {
    if (this.still) return this.settle();
    if (this.raf) return;
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      this.watch(now - this.last);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.time += dt;
      this.since += dt;
      const k = 1 - Math.pow(0.9, dt * 60);
      this.place(k);
      this.arrange(k);
      this.composer.render();
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** On a device that can't keep up, draw fewer pixels, then do without the glow. */
  private watch(ms: number) {
    if (ms > 250) return; // the tab was asleep
    this.slow = this.slow * 0.97 + ms * 0.03;
    if (++this.frames < 90 || this.slow < 26) return;
    this.frames = 0;
    this.slow = 16;
    if (this.quality > 1) this.quality = 1;
    else if (this.bloom.enabled) this.bloom.enabled = false;
    else this.quality = 0.7;
    this.resize();
  }
  private quality = 1.6;
  private slow = 16;
  private frames = 0;

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  dispose() {
    this.stop();
    this.geos.forEach((g) => g.dispose());
    this.floors.forEach((f) => (f.material as THREE.Material).dispose());
    this.metal.dispose();
    this.coreMat.dispose();
    this.mesh.dispose();
    this.env.dispose();
    this.bloom.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
