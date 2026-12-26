// The golden chandelier: the inside of a dilution refrigerator, from the warm top plate to the chip.
import * as THREE from 'three';
import { weld } from './weld.js';

const TAU = Math.PI * 2;
export const PLATES = [
  { id: 'room', y: 3.42, r: 1.72, h: 0.13 },
  { id: 'k50', y: 2.4, r: 1.52, h: 0.075 },
  { id: 'k4', y: 1.4, r: 1.34, h: 0.085 },
  { id: 'still', y: 0.44, r: 1.12, h: 0.07 },
  { id: 'cold', y: -0.27, r: 0.96, h: 0.06 },
  { id: 'mix', y: -1.02, r: 0.86, h: 0.085 },
];
/** Centre of the chip, and the size of one chip unit (the chip is ten units wide). */
export const CHIP = { at: [0, -1.86, 0.06], unit: 0.05 };

const PORTS = 5; // cable bundles round the ring; the sixth place belongs to the cooler
const COLS = 4;
const ROWS = 5;
const angle = (k) => (k / 6) * TAU + 0.5;
const polar = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
const portR = (p) => p.r * 0.66;

/** Where line (port, column, row) crosses a plate. */
function seat(p, port, col, row) {
  const a = angle(port);
  const r = portR(p) + (row - (ROWS - 1) / 2) * 0.062;
  const s = (col - (COLS - 1) / 2) * 0.066;
  return { x: Math.cos(a) * r - Math.sin(a) * s, z: Math.sin(a) * r + Math.cos(a) * s, a };
}

const wave = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

/** One cable between two plates. `style` picks how it takes up the slack as metal shrinks in the cold. */
function run(top, low, port, col, row, style) {
  const A = seat(top, port, col, row);
  const B = seat(low, port, col, row);
  const y0 = top.y - top.h / 2;
  const y1 = low.y + low.h / 2;
  const drop = y0 - y1;
  const out = [Math.cos(A.a), Math.sin(A.a)];
  const side = [-out[1], out[0]];
  const n = style === 'loop' ? 22 : 13;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const m = wave(t, 0.2, 0.8);
    let x = A.x + (B.x - A.x) * m;
    let z = A.z + (B.z - A.z) * m;
    let y = y0 - drop * t;
    let o = 0;
    let s = 0;
    if (style === 'bow') o = Math.sin(Math.PI * wave(t, 0.16, 0.84)) ** 1.5 * (0.13 + row * 0.022);
    if (style === 'swing') s = Math.sin(TAU * wave(t, 0.14, 0.86)) * 0.085;
    if (style === 'loop') { // a full turn, like a hair ringlet
      const w = wave(t, 0.24, 0.76);
      const R = drop * 0.155;
      s = -Math.sin(w * TAU) * R;
      y = y0 - drop * t + (1 - Math.cos(w * TAU)) * R * 0.8;
      o = 0.03 + row * 0.004;
    }
    x += out[0] * o + side[0] * s;
    z += out[1] * o + side[1] * s;
    pts.push(new THREE.Vector3(x, y, z));
  }
  return pts;
}

function cableGeometry(kit, runs, r, seg, sides) {
  return kit.mergeGeometries(runs.map((p) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'centripetal'), seg, r, sides)));
}

/** A tube with ripples, so it can bend and shrink. */
const bellows = (kit, r, h, m, n = 9) => {
  const prof = [];
  for (let i = 0; i <= n * 4; i++) prof.push([r + (i % 4 < 2 ? 0.02 : -0.012), -h / 2 + (i / (n * 4)) * h]);
  return kit.lathe(prof, m, 40);
};

/** Box with a single chamfer: reads as machined metal for a fraction of a rounded box. */
function slab(w, h, d, c = 0.01) {
  const shape = new THREE.Shape([[c, 0], [w - c, 0], [w, c], [w, d - c], [w - c, d], [c, d], [0, d - c], [0, c]].map(([x, y]) => new THREE.Vector2(x - w / 2, y - d / 2)));
  const e = Math.min(c, h / 3) * 0.6;
  return new THREE.ExtrudeGeometry(shape, { depth: h - 2 * e, bevelEnabled: true, bevelSize: e, bevelOffset: -e, bevelThickness: e, bevelSegments: 1 })
    .translate(0, 0, e - h / 2).rotateX(-Math.PI / 2);
}

const NUT = [[0.017, 0.034], [0.017, 0.012], [0.025, 0.012], [0.025, -0.012], [0.013, -0.02]];
const PAD = [[0.013, 0.05], [0.022, 0.034], [0.022, -0.034], [0.013, -0.05]];
const turned = (prof, seg) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Flat ring with a softened outer edge. */
const ring = (kit, a, b, h, m, seg = 64) => kit.lathe([[a, h / 2], [a, -h / 2], [b - 0.004, -h / 2], [b, -h / 2 + 0.004], [b, h / 2 - 0.004], [b - 0.004, h / 2], [a, h / 2]], m, seg);

/** Round plate with a crisp machined edge: flat faces with holes, and a rim whose reflections stay smooth. */
function disc(kit, r, h, m, holes) {
  const dots = (x, z, R, n) => Array.from({ length: n }, (_, k) => new THREE.Vector2(x + Math.cos((k / n) * TAU) * R, -z + Math.sin((k / n) * TAU) * R));
  const c = 0.009;
  const shape = new THREE.Shape(dots(0, 0, r - c, 144));
  holes.forEach(([x, z, R]) => shape.holes.push(new THREE.Path(dots(x, z, R, R > 0.06 ? 30 : 14))));
  const face = new THREE.ShapeGeometry(shape);
  const parts = [face.clone().rotateX(-Math.PI / 2).translate(0, h / 2, 0), face.clone().rotateX(Math.PI / 2).scale(1, 1, -1).translate(0, -h / 2, 0)];
  const flip = parts[1].index.array; // mirrored, so wind the triangles the other way
  for (let i = 0; i < flip.length; i += 3) [flip[i], flip[i + 1]] = [flip[i + 1], flip[i]];
  parts[1].computeVertexNormals();
  const band = (a, b, n = 144) => parts.push(new THREE.LatheGeometry([new THREE.Vector2(...a), new THREE.Vector2(...b)], n));
  band([r, h / 2 - c], [r - c, h / 2]);
  band([r, -h * 0.12], [r, h / 2 - c]);
  band([r - 0.006, -h * 0.16], [r, -h * 0.12]);
  band([r, -h * 0.2], [r - 0.006, -h * 0.16]);
  band([r, -h / 2 + c], [r, -h * 0.2]);
  band([r - c, -h / 2], [r, -h / 2 + c]);
  holes.forEach(([x, z, R]) => { // inside walls of the holes
    const wall = new THREE.LatheGeometry([new THREE.Vector2(R, h / 2), new THREE.Vector2(R, -h / 2)], R > 0.06 ? 30 : 14);
    parts.push(wall.translate(x, 0, z));
  });
  return kit.mesh(kit.mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; })), m);
}

function plateGroup(kit, L, p, i) {
  const { at, cylinder, instances } = kit;
  const metal = i === 0 ? L.steel : L.plate;
  const g = new THREE.Group();
  const holes = [];
  for (let k = 0; k < 6; k++) {
    const a = angle(k) + TAU / 12;
    holes.push([Math.cos(a) * p.r * 0.7, Math.sin(a) * p.r * 0.7, p.r * 0.085]);
    [-0.2, 0.2].forEach((d) => holes.push([Math.cos(a + d) * p.r * 0.86, Math.sin(a + d) * p.r * 0.86, p.r * 0.026]));
  }
  g.add(at(disc(kit, p.r, p.h, metal, holes), 0, p.y, 0));
  // stiffening lip under the rim, and collars where the open ports are
  g.add(at(ring(kit, p.r * 0.945, p.r * 0.978, 0.022, metal, 144), 0, p.y - p.h / 2 - 0.011, 0));
  if (i) holes.filter((h) => h[2] > p.r * 0.05).forEach(([x, z, r]) => { [1, -1].forEach((s) => g.add(at(ring(kit, r, r + 0.03, 0.014, L.gold, 40), x, p.y + s * (p.h / 2 + 0.007), z))); });
  // cable panels
  for (let k = 0; k < PORTS; k++) {
    const a = angle(k);
    [1, -1].forEach((s) => {
      const b = kit.mesh(slab(COLS * 0.066 + 0.07, 0.022, ROWS * 0.062 + 0.07), L.gold);
      b.rotation.y = Math.PI / 2 - a;
      g.add(at(b, Math.cos(a) * portR(p), p.y + s * (p.h / 2 + 0.011), Math.sin(a) * portR(p)));
    });
  }
  // rim bolts, and the grid of tapped holes every plate is drilled with
  const bolts = Array.from({ length: 36 }, (_, k) => k).flatMap((k) => [1, -1].map((s) => ({
    p: polar(p.r * 0.935, (k / 36) * TAU, p.y + s * (p.h / 2 + 0.01)), r: [0, k, 0],
  })));
  g.add(instances(new THREE.CylinderGeometry(0.019, 0.019, 0.03, 6), i === 0 ? L.darkMetal : L.steel, bolts));
  const taps = [];
  [[0.8, 30], [0.5, 24], [0.42, 18], [0.34, 15]].forEach(([f, n]) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + f * 9;
      if (f > 0.75 && holes.some(([x, z, r]) => Math.hypot(Math.cos(a) * p.r * f - x, Math.sin(a) * p.r * f - z) < r + 0.05)) continue;
      [1, -1].forEach((s) => taps.push({ p: polar(p.r * f, a, p.y + s * (p.h / 2 + 0.0015)), r: [s > 0 ? 0 : Math.PI, 0, 0] }));
    }
  });
  g.add(instances(new THREE.CircleGeometry(0.015, 10).rotateX(-Math.PI / 2), L.hole, taps));
  g.add(at(cylinder(0.27, p.h + 0.03, i ? L.gold : L.darkMetal, { seg: 48 }), 0, p.y, 0));
  return g;
}

/** Posts, pipes and machinery between plate i and the next one down. */
function between(kit, L, i) {
  const { at, cylinder, rod, lathe, instances, tube, torus, cables } = kit;
  const [top, low] = [PLATES[i], PLATES[i + 1]];
  const [y0, y1] = [top.y - top.h / 2, low.y + low.h / 2];
  const mid = (y0 + y1) / 2;
  const g = new THREE.Group();
  const r = low.r * 0.88;
  const collars = [];
  for (let k = 0; k < 6; k++) {
    const a = angle(k) + TAU / 12;
    g.add(rod(polar(r, a, y0), polar(r, a, y1), 0.026, L.steel, 18));
    collars.push({ p: polar(r, a, y0 - 0.035) }, { p: polar(r, a, y1 + 0.035) });
  }
  g.add(instances(turned([[0, 0.035], [0.046, 0.035], [0.05, 0.03], [0.05, 0.004], [0.036, 0], [0.036, -0.035], [0, -0.035]], 20), L.gold, collars));
  // the pipe that pumps helium vapour out of the still
  if (i < 3) {
    const h = y0 - y1;
    g.add(at(cylinder(0.17, h, L.steel, { seg: 48 }), 0, mid, 0), at(bellows(kit, 0.185, h * 0.42, L.steel), 0, mid + 0.05, 0));
    [y0 - 0.03, y1 + 0.03].forEach((y) => g.add(at(cylinder(0.225, 0.05, L.gold, { seg: 48 }), 0, y, 0)));
  }
  // the mechanical cooler, in the sixth place of the ring
  const ca = angle(5);
  if (i < 2) {
    const cr = PLATES[2].r * 0.62;
    const thick = i === 0 ? 0.145 : 0.105;
    [-0.17, 0.17].forEach((d, k) => {
      const [x, , z] = polar(cr, ca + d * (i ? 0.8 : 1), 0);
      g.add(at(cylinder(thick * (k ? 0.72 : 1), y0 - y1 - 0.2, L.steel, { seg: 40 }), x, mid + 0.04, z));
      g.add(at(cylinder(thick * (k ? 0.72 : 1) + 0.03, 0.09, L.copper, { seg: 40 }), x, y1 + 0.12, z));
      g.add(at(cylinder(thick * (k ? 0.72 : 1) + 0.022, 0.04, L.steel, { seg: 40 }), x, y0 - 0.03, z));
    });
    const [bx, , bz] = polar(cr, ca, 0);
    const block = kit.mesh(slab(0.5, 0.07, 0.34, 0.03), L.copper);
    block.rotation.y = Math.PI / 2 - ca;
    g.add(at(block, bx, y1 + 0.2, bz));
    const straps = [];
    for (let k = 0; k < 14; k++) {
      const s = (k / 13 - 0.5) * 0.42;
      const P = (rr, y) => { const c = polar(rr, ca, y); return [c[0] - Math.sin(ca) * s, y, c[2] + Math.cos(ca) * s]; };
      straps.push([P(cr + 0.16, y1 + 0.2), P(cr + 0.27, y1 + 0.24), P(cr + 0.33, y1 + 0.13), P(cr + 0.31, y1 + 0.02)]);
    }
    g.add(cables(straps, 0.014, L.copper, { seg: 12, sides: 6 }));
  }
  if (i === 1) { // signal amplifiers sit on the 4 K plate
    const list = [];
    for (let k = 0; k < PORTS; k++) for (let j = -1; j <= 1; j++) {
      const a = angle(k) + j * 0.13;
      list.push({ p: polar(low.r * 0.4, a, y1 + 0.075), r: [0, Math.PI / 2 - a, 0] });
    }
    g.add(instances(slab(0.085, 0.13, 0.17), L.gold, list));
  }
  if (i === 2) { // the still
    g.add(at(lathe([[0, 0], [0.33, 0], [0.33, 0.03], [0.3, 0.035], [0.3, 0.23], [0.33, 0.235], [0.33, 0.27], [0, 0.27]], L.gold, 64), 0, y1 + 0.01, 0));
  }
  if (i === 3) { // tube-in-tube heat exchanger, a long spiral
    const n = 7;
    const h = y0 - y1 - 0.13;
    const pts = Array.from({ length: 170 }, (_, k) => polar(0.33, (k / 169) * TAU * n, y0 - 0.05 - (k / 169) * h));
    g.add(tube(pts, 0.026, L.steel, { seg: 300, sides: 7 }));
    g.add(at(cylinder(0.05, y0 - y1, L.steel, { seg: 24 }), 0, mid, 0));
  }
  if (i === 4) { // sintered-silver exchangers, then the mixing chamber
    for (let k = 0; k < 5; k++) g.add(at(cylinder(0.2, 0.035, L.silver, { seg: 48 }), 0, y0 - 0.07 - k * 0.058, 0));
    g.add(at(cylinder(0.12, 0.3, L.steel, { seg: 32 }), 0, y0 - 0.18, 0));
    g.add(at(lathe([[0, 0], [0.3, 0], [0.3, 0.035], [0.25, 0.04], [0.25, 0.2], [0.2, 0.25], [0.07, 0.27], [0, 0.27]], L.gold, 64), 0, y1 + 0.01, 0));
    g.add(instances(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6), L.steel, Array.from({ length: 12 }, (_, k) => ({ p: polar(0.275, (k / 12) * TAU, y1 + 0.06) }))));
    g.add(at(torus(0.12, 0.016, L.steel, 48), 0, y1 + 0.32, 0));
  }
  return g;
}

const STYLE = ['swing', 'bow', 'loop', 'swing', 'bow'];
const WIRE = ['wireSteel', 'wireCopper', 'wireGold', 'wireSteel', 'wireCopper'];

function wiring(kit, L, i) {
  const [top, low] = [PLATES[i], PLATES[i + 1]];
  const runs = [];
  const nuts = [];
  const pads = [];
  for (let port = 0; port < PORTS; port++) for (let c = 0; c < COLS; c++) for (let w = 0; w < ROWS; w++) {
    const pts = run(top, low, port, c, w, STYLE[i]);
    runs.push(pts);
    const A = seat(top, port, c, w);
    const B = seat(low, port, c, w);
    nuts.push({ p: [A.x, top.y - top.h / 2 - 0.042, A.z] }, { p: [B.x, low.y + low.h / 2 + 0.042, B.z], r: [Math.PI, 0, 0] });
    if (i > 0) pads.push({ p: [B.x, low.y + low.h / 2 + 0.115, B.z] });
  }
  const combs = [];
  if (STYLE[i] !== 'loop') for (let port = 0; port < PORTS; port++) {
    const c = new THREE.Vector3(); // the bundle's centre halfway down
    for (let k = 0; k < ROWS * COLS; k++) c.add(runs[port * ROWS * COLS + k][6]);
    combs.push({ p: c.multiplyScalar(1 / (ROWS * COLS)).toArray(), r: [0, Math.PI / 2 - angle(port), 0] });
  }
  const g = kit.group(new THREE.Mesh(cableGeometry(kit, runs, 0.0115, STYLE[i] === 'loop' ? 30 : 17, 5), L[WIRE[i]]));
  g.add(kit.instances(turned(NUT, 6), i % 2 ? L.gold : L.brass, nuts));
  if (combs.length) g.add(kit.instances(slab(COLS * 0.066 + 0.03, 0.03, ROWS * 0.062 + (STYLE[i] === 'bow' ? 0.1 : 0.02), 0.012), L.gold, combs));
  if (pads.length) g.add(kit.instances(turned(PAD, 6), i % 2 ? L.steel : L.gold, pads));
  return g;
}

/** Top side of the warm plate: where the cables from the room plug in. */
function crown(kit, L) {
  const p = PLATES[0];
  const runs = [];
  const nuts = [];
  for (let port = 0; port < PORTS; port++) for (let c = 0; c < COLS; c++) for (let w = 0; w < ROWS; w++) {
    const { x, z, a } = seat(p, port, c, w);
    const o = [Math.cos(a), Math.sin(a)];
    const y = p.y + p.h / 2;
    nuts.push({ p: [x, y + 0.042, z], r: [Math.PI, 0, 0] });
    const lift = 0.5 + w * 0.05;
    runs.push(Array.from({ length: 15 }, (_, k) => { // straight up, then one easy S outward
      const h = k * 0.14 + (k > 9 ? (k - 9) ** 2 * 0.09 : 0);
      const lean = wave(h, lift * 0.7, lift + 1.3) * 0.62;
      return new THREE.Vector3(x + o[0] * lean, y + h, z + o[1] * lean);
    }));
  }
  const g = kit.group(
    new THREE.Mesh(cableGeometry(kit, runs, 0.017, 14, 6), L.jacket),
    kit.instances(turned(NUT, 6).scale(1.2, 1.2, 1.2), L.brass, nuts),
    kit.at(kit.cylinder(0.3, 1.6, L.steel, { seg: 48 }), 0, p.y + 0.85, 0),
    kit.at(kit.cylinder(0.42, 0.09, L.steel, { seg: 48 }), 0, p.y + 0.11, 0),
  );
  const ca = angle(5);
  [-0.17, 0.17].forEach((d, k) => {
    const [x, , z] = polar(PLATES[2].r * 0.62, ca + d, 0);
    g.add(kit.at(kit.cylinder(k ? 0.13 : 0.17, 0.7, L.darkMetal, { seg: 40 }), x, p.y + 0.42, z), kit.at(kit.cylinder(k ? 0.17 : 0.21, 0.07, L.steel, { seg: 40 }), x, p.y + 0.1, z));
  });
  return g;
}

/** Everything below the coldest plate that carries the chip and its wiring. */
function tip(kit, L) {
  const { at, box, rod, instances } = kit;
  const p = PLATES[5];
  const y0 = p.y - p.h / 2;
  const [cx, cy, cz] = CHIP.at;
  const half = CHIP.unit * 7.4;
  const g = new THREE.Group();
  g.add(at(box(0.62, 0.07, 0.36, L.gold, 0.02), 0, y0 - 0.035, -0.06));
  [-0.2, 0.2].forEach((x) => {
    g.add(at(box(0.085, 0.42, 0.05, L.copper, 0.012), x, y0 - 0.25, cz - 0.09));
    g.add(at(box(0.05, 1.05, 0.05, L.copper, 0.012), x, cy + 0.12, cz - 0.115));
  });
  g.add(at(box(half * 1.7, 0.045, 0.07, L.gold, 0.012), 0, cy - half - 0.06, cz - 0.09));
  // coaxial isolators: they let signals out and keep noise from getting back in
  const iso = [];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * TAU + 0.11;
    iso.push({ p: polar(0.68, a, y0 - 0.075), r: [0, Math.PI / 2 - a, 0] });
  }
  g.add(instances(slab(0.17, 0.13, 0.075), L.steel, iso));
  g.add(instances(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 6), L.gold, iso.flatMap(({ p: [x, y, z], r }) => [-0.05, 0.05].map((d) => ({ p: [x + Math.cos(-r[1]) * d, y - 0.085, z + Math.sin(-r[1]) * d] })))));
  // cables that swing out and curl into the sides of the package
  const runs = [];
  const nuts = [];
  const per = 9;
  for (let s = -1; s <= 1; s += 2) for (let k = 0; k < per; k++) for (let d = 0; d < 2; d++) {
    const t = k / (per - 1);
    const y = cy + half * 0.82 - t * half * 1.64;
    const zz = cz - 0.028 + d * 0.056 - 0.02;
    const a = (s > 0 ? 0 : Math.PI) + s * (0.62 - 1.24 * t); // front cables feed the top, back ones the bottom, so none cross
    const start = polar(0.69 + (d ? 0.045 : -0.045), a, y0 - 0.17);
    const port = [s * (half + 0.03), y, zz];
    const fall = 0.2 + 0.42 * (start[1] - y); // straight down first, then in from the side
    runs.push(new THREE.CubicBezierCurve3(...[
      start, [start[0] * 1.04, start[1] - fall, start[2]], [port[0] + s * (0.3 + t * 0.16 + d * 0.03), y, zz + start[2] * 0.12], port,
    ].map((q) => new THREE.Vector3(...q))).getPoints(12));
    nuts.push({ p: [s * (half + 0.034), y, zz], r: [0, 0, s * Math.PI / 2], s: 0.72 });
  }
  g.add(new THREE.Mesh(cableGeometry(kit, runs, 0.0098, 30, 6), L.wireCopper), instances(turned(NUT, 6), L.gold, nuts));
  g.add(rod([cx, y0, cz - 0.09], [cx, cy + half, cz - 0.09], 0.03, L.copper));
  return g;
}

/** Returns { object, look, payload }. The chip module goes into payload, in chip units, facing +z. */
export function buildChandelier(kit, studio) {
  const M = studio.metal;
  const look = {
    plate: M(0xffca74, 1, 0.19, { turned: true }),
    gold: M(0xffc86f, 1, 0.2),
    brass: M(0xf2cf86, 1, 0.26),
    copper: M(0xf0946a, 1, 0.26),
    steel: M(0xd0d5dc, 1, 0.2),
    silver: M(0xeef0f4, 1, 0.3),
    darkMetal: M(0x4a4f58, 1, 0.34),
    hole: M(0x2a1a0c, 0.6, 0.6),
    wireSteel: M(0xdfe3ea, 1, 0.24),
    wireCopper: M(0xf29a70, 1, 0.24),
    wireGold: M(0xffc983, 1, 0.24),
    jacket: M(0x20242c, 0, 0.45),
  };
  const object = new THREE.Group();
  PLATES.forEach((p, i) => {
    object.add(weld(kit, plateGroup(kit, look, p, i), look));
    if (i < PLATES.length - 1) object.add(weld(kit, between(kit, look, i), look), wiring(kit, look, i));
  });
  object.add(weld(kit, crown(kit, look), look), weld(kit, tip(kit, look), look));
  const payload = new THREE.Group();
  payload.position.set(...CHIP.at);
  payload.scale.setScalar(CHIP.unit);
  object.add(payload);
  return { object, look, payload };
}
