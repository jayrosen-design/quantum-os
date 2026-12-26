// Atom Computing AC1000, as a museum-style cutaway. No picture of its inside has been published, so the layout follows
// the diagrams and text of the company's papers: a trap 30 cm below the atom array, a green lattice that lifts atoms up,
// an objective looking up from under the array, and two bow-tie mirror cavities crossing at the atoms (arXiv 2401.16177).
// Cut metal is painted pale green. Infrared cavity light (784 nm) is shown in rose and amber, as in the papers.
import { arrowGeo, bake, bump, lightRods, optic, pathLight, seeded, sparks, waistGeo } from '../infleqtion/model.js';
import { loadLogo, nameplate } from '../../core/logos.js';

const LOGO = await loadLogo('atom-white');
const GREEN = 0x35f08a; // 532 and 556 nm
const VIOLET = 0x7a5cff; // 399 nm
const ROSE = 0xff5570;
const AMBER = 0xffb14a;
const ATOM = 0xd6ffe6;
const ZERO = 0x5b8cff;
const ONE = 0xe8663d;

const SLAB = -2.56; // top of the base
const MOT = -1.62; // height of the lower trap
const SCI = 1.12; // height of the atom array
const FLOOR = -0.74; // optics floor between them
const PITCH = 0.0185; // spacing of the 35 × 35 array in the machine
const SIDE = 35;

/* Parts */

const cutPaint = (kit) => {
  const m = kit.paint(0x8fe3b2, { roughness: 0.6 });
  m.side = kit.THREE.DoubleSide;
  return m;
};

/** Turned shell with a wedge cut out of its front. The profile is a closed loop: up the outside, down the inside. */
function cutShell(kit, profile, open, cut, material = 'steel') {
  const { THREE } = kit;
  const half = (open / 2) * (Math.PI / 180);
  const points = [...profile, profile[0]].map(([r, y]) => new THREE.Vector2(r, y));
  const shell = kit.mesh(new THREE.LatheGeometry(points, 88, half, Math.PI * 2 - 2 * half), material);
  const face = new THREE.ShapeGeometry(new THREE.Shape(points));
  const caps = [half, -half].map((phi) => { const c = kit.mesh(face, cut); c.rotation.y = phi - Math.PI / 2; return c; });
  return kit.group(shell, ...caps);
}

/** Radial vacuum port at a compass angle (0 faces the viewer), from radius r0 to r1. */
function port(kit, degrees, y, r, r0, r1) {
  const g = kit.group(
    kit.at(kit.cylinder(r, r1 - r0, 'steel', { seg: 40 }), 0, (r0 + r1) / 2, 0), kit.at(kit.cylinder(r * 1.45, 0.07, 'steel', { seg: 48 }), 0, r1 - 0.04, 0),
    kit.at(kit.cylinder(r * 1.38, 0.016, 'copper', { seg: 48 }), 0, r1 + 0.003, 0), kit.at(kit.lathe([[r * 0.95, 0], [r * 1.45, 0], [r * 1.45, 0.07], [r * 0.95, 0.07], [r * 0.95, 0]], 'steel', 48), 0, r1 + 0.012, 0),
    kit.at(kit.cylinder(r * 0.96, 0.03, 'sapphire', { seg: 40 }), 0, r1 + 0.03, 0),
    ...Array.from({ length: 10 }, (_, i) => kit.at(kit.cylinder(0.016, 0.03, 'steel', { seg: 6 }), Math.cos(i * 0.6283) * r * 1.22, r1 + 0.095, Math.sin(i * 0.6283) * r * 1.22)),
  );
  g.rotation.set(Math.PI / 2, degrees * (Math.PI / 180), 0, 'YXZ');
  g.position.y = y;
  return g;
}

function ionPump(kit) {
  const collar = kit.at(kit.cylinder(0.25, 0.1, 'steel'), -1.0, 0, 0);
  collar.rotation.z = Math.PI / 2;
  const g = kit.group(kit.rod([-0.74, 0, 0], [-1.3, 0, 0], 0.16, 'steel', 40), collar, kit.at(kit.box(0.62, 0.78, 0.66, 'steelBrushed', 0.06), -1.56, 0, 0), kit.at(kit.box(0.4, 0.5, 0.72, 'black', 0.03), -1.56, 0, 0));
  g.position.y = MOT;
  return bake(kit, kit.group(g));
}

function lowerChamber(kit, cut) {
  const shell = cutShell(kit, [[0.2, -0.56], [0.52, -0.56], [0.58, -0.54], [0.74, -0.42], [0.8, -0.28], [0.8, 0.28], [0.74, 0.42], [0.55, 0.53], [0.3, 0.57], [0.3, 0.66], [0.13, 0.66],
    [0.13, 0.5], [0.45, 0.45], [0.64, 0.33], [0.7, 0.22], [0.7, -0.22], [0.64, -0.34], [0.48, -0.44], [0.2, -0.46]], 88, cut);
  shell.position.y = MOT;
  const winding = Array.from({ length: 37 }, (_, i) => [0.66 + 0.018 * Math.abs(Math.sin((i / 36) * Math.PI * 4)), -0.07 + (i / 36) * 0.14]);
  const coils = [-1, 1].map((s) => cutShell(kit, [...winding, [0.42, 0.07], [0.42, -0.07]], 88, cut, 'copper'));
  coils.forEach((c, i) => { c.position.y = MOT + (i ? 1 : -1) * 0.69; });
  const source = kit.lathe([[0.17, 0.74], [0.17, 0.98], [0.28, 0.98], [0.28, 1.14], [0.21, 1.16], [0.21, 1.5], [0.26, 1.52], [0.26, 1.72], [0.17, 1.76], [0.17, 1.98], [0.1, 2.0], [0, 2.0]], 'aluminium', 48);
  source.rotation.z = -Math.PI / 2;
  source.position.y = MOT;
  const fibre = kit.paint(0x2f8f63, { roughness: 0.5 });
  const launchers = [57, -57, 123, -123].flatMap((deg) => {
    const a = deg * (Math.PI / 180);
    const at = (r, y = MOT) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const l = kit.lathe([[0.15, 0], [0.18, 0.02], [0.18, 0.12], [0.15, 0.14], [0.15, 0.36], [0.09, 0.42], [0.09, 0.5], [0.03, 0.52], [0, 0.52]], 'black', 36);
    l.quaternion.setFromUnitVectors(new kit.THREE.Vector3(0, 1, 0), kit.vec(at(1, 0)).normalize());
    l.position.set(...at(1.2));
    return [port(kit, deg, MOT, 0.17, 0.74, 1.0), l, kit.rod(at(1.42), at(1.42, SLAB), 0.035, 'steel'),
      kit.tube([at(1.72), at(1.88, MOT - 0.08), at(1.95, MOT - 0.5), at(1.8, SLAB + 0.04)], 0.018, fibre, { seg: 30 })];
  });
  return bake(kit, kit.group(shell, ...coils, source, port(kit, 180, MOT, 0.17, 0.74, 1.0), ...launchers,
    kit.at(kit.cylinder(0.3, 0.05, 'steel'), 0, MOT - 0.6, 0), kit.at(kit.cylinder(0.17, 0.24, 'steel', { open: true }), 0, MOT - 0.72, 0)));
}

function liftTube(kit, cut) {
  const outer = [];
  for (let y = -0.98; y < -0.86; y += 0.02) outer.push([0.3, y]);
  for (let i = 0; i <= 28; i++) outer.push([0.19 + 0.025 * Math.abs(Math.sin((i / 28) * Math.PI * 7)), -0.84 + (i / 28) * 0.36]); // bellows
  outer.push([0.3, -0.46], [0.3, -0.31], [0.13, -0.31], [0.13, -0.98]);
  return bake(kit, cutShell(kit, outer, 130, cut));
}

function upperChamber(kit, cut) {
  const shell = cutShell(kit, [[0.13, -0.3], [0.34, -0.3], [0.35, -0.29], [0.35, -0.2], [1.12, -0.2], [1.2, -0.13], [1.2, 1.73], [1.33, 1.74], [1.34, 1.75], [1.34, 1.83], [1.33, 1.84], [1.34, 1.85], [1.34, 1.94], [1.33, 1.95], [0.36, 1.95], [0.36, 2.05], [0.16, 2.05],
    [0.16, 1.83], [1.06, 1.83], [1.1, 1.79], [1.1, -0.05], [1.06, -0.09], [0.13, -0.09]], 128, cut);
  const bolts = Array.from({ length: 17 }, (_, i) => {
    const a = (72 + (i / 16) * 216) * (Math.PI / 180);
    return kit.at(kit.cylinder(0.034, 0.27, 'steelBrushed', { seg: 6 }), Math.sin(a) * 1.27, 1.845, Math.cos(a) * 1.27);
  });
  return bake(kit, kit.group(shell, ...bolts, port(kit, 90, SCI, 0.24, 1.14, 1.4), port(kit, -90, SCI, 0.24, 1.14, 1.4), port(kit, 180, SCI, 0.3, 1.14, 1.4), port(kit, 130, SCI, 0.2, 1.14, 1.4), port(kit, -130, SCI, 0.2, 1.14, 1.4)));
}

/** Pair of coils whose steady field runs across the array. */
function fieldCoils(kit) {
  const winding = Array.from({ length: 49 }, (_, i) => [0.92 + 0.018 * Math.abs(Math.sin((i / 48) * Math.PI * 5)), -0.1 + (i / 48) * 0.2]);
  const g = new kit.THREE.Group();
  [-1, 1].forEach((s) => {
    const c = kit.group(kit.lathe([...winding, [0.68, 0.1], [0.68, -0.1], winding[0]], 'copper', 96));
    for (let i = 0; i < 6; i++) {
      const clamp = kit.box(0.14, 0.26, 0.34, 'black', 0.015);
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      clamp.position.set(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8);
      clamp.rotation.y = -a + Math.PI / 2;
      c.add(clamp);
    }
    c.rotation.z = Math.PI / 2;
    c.position.set(s * 1.68, SCI, 0);
    g.add(c);
  });
  return bake(kit, g);
}

/** Bronze objective looking up at the array. Atoms arrive through the small opening in its middle. */
function objective(kit) {
  return bake(kit, kit.group(
    kit.lathe([[0.1, 0], [0.4, 0], [0.42, 0.02], [0.42, 0.13], [0.36, 0.15], [0.36, 0.5], [0.42, 0.52], [0.42, 0.6], [0.44, 0.61], [0.44, 0.71], [0.42, 0.72], [0.38, 0.75], [0.34, 0.75]], 'goldMatte', 80),
    kit.at(kit.cylinder(0.366, 0.05, 'black'), 0, 0.33, 0), kit.at(kit.torus(0.362, 0.012, 'gold'), 0, 0.22, 0), kit.at(kit.torus(0.362, 0.012, 'gold'), 0, 0.44, 0),
    kit.lathe([[0.36, 0.745], [0.28, 0.762], [0.15, 0.776], [0.05, 0.78]], 'sapphire', 64), kit.at(kit.torus(0.05, 0.007, 'steel', 40), 0, 0.779, 0), kit.at(kit.cylinder(0.046, 0.05, 'black', { seg: 32 }), 0, 0.745, 0), kit.at(kit.cylinder(0.33, 0.02, 'blackGloss'), 0, 0.72, 0),
    ...[0.6, 2.7, 4.8].map((a) => kit.rod([Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4], [Math.cos(a) * 0.86, -0.05, Math.sin(a) * 0.86], 0.03, 'steel')),
  ));
}
const LENS_Y = SCI - 0.12 - 0.78; // foot of the objective

// Two bow-tie cavities. Light goes round 1 → atoms → 2 → 3 → atoms → 4 → 1.
const T = Math.tan(Math.PI / 12); // the second cavity crosses at 15° to the array
const LOOPS = [
  { color: ROSE, at: [[-0.8, 0, 0.4], [0.8, 0, -0.4], [0.8, 0, 0.4], [-0.8, 0, -0.4]] },
  { color: AMBER, at: [[-0.93, 0.93 * T, 0], [0.93, -0.93 * T, 0], [0.93, 0.93 * T, 0], [-0.93, -0.93 * T, 0]] },
];
function mirror(kit, loop, i) {
  const here = kit.vec(loop.at[i]);
  const mate = kit.vec(loop.at[[3, 2, 1, 0][i]]);
  const n = here.clone().negate().normalize().add(mate.sub(here).normalize()).normalize();
  const m = kit.group(
    kit.at(kit.cylinder(0.12, 0.1, 'sapphire', { seg: 48 }), 0, -0.055, 0), kit.cylinder(0.112, 0.012, 'steel', { seg: 48 }),
    kit.at(kit.lathe([[0.12, -0.12], [0.165, -0.12], [0.165, -0.01], [0.15, 0.005], [0.12, 0.005], [0.12, -0.12]], 'aluminium', 48), 0, 0, 0),
    kit.at(kit.cylinder(0.05, 0.06, 'black', { seg: 24 }), 0, -0.15, 0),
  );
  m.quaternion.setFromUnitVectors(new kit.THREE.Vector3(0, 1, 0), n);
  m.position.copy(here);
  return m;
}
/** Eight mirrors with the rigid cage that holds them. */
function mirrorCage(kit) {
  const g = kit.group(kit.at(kit.torus(1.03, 0.03, 'aluminium', 128), 0, 0.44, 0), kit.at(kit.torus(1.03, 0.03, 'aluminium', 128), 0, -0.44, 0));
  LOOPS.forEach((loop) => loop.at.forEach((p, i) => {
    const out = Math.hypot(p[0], p[2]);
    const [x, z] = [(p[0] / out) * 1.03, (p[2] / out) * 1.03];
    g.add(mirror(kit, loop, i), kit.rod([x, -0.44, z], [x, 0.44, z], 0.026, 'steel'), kit.rod([p[0], p[1], p[2]], [x, p[1], z], 0.03, 'steel'));
  }));
  return bake(kit, g);
}
const loopLight = (kit, loop, r, opacity) => pathLight(kit, [[...[0, 1, 2, 3, 0].map((i) => loop.at[i])]], r, loop.color, opacity);

/** 1,225 target traps in a square and 105 reservoir traps beside it. */
function atomArray(kit) {
  const target = [];
  for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) target.push([(c - 17) * PITCH, (r - 17) * PITCH]);
  const reserve = [];
  for (let r = 0; r < 21; r++) for (let c = 0; c < 5; c++) reserve.push([(-17 - 7 + c) * PITCH - 0.02, (r - 10) * PITCH * 1.6]);
  const rand = seeded(4242);
  const order = target.map((_, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const atoms = sparks(kit, target.length + reserve.length, ATOM, 0.5);
  return { target, reserve, order, atoms };
}

function frame(kit) {
  const { THREE } = kit;
  const accent = kit.paint(0x1f7a55, { metalness: 0.4, roughness: 0.4 });
  const s = new THREE.Shape([[-2.05, -1.55], [2.05, -1.55], [2.05, 1.55], [-2.05, 1.55]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes.push(new THREE.Path().absarc(0, 0, 0.62, 0, Math.PI * 2, true));
  const plate = kit.mesh(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 40 }).rotateX(-Math.PI / 2), 'aluminium');
  plate.position.y = FLOOR - 0.08;
  const g = kit.group(plate, kit.at(kit.box(4.5, 0.2, 3.5, 'black', 0.05), 0, SLAB - 0.1, 0), kit.at(kit.box(4.42, 0.05, 3.42, kit.paint(0x0c3527, { metalness: 0.4, roughness: 0.42 }), 0.02), 0, SLAB, 0));
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
    g.add(kit.at(kit.box(0.13, 5.1, 0.13, 'black', 0.02), a * 2.05, SLAB + 2.55, b * 1.55), kit.at(kit.cylinder(0.15, 0.14, 'black'), a * 1.95, SLAB - 0.26, b * 1.42));
  });
  [[0, 1.55, 4.23, 0.13], [0, -1.55, 4.23, 0.13]].forEach(([x, z, w, d]) => g.add(kit.at(kit.box(w, 0.13, d, 'black', 0.02), x, SLAB + 5.1, z)));
  [-1, 1].forEach((a) => g.add(kit.at(kit.box(0.13, 0.13, 3.23, 'black', 0.02), a * 2.05, SLAB + 5.1, 0)));
  // light for the traps enters on the left, the picture leaves on the right
  const q = Math.PI / 2;
  [['fibre', -1.85, 1.3, 0], ['iso', -1.5, 1.3, 0], ['lens', -1.1, 1.3, 0], ['aod', -0.75, 1.3, 0], ['mirror', -0.4, 1.3, -2.356], ['fibre', -1.85, 0.95, 0], ['cube', -1.5, 0.95, 0], ['lens', -1.2, 0.95, 0], ['mirror', -0.85, 0.95, 0.785],
    ['fibre', -1.75, -1.3, 0], ['iso', -1.35, -1.3, 0], ['aod', -0.9, -1.3, 0], ['lens', -0.6, -1.3, 0], ['mirror', -0.2, -1.3, -0.785], ['driver', -1.55, -0.92, 0], ['driver', -1.15, -0.92, 0],
    ['cube', 0.75, 1.25, 0], ['lens', 1.05, 1.25, 0], ['mirror', 0.4, 1.25, 2.356], ['lens', 0.95, -1.3, 0], ['cube', 0.6, -1.3, 0], ['mirror', 0.2, -1.3, 0.785], ['iso', 1.45, -1.3, 0], ['mirror', 0.4, 0.95, q]]
    .forEach(([k, x, z, a]) => { const o = optic(kit, accent, k, x, z, a); o.position.y = FLOOR; g.add(o); });
  const snout = kit.lathe([[0, 0], [0.13, 0], [0.15, 0.02], [0.15, 0.14], [0.12, 0.16], [0.12, 0.3]], 'darkMetal', 40);
  snout.rotation.z = q;
  g.add(kit.at(kit.box(0.42, 0.42, 0.42, 'white', 0.05), 1.72, FLOOR + 0.27, 1.25), kit.at(snout, 1.52, FLOOR + 0.24, 1.25));
  // where the lifting beam leaves at the top
  g.add(kit.at(kit.box(4.0, 0.06, 0.6, 'aluminium', 0.02), 0, SLAB + 5.05, 0), kit.at(kit.cylinder(0.13, 0.16, 'black'), 0, SLAB + 5.0, 0), kit.at(kit.box(0.34, 0.26, 0.34, 'black', 0.03), 0, SLAB + 5.21, 0));
  [-1, 1].forEach((a) => g.add(kit.at(kit.box(0.13, 0.13, 0.6, 'black', 0.02), a * 2.05, SLAB + 5.05, 0)));
  [-1, 1].forEach((a) => g.add(kit.at(kit.box(0.2, SCI - 0.9 - FLOOR, 0.5, 'black', 0.03), a * 1.68, (SCI - 0.95 + FLOOR) / 2, 0)));
  g.add(kit.at(nameplate(kit, LOGO, 1.3), 0, SLAB + 5.0, 1.64));
  const holes = [];
  for (let x = -1.9; x < 1.95; x += 0.2) for (let z = -1.4; z < 1.45; z += 0.2) if (Math.hypot(x, z) > 0.72) holes.push({ p: [x, FLOOR + 0.0045, z] });
  const dots = kit.instances(new THREE.CircleGeometry(0.018, 8).rotateX(-Math.PI / 2), 'black', holes);
  dots.castShadow = false;
  const light = pathLight(kit, [[[-1.75, FLOOR + 0.24, 1.3], [-0.4, FLOOR + 0.24, 1.3], [-0.4, FLOOR + 0.24, 0.95]], [[-1.75, FLOOR + 0.24, -1.3], [-0.2, FLOOR + 0.24, -1.3], [-0.2, FLOOR + 0.24, -0.8]]], 0.01, 0x6a86ff);
  return kit.group(bake(kit, g), dots, light);
}

/** Racks of lasers and control electronics on the 56 m² floor the maker quotes. */
function room(kit) {
  const y = SLAB - 0.33;
  const g = kit.group(kit.at(kit.box(16, 0.14, 16, kit.paint(0x14543d, { roughness: 0.7 }), 0.05), 0, y - 0.07, 0));
  const shellPaint = kit.paint(0xdfe9e3, { metalness: 0.1, roughness: 0.5 });
  const dark = kit.paint(0x0b1f18, { roughness: 0.6 });
  const [fronts, lamps] = [[], []];
  const place = [[-6.4, -4.4, 1], [-6.4, -2.2, 1], [-6.4, 0, 1], [-6.4, 2.2, 1], [-4.0, -6.4, 0], [-1.8, -6.4, 0], [0.4, -6.4, 0], [2.6, -6.4, 0], [4.8, -6.4, 0]];
  place.forEach(([x, z, side], n) => { // laser racks have wide drawers, control racks have rows of cards
    const turn = side ? Math.PI / 2 : 0;
    const on = (list, a, b, c, size) => list.push({ p: side ? [x + c, y + b, z - a] : [x + a, y + b, z + c], r: [0, turn, 0], s: size });
    const c = kit.group(kit.at(kit.box(2.0, 5.0, 1.9, shellPaint, 0.08), 0, 2.5, 0), kit.at(kit.box(1.74, 4.66, 0.04, dark, 0), 0, 2.52, 0.95));
    c.position.set(x, y, z);
    c.rotation.y = turn;
    g.add(c);
    const cards = n % 3 === 1;
    const rows = cards ? 9 : 5;
    const h = 4.5 / rows;
    for (let i = 0; i < rows; i++) {
      const b = 0.3 + (i + 0.5) * h;
      for (let k = 0; k < (cards ? 8 : 1); k++) {
        on(fronts, cards ? -0.74 + k * 0.211 : 0, b, 0.98, [cards ? 0.17 : 1.66, h - 0.08, 0.04]);
        on(lamps, cards ? -0.74 + k * 0.211 : 0.55, b + (cards ? h * 0.28 : 0), 1.01, [cards ? 0.04 : 0.3, 0.045, 0.02]);
      }
    }
  });
  const unit = new kit.THREE.BoxGeometry(1, 1, 1);
  const faces = kit.group(kit.instances(unit, kit.paint(0x1b4435, { metalness: 0.3, roughness: 0.45 }), fronts), kit.instances(unit, kit.paint(0x8ff0bb, { emissive: 2 }), lamps));
  const lines = [];
  for (let k = -3; k <= 3; k++) lines.push({ p: [k * 2.13, y + 0.004, 0], s: [0.025, 0.004, 15.7] }, { p: [0, y + 0.004, k * 2.13], s: [15.7, 0.004, 0.025] });
  const grid = kit.instances(new kit.THREE.BoxGeometry(1, 1, 1), kit.paint(0x2c8a63, { roughness: 0.8 }), lines);
  const tray = kit.group(kit.at(kit.box(0.5, 0.07, 9, 'aluminium', 0.02), -5.7, 2.95, -1.4), kit.at(kit.box(11.6, 0.07, 0.5, 'aluminium', 0.02), 0, 2.95, -5.7), kit.at(kit.box(0.46, 0.07, 4, 'aluminium', 0.02), 0, 2.95, -3.6));
  const drops = kit.cables(Array.from({ length: 9 }, (_, i) => [[-0.16 + i * 0.04, 3.0, -5.7], [-0.16 + i * 0.04, 3.02, -2.3], [-0.2 + i * 0.05, 2.75, -1.75], [-0.2 + i * 0.05, 1.6, -1.6]]), 0.022, kit.paint(0x39b981, { roughness: 0.5 }), { seg: 30 });
  const shade = kit.floorShadow(4.2, 0.7);
  shade.position.y = y + 0.012;
  return kit.group(bake(kit, kit.group(g, tray)), faces, grid, drops, shade);
}

/* Light that both the machine and the assembly story use */

const PANCAKES = 22;
const PER = 9;
function motLight(kit) {
  const { THREE } = kit;
  const up = new THREE.Vector3(0, 1, 0);
  const ways = [57, -57, 123, -123].map((d) => new THREE.Vector3(Math.sin(d * (Math.PI / 180)), 0, Math.cos(d * (Math.PI / 180))));
  const geo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
  const build = (r, color, k) => { // four level beams and one from below
    const beams = lightRods(kit, geo, [...ways, up].map(() => ({ p: [0, 0, 0] })), color, k, 0.12);
    const d = new THREE.Object3D();
    [...ways, up].forEach((w, i) => {
      const [far, long] = i < 4 ? [0.6, 1.2] : [-0.42, 0.84];
      d.position.set(w.x * far, MOT + w.y * far, w.z * far);
      d.quaternion.setFromUnitVectors(up, w);
      d.scale.set(r, long, r);
      d.updateMatrix();
      beams.setMatrixAt(i, d.matrix);
    });
    return beams;
  };
  const shell = build(0.125, VIOLET, 0.5);
  const core = build(0.055, GREEN, 0.9);
  const N = 620;
  const rand = seeded(99);
  const spots = Array.from({ length: N }, (_, i) => {
    const [u, a] = [rand() * 2 - 1, rand() * 6.283];
    const q = Math.sqrt(1 - u * u);
    const outer = i % 4 === 0; // a thin violet shell round a dense green core
    const r = outer ? 0.16 + rand() * 0.07 : 0.13 * rand() ** 0.75;
    return [q * Math.cos(a) * r, u * r * 0.82, q * Math.sin(a) * r, rand() * 6.283, outer];
  });
  const cloud = sparks(kit, N, GREEN, 0.7);
  spots.forEach((s, i) => cloud.tint(i, s[4] ? 0x9a86ff : 0x7dffb4, s[4] ? 0.8 : 0.9));
  const halo = kit.glow(GREEN, 0.95, 0.6);
  halo.position.y = MOT;
  return {
    object: kit.group(shell, core, cloud, halo),
    set(t, beams, atoms) {
      shell.level(beams * 0.55);
      core.level(beams * 0.95);
      halo.material.opacity = atoms * 0.6;
      halo.visible = atoms > 0.01;
      cloud.level(atoms);
      if (!cloud.visible) return;
      spots.forEach(([x, y, z, f], i) => { const w = 1 + 0.12 * Math.sin(t * 1.6 + f); cloud.put(i, x * w, MOT + y * w, z * w, 0.036); });
      cloud.flush();
    },
  };
}

/** The 532 nm standing wave, with atoms riding up it in thin layers. */
function liftLight(kit) {
  const beam = kit.beam([0, SLAB + 0.1, 0], [0, SCI + 1.35, 0], { color: GREEN, r: 0.05 });
  const rand = seeded(7);
  const seats = Array.from({ length: PANCAKES * PER }, () => [rand() * 6.283, Math.sqrt(rand()) * 0.052]);
  const riders = sparks(kit, PANCAKES * PER, 0x9dffc8, 0.8);
  return {
    object: kit.group(beam, riders),
    /** flow: how far the layers have risen, from 0 to 1 and round again. */
    set(flow, light, atoms, single = false) {
      beam.intensity(light);
      riders.level(atoms);
      if (!riders.visible) return;
      for (let p = 0; p < PANCAKES; p++) {
        const u = single ? flow * 0.98 - p * 0.006 : (((p / PANCAKES + flow) % 1) + 1) % 1;
        const y = kit.lerp(MOT, SCI, kit.clamp(u));
        const s = single ? 0.055 : 0.05 * Math.min(1, u * 8, (1 - u) * 8);
        for (let k = 0; k < PER; k++) {
          const [a, r] = seats[p * PER + k];
          riders.put(p * PER + k, Math.cos(a) * r, y, Math.sin(a) * r, Math.max(0, s));
        }
      }
      riders.flush();
    },
  };
}

/* The machine */

export function buildMachine(kit) {
  const { THREE } = kit;
  const cut = cutPaint(kit);
  const lower = lowerChamber(kit, cut);
  const pump = ionPump(kit);
  const tube = liftTube(kit, cut);
  const upper = upperChamber(kit, cut);
  const lens = objective(kit);
  lens.position.y = LENS_Y;
  const cage = mirrorCage(kit);
  cage.position.y = SCI;
  const coils = fieldCoils(kit);
  const stand = frame(kit);
  const hall = room(kit);
  const shadow = kit.at(kit.floorShadow(3.4, 0.7), 0, SLAB - 0.33, 0);

  const mot = motLight(kit);
  const lift = liftLight(kit);
  const rays = LOOPS.map((l) => [loopLight(kit, l, 0.011, 0.95), loopLight(kit, l, 0.032, 0.2)]);
  const cavityLight = kit.group(...rays.flat());
  cavityLight.position.y = SCI;
  const spark = kit.glow(0xffc9a0, 0.5, 0.5);
  spark.position.y = SCI;
  const grid = atomArray(kit);
  const missing = new Set(grid.order.slice(0, 12)); // 99% filled
  grid.target.forEach(([x, z], i) => { grid.atoms.put(i, x, 0, z, missing.has(i) ? 0 : PITCH * 1.25); grid.atoms.tint(i, ATOM, 1); });
  const rand = seeded(12);
  grid.reserve.forEach(([x, z], i) => { grid.atoms.put(SIDE * SIDE + i, x, 0, z, rand() < 0.5 ? PITCH * 1.25 : 0); grid.atoms.tint(SIDE * SIDE + i, 0x3f8dff, 1.3); });
  grid.atoms.flush();
  const traps = lightRods(kit, waistGeo(kit, 0.0016, 0.0075, 5), grid.target.filter((_, i) => i % 2 === 0).map(([x, z]) => ({ p: [x, 0, z], s: [1, 0.2, 1] })), 0x6f86ff, 0, 0.35);
  const array = kit.group(grid.atoms, traps);
  array.position.y = SCI;
  const pool = kit.glow(GREEN, 1.5, 0.22);
  pool.position.y = SCI;

  const core = kit.group(shadow, mot.object, lift.object, spark, pool);
  // brightness of: trap beams, trapped cloud, lift beam, riders, cavity light, tweezers
  const mood = {
    hero: [0.75, 1, 0.75, 0.9, 0.85, 0], tower: [0.75, 1, 0.75, 0.9, 0.7, 0], mot: [1.25, 1.15, 0.5, 0.8, 0, 0], lift: [0.4, 0.8, 1.05, 1.2, 0.3, 0],
    cavity: [0, 0, 0.12, 0, 1.15, 0], lens: [0.3, 0.6, 0.22, 0, 0.35, 0.16], array: [0, 0, 0, 0, 0, 0.36], room: [0.8, 1, 0.9, 0.9, 0.9, 0],
  };
  const now = [...mood.hero];
  const sinkers = [lower, tube, stand, hall, pump];
  let left = false; // true once the visitor has moved on from the hero
  return {
    object: kit.group(core, lower, pump, tube, upper, lens, cage, cavityLight, array, coils, stand, hall),
    parts: {
      core: { object: core },
      tower: { object: upper, anchor: [-0.95, 1.95, 0.75] },
      mot: { object: lower, anchor: [0.42, MOT + 0.22, 0.6] },
      pump: { object: pump },
      lift: { object: tube, anchor: [0.18, -0.66, 0.2] },
      lens: { object: lens, anchor: [0.36, 0.5, 0.2] },
      cavity: { object: cage, anchor: [0.8, 0.1, 0.42] },
      beams: { object: cavityLight },
      array: { object: array, anchor: [17 * PITCH, 0.01, 12 * PITCH] },
      coils: { object: coils },
      stand: { object: stand },
      room: { object: hall, anchor: [2.6, 2.3, -5.4] },
    },
    shots: { // close-ups keep the left third empty, because the words sit there
      hero: { pos: [-3.8, 2.3, 14.8], look: [0, -0.38, 0], hide: ['room'] },
      tower: { pos: [2.5, 1.5, 11.6], look: [0, -0.15, 0], hide: ['room', 'stand'] },
      mot: { pos: [0.6, -0.4, 7.1], look: [-0.22, MOT + 0.12, 0], hide: ['room', 'stand', 'coils', 'pump', 'tower', 'cavity', 'beams', 'lens', 'array'] },
      lift: { pos: [1.6, 0.35, 8.4], look: [-0.1, -0.25, 0], hide: ['room', 'stand', 'coils', 'pump'] },
      cavity: { pos: [1.3, 3.05, 4.3], look: [0, SCI - 0.18, 0], hide: ['room', 'stand', 'coils', 'tower', 'lift', 'mot', 'pump'] },
      lens: { pos: [1.5, 2.25, 4.3], look: [-0.06, 0.66, 0], hide: ['room', 'stand', 'coils', 'tower', 'mot', 'lift', 'pump'] },
      array: { pos: [0.1, SCI + 1.26, 1.46], look: [-0.15, SCI, 0.0], hide: ['room', 'stand', 'coils', 'tower', 'cavity', 'beams', 'mot', 'lift', 'pump'] },
      room: { pos: [14.2, 11.4, 27.6], look: [-0.9, -0.5, -1.0] },
    },
    update({ t, dt, chapter }) {
      sinkers.forEach((o) => { o.position.y = -Math.abs(o.position.y); }); // the page lifts hidden parts away; the heavy ones go down instead
      left = left || chapter !== 'hero';
      if (!left) hall.visible = false;
      const want = mood[chapter] || mood.hero;
      now.forEach((v, i) => { now[i] = dt ? kit.damp(v, want[i], 5, dt) : want[i]; });
      const [trap, cloud, column, riders, cavity, tweezers] = now;
      mot.set(t, trap, cloud);
      lift.set(t * 0.09, column, riders);
      const hum = 1 + 0.05 * Math.sin(t * 2.1);
      rays.forEach(([thin, wide]) => { thin.material.opacity = 0.95 * Math.min(1, cavity) * hum; wide.material.opacity = 0.2 * cavity; });
      cavityLight.visible = cavity > 0.01;
      spark.material.opacity = cavity * 0.5;
      pool.material.opacity = 0.05 + 0.18 * Math.min(1, column);
      traps.level(tweezers);
    },
  };
}

/* Making it */

export function buildProcess(kit) {
  const { THREE, ramp, clamp, lerp } = kit;
  const cut = cutPaint(kit);
  const lower = kit.group(lowerChamber(kit, cut), ionPump(kit));
  const tube = liftTube(kit, cut);
  const upper = upperChamber(kit, cut);
  const base = kit.group(kit.at(kit.box(4.5, 0.2, 3.5, 'black', 0.05), 0, SLAB - 0.1, 0), kit.at(kit.box(4.42, 0.05, 3.42, 'aluminium', 0.02), 0, SLAB, 0));
  const lens = objective(kit);
  const rings = kit.group(kit.at(kit.torus(1.03, 0.03, 'aluminium', 128), 0, 0.44, 0), kit.at(kit.torus(1.03, 0.03, 'aluminium', 128), 0, -0.44, 0));
  const mirrors = LOOPS.flatMap((loop) => loop.at.map((p, i) => {
    const out = Math.hypot(p[0], p[2]);
    const [x, z] = [p[0] / out, p[2] / out];
    const o = bake(kit, kit.group(mirror(kit, loop, i), kit.rod([x * 1.03, -0.44, z * 1.03], [x * 1.03, 0.44, z * 1.03], 0.026, 'steel'), kit.rod(p, [x * 1.03, p[1], z * 1.03], 0.03, 'steel')));
    return { o, x, z };
  }));
  // each cavity's light goes round one leg at a time, then builds up
  const legs = LOOPS.flatMap((loop) => [0, 1, 2, 3].map((i) => {
    const o = kit.beam([0, 0, 0], [0, 1, 0], { color: loop.color, r: 0.028 });
    return { o, a: kit.vec(loop.at[i]).setY(loop.at[i][1] + SCI), b: kit.vec(loop.at[(i + 1) % 4]).setY(loop.at[(i + 1) % 4][1] + SCI), end: new THREE.Vector3() };
  }));
  const spark = kit.glow(0xffc9a0, 0.9, 0);
  spark.position.y = SCI;
  const mot = motLight(kit);
  const lift = liftLight(kit);
  const jet = sparks(kit, 80, 0xb9a8ff, 0.8);
  const rand = seeded(5);
  const jets = Array.from({ length: 80 }, () => [rand(), rand() * 6.283, rand()]);
  const grid = atomArray(kit);
  grid.atoms.position.y = SCI;
  const count = SIDE * SIDE;
  const reserveOn = grid.reserve.map(() => rand());
  const holes = new Set(grid.order.slice(0, 40)); // sites the photograph finds empty
  const last = new Set(grid.order.slice(0, 12)); // about 1% stay empty
  const rank = new Array(count);
  grid.order.forEach((i, k) => { rank[i] = k / count; });
  const mover = lightRods(kit, waistGeo(kit, 0.004, 0.02, 14), [{ p: [0, 0, 0], s: [1, 0.5, 1] }], 0xc9ffe0, 0.9, 0.4);
  mover.position.y = SCI;
  const drag = kit.glow(0xffffff, 0.09, 0.9);
  const marks = kit.instances(new THREE.RingGeometry(0.011, 0.0135, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0, depthWrite: false }), [...holes].map((i) => ({ p: [grid.target[i][0], SCI + 0.002, grid.target[i][1]] })));
  marks.castShadow = false;
  const flash = kit.glow(GREEN, 2.2, 0);
  flash.position.y = SCI;
  const object = kit.group(base, lower, tube, upper, lens, rings, ...mirrors.map((m) => m.o), ...legs.map((l) => l.o), spark, mot.object, lift.object, jet, grid.atoms, mover, drag, marks, flash);
  const show = (o, on) => { o.visible = on; };
  const fall = (s, a, b, h) => (1 - ramp(s, a, b)) * h;
  const p0 = new THREE.Vector3();

  return {
    object,
    camera: { pos: [2.4, 1.4, 12], look: [0, 0, 0] },
    shots: [
      { pos: [2.6, 1.3, 12.6], look: [0, -0.2, 0] },
      { pos: [1.3, 2.7, 4.5], look: [0, 0.82, 0] },
      { pos: [0.75, -0.85, 4.4], look: [0.12, MOT + 0.02, 0] },
      { pos: [1.3, 0.5, 6.9], look: [0, -0.3, 0] },
      { pos: [0.02, SCI + 1.12, 0.98], look: [-0.05, SCI, 0.03] },
      { pos: [0.3, SCI + 0.78, 1.34], look: [-0.06, SCI, 0.03] },
    ],
    update({ s, t }) {
      const close = s > 4; // the last two steps look only at the array
      [base, lower, tube].forEach((o) => show(o, !close));
      base.position.y = -fall(s, 0, 0.16, 3);
      lower.position.y = fall(s, 0.08, 0.36, 5.5);
      tube.position.y = fall(s, 0.3, 0.56, 5.5);
      show(tube, !close && s > 0.29);
      upper.position.y = fall(s, 0.5, 0.82, 5.5) + ramp(s, 1.02, 1.22) * 5 * (1 - ramp(s, 1.98, 2.2));
      show(upper, !close && s > 0.49 && upper.position.y < 4.9);
      upper.rotation.y = fall(s, 0.5, 0.86, 0.9);

      const set = (a) => ramp(s, a, a + 0.18);
      show(lens, s > 1.02 && !close);
      lens.position.y = LENS_Y - (1 - ramp(s, 1.04, 1.28)) * 2.4;
      show(rings, s > 1.1 && !close);
      rings.position.y = SCI + (1 - ramp(s, 1.1, 1.32)) * 2.6;
      mirrors.forEach(({ o, x, z }, i) => {
        const k = 1 - set(1.24 + i * 0.035);
        show(o, s > 1.22 + i * 0.035 && !close);
        o.position.set(x * k * 2.6, SCI, z * k * 2.6);
      });
      const build = ramp(s, 1.82, 1.96);
      const rest = 1 - ramp(s, 2.02, 2.2) * 0.75;
      const imaging = close ? bump(kit, s, 5.06, 5.16, 5.3, 5.42) : 0;
      legs.forEach(({ o, a, b, end }, i) => {
        const k = clamp((s - 1.62 - (i % 4) * 0.05) / 0.05);
        end.copy(a).lerp(b, Math.max(0.001, k));
        o.set(a, end).intensity(close ? imaging * 0.5 : (k > 0 ? (0.3 + build * 0.8) * rest : 0));
      });
      spark.material.opacity = close ? 0 : build * 0.8 * rest;
      show(spark, spark.material.opacity > 0.01);

      const trap = ramp(s, 2.12, 2.3) * (1 - ramp(s, 3.12, 3.3) * 0.75);
      const caught = ramp(s, 2.3, 2.85) * (1 - ramp(s, 3.08, 3.3) * 0.55);
      show(mot.object, !close);
      mot.set(t, trap, caught);
      jet.level(close ? 0 : bump(kit, s, 2.1, 2.25, 3.0, 3.12));
      if (jet.visible) {
        jets.forEach(([u, a, w], i) => { const k = (u + t * 0.35 + s) % 1; jet.put(i, lerp(1.9, 0.12, k), MOT + Math.sin(a) * 0.05 * (1 - k * 0.5), Math.cos(a) * 0.05, 0.04 * (0.6 + w * 0.6) * Math.min(1, (1 - k) * 6)); });
        jet.flush();
      }
      show(lift.object, !close);
      lift.set(ramp(s, 3.24, 3.86), ramp(s, 3.04, 3.2) * 0.9, ramp(s, 3.12, 3.24), true);

      const filled = ramp(s, 4.04, 4.98) * 0.967;
      show(grid.atoms, s > 3.78);
      if (s > 3.78) {
        const mend = clamp((s - 5.5) / 0.42);
        const order = [...holes];
        for (let i = 0; i < count; i++) {
          const [x, z] = grid.target[i];
          let on = close && (rank[i] - 0.0327) / 0.967 < ramp(s, 4.04, 4.98) && !holes.has(i) ? 1 : 0;
          if (s >= 5) on = holes.has(i) ? 0 : 1;
          grid.atoms.put(i, x, 0, z, on * PITCH * (1.2 + imaging * 0.7));
          grid.atoms.tint(i, ATOM, 1);
        }
        order.forEach((i, k) => {
          if (last.has(i)) return;
          const done = clamp((mend - (k - 12) / 28) * 28);
          if (done >= 1) grid.atoms.put(i, grid.target[i][0], 0, grid.target[i][1], PITCH * 1.2);
        });
        const refill = close ? (s * 5) % 1 : 1;
        const stocked = ramp(s, 3.84, 3.98);
        grid.reserve.forEach(([x, z], i) => {
          const present = reserveOn[i] < 0.5 && (!close || (i / grid.reserve.length) > refill * 0.9 - 0.02 || s > 5.9);
          grid.atoms.put(count + i, x, 0, z, present ? PITCH * 1.2 * stocked : 0);
          grid.atoms.tint(count + i, 0x3f8dff, 1.3);
        });
        grid.atoms.flush();
      }
      // one moving trap carries atoms from the reserve to the gaps
      const filling = close && s < 4.98;
      const mending = s > 5.5 && s < 5.92;
      const n = filling ? (s - 4.04) * 26 : (s - 5.5) / 0.015;
      const moving = (filling && s > 4.06) || mending;
      show(mover, moving);
      show(drag, moving);
      if (moving) {
        const k = Math.max(0, Math.floor(n));
        const from = grid.reserve[(k * 17) % grid.reserve.length];
        const to = mending ? grid.target[grid.order[Math.min(39, 12 + k)]] : grid.target[grid.order[Math.min(count - 1, Math.floor((0.0327 + filled) * count) + 3)]];
        const u = ramp(n - k, 0.05, 0.95);
        p0.set(lerp(from[0], to[0], u), SCI, lerp(from[1], to[1], u));
        mover.position.copy(p0);
        drag.position.copy(p0);
      }
      marks.material.opacity = close ? ramp(s, 5.34, 5.46) * (1 - ramp(s, 5.86, 5.97)) * 0.95 : 0;
      show(marks, marks.material.opacity > 0.01);
      flash.material.opacity = imaging * 0.35;
      show(flash, imaging > 0.01);
    },
  };
}

/* How it computes */

export function buildCore(kit) {
  const { THREE, ramp, clamp, lerp } = kit;
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const tone = new THREE.Color();
  const rand = seeded(2025);

  /* Step 1: one ytterbium atom, its nucleus and its closed shells */
  const single = new THREE.Group();
  const nucleons = Array.from({ length: 171 }, (_, i) => { // golden-angle packing
    const r = 0.31 * ((i + 0.5) / 171) ** (1 / 3);
    const y = 1 - (2 * ((i * 0.618034) % 1));
    const a = i * 2.39996 * 1.7;
    const q = Math.sqrt(1 - y * y);
    return { p: [q * Math.cos(a) * r, y * r, q * Math.sin(a) * r], c: (i * 70) % 171 < 70 ? 0xffb08a : 0xb9c4d6 };
  });
  const nucleus = kit.instances(new THREE.SphereGeometry(0.062, 14, 10), kit.paint(0xffffff, { roughness: 0.35 }), nucleons);
  const pointer = kit.mesh(arrowGeo(kit), kit.paint(ZERO, { roughness: 0.35, emissive: 0.35 }));
  pointer.scale.set(1.5, 1.7, 1.5);
  const SHELLS = [[0.62, 150], [0.95, 260], [1.32, 380], [1.72, 420]];
  const total = SHELLS.reduce((a, [, n]) => a + n, 0);
  const electrons = sparks(kit, total, 0x8dffc0, 0.35);
  const orbit = SHELLS.flatMap(([r, n]) => Array.from({ length: n }, () => {
    const [u, a] = [rand() * 2 - 1, rand() * 6.283];
    return [r * (1 + (rand() - 0.5) * 0.13), u, a, 0.3 + rand() * 0.4];
  }));
  const shellMat = (k) => new THREE.ShaderMaterial({
    uniforms: { k: { value: k }, c: { value: new THREE.Color(0x7dffb8) } },
    vertexShader: 'varying vec3 n;varying vec3 e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform float k;uniform vec3 c;varying vec3 n;varying vec3 e;void main(){float f=1.-abs(dot(normalize(n),normalize(e)));gl_FragColor=vec4(c,(pow(f,3.2)*.8+.02)*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const shells = SHELLS.map(([r], i) => new THREE.Mesh(new THREE.SphereGeometry(r, 56, 36), shellMat(0.55 - i * 0.09)));
  const field = lightRods(kit, new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), [-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1].flatMap((x) => [-0.8, 0.8].map((z) => ({ p: [x, 0, z], s: [0.012, 6.4, 0.012] }))), 0xbfeeda, 0.5, 0.3);
  const holder = lightRods(kit, waistGeo(kit, 0.5, 2.1, 40), [{ p: [0, 0, 0], s: [1, 7, 1] }], 0x6f86ff, 0.16, 0.35);
  single.add(nucleus, pointer, electrons, ...shells, field, holder);

  /* Steps 2 to 5: the working floor. Register left, gate zone middle, measurement right, storage behind. */
  const floor = new THREE.Group();
  const zone = (x, z, w, d, color, o) => {
    const s = new THREE.Shape();
    const [a, b, r] = [w / 2, d / 2, 0.16];
    s.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b)
      .lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
    const fill = new THREE.Mesh(new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(s.getPoints(8).map((v) => new THREE.Vector3(v.x, 0, -v.y))), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }));
    const g = kit.group(fill, line);
    g.position.set(x, -0.26, z);
    floor.add(g);
    return { fill, line, o, light: (k) => { fill.material.opacity = o + k * 0.16; line.material.opacity = 0.45 + k * 0.5; } };
  };
  const ROWS = 8;
  const DZ = 0.46;
  const rowZ = (r) => (r - 3.5) * DZ + 0.35;
  const colX = [-2.9, -2.3, -1.7, -1.1];
  const zones = {
    register: zone(-2.0, 0.35, 2.55, 4.0, 0x7fd8ab, 0.07), gate: zone(0.25, 0.35, 1.45, 4.0, 0xb49cff, 0.07),
    measure: zone(2.3, 0.35, 2.05, 4.0, 0x7dffb4, 0.07), storage: zone(-0.05, -2.2, 6.75, 0.72, 0x8fc8ff, 0.07),
  };
  const N = ROWS * 4;
  const STORE = 26;
  const glow = sparks(kit, N + STORE, ATOM);
  const arrows = kit.instances(arrowGeo(kit), kit.paint(0xffffff, { roughness: 0.35 }), Array.from({ length: N }, () => ({ p: [0, 0, 0], c: 0xffffff })));
  arrows.frustumCulled = false;
  const hold = lightRods(kit, waistGeo(kit, 0.02, 0.12, 12), Array.from({ length: N + STORE }, () => ({ p: [0, -9, 0] })), 0x7f94ff, 0.34, 0.45);
  const rodGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
  const raman = lightRods(kit, rodGeo, Array.from({ length: 16 }, () => ({ p: [0, -9, 0] })), GREEN, 1, 0.3);
  const uv = lightRods(kit, rodGeo, Array.from({ length: ROWS }, () => ({ p: [0, -9, 0] })), 0xb06bff, 1, 0.2);
  const links = lightRods(kit, rodGeo, Array.from({ length: ROWS }, () => ({ p: [0, -9, 0] })), 0xeafff2, 0.9, 0.1);
  const M = 70;
  const swell = sparks(kit, ROWS * 2 * M, 0xc9a2ff, 0.2);
  const puff = Array.from({ length: M }, () => {
    const [u, a, r] = [rand() * 2 - 1, rand() * 6.283, 0.45 + 0.55 * Math.sqrt(rand())];
    const q = Math.sqrt(1 - u * u);
    return [q * Math.cos(a) * r, u * r, q * Math.sin(a) * r];
  });
  const eggs = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 4.0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ // crossed standing waves, one bright spot per site
    uniforms: { k: { value: 0 }, a: { value: new THREE.Color(ROSE) }, b: { value: new THREE.Color(AMBER) } },
    vertexShader: 'varying vec2 q;void main(){vec4 w=modelMatrix*vec4(position,1.);q=position.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform float k;uniform vec3 a;uniform vec3 b;varying vec2 q;void main(){float u=cos(3.14159*q.x/.45);float v=cos(3.14159*(q.y+.23)/.46);u*=u;v*=v;float e=smoothstep(1.02,.7,abs(q.x))*smoothstep(2.,1.6,abs(q.y));gl_FragColor=vec4(mix(a,b,.5+.5*sin(q.x*2.+q.y)),(u*v*.85+(u+v)*.1)*e*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  eggs.position.set(2.3, -0.02, 0.35);
  const flashes = sparks(kit, 200, 0x8dffb6, 0.8);
  const rays = Array.from({ length: 200 }, (_, i) => [i, rand(), rand() * 6.283, Math.sqrt(rand())]);
  const rings = kit.instances(new THREE.RingGeometry(0.13, 0.16, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), [0, 1, 2].map(() => ({ p: [0, -9, 0] })));
  rings.castShadow = false;
  const supply = kit.beam([2.95, -0.9, -2.2], [2.95, 0.2, -2.2], { color: GREEN, r: 0.1, k: 0 });
  floor.add(glow, arrows, hold, raman, uv, links, swell, eggs, flashes, rings, supply);

  // columns 0 and 2 hold data, 1 and 3 hold the helpers that get measured
  const isHelper = (i) => i % 2 === 1;
  const ones = Array.from({ length: N }, (_, i) => [1, 7, 13, 15, 21, 27, 31].includes(i));
  const lost = [5, 19, 29];
  const seats = lost.map((_, k) => k * 5 + 4);
  const storeAt = (k) => [-3.05 + k * 0.24, -2.2];
  const lay = (mesh, i, a, b, r) => {
    dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    dummy.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    dummy.scale.set(r, dir.length(), r);
    dummy.quaternion.setFromUnitVectors(up, dir.normalize());
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };
  const stand = (mesh, i, x, y, z, h) => { dummy.position.set(x, y, z); dummy.quaternion.identity(); dummy.scale.set(1, h, 1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); };

  return {
    object: kit.group(single, floor),
    camera: { pos: [0, 4.6, 7.4], look: [0, -0.2, 0] },
    shots: [
      { pos: [1.3, 1.0, 6.3], look: [0, 0, 0] },
      { pos: [-2.7, 4.3, 5.7], look: [-1.95, -0.1, 0.1] },
      { pos: [-0.1, 4.9, 6.6], look: [-0.95, -0.2, 0.2] },
      { pos: [1.4, 6.7, 8.9], look: [-0.05, -0.2, 0.0] },
      { pos: [0.5, 6.6, 8.6], look: [0, -0.2, -0.05] },
    ],
    update({ t, step, p }) {
      single.visible = step === 0;
      floor.visible = step > 0;
      if (step === 0) {
        // the spin wheels round the field; the electron cloud shields it
        // up for 0, over to 1, and back again
        const flip = bump(kit, p, 0.52, 0.64, 0.84, 0.96);
        const tilt = lerp(0.34, Math.PI - 0.34, flip);
        pointer.material.color.set(flip > 0.5 ? ONE : ZERO);
        pointer.material.emissive.copy(pointer.material.color);
        const a = t * 1.4 + p * 6;
        dir.set(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
        pointer.quaternion.setFromUnitVectors(up, dir);
        nucleus.quaternion.copy(pointer.quaternion);
        orbit.forEach(([r, u, ang, w], i) => {
          const q = Math.sqrt(1 - u * u);
          const b = ang + t * w * 0.5;
          electrons.put(i, q * Math.cos(b) * r, u * r, q * Math.sin(b) * r, 0.075);
        });
        electrons.flush();
        electrons.level(0.35 + 0.35 * ramp(p, 0, 0.4));
        shells.forEach((m, i) => { m.material.uniforms.k.value = (0.5 - i * 0.08) * ramp(p, 0.04 + i * 0.1, 0.3 + i * 0.1) + 0.12; });
        field.level(0.2 + 0.35 * ramp(p, 0.3, 0.7));
        return;
      }
      const at = [0, step === 1, step === 2, step === 3, step === 4];
      zones.register.light(at[1] ? 0.7 : 0);
      zones.gate.light(at[2] ? ramp(p, 0.2, 0.4) : 0);
      zones.measure.light(at[3] ? ramp(p, 0.25, 0.45) : 0);
      zones.storage.light(at[4] ? 0.8 : 0);
      [raman, uv, links, swell, flashes].forEach((o) => o.level(0));
      eggs.visible = at[3];
      rings.visible = at[4];
      supply.intensity(0);

      const go = at[2] ? ramp(p, 0.06, 0.4) : 0; // pairs slide down their row into the gate zone
      const measure = at[3] ? ramp(p, 0.04, 0.36) : 0;
      const gone = at[4] ? 1 - ramp(p, 0.06, 0.2) : 1;
      for (let i = 0; i < N; i++) {
        const r = Math.floor(i / 4);
        const c = i % 4;
        let [x, y, z] = [colX[c], 0, rowZ(r)];
        let [theta, phi, size, shine, big] = [Math.PI / 2, 0, 0.36, 0.8, 0.3];
        let hex = kit.phaseHex(0);
        if (at[1]) {
          const chosen = r === 2 || r === 5;
          theta = chosen ? (Math.PI / 2) * ramp(p, 0.16, 0.44) : 0;
          phi = chosen ? Math.PI * ramp(p, 0.56, 0.86) : 0;
          hex = theta > 0.4 ? kit.phaseHex(phi) : ZERO;
          if (chosen) big = 0.42;
        } else if (at[2]) {
          if (c > 1) {
            x = lerp(colX[c], c === 2 ? 0.05 : 0.45, go);
            y = 0.1 * Math.sin(go * Math.PI);
            size = lerp(0.36, 0.2, ramp(p, 0.72, 0.92));
          } else { shine = 0.4; }
        } else if (at[3]) {
          if (isHelper(i)) {
            x = lerp(colX[c], c === 1 ? 1.85 : 2.75, measure);
            y = 0.16 * Math.sin(measure * Math.PI);
            const seen = ramp(p, 0.4, 0.62);
            const one = ones[i];
            theta = lerp(Math.PI / 2, one ? Math.PI : 0, seen);
            hex = seen > 0.3 ? (one ? ONE : ZERO) : hex;
            shine = lerp(0.8, one ? 1.15 : 0.22, seen);
            big = lerp(0.3, one ? 0.6 : 0.3, seen);
          } else phi = 0;
        } else if (at[4]) {
          const k = lost.indexOf(i);
          if (k >= 0) {
            const arrive = ramp(p, 0.34 + k * 0.13, 0.5 + k * 0.13);
            if (arrive > 0) { // a spare from storage takes the empty place
              const [sx, sz] = storeAt(seats[k]);
              const lane = clamp(arrive * 2);
              const slide = clamp(arrive * 2 - 1);
              x = lerp(sx, colX[c], arrive);
              z = lerp(lerp(sz, rowZ(r) - DZ / 2, ramp(lane, 0, 1)), rowZ(r), ramp(slide, 0, 1));
              size = 0.36 * ramp(p, 0.8, 0.9);
              theta = 0;
              hex = ZERO;
              shine = 0.95;
              big = 0.36;
            } else { shine = gone; size *= gone; big = 0.3 + (1 - gone) * 0.4; }
          }
        }
        dir.set(Math.sin(theta) * Math.cos(phi), Math.cos(theta), -Math.sin(theta) * Math.sin(phi));
        dummy.position.set(x, y, z);
        dummy.quaternion.setFromUnitVectors(up, dir);
        dummy.scale.setScalar(Math.max(1e-4, size));
        dummy.updateMatrix();
        arrows.setMatrixAt(i, dummy.matrix);
        arrows.setColorAt(i, tone.set(hex));
        glow.put(i, x, y, z, big);
        glow.tint(i, size < 0.01 ? ATOM : hex, shine);
        stand(hold, i, x, y, z, at[3] && isHelper(i) && measure > 0.95 ? 0.001 : 1.5);
      }
      for (let k = 0; k < STORE; k++) {
        const [x, z] = storeAt(k);
        const taken = at[4] && seats.includes(k) ? 1 - ramp(p, 0.33 + seats.indexOf(k) * 0.13, 0.35 + seats.indexOf(k) * 0.13) : 1;
        const topped = at[4] && seats.includes(k) ? ramp(p, 0.84, 0.97) : 0;
        const on = Math.max(taken, topped);
        glow.put(N + k, x, 0, z, 0.24 * on);
        glow.tint(N + k, ATOM, at[4] ? 0.95 : 0.4);
        stand(hold, N + k, x, 0, z, 1.3);
      }
      glow.flush();
      [arrows, hold].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
      arrows.instanceColor.needsUpdate = true;

      if (at[1]) { // two green beams land on every atom of the chosen rows
        [2, 5].forEach((r, a) => colX.forEach((x, c) => [-1, 1].forEach((side, b) => {
          lay(raman, a * 8 + c * 2 + b, [x + side * 0.2, 1.75, rowZ(r)], [x - side * 0.03, -0.24, rowZ(r)], 0.034);
        })));
        raman.instanceMatrix.needsUpdate = true;
        raman.level(Math.max(bump(kit, p, 0.08, 0.16, 0.44, 0.5), ramp(p, 0.52, 0.58)) * 0.95);
      }
      if (at[2]) {
        const fire = ramp(p, 0.44, 0.52);
        for (let r = 0; r < ROWS; r++) {
          lay(uv, r, [0.25, 1.5, rowZ(r)], [0.25, -0.42, rowZ(r)], 0.13);
          lay(links, r, [0.08, 0, rowZ(r)], [0.42, 0, rowZ(r)], 0.03);
        }
        uv.instanceMatrix.needsUpdate = true;
        links.instanceMatrix.needsUpdate = true;
        uv.level(fire * (1 - ramp(p, 0.7, 0.86)) * 0.2);
        links.level(ramp(p, 0.74, 0.92));
        const size = ramp(p, 0.48, 0.66);
        swell.level(size * 0.9);
        if (swell.visible) {
          for (let k = 0; k < ROWS * 2; k++) {
            const side = k % 2;
            const w = 0.5 + 0.34 * Math.sin(t * 1.5 + Math.floor(k / 2)) * (side ? 1 : -1);
            puff.forEach(([x, y, z], i) => {
              swell.put(k * M + i, (side ? 0.45 : 0.05) + x * size * 0.27, y * size * 0.27, rowZ(Math.floor(k / 2)) + z * size * 0.27, 0.045);
              swell.tint(k * M + i, 0xc9a2ff, 0.25 + w * 0.75);
            });
          }
          swell.flush();
        }
      }
      if (at[3]) {
        eggs.material.uniforms.k.value = ramp(p, 0.34, 0.48) * 0.75;
        flashes.level(ramp(p, 0.44, 0.56));
        if (flashes.visible) {
          const lit = [1, 7, 13, 15, 21, 27, 31];
          rays.forEach(([k, u, a, r]) => {
            const i = lit[k % lit.length];
            const q = (u + t * 0.35) % 1;
            flashes.put(k, (i % 4 === 1 ? 1.85 : 2.75) + Math.cos(a) * q * r * 0.7, q * 1.7, rowZ(Math.floor(i / 4)) + Math.sin(a) * q * r * 0.7, 0.075 * Math.sin(q * Math.PI));
          });
          flashes.flush();
        }
      }
      if (at[4]) {
        lost.forEach((i, k) => {
          const open = ramp(p, 0.16, 0.28) * (1 - ramp(p, 0.5 + k * 0.13, 0.56 + k * 0.13));
          dummy.position.set(colX[i % 4], 0, rowZ(Math.floor(i / 4)));
          dummy.quaternion.identity();
          dummy.scale.setScalar(Math.max(0.001, open));
          dummy.updateMatrix();
          rings.setMatrixAt(k, dummy.matrix);
        });
        rings.instanceMatrix.needsUpdate = true;
        rings.material.opacity = 0.95;
        supply.intensity(ramp(p, 0.72, 0.84) * 0.7);
      }
    },
  };
}
