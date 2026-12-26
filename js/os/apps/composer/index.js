// Circuit Studio: draw a circuit, watch the qubits respond, run it on emulated machines, take it away as code.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { clamp, damp, el, esc, lerp, phaseCss, phaseHex, ramp } from '../../../core/util.js';
import { barChart } from '../../../core/charts.js';
import { State, bits, rng, sampleCircuit } from '../../../quantum/sim.js';
import { IDEAL, loadBackends, noiseOf } from '../../../quantum/backends.js';
import { FAMILIES } from '../../../machines/index.js';
import {
  MAX_OPS, MAX_QUBITS, OPS, PHASE_OF, PRESETS, ROLES, blochs, distribution, findOp, fitTo, insertOp, isRandom, links, moveOp, op, opAt,
  preset, removeOp, setAngle, timeline, toColumns, top, wiresFrom,
} from './physics.js';
import {
  adopt, angleText, compile, dropFinalReadout, parseAngle, parseQasm, toCirq, toQasm, toQiskit, unroute,
} from './compile.js';

const PALETTE = [
  'h', 'x', 'y', 'z', 's', 'sdg', 't', 'tdg', 'sx', 'rx', 'ry', 'rz', 'p', 'cx', 'cz', 'cp', 'swap', 'rzz', 'rxx', 'ccx', 'measure', 'reset',
];
const KEYS = { h: 'h', x: 'x', y: 'y', z: 'z', s: 's', t: 't', c: 'cx', m: 'measure' };
const GOLD = 0xffc879;
const SHOTS = 1024;
const [COL, ROW, GUT, HEAD] = [52, 44, 44, 30]; // circuit grid, in pixels

const path = (d, w = 1.8) => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  undo: path('<path d="M4 8h8a4 4 0 0 1 0 8H8M4 8l3.500-3.500M4 8l3.500 3.500"/>'),
  redo: path('<path d="M16 8H8a4 4 0 0 0 0 8h4M16 8l-3.500-3.500M16 8l-3.500 3.500"/>'),
  clear: path('<path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.600L14 6"/>'),
  minus: path('<path d="M5 10h10"/>'),
  plus: path('<path d="M5 10h10M10 5v10"/>'),
  first: path('<path d="M5 5v10M15 5l-6 5 6 5z" fill="currentColor"/>'),
  back: path('<path d="M13 5l-6 5 6 5z" fill="currentColor"/>'),
  next: path('<path d="M7 5l6 5-6 5z" fill="currentColor"/>'),
  play: path('<path d="M6 4.500l9 5.500-9 5.500z" fill="currentColor"/>'),
  pause: path('<path d="M7 5v10M13 5v10" stroke-width="3"/>'),
  meter: '<svg viewBox="0 0 24 20" width="24" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"><path d="M4 15a8 8 0 0 1 16 0M12 15l5-8"/></svg>',
};
const title = (g) => ({ measure: 'Measure', reset: 'Reset' }[g] || OPS[g].label);
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, parent) => {
  const n = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  if (parent) parent.append(n);
  return n;
};
const percent = (p) => (p >= 0.9995 ? '100%' : p < 0.0005 ? '0%' : `${(p * 100).toFixed(p < 0.0995 ? 1 : 0)}%`);
const plural = (k, word) => `${k.toLocaleString('en-US')} ${word}${k === 1 ? '' : 's'}`;
const nextFrame = () => new Promise((r) => { requestAnimationFrame(r); });

// ---------------------------------------------------------------- 3D stage

/**
 * Where the orbs stand. A wide stage gets a shallow arc, so no orb hides another; a tall one gets a ring.
 * `half` is half the table's width and depth, and `square` is how boxy its outline is (2 = an ellipse).
 */
function arrange(n, wide) {
  if (n === 1) return { spots: [[0, 0]], half: [2.1, 2.1], square: 2 };
  if (n === 2) return { spots: [[-1.75, 0], [1.75, 0]], half: [3.5, 1.7], square: 2.6 };
  if (wide || n === 3) {
    const reach = ((n - 1) / 2) * (n < 5 ? 2.6 : 2.34);
    const bow = 0.8 + reach * 0.24;
    const spots = Array.from({ length: n }, (_, k) => {
      const x = (k / (n - 1)) * 2 - 1;
      return [x * reach, bow * (x * x - 0.5)];
    });
    return { spots, half: [reach + 1.5, bow / 2 + 1.45], square: 4 };
  }
  const [rx, rz] = [1.05 + n * 0.36, 0.95 + n * 0.23];
  const start = 1.5 * Math.PI - Math.PI / n; // symmetric about the front, with q0 at the front left
  const spots = Array.from({ length: n }, (_, k) => {
    const a = start - (k / n) * 2 * Math.PI;
    return [Math.cos(a) * rx, -Math.sin(a) * rz];
  });
  return { spots, half: [rx + 1.3, rz + 1.35], square: 2.3 };
}

const LINK_VERTEX = `
attribute vec3 aFrom; attribute vec3 aTo; attribute float aTwist; attribute float aK;
uniform float time; uniform vec3 bend; varying float vT; varying float vK; varying vec3 vN; varying vec3 vE; varying float vL;
vec3 along(float t, float len, vec3 side) {
  vec3 p = mix(aFrom, aTo, t);
  float open = sin(3.14159 * t);
  float a = aTwist + t * len * 1.7 - time * 0.8;
  p += bend * len * open / (1. + .04 * len);
  return p + (side * cos(a) + vec3(0., 1., 0.) * sin(a)) * open * (0.035 + 0.05 * aK);
}
void main() {
  float t = position.y;
  float len = distance(aFrom, aTo);
  vec3 side = normalize(cross(aTo - aFrom, vec3(0., 1., 0.)));
  vec3 c = along(t, len, side);
  vec3 d = normalize(along(t + .01, len, side) - along(t - .01, len, side));
  vec3 u = normalize(cross(d, vec3(.2, 1., .1)));
  vec3 n = u * position.x + cross(d, u) * position.z;
  vec4 p = modelViewMatrix * vec4(c + n * (aK > .002 ? .012 + .03 * aK : 0.), 1.);
  vT = t; vK = aK; vL = len; vN = normalize(normalMatrix * n); vE = normalize(-p.xyz);
  gl_Position = projectionMatrix * p;
}`;
const LINK_FRAGMENT = `
uniform float time; uniform vec3 c; varying float vT; varying float vK; varying vec3 vN; varying vec3 vE; varying float vL;
void main() {
  float f = abs(dot(normalize(vN), normalize(vE)));
  float ends = smoothstep(0., .1, vT) * smoothstep(1., .9, vT);
  float drift = .78 + .22 * sin(vT * vL * 5. - time * 1.6);
  float a = pow(f, 1.5) * ends * drift * sqrt(vK);
  gl_FragColor = vec4(mix(c, vec3(1., .96, .88), pow(f, 7.) * .7), a);
  #include <colorspace_fragment>
}`;
const RIM_VERTEX = `
varying vec3 vN; varying vec3 vE;
void main() {
  vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vE = normalize(-p.xyz);
  gl_Position = projectionMatrix * p;
}`;
const RIM_FRAGMENT = `
varying vec3 vN; varying vec3 vE;
void main() {
  float f = 1. - abs(dot(normalize(vN), normalize(vE)));
  float top = .55 + .45 * normalize(vN).y;
  gl_FragColor = vec4(vec3(.82, .88, 1.), pow(f, 3.2) * .55 * top);
  #include <colorspace_fragment>
}`;

/** One glass orb per qubit with its Bloch arrow, and a braid of light for every pair that shares information. */
function createStage(canvas, labelHost, clear, onFrame) {
  const kit = createKit('dark');
  const elevation = 0.46;
  let parts = null;
  const v = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const base = new THREE.Vector3();
  const size = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion().setFromAxisAngle(up, -0.52); // draw every x axis towards the viewer's right
  const white = new THREE.Color(0xf6f1e8);
  const tint = new THREE.Color();
  let speed = 9;

  const view = mountView(canvas, {
    tone: 'dark', fov: 26, position: [0, 4, 10], drag: true, shadows: false,
    update(s) {
      view.root.rotation.y += Math.sin(s.t * 0.2) * 0.1;
      onFrame(s.dt);
      if (parts) { compose(); step(s); }
    },
  });

  function build(n, wide) {
    if (parts) {
      view.root.remove(parts.group);
      parts.group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry && !o.isSprite) o.geometry.dispose();
        if (o.material && !o.material.userData.shared) o.material.dispose();
      });
    }
    const r = 1;
    const { spots, half, square } = arrange(n, wide);
    const place = spots.map(([x, z]) => ({ p: [x, 0, z], s: r }));
    const many = (geo, m, list = place) => { const o = kit.instances(geo, m, list); o.castShadow = false; o.frustumCulled = false; return o; };
    const shell = many(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshPhysicalMaterial({
      color: 0xc9d8f5, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false,
    }));
    const rim = many(new THREE.SphereGeometry(1, 40, 28), new THREE.ShaderMaterial({
      vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const hoop = (rx, ry) => new THREE.TorusGeometry(1, 0.0055, 6, 72).rotateX(rx).rotateY(ry - 0.52);
    const hoops = many(kit.mergeGeometries([hoop(Math.PI / 2, 0), hoop(0, 0), hoop(0, Math.PI / 2)]), new THREE.MeshBasicMaterial({
      color: 0xdfe6f5, transparent: true, opacity: 0.22, depthWrite: false,
    }));
    const poles = many(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.35 }), spots.flatMap(([x, z]) => [
      { p: [x, r, z], s: r, c: 0x5b8cff }, { p: [x, -r, z], s: r, c: 0xe8663d },
    ]));
    const cup = new THREE.LatheGeometry([[0.36, -1.16], [0.5, -1.16], [0.53, -1.13], [0.53, -1.07], [0.42, -0.955], [0.36, -0.96], [0.36, -1.16]]
      .map(([a, b]) => new THREE.Vector2(a, b)), 48);
    const cradles = many(cup, 'brass');
    const floor = -1.16 * r;
    /** Turn a round part of radius 1 into the table's outline. Distances in from the edge stay as drawn. */
    const boxy = (part) => {
      const pos = part.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const [x, z] = [pos.getX(i), pos.getZ(i)];
        const far = Math.hypot(x, z);
        if (far > 1e-6) {
          const k = 1 / ((Math.abs(x) / far) ** square + (Math.abs(z) / far) ** square) ** (1 / square) / far;
          pos.setX(i, x * k * (half[0] - 1 + far));
          pos.setZ(i, z * k * (half[1] - 1 + far));
        }
      }
      part.geometry.computeVertexNormals();
      return part;
    };
    const slab = boxy(kit.lathe([[0, 0], [0.985, 0], [1, -0.016], [1, -0.05], [0.985, -0.066], [0, -0.066]], kit.paint(0x4a3c30, { metalness: 0.15, roughness: 0.42 }), 160));
    slab.position.y = floor;
    const inlay = boxy(kit.mesh(new THREE.TorusGeometry(0.88, 0.012, 6, 200).rotateX(Math.PI / 2), 'brass'));
    inlay.position.y = floor + 0.002;
    const dot = kit.paint(0xf4efe6, { emissive: 0.32, roughness: 0.35 });
    const shafts = many(new THREE.CylinderGeometry(0.026, 0.026, 1, 16).translate(0, 0.5, 0), dot);
    const tips = many(new THREE.ConeGeometry(0.085, 0.22, 24).translate(0, -0.11, 0), dot);
    const pools = many(new THREE.CircleGeometry(1.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: kit.glow(0).material.map, color: GOLD, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    }), spots.map(([x, z]) => ({ p: [x, floor + 0.004, z], s: r, c: 0x000000 })));
    const cores = spots.map(([x, z]) => kit.at(kit.glow(GOLD, r * 1.7, 0), x, 0, z));
    const sparks = spots.map(() => kit.glow(0xffffff, r * 0.62, 0));

    const pairs = n * (n - 1) / 2;
    const strands = 3;
    const tube = new THREE.CylinderGeometry(1, 1, 1, 7, 36, true).translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = tube.index;
    geo.attributes.position = tube.attributes.position;
    const from = [];
    const to = [];
    const twist = [];
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        for (let k = 0; k < strands; k++) {
          from.push(spots[a][0], 0, spots[a][1]);
          to.push(spots[b][0], 0, spots[b][1]);
          twist.push((k / strands) * 2 * Math.PI + a);
        }
      }
    }
    const attr = (list, size) => new THREE.InstancedBufferAttribute(new Float32Array(list), size);
    geo.setAttribute('aFrom', attr(from, 3));
    geo.setAttribute('aTo', attr(to, 3));
    geo.setAttribute('aTwist', attr(twist, 1));
    const strength = attr(new Array(twist.length).fill(0), 1);
    geo.setAttribute('aK', strength);
    geo.instanceCount = twist.length;
    const braid = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, bend: { value: new THREE.Vector3(...(wide || n === 3 ? [0, -0.045, 0.14] : [0, 0.12, 0])) }, c: { value: new THREE.Color(GOLD) } },
      vertexShader: LINK_VERTEX, fragmentShader: LINK_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    braid.frustumCulled = false;
    braid.visible = pairs > 0;

    const group = kit.group(slab, inlay, cradles, pools, poles, hoops, shafts, tips, braid, rim, shell, ...cores, ...sparks);
    view.root.add(group);
    labelHost.replaceChildren(...spots.map((_, q) => el('div.cs-qubit', {}, el('b', {}, `q${q}`), el('span'))));
    const labels = [...labelHost.children].map((node) => ({ node, odds: node.lastChild, text: '' }));
    const now = parts;
    parts = {
      n, r, wide, spots, group, shafts, tips, pools, cores, sparks, braid, strength, strands, labels, moving: true,
      arrow: new Float32Array(n * 3), goal: new Float32Array(n * 3), link: new Float32Array(pairs), linkGoal: new Float32Array(pairs),
    };
    for (let q = 0; q < n; q++) { // orbs that were already here keep their arrows
      for (let k = 0; k < 3; k++) parts.arrow[q * 3 + k] = now && q < now.n ? now.arrow[q * 3 + k] : k === 2 ? 1 : 0;
    }
    parts.half = [half[0] * 1.09, half[1] * Math.sin(elevation) + 0.95];
    parts.framed = 0;
    view.target.set(0, -0.12, 0);
    view.invalidate();
  }

  /** Fit the table into the part of the stage that the text leaves free. */
  function compose() {
    const { w, h } = view.size;
    if (h && w / h > 1.7 !== parts.wide) build(parts.n, w / h > 1.7);
    const [top, bottom] = clear(parts.wide);
    if (!h || parts.framed === h * 1000 + top) return;
    parts.framed = h * 1000 + top;
    const slope = Math.tan((view.camera.fov / 2) * (Math.PI / 180));
    const d = (parts.half[1] / slope) * (h / Math.max(90, h - top - bottom)) + 1;
    view.camera.position.set(0, Math.sin(elevation) * d, Math.cos(elevation) * d);
    view.fit = parts.half[0] / (d * slope);
    view.shift = [0, -(top - bottom) / 2 / h];
  }

  function step({ t, dt }) {
    const { n, r, spots, arrow, goal, link, linkGoal, strength, strands } = parts;
    parts.braid.material.uniforms.time.value = t;
    if (!parts.moving) return;
    let far = 0;
    const ease = (now, want) => {
      const x = Math.abs(want - now) < 1e-4 ? want : damp(now, want, speed, dt);
      far = Math.max(far, Math.abs(want - x));
      return x;
    };
    for (let i = 0; i < arrow.length; i++) arrow[i] = ease(arrow[i], goal[i]);
    for (let i = 0; i < link.length; i++) {
      link[i] = ease(link[i], linkGoal[i]);
      for (let k = 0; k < strands; k++) strength.array[i * strands + k] = link[i];
    }
    strength.needsUpdate = true;
    for (let q = 0; q < n; q++) {
      v.set(arrow[q * 3], arrow[q * 3 + 2], -arrow[q * 3 + 1]).applyQuaternion(turn); // quantum (x, y, z) → scene (x, z, −y)
      const len = v.length();
      const flat = Math.hypot(arrow[q * 3], arrow[q * 3 + 1]);
      if (len > 1e-4) quat.setFromUnitVectors(up, v.multiplyScalar(1 / len)); else quat.identity();
      const shown = len < 0.03 ? 0 : r;
      const head = Math.min(1, len * 2.4);
      const [x, z] = spots[q];
      base.set(x, 0, z);
      v.multiplyScalar(len * r).add(base); // the arrow's tip
      parts.shafts.setMatrixAt(q, matrix.compose(base, quat, size.set(shown, Math.max(1e-4, len - 0.16 * head) * shown, shown)));
      parts.tips.setMatrixAt(q, matrix.compose(v, quat, size.setScalar(shown * head)));
      tint.setHex(phaseHex(Math.atan2(arrow[q * 3 + 1], arrow[q * 3])));
      parts.sparks[q].position.copy(v);
      parts.sparks[q].material.color.copy(white).lerp(tint, clamp(flat * 1.6));
      parts.sparks[q].material.opacity = clamp(len * 1.2) * 0.85;
      const mixed = clamp(1 - len);
      parts.cores[q].material.opacity = mixed * 0.75;
      parts.pools.setColorAt(q, tint.setHex(GOLD).multiplyScalar(mixed * 0.55));
    }
    parts.shafts.instanceMatrix.needsUpdate = true;
    parts.tips.instanceMatrix.needsUpdate = true;
    parts.pools.instanceColor.needsUpdate = true;
    parts.moving = far > 0.002;
  }

  view.afterDraw = () => {
    if (!parts) return;
    parts.spots.forEach(([x, z], q) => {
      const near = parts.wide || parts.n < 4 ? 0 : ramp(v.set(x, 0, z).applyMatrix4(view.root.matrixWorld).z, 0.9, 1.1); // names of front orbs go below, clear of the back row
      const p = view.project(v.set(x, parts.r * lerp(1.12, -1.2, near), z + parts.r * 0.62 * near).applyMatrix4(view.root.matrixWorld));
      parts.labels[q].node.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, ${((near - 1) * 100).toFixed(0)}%)`;
    });
  };

  return {
    view,
    get moving() { return Boolean(parts) && parts.moving; },
    /** Point the scene at a new state. A larger k follows faster. */
    show(n, vectors, pairs, k) {
      if (!parts || parts.n !== n) build(n, parts ? parts.wide : true);
      speed = k;
      vectors.forEach((b, q) => {
        parts.goal.set([b.x, b.y, b.z], q * 3);
        const text = n > 7 ? '' : `|1⟩ ${percent((1 - b.z) / 2)}`;
        if (parts.labels[q].text !== text) { parts.labels[q].text = text; parts.labels[q].odds.textContent = text; }
      });
      pairs.forEach(({ v: bitsShared }, i) => { parts.linkGoal[i] = bitsShared / 2; });
      parts.moving = true;
      view.invalidate();
    },
    touch(list) { parts.labels.forEach(({ node }, q) => node.classList.toggle('on', list.includes(q))); },
  };
}

// ---------------------------------------------------------------- Results

/** Bar chart that keeps round axis numbers: one chart per scale, made when first needed. */
function oddsChart(host) {
  const scales = [100, 60, 40, 20, 12, 8, 4, 2, 1, 0.4, 0.2];
  const made = new Map();
  let live = null;
  return (data) => {
    const high = Math.max(...data.map((d) => d.value), 0.1);
    const max = scales.filter((s) => s >= high - 1e-9).pop();
    if (!made.has(max)) {
      const box = el('div');
      host.append(box);
      made.set(max, { box, chart: barChart(box, { label: 'Chance of each readout', unit: '%', max, height: 168 }) });
    }
    if (live !== max) { made.forEach((m, k) => { m.box.hidden = k !== max; }); live = max; }
    made.get(max).chart.set(data);
  };
}

/** Every amplitude as a disc: area is probability, colour is phase. */
function discs(host) {
  const canvas = el('canvas', { role: 'img' });
  const tip = el('div.chart-tip', { hidden: true });
  host.append(canvas, tip);
  const g = canvas.getContext('2d');
  let s = null;
  let w = 0;
  const shape = () => { const cols = 1 << Math.ceil(s.n / 2); return { cols, rows: s.dim / cols }; };
  function draw() {
    if (!s || !host.clientWidth) return;
    w = host.clientWidth;
    const { cols, rows } = shape();
    const cell = Math.min(w / cols, 62);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [W, H] = [cell * cols, cell * rows];
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.cssText = `width:${W}px;height:${H}px`;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const p = s.probabilities();
    const high = Math.max(...p);
    const R = cell * 0.44;
    for (let i = 0; i < s.dim; i++) {
      const [x, y] = [(i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell];
      if (s.n < 8) {
        g.strokeStyle = '#ffffff24';
        g.beginPath();
        g.arc(x, y, R, 0, 7);
        g.stroke();
      }
      else { g.fillStyle = '#ffffff1c'; g.fillRect(x - 0.75, y - 0.75, 1.5, 1.5); }
      const k = Math.sqrt(p[i] / high) * R;
      if (p[i] < 1e-9 || k < 0.2) continue;
      const a = Math.atan2(s.im[i], s.re[i]);
      g.fillStyle = phaseCss(a, 0.72);
      g.beginPath();
      g.arc(x, y, k, 0, 7);
      g.fill();
      if (k > 9) { // a hand on the disc repeats the phase without colour
        g.strokeStyle = '#101114';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * k * 0.82, y - Math.sin(a) * k * 0.82);
        g.stroke();
        g.lineWidth = 1;
      }
    }
  }
  canvas.addEventListener('pointermove', (e) => {
    const { cols } = shape();
    const cell = canvas.clientWidth / cols;
    const [cx, cy] = [Math.floor(e.offsetX / cell), Math.floor(e.offsetY / cell)];
    const i = cy * cols + cx;
    if (cx < 0 || cx >= cols || i < 0 || i >= s.dim) return;
    const [re, im] = [s.re[i], s.im[i]];
    const p = re * re + im * im;
    tip.hidden = false;
    tip.innerHTML = `<b>${bits(i, s.n)}</b> ${percent(p)}<br>${re.toFixed(3)} ${im < 0 ? '−' : '+'} ${Math.abs(im).toFixed(3)}i${p > 1e-9 ? `<br>phase ${angleText(Math.atan2(im, re))}` : ''}`;
    tip.style.left = `${clamp((cx + 0.5) * cell - tip.offsetWidth / 2, 0, w - tip.offsetWidth)}px`;
    tip.style.top = `${cy * cell - tip.offsetHeight - 6}px`;
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  new ResizeObserver(draw).observe(host);
  return (state) => {
    s = state;
    canvas.setAttribute('aria-label', `Amplitudes. Largest: ${top(s.probabilities(), 3).map((x) => `${bits(x.i, s.n)} at ${percent(x.p)}`).join(', ')}`);
    draw();
  };
}

// ---------------------------------------------------------------- The app

export function mount(root, os, params = {}) {
  const S = {
    n: 1, cols: [], name: '', about: '', preset: '', sel: null, armed: null, pending: null, cursor: { c: 0, q: 0 }, pos: 0, playing: false,
    seed: 1, tab: 'results', lang: 'qasm', backend: IDEAL, backends: [IDEAL], undo: [], redo: [], merge: null, keys: false, job: 0, live: true,
  };
  let line = null; // the current timeline
  let state = null; // the state at the playhead
  const $ = (s) => root.querySelector(s);

  root.innerHTML = `
    <div class="app-layout">
      <div class="cs-main">
        <div class="app-stage cs-stage">
          <canvas aria-label="Your qubits as glass orbs. Drag, or use the arrow keys, to turn the table."></canvas>
          <div class="cs-labels" aria-hidden="true"></div>
          <div class="cs-top">
            <h2></h2>
            <label class="cs-pick"><span class="sr">Open an example circuit</span><select><option value="">Your circuit</option>${PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}</select></label>
            <p class="cs-about"></p>
            <p class="cs-key"><i aria-hidden="true"></i><span></span></p>
          </div>
        </div>
        <div class="cs-editor">
          <div class="cs-palette" role="toolbar" aria-label="Gates"></div>
          <div class="cs-bench">
            <div class="cs-tools">
              <div class="cs-set">
                <button class="cs-icon" data-do="undo" aria-label="Undo" title="Undo (Ctrl+Z)">${ICON.undo}</button>
                <button class="cs-icon" data-do="redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)">${ICON.redo}</button>
                <button class="cs-icon" data-do="clear" aria-label="Clear the circuit" title="Clear the circuit">${ICON.clear}</button>
              </div>
              <div class="cs-set" role="group" aria-label="Number of qubits">
                <button class="cs-icon" data-do="fewer" aria-label="Remove the last qubit" title="Remove the last qubit">${ICON.minus}</button>
                <output class="cs-count"></output>
                <button class="cs-icon" data-do="more" aria-label="Add a qubit" title="Add a qubit">${ICON.plus}</button>
              </div>
              <div class="cs-set cs-transport" role="group" aria-label="Step through the circuit">
                <span class="cs-step"></span>
                <button class="cs-icon" data-do="first" aria-label="Go to the start" title="Go to the start">${ICON.first}</button>
                <button class="cs-icon" data-do="back" aria-label="One step back" title="One step back ( [ )">${ICON.back}</button>
                <button class="btn primary cs-play" data-do="play"></button>
                <button class="cs-icon" data-do="next" aria-label="One step on" title="One step on ( ] )">${ICON.next}</button>
              </div>
            </div>
            <div class="cs-grid" role="application" aria-roledescription="circuit editor" tabindex="0" aria-describedby="cs-help"></div>
            <div class="cs-inspect"></div>
            <p class="sr" id="cs-help">Arrow keys move between wires and steps. Enter places the chosen gate or selects the one there. H, X, Y, Z, S, T, C and M place a gate at once. Shift with an arrow moves the selected gate. Delete removes it. Square brackets step through the circuit and P plays it.</p>
            <p class="sr cs-say" aria-live="polite"></p>
          </div>
        </div>
      </div>
      <aside class="app-side">
        <div class="seg" role="tablist" aria-label="About this circuit">
          ${[['results', 'Results'], ['machine', 'Machine'], ['code', 'Code']].map(([id, name]) => `<button role="tab" id="cs-tab-${id}" aria-controls="cs-${id}" data-tab="${id}">${name}</button>`).join('')}
        </div>
        <section id="cs-results" role="tabpanel" aria-labelledby="cs-tab-results">
          <div class="cs-block"><h3>What you would read</h3><p class="cs-note cs-odds-note"></p><button class="btn" data-do="roll" hidden>Run it again</button><div class="cs-odds"></div></div>
          <div class="cs-block"><h3>What is underneath</h3>
            <p class="cs-note">One disc per outcome. Bigger means more likely. Colour and hand show the phase, which decides what cancels next.</p>
            <div class="cs-discs chart"></div>
            <div class="cs-phase"><i aria-hidden="true" style="background:linear-gradient(90deg,${Array.from({ length: 13 }, (_, i) => phaseCss((i / 12) * 2 * Math.PI, 0.72)).join()})"></i><span>0</span><span>π/2</span><span>π</span><span>3π/2</span><span>2π</span></div>
          </div>
          <details class="truth"><summary>What’s real here</summary>
            <p>Every number comes from an exact simulation of your circuit, up to 10 qubits. During playback the arrows follow each gate part-way through, such as half of an H, so they turn along the true path.</p>
            <p>Each gold link is the mutual information of two qubits: how much the pair holds that neither qubit shows alone, from 0 to 2 bits. It is worked out for every pair. Links can also be ordinary correlation, and in a GHZ state each pair shows only 1 bit because the rest belongs to the whole group.</p>
            <p>The orbs, cradles and braided light are our picture. Real qubits are circuits, ions, atoms or photons.</p>
            <p>The machines are imitations. We fit your circuit to a published layout, then add random errors at the published rates. Real errors also drift, spread between neighbours and grow while qubits wait.</p>
            <p>GHZ states like the first example are a standard test of real machines. In 2025 an IBM team <a href="https://arxiv.org/abs/2510.09520" target="_blank" rel="noopener">linked 120 qubits in one</a>, with a fidelity of 0.56 after keeping only the 28% of runs that passed an error check. Each extra qubit doubles the memory this simulator needs, so most circuits of that size are far beyond it.</p>
          </details>
        </section>
        <section id="cs-machine" role="tabpanel" aria-labelledby="cs-tab-machine" hidden>
          <label class="cs-block"><h3>Run it on</h3><select class="cs-backend"></select></label>
          <div class="cs-fit"></div>
          <p class="cs-note cs-emulator"></p>
          <p class="cs-note">Routing follows the <a href="https://arxiv.org/abs/1809.02573" target="_blank" rel="noopener">SABRE method</a>. Published error rates set the noise.</p>
        </section>
        <section id="cs-code" role="tabpanel" aria-labelledby="cs-tab-code" hidden>
          <div class="cs-block"><h3>Take it with you</h3>
            <div class="seg" role="group" aria-label="Language">${[['qasm', 'OpenQASM'], ['qiskit', 'Qiskit'], ['cirq', 'Cirq']].map(([id, name]) => `<button data-lang="${id}">${name}</button>`).join('')}</div>
            <pre class="cs-source mono" tabindex="0" aria-label="Circuit as code"></pre>
            <button class="btn" data-do="copy">Copy code</button>
          </div>
          <form class="cs-block cs-import"><h3><label for="cs-paste">Bring one in</label></h3>
            <p class="cs-note">Paste OpenQASM 2 or 3 with up to ${MAX_QUBITS} qubits. Loops, conditions and custom gates are not read.</p>
            <textarea id="cs-paste" class="mono" rows="5" spellcheck="false" autocomplete="off" placeholder="qubit[2] q;&#10;h q[0];&#10;cx q[0], q[1];"></textarea>
            <p class="cs-error" role="alert"></p>
            <button class="btn" type="submit">Open circuit</button>
          </form>
        </section>
      </aside>
    </div>`;

  const grid = $('.cs-grid');
  const inspect = $('.cs-inspect');
  const say = (text) => { $('.cs-say').textContent = text; };
  const setOdds = oddsChart($('.cs-odds'));
  const setDiscs = discs($('.cs-discs'));
  const stage = createStage($('.cs-stage canvas'), $('.cs-labels'), (wide) => { // space taken by words above and below the table
    const low = wide ? $('.cs-key') : $('.cs-about');
    return [low.offsetTop + low.offsetHeight + 24, wide ? 8 : 50];
  }, frame);

  // -------------------------------------------------------------- Playhead and results

  const end = () => S.cols.length;
  const circuit = () => ({ n: S.n, cols: S.cols });
  let sinceChart = 0;
  let counted = false; // true when the odds come from random runs instead of being worked out

  function oddsNow() {
    counted = false;
    const upTo = S.cols.slice(0, Math.ceil(S.pos));
    if (!isRandom(upTo) || S.pos % 1) return state.probabilities();
    const part = { n: S.n, cols: upTo };
    const exact = distribution(part);
    if (exact) return exact;
    counted = true;
    const p = new Float64Array(1 << S.n);
    sampleCircuit({ n: S.n, ops: upTo.flat() }, { shots: 2048, trajectories: 512, rand: rng(3) }).forEach((k, i) => { p[i] = k / 2048; });
    return p;
  }

  function drawResults() {
    const p = oddsNow();
    const possible = p.reduce((k, x) => k + (x > 1e-6 ? 1 : 0), 0);
    const all = S.n <= 3 || (S.n === 4 && possible > 8);
    const shown = all ? Array.from(p, (x, i) => ({ i, p: x })) : top(p, 12).filter((x) => x.p > 1e-6).sort((a, b) => a.i - b.i);
    setOdds(shown.map((x) => ({ label: bits(x.i, S.n), value: x.p * 100 })));
    const parts = [possible === 1 ? 'Only one outcome can happen.' : `${possible.toLocaleString('en-US')} of ${p.length.toLocaleString('en-US')} outcomes can happen.`];
    if (counted) parts[0] = 'The readings inside this circuit can come out in too many ways to follow, so these odds are counted from 2,048 random runs.';
    if (!all && possible > shown.length) parts.push(`These are the ${shown.length} most likely.`);
    if (S.n > 1) parts.push('The last digit is q0.');
    const random = isRandom(S.cols);
    $('[data-do=roll]').hidden = !random;
    if (random) parts.push('This circuit measures part-way. The bars cover every run; the orbs and discs follow one.');
    $('.cs-odds-note').textContent = parts.join(' ');
    setDiscs(state);
  }

  function drawPosition() {
    const total = end();
    const done = S.pos >= total;
    $('.cs-step').textContent = !total ? '' : done ? `${plural(total, 'step')}` : S.pos === 0 ? 'Start' : `Step ${Math.ceil(S.pos)} of ${total}`;
    const play = $('.cs-play');
    const label = S.playing ? 'Pause' : 'Play';
    if (play.dataset.label !== label) { play.dataset.label = label; play.innerHTML = `${S.playing ? ICON.pause : ICON.play}<span>${label}</span>`; }
    play.disabled = !total;
    $('[data-do=first]').disabled = S.pos === 0;
    $('[data-do=back]').disabled = S.pos === 0;
    $('[data-do=next]').disabled = done;
    grid.querySelector('.cs-head')?.setAttribute('transform', `translate(${GUT + S.pos * COL} 0)`);
    grid.querySelectorAll('.cs-op').forEach((node) => node.classList.toggle('later', Number(node.dataset.c) >= S.pos));
    const now = S.pos % 1 ? S.cols[Math.floor(S.pos)].flatMap((o) => o.q) : [];
    stage.touch(now);
  }

  function drawKey(pairs) {
    const best = pairs.reduce((a, b) => (b.v > a.v + 1e-6 ? b : a), { v: 0 });
    const same = pairs.filter((x) => best.v - x.v < 1e-6).length;
    const text = S.n === 1 ? 'The arrow is the qubit’s state: up is |0⟩, down is |1⟩.'
      : best.v < 0.005 ? 'No links. Each qubit has a state of its own.'
        : same > 1 ? `${same === pairs.length ? 'Every pair shares' : `${same} pairs share`} ${best.v.toFixed(2)} of 2 bits.`
          : `Strongest link: q${best.a} and q${best.b} share ${best.v.toFixed(2)} of 2 bits.`;
    $('.cs-key span').textContent = text;
    $('.cs-key').classList.toggle('lit', S.n > 1 && best.v >= 0.005);
  }

  /** Show the state at the playhead. `rate` is how quickly the orbs catch up. */
  function show(rate = 9, charts = true) {
    state = line.at(S.pos);
    const b = blochs(state);
    const pairs = links(state, b);
    stage.show(S.n, b, pairs, rate);
    drawKey(pairs);
    drawPosition();
    if (charts) drawResults();
  }

  function follow() { // keep the playhead in sight
    const x = GUT + S.pos * COL;
    if (x < grid.scrollLeft + GUT) grid.scrollLeft = x - GUT;
    else if (x > grid.scrollLeft + grid.clientWidth - COL) grid.scrollLeft = x - grid.clientWidth + COL * 3;
  }

  function goTo(pos) {
    S.playing = false;
    S.pos = clamp(pos, 0, end());
    stage.view.essential = true;
    show();
    follow();
  }

  function play() {
    if (S.playing) { S.playing = false; stage.view.essential = false; drawPosition(); return; }
    if (document.documentElement.classList.contains('no-webgl')) { goTo(S.pos >= end() ? 0 : S.pos + 1); return; } // no frames to play in
    if (S.pos >= end()) S.pos = 0;
    S.playing = true;
    stage.view.essential = true;
    show(14);
  }

  let clock = 0; // time through the current step, 0 to 1
  function frame(dt) {
    if (S.playing) {
      const each = clamp(11 / end(), 0.4, 1.05); // seconds per step: long circuits play faster
      const c = Math.floor(S.pos);
      if (S.pos === c) clock = 0;
      clock += dt / each;
      sinceChart += dt;
      if (clock >= 1) { S.pos = c + 1; clock = 0; } else S.pos = c + clamp(ramp(clock, 0.04, 0.86), 1e-6, 1 - 1e-6);
      if (S.pos >= end()) S.playing = false;
      const chart = sinceChart > 0.07 || !S.playing;
      if (chart) sinceChart = 0;
      show(22, chart);
      follow();
    } else if (stage.view.essential && !stage.moving) stage.view.essential = false;
  }

  // -------------------------------------------------------------- Drawing the circuit

  const X = (c) => GUT + c * COL + COL / 2;
  const Y = (q) => HEAD + q * ROW + ROW / 2;
  const columnsShown = () => Math.max(end() + 1, Math.floor((grid.clientWidth - GUT - 6) / COL));

  function drawOp(o, c, layer) {
    const node = svg('g', { class: `cs-op${o.id === S.sel ? ' on' : ''}${o.q.length > 1 ? ' joined' : ''}`, 'data-c': c, 'data-g': o.g }, layer);
    const x = X(c);
    const box = (q, label, color) => {
      svg('rect', { x: x - 21, y: Y(q) - 18, width: 42, height: 36, rx: 9, class: 'box' }, node);
      const t = svg('text', { x, y: Y(q) + (o.p.length ? -1 : 5), class: 'name' }, node);
      t.textContent = label;
      if (color) t.style.fill = color;
      if (!o.p.length) return;
      const text = angleText(o.p[0]);
      svg('text', { x, y: Y(q) + 13, class: 'angle' }, node).textContent = text.length > 5 ? o.p[0].toFixed(1).replace('-', '−') : text;
    };
    const control = (q) => svg('circle', { cx: x, cy: Y(q), r: 7, class: 'dot' }, node);
    if (o.q.length > 1) svg('line', { x1: x, x2: x, y1: Y(Math.min(...o.q)), y2: Y(Math.max(...o.q)), class: 'bond' }, node);
    const phase = PHASE_OF[o.g] ?? (o.g === 'p' || o.g === 'cp' ? o.p[0] : null);
    if (o.g === 'cx' || o.g === 'ccx') {
      o.q.slice(0, -1).forEach(control);
      const y = Y(o.q.at(-1));
      svg('circle', { cx: x, cy: y, r: 15, class: 'flip' }, node);
      svg('path', { d: `M${x - 9} ${y}h18M${x} ${y - 9}v18`, class: 'plus' }, node);
    } else if (o.g === 'cz') o.q.forEach(control);
    else if (o.g === 'cp') { control(o.q[0]); box(o.q[1], 'P', phaseCss(phase, 0.78)); } else if (o.g === 'swap') {
      o.q.forEach((q) => { svg('circle', { cx: x, cy: Y(q), r: 13, class: 'halo' }, node); svg('path', { d: `M${x - 7} ${Y(q) - 7}l14 14M${x + 7} ${Y(q) - 7}l-14 14`, class: 'cross' }, node); });
    } else if (o.g === 'measure') {
      box(o.q[0], '');
      svg('path', { d: `M${x - 9} ${Y(o.q[0]) + 6}a9 9 0 0 1 18 0M${x} ${Y(o.q[0]) + 6}l6-10`, class: 'meter' }, node);
    } else o.q.forEach((q) => box(q, OPS[o.g].label, phase === null ? '' : phaseCss(phase, 0.78)));
    if (o.id === S.sel) {
      const y0 = Y(Math.min(...o.q)) - 21;
      svg('rect', { x: x - 24, y: y0, width: 48, height: Y(Math.max(...o.q)) + 21 - y0, rx: 12, class: 'ring' }, node);
    }
  }

  function drawGrid() {
    const cols = columnsShown();
    const [w, h] = [Math.max(grid.clientWidth, GUT + cols * COL + 6), HEAD + S.n * ROW + 4];
    const art = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}` });
    svg('rect', { x: 0, y: 0, width: w, height: HEAD, class: 'cs-rail' }, art);
    for (let c = 1; c <= end(); c++) svg('circle', { cx: GUT + c * COL, cy: HEAD / 2, r: 2.5, class: 'tick' }, art);
    for (let q = 0; q < S.n; q++) {
      svg('line', { x1: GUT - 8, x2: w - 6, y1: Y(q), y2: Y(q), class: 'wireline' }, art);
    }
    const spot = svg('g', { class: 'cs-spot' }, art);
    S.cols.forEach((col, c) => col.forEach((o) => drawOp(o, c, art)));
    if (S.pending) {
      S.pending.q.forEach((q) => svg('circle', { cx: X(S.pending.c), cy: Y(q), r: 9, class: 'pend' }, art));
    }
    const head = svg('g', { class: 'cs-head' }, art);
    svg('line', { x1: 0, x2: 0, y1: 16, y2: h, class: 'needle' }, head);
    svg('path', { d: 'M-8 4h16v9l-8 8-8-8z', class: 'grip' }, head);
    const [sx, sy] = [grid.scrollLeft, grid.scrollTop];
    const names = Array.from({ length: S.n }, (_, q) => el('span', {}, `q${q}`)); // stay put while the circuit scrolls
    grid.replaceChildren(el('div.cs-sheet', { style: `width:${w}px;height:${h}px`, 'aria-hidden': 'true' }, el('div.cs-names', {}, ...names), art));
    grid.scrollTo(sx, sy);
    drawSpot(spot);
    grid.setAttribute('aria-label', `Circuit with ${plural(S.n, 'qubit')} and ${plural(end(), 'step')}`);
  }

  /** The highlighted landing place: under the keyboard cursor, the pointer or a dragged gate. */
  function drawSpot(spot = grid.querySelector('.cs-spot'), hover = null) {
    if (!spot) return;
    spot.replaceChildren();
    const at = hover || (S.keys && grid.matches(':focus') ? { c: S.cursor.c, q: [S.cursor.q] } : null);
    if (!at) return;
    const [a, b] = [Math.min(...at.q), Math.max(...at.q)];
    const busy = hover && hover.g && (S.cols[at.c] || []).some((o) => o.id !== hover.id && Math.min(...o.q) <= b && Math.max(...o.q) >= a);
    if (busy) svg('path', { d: `M${GUT + at.c * COL} ${Y(a) - 20}V${Y(b) + 20}`, class: 'wedge' }, spot);
    else svg('rect', { x: X(at.c) - 23, y: Y(a) - 20, width: 46, height: Y(b) - Y(a) + 40, rx: 11, class: hover ? 'land' : 'cursor' }, spot);
  }

  // -------------------------------------------------------------- Inspector

  function wireSelect(o, k) {
    const role = ROLES[o.g]?.[k] || (o.g === 'cp' || o.g === 'cz' ? `Qubit ${'AB'[k]}` : o.q.length > 1 ? `Qubit ${'AB'[k]}` : 'Qubit');
    const pick = el('select', {
      'aria-label': role,
      onchange: (e) => {
        const q = [...o.q];
        const want = Number(e.target.value);
        if (q.includes(want)) q[q.indexOf(want)] = q[k]; // choosing a wire already in use swaps the two
        q[k] = want;
        edit('Moved', () => moveOp(S.cols, findOp(S.cols, o.id).c, { ...findOp(S.cols, o.id).op, q }));
      },
    }, ...Array.from({ length: S.n }, (_, q) => el('option', { value: q, selected: q === o.q[k] }, `q${q}`)));
    return el('label.cs-wire', {}, o.q.length > 1 ? el('span', {}, role) : null, pick);
  }

  function angleField(o) {
    const set = (a, merge) => edit('Changed angle', () => setAngle(S.cols, o.id, [a]), { merge, quiet: true });
    const text = el('input.cs-angle', {
      type: 'text', value: angleText(o.p[0]), 'aria-label': 'Angle, for example pi/4', autocomplete: 'off', spellcheck: 'false',
      onchange: () => {
        let a;
        try { a = parseAngle(text.value); } catch { text.setAttribute('aria-invalid', 'true'); say('That is not an angle. Try pi/4 or 1.57.'); return; }
        set(a);
        level(a);
      },
    });
    const slide = el('input', {
      type: 'range', min: -48, max: 48, step: 1, value: Math.round(o.p[0] / (Math.PI / 24)), 'aria-label': 'Angle',
      oninput: () => { const a = slide.value * (Math.PI / 24); level(a); set(a, `angle${o.id}`); },
      onchange: () => { S.merge = null; },
    });
    function level(a) { // keep the slider, the text and the spoken value on the same angle
      slide.value = Math.round(a / (Math.PI / 24));
      slide.setAttribute('aria-valuetext', angleText(a));
      text.value = angleText(a);
      text.removeAttribute('aria-invalid');
    }
    level(o.p[0]);
    return el('div.cs-turn', {}, slide, text);
  }

  function drawInspector() {
    const found = S.sel && findOp(S.cols, S.sel);
    inspect.replaceChildren();
    inspect.classList.toggle('open', Boolean(found));
    if (S.pending) {
      const roles = ROLES[S.pending.g];
      const k = S.pending.q.length;
      const ask = roles ? (roles[k] === 'Target' ? 'Now tap the wire it should flip.' : 'Now tap the second control.') : 'Now tap the other wire.';
      inspect.append(el('p', {}, el('b', {}, OPS[S.pending.g].label), ` starts on q${S.pending.q[0]}. ${ask}`), el('button.btn', { type: 'button', onclick: cancel }, 'Cancel'));
      say(ask);
    } else if (found) {
      const o = found.op;
      inspect.append(
        el('b', { title: OPS[o.g].about }, title(o.g)), ...o.q.map((_, k) => wireSelect(o, k)), o.p.length ? angleField(o) : el('p', {}, o.q.length < 3 ? OPS[o.g].about : ''),
        el('button.btn', { type: 'button', onclick: removeSelected }, 'Delete'),
      );
    } else if (S.armed) {
      inspect.append(el('p', {}, el('b', {}, title(S.armed)), ` ${OPS[S.armed].about}. Tap ${OPS[S.armed].q > 1 ? 'its first wire' : 'a wire'} to place it.`), el('button.btn', { type: 'button', onclick: cancel }, 'Done'));
    } else inspect.append(el('p', {}, S.hint || (end() ? 'Pick a gate and tap a wire, or drag it into place. Tap a placed gate to change it.' : 'Pick a gate on the left, then tap a wire. H is a good first move.')));
  }

  const hint = (text) => { S.hint = text; if (!S.armed && !S.pending && !S.sel) drawInspector(); };

  // -------------------------------------------------------------- Editing

  const snapshot = () => ({ n: S.n, cols: S.cols, name: S.name, about: S.about, preset: S.preset });

  function refresh({ keepInspector = false } = {}) {
    line = timeline(circuit(), S.seed);
    S.pos = clamp(S.pos, 0, end());
    if (S.sel && !findOp(S.cols, S.sel)) S.sel = null;
    $('.cs-top h2').textContent = S.name;
    $('.cs-about').textContent = S.about;
    $('.cs-pick select').value = S.preset;
    $('.cs-count').textContent = plural(S.n, 'qubit');
    $('[data-do=undo]').disabled = !S.undo.length;
    $('[data-do=redo]').disabled = !S.redo.length;
    $('[data-do=clear]').disabled = !end();
    $('[data-do=fewer]').disabled = S.n === 1;
    $('[data-do=more]').disabled = S.n === MAX_QUBITS;
    root.querySelectorAll('.cs-palette button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === S.armed)));
    drawGrid();
    if (!keepInspector) drawInspector();
    show();
    drawPanel();
  }

  /** Every change to the circuit goes through here, so all of them can be undone. */
  /** After a change, make sure its effect is on show: stay put only if the playhead is already past the change. */
  function settle(before, wasEnd) {
    const first = Array.from({ length: Math.max(before.length, end()) }, (_, c) => c)
      .find((c) => JSON.stringify(before[c]) !== JSON.stringify(S.cols[c]));
    if (wasEnd || S.playing || (first !== undefined && first >= S.pos - 1 + 1e-6)) S.pos = end();
    S.playing = false;
    stage.view.essential = true;
  }
  function edit(what, change, { merge = null, quiet = false } = {}) {
    const before = snapshot();
    const wasEnd = S.pos >= end();
    const cols = change();
    if (cols.flat().length > MAX_OPS) { say(`That is the limit of ${MAX_OPS} gates.`); os.notify(`Circuit Studio holds up to ${MAX_OPS} gates.`); return; }
    if (S.n === before.n && JSON.stringify(cols) === JSON.stringify(before.cols)) { refresh({ keepInspector: quiet }); return; } // nothing to undo
    if (!merge || S.merge !== merge) { S.undo.push(before); if (S.undo.length > 100) S.undo.shift(); }
    S.merge = merge;
    S.redo = [];
    S.cols = cols;
    if (S.preset && !quiet) Object.assign(S, { preset: '', name: 'Your circuit', about: 'Change anything. The orbs, the odds and the machine run follow every edit.' });
    settle(before.cols, wasEnd);
    refresh({ keepInspector: quiet });
    say(`${what}. ${plural(end(), 'step')}.`);
  }

  function travel(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    const before = S.cols;
    const wasEnd = S.pos >= end();
    Object.assign(S, from.pop(), { pending: null, merge: null });
    settle(before, wasEnd);
    refresh();
  }

  function put(g, c, q) {
    const o = op(g, q, OPS[g].p.map(() => Math.PI / 2));
    S.sel = o.id;
    S.cursor = { c: Math.min(c, end()), q: q[0] };
    edit(`Placed ${title(g)} on ${q.map((x) => `q${x}`).join(' and ')}`, () => insertOp(S.cols, c, o));
  }

  function resize(n) {
    const add = n - S.n;
    edit(add > 0 ? 'Added a qubit' : 'Removed the last qubit', () => { S.n = n; S.cursor.q = Math.min(S.cursor.q, n - 1); return fitTo(S.cols, n); });
  }

  function roomFor(g) { // a two-qubit gate on a one-qubit circuit brings its own wire
    while (S.n < OPS[g].q) resize(S.n + 1);
  }

  function arm(g) {
    S.armed = S.armed === g ? null : g;
    S.pending = null;
    S.sel = null;
    refreshChrome();
  }
  function cancel() {
    Object.assign(S, { armed: null, pending: null, sel: null });
    refreshChrome();
  }
  function refreshChrome() {
    root.querySelectorAll('.cs-palette button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === S.armed)));
    drawGrid();
    drawInspector();
    drawPosition();
  }
  function removeSelected() {
    const found = S.sel && findOp(S.cols, S.sel);
    if (!found) return;
    S.sel = null;
    edit(`Deleted ${title(found.op.g)}`, () => removeOp(S.cols, found.op.id));
    grid.focus({ preventScroll: true });
  }

  /** A tap or Enter on one cell. */
  function press(c, q) {
    S.cursor = { c, q };
    if (S.pending) {
      if (S.pending.q.includes(q)) return;
      S.pending.q.push(q);
      if (S.pending.q.length === OPS[S.pending.g].q) {
        const { g, c: at, q: wires } = S.pending;
        S.pending = null;
        put(g, at, wires);
      } else refreshChrome();
      return;
    }
    const there = opAt(S.cols, c, q);
    if (there) { S.sel = there.id; S.armed = null; refreshChrome(); say(`${title(there.g)} on ${there.q.map((x) => `q${x}`).join(' and ')} selected`); return; }
    if (!S.armed) { S.sel = null; refreshChrome(); return; }
    roomFor(S.armed);
    if (OPS[S.armed].q === 1) put(S.armed, c, [q]);
    else { S.sel = null; S.pending = { g: S.armed, c, q: [q] }; refreshChrome(); }
  }

  // -------------------------------------------------------------- Pointer: tap, drag in, drag around, scrub

  const ghost = el('div.cs-ghost', { hidden: true, 'aria-hidden': 'true' });
  root.append(ghost);
  let drag = null;

  function cell(e) {
    const r = grid.querySelector('svg').getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    const seen = grid.getBoundingClientRect();
    const inside = e.clientX > seen.left && e.clientX < seen.right && e.clientY > seen.top - 12 && e.clientY < seen.bottom + 12;
    return {
      x, inside, head: y < HEAD && y > -4, c: clamp(Math.floor((x - GUT) / COL), 0, end()), q: clamp(Math.floor((y - HEAD) / ROW), 0, S.n - 1),
    };
  }

  function dragTo(e) {
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.on = true;
      S.playing = false;
      ghost.hidden = false;
      ghost.textContent = OPS[drag.g].label;
      root.classList.add('cs-dragging');
    }
    const r = root.getBoundingClientRect();
    ghost.style.transform = `translate(${e.clientX - r.left + root.scrollLeft}px, ${e.clientY - r.top + root.scrollTop}px) translate(-50%, -50%)`;
    const at = cell(e);
    drag.at = at.inside ? at : null;
    ghost.classList.toggle('out', Boolean(drag.id) && !at.inside);
    if (!at.inside || S.n < OPS[drag.g].q) { drawSpot(undefined, null); return; }
    drag.q = drag.id ? shifted(at.q) : wiresFrom(drag.g, at.q, S.n);
    drawSpot(undefined, { ...at, q: drag.q, g: drag.g, id: drag.id });
  }
  /** Dragging one end of a joined gate moves that end; dropping it on the other end swaps them. */
  function shifted(q) {
    const wires = [...drag.wires];
    const k = wires.indexOf(q);
    if (k >= 0) wires[k] = wires[drag.k];
    wires[drag.k] = q;
    return wires;
  }
  function endDrag(done) {
    const d = drag;
    drag = null;
    ghost.hidden = true;
    root.classList.remove('cs-dragging');
    if (!d || !d.on) return false;
    if (!done) { drawSpot(); return true; }
    S.armed = null;
    S.pending = null;
    if (!d.id && d.at) {
      roomFor(d.g);
      put(d.g, d.at.c, wiresFrom(d.g, d.at.q, S.n));
    } else if (d.id && !d.at) {
      S.sel = d.id;
      removeSelected();
    } else if (d.id) {
      const from = findOp(S.cols, d.id);
      S.sel = d.id;
      edit(`Moved ${title(d.g)}`, () => moveOp(S.cols, d.at.c, { ...from.op, q: d.q }));
    } else refreshChrome();
    return true;
  }

  PALETTE.forEach((g) => {
    const phase = PHASE_OF[g];
    const chip = el(`button.cs-chip${OPS[g].q > 1 ? '.joins' : ''}`, {
      type: 'button', 'data-g': g, 'aria-pressed': 'false', 'aria-label': `${title(g)}. ${OPS[g].about}`,
      html: g === 'measure' ? `${ICON.meter}<span>Measure</span>` : `<span${phase && OPS[g].q === 1 ? ` style="color:${phaseCss(phase, 0.78)}"` : ''}>${OPS[g].label}</span>`,
      onpointerdown: (e) => { if (e.button === 0) { drag = { g, x: e.clientX, y: e.clientY }; chip.setPointerCapture(e.pointerId); } },
      onpointermove: (e) => { if (drag) dragTo(e); },
      onpointerup: () => { chip.dataset.dragged = endDrag(true) ? '1' : ''; },
      onpointercancel: () => endDrag(false),
      onclick: (e) => {
        if (chip.dataset.dragged) { chip.dataset.dragged = ''; return; }
        arm(g);
        if (e.detail === 0 && S.armed) { S.keys = true; grid.focus(); } // chosen from the keyboard: carry on in the grid
      },
      onpointerenter: () => hint(`${OPS[g].about}.`),
      onpointerleave: () => hint(''),
      onfocus: () => hint(`${OPS[g].about}.`),
      onblur: () => hint(''),
    });
    $('.cs-palette').append(chip);
  });

  const chips = [...root.querySelectorAll('.cs-palette button')]; // one tab stop, arrow keys inside
  chips.forEach((c, i) => { c.tabIndex = i ? -1 : 0; });
  $('.cs-palette').addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = chips[(chips.indexOf(document.activeElement) + by + chips.length) % chips.length];
    chips.forEach((c) => { c.tabIndex = c === next ? 0 : -1; });
    next.focus();
  });

  let scrub = false;
  grid.addEventListener('pointerdown', (e) => {
    S.keys = false;
    if (e.button !== 0) return;
    const at = cell(e);
    if (at.head) { scrub = true; grid.setPointerCapture(e.pointerId); goTo(Math.round((at.x - GUT) / COL)); return; }
    if (!at.inside || at.x > GUT + (end() + 1) * COL) return;
    const there = !S.pending && opAt(S.cols, at.c, at.q);
    if (!there) return;
    const k = there.q.reduce((best, q, i) => (Math.abs(q - at.q) < Math.abs(there.q[best] - at.q) ? i : best), 0);
    drag = { g: there.g, id: there.id, wires: there.q, k, x: e.clientX, y: e.clientY };
    grid.setPointerCapture(e.pointerId);
  });
  grid.addEventListener('pointermove', (e) => {
    if (scrub) { const pos = clamp((cell(e).x - GUT) / COL, 0, end()); S.playing = false; S.pos = Math.abs(pos - Math.round(pos)) < 0.12 ? Math.round(pos) : pos; stage.view.essential = true; show(18); return; }
    if (drag) { dragTo(e); return; }
    if (e.pointerType !== 'mouse') return;
    const at = cell(e);
    if (S.armed && !at.head && !opAt(S.cols, at.c, at.q)) drawSpot(undefined, { ...at, q: [at.q] });
    else drawSpot();
  });
  grid.addEventListener('pointerleave', () => { if (!drag) drawSpot(); });
  grid.addEventListener('pointerup', () => {
    if (scrub) { scrub = false; goTo(Math.round(S.pos)); grid.dataset.dragged = '1'; return; }
    grid.dataset.dragged = endDrag(true) ? '1' : '';
  });
  grid.addEventListener('pointercancel', () => { scrub = false; endDrag(false); });
  grid.addEventListener('click', (e) => {
    if (grid.dataset.dragged) { grid.dataset.dragged = ''; return; }
    const at = cell(e);
    if (!at.head) press(at.c, at.q);
  });

  // -------------------------------------------------------------- Keyboard

  function describe() {
    const o = opAt(S.cols, S.cursor.c, S.cursor.q);
    say(`q${S.cursor.q}, step ${S.cursor.c + 1}. ${o ? `${title(o.g)} on ${o.q.map((x) => `q${x}`).join(' and ')}` : 'Empty'}`);
  }
  function nudge(dc, dq) {
    const found = S.sel && findOp(S.cols, S.sel);
    if (!found) return;
    const q = found.op.q.map((x) => x + dq);
    const c = found.c + dc;
    if (c < 0 || q.some((x) => x < 0 || x >= S.n)) return;
    S.cursor = { c: Math.min(c, end()), q: q[0] };
    edit(`Moved ${title(found.op.g)}`, () => moveOp(S.cols, c, { ...found.op, q }));
  }
  grid.addEventListener('keydown', (e) => {
    S.keys = true;
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) return; // undo and redo are handled for the whole app
    if (move && e.shiftKey) nudge(...move);
    else if (move) {
      S.cursor = { c: clamp(S.cursor.c + move[0], 0, end()), q: clamp(S.cursor.q + move[1], 0, S.n - 1) };
      drawSpot();
      describe();
      const x = X(S.cursor.c);
      if (x - COL < grid.scrollLeft) grid.scrollLeft = x - COL * 2;
      else if (x + COL > grid.scrollLeft + grid.clientWidth) grid.scrollLeft = x + COL - grid.clientWidth;
    } else if (e.key === 'Enter' || e.key === ' ') press(S.cursor.c, S.cursor.q);
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      const o = opAt(S.cols, S.cursor.c, S.cursor.q);
      if (o) S.sel = o.id;
      removeSelected();
    } else if (key === '[') goTo(Math.ceil(S.pos) - 1);
    else if (key === ']') goTo(Math.floor(S.pos) + 1);
    else if (key === 'p') play();
    else if (e.key === 'Escape' && (S.armed || S.pending || S.sel)) { e.stopPropagation(); cancel(); } else if (KEYS[key]) {
      roomFor(KEYS[key]);
      put(KEYS[key], S.cursor.c, wiresFrom(KEYS[key], S.cursor.q, S.n));
      S.cursor.c = Math.min(S.cursor.c + 1, end()); // ready for the next one
      drawSpot();
    } else return;
    e.preventDefault();
  });
  grid.addEventListener('focus', () => { S.keys = S.keys || grid.matches(':focus-visible'); drawSpot(); });
  grid.addEventListener('blur', () => drawSpot());
  root.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.target.matches('input, textarea')) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) travel(S.undo, S.redo);
    else if (key === 'y' || (key === 'z' && e.shiftKey)) travel(S.redo, S.undo);
    else return;
    e.preventDefault();
  });

  // -------------------------------------------------------------- Machine

  const compiled = new Map();
  function fitted() {
    const key = S.backend.id;
    const hit = compiled.get(key);
    if (hit && hit.cols === S.cols && hit.n === S.n) return hit.result;
    const result = compile(circuit(), S.backend);
    compiled.set(key, { cols: S.cols, n: S.n, result });
    return result;
  }

  const time = (ns) => (ns >= 1e6 ? `${+(ns / 1e6).toPrecision(3)} ms` : ns >= 1000 ? `${+(ns / 1000).toPrecision(3)} µs` : `${Math.round(ns)} ns`);

  /** The patch of the machine's layout that the circuit landed on. Numbers are the circuit's qubits at the start. */
  function drawMap(r) {
    const { nodes, edges, complete } = r.map;
    const dense = S.backend.topology === 'zephyr'; // too many links to read, so show only the sites in use, in a ring
    const used = new Map(r.region.map((node, site) => [node, r.initial.indexOf(site)]));
    const sites = dense ? [...used.keys()] : nodes.map((_, i) => i);
    const at = new Map(sites.map((node, i) => {
      const a = (i / sites.length) * 2 * Math.PI - (sites.length === 2 ? Math.PI : Math.PI / 2);
      return [node, dense || complete ? [Math.cos(a), Math.sin(a)] : nodes[node]];
    }));
    const range = (axis) => { const v = [...at.values()].map((p) => p[axis]); return [Math.min(...v), Math.max(...v)]; };
    const [[x0, x1], [y0, y1]] = [range(0), range(1)];
    const W = 280;
    const k = Math.min((W - 34) / Math.max(0.01, x1 - x0), 140 / Math.max(0.01, y1 - y0), 66);
    const H = Math.round((y1 - y0) * k + 34);
    const spot = (node) => { const p = at.get(node); return [(W / 2 + (p[0] - (x0 + x1) / 2) * k).toFixed(1), (H / 2 + (p[1] - (y0 + y1) / 2) * k).toFixed(1)]; };
    const drawn = edges.filter(([a, b]) => at.has(a) && at.has(b));
    const busy = new Set(r.ops.filter((o) => o.q.length === 2).flatMap(({ q: [a, b] }) => [[a, b], [b, a]]).map((pair) => pair.map((x) => r.region[x]).join()));
    const lines = (list, name) => `<path class="${name}" d="${list.map(([a, b]) => `M${spot(a).join(' ')}L${spot(b).join(' ')}`).join('')}"/>`;
    const free = sites.filter((node) => !used.has(node)).map((node) => `<circle class="site" cx="${spot(node)[0]}" cy="${spot(node)[1]}" r="4"/>`);
    const taken = [...used].map(([node, q]) => `<g transform="translate(${spot(node).join(' ')})"><circle class="site used" r="${k < 24 ? 10 : 12}"/><text y="4.5">${q}</text></g>`);
    return `<svg class="cs-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Where the qubits sit on this machine">
      ${lines(drawn, 'couple')}${lines(drawn.filter((e) => busy.has(e.join())), 'couple live')}${free.join('')}${taken.join('')}</svg>`;
  }

  function drawMachine() {
    const b = S.backend;
    const host = $('.cs-fit');
    $('.cs-emulator').textContent = b.note || '';
    S.job += 1;
    if (S.n > b.qubits) {
      host.innerHTML = `<p class="cs-warn">This circuit needs ${S.n} qubits and this machine has ${b.qubits}. Remove a qubit or choose another machine.</p>`;
      return;
    }
    const r = fitted();
    const ideal = b.id === 'ideal';
    const gate = r.entangler === 'rzz' ? 'ZZ' : 'CZ';
    const direct = b.topology === 'all-to-all' || b.topology === 'reconfigurable';
    const words = !r.pairs ? 'No two-qubit gates, so any qubits will do.'
      : direct ? (b.topology === 'reconfigurable' ? 'Atoms or photons can be brought together, so no SWAPs are needed.' : 'Any two qubits can meet, so no SWAPs are needed.')
        : r.swaps ? `Some partners are not neighbours, so ${plural(r.swaps, 'SWAP')} move${r.swaps === 1 ? 's' : ''} them together. Gates go from ${r.pairsBefore} to ${r.pairs}.`
          : 'Every partner is a neighbour already, so no SWAPs are needed.';
    host.innerHTML = `
      <div class="cs-block"><h3>${plural(SHOTS, 'shot')}, side by side</h3>
        <div class="chart-legend"><span><i class="ideal"></i>Perfect qubits</span><span><i class="real"></i>${esc(ideal ? 'Perfect again' : `${b.maker}, emulated`)}</span></div>
        <div class="cs-pairs" role="img"></div>
        <button class="btn" type="button" data-do="again">Run again</button></div>
      <div class="cs-block"><h3>How it fits</h3><p class="cs-note">${words}</p>${drawMap(r)}</div>
      <div class="stats cs-stats">
        <div class="stat"><b>${r.pairs}</b><span>${gate} gates</span></div>
        <div class="stat"><b>${r.swaps}</b><span>SWAPs added</span></div>
        ${ideal ? '' : `<div class="stat"><b>${time(r.duration)}</b><span>to run the gates</span></div>
        <div class="stat"><b>${percent(r.clean)}</b><span>of shots expected without an error</span></div>`}
      </div>`;
    runShots(r, S.job);
  }

  function drawPairs(ideal, real, shots) {
    const host = $('.cs-pairs');
    if (!host || !shots) return;
    const dim = 1 << S.n;
    const a = (i) => (ideal.get(i) || 0) / SHOTS;
    const b = (i) => (real.get(i) || 0) / shots;
    const keys = [...new Set([...ideal.keys(), ...real.keys()])];
    const rows = keys.sort((x, y) => Math.max(a(y), b(y)) - Math.max(a(x), b(x)) || x - y).slice(0, dim <= 8 ? 8 : 9).sort((x, y) => x - y);
    const rest = keys.filter((i) => !rows.includes(i));
    const list = rows.map((i) => [bits(i, S.n), a(i), b(i)]);
    const high = Math.max(...list.map((r) => Math.max(r[1], r[2])));
    const others = [rest.reduce((s, i) => s + a(i), 0), rest.reduce((s, i) => s + b(i), 0)];
    host.innerHTML = list.map(([label, x, y]) => `<div class="row"><span class="mono">${label}</span><span class="bars"><i class="ideal" style="width:${((x / high) * 100).toFixed(1)}%"></i><i class="real" style="width:${((y / high) * 100).toFixed(1)}%"></i></span><span class="num">${percent(x)}<br>${percent(y)}</span></div>`).join('')
      + (rest.length ? `<p>${rest.length} other outcomes: ${percent(others[0])} against ${percent(others[1])}</p>` : '');
    host.setAttribute('aria-label', `Perfect against emulated: ${list.map(([l, x, y]) => `${l} ${percent(x)} against ${percent(y)}`).join(', ')}`);
  }

  /** Noisy shots, a few at a time so the page stays smooth. Bars appear as shots arrive. */
  async function runShots(r, job) {
    const exact = distribution(circuit());
    const model = new State(S.n);
    let ideal = null;
    if (exact) { exact.forEach((p, i) => { model.re[i] = Math.sqrt(p); }); ideal = model.sample(SHOTS, rng(S.seed * 31 + 7)); } else ideal = sampleCircuit({ n: S.n, ops: S.cols.flat() }, { shots: SHOTS, trajectories: SHOTS / 2, rand: rng(S.seed * 31 + 7) });
    const noise = noiseOf(S.backend);
    const rand = rng(S.seed * 101 + 13);
    const each = noise || isRandom(S.cols); // every shot goes its own way
    const real = new Map();
    let shots = 0;
    while (shots < SHOTS) {
      const until = performance.now() + 12;
      while (shots < SHOTS && performance.now() < until) {
        const k = each ? 4 : SHOTS;
        sampleCircuit({ n: S.n, ops: r.ops }, { shots: k, trajectories: noise ? 2 : 4, noise, rand }).forEach((c, i) => {
          const j = unroute(i, r.final);
          real.set(j, (real.get(j) || 0) + c);
        });
        shots += k;
      }
      await nextFrame();
      if (job !== S.job || !S.live) return;
      drawPairs(ideal, real, shots);
    }
  }

  function chooseBackend(id) {
    S.backend = S.backends.find((b) => b.id === id) || S.backend;
    $('.cs-backend').value = S.backend.id;
    if (S.tab === 'machine') drawMachine();
  }

  loadBackends().then((list) => {
    if (!S.live) return;
    S.backends = list;
    const groups = new Map();
    list.slice(1).forEach((b) => { if (!groups.has(b.family)) groups.set(b.family, []); groups.get(b.family).push(b); });
    const option = (b) => `<option value="${esc(b.id)}">${esc(b.maker)} ${esc(b.name)}</option>`;
    $('.cs-backend').innerHTML = `<option value="ideal">Perfect qubits</option>${[...groups].map(([f, bs]) => `<optgroup label="${esc(FAMILIES[f] || f)}">${bs.map(option).join('')}</optgroup>`).join('')}`;
    chooseBackend(list.some((b) => b.id === params.backend) ? params.backend : (list[1] || list[0]).id);
  });
  $('.cs-backend').addEventListener('change', (e) => chooseBackend(e.target.value));

  // -------------------------------------------------------------- Code

  const WRITE = { qasm: toQasm, qiskit: toQiskit, cirq: toCirq };
  function drawCode() {
    $('.cs-source').textContent = WRITE[S.lang](circuit()).trimEnd();
    root.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === S.lang)));
  }
  async function copy() {
    const button = $('[data-do=copy]');
    try {
      await navigator.clipboard.writeText($('.cs-source').textContent);
      button.textContent = 'Copied';
      say('Copied');
    } catch { // no clipboard access here: select the text so the usual shortcut works
      window.getSelection().selectAllChildren($('.cs-source'));
      button.textContent = 'Selected. Press Ctrl+C';
    }
    window.setTimeout(() => { button.textContent = 'Copy code'; }, 1800);
  }
  $('.cs-import').addEventListener('submit', (e) => {
    e.preventDefault();
    const error = $('.cs-error');
    error.textContent = '';
    try {
      const { n, ops } = parseQasm($('#cs-paste').value);
      open({ n, cols: toColumns(ops), name: 'Imported circuit', about: `${plural(ops.length, 'gate')} on ${plural(n, 'qubit')}, read from OpenQASM.`, preset: '' });
      say('Circuit opened');
    } catch (err) { error.textContent = `${err.message}.`; }
  });

  // -------------------------------------------------------------- Panels, buttons, opening

  function drawPanel() {
    if (S.tab === 'machine') drawMachine();
    if (S.tab === 'code') drawCode();
  }
  function tab(id) {
    S.tab = id;
    S.job += 1;
    root.querySelectorAll('[data-tab]').forEach((b) => { b.setAttribute('aria-selected', String(b.dataset.tab === id)); b.tabIndex = b.dataset.tab === id ? 0 : -1; });
    root.querySelectorAll('.app-side > section').forEach((p) => { p.hidden = p.id !== `cs-${id}`; });
    drawPanel();
  }
  $('[role=tablist]').addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    const tabs = [...root.querySelectorAll('[data-tab]')];
    const next = tabs[(tabs.findIndex((t) => t.dataset.tab === S.tab) + d + tabs.length) % tabs.length];
    tab(next.dataset.tab);
    next.focus();
  });

  function open(next, { undoable = true } = {}) {
    if (undoable) { S.undo.push(snapshot()); S.redo = []; }
    Object.assign(S, { armed: null, pending: null, sel: null, merge: null, playing: false, cursor: { c: 0, q: 0 } }, next);
    if (next.select !== undefined) S.sel = S.cols[next.select][0].id;
    S.pos = end();
    stage.view.essential = true;
    grid.scrollTo(0, 0);
    refresh();
  }
  function openPreset(id, options) {
    const p = preset(id, S.seed * 11);
    open({ n: p.n, cols: p.cols, name: p.name, about: p.about, preset: id, select: p.select }, options);
  }
  $('.cs-pick select').addEventListener('change', (e) => {
    if (e.target.value === 'random') S.seed += 1; // a new one each time
    if (e.target.value) { openPreset(e.target.value); play(); } else e.target.value = S.preset;
  });

  const ACTIONS = {
    undo: () => travel(S.undo, S.redo),
    redo: () => travel(S.redo, S.undo),
    clear: () => { S.sel = null; S.pending = null; edit('Cleared', () => []); },
    fewer: () => resize(S.n - 1),
    more: () => resize(S.n + 1),
    first: () => goTo(0),
    back: () => goTo(Math.ceil(S.pos) - 1),
    next: () => goTo(Math.floor(S.pos) + 1),
    play,
    copy,
    roll: () => { S.seed += 1; line = timeline(circuit(), S.seed); stage.view.essential = true; show(); },
    again: () => { ACTIONS.roll(); drawMachine(); },
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do], [data-tab], [data-lang]');
    if (!b || b.disabled) return;
    if (b.dataset.do) ACTIONS[b.dataset.do]();
    else if (b.dataset.tab) tab(b.dataset.tab);
    else { S.lang = b.dataset.lang; drawCode(); }
  });

  /** A circuit handed over by another app, or null when it cannot be shown here. */
  function handed() {
    if (!Array.isArray(params.ops)) return null;
    try {
      const n = params.n || 1 + Math.max(0, ...params.ops.flatMap((o) => o.q));
      if (n > MAX_QUBITS) throw new Error(`Circuit Studio holds up to ${MAX_QUBITS} qubits and this circuit has ${n}`);
      const ops = dropFinalReadout(params.ops.flatMap((o) => adopt(o, n)), n);
      if (ops.length > MAX_OPS) throw new Error(`Circuit Studio holds up to ${MAX_OPS} gates and this circuit has ${ops.length}`);
      return { n, cols: toColumns(ops), name: params.name || 'Your circuit', about: `${plural(ops.length, 'gate')} on ${plural(n, 'qubit')}. Play it, change it, or try it on a machine.`, preset: '' };
    } catch (err) {
      os.notify(`${err.message}. Opened an example instead.`);
      return null;
    }
  }

  const given = handed();
  if (given) open(given, { undoable: false });
  else openPreset(PRESETS.some((p) => p.id === params.preset) ? params.preset : 'ghz', { undoable: false });
  tab(params.backend ? 'machine' : 'results');
  if (!motion.paused && end()) { // open on the circuit building itself up
    S.pos = 0;
    S.playing = true;
    show(30);
  }
  stage.view.essential = false;

  let width = 0;
  const watch = new ResizeObserver(() => {
    if (Math.abs(grid.clientWidth - width) < 2) return;
    width = grid.clientWidth;
    drawGrid();
    drawPosition();
  });
  watch.observe(grid);

  return {
    destroy() {
      S.live = false;
      S.job += 1;
      watch.disconnect();
      stage.view.destroy();
    },
    setActive(on) {
      stage.view.setActive(on);
      if (!on) S.job += 1; // stops a run in progress
      else if (S.tab === 'machine') drawMachine();
    },
  };
}
