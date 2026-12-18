import * as THREE from "three";

/**
 * The Agent Capsule, drawn as a computing container, shared with capsoryn-site (lib/stage.ts there) plus a
 * "panel" slot. The blue body is the agent's work. The module slotted into its edge
 * is the model, and slides out when the model is switched. Each bead stands for a piece of state.
 * Every scene only sets targets; springs carry the beads there.
 */
export type Scene = "run" | "kill" | "switch" | "move" | "fork" | "prove";

const H = 1.2; // half the container's side
const MODULE = 0.98; // side of the model module's square end
const GAP = 0.05;
const TURN = new THREE.Euler(0.6, -0.72, 0);
const BODY = new THREE.Color("#2f57ff");
const CAPS = ["#ffc42e", "#eef1f6", "#b39bff"].map((c) => new THREE.Color(c));
const ALARM = new THREE.Color("#ff4b33");

const SHELL_VERT = /* glsl */ `
  varying vec3 vN; varying vec3 vP; varying float vE;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalMatrix * normal; vP = mv.xyz;
    vec3 f = abs(normal); vE = 1.0 - max(f.x, max(f.y, f.z)); // 0 on a face, more on a rounded edge
    gl_Position = projectionMatrix * mv;
  }`;

// Glass: clear face-on, coloured at the rounded edges, reflecting two soft studio lights.
const SHELL_FRAG = /* glsl */ `
  uniform vec3 uTint; uniform float uOpacity; uniform float uBack;
  varying vec3 vN; varying vec3 vP; varying float vE;
  float panel(vec3 r, vec3 at, float w) {
    return smoothstep(1.0 - w, 1.0, dot(r, normalize(at)));
  }
  void main() {
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(-vP);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 1.6);
    vec3 r = reflect(-v, n);
    float hot = panel(r, vec3(-0.25, 0.95, 0.3), 0.09) + 0.5 * panel(r, vec3(-0.9, 0.35, 0.35), 0.08)
      + 0.3 * panel(r, vec3(0.8, -0.2, 0.6), 0.16);
    float edge = smoothstep(0.03, 0.24, vE);
    float tone = 0.62 + 0.55 * max(n.y, 0.0) - 0.22 * n.x; // top light, left mid, right dark, as in the logo
    vec3 col = uTint * (tone + 0.35 * rim) + mix(uTint, vec3(1.0), 0.55) * edge * 0.6 + vec3(1.0) * hot * 0.45;
    float a = 0.2 + 0.16 * max(n.y, 0.0) + 0.3 * rim + 0.42 * edge + hot * 0.4;
    if (uBack > 0.5) { col = uTint * (0.15 + 0.35 * rim + 0.3 * edge); a = 0.4 + 0.25 * rim; }
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOpacity);
    #include <colorspace_fragment>
  }`;

const BEAD_VERT = /* glsl */ `
  attribute float aOrder;
  varying vec3 vN; varying vec3 vP; varying vec3 vC; varying float vOrder; varying vec3 vW;
  void main() {
    vec4 local = instanceMatrix * vec4(position, 1.0);
    vec4 mv = modelViewMatrix * local;
    vN = normalMatrix * mat3(instanceMatrix) * normal;
    vP = mv.xyz; vC = instanceColor; vOrder = aOrder; vW = local.xyz;
    gl_Position = projectionMatrix * mv;
  }`;

const BEAD_FRAG = /* glsl */ `
  uniform float uPulse; uniform float uSweep; uniform float uAlarm; uniform vec3 uAlarmColor;
  varying vec3 vN; varying vec3 vP; varying vec3 vC; varying float vOrder; varying vec3 vW;
  void main() {
    vec3 n = normalize(vN); vec3 v = normalize(-vP);
    float key = clamp(dot(n, normalize(vec3(-0.35, 0.85, 0.55))) * 0.6 + 0.4, 0.0, 1.0);
    float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
    vec3 h = normalize(normalize(vec3(-0.35, 0.85, 0.55)) + v);
    float spec = pow(clamp(dot(n, h), 0.0, 1.0), 48.0);
    float lum = dot(vC, vec3(0.3, 0.6, 0.1));
    vec3 base = mix(vC, uAlarmColor * (0.35 + lum * 0.9), uAlarm * 0.9);
    vec3 col = base * (0.16 + 1.05 * key * key) + base * rim * 0.5 + spec * 0.55;
    float ring = exp(-pow((vW.y - uPulse) * 3.2, 2.0));
    float lit = exp(-pow((vOrder - uSweep) * 22.0, 2.0)) * step(0.0, uSweep);
    col += (vC * 0.9 + 0.35) * ring * 0.55 + vec3(1.0, 0.86, 0.45) * lit * 1.4;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * A block with rounded edges: the outline `core` (counter-clockwise, in x and y) runs from -depth to
 * +depth along z, and everything is then grown outwards by `r`.
 */
function block(core: [number, number][], depth: number, r: number) {
  const m = core.length, ARC = 7;
  const normal = (i: number) => {
    const [ax, ay] = core[i % m], [bx, by] = core[(i + 1) % m];
    const d = Math.hypot(bx - ax, by - ay);
    return Math.atan2(-(bx - ax) / d, (by - ay) / d);
  };
  const rim: [number, number, number][] = []; // point on the outline, and the way it faces
  core.forEach(([x, y], i) => {
    const from = normal(i + m - 1);
    let turn = normal(i) - from;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    const steps = turn > 0 ? ARC : 1; // inner corners stay sharp
    for (let k = 0; k <= steps; k++) rim.push([x, y, from + (turn * k) / steps]);
  });
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const rows: [number, number][] = []; // z of the core, and tilt towards the end
  for (let k = 0; k <= ARC; k++) rows.push([-depth, (k / ARC - 1) * (Math.PI / 2)]);
  for (let k = 0; k <= ARC; k++) rows.push([depth, (k / ARC) * (Math.PI / 2)]);
  for (const [z, tilt] of rows)
    for (const [x, y, a] of rim) {
      const n = [Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt)];
      pos.push(x + n[0] * r, y + n[1] * r, z + n[2] * r);
      nor.push(...n);
    }
  const w = rim.length;
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < w; i++) {
      const a = j * w + i, b = j * w + ((i + 1) % w);
      idx.push(a, b, b + w, a, b + w, a + w);
    }
  const faces = THREE.ShapeUtils.triangulateShape(core.map(([x, y]) => new THREE.Vector2(x, y)), []);
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (const [x, y] of core) {
      pos.push(x, y, side * (depth + r));
      nor.push(0, 0, side);
    }
    for (const [a, b, c] of faces) idx.push(base + a, base + (side > 0 ? b : c), base + (side > 0 ? c : b));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** The container, with room along one edge, and the module that fills it. */
function shellGeometries() {
  const r = 0.15, o = H - r, inner = H - MODULE - GAP - r;
  const s = 0.12, lo = H - MODULE + s, hi = H - s;
  return {
    body: block([[-o, -o], [o, -o], [o, inner], [inner, inner], [inner, o], [-o, o]], o, r),
    cap: block([[lo, lo], [hi, lo], [hi, hi], [lo, hi]], H - s, s),
  };
}

/** A window: a rounded outline with a title bar. */
function machineOutline(w: number, h: number, r: number) {
  const ring: THREE.Vector3[] = [];
  const corners: [number, number, number][] = [[w - r, h - r, 0], [-w + r, h - r, 1], [-w + r, -h + r, 2], [w - r, -h + r, 3]];
  for (const [cx, cy, q] of corners)
    for (let i = 0; i <= 8; i++) {
      const a = (q + i / 8) * (Math.PI / 2);
      ring.push(new THREE.Vector3(cx + r * Math.cos(a), cy + r * Math.sin(a), 0));
    }
  const pts = ring.flatMap((p, i) => [p, ring[(i + 1) % ring.length]]);
  pts.push(new THREE.Vector3(-w, h - 0.26, 0), new THREE.Vector3(w, h - 0.26, 0));
  return new THREE.BufferGeometry().setFromPoints(pts);
}

const MACHINE_Y = 1.16;
const MOVE = 0.4;
const FORK = 0.46;
const FORKS = [[0, 1.02], [-1.12, -0.72], [1.12, -0.72]]; // where the three branches stand

class Shell {
  group = new THREE.Group();
  body = new THREE.Group();
  cap = new THREE.Group();
  tintCap = CAPS[0].clone();
  private mats: THREE.ShaderMaterial[] = [];
  constructor(geo: ReturnType<typeof shellGeometries>) {
    const make = (g: THREE.BufferGeometry, tint: THREE.Color, into: THREE.Group) => {
      for (const back of [true, false]) {
        const m = new THREE.ShaderMaterial({
          vertexShader: SHELL_VERT,
          fragmentShader: SHELL_FRAG,
          uniforms: { uTint: { value: tint }, uOpacity: { value: 1 }, uBack: { value: back ? 1 : 0 } },
          transparent: true,
          depthWrite: false,
          side: back ? THREE.BackSide : THREE.FrontSide,
        });
        const mesh = new THREE.Mesh(g, m);
        mesh.renderOrder = back ? 1 : 3;
        this.mats.push(m);
        into.add(mesh);
      }
    };
    make(geo.body, BODY.clone(), this.body);
    make(geo.cap, this.tintCap, this.cap);
    this.group.add(this.body, this.cap);
  }
  opacity(body: number, cap = body) {
    this.mats.forEach((m, i) => (m.uniforms.uOpacity.value = i < 2 ? body : cap));
    this.group.visible = body > 0.01 || cap > 0.01;
  }
  dispose() {
    this.mats.forEach((m) => m.dispose());
  }
}

/** Deterministic, so it looks the same on every visit. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

export class CapsuleStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  private root = new THREE.Group();
  private rig = new THREE.Group(); // turns the container; positions on screen are undone inside it
  private spots = FORKS.map(() => new THREE.Vector3());
  private spot = new THREE.Vector3();
  private unturn = new THREE.Quaternion();
  private shells: Shell[] = [];
  private frames: THREE.LineSegments[] = [];
  private beads: THREE.InstancedMesh;
  private beadMat: THREE.ShaderMaterial;
  private geos: THREE.BufferGeometry[] = [];
  private n: number;
  private pos: Float32Array;
  private vel: Float32Array;
  private home: Float32Array; // where each bead rests in the container
  private pull: Float32Array; // how stiff its spring is
  private burst: Float32Array;
  private mode: Scene = "run";
  
  private since = 0;
  private time = 0;
  private capIndex = 0;
  private swapped = false;
  private pointer = { x: 0, y: 0 };
  private lean = { x: 0, y: 0 };
  private at = { x: 0, y: 0, s: 1, tilt: -0.5 };
  private raf = 0;
  private last = 0;
  private dummy = new THREE.Matrix4();
  private still: boolean;

  constructor(private canvas: HTMLCanvasElement, opts: { still: boolean }) {
    this.still = opts.still;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x000000, 0);
    this.camera.position.z = 12;
    this.scene.add(this.root);
    this.root.add(this.rig);
    const small = true; // a panel, not a full page
    this.n = small ? 560 : 1050;
    const beadR = small ? 0.115 : 0.095;

    const geo = shellGeometries();
    this.geos.push(geo.body, geo.cap);
    for (let i = 0; i < 3; i++) {
      const s = new Shell(geo);
      s.tintCap.copy(CAPS[i]);
      this.shells.push(s);
      this.rig.add(s.group);
    }

    const box = machineOutline(2.1, 1.0, 0.16);
    this.geos.push(box);
    for (let i = 0; i < 2; i++) {
      const f = new THREE.LineSegments(box, new THREE.LineBasicMaterial({ color: 0x8f96a6, transparent: true, opacity: 0 }));
      this.frames.push(f);
      this.scene.add(f);
    }

    const bead = new THREE.IcosahedronGeometry(1, small ? 1 : 2);
    this.geos.push(bead);
    this.beadMat = new THREE.ShaderMaterial({
      vertexShader: BEAD_VERT,
      fragmentShader: BEAD_FRAG,
      uniforms: {
        uPulse: { value: -9 }, uSweep: { value: -1 }, uAlarm: { value: 0 }, uAlarmColor: { value: ALARM },
      },
    });
    this.beads = new THREE.InstancedMesh(bead, this.beadMat, this.n);
    this.beads.frustumCulled = false;
    this.beads.renderOrder = 2;
    this.pos = new Float32Array(this.n * 3);
    this.vel = new Float32Array(this.n * 3);
    this.home = new Float32Array(this.n * 3);
    this.pull = new Float32Array(this.n);
    this.burst = new Float32Array(this.n * 3);
    const size = new Float32Array(this.n);
    this.fill(beadR, size);
    bead.setAttribute("aOrder", new THREE.InstancedBufferAttribute(Float32Array.from({ length: this.n }, (_, i) => i / this.n), 1));
    this.sizes = size;
    this.rig.add(this.beads);
    this.resize();
    this.place(1);
    for (let i = 0; i < this.n; i++) this.target(i, this.pos, i * 3);
    this.write();
  }
  private sizes: Float32Array;

  /** Pack beads into the container: random points, then push overlapping neighbours apart. */
  private fill(beadR: number, size: Float32Array) {
    const r = rng(7);
    const wall = H - beadR - 0.05;
    const p: number[][] = [];
    const inside = (q: number[]) => {
      for (let a = 0; a < 3; a++) q[a] = clamp(q[a], -wall, wall);
    };
    for (let i = 0; i < this.n; i++) {
      p.push([(r() * 2 - 1) * wall, (r() * 2 - 1) * wall, (r() * 2 - 1) * wall]);
      size[i] = beadR * (0.74 + r() * 0.36);
    }
    const cell = beadR * 2.1;
    for (let pass = 0; pass < 16; pass++) {
      const grid = new Map<string, number[]>();
      const key = (q: number[], a = 0, b = 0, c = 0) =>
        `${Math.floor(q[0] / cell) + a},${Math.floor(q[1] / cell) + b},${Math.floor(q[2] / cell) + c}`;
      p.forEach((q, i) => {
        const k = key(q);
        const at = grid.get(k);
        if (at) at.push(i);
        else grid.set(k, [i]);
      });
      p.forEach((q, i) => {
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++)
          for (const j of grid.get(key(q, a, b, c)) ?? []) {
            if (j <= i) continue;
            const o = p[j];
            const dx = o[0] - q[0], dy = o[1] - q[1], dz = o[2] - q[2];
            const d = Math.hypot(dx, dy, dz) || 1e-4;
            const gap = size[i] + size[j] - d;
            if (gap > 0) {
              const k = (gap / d) * 0.5;
              q[0] -= dx * k; q[1] -= dy * k; q[2] -= dz * k;
              o[0] += dx * k; o[1] += dy * k; o[2] += dz * k;
            }
          }
        inside(q);
      });
    }
    p.sort((a, b) => a[1] - b[1]); // order from the bottom up becomes order in the chain
    const color = new THREE.Color();
    const palette = ["#f4f2ea", "#f4f2ea", "#f4f2ea", "#6f8cff", "#3f66ff", "#ffcf4d", "#c9d3ee"].map((c) => new THREE.Color(c));
    p.forEach((q, i) => {
      this.home.set(q, i * 3);
      this.pull[i] = 0.02 + r() * 0.045;
      const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), m = 0.35 + r() * 1.25;
      this.burst.set([u * m * 1.2, s * Math.cos(a) * m * 1.25, s * Math.sin(a) * m], i * 3);
      color.copy(palette[Math.floor(r() * palette.length)]);
      this.beads.setColorAt(i, color);
    });
  }

  /** Where bead i belongs right now, in the container's own space. */
  private target(i: number, out: Float32Array, o: number) {
    let x = this.home[i * 3], y = this.home[i * 3 + 1], z = this.home[i * 3 + 2];
    // the beads travel round in square rings, from the body through the model and back
    const ring = Math.max(Math.abs(x), Math.abs(y));
    if (ring > 0.01) {
      let t = y === -ring ? x / ring + 1 : x === ring ? y / ring + 3 : y === ring ? 5 - x / ring : 7 - y / ring;
      t = (t + (this.time * 0.16) / Math.max(0.35, ring)) % 8;
      const k = (t % 2) - 1;
      [x, y] = t < 2 ? [k, -1] : t < 4 ? [1, k] : t < 6 ? [-k, 1] : [-1, -k];
      x *= ring; y *= ring;
    }
    z += Math.sin(this.time * 0.8 + i) * 0.02;
    if (this.mode === "kill" && this.broken()) {
      x += this.burst[i * 3] * 0.8 + Math.sign(x) * 0.4;
      y += this.burst[i * 3 + 1] * 0.75 + Math.sign(y) * 0.25;
      z += this.burst[i * 3 + 2] * 0.8;
    } else if (this.mode === "fork") {
      const s = this.spots[i % 3];
      x = x * FORK + s.x; y = y * FORK + s.y; z = z * FORK + s.z;
    } else if (this.mode === "move") {
      x = x * MOVE + this.spot.x; y = y * MOVE + this.spot.y; z = z * MOVE + this.spot.z;
    } else if (this.mode === "prove") {
      // a chain of records wound round the container, corner by corner
      const u = i / this.n, b = u * Math.PI * 2 * 7 + this.time * 0.3;
      const c = Math.cos(b), s = Math.sin(b);
      const k = 1.5 / Math.pow(c ** 8 + s ** 8, 1 / 8);
      x = c * k; y = (u - 0.5) * 3; z = s * k;
    }
    out[o] = x; out[o + 1] = y; out[o + 2] = z;
  }

  private broken() {
    return true; // stays open until the agent is back
  }

  private travel() {
    const t = this.since % 6;
    const k = t < 3 ? ease((t - 1) / 1.1) : 1 - ease((t - 4) / 1.1);
    return (1 - k * 2) * MACHINE_Y - 0.13;
  }

  /** Colour the cap for the agent's current model without playing the swap. */
  setCap(i: number) {
    this.capIndex = i % CAPS.length;
    this.shells[0].tintCap.copy(CAPS[this.capIndex]);
    if (this.still) this.settle();
  }

  set(mode: Scene) {
    if (mode === "switch" && this.mode === "switch") this.finishSwap();
    this.mode = mode;
    this.since = 0;
    this.swapped = false;
    if (this.still) this.settle();
  }

  private finishSwap() {
    if (!this.swapped) this.capIndex = (this.capIndex + 1) % CAPS.length;
  }

  point(x: number, y: number) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.still) this.settle();
  }

  private place(k: number) {
    const viewW = 2 * 12 * Math.tan((15 * Math.PI) / 180) * this.camera.aspect;
    const flat = this.mode === "move" || this.mode === "fork";
    const t = {
      x: 0, y: 0, tilt: 0,
      s: Math.min(1.3, viewW / (flat ? 4.9 : 4.6)) * (this.mode === "kill" ? 0.72 : this.mode === "prove" ? 0.9 : 1),
    };
    this.at.x += (t.x - this.at.x) * k;
    this.at.y += (t.y - this.at.y) * k;
    this.at.s += (t.s - this.at.s) * k;
    this.at.tilt += (t.tilt - this.at.tilt) * k;
    this.lean.x += (this.pointer.x * 0.16 - this.lean.x) * Math.min(1, k * 1.2);
    this.lean.y += (this.pointer.y * 0.1 - this.lean.y) * Math.min(1, k * 1.2);
    this.root.position.set(this.at.x, this.at.y + (this.still ? 0 : Math.sin(this.time * 0.7) * 0.05), 0);
    this.root.scale.setScalar(this.at.s);
    this.root.rotation.set(0, 0, this.at.tilt);
    const sway = this.still ? 0 : Math.sin(this.time * 0.35) * 0.09;
    this.rig.rotation.set(TURN.x + this.lean.y, TURN.y + this.lean.x + sway, 0);
    this.unturn.copy(this.rig.quaternion).invert();
    this.spots.forEach((s, i) => s.set(FORKS[i][0], FORKS[i][1], 0).applyQuaternion(this.unturn));
    this.spot.set(0, this.mode === "move" ? this.travel() : 0, 0).applyQuaternion(this.unturn);
    this.frames.forEach((f, i) => {
      f.position.set(this.at.x, this.at.y + (i ? -MACHINE_Y : MACHINE_Y) * this.at.s, 0);
      f.scale.setScalar(this.at.s);
    });
  }

  private shellsTo(k: number) {
    const mix = (from: number, to: number) => from + (to - from) * k;
    const [a, b, c] = this.shells;
    const broken = this.mode === "kill" && this.broken();
    let capX = 0, capO = 1;
    if (this.mode === "switch") {
      const t = this.since;
      if (t < 1) { capX = ease(t / 0.9) * 2.5; capO = 1 - ease((t - 0.35) / 0.5); }
      else {
        if (!this.swapped) { this.finishSwap(); this.swapped = true; }
        capX = (1 - ease((t - 1.05) / 1)) * 2.5; capO = ease((t - 1.05) / 0.5);
      }
    }
    const shown = this.mode === "prove" ? 0.13 : 1;
    a.tintCap.lerp(this.mode === "fork" ? CAPS[0] : CAPS[this.capIndex], this.mode === "switch" && this.since < 1 ? 0 : Math.max(k, 0.2));
    const open = (part: THREE.Group, x: number, y: number, z: number, turn: number) => {
      part.position.set(mix(part.position.x, broken ? x : 0), mix(part.position.y, broken ? y : 0),
        mix(part.position.z, broken ? z : 0));
      part.rotation.z = mix(part.rotation.z, broken ? turn : 0);
    };
    open(a.body, -0.4, -0.35, 0, 0.12);
    open(a.cap, 0.75, 0.75, 0.2, -0.35);
    if (this.mode === "switch") a.cap.position.z = capX;
    this.fade = mix(this.fade, shown);
    a.opacity(this.fade, this.fade * capO);

    const fork = this.mode === "fork";
    this.split = mix(this.split, fork ? 1 : 0);
    this.shrink = mix(this.shrink, fork ? FORK : this.mode === "move" ? MOVE : 1);
    a.group.scale.setScalar(this.shrink);
    this.lift.lerp(this.home0.set(0, fork ? FORKS[0][1] : this.mode === "move" ? this.travel() : 0, 0), k);
    a.group.position.copy(this.lift).applyQuaternion(this.unturn);
    [b, c].forEach((s, i) => {
      s.group.scale.setScalar(FORK);
      s.group.position.copy(this.spots[i + 1]).multiplyScalar(this.split);
      s.opacity(this.split > 0.04 ? this.split : 0);
    });
    this.frames.forEach((f) => {
      const m = f.material as THREE.LineBasicMaterial;
      m.opacity = mix(m.opacity, this.mode === "move" ? 0.75 : 0);
      f.visible = m.opacity > 0.01;
    });
    const u = this.beadMat.uniforms;
    u.uAlarm.value = mix(u.uAlarm.value, broken ? 1 : 0);
    u.uPulse.value = this.mode === "run" && !this.still ? ((this.time * 1.3) % 8) - 2.5 : -9;
    u.uSweep.value = this.mode === "prove" ? (this.still ? 0.5 : (this.since * 0.28) % 1.25) : -1;
  }
  private lift = new THREE.Vector3();
  private home0 = new THREE.Vector3();
  private fade = 1;
  private split = 0;
  private shrink = 1;

  private step(dt: number) {
    this.time += dt;
    this.since += dt;
    const f = dt * 60;
    const tmp = this.tmp;
    for (let i = 0; i < this.n; i++) {
      this.target(i, tmp, 0);
      const k = this.pull[i] * f;
      const damp = Math.pow(0.84, f);
      for (let a = 0; a < 3; a++) {
        const j = i * 3 + a;
        this.vel[j] = (this.vel[j] + (tmp[a] - this.pos[j]) * k) * damp;
        this.pos[j] += this.vel[j] * f;
      }
    }
    const k = 1 - Math.pow(0.9, f);
    this.place(k);
    this.shellsTo(k);
    this.grow += ((this.mode === "fork" || this.mode === "move" ? 0.5 : this.mode === "prove" ? 0.72 : 1) - this.grow) * k;
  }
  private tmp = new Float32Array(3);
  private grow = 1;

  private write() {
    const m = this.dummy;
    for (let i = 0; i < this.n; i++) {
      const s = this.sizes[i] * this.grow;
      m.makeScale(s, s, s);
      m.setPosition(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      this.beads.setMatrixAt(i, m);
    }
    this.beads.instanceMatrix.needsUpdate = true;
  }

  /** Reduced motion: go straight to the scene's resting picture. */
  private settle() {
    this.since = this.mode === "kill" ? 1.5 : this.mode === "switch" ? 2.2 : this.mode === "move" ? 2.6 : 0;
    if (this.mode === "switch" && !this.swapped) { this.finishSwap(); this.swapped = true; }
    this.place(1);
    this.shellsTo(1);
    this.grow = this.mode === "fork" || this.mode === "move" ? 0.5 : this.mode === "prove" ? 0.72 : 1;
    for (let i = 0; i < this.n; i++) this.target(i, this.pos, i * 3);
    this.vel.fill(0);
    this.write();
    this.renderer.render(this.scene, this.camera);
  }

  start() {
    if (this.still) return this.settle();
    if (this.raf) return;
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      // two short steps keep the springs stable on slow screens
      this.step(dt / 2);
      this.step(dt / 2);
      this.write();
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  dispose() {
    this.stop();
    this.geos.forEach((g) => g.dispose());
    this.shells.forEach((s) => s.dispose());
    this.frames.forEach((f) => (f.material as THREE.Material).dispose());
    this.beadMat.dispose();
    this.beads.dispose();
    this.renderer.dispose();
  }
}
