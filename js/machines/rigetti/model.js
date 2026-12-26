// Rigetti Cepheus-1-108Q: a silver and gold refrigerator with flat signal ribbons, and twelve mirrored chiplets
// tiled three by four at its foot.
import * as THREE from 'three';
import { decal, loadLogo } from '../../core/logos.js';

const LOGO = await loadLogo('rigetti-dark');
const ACCENT = 0xa3213f;
const ZERO = 0x3f7bff;
const ONE = 0xff8a2b;
const COLS = 3;
const ROWS = 4;
const N = 3; // qubits along one side of a chiplet

/** Small repeatable random numbers from 0 to 1. */
const noise = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** Fuse a group into one mesh per material, which keeps draw calls low. */
function bake(kit, g) {
  const byMaterial = new Map();
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    Object.keys(geo.attributes).forEach((k) => { if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); });
    byMaterial.set(o.material, [...(byMaterial.get(o.material) || []), geo.applyMatrix4(o.matrixWorld)]);
  });
  return kit.group(...[...byMaterial].map(([m, list]) => kit.mesh(kit.mergeGeometries(list), m)));
}

/** Fraction of the way round a repeating cycle, from 0 up to 1. */
const cycle = (x) => x - Math.floor(x);

const twoSided = (m) => { m.side = THREE.DoubleSide; return m; };

/** Flat strips seen edge-on. Each path is a list of [x, y]; every strip is `w` deep in z. */
function strips(kit, paths, w, m) {
  const pos = [];
  const normal = [];
  const uv = [];
  const index = [];
  paths.forEach((path) => {
    const base = pos.length / 3;
    path.forEach(([x, y], i) => {
      const [ax, ay] = path[Math.max(0, i - 1)];
      const [bx, by] = path[Math.min(path.length - 1, i + 1)];
      const len = Math.hypot(bx - ax, by - ay);
      [-w / 2, w / 2].forEach((z) => { pos.push(x, y, z); normal.push((by - ay) / len, (ax - bx) / len, 0); });
      uv.push(0, i, 1, i);
      if (i) { const k = base + i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return kit.mesh(geo, m);
}

/** Give a flat face the reflections of a very slightly domed one, so polished metal never looks like flat paint. */
function dome(geo, k, axis = 'z') {
  const { position: p, normal: n } = geo.attributes;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(n, i);
    if (v[axis] < 0.95) continue;
    if (axis === 'z') v.set(p.getX(i) * k, p.getY(i) * k, 1); else v.set(p.getX(i) * k, 1, p.getZ(i) * k);
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

const PITCH = 0.285;
const TILE = 0.274;
const SITE = 0.079; // spacing between qubits inside one chiplet
const tileAt = (c, r) => [(c - (COLS - 1) / 2) * PITCH, ((ROWS - 1) / 2 - r) * PITCH];
/** Centre of the qubit in column i (0–8) and row j (0–11) of the whole lattice. */
const qubitAt = (i, j) => {
  const [x, y] = tileAt(Math.floor(i / N), Math.floor(j / N));
  return [x + ((i % N) - 1) * SITE, y - ((j % N) - 1) * SITE];
};

/** Every pair of neighbours in the 9 × 12 grid. layer: which of four rounds of simultaneous gates it belongs to. */
function edges() {
  const list = [];
  for (let j = 0; j < ROWS * N; j++) {
    for (let i = 0; i < COLS * N; i++) {
      if (i + 1 < COLS * N) list.push({ a: [i, j], b: [i + 1, j], layer: i % 2, seam: i % N === N - 1 });
      if (j + 1 < ROWS * N) list.push({ a: [i, j], b: [i, j + 1], layer: 2 + (j % 2), seam: j % N === N - 1 });
    }
  }
  return list;
}

/** The dots on the mirrored back of a chiplet, on a staggered grid as in Rigetti's photographs. */
function dots(size) {
  const list = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) list.push([((i + 0.5) / 8 - 0.5) * size * 0.93, ((j + (i % 2 ? 0.72 : 0.28)) / 8 - 0.5) * size * 0.93]);
  return list;
}

/** The mirrored back: pale gold with a soft sheen across it, so twelve of them read as twelve separate mirrors. */
const chipletBack = (kit) => new THREE.MeshStandardMaterial({
  metalness: 0.72,
  roughness: 0.2,
  map: kit.texture(512, 512, (g, w) => {
    const sheen = g.createLinearGradient(0, 0, w, w);
    [[0, '#fffbe9'], [0.38, '#f8edc6'], [0.52, '#e3d3a0'], [0.8, '#efe2b4'], [1, '#d9c893']].forEach(([k, c]) => sheen.addColorStop(k, c));
    g.fillStyle = sheen;
    g.fillRect(0, 0, w, w);
    g.fillStyle = '#4b4632';
    dots(w).forEach(([x, y]) => { g.beginPath(); g.arc(x + w / 2, y + w / 2, 9.5, 0, Math.PI * 2); g.fill(); });
  }),
});

/** The processor facing +z, in four layers that can be pulled apart: frame, carrier with bumps, lattice, chiplets. */
function processor(kit) {
  const mirror = kit.paint(0xfff0c4, { metalness: 1, roughness: 0.13 });
  const tiles = [];
  const bumps = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const [x, y] = tileAt(c, r);
      const lean = [(noise(c * 5 + r) - 0.5) * 0.05, (noise(c * 7 + r + 9) - 0.5) * 0.05, 0]; // no two mirrors sit quite alike
      tiles.push({ p: [x, y, 0], r: lean });
      dots(TILE).forEach(([dx, dy], k) => { if (k % 2) bumps.push({ p: [x + dx, y + dy, 0.026] }); });
    }
  }
  const face = kit.instances(dome(new THREE.PlaneGeometry(TILE - 0.006, TILE - 0.006), 0.7).translate(0, 0, 0.0154), chipletBack(kit), tiles);
  face.castShadow = false;
  const chips = kit.group(
    kit.instances(kit.box(TILE, TILE, 0.03, mirror, 0.004).geometry, mirror, tiles),
    face,
  );

  const [w, h] = [COLS * PITCH, ROWS * PITCH];
  const carrier = kit.box(w + 0.09, h + 0.09, 0.03, kit.paint(0x56648a, { metalness: 0.95, roughness: 0.24 }), 0.006);
  dome(carrier.geometry, 0.35);
  carrier.receiveShadow = false;
  const traces = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.07, h + 0.07), new THREE.MeshStandardMaterial({
    transparent: true,
    metalness: 0.9,
    roughness: 0.3,
    map: kit.texture(960, 1240, (g, W, H) => {
      g.strokeStyle = '#d6ddf0';
      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
          const [cx, cy] = [((c + 0.5) / COLS) * W, ((r + 0.5) / ROWS) * H];
          g.lineWidth = 2.5;
          for (let k = -5; k <= 5; k++) {
            g.beginPath();
            g.moveTo(cx + k * 24, cy - 130);
            g.bezierCurveTo(cx + k * 24, cy - 60, cx + k * 9, cy - 60, cx + k * 9, cy);
            g.bezierCurveTo(cx + k * 9, cy + 60, cx + k * 24, cy + 60, cx + k * 24, cy + 130);
            g.stroke();
          }
          g.lineWidth = 4;
          g.strokeRect(cx - W / COLS / 2 + 9, cy - H / ROWS / 2 + 9, W / COLS - 18, H / ROWS - 18);
        }
      }
    }),
  }));
  traces.position.z = 0.0165;
  const base = kit.group(carrier, traces, kit.instances(new THREE.SphereGeometry(0.0095, 7, 4), 'steel', bumps));

  // the hidden side of the chiplets: 108 qubits (double rings) and 195 couplers (small squares on bars)
  const ringList = [];
  const discList = [];
  for (let i = 0; i < COLS * N; i++) {
    for (let j = 0; j < ROWS * N; j++) {
      const [x, y] = qubitAt(i, j);
      ringList.push({ p: [x, y, 0] });
      discList.push({ p: [x, y, 0], r: [Math.PI / 2, 0, 0] });
    }
  }
  const all = edges();
  const link = (k) => all.map(({ a, b, seam }) => {
    const [p, q] = [qubitAt(...a), qubitAt(...b)];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) - 0.052;
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.002];
    return k === 'bar' ? { p: mid, r: [0, 0, a[1] === b[1] ? 0 : Math.PI / 2], s: [len, seam ? 0.0095 : 0.007, 0.004] } : { p: mid, s: seam ? 1.15 : 1 };
  });
  const metal = kit.paint(0xffffff, { metalness: 0.75, roughness: 0.3 });
  const bars = kit.instances(new THREE.BoxGeometry(1, 1, 1), metal, link('bar').map((l) => ({ ...l, c: 0xffffff })));
  const loops = kit.instances(new THREE.TorusGeometry(0.0105, 0.0028, 4, 4, Math.PI * 2).rotateZ(Math.PI / 4), metal, link('loop').map((l) => ({ ...l, c: 0xffffff })));
  const ghost = kit.instances(new THREE.BoxGeometry(TILE, TILE, 0.006), kit.paint(0xb9c8e8, { metalness: 0.2, roughness: 0.1, opacity: 0.26 }), tiles.map(({ p }) => ({ p: [p[0], p[1], 0.008] })));
  ghost.castShadow = false;
  const lattice = kit.group(
    kit.instances(new THREE.TorusGeometry(0.0225, 0.0032, 6, 24), 'niobium', ringList),
    kit.instances(new THREE.CylinderGeometry(0.0135, 0.0135, 0.007, 20), 'niobium', discList),
    bars, loops, ghost,
  );

  const window = new THREE.Shape();
  const [W, H, R] = [w + 0.4, h + 0.4, 0.07];
  window.moveTo(-W / 2 + R, -H / 2).lineTo(W / 2 - R, -H / 2).quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R)
    .lineTo(W / 2, H / 2 - R).quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2)
    .lineTo(-W / 2 + R, H / 2).quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R)
    .lineTo(-W / 2, -H / 2 + R).quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
  const hole = new THREE.Path();
  const [iw, ih] = [w / 2 + 0.055, h / 2 + 0.055];
  hole.moveTo(-iw, -ih).lineTo(-iw, ih).lineTo(iw, ih).lineTo(iw, -ih).lineTo(-iw, -ih);
  window.holes.push(hole);
  const rim = kit.mesh(dome(new THREE.ExtrudeGeometry(window, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }), 0.5), 'gold');
  rim.position.z = -0.02;
  rim.receiveShadow = false;
  const screws = [];
  for (let k = 0; k < 7; k++) [-1, 1].forEach((s) => screws.push({ p: [s * (W / 2 - 0.055), ((k / 6) - 0.5) * (H - 0.13), 0.05], r: [Math.PI / 2, 0, 0] }));
  for (let k = 1; k < 5; k++) (k % 3 === 1 ? [-1, 1] : [1]).forEach((s) => screws.push({ p: [((k / 5) - 0.5) * (W - 0.13), s * (H / 2 - 0.055), 0.05], r: [Math.PI / 2, 0, 0] }));
  const frame = kit.group(
    rim, kit.at(kit.box(W, H, 0.07, 'goldMatte', 0.03), 0, 0, -0.08),
    kit.instances(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 6), 'steel', screws),
    kit.at(decal(kit, LOGO, 0.32), 0, -H / 2 + 0.076, 0.045),
  );

  kit.at(chips, 0, 0, 0.056);
  kit.at(lattice, 0, 0, 0.036);
  return { frame, base, lattice, chips, all, bars, loops, size: [W, H] };
}

const STAGES = [ // y, radius, metal
  [2.5, 1.3, 'aluminium'], [1.6, 1.16, 'gold'], [0.92, 1.03, 'gold'], [0.4, 0.98, 'gold'], [-0.1, 0.96, 'gold'],
];
const RIBBON_X = [-0.92, -0.42];

/** Accordion fold: straight, a few zigzags, straight. Returns [x, y] points from the top of a gap to its bottom. */
function fold(x, top, drop, folds, sway) {
  const pts = [[x, top], [x, top - drop * 0.3]];
  for (let k = 0; k < folds; k++) pts.push([x + (k % 2 ? sway : -sway), top - drop * (0.36 + (k / folds) * 0.42)]);
  pts.push([x, top - drop * 0.82], [x, top - drop]);
  return pts;
}

function refrigerator(kit) {
  const silver = twoSided(kit.paint(0xffffff, { metalness: 0.85, roughness: 0.28 }));
  silver.map = kit.texture(128, 8, (g, w, h) => { // printed signal lines, running the length of each ribbon
    g.fillStyle = '#d3d7dd';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 8; k++) { g.fillStyle = '#a4693f'; g.fillRect(8 + k * 15, 0, 5, h); }
  });
  const plates = new THREE.Group();
  const ribbons = new THREE.Group();
  const coax = [];
  const pins = [];
  const blocks = [];
  const flexPaths = [];

  STAGES.forEach(([y, r, m], i) => {
    const holes = Array.from({ length: 11 }, (_, k) => {
      const a = (k / 11) * Math.PI * 2 + 0.5 + i * 0.2;
      return [Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74, r * (k % 3 ? 0.045 : 0.085)];
    });
    plates.add(kit.at(kit.plate(r, i ? 0.05 : 0.075, m, { holes }), 0, y, 0));
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      pins.push({ p: [Math.cos(a) * r * 0.93, y + 0.045, Math.sin(a) * r * 0.93] });
    }
    const next = STAGES[i + 1];
    if (!next) return;
    const drop = y - next[0];
    for (let k = 0; k < 6; k++) { // support posts, with collars
      const a = (k / 6) * Math.PI * 2 + 0.28;
      const [x, z] = [Math.cos(a) * next[1] * 0.93, Math.sin(a) * next[1] * 0.93];
      plates.add(kit.rod([x, y, z], [x, next[0], z], 0.021, 'steel', 12));
      plates.add(kit.at(kit.cylinder(0.036, 0.09, k % 2 ? 'gold' : 'steel', { seg: 16 }), x, next[0] + 0.07, z));
    }
    // two banks of printed ribbons, edge-on, folded like an accordion
    [0.3, -0.3].forEach((z) => {
      const list = [];
      for (let k = 0; k < 13; k++) list.push(fold(kit.lerp(RIBBON_X[0], RIBBON_X[1], k / 12), y - 0.1, drop - 0.2, [6, 6, 5, 5][i], 0.05));
      if (z > 0) flexPaths.push(list.filter((_, k) => k % 3 === 0).map((p) => p.map(([x, py]) => [x, py, z + 0.108])));
      ribbons.add(kit.at(strips(kit, list, 0.2, silver), 0, 0, z));
      [y - 0.065, next[0] + 0.075].forEach((by) => {
        ribbons.add(kit.at(kit.box(0.6, 0.075, 0.27, 'gold', 0.012), -0.67, by, z));
        for (let k = 0; k < 9; k++) blocks.push({ p: [kit.lerp(-0.92, -0.42, k / 8), by, z + 0.137], r: [Math.PI / 2, 0, 0] });
      });
    });
    // round coax on the right, each with a single curl for slack
    for (let k = 0; k < 7; k++) {
      const x = 0.44 + k * 0.062;
      const z = 0.42 - k * 0.025;
      const cy = y - drop * 0.52;
      const R = Math.min(0.062, drop * 0.11);
      const curl = Array.from({ length: 13 }, (_, n) => {
        const a = -Math.PI / 2 + (n / 12) * Math.PI * 2;
        return [x + 0.0 + Math.cos(a) * R + R * 0.1, cy - Math.sin(a) * R, z + n * 0.004];
      });
      coax.push([[x, y - 0.03, z], [x, y - drop * 0.25, z], ...curl, [x, y - drop * 0.8, z], [x, next[0] + 0.03, z]]);
      [y - 0.09, next[0] + 0.1].forEach((by) => blocks.push({ p: [x, by, z], s: [1.6, 3.4, 1.6] }));
    }
  });

  // pulse-tube cooler: bellows, copper blocks and braided straps between the two warmest plates
  const cooler = new THREE.Group();
  const bellows = [];
  for (let k = 0; k <= 34; k++) bellows.push([k % 2 ? 0.088 : 0.068, 1.92 + (k / 34) * 0.5]);
  cooler.add(kit.lathe(bellows, 'steel', 40), kit.at(kit.cylinder(0.24, 0.1, 'copper'), 0, 2.4, 0), kit.at(kit.cylinder(0.28, 0.13, 'copper'), 0, 1.8, 0), kit.at(kit.cylinder(0.22, 0.08, 'copper'), 0, 1.93, 0));
  const braids = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    for (let n = -1; n <= 1; n++) {
      const p = (r, y) => [Math.cos(a + n * 0.055) * r, y, Math.sin(a + n * 0.055) * r];
      braids.push([p(0.21, 2.38), p(0.32, 2.32), p(0.37, 2.17), p(0.31, 2.05), p(0.21, 1.97)]);
      braids.push([p(0.27, 1.78), p(0.32, 1.73), p(0.32, 1.67), p(0.3, 1.63)]);
    }
  }
  cooler.add(kit.cables(braids, 0.019, 'copper', { seg: 16, sides: 7 }));

  // still, spiral heat exchangers and the stacked exchangers above the coldest plate
  cooler.add(kit.rod([0, 1.6, 0], [0, 0.92, 0], 0.032, 'steel'), kit.at(kit.cylinder(0.05, 0.1, 'darkMetal'), 0, 1.4, 0), kit.at(kit.cylinder(0.16, 0.14, 'steel'), 0, 1.03, 0), kit.at(kit.cylinder(0.12, 0.05, 'gold'), 0, 1.13, 0));
  [-0.13, 0.13].forEach((x) => {
    const pts = Array.from({ length: 90 }, (_, k) => { const a = (k / 89) * Math.PI * 2 * 6; return [x + Math.cos(a) * 0.075, 0.86 - (k / 89) * 0.19, Math.sin(a) * 0.075]; });
    cooler.add(kit.tube([...pts, [x + 0.05, 0.6, 0], [x + 0.05, 0.4, 0]], 0.011, 'steel', { seg: 220, sides: 6 }));
    for (let k = 0; k < 5; k++) cooler.add(kit.at(kit.cylinder(0.082, 0.034, k % 2 ? 'ceramic' : 'steel', { seg: 28 }), x, 0.31 - k * 0.058, 0));
    cooler.add(kit.at(kit.cylinder(0.1, 0.07, 'gold', { seg: 32 }), x, -0.03, 0));
  });

  ribbons.add(kit.cables(coax, 0.0085, 'steel', { seg: 46, sides: 5 }));
  ribbons.add(kit.instances(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 10), 'gold', blocks));

  const stack = kit.group(bake(kit, plates), kit.instances(new THREE.CylinderGeometry(0.017, 0.017, 0.03, 6), 'steel', pins), bake(kit, cooler));
  return { stack, ribbons, flexPaths };
}

/** Everything that hangs below the coldest plate and holds the processor. */
function cradle(kit) {
  const g = new THREE.Group();
  const add = (o, ...p) => g.add(kit.at(o, ...p));
  add(kit.box(0.12, 0.6, 0.12, 'gold', 0.012), 0, -0.4, -0.16);
  add(kit.box(1.3, 0.08, 0.12, 'gold', 0.012), 0, -0.61, -0.17);
  [-0.6, 0.6].forEach((x) => add(kit.cylinder(0.02, 0.5, 'steel', { seg: 14 }), x, -0.35, -0.17));
  [0, 1, 2].forEach((k) => add(kit.box(0.62, 0.066, 0.44, 'gold', 0.012), -0.66, -0.17 - k * 0.078, 0.05)); // ribbon clamps
  [0.27, 0.45, 0.63].forEach((x, k) => { // filters and amplifiers in the readout lines
    add(kit.cylinder(0.028, 0.08, 'gold', { seg: 14 }), x, -0.15, 0.1);
    add(kit.box(0.13, 0.2, 0.13, k % 2 ? 'goldMatte' : 'darkMetal', 0.014), x, -0.27, 0.1);
    add(kit.cylinder(0.028, 0.06, 'gold', { seg: 14 }), x, -0.39, 0.1);
    add(kit.box(0.09, 0.11, 0.09, 'steelBrushed', 0.012), x, -0.46, 0.1);
  });
  return bake(kit, g);
}

/** One electronics cabinet. Pulse units have rows of gold ports and blue cables; servers have vents and drives. */
function rack(kit, servers) {
  const g = new THREE.Group();
  const cable = [];
  const ports = [];
  const lamps = [];
  const [w, h, d] = [1.5, 3.7, 0.95];
  const post = (x, z) => g.add(kit.at(kit.box(0.08, h, 0.08, 'white', 0.015), x, 0, z));
  [-1, 1].forEach((x) => { post(x * (w / 2 - 0.04), d / 2 - 0.04); post(x * (w / 2 - 0.04), -d / 2 + 0.04); });
  g.add(kit.at(kit.box(w, 0.07, d, 'white', 0.02), 0, h / 2, 0), kit.at(kit.box(w, 0.1, d, 'white', 0.02), 0, -h / 2, 0));
  g.add(kit.at(kit.box(w - 0.1, h - 0.1, 0.02, 'grey', 0), 0, 0, -d / 2 + 0.03));
  for (let k = 0; k < 8; k++) {
    const y = h / 2 - 0.35 - k * 0.42;
    g.add(kit.at(kit.box(w - 0.19, 0.34, d * 0.86, 'darkMetal', 0.015), 0, y, -0.02));
    g.add(kit.at(kit.box(w - 0.19, 0.045, 0.03, 'aluminium', 0.008), 0, y - 0.142, d * 0.43 - 0.01));
    if (servers) for (let i = 0; i < 9; i++) g.add(kit.at(kit.box(0.105, 0.2, 0.03, i % 3 ? 'grey' : 'aluminium', 0), -0.56 + i * 0.12, y + 0.03, d * 0.43 - 0.01));
    for (let i = 0; i < (servers ? 0 : 14); i++) {
      const x = kit.lerp(-0.55, 0.42, i / 13);
      const z = d * 0.43 - 0.01;
      [0.075, -0.045].forEach((dy) => ports.push({ p: [x, y + dy, z], r: [Math.PI / 2, 0, 0] }));
      const side = 0.72 + (i % 3) * 0.02;
      cable.push([[x, y + (i % 2 ? 0.075 : -0.045), z], [x + 0.01, y + 0.02, z + 0.1 + (i % 4) * 0.012], [kit.lerp(x, side, 0.6), y - 0.03 + (i % 5) * 0.013, z + 0.13], [side, y + 0.12, z + 0.06], [side, Math.min(y + 0.42, h / 2 - 0.12), z + 0.03]]);
    }
    lamps.push({ p: [0.54, y + 0.06, d * 0.43 + 0.0], c: 0x7ff0d2 }, { p: [0.59, y + 0.06, d * 0.43], c: k % 3 ? 0x7ff0d2 : 0xffc070 });
  }
  return kit.group(
    bake(kit, g),
    ...(servers ? [] : [
      kit.cables(cable, 0.0115, kit.paint(0x2f63c9, { roughness: 0.45 }), { seg: 22, sides: 6 }),
      kit.instances(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 12), 'gold', ports),
    ]),
    kit.instances(new THREE.SphereGeometry(0.012, 10, 8), kit.paint(0xffffff, { emissive: 0.9 }), lamps),
  );
}

export function buildMachine(kit) {
  const { stack, ribbons, flexPaths } = refrigerator(kit);
  const holder = cradle(kit);
  const q = processor(kit);
  const QY = -1.66;
  const BIG = 1.3; // the processor is drawn far larger than life, or it would be a speck
  const qpu = kit.at(kit.group(q.frame, q.base, q.lattice, q.chips), 0, QY, 0.12);
  qpu.scale.setScalar(BIG);

  // the last cables: from the ribbon clamps and amplifiers, round behind, into both sides of the processor
  const tails = [];
  for (let k = 0; k < 13; k++) {
    const x = kit.lerp(-0.93, -0.4, k / 12);
    const y = QY + kit.lerp(-0.78, 0.7, k / 12);
    tails.push([[x, -0.36, 0.1], [x - 0.04, -0.52, 0.06], [-1.2 + k * 0.016, kit.lerp(-0.8, y, 0.5), 0], [-1.13 + k * 0.012, y - 0.1, 0.02], [-0.8, y, 0.06]]);
    tails.push([[0.24 + k * 0.034, -0.5, 0.1], [0.42 + k * 0.045, -0.6, 0.02], [1.2 - k * 0.016, kit.lerp(-0.8, y, 0.5), 0], [1.13 - k * 0.012, y - 0.1, 0.02], [0.8, y, 0.06]]);
  }
  holder.add(kit.cables(tails, 0.0105, 'steel', { seg: 36, sides: 6 }));

  // pulses that run down the front edge of the ribbons while that chapter is open
  const TRAIN = 4;
  const lanes = flexPaths.flatMap((stage) => stage.map((p) => new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), false, 'catmullrom', 0).getPoints(90)));
  const dash = kit.instances(new THREE.SphereGeometry(0.0135, 10, 8), kit.paint(ACCENT, { emissive: 1.2 }), Array.from({ length: lanes.length * TRAIN }, () => ({ p: [0, 0, 0] })));
  dash.castShadow = false;
  const matrix = new THREE.Matrix4();
  const cabinet = kit.at(kit.group(kit.at(rack(kit), 0.82, 0, 0), kit.at(rack(kit, true), -0.82, 0, 0)), 4.4, 0, 0);
  const signal = kit.group(dash);

  const color = new THREE.Color();
  const calm = new THREE.Color(0x9aa4b8);
  const seamCalm = new THREE.Color(0xc85a72);
  const lit = new THREE.Color(ACCENT);
  let painted = -1;
  const paintLinks = (t) => { // one of four gate layers opens at a time, as in a real circuit
    const phase = cycle(t * 0.1125) * 4;
    if (Math.abs(phase - painted) < 0.02) return;
    painted = phase;
    q.all.forEach(({ layer, seam }, i) => {
      const local = phase - layer;
      const on = local >= 0 && local < 1 ? Math.sin(local * Math.PI) : 0;
      color.copy(seam ? seamCalm : calm).lerp(lit, on);
      q.bars.setColorAt(i, color);
      q.loops.setColorAt(i, color);
    });
    q.bars.instanceColor.needsUpdate = true;
    q.loops.instanceColor.needsUpdate = true;
  };
  paintLinks(0.5);

  return {
    object: kit.group(stack, ribbons, holder, qpu, cabinet, signal),
    parts: {
      cold: { object: stack, explode: [0, 0, 0], anchor: [0.95, -0.1, 0.12] },
      ribbons: { object: ribbons, explode: [0, 0, 0], anchor: [-0.72, 1.2, 0.41] },
      holder: { object: holder },
      frame: { object: q.frame, explode: [0, 0, -0.42] },
      bumps: { object: q.base, explode: [0, 0, 0], anchor: [0.3, 0.12, 0.03] },
      lattice: { object: q.lattice, explode: [0, 0, 0.3], anchor: [0.1425, 0.0635, 0.01] },
      chip: { object: q.chips, explode: [0, 0, 0.62], anchor: [0.42, 0.42, 0.02] },
      control: { object: cabinet, anchor: [1.35, 0.7, 0.45] },
      signal: { object: signal },
    },
    shots: {
      hero: { pos: [0, 0.6, 14.7], look: [0, -0.42, 0] },
      cold: { pos: [2.7, 1.5, 7.2], look: [0, 0.95, 0], explode: 0 },
      ribbons: { pos: [-3.3, 1.75, 2.9], look: [-0.55, 1.24, 0.15], explode: 0 },
      chip: { pos: [0.95, -0.95, 4.6], look: [0, -1.66, 0.1], explode: 0 },
      stack: { pos: [3.5, -0.31, 2.6], look: [0, -1.68, 0.35], explode: 1, hide: ['holder'] },
      couplers: { pos: [0.12, -2.05, 2.36], look: [-0.1, -1.62, 0.2], explode: 0, hide: ['chip', 'frame', 'holder'] },
      control: { pos: [2.6, 0.8, 8.6], look: [4.4, 0, 0], explode: 0, hide: ['cold', 'ribbons', 'holder', 'frame', 'bumps', 'lattice', 'chip'] },
    },
    update({ t, chapter }) {
      cabinet.visible = chapter === 'control' || chapter === 'couplers';
      dash.visible = chapter === 'ribbons';
      if (dash.visible) {
        lanes.forEach((path, n) => {
          for (let k = 0; k < TRAIN; k++) {
            const v = path[Math.floor(cycle(t * 0.2 + k / TRAIN) * (path.length - 1))];
            dash.setMatrixAt(n * TRAIN + k, matrix.makeTranslation(v.x, v.y, v.z));
          }
        });
        dash.instanceMatrix.needsUpdate = true;
      }
      if (chapter === 'couplers' || chapter === 'stack') paintLinks(t);
    },
  };
}

/** One chiplet as seen from its circuit side: nine double-ringed qubits, square couplers, meandering resonators. */
function chipletFace(kit) {
  return kit.texture(512, 512, (g, w) => {
    g.fillStyle = '#7d8699';
    g.fillRect(0, 0, w, w);
    g.strokeStyle = '#2c3340';
    g.lineWidth = 7;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const [x, y] = [(i + 0.5) * (w / 3), (j + 0.5) * (w / 3)];
        g.beginPath();
        g.arc(x, y, 34, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = '#e4e8f2';
        g.beginPath();
        g.arc(x, y, 22, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 5;
        g.strokeRect(x + 74, y - 13, 26, 26);
        g.strokeRect(x - 13, y + 74, 26, 26);
        g.beginPath();
        for (let k = 0; k < 5; k++) { g.moveTo(x - 70, y - 72 + k * 9); g.lineTo(x - 34, y - 72 + k * 9); }
        g.stroke();
        g.lineWidth = 7;
      }
    }
    g.strokeStyle = '#d9deea';
    g.lineWidth = 8;
    g.strokeRect(8, 8, w - 16, w - 16);
  });
}

export function buildProcess(kit) {
  const { ramp, lerp, clamp } = kit;
  const R = 1.5;
  const P = 0.25;
  const S = 0.234;
  const TARGET = 0.62;

  const wafer = kit.group(kit.lathe([[0, -0.03], [R - 0.012, -0.03], [R, -0.018], [R, 0.018], [R - 0.012, 0.03], [0, 0.03]], 'silicon', 120));
  const filmMat = kit.paint(0xd3d9e6, { metalness: 0.9, roughness: 0.36, opacity: 0.99 });
  const film = kit.at(kit.cylinder(R - 0.02, 0.006, filmMat, { seg: 120 }), 0, 0.034, 0);
  dome(film.geometry, 0.3, 'y');
  const resistMat = kit.paint(0xb83a24, { roughness: 0.18, opacity: 0.6 });
  const resist = kit.at(kit.cylinder(R - 0.02, 0.012, resistMat, { seg: 120 }), 0, 0.045, 0);
  resist.castShadow = false;

  // chiplets on the wafer
  const sites = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (Math.hypot((Math.abs(i) + 0.5) * P, (Math.abs(j) + 0.5) * P) < R - 0.05) sites.push([i * P, j * P]);
  const count = sites.length;
  const good = sites.map((_, k) => noise(k + 3) > 0.17);
  const chosen = sites.map(([x, z], k) => ({ k, d: Math.hypot(x, z) })).filter(({ k }) => good[k]).sort((a, b) => a.d - b.d).slice(0, 12)
    .sort((a, b) => sites[a.k][1] - sites[b.k][1] || sites[a.k][0] - sites[b.k][0]);
  const slotOf = new Map(chosen.map(({ k }, n) => [k, n]));
  const flat = sites.map(([x, z]) => ({ p: [x, 0.035, z], c: 0xffffff }));
  const faceMat = new THREE.MeshStandardMaterial({ map: chipletFace(kit), metalness: 0.55, roughness: 0.3, transparent: true });
  const body = kit.instances(kit.box(S, 0.03, S, 'silicon', 0.004).geometry, 'silicon', flat);
  const face = kit.instances(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2).translate(0, 0.0165, 0), faceMat, flat);
  const back = kit.instances(new THREE.PlaneGeometry(S, S).rotateX(Math.PI / 2).translate(0, -0.0165, 0), chipletBack(kit), flat);
  [face, back, body].forEach((o) => { o.frustumCulled = false; });
  face.castShadow = false;

  // sputtering: a glowing niobium target that rains metal
  const target = kit.group(kit.cylinder(0.95, 0.09, 'niobium'), kit.at(kit.cylinder(1.02, 0.12, 'copper'), 0, 0.1, 0), kit.at(kit.cylinder(0.12, 1.6, 'steel'), 0, 0.95, 0));
  const plasma = kit.glow(0xd7577a, 2.6, 0.5);
  plasma.scale.set(2.8, 0.7, 1);
  const rain = kit.instances(new THREE.SphereGeometry(0.014, 8, 6), 'niobium', Array.from({ length: 150 }, () => ({ p: [0, 0, 0] })));

  // lithography: mask in a frame, and the light that falls through it
  const maskPlate = kit.group(
    kit.box(2.7, 0.05, 2.7, 'glass', 0.02),
    kit.instances(new THREE.BoxGeometry(S * 0.62, 0.008, S * 0.62), 'darkMetal', sites.map(([x, z]) => ({ p: [x * 0.86, -0.03, z * 0.86] }))),
    ...[-1, 1].flatMap((k) => [kit.at(kit.box(2.95, 0.1, 0.12, 'steelBrushed', 0.02), 0, 0, k * 1.41), kit.at(kit.box(0.12, 0.1, 2.95, 'steelBrushed', 0.02), k * 1.41, 0, 0)]),
  );
  const light = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.45, 1.15, 72, 1, true), twoSided(new THREE.MeshBasicMaterial({ color: 0x6d6bff, transparent: true, opacity: 0.2, depthWrite: false })));

  // a junction pair, hugely magnified
  const al = kit.paint(0xe6e8ea, { metalness: 1, roughness: 0.32 });
  const al2 = kit.paint(0xf3d9c4, { metalness: 1, roughness: 0.3 });
  const oxideMat = kit.paint(0x5f9dff, { roughness: 0.1, opacity: 0.6 });
  const strip = (w, d, m) => kit.mesh(new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0), m);
  const LZ = [-0.34, 0.34];
  const under = LZ.map((z) => kit.at(strip(1.0, 0.2, al), -0.32, 0.06, z));
  const skin = LZ.map((z) => kit.at(strip(1.03, 0.23, oxideMat), -0.32, 0.06, z));
  const over = LZ.map((z) => kit.at(strip(0.72, 0.2, al2), 0.54, 0.06, z));
  const step = LZ.map((z) => kit.at(strip(0.34, 0.2, al2), 0.07, 0.205, z)); // the part that climbs over the oxide
  const spark = LZ.map((z) => kit.at(kit.glow(ACCENT, 0.5, 0), 0.04, 0.28, z));
  const bridge = kit.at(kit.box(0.2, 0.09, 1.5, kit.paint(0xb83a24, { roughness: 0.2, opacity: 0.72 }), 0.015), 0.04, 0.72, 0);
  const vapour = kit.instances(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 6), al, Array.from({ length: 70 }, () => ({ p: [0, 0, 0] })));
  const zoom = kit.group(
    kit.box(2.5, 0.12, 1.7, 'silicon', 0.03),
    kit.at(kit.box(0.5, 0.06, 1.2, 'niobium', 0.012), -0.93, 0.09, 0), kit.at(kit.box(0.5, 0.06, 1.2, 'niobium', 0.012), 0.97, 0.09, 0),
    ...under, ...skin, ...over, ...step, ...spark, bridge, vapour,
  );

  // tuning: one bar per chiplet shows its junction resistance; it can only be raised
  const barMat = kit.paint(0xffffff, { metalness: 0.2, roughness: 0.4 });
  const bars = kit.instances(new THREE.CylinderGeometry(0.052, 0.052, 1, 20).translate(0, 0.5, 0), barMat, sites.map(([x, z]) => ({ p: [x, 0.05, z], c: 0xffffff })));
  const goal = new THREE.Mesh(new THREE.RingGeometry(R + 0.06, R + 0.09, 120).rotateX(-Math.PI / 2), twoSided(new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true })));
  const needles = [];
  for (let i = -5; i <= 5; i++) needles.push({ p: [0, -0.24, i * P + P / 2], r: [Math.PI, 0, 0] });
  const probe = kit.group(
    kit.box(0.2, 0.12, 3.2, 'gold', 0.02), kit.at(kit.box(0.34, 0.05, 3.3, 'pcb', 0.012), 0, 0.085, 0),
    kit.instances(new THREE.ConeGeometry(0.016, 0.36, 10), 'steel', needles),
    kit.at(kit.box(0.12, 0.12, 0.5, 'black', 0.02), 0, 0.16, 0),
  );

  // dicing saw
  const blade = kit.group(kit.mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.012, 64).rotateX(Math.PI / 2), 'steel'), kit.mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 40).rotateX(Math.PI / 2).translate(0, 0, -0.28), 'darkMetal'), kit.at(kit.box(0.36, 0.36, 0.7, 'white', 0.06), 0, 0, -0.85));
  const cuts = [];
  for (let i = -6; i <= 7; i++) {
    const v = (i - 0.5) * P;
    if (Math.abs(v) < R) { const len = 2 * Math.sqrt(R * R - v * v) - 0.05; cuts.push({ v, len, a: 0 }, { v, len, a: 1 }); }
  }
  const kerf = kit.instances(new THREE.BoxGeometry(1, 0.01, 0.014), kit.paint(0x0d1016, { roughness: 0.9 }), cuts.map(() => ({ p: [0, 0, 0] })));
  kerf.castShadow = false;

  // carrier with indium bumps, where the twelve good chiplets land face down
  const BIG = 2.35;
  const pitch = 0.262 * BIG;
  const slot = (n) => [(n % 4 - 1.5) * pitch, (Math.floor(n / 4) - 1) * pitch];
  const bumpList = [];
  for (let n = 0; n < 12; n++) { const [x, z] = slot(n); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) bumpList.push({ p: [x + (i - 2.5) * 0.088, 0.085, z + (j - 2.5) * 0.088], s: [1, 0.8, 1] }); }
  const carrier = kit.group(
    kit.box(4 * pitch + 0.24, 0.09, 3 * pitch + 0.24, kit.paint(0x66759c, { metalness: 0.95, roughness: 0.2 }), 0.015),
    kit.instances(new THREE.SphereGeometry(0.026, 14, 10), 'steel', bumpList),
  );

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const c = new THREE.Color();
  const soft = new THREE.Color(0xaeb4c0);
  const done = new THREE.Color(ACCENT);
  const start = sites.map((_, k) => TARGET * (0.42 + noise(k * 3.1) * 0.4)); // drawn with a cut-off axis, so the spread is easy to see
  const put = (mesh, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => mesh.setMatrixAt(i, m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), sc.set(sx, sy, sz)));

  const disc = kit.group(wafer, film, resist, bars, goal, kerf);
  return {
    object: kit.at(kit.group(disc, body, face, back, target, plasma, rain, maskPlate, light, zoom, probe, blade, carrier), 0, 0, 0),
    camera: { pos: [0, 2.7, 5.6], look: [0, 0.3, 0] },
    shots: [
      { pos: [0.3, 1.9, 6.0], look: [0, 0.62, 0] },
      { pos: [-1.5, 2.9, 5.2], look: [0, 0.4, 0] },
      { pos: [0.9, 2.3, 3.9], look: [0, 0.85, 0] },
      { pos: [-1.2, 2.5, 5.0], look: [0, 0.25, 0] },
      { pos: [1.4, 3.1, 4.7], look: [0, 0.15, 0] },
      { pos: [-1.1, 3.0, 4.2], look: [0, 0.05, 0] },
    ],
    update({ s, t }) {
      // 1 coat
      const coat = ramp(s, 0.25, 0.9);
      filmMat.opacity = coat;
      film.visible = coat > 0.01;
      target.position.y = 1.75 + ramp(s, 1.0, 1.14) * 3 + (1 - ramp(s, 0, 0.16)) * 0.6;
      target.visible = s < 1.14;
      const raining = ramp(s, 0.14, 0.24) * (1 - ramp(s, 0.84, 0.94));
      plasma.material.opacity = raining * 0.55;
      plasma.position.y = target.position.y - 0.12;
      plasma.visible = raining > 0.01;
      rain.visible = raining > 0.01;
      if (rain.visible) {
        for (let i = 0; i < rain.count; i++) {
          const f = cycle(t * 0.42 + noise(i));
          const a = noise(i + 400) * Math.PI * 2;
          const r = Math.sqrt(noise(i + 900)) * lerp(0.85, 1.4, f);
          put(rain, i, Math.cos(a) * r, lerp(1.68, 0.05, f), Math.sin(a) * r, 0, 0, 0, raining);
        }
        rain.instanceMatrix.needsUpdate = true;
      }

      // 2 print
      const printing = s > 0.95 && s < 2.1;
      const coated = ramp(s, 1.04, 1.2) * (1 - ramp(s, 1.62, 1.86));
      resistMat.opacity = coated * 0.62;
      resist.visible = coated > 0.01;
      const inPlace = ramp(s, 1.08, 1.28) * (1 - ramp(s, 1.6, 1.78));
      maskPlate.visible = printing && inPlace > 0.01;
      maskPlate.position.set(0, 1.18 + (1 - inPlace) * 2.6, 0);
      const flash = ramp(s, 1.28, 1.38) * (1 - ramp(s, 1.52, 1.6));
      light.visible = flash > 0.01;
      light.material.opacity = flash * 0.22;
      light.position.y = 0.6;

      // 3 the junction rises out of the wafer, magnified
      const lens = ramp(s, 1.98, 2.18) * (1 - ramp(s, 3.0, 3.14));
      zoom.visible = lens > 0.01;
      zoom.scale.setScalar(Math.max(0.001, lens));
      zoom.position.set(0, lerp(0.05, 0.72, lens), 0);
      const first = ramp(s, 2.2, 2.4);
      const oxide = ramp(s, 2.42, 2.56);
      const second = ramp(s, 2.58, 2.8);
      under.forEach((o) => { o.scale.y = Math.max(0.001, first * 0.13); });
      skin.forEach((o) => { o.scale.y = 0.13 + 0.02 * oxide; o.visible = oxide > 0.01; });
      oxideMat.opacity = oxide * 0.6;
      over.forEach((o) => { o.scale.y = Math.max(0.001, second * 0.145); o.visible = second > 0.01; });
      step.forEach((o) => { o.scale.y = Math.max(0.001, second * 0.13); o.visible = second > 0.01; });
      spark.forEach((o) => { o.material.opacity = ramp(s, 2.8, 2.92) * (0.75 + 0.2 * Math.sin(t * 2.4)); });
      bridge.position.y = 0.72 + ramp(s, 2.8, 2.92) * 1.6;
      bridge.visible = s < 2.92;
      const flow = first < 1 ? ramp(s, 2.16, 2.24) * (1 - ramp(s, 2.36, 2.42)) : ramp(s, 2.55, 2.62) * (1 - ramp(s, 2.76, 2.82));
      const tilt = first < 1 ? 1 : -1;
      vapour.visible = flow > 0.01;
      if (vapour.visible) {
        for (let i = 0; i < vapour.count; i++) {
          const f = cycle(t * 0.7 + noise(i));
          const h = lerp(1.7, 0.12, f);
          put(vapour, i, (noise(i + 50) - 0.5) * 2 - tilt * h * 0.42, h, (noise(i + 90) - 0.5) * 1.3, 0, 0, tilt * 0.4, flow);
        }
        vapour.instanceMatrix.needsUpdate = true;
      }

      // 4 tune
      const probing = ramp(s, 3.1, 3.24) * (1 - ramp(s, 3.86, 3.98));
      const px = lerp(-1.75, 1.75, clamp((s - 3.24) / 0.6));
      probe.visible = probing > 0.01;
      probe.position.set(px, 0.98 + (1 - probing) * 2, 0);
      const shown = ramp(s, 3.12, 3.24) * (1 - ramp(s, 4.0, 4.1));
      bars.visible = shown > 0.01;
      goal.visible = bars.visible;
      goal.material.opacity = shown * 0.8;
      goal.position.y = 0.05 + TARGET;
      if (bars.visible) {
        for (let k = 0; k < count; k++) {
          const raised = ramp(px, sites[k][0] - 0.05, sites[k][0] + 0.4);
          put(bars, k, sites[k][0], 0.05, sites[k][1], 0, 0, 0, 1, Math.max(0.001, lerp(start[k], TARGET, raised) * shown), 1);
          bars.setColorAt(k, c.copy(soft).lerp(done, raised));
        }
        bars.instanceMatrix.needsUpdate = true;
        bars.instanceColor.needsUpdate = true;
      }

      // 5 cut
      const sawA = clamp((s - 4.14) / 0.22);
      const sawB = clamp((s - 4.38) / 0.22);
      const sawing = ramp(s, 4.06, 4.14) * (1 - ramp(s, 4.6, 4.68));
      blade.visible = sawing > 0.01;
      const along = sawB > 0 ? sawB : sawA;
      const swing = Math.sin(along * Math.PI * 7) * 1.3;
      blade.position.set(sawB > 0 ? lerp(-1.5, 1.5, along) : swing, 0.42 + (1 - sawing) * 2.4, sawB > 0 ? swing : lerp(-1.5, 1.5, along));
      blade.rotation.set(0, sawB > 0 ? Math.PI / 2 : 0, 0);
      kerf.visible = sawA > 0;
      if (kerf.visible) {
        cuts.forEach(({ v: at, len, a }, i) => {
          const cut = ramp((a ? sawB : sawA) * 3.3 - 1.65, at - 0.02, at + 0.1);
          put(kerf, i, a ? at : 0, 0.055, a ? 0 : at, 0, a ? Math.PI / 2 : 0, 0, Math.max(0.001, len * cut), 1, 1);
        });
        kerf.instanceMatrix.needsUpdate = true;
      }

      // wafer and chiplets
      const sink = ramp(s, 2.0, 2.2) * (1 - ramp(s, 3.0, 3.16));
      const away = ramp(s, 5.0, 5.25);
      const y0 = -sink * 0.75;
      disc.position.y = y0 - away * 3.4;
      disc.visible = away < 0.99;
      const printed = ramp(s, 1.62, 1.9);
      faceMat.opacity = printed;
      face.visible = printed > 0.01;
      body.visible = s > 4;
      back.visible = s > 4;
      const sorted = ramp(s, 4.62, 4.74);
      for (let k = 0; k < count; k++) {
        const [x, z] = sites[k];
        const n = slotOf.get(k);
        let y = 0.022 + y0;
        if (n === undefined) {
          y -= away * 3.4;
          put(body, k, x, y, z, 0, 0, 0, away < 1 ? 1 : 0.0001);
        } else {
          const lift = ramp(s, 4.7 + n * 0.012, 4.88 + n * 0.012);
          const go = ramp(s, 5.02 + n * 0.022, 5.34 + n * 0.022);
          const drop = ramp(s, 5.42 + n * 0.03, 5.6 + n * 0.03);
          const [sx, sz] = slot(n);
          const big = lerp(1, BIG, go);
          y = lerp(lerp(y, 0.62, lift), lerp(1.15, 0.135 + 0.0165 * BIG, drop), go);
          put(body, k, lerp(x, sx, go), y, lerp(z, sz, go), go * Math.PI, 0, 0, big);
        }
        face.setMatrixAt(k, m);
        back.setMatrixAt(k, m);
        face.setColorAt(k, c.setScalar(good[k] ? 1 : lerp(1, 0.28, sorted)));
      }
      [body, face, back].forEach((o) => { o.instanceMatrix.needsUpdate = true; });
      face.instanceColor.needsUpdate = true;

      // 6 flip and press
      const arrive = ramp(s, 5.0, 5.25);
      carrier.visible = arrive > 0.01;
      carrier.position.y = lerp(-2.2, 0, arrive);
    },
  };
}

const PINK = 0xff7d9c;

/** A line of beads that can carry a travelling pulse. */
function wave(kit, color, n = 150) {
  const mesh = kit.instances(new THREE.SphereGeometry(0.019, 8, 6), kit.paint(color, { emissive: 1.1 }), Array.from({ length: n }, () => ({ p: [0, 0, 0] })));
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  return {
    mesh,
    /** head: distance of the pulse front from (x, y, z) along direction (dx, dz); beads past `stop` vanish. */
    place(x, y, z, dx, dz, head, { len = 1.5, amp = 0.22, cycles = 6, stop = 2, side = 0 }) {
      let any = false;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const d = head - f * len;
        const on = d > 0 && d < stop ? 1 : 0;
        any ||= Boolean(on);
        const env = Math.sin(f * Math.PI) ** 2;
        const lift = amp * env * (cycles ? Math.sin(f * Math.PI * 2 * cycles) : 1);
        m.makeScale(on, on, on).setPosition(x + dx * d + lift * side, y + lift * (1 - side), z + dz * d);
        mesh.setMatrixAt(i, m);
      }
      mesh.visible = any;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Two neighbouring qubits on different chiplets, and the coupler that bridges the seam between them. */
export function buildCore(kit) {
  const { ramp, lerp, clamp } = kit;
  const QX = 1.32;
  const g = new THREE.Group();
  const chipGlass = kit.paint(0x9fb8ec, { roughness: 0.08, metalness: 0.1, opacity: 0.17 });
  const nb = kit.paint(0xaab4cb, { metalness: 1, roughness: 0.22 });

  g.add(kit.at(kit.box(6.6, 0.14, 4.4, kit.paint(0x2b3350, { metalness: 0.9, roughness: 0.32 }), 0.04), 0, -0.42, 0));
  [-1, 1].forEach((k) => {
    const slab = kit.at(kit.box(2.54, 0.12, 3.5, chipGlass, 0.02), k * QX, 0.075, 0);
    slab.castShadow = false;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.54, 0.12, 3.5)), new THREE.LineBasicMaterial({ color: 0xffc4d2, transparent: true, opacity: 0.5 }));
    edge.position.copy(slab.position);
    g.add(slab, edge);
  });
  const bumps = [];
  [-1, 1].forEach((k) => { for (let i = -3; i <= 3; i++) [-1.5, 1.5].forEach((z) => bumps.push({ p: [k * QX + i * 0.36, -0.17, z], s: [1, 1.4, 1] })); for (let i = -2; i <= 2; i++) if (i) [-1.12, 1.12].forEach((dx) => bumps.push({ p: [k * QX + dx, -0.17, i * 0.6], s: [1, 1.4, 1] })); });
  g.add(kit.instances(new THREE.SphereGeometry(0.07, 18, 14), 'steel', bumps));

  // each qubit: a round island in a ring, with a meandering readout resonator behind it
  const meander = (x) => {
    const pts = [[x, -0.02, -0.5]];
    for (let k = 0; k < 6; k++) pts.push([x + (k % 2 ? -0.36 : 0.36), -0.02, -0.62 - k * 0.1], [x + (k % 2 ? -0.36 : 0.36), -0.02, -0.67 - k * 0.1]);
    pts.push([x, -0.02, -1.26], [x, -0.02, -1.32]);
    return pts;
  };
  const pads = new THREE.Group();
  [-QX, QX].forEach((x) => {
    pads.add(kit.at(kit.cylinder(0.27, 0.035, nb, { seg: 56 }), x, -0.005, 0), kit.at(kit.torus(0.4, 0.035, nb, 80), x, -0.005, 0), kit.at(kit.box(0.2, 0.03, 0.05, nb, 0.008), x - 0.33, -0.005, 0));
  });
  g.add(bake(kit, pads));
  const res = [-QX, QX].map((x) => { const m = kit.paint(0xc8d0e4, { metalness: 0.6, roughness: 0.3, emissive: 0 }); m.emissive.set(PINK); g.add(kit.tube(meander(x), 0.016, m, { seg: 150, sides: 6 })); return m; });

  // the coupler: starts on the left chiplet, drops through a bump, crosses the seam on the carrier and climbs back
  const gold = kit.paint(0xffc561, { metalness: 0.9, roughness: 0.25, emissive: 0 });
  gold.emissive.set(PINK);
  const track = kit.group(
    kit.at(kit.box(0.34, 0.035, 0.09, gold, 0.01), -0.76, -0.005, 0),
    kit.at(kit.box(0.045, 0.035, 0.34, gold, 0.008), -0.6, -0.005, 0), kit.at(kit.box(0.045, 0.035, 0.34, gold, 0.008), -0.32, -0.005, 0),
    ...[-0.15, 0.15].map((z) => kit.at(kit.box(0.3, 0.035, 0.045, gold, 0.008), -0.46, -0.005, z)),
    kit.at(kit.box(0.2, 0.035, 0.09, gold, 0.01), -0.22, -0.005, 0),
    kit.at(kit.cylinder(0.075, 0.33, gold, { seg: 24 }), -0.15, -0.17, 0), kit.at(kit.cylinder(0.075, 0.33, gold, { seg: 24 }), 0.42, -0.17, 0),
    kit.at(kit.box(0.72, 0.035, 0.12, gold, 0.01), 0.135, -0.335, 0), kit.at(kit.box(0.5, 0.035, 0.09, gold, 0.01), 0.68, -0.005, 0),
  );
  const junctions = kit.instances(new THREE.BoxGeometry(0.075, 0.06, 0.075), kit.paint(0xffffff, { roughness: 0.4 }), [-0.15, 0.15].map((z) => ({ p: [-0.46, 0.0, z] })));
  const bond = kit.beam([-QX + 0.42, 0.02, 0], [QX - 0.42, 0.02, 0], { color: PINK, r: 0.13, k: 0 });
  const burst = kit.at(kit.glow(PINK, 1.6, 0), -0.46, 0.1, 0);
  g.add(bake(kit, track), junctions, bond, burst);

  // wiring on the carrier: two drive lines and a flux line from the front, one readout line along the back
  const lines = [[[-QX, -0.34, 2.15], [-QX, -0.34, 0.5]], [[QX, -0.34, 2.15], [QX, -0.34, 0.5]], [[-0.46, -0.34, 2.15], [-0.46, -0.34, 0.24]], [[-3.2, -0.34, -1.85], [3.2, -0.34, -1.85]]];
  g.add(kit.cables(lines, 0.014, 'gold', { seg: 4, sides: 6 }));

  // share of 0 (blue) and 1 (orange) drawn as a ring of ticks round each qubit
  const TICKS = 48;
  const rings = [-QX, QX].map((x) => {
    const o = kit.instances(new THREE.BoxGeometry(0.03, 0.03, 0.12), kit.paint(0xffffff, { emissive: 0.0, roughness: 0.4 }), Array.from({ length: TICKS }, (_, i) => {
      const a = (i / TICKS) * Math.PI * 2;
      return { p: [x + Math.sin(a) * 0.62, 0.17, -Math.cos(a) * 0.62], r: [0, -a, 0], c: ZERO };
    }));
    o.material = new THREE.MeshBasicMaterial();
    o.castShadow = false;
    g.add(o);
    return o;
  });

  const blochs = [-QX, QX].map((x) => {
    const b = kit.blochSphere({ color: 0xffffff });
    const pole = (y, color) => kit.at(kit.sphere(0.06, kit.paint(color, { emissive: 0.9 }), 16), 0, y, 0);
    const o = kit.group(b.object, pole(1, ZERO), pole(-1, ONE));
    o.scale.setScalar(0.6);
    o.position.set(x, 1.12, 0);
    g.add(o);
    return b;
  });

  // measured pairs pile up in four columns. Sampled from the exact state with the published error rates.
  const SHOTS = 72;
  const shots = Array.from({ length: SHOTS }, (_, i) => {
    let a = noise(i * 1.7 + 2) < 0.5 ? 0 : 1;
    let b = a;
    if (noise(i * 2.3 + 71) < 0.045) a = 1 - a;
    if (noise(i * 3.7 + 19) < 0.045) b = 1 - b;
    return [a, b];
  });
  const height = [0, 0, 0, 0];
  const cubes = shots.map(([a, b]) => {
    const col = a * 2 + b;
    const n = height[col]++;
    return { p: [(col - 1.5) * 0.33 + ((n % 3) - 1) * 0.092, 0.56 + Math.floor(n / 3) * 0.092, -0.7], c: a === b ? (a ? ONE : ZERO) : 0xb7bdca };
  });
  const pile = kit.instances(kit.box(0.082, 0.082, 0.1, 'white', 0.012).geometry, kit.paint(0xffffff, { roughness: 0.5 }), cubes);
  const label = (text, x) => {
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, map: kit.texture(128, 64, (c, w, h) => { c.fillStyle = '#ffffff'; c.font = '600 46px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2); }) }));
    o.scale.set(0.44, 0.22, 1);
    return kit.at(o, x, 0.36, -0.7);
  };
  const names = kit.group(...['00', '01', '10', '11'].map((s, i) => label(s, (i - 1.5) * 0.33)));
  g.add(pile, names);

  const drive = [wave(kit, 0xffffff), wave(kit, 0xffffff)];
  const flux = wave(kit, PINK);
  const tone = wave(kit, 0xffd9a0, 130);
  g.add(...drive.map((d) => d.mesh), flux.mesh, tone.mesh);

  const m = new THREE.Matrix4();
  const blue = new THREE.Color(ZERO);
  const orange = new THREE.Color(ONE);
  const state = { x: 0, y: 0, z: 1 };
  const share = (k, p0) => {
    for (let i = 0; i < TICKS; i++) rings[k].setColorAt(i, i < Math.round(p0 * TICKS) ? blue : orange);
    rings[k].instanceColor.needsUpdate = true;
  };

  return {
    object: kit.at(g, 0, -0.2, 0),
    camera: { pos: [0, 2.7, 7.2], look: [0, 0.35, 0] },
    shots: [
      { pos: [-0.6, 2.6, 7.4], look: [0, 0.4, 0] },
      { pos: [0.9, 2.2, 6.9], look: [0, 0.42, 0.1] },
      { pos: [0.4, 2.7, 5.5], look: [0, 0.3, 0] },
      { pos: [0, 2.3, 6.9], look: [0, 0.45, 0] },
    ],
    update({ step, p, t }) {
      Object.assign(state, { x: 0, y: 0, z: 1 });
      if (step === 0) { // cooling: a hot qubit is a blur of 0 and 1, a cold one is simply 0
        const cold = ramp(p, 0.05, 0.75);
        const wobble = (1 - cold) * 0.5;
        Object.assign(state, { x: Math.sin(t * 2.1) * wobble * 0.5, y: Math.cos(t * 1.7) * wobble * 0.5, z: lerp(0.2, 1, cold) });
      } else if (step === 1) { // rotation by up to 90° about y
        const a = ramp(p, 0.3, 0.72) * (Math.PI / 2);
        Object.assign(state, { x: Math.sin(a), z: Math.cos(a) });
      }
      const turn = step === 2 ? Math.PI * ramp(p, 0.3, 0.8) : 0; // controlled phase built up so far
      if (step === 2) Object.assign(state, { x: (1 + Math.cos(turn)) / 2, y: Math.sin(turn) / 2, z: 0 });
      const seenOne = step === 3 ? ramp(p, 0.42, 0.5) * (1 - ramp(p, 0.56, 0.62)) : 0; // one run, shown slowly
      const outcome = shots[0][0] ? -1 : 1;
      if (step === 3) Object.assign(state, { x: 0, y: 0, z: outcome * seenOne });
      blochs.forEach((b) => b.set(state));
      share(0, (1 + state.z) / 2);
      share(1, (1 + state.z) / 2);

      const driving = step === 1 ? clamp((p - 0.06) / 0.7) * 3.3 : 0;
      drive[0].place(-QX, 0.0, 2.2, 0, -1, driving, { len: 1.6, amp: 0.2, cycles: 5, stop: 1.75, side: 0.85 });
      drive[1].place(QX, 0.0, 2.2, 0, -1, step === 3 ? clamp(p / 0.3) * 3.4 : driving, { len: 1.6, amp: 0.2, cycles: 5, stop: 1.75, side: 0.85 });

      const open = step === 2 ? ramp(p, 0.26, 0.42) * (1 - ramp(p, 0.68, 0.84)) : 0;
      flux.place(-0.46, -0.12, 2.2, 0, -1, step === 2 ? clamp((p - 0.04) / 0.8) * 3.9 : 0, { len: 2.0, amp: 0.34, cycles: 0, stop: 1.95 });
      gold.emissiveIntensity = open * 0.9;
      bond.intensity(open * (1.1 + 0.15 * Math.sin(t * 5)));
      burst.material.opacity = open * 0.7;

      const listening = step === 3 ? clamp((p - 0.24) / 0.5) * 9 : 0;
      tone.place(-3.2, -0.12, -1.85, 1, 0, listening, { len: 2.4, amp: 0.16, cycles: 9, stop: 6.4 });
      res.forEach((r, k) => { const d = listening - (k ? 4.52 : 1.88); r.emissiveIntensity = ramp(d, 0, 0.6) * (1 - ramp(d, 2.2, 3)) * 0.9; });

      const counted = step === 3 ? ramp(p, 0.58, 0.97) * SHOTS : 0;
      pile.visible = counted > 0;
      names.visible = step === 3 && p > 0.52;
      if (pile.visible) {
        cubes.forEach(({ p: [x, y, z] }, i) => {
          const f = clamp(counted - i);
          pile.setMatrixAt(i, m.makeScale(f || 0.0001, f || 0.0001, f || 0.0001).setPosition(x, y + (1 - f) * 0.5, z));
        });
        pile.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
