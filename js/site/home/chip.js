// The chip and, a thousand times smaller, one of its qubits. Units: the chip is ten wide and faces +z.
import * as THREE from 'three';
import { createKit } from '../../core/kit.js';

const N = 5;
const PITCH = 1.62;
const ARM = 0.5; // half the length of a cross
const HALF = 0.075; // half the width of its arms
const GAP = 0.07; // bare silicon round the metal
const FILM = 0.015;
/** The junction bridges the gap at the end of one arm. Its own unit is about a tenth of a micrometre. */
export const JUNCTION = { at: [ARM + GAP / 2, 0, 0], unit: 0.0042 };

const spot = (i) => (i - (N - 1) / 2) * PITCH;
const v2 = (x, y) => new THREE.Vector2(x, y);

/** Outline of a plus sign with rounded corners. */
function cross(x, y, arm, half, r) {
  const c = [
    [half, half], [half, arm], [-half, arm], [-half, half], [-arm, half], [-arm, -half], [-half, -half], [-half, -arm],
    [half, -arm], [half, -half], [arm, -half], [arm, half],
  ];
  const pts = [];
  c.forEach((p, i) => {
    const a = c[(i + 11) % 12];
    const b = c[(i + 1) % 12];
    const toward = (q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); const k = Math.min(r / d, 0.45); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
    const [s, e] = [toward(a), toward(b)];
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      const u = 1 - t;
      pts.push(v2(x + u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], y + u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]));
    }
  });
  return pts;
}

/** Outline of a band of constant width that follows a line. */
function band(line, w) {
  const left = [];
  const right = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const d = v2(b.x - a.x, b.y - a.y).normalize();
    left.push(v2(p.x - d.y * w, p.y + d.x * w));
    right.push(v2(p.x + d.y * w, p.y - d.x * w));
  });
  return [...left, ...right.reverse()];
}

/** The snaking line that reads a qubit out. */
function meander(x, y) {
  const path = new THREE.Path();
  const [x0, x1, step, r] = [x + 0.3, x + 1.16, 0.115, 0.0575];
  path.moveTo(x + 0.2, y + 0.2);
  path.lineTo(x1, y + 0.2);
  for (let k = 0; k < 4; k++) {
    const yy = y + 0.2 + k * step;
    if (k % 2 === 0) { path.absarc(x1, yy + r, r, -Math.PI / 2, Math.PI / 2, false); path.lineTo(x0, yy + step); } else { path.absarc(x0, yy + r, r, -Math.PI / 2, Math.PI / 2, true); path.lineTo(x1, yy + step); }
  }
  return path.getPoints(5);
}

const film = (outline, holes = [], depth = FILM) => {
  const s = new THREE.Shape(outline);
  holes.forEach((h) => s.holes.push(new THREE.Path(h)));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
};

/**
 * Returns { object, junction, metal, halo, pairs }. `junction` is a group at the scale of the junction, where the last
 * part of the fall takes place; `metal` holds its strips and `pairs` the electrons.
 */
export function buildChip(kit, studio) {
  const M = studio.metal;
  const niobium = M(0x9fb0cc, 1, 0.3);
  const bright = M(0xdbe4f2, 1, 0.22);
  const silicon = M(0x18243f, 0.85, 0.16);
  const gold = M(0xffc86f, 1, 0.22);
  const board = M(0x0d3a33, 0.1, 0.42);
  const copper = M(0xf0946a, 1, 0.26);
  const object = new THREE.Group();
  const put = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); object.add(o); return o; };

  // package: copper back, stepped gold frame, circuit board, wire bonds
  const sq = (h) => [v2(-h, -h), v2(h, -h), v2(h, h), v2(-h, h)];
  const step = (a, b, z, d, m) => put(new THREE.Mesh(new THREE.ExtrudeGeometry(Object.assign(new THREE.Shape(sq(a)), { holes: [new THREE.Path(sq(b))] }), {
    depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, bevelOffset: -0.05,
  }), m), 0, 0, z);
  put(kit.box(14.2, 14.2, 0.7, copper, 0.05), 0, 0, -1.15);
  step(7.4, 6.35, -0.8, 1.5, gold);
  step(6.42, 5.95, -0.8, 1.02, gold);
  put(new THREE.Mesh(film(sq(6), [sq(5.12)], 0.2), board), 0, 0, -0.3);
  const screws = [];
  [-1, 1].forEach((a) => [-1, 1].forEach((b) => screws.push({ p: [a * 6.87, b * 6.87, 0.78], r: [Math.PI / 2, 0, 0] })));
  [-1, 1].forEach((a) => [-3.4, 0, 3.4].forEach((b) => screws.push({ p: [a * 6.87, b, 0.78], r: [Math.PI / 2, 0, 0] }, { p: [b, a * 6.87, 0.78], r: [Math.PI / 2, 0, 0] })));
  object.add(kit.instances(new THREE.CylinderGeometry(0.22, 0.24, 0.16, 6), M(0xd0d5dc, 1, 0.24), screws));
  const traces = [];
  const bonds = [];
  for (let s = 0; s < 4; s++) for (let k = 0; k < 26; k++) {
    const u = -4.75 + (k / 25) * 9.5;
    const turn = (x, y) => [[x, y], [-y, x], [-x, -y], [y, -x]][s];
    const [tx, ty] = turn(u, 5.6);
    traces.push({ p: [tx, ty, -0.09], s: s % 2 ? [0.72, 0.13, 0.03] : [0.13, 0.72, 0.03] });
    [-0.045, 0.045].forEach((d) => {
      const A = turn(u + d, 5.32);
      const B = turn(u + d, 4.86);
      const Q = turn(u + d, 5.1);
      bonds.push([[A[0], A[1], -0.07], [(A[0] * 0.6 + Q[0] * 0.4), (A[1] * 0.6 + Q[1] * 0.4), 0.2], [Q[0], Q[1], 0.24], [B[0], B[1], FILM]]);
    });
  }
  object.add(kit.instances(new THREE.BoxGeometry(1, 1, 1), gold, traces));
  object.add(new THREE.Mesh(kit.mergeGeometries(bonds.map((p) => new THREE.TubeGeometry(kit.curve(p), 7, 0.014, 4))), gold));

  // the chip: silicon under a thin film of metal, with the pattern etched out of the film
  put(kit.box(10.1, 10.1, 0.4, silicon, 0.02), 0, 0, -0.2);
  const slots = [];
  const wires = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const [x, y] = [spot(c), spot(r)];
    slots.push(cross(x, y, ARM + GAP, HALF + GAP, 0.05));
    wires.push(film(cross(x, y, ARM, HALF, 0.03)));
    if (c < N - 1 || r < N - 1) { // coupler to the next qubit
      if (c < N - 1) { slots.push(band([v2(x + 0.62, y), v2(x + PITCH - 0.62, y)], 0.055)); wires.push(film(band([v2(x + 0.65, y), v2(x + PITCH - 0.65, y)], 0.022))); }
      if (r < N - 1) { slots.push(band([v2(x, y + 0.62), v2(x, y + PITCH - 0.62)], 0.055)); wires.push(film(band([v2(x, y + 0.65), v2(x, y + PITCH - 0.65)], 0.022))); }
    }
    if (c < N - 1) {
      const line = meander(x, y);
      slots.push(band(line, 0.036));
      wires.push(film(band(line, 0.013)));
    }
  }
  // launch pads and the lines that fan out from them
  for (let s = 0; s < 4; s++) for (let k = 0; k < 10; k++) {
    const u = -4.1 + (k / 9) * 8.2;
    const turn = (x, y) => v2(...[[x, y], [-y, x], [-x, -y], [y, -x]][s]);
    const pad = (g) => [turn(u - 0.13 - g, 4.82 + g), turn(u - 0.13 - g, 4.6), turn(u - 0.02 - g * 0.7, 4.32), turn(u - 0.02 - g * 0.7, 4.0 - (k % 3) * 0.05 - g), turn(u + 0.02 + g * 0.7, 4.0 - (k % 3) * 0.05 - g), turn(u + 0.02 + g * 0.7, 4.32), turn(u + 0.13 + g, 4.6), turn(u + 0.13 + g, 4.82 + g)];
    slots.push(pad(0.04));
    wires.push(film(pad(0)));
  }
  object.add(new THREE.Mesh(film([v2(-4.97, -4.97), v2(4.97, -4.97), v2(4.97, 4.97), v2(-4.97, 4.97)], slots), niobium));
  object.add(new THREE.Mesh(kit.mergeGeometries(wires), bright));

  // the junction: two strips of aluminium that cross, with a few atoms of oxide between them
  const junction = new THREE.Group();
  junction.position.set(...JUNCTION.at);
  junction.scale.setScalar(JUNCTION.unit);
  object.add(junction);
  const alu = M(0xe9eef7, 1, 0.24);
  const metal = new THREE.Group();
  junction.add(metal);
  const strip = (x0, x1, z0, z1, w = 2.3) => {
    const b = kit.box(x1 - x0, w, z1 - z0, alu, 0.14);
    b.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    metal.add(b);
  };
  const cliff = GAP / 2 / JUNCTION.unit; // the etched walls either side
  const top = FILM / JUNCTION.unit;
  strip(-cliff - 5, -cliff + 0.75, 0, top + 0.75);
  strip(-cliff - 0.2, 1.7, 0, 0.75);
  strip(-1.7, 2.75, 1.0, 1.75);
  strip(2.0, 2.75, 0, 1.75);
  strip(2.2, cliff + 0.2, 0, 0.75);
  strip(cliff - 0.75, cliff + 5, 0, top + 0.75);
  const oxide = kit.box(3.36, 2.42, 0.25, new THREE.MeshBasicMaterial({ color: 0x86b4ff, toneMapped: false }), 0.05);
  oxide.position.set(0, 0, 0.875);
  metal.add(oxide);

  // electron pairs swinging through it
  const n = 46;
  const seat = new Float32Array(n * 2 * 3);
  for (let k = 0; k < n; k++) {
    const y = ((k * 0.618) % 1 - 0.5) * 1.9;
    const x = ((k * 0.381966) % 1 - 0.5) * 9;
    [-0.13, 0.13].forEach((d, e) => seat.set([x + d, y + d * 0.7, k], (k * 2 + e) * 3));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(seat, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
  const pairs = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 }, size: { value: 4 } },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float t; uniform float k; uniform float size; varying float a;
      void main() {
        float x = position.x + 2.6 * sin(t * 1.5 + position.z * .06);
        float rise = smoothstep(-1.5, 1.5, x);
        a = k * (1. - smoothstep(4.5, 7., abs(x))) * (.45 + .55 * (1. - smoothstep(.4, 2.6, abs(x))));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(x, position.y, mix(.4, 1.5, rise) - 1.1 * smoothstep(1.9, 2.8, x), 1.);
        gl_PointSize = size;
      }`,
    fragmentShader: `varying float a; void main() {
      float r = length(gl_PointCoord - .5) * 2.;
      gl_FragColor = vec4(mix(vec3(.36, .55, 1.), vec3(1.), exp(-r * r * 9.)) * exp(-r * r * 4.) * a, 1.);
    }`,
  }));
  junction.add(pairs);
  const halo = createKit('dark').glow(0x5b8cff, 12, 0);
  halo.position.set(0, 0, 1.4);
  junction.add(halo);
  return { object, junction, halo, metal, pairs };
}
