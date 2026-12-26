// Pasqal Orion Beta: a black cabinet on castors with a glowing logo, five modules and one crowded breadboard inside.
// Proportions come from the Orion Beta technical overview (3.3 × 2.1 × 1.6 m), the breadboard from Pasqal's own photograph.
// The vacuum chamber is shown without its lid, and the atoms and lenses are enlarged. Light is drawn in visible colours.
import { seeded, fuse, light, atomCloud, phaseMask, hardware, softBall } from '../quera/model.js';
import { loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('pasqal-white');
const MARK = await loadLogo('pasqal-mark');
const [W, H, D] = [5.66, 3.6, 2.74];
const RISE = 0.36; // height of the light above the breadboard
const CORE = [0.35, 0.61, -0.2]; // where the atoms sit inside the cabinet
const SKINS = ['front', 'doors', 'left', 'right', 'roof'];
const OUTSIDE = [...SKINS, 'frame']; // what still shows when the cabinet is shut: the frame carries the castors
const MINT = 0x8ff5cd;
const CORAL = 0xff7a55;
const AMBER = 0xffc46b;
const ATOM = [0.42, 1, 0.76];

/** Register shapes, 126 places each. A place beyond the shape's own count has no atom and is drawn dark. */
function shapes() {
  const flat = [];
  for (let r = -8; r <= 8; r++) for (let c = -8; c <= 8; c++) flat.push([0, r * 0.0165 * 0.866, (c + (r % 2 ? 0.5 : 0)) * 0.0165]);
  flat.sort((a, b) => Math.hypot(a[1], a[2]) - Math.hypot(b[1], b[2]));

  const tower = [];
  const half = (v) => 0.088 * Math.exp(-3.1 * v) + 0.003;
  const put = (v, x, z) => tower.push([x * half(v), v * 0.35 - 0.17, z * half(v)]);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 22; i++) corners.forEach(([x, z]) => put((i / 21) ** 0.9 * 0.93, x, z));
  const side = (v, spots) => corners.forEach(([x, z], k) => { const [u, w] = corners[(k + 1) % 4]; spots.forEach((f) => put(v, x + (u - x) * f, z + (w - z) * f)); });
  side(0.2, [0.2, 0.4, 0.6, 0.8]);
  side(0.42, [0.33, 0.67]);
  side(0.13, [0.3, 0.5, 0.7]);
  tower.push([0, 0.17, 0], [0, 0.186, 0]);

  const torus = Array.from({ length: 120 }, (_, i) => {
    const a = ((i % 20) / 20) * Math.PI * 2;
    const b = (Math.floor(i / 20) / 6) * Math.PI * 2;
    const r = 0.12 + Math.cos(b) * 0.042;
    return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * 0.042];
  });
  const ball = Array.from({ length: 84 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 84;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y) * 0.15;
    return [Math.cos(a) * r, y * 0.15, Math.sin(a) * r];
  });
  return { flat: flat.slice(0, 126), solid: [tower, torus, ball] };
}

/** The atoms between the lenses: a flat sheet in everyday use, 3D shapes when solid = 1. */
function register(kit) {
  const { flat, solid } = shapes();
  const cloud = atomCloud(kit, 126);
  cloud.userData.draw = (t, mix, big = 1) => {
    const cycle = Math.max(0, t) / 7;
    const now = Math.floor(cycle) % 3;
    const move = kit.ramp(cycle % 1, 0.76, 1);
    const [a, b] = [solid[now], solid[(now + 1) % 3]];
    const spin = t * 0.28;
    const [c, s] = [Math.cos(spin), Math.sin(spin)];
    for (let i = 0; i < 126; i++) {
      const p = a[i] || [0, 0, 0];
      const q = b[i] || [0, 0, 0];
      const x = kit.lerp(p[0], q[0], move);
      const z = kit.lerp(p[2], q[2], move);
      const there = kit.lerp(a[i] ? 1 : 0, b[i] ? 1 : 0, move);
      const f = flat[i];
      const lit = kit.lerp(1, there * (0.86 + 0.14 * Math.sin(t * 1.7 + i * 2.1)), mix);
      cloud.set(i, (x * c + z * s) * mix, kit.lerp(f[1] * big, kit.lerp(p[1], q[1], move), mix), kit.lerp(f[2] * big, z * c - x * s, mix), kit.lerp(0.015 * big, 0.0225, mix), ATOM[0] * lit, ATOM[1] * lit, ATOM[2] * lit);
    }
    cloud.done();
  };
  cloud.userData.draw(0, 0);
  return cloud;
}

/** Steel chamber of eight ports, lid off. The atoms are at the origin and the lenses face each other along x. */
function vacuumChamber(kit) {
  const { THREE, group, at, box, cylinder, rod } = kit;
  const R = 0.37;
  const width = 2 * R * Math.tan(Math.PI / 8);
  const wall = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2((x * width) / 2, y * 0.2)));
  wall.holes.push(new THREE.Path().absarc(0, 0, 0.105, 0, Math.PI * 2, true));
  const flange = new THREE.Shape().absarc(0, 0, 0.142, 0, Math.PI * 2, false);
  flange.holes.push(new THREE.Path().absarc(0, 0, 0.1, 0, Math.PI * 2, true));
  const plates = new THREE.Group();
  const bolts = [];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const g = group(
      kit.mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.05, bevelEnabled: false, curveSegments: 40 }), 'steel'),
      at(kit.mesh(new THREE.ExtrudeGeometry(flange, { depth: 0.026, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 40 }), 'steelBrushed'), 0, 0, 0.052),
      at(kit.mesh(new THREE.CircleGeometry(0.1, 40), 'glass'), 0, 0, 0.062),
    );
    g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    g.rotation.y = a;
    plates.add(g);
    for (let j = 0; j < 12; j++) {
      const b = (j / 12) * Math.PI * 2 + 0.13;
      const [u, v, w] = [Math.cos(b) * 0.122, Math.sin(b) * 0.122, R + 0.088];
      bolts.push({ p: [Math.cos(a) * u + Math.sin(a) * w, v, Math.cos(a) * w - Math.sin(a) * u], r: [Math.PI / 2, a, 0] });
    }
  }
  const ringShape = new THREE.Shape(Array.from({ length: 8 }, (_, k) => { const a = ((k + 0.5) * Math.PI) / 4; return new THREE.Vector2(Math.sin(a) * 0.475, Math.cos(a) * 0.475); }));
  ringShape.holes.push(new THREE.Path().absarc(0, 0, 0.33, 0, Math.PI * 2, true));
  const rim = at(kit.mesh(new THREE.ExtrudeGeometry(ringShape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 60 }).rotateX(-Math.PI / 2), 'steelBrushed'), 0, 0.2, 0);
  const holes = kit.instances(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 16), 'black', Array.from({ length: 32 }, (_, k) => { const a = (k / 32) * Math.PI * 2 + 0.1; return { p: [Math.sin(a) * 0.392, 0.236, Math.cos(a) * 0.392] }; }));
  const shell = group(fuse(kit, group(
    plates, rim, at(cylinder(0.45, 0.04, 'steelBrushed', { seg: 8 }), 0, -0.22, 0), at(cylinder(0.2, 0.12, 'steel'), 0, -0.3, 0),
    rod([0.3, -0.28, -0.3], [0.62, -0.28, -0.44], 0.05, 'steel'), at(cylinder(0.09, 0.34, 'steel'), 0.66, -0.16, -0.45), at(box(0.2, 0.1, 0.2, 'black', 0.02), 0.66, 0.05, -0.45),
  )), kit.instances(new THREE.CylinderGeometry(0.009, 0.009, 0.022, 6), 'darkMetal', bolts), holes);

  const barrel = [[0.092, 0], [0.108, 0.006], [0.108, 0.09], [0.094, 0.1], [0.094, 0.012], [0.092, 0]];
  const lensPair = fuse(kit, group(...[-1, 1].flatMap((s) => {
    const tube = kit.lathe(barrel, 'steelBrushed', 48);
    tube.rotation.z = -s * (Math.PI / 2);
    tube.position.x = s * 0.17;
    const glass = kit.lathe([[0, -0.03], [0.05, -0.022], [0.09, 0], [0.09, 0.03], [0, 0.03]], 'glass', 48);
    glass.rotation.z = -s * (Math.PI / 2);
    glass.position.x = s * 0.2;
    return [tube, glass, at(box(0.05, 0.11, 0.09, 'aluminium', 0.01), s * 0.22, -0.155, 0)];
  }), at(box(0.62, 0.025, 0.14, 'steelBrushed', 0.008), 0, -0.2, 0)));
  return { shell, lensPair };
}

/** Lettering or a logo on a flat plate. */
function label(kit, w, h, draw) {
  const map = kit.texture(1024, Math.round((1024 * h) / w), draw);
  return new kit.THREE.Mesh(new kit.THREE.PlaneGeometry(w, h), new kit.THREE.MeshBasicMaterial({ map, transparent: true }));
}

/** Everything in the cabinet, in cabinet coordinates (centre at the origin, floor at −H / 2). */
function cabinet(kit) {
  const { THREE, group, at, box, cylinder, rod, paint } = kit;
  const hw = hardware(kit, RISE);
  const [cx, cy, cz] = CORE;
  const base = -H / 2;
  const skin = paint(0x3f4447, { metalness: 0.35, roughness: 0.5 });
  const seam = paint(0x070909, { metalness: 0.2, roughness: 0.8 });
  const alu = paint(0x9aa1a4, { metalness: 0.9, roughness: 0.32 });
  const mintSoft = paint(0x35d29a, { emissive: 0.5, roughness: 0.4 });
  const coralLit = paint(CORAL, { emissive: 1.2, roughness: 0.4 });

  /* Panels. y levels: feet −1.8 to −1.62, doors to −0.36, band to 0.4, name panel to 1.8 */
  const [low, mid, high] = [-1.62, -0.36, 0.4];
  const screws = (list) => kit.instances(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 12).rotateX(Math.PI / 2), 'darkMetal', list);
  const edge = (x0, x1, y0, y1, n) => Array.from({ length: n }, (_, i) => i / (n - 1)).flatMap((f) => [[x0 + (x1 - x0) * f, y0], [x0 + (x1 - x0) * f, y1]]).map(([x, y]) => ({ p: [x, y, 0.036] }));
  const slab = (x0, x1, y0, y1, d = 0.06) => at(box(x1 - x0 - 0.012, y1 - y0 - 0.012, d, skin, 0.01), (x0 + x1) / 2, (y0 + y1) / 2, 0);
  const [L, Rr] = [-W / 2, W / 2];
  const strip = Rr - 0.42;
  const front = at(group(
    fuse(kit, group(slab(L, strip - 0.05, high, H / 2), slab(L, strip - 0.05, mid, high), slab(strip, Rr, mid, H / 2), at(box(W - 0.02, H / 2 - mid, 0.02, seam, 0), 0, (H / 2 + mid) / 2, -0.042))), // a dark backing, so no light leaks through the seams
    screws([...edge(L + 0.05, strip - 0.1, high + 0.05, H / 2 - 0.05, 6), ...edge(L + 0.05, strip - 0.1, mid + 0.05, high - 0.05, 6), ...edge(strip + 0.05, Rr - 0.05, mid + 0.05, H / 2 - 0.05, 2)]),
  ), 0, 0, D / 2);
  const name = label(kit, 1.1, 1.1, (g, w) => {
    g.shadowColor = '#8ff5cd';
    g.shadowBlur = w * 0.03;
    stamp(g, MARK, w * 0.08, w * 0.08, w * 0.84, '#8ff5cd');
  });
  name.position.set(L + 0.525 * (strip - L), 1.12, 0.034);
  const spill = new THREE.PointLight(MINT, 1.6, 3.4, 1.4); // the sign lights the panel around it
  spill.position.set(name.position.x, 1.05, 0.75);
  front.add(name, spill);

  const leaf = [0, 0.22, 0.41, 0.6, 0.8, 1].map((f) => L + f * W);
  const doors = at(group(
    fuse(kit, group(at(box(W - 0.02, mid - low, 0.02, seam, 0), 0, (low + mid) / 2, -0.042), ...leaf.slice(1).flatMap((x, i) => [
      slab(leaf[i], x, low, mid),
      ...[low + 0.16, mid - 0.16].map((y) => at(box(0.07, 0.1, 0.03, 'black', 0.008), i % 2 ? x - 0.06 : leaf[i] + 0.06, y, 0.04)),
    ]))),
    screws(leaf.slice(1).flatMap((x, i) => edge(leaf[i] + 0.04, x - 0.04, low + 0.04, mid - 0.04, 2))),
  ), 0, 0, D / 2);

  /* End panel: a plate with a chamfered lower edge hangs over the lower one, and an emergency stop sits in the middle */
  const end = (s) => {
    const poly = (pts) => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.05, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1 });
      return kit.mesh(g, skin);
    };
    const d = D / 2 - 0.01;
    const g = group(
      poly([[-d, 0.36], [-0.34, 0.36], [0, 0.72], [0, H / 2], [-d, H / 2]]), poly([[0.012, 0.72], [0.35, 0.36], [d, 0.36], [d, H / 2], [0.012, H / 2]]),
      poly([[-d, mid], [d, mid], [d, 0.345], [0.344, 0.345], [0.006, 0.7], [-0.334, 0.345], [-d, 0.345]]),
      poly([[-d, low], [-0.006, low], [-0.006, mid - 0.012], [-d, mid - 0.012]]), poly([[0.006, low], [d, low], [d, mid - 0.012], [0.006, mid - 0.012]]),
      at(box(0.42, 0.56, 0.02, 'black', 0.02), 0, 1.4, 0.06), at(kit.mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 32).rotateX(Math.PI / 2), 'grey'), 0, 1.4, 0.08),
      at(kit.mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.05, 32).rotateX(Math.PI / 2), paint(0xc7202a, { roughness: 0.35, emissive: 0.15 })), 0, 1.4, 0.115),
    );
    const o = fuse(kit, g);
    o.rotation.y = (s * Math.PI) / 2;
    o.position.x = s * (W / 2 - 0.05);
    return group(o);
  };
  const left = end(-1);
  const right = end(1);
  const roof = at(fuse(kit, group(box(W, 0.06, D, skin, 0.02), at(box(1.5, 0.03, 0.9, 'black', 0.01), -1.2, 0.04, -0.4), at(box(1.5, 0.03, 0.9, 'black', 0.01), 1.2, 0.04, -0.4))), 0, H / 2 + 0.01, 0);

  /* Frame, table and castors */
  const post = (w, h, d, x, y, z) => at(box(w, h, d, alu, 0.015), x, y, z);
  const [fx, fz] = [W / 2 - 0.18, D / 2 - 0.16];
  const holes = kit.opticalTable(5, 2.2).children[1];
  holes.position.y = -0.298;
  const frame = group(
    fuse(kit, group(
      ...[-1, 1].flatMap((x) => [-1, 1].map((z) => post(0.16, 3.36, 0.16, x * fx, 0.06, z * fz))),
      ...[-1, 1].flatMap((z) => [1.66, low + 0.08].map((y) => post(2 * fx, 0.14, 0.14, 0, y, z * fz))),
      ...[-1, 1].flatMap((x) => [1.66, low + 0.08, -0.52].map((y) => post(0.14, 0.14, 2 * fz, x * fx, y, 0))),
      at(box(5, 0.2, 2.2, 'darkMetal', 0.02), 0, -0.4, 0), at(box(5, 0.01, 2.2, 'steelBrushed', 0), 0, -0.303, 0),
      at(box(W - 0.3, 3.2, 0.03, 'black', 0.005), 0, 0.05, -D / 2 + 0.03),
      ...[-0.42, 0, 0.42].flatMap((x) => [-0.8, 0.8].map((z) => at(cylinder(0.11, 0.2, 'black'), x * 4.2, -0.52, z))),
      ...[-0.45, -0.15, 0.15, 0.45].flatMap((x) => [-1, 1].flatMap((z) => [
        at(kit.mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 28).rotateZ(Math.PI / 2), 'rubber'), x * W, base + 0.085, z * (D / 2 - 0.2)),
        at(box(0.1, 0.05, 0.15, 'black', 0.01), x * W, base + 0.17, z * (D / 2 - 0.2)),
      ])),
    )),
    holes,
  );
  const chain = kit.instances(new THREE.BoxGeometry(0.034, 0.12, 0.2), 'white', Array.from({ length: 92 }, (_, i) => ({ p: [-2.2 + i * 0.047, 1.52, 0.72 + Math.sin(i * 0.1) * 0.012] })));

  /* The optical core. Its parts share one origin: the atoms. */
  const here = (o) => at(o, cx, cy, cz);
  const [bx, bz] = [-cx, -cz]; // middle of the breadboard, seen from the atoms
  const bridge = new THREE.Shape([[-1.15, 0], [1.15, 0], [1.15, 0.42], [-1.15, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)));
  [-0.62, 0, 0.62].forEach((x) => bridge.holes.push(new THREE.Path().absarc(x, 0.21, 0.15, 0, Math.PI * 2, true)));
  const support = (z) => at(kit.mesh(new THREE.ExtrudeGeometry(bridge, { depth: 0.06, bevelEnabled: false, curveSegments: 40 }), 'aluminium'), bx, -RISE - 0.55, z);
  const sign = label(kit, 3.44, 0.12, (g, w, h) => {
    g.fillStyle = '#101314';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8fff0';
    g.textBaseline = 'middle';
    g.font = `500 ${h * 0.72}px Figtree, "Helvetica Neue", Arial, sans-serif`;
    stamp(g, LOGO, w * 0.025, h * 0.1, h * 2.7);
    g.textAlign = 'right';
    g.fillStyle = '#d9d6ea';
    g.fillText('ORION', w * 0.95, h * 0.55);
  });
  sign.position.set(bx, -RISE - 0.066, bz + 0.862);
  const board = kit.opticalTable(3.5, 1.7).children[1];
  board.position.set(bx, -RISE + 0.002, bz);
  const slabPart = here(group(fuse(kit, group(at(box(3.5, 0.13, 1.72, 'darkMetal', 0.012), bx, -RISE - 0.066, bz), at(box(3.5, 0.008, 1.7, 'steelBrushed', 0), bx, -RISE - 0.002, bz), support(bz + 0.6), support(bz - 0.66))), board, sign));

  const red = [[-0.62, 0.86], [-0.3, 0.86], [0.12, 0.86]];
  const optics = here(group(
    fuse(kit, group(
      ...red.map((p) => hw.lens(p, Math.PI / 2, 0.095, true)), hw.lens([-0.46, 0.86], Math.PI / 2, 0.085), hw.lens([-0.05, 0.86], Math.PI / 2, 0.095),
      hw.mirror([-0.86, 0.86], [-1, 0], [0, -1], 0.08), hw.mirror([0.36, 0.86], [1, 0], [0, -1], 0.09), hw.mirror([0.36, 0.6], [0, -1], [-1, 0], 0.07),
      hw.block([-1.2, -0.5], [1.1, 0.36, 0.24], 'aluminium'), hw.block([-1.9, 0.66], [0.3, 0.42, 0.34], 'aluminium'),
      // periscope and camera, standing on four posts
      hw.mirror([0.82, 0], [1, 0], [0, 1], 0.09), hw.lens([0.82, 0.24], 0, 0.08, true), hw.block([0.82, 0.42], [0.19, 0.86, 0.15], 'black'),
      ...[-1, 1].flatMap((x) => [0.66, 0.92].map((z) => rod([0.82 + x * 0.13, -RISE, z], [0.82 + x * 0.13, 0.18, z], 0.034, 'steel'))),
      at(box(0.4, 0.62, 0.36, 'aluminium', 0.03), 0.82, 0.49, 0.77), at(box(0.42, 0.06, 0.38, 'black', 0.02), 0.82, 0.8, 0.77), at(box(0.42, 0.06, 0.38, 'black', 0.02), 0.82, 0.19, 0.77),
      ...Array.from({ length: 5 }, (_, i) => at(box(0.12, 0.012, 0.01, 'black', 0), 0.84, 0.42 + i * 0.03, 0.952)),
      ...[[-0.11, 0.68], [0.08, 0.6]].map(([x, y]) => at(kit.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 20).rotateX(Math.PI / 2), 'steel'), 0.82 + x, y, 0.96)),
      at(box(0.14, 0.08, 0.008, 'white', 0), 0.84, 0.7, 0.952), at(box(0.04, 0.12, 0.012, 'gold', 0.004), 0.69, 0.5, 0.952),
      hw.block([1.2, 0.4], [0.18, 0.3, 0.4], 'black'),
    )),
    kit.cables([[[-2.0, 0.02, 0.66], [-2.35, 0.1, 0.7], [-2.5, -0.35, 0.8], [-2.2, -0.8, 0.9]], [[-2.0, -0.12, 0.6], [-2.45, -0.1, 0.5], [-2.55, -0.5, 0.6], [-2.1, -0.88, 0.5]], [[-1.2, -0.02, -0.5], [-1.3, 0.3, -0.7], [-1.9, 0.2, -0.8], [-2.3, -0.6, -0.8]]], 0.022, 'rubber'),
    kit.cables([[[0.7, 0.6, 0.97], [0.6, 0.5, 1.12], [0.42, 0.2, 1.05], [0.5, -0.33, 1.0]], [[0.66, 0.1, -0.45], [0.5, 0.5, -0.4], [0.9, 0.62, -0.2], [1.25, -0.1, 0.4]]], 0.016, paint(0xd8344a, { roughness: 0.45 })),
    kit.cables([[[1.2, 0.0, 0.45], [1.5, 0.1, 0.6], [1.62, -0.4, 0.7], [1.5, -0.88, 0.9]], [[1.2, -0.08, 0.36], [1.55, 0, 0.4], [1.7, -0.5, 0.4], [1.75, -0.88, 0.6]]], 0.014, paint(0x3b6cff, { roughness: 0.45 })),
  ));

  /* Light modulator: a mirror whose pixels delay the light */
  const hologram = phaseMask(kit, 30, 12);
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.21), new THREE.MeshStandardMaterial({ map: hologram, emissiveMap: hologram, color: 0xffa586, emissive: 0xff9a78, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.6 }));
  mask.position.z = 0.048;
  const slm = here(group(at(group(fuse(kit, group(
    box(0.42, 0.36, 0.09, 'black', 0.02), at(box(0.32, 0.25, 0.006, 'steel', 0.003), 0, 0, 0.0435), at(box(0.18, 0.012, 0.16, paint(0xc98a35, { roughness: 0.4 }), 0), 0, -0.1, -0.12),
    hw.stand(0.18), at(box(0.26, 0.04, 0.2, 'steelBrushed', 0.01), 0, -RISE + 0.02, 0),
  )), mask), -1.8, 0, 0)));
  slm.children[0].rotation.y = 1.112; // halfway between the incoming laser and the chamber

  /* The movable tweezers join the fixed ones at a beam-splitting cube */
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), paint(0xffc9b8, { opacity: 0.42, roughness: 0.05, emissive: 0.12 }));
  const crystal = paint(0xffe0a6, { emissive: 0.45, roughness: 0.15 });
  const deflector = (z, upright) => at(group(
    box(0.12, 0.12, 0.08, crystal, 0.004), ...[-1, 1].map((k) => at(box(0.24, 0.03, 0.13, 'aluminium', 0.006), 0, k * 0.085, 0)), ...[-1, 1].map((k) => at(box(0.03, 0.2, 0.13, 'aluminium', 0.006), k * 0.105, 0, 0)),
    at(cylinder(0.018, 0.08, 'brass', { seg: 18 }), upright ? 0.04 : -0.05, 0.13, 0), hw.stand(0.1),
  ), -1, 0, z);
  const aod = here(group(
    at(cube, -1, 0, 0),
    fuse(kit, group(at(hw.stand(0.075), -1, 0, 0), deflector(0.56, false), deflector(0.36, true), hw.collimator([-1, 0.78], Math.PI), hw.lens([-1, 0.18], 0, 0.08))),
  ));
  const feed = here(fuse(kit, group(
    hw.collimator([-1.4, 0.532], Math.atan2(-0.6, -0.8)), hw.lens([-1.38, 0], Math.PI / 2, 0.095, true), hw.lens([-0.68, 0], Math.PI / 2, 0.095, true),
    hw.collimator([0, -0.62], 0), hw.collimator([-0.46, 0.46], 2.356), hw.collimator([-0.46, -0.46], 0.785),
  )));

  const { shell, lensPair } = vacuumChamber(kit);
  const chamber = here(shell);
  const lenses = here(lensPair);
  const atoms = register(kit);
  const beams = {
    trap: light(kit, [[[-1.38, 0, 0.56], [-1.8, 0, 0], 0.03], [[-1.8, 0, 0], [-1.38, 0, 0], 0.03, 0.05], [[-1.38, 0, 0], [-0.44, 0, 0], 0.05, 0.068]], CORAL, 0.8),
    focus: light(kit, [[[-0.44, 0, 0], [-0.2, 0, 0], 0.068, 0.075], [[-0.2, 0, 0], [0, 0, 0], 0.075, 0.02], [[0, 0, 0], [0.2, 0, 0], 0.02, 0.075]], CORAL, 0.8),
    mover: light(kit, [[[-1, 0, 0.76], [-1, 0, 0], 0.017], [[-1, 0, 0], [-0.2, 0, 0], 0.02, 0.026]], AMBER, 1),
    glow: light(kit, [[[0.2, 0, 0], [0.82, 0, 0], 0.05, 0.042], [[0.82, 0, 0], [0.82, 0, 0.35], 0.042, 0.034]], MINT, 0.5),
    drive: light(kit, [[[0, 0, -0.6], [0, 0, 0.5], 0.026, 0.026]], 0x5aa2ff, 0.9),
  };
  const rays = here(group(...Object.values(beams)));
  const qubits = here(group(atoms));

  /* Four modules in the lower bay */
  const [bw, bh, bd] = [1.14, 0.92, 1.9];
  const tray = (x, ...inside) => at(group(fuse(kit, group(
    at(box(bw, 0.05, bd, alu, 0.01), 0, -bh / 2, 0), at(box(bw, 0.04, bd, alu, 0.01), 0, bh / 2, 0),
    ...[-1, 1].flatMap((a1) => [-1, 1].map((b1) => at(box(0.05, bh, 0.05, alu, 0.008), a1 * (bw / 2 - 0.025), 0, b1 * (bd / 2 - 0.025)))), ...inside,
  ))), x, -1.06, 0.06);
  const face = bd / 2 - 0.02;
  const lasers = tray(-1.86, ...[-0.28, 0, 0.28].flatMap((y, i) => [
    at(box(1.0, 0.2, 1.6, i === 1 ? 'aluminium' : 'darkMetal', 0.02), 0, y, 0), at(box(0.5, 0.05, 0.01, 'steelBrushed', 0), -0.18, y, 0.806),
    at(kit.mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 28).rotateX(Math.PI / 2), 'steel'), 0.32, y, 0.83), at(kit.mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 24).rotateX(Math.PI / 2), coralLit), 0.32, y, 0.875),
  ]));
  const electronics = tray(-0.62, ...Array.from({ length: 7 }, (_, i) => -0.37 + i * 0.123).flatMap((y, i) => [
    at(box(1.02, 0.108, 1.7, i % 3 === 1 ? 'aluminium' : 'black', 0.008), 0, y, 0.02), at(box(0.022, 0.05, 0.03, 'steel', 0.004), -0.47, y, face), at(box(0.022, 0.05, 0.03, 'steel', 0.004), 0.47, y, face),
    ...Array.from({ length: 9 }, (__, k) => at(box(0.026, 0.026, 0.008, (i * 5 + k * 3) % 7 < 3 ? mintSoft : 'darkMetal', 0), -0.34 + k * 0.062, y, 0.872)),
    at(box(0.16, 0.05, 0.008, i % 3 === 1 ? 'black' : 'darkMetal', 0), 0.33, y, 0.872),
  ]));
  const pumps = tray(0.62,
    at(cylinder(0.27, 0.5, 'steel'), -0.18, -0.16, 0.42), at(cylinder(0.33, 0.06, 'steelBrushed'), -0.18, 0.12, 0.42), at(cylinder(0.33, 0.05, 'steelBrushed'), -0.18, 0.19, 0.42), at(cylinder(0.2, 0.14, 'steel'), -0.18, 0.29, 0.42),
    ...Array.from({ length: 6 }, (_, i) => at(kit.torus(0.275, 0.008, 'darkMetal'), -0.18, -0.36 + i * 0.07, 0.42)),
    at(box(0.36, 0.5, 0.6, 'aluminium', 0.03), 0.32, -0.16, 0.5), at(box(0.24, 0.14, 0.01, 'blackGloss', 0), 0.32, -0.02, 0.806), at(box(0.12, 0.05, 0.012, mintSoft, 0), 0.3, -0.02, 0.81),
    rod([-0.18, 0.05, 0.1], [-0.18, 0.05, -0.7], 0.09, 'steel'), at(box(0.8, 0.6, 0.7, 'darkMetal', 0.03), 0, -0.1, -0.5));
  const fan = (x, y) => [at(kit.mesh(new THREE.TorusGeometry(0.17, 0.014, 8, 40), 'steel'), x, y, 0.83), at(kit.mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 32), 'steel'), x, y, 0.83), at(kit.mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 36).rotateX(Math.PI / 2), seam), x, y, 0.812), at(box(0.32, 0.012, 0.012, 'steel', 0), x, y, 0.832), at(box(0.012, 0.32, 0.012, 'steel', 0), x, y, 0.832)];
  const power = tray(1.86, at(box(1.02, 0.78, 1.6, 'black', 0.02), 0, -0.01, 0), ...fan(-0.26, 0.15), ...fan(0.24, 0.15), ...Array.from({ length: 9 }, (_, i) => at(box(0.03, 0.2, 0.03, 'aluminium', 0), -0.4 + i * 0.1, -0.24, 0.81)));

  const lamp = new THREE.PointLight(0xffe9dc, 6, 6, 1.5);
  lamp.position.set(-0.4, 1.4, 1.08); // behind the front panel, so it never lights the outside
  return { sign: name.material, atoms, beams, lamp, parts: { front, doors, left, right, roof, frame, chain, slabPart, feed, optics, slm, aod, chamber, lenses, rays, qubits, lasers, electronics, pumps, power } };
}

/** Rows of supercomputer racks on a raised floor. */
function dataHall(kit) {
  const { THREE, group, at } = kit;
  const rand = seeded(17);
  const front = kit.texture(256, 768, (g, w, h) => {
    g.fillStyle = '#0c0f11';
    g.fillRect(0, 0, w, h);
    for (let y = 14; y < h - 10; y += 15) {
      g.fillStyle = '#1d2326';
      g.fillRect(16, y, w - 32, 11);
      for (let x = 24; x < w - 30; x += 11) {
        if (rand() < 0.3) { g.fillStyle = rand() < 0.75 ? '#5fe0b2' : '#ff8a5e'; g.fillRect(x, y + 4, 5, 3); }
      }
    }
  });
  const spots = [];
  [-4.6, -9.4].forEach((z) => { for (let i = -7; i <= 7; i++) spots.push([i * 1.3 + 0.4, z]); });
  [6.9].forEach((x) => { for (let i = 0; i < 3; i++) spots.push([x + Math.sign(x) * i * 1.3, -0.2]); });
  const bodies = kit.instances(new THREE.BoxGeometry(1.24, 4.1, 2.4), kit.paint(0x15191b, { metalness: 0.6, roughness: 0.4 }), spots.map(([x, z]) => ({ p: [x, -H / 2 + 2.05, z] })));
  const faces = kit.instances(new THREE.PlaneGeometry(1.12, 3.9), new THREE.MeshStandardMaterial({ map: front, emissiveMap: front, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.3, metalness: 0.4 }), spots.map(([x, z]) => ({ p: [x, -H / 2 + 2.05, z + 1.205] })));
  const tiles = kit.texture(1024, 1024, (g, w, h) => {
    const s = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    s.addColorStop(0, 'rgba(120,84,74,.62)');
    s.addColorStop(0.5, 'rgba(92,48,38,.4)');
    s.addColorStop(1, 'rgba(58,15,6,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0,0,0,.55)';
    for (let i = 0; i < w; i += 32) { g.fillRect(i, 0, 2, h); g.fillRect(0, i, w, 2); }
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(38, 38).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tiles, transparent: true, depthWrite: false, roughness: 0.4, metalness: 0.1 }));
  floor.receiveShadow = true;
  return group(bodies, faces, at(floor, 0, -H / 2, 0));
}

export function buildMachine(kit) {
  const m = cabinet(kit);
  const { group } = kit;
  const [cx, cy, cz] = CORE;
  const hall = dataHall(kit);
  const shadow = kit.at(kit.floorShadow(4.2), 0, -H / 2 + 0.01, 0);
  const lift = [0, 0.1, 0.95];
  const core = ['slabPart', 'feed', 'optics', 'slm', 'aod', 'chamber', 'lenses', 'rays', 'qubits'];
  const vectors = {
    doors: [0, 0, 3.4], front: [0, 0, 2.6], // these leave first, so nothing slides out through them
    roof: [0, 0.95, 0], lasers: [-0.62, -0.05, 1.5], electronics: [-0.2, -0.05, 1.5], pumps: [0.2, -0.05, 1.5], power: [0.62, -0.05, 1.5],
    ...Object.fromEntries(core.map((k) => [k, lift])),
  };
  const anchors = {
    front: [-2.2, 1.45, 0.05], electronics: [-0.4, 0.3, 0.95], optics: [0.82, 0.83, 0.77], chamber: [-0.2, 0.24, 0.3], slm: [-1.75, 0.18, 0.02], qubits: [0.03, 0.18, 0],
  };
  const parts = Object.fromEntries(Object.entries(m.parts).map(([k, object]) => [k, { object, explode: vectors[k] || [0, 0, 0], ...(anchors[k] && { anchor: anchors[k] }) }]));
  parts.hall = { object: hall, explode: [0, 0, 0] };
  const open = ['hall', ...SKINS];
  const close = [...open, 'optics', 'chain'];
  // While the cabinet is shut nothing inside can be seen, so nothing inside is drawn
  const inside = group(...Object.entries(m.parts).filter(([k]) => !OUTSIDE.includes(k)).map(([, o]) => o));
  const shut = [m.parts.front, m.parts.roof].map((o) => [o, o.position.clone()]);
  let solid = 0;
  let wide = 1;
  let feed = 1;
  return {
    object: group(inside, ...OUTSIDE.map((k) => m.parts[k]), hall, shadow, m.lamp),
    parts,
    shots: {
      hero: { pos: [-6.4, 1.1, 11.2], look: [0, 0.02, 0], hide: ['hall'] },
      cabinet: { pos: [-8.0, 0.3, 11.2], look: [0.05, 0.02, 0], explode: 0, hide: ['hall'] },
      modules: { pos: [-4.4, 3.2, 14.4], look: [0.1, 0.2, 0.4], explode: 1, hide: ['hall', 'front', 'doors', 'left', 'right'] },
      bench: { pos: [cx - 0.8, cy + 1.2, cz + 7.4], look: [cx - 0.33, cy - 0.1, cz], explode: 0, hide: open },
      chamber: { pos: [cx - 0.46, cy + 1.42, cz + 1.38], look: [cx - 0.07, cy - 0.05, cz], explode: 0, hide: [...close, 'slm', 'aod', 'feed'] },
      light: { pos: [cx - 0.55, cy + 0.72, cz + 1.75], look: [cx - 1.28, cy - 0.04, cz + 0.14], explode: 0, hide: close },
      register: { pos: [cx + 0.2, cy + 0.12, cz + 0.98], look: [cx, cy + 0.005, cz], explode: 0, hide: [...close, 'chamber', 'slm', 'aod', 'feed'] },
      hall: { pos: [-6.4, 2.3, 13.2], look: [0.2, -0.05, -0.6], explode: 0 },
    },
    update({ t, dt, chapter }) {
      const ease = (now, want) => (dt ? kit.damp(now, want, 3, dt) : want);
      solid = ease(solid, chapter === 'register' ? 1 : 0);
      wide = ease(wide, chapter === 'register' ? 0 : 1);
      inside.visible = shut.some(([o, home]) => !o.visible || o.position.distanceTo(home) > 0.001);
      m.atoms.userData.draw(t, solid, 1.35);
      feed = ease(feed, chapter === 'register' || chapter === 'chamber' ? 0 : 1); // keep bright beams away from the text
      m.beams.trap.intensity(kit.lerp(0.1, 0.8, feed));
      m.beams.focus.intensity(kit.lerp(0.14, 0.8, wide));
      m.beams.mover.intensity((0.75 + 0.25 * Math.sin(t * 2.2)) * feed);
      m.beams.glow.intensity((0.36 + 0.14 * Math.sin(t * 1.3)) * wide);
      m.beams.drive.intensity(0.8 * wide * (0.55 + 0.45 * Math.sin(t * 0.9)));
      m.sign.color.setScalar(0.88 + 0.12 * Math.sin(t * 1.1));
    },
  };
}

/** One Orion from bare slab to data hall. Reuses the real cabinet, and swaps to a close-up of the traps for step 3. */
export function buildProcess(kit) {
  const { THREE, group, ramp, lerp } = kit;
  const m = cabinet(kit);
  const P = m.parts;
  const [cx, cy, cz] = CORE;
  const hall = dataHall(kit);
  const machine = group(...Object.values(P), m.lamp);
  const home = Object.fromEntries(Object.entries(P).map(([k, o]) => [k, o.position.clone()]));
  /** Put a part at its place plus an offset, or hide it. */
  const place = (k, x, y, z, seen = true) => { P[k].visible = seen; P[k].position.set(home[k].x + x, home[k].y + y, home[k].z + z); };

  const rand = seeded(31);
  const air = atomCloud(kit, 110);
  const gas = Array.from({ length: 110 }, () => { const a = rand() * 6.283; const r = Math.sqrt(rand()) * 0.3; return [Math.cos(a) * r, (rand() - 0.5) * 0.36, Math.sin(a) * r, rand(), rand() * 6.283]; });

  /* Trap levelling: a bar for every trap, all reaching the same height after a few rounds */
  const N = 13;
  const cell = 0.3;
  const wrong = Array.from({ length: N * N }, () => rand() * 1.5 - 0.7);
  const bars = kit.instances(new THREE.BoxGeometry(0.17, 1, 0.17).translate(0, 0.5, 0), kit.paint(0xffffff, { roughness: 0.45, metalness: 0.15 }), wrong.map(() => ({ p: [0, 0, 0], c: 0xffffff })));
  bars.frustumCulled = false;
  const tips = atomCloud(kit, N * N);
  const hologram = [phaseMask(kit, 30, 12), phaseMask(kit, 30, 40)];
  const panel = group(fuse(kit, group(kit.box(2.5, 1.95, 0.16, 'black', 0.05), kit.at(kit.box(2.06, 1.56, 0.02, 'steel', 0.01), 0, 0, 0.082))), ...hologram.map((map, i) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.44), new THREE.MeshBasicMaterial({ map, color: 0xff9f82, transparent: true, opacity: 1 - i }));
    o.position.z = 0.095 + i * 0.002;
    return o;
  }));
  panel.position.set(0, 1.25, -3.3);
  const wash = light(kit, [[[0, 1.25, -3.2], [0, 0.95, 0], 0.8, 1.9]], CORAL, 0);
  const levelling = group(bars, tips, panel, wash);
  levelling.position.y = -0.9;

  const d = new THREE.Object3D();
  const red = new THREE.Color(CORAL);
  const mint = new THREE.Color(0x4fe0ab);
  const c = new THREE.Color();
  const drop = (s, from, to, height = 1.4) => (1 - ramp(s, from, to)) * height;
  const coreParts = ['slabPart', 'feed', 'optics', 'slm', 'aod', 'chamber', 'lenses'];
  return {
    object: group(machine, levelling, hall, air),
    camera: { pos: [-3, 2.4, 8], look: [0, 0.3, 0] },
    shots: [
      { pos: [cx - 2.1, cy + 2.2, cz + 5.7], look: [cx - 0.35, cy + 0.14, cz + 0.1] },
      { pos: [cx - 0.75, cy + 1.25, cz + 2.0], look: [cx + 0.1, cy + 0.03, cz] },
      { pos: [4.3, 3.6, 6.9], look: [0, 0.05, -0.7] },
      { pos: [-4.0, 1.9, 9.2], look: [0, -0.1, 0.2] },
      { pos: [-5.4, 1.6, 9.6], look: [0, 0.1, 0] },
      { pos: [-6.4, 2.4, 13.4], look: [0.2, -0.05, -0.8] },
    ],
    update({ t, s }) {
      const traps = ramp(s, 2.01, 2.12) * (1 - ramp(s, 3.01, 3.08)); // step 3 looks inside the light itself
      levelling.visible = traps > 0.01;
      machine.visible = traps < 0.99;
      machine.scale.setScalar(Math.max(0.001, 1 - traps));

      coreParts.forEach((k) => place(k, 0, 0, 0));
      place('slabPart', 0, drop(s, 0.02, 0.2, 0.8), 0);
      place('slm', 0, drop(s, 0.2, 0.36), 0, s > 0.2);
      place('aod', 0, drop(s, 0.3, 0.46), 0, s > 0.3);
      place('feed', 0, drop(s, 0.4, 0.56), 0, s > 0.4);
      place('optics', 0, drop(s, 0.52, 0.72), 0, s > 0.52);
      place('lenses', 0, drop(s, 0.7, 0.88), 0, s > 0.7);
      place('chamber', 0, drop(s, 1.02, 1.32), 0, s > 1.02);
      if (s > 1 && s < 2.5) P.optics.visible = s < 1.06; // clear the view of the chamber
      P.rays.visible = false;
      P.qubits.visible = false;

      const shell = ramp(s, 3.05, 3.2);
      place('frame', 0, (1 - shell) * -0.6, 0, s > 3);
      place('chain', 0, (1 - shell) * 0.4, 0, s > 3.1);
      ['lasers', 'electronics', 'pumps', 'power'].forEach((k, i) => { const go = ramp(s, 3.2 + i * 0.14, 3.42 + i * 0.14); place(k, 0, 0, (1 - go) * 3.4, s > 3.2 + i * 0.14); });
      const shut = (k, a, x, y, z) => { const o = 1 - ramp(s, a, a + 0.22); place(k, x * o, y * o, z * o, s > a); };
      shut('left', 4.04, -2.4, 0, 0);
      shut('right', 4.12, 2.4, 0, 0);
      shut('roof', 4.24, 0, 1.6, 0);
      shut('doors', 4.4, 0, 0, 2.6);
      shut('front', 4.54, 0, 0, 2.6);
      m.sign.color.setScalar(0.88 * ramp(s, 4.8, 4.92) + 0.06 + Math.sin(t * 1.2) * 0.06 * ramp(s, 4.92, 5));

      if (s > 4.78) Object.keys(P).forEach((k) => { if (!OUTSIDE.includes(k)) P[k].visible = false; }); // shut, so nothing inside shows

      const arrive = ramp(s, 5.08, 5.75);
      hall.visible = s > 5;
      machine.position.set(s > 5 ? lerp(-4.2, 0, arrive) : 0, 0, s > 5 ? lerp(5.5, 0, arrive) : 0);
      machine.rotation.y = s > 5 ? lerp(0.5, 0, ramp(arrive, 0.2, 1)) : 0;

      air.visible = s > 1.3 && s < 1.99;
      gas.forEach(([x, y, z, lag, ph], i) => { // the last of the air drifts out through the pump port
        const out = ramp(s, 1.4 + lag * 0.36, 1.52 + lag * 0.42);
        const w = Math.sin(t * 1.4 + ph) * 0.02;
        const lit = ramp(s, 1.3, 1.38) * (1 - ramp(out, 0.6, 1)) * 0.75;
        air.set(i, cx + lerp(x + w, 0.6, out), cy + lerp(y + w, -0.2, out), cz + lerp(z - w, -0.45, out), 0.04, lit, lit * 0.78, lit * 0.68);
      });
      air.done();

      const round = [2.3, 2.45, 2.6, 2.75].reduce((sum, a) => sum + ramp(s, a, a + 0.08), 0);
      const grow = ramp(s, 2.1, 2.28);
      for (let i = 0; i < N * N; i++) {
        const left = wrong[i] * 0.42 ** round;
        const h = (0.95 + left * 0.85) * grow;
        d.position.set(((i % N) - (N - 1) / 2) * cell, 0, (Math.floor(i / N) - (N - 1) / 2) * cell);
        d.scale.set(1, Math.max(0.001, h), 1);
        d.updateMatrix();
        bars.setMatrixAt(i, d.matrix);
        bars.setColorAt(i, c.copy(mint).lerp(red, Math.min(1, Math.abs(left) * 2.4)));
        const lit = Math.min(1, 0.35 + h * 0.55) * grow;
        tips.set(i, d.position.x, h + 0.07, d.position.z, 0.09 + h * 0.09, c.r * lit, c.g * lit, c.b * lit);
      }
      bars.instanceMatrix.needsUpdate = true;
      bars.instanceColor.needsUpdate = true;
      tips.done();
      panel.children[2].material.opacity = Math.min(1, round / 4);
      wash.intensity(0.3 * grow * (0.8 + 0.2 * Math.cos(round * Math.PI * 2)));
    },
  };
}

/** Exact evolution of the page's own nine-atom program: 512 amplitudes, split into laser and interaction steps. */
export function evolve(samples = 96) {
  const U = 2 * Math.PI; // rad/µs between neighbours, set by the spacing
  const [rise, sweep, fall] = [0.252, 0.8, 3];
  const total = rise + sweep + fall;
  const drive = (t) => 2 * U * Math.min(1, t / rise, (total - t) / fall);
  const detuning = (t) => U * (-6 + 8 * Math.min(1, Math.max(0, (t - rise) / sweep)));
  const n = 9;
  const size = 2 ** n;
  /* eslint-disable no-bitwise */
  const bits = (s) => Array.from({ length: n }, (_, i) => (s >> i) & 1);
  const count = new Float64Array(size);
  const energy = new Float64Array(size);
  for (let s = 0; s < size; s++) {
    bits(s).forEach((on, i, all) => {
      if (!on) return;
      count[s] += 1;
      for (let j = 0; j < i; j++) if (all[j]) energy[s] += U / (((i % 3) - (j % 3)) ** 2 + (Math.floor(i / 3) - Math.floor(j / 3)) ** 2) ** 3;
    });
  }
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re[0] = 1;
  const inner = 10;
  const dt = total / (samples * inner);
  const out = [new Float32Array(n)];
  for (let k = 0; k < samples * inner; k++) {
    const t = (k + 0.5) * dt;
    const shift = detuning(t);
    const [c, q] = [Math.cos((drive(t) * dt) / 2), Math.sin((drive(t) * dt) / 2)];
    const half = () => {
      for (let s = 0; s < size; s++) {
        const f = (shift * count[s] - energy[s]) * (dt / 2);
        const x = re[s];
        const y = im[s];
        const u = Math.cos(f);
        const v = Math.sin(f);
        re[s] = x * u - y * v;
        im[s] = x * v + y * u;
      }
    };
    half();
    for (let i = 0; i < n; i++) {
      for (let s = 0; s < size; s++) {
        if ((s >> i) & 1) continue;
        const z = s | (1 << i);
        const r0 = re[s];
        const i0 = im[s];
        const r1 = re[z];
        const i1 = im[z];
        re[s] = c * r0 + q * i1;
        im[s] = c * i0 - q * r1;
        re[z] = c * r1 + q * i0;
        im[z] = c * i1 - q * r0;
      }
    }
    half();
    if ((k + 1) % inner === 0) {
      const p = new Float32Array(n);
      for (let s = 0; s < size; s++) { const w = re[s] ** 2 + im[s] ** 2; for (let i = 0; i < n; i++) if ((s >> i) & 1) p[i] += w; }
      out.push(p);
    }
  }
  /* eslint-enable no-bitwise */
  return { excited: out, rise, sweep, fall, total, drive, detuning, checkerboard: re[0b101010101] ** 2 + im[0b101010101] ** 2 };
}

/** Nine atoms, one pulse for all of them, and the pattern they agree on. Colours follow the solved equations. */
export function buildCore(kit) {
  const { THREE, group, ramp, lerp } = kit;
  const run = evolve();
  const ZERO = new THREE.Color(0x4a7dff);
  const ONE = new THREE.Color(0xff8a3c);
  const gap = 1.12;
  const spots = Array.from({ length: 9 }, (_, i) => [((i % 3) - 1) * gap, 0, (Math.floor(i / 3) - 1) * gap]);
  const answer = [1, 0, 1, 0, 1, 0, 1, 0, 1];

  const waist = Array.from({ length: 25 }, (_, i) => { const y = -0.95 + (i / 24) * 1.9; return new THREE.Vector2(0.055 * Math.sqrt(1 + (y / 0.24) ** 2), y); });
  const { material: trapLight } = kit.beam([0, 0, 0], [0, 1, 0], { color: CORAL, k: 0.3 });
  const traps = new THREE.Mesh(kit.mergeGeometries(spots.map(([x, , z]) => new THREE.LatheGeometry(waist, 32).translate(x, 0, z))), trapLight);

  const cloud = atomCloud(kit, 9);
  const swell = spots.map(() => softBall(kit, 0.5, ONE, 0));
  const pairs = spots.flatMap((_, i) => [...(i % 3 < 2 ? [[i, i + 1]] : []), ...(i < 6 ? [[i, i + 3]] : [])]);
  const links = pairs.map(([i, j]) => light(kit, [[spots[i], spots[j], 0.02]], 0xffffff, 0));
  const sheet = light(kit, [[[-4.4, 0, 0], [4.4, 0, 0], 1.75]], 0x7fa8ff, 0);

  /* The pulse as a ribbon: how strong the laser is (filled), how its pitch moves (line), and a marker for now */
  const [bw, bh] = [4.3, 0.86];
  const X = (time) => 0.045 + (time / run.total) * 0.91;
  const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, opacity: 0,
    map: kit.texture(1720, 344, (g, w, h) => {
      const floor = h * 0.94;
      const steps = 240;
      const curve = (f) => { g.beginPath(); for (let i = 0; i <= steps; i++) { const time = (i / steps) * run.total; g[i ? 'lineTo' : 'moveTo'](X(time) * w, f(time)); } };
      curve((time) => floor - (run.drive(time) / (4 * Math.PI)) * h * 0.56);
      g.lineTo(X(run.total) * w, floor);
      g.lineTo(X(0) * w, floor);
      g.fillStyle = 'rgba(255,122,85,.5)';
      g.fill();
      curve((time) => floor - h * 0.05 - ((run.detuning(time) + 12 * Math.PI) / (16 * Math.PI)) * h * 0.56);
      g.strokeStyle = '#ffe3d6';
      g.lineWidth = 6;
      g.lineJoin = 'round';
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.3)';
      g.fillRect(X(0) * w, floor, X(run.total) * w - X(0) * w, 3);
      g.font = '500 40px Figtree, "Helvetica Neue", Arial, sans-serif';
      g.fillStyle = '#ffa58a';
      g.fillText('Laser strength', X(0) * w, h * 0.17);
      g.fillStyle = '#ffe3d6';
      g.fillText('Laser pitch', X(0) * w + 330, h * 0.17);
      g.textAlign = 'right';
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.fillText('4 microseconds', X(run.total) * w, h * 0.17);
    }),
  }));
  const marker = new THREE.Mesh(new THREE.PlaneGeometry(0.022, bh * 0.7), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
  const score = group(ribbon, marker);
  score.position.set(0, -0.78, 2.2);
  score.rotation.x = -0.42;

  const digit = (v) => kit.texture(128, 128, (g, w, h) => {
    g.font = '600 104px Figtree, "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = v ? '#ff9a55' : '#8fb0ff';
    g.fillText(String(v), w / 2, h / 2 + 6);
  });
  const faces = [digit(0), digit(1)];
  const labels = answer.map((v) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: faces[v], transparent: true, opacity: 0, depthWrite: false })); o.scale.setScalar(0.34); return o; });
  const rings = new THREE.MeshBasicMaterial({ color: ONE, transparent: true, opacity: 0 });
  const empty = new THREE.Mesh(kit.mergeGeometries(spots.filter((_, i) => answer[i]).map(([x, , z]) => new THREE.TorusGeometry(0.17, 0.008, 8, 48).rotateX(Math.PI / 2).translate(x, 0, z))), rings);

  const mix = new THREE.Color();
  return {
    object: group(traps, cloud, ...swell, ...links, sheet, score, ...labels, empty),
    camera: { pos: [0, 3.2, 6.6], look: [0, -0.3, 0.3] },
    shots: [
      { pos: [2.6, 2.9, 6.1], look: [0, -0.1, 0] },
      { pos: [-0.9, 3.2, 7.4], look: [0, -0.42, 0.75] },
      { pos: [0.7, 3.9, 7.0], look: [0, -0.45, 0.8] },
      { pos: [0.3, 6.0, 3.7], look: [0, 0.05, -0.1] },
    ],
    update({ t, step, p }) {
      const s = step + p;
      const playing = lerp(0, run.rise + run.sweep, ramp(s, 1.18, 1.92)) + lerp(0, run.fall, ramp(s, 2.05, 2.88));
      const at = (playing / run.total) * (run.excited.length - 1);
      const k = Math.min(run.excited.length - 2, Math.floor(at));
      const [a, b, f] = [run.excited[k], run.excited[k + 1], at - k];
      const strength = run.drive(playing) / (4 * Math.PI);
      const flash = ramp(s, 3.18, 3.32) - ramp(s, 3.6, 3.8) * 0.55;
      const told = ramp(s, 3.42, 3.6);
      const settle = ramp(s, 3.02, 3.18); // looking makes each atom choose

      trapLight.uniforms.k.value = 0.34 * ramp(s, 0.05, 0.25) * (1 - 0.8 * (ramp(s, 1.05, 1.15) - ramp(s, 2.92, 3)));
      sheet.intensity(0.2 * strength * (s < 3 ? 1 : 0));
      const shown = ramp(s, 1.02, 1.14) * (1 - ramp(s, 3.02, 3.12));
      score.visible = shown > 0.01;
      ribbon.material.opacity = shown;
      marker.material.opacity = shown;
      marker.position.set((X(playing) - 0.5) * bw, -bh * 0.09, 0.01);

      const now = spots.map((_, i) => lerp(lerp(a[i], b[i], f), answer[i], settle));
      spots.forEach(([x, , z], i) => {
        const land = ramp(s, 0.12 + i * 0.06, 0.28 + i * 0.06);
        const y = (1 - land) * 1.5 + Math.sin(t * 1.5 + i * 1.9) * 0.012;
        mix.copy(ZERO).lerp(ONE, now[i]);
        const dark = answer[i] ? 1 - flash * 0.97 - (1 - flash) * told * 0.9 : 1;
        const bright = land * 0.8 * Math.max(0, dark) * (1 + (answer[i] ? 0 : flash * 0.25));
        const white = answer[i] ? 0 : flash * 0.45;
        cloud.set(i, x, y, z, 0.44 + (answer[i] ? 0 : flash * 0.42), lerp(mix.r, 1, white) * bright, lerp(mix.g, 1, white) * bright, lerp(mix.b, 1, white) * bright);
        const breathe = 1 + Math.sin(t * 3.4 + i) * 0.03;
        swell[i].position.set(x, y, z);
        swell[i].scale.setScalar((0.35 + now[i] * 0.72) * breathe);
        swell[i].tint(mix);
        swell[i].intensity(ramp(s, 1.1, 1.3) * (0.12 + now[i] * 0.62) * (1 - ramp(s, 3.05, 3.2)));
        labels[i].position.set(x, 0.32 + told * 0.08, z - 0.12);
        labels[i].material.opacity = told;
      });
      cloud.done();
      // a link glows with the chance that both of its atoms are swollen, which is what costs energy
      links.forEach((o, i) => { const [u, v] = pairs[i]; o.intensity(Math.min(0.9, now[u] * now[v] * 1.7) * (1 - ramp(s, 3, 3.1)) * ramp(s, 1.1, 1.2)); });
      rings.opacity = 0.7 * told;
    },
  };
}
