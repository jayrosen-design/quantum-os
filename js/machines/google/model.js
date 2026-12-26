// Google Quantum AI: Willow. Proportions of the cryostat follow Google's own photographs; the qubit grid is the one
// printed in the Willow spec sheet (rows 0–12, first and last column of each).
import { decal, loadLogo } from '../../core/logos.js';

const LOGO = await loadLogo('google-dark');
const ROWS = [[6, 8], [5, 8], [4, 10], [3, 10], [2, 12], [1, 12], [0, 14], [2, 13], [2, 12], [4, 11], [4, 10], [6, 9], [6, 8]];
const SITES = ROWS.flatMap(([a, b], r) => Array.from({ length: b - a + 1 }, (_, i) => ({ x: a + i - 7, z: r - 6 })));
const INDEX = new Map(SITES.map((s, i) => [`${s.x},${s.z}`, i]));
const LINKS = SITES.flatMap((s) => [[1, 0], [0, 1]]
  .filter(([dx, dz]) => INDEX.has(`${s.x + dx},${s.z + dz}`))
  .map(([dx, dz]) => ({ a: s, x: s.x + dx / 2, z: s.z + dz / 2, dx, dz })));

const BLUE = 0x5b8cff;
const ORANGE = 0xe8663d;
const GOLD = 0xf3b63a;

/** The plus-shaped transmon, one grid step from its neighbours, lying flat with its base at y = 0. */
function plusGeometry(THREE, h = 0.05) {
  const [L, w] = [0.36, 0.085];
  const p = [[w, L], [w, w], [L, w], [L, -w], [w, -w], [w, -L], [-w, -L], [-w, -w], [-L, -w], [-L, w], [-w, w], [-w, L]];
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: h - 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1,
  });
  return g.rotateX(-Math.PI / 2).translate(0, 0.01, 0);
}

/** All 105 qubits and 182 couplers. Returns the two instanced meshes so callers can recolour them. */
function qubitGrid(kit) {
  const { THREE } = kit;
  const qubits = kit.instances(
    plusGeometry(THREE), new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.3 }),
    SITES.map((s) => ({ p: [s.x, 0, s.z], c: 0xdfe5ee })),
  );
  const couplers = kit.instances(
    new THREE.BoxGeometry(0.21, 0.045, 0.1), new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.35 }),
    LINKS.map((l) => ({ p: [l.x, 0.022, l.z], r: [0, l.dz ? Math.PI / 2 : 0, 0], c: GOLD })),
  );
  return { qubits, couplers };
}

/** Pale, slightly rainbow-coloured wiring chip with its fan of lines, 1 unit wide. */
function drawCarrier(g, w) {
  const bg = g.createLinearGradient(0, 0, w, w);
  [['0', '#a9b6c9'], ['.2', '#c3c9d6'], ['.4', '#dcd6d2'], ['.56', '#d5dccf'], ['.76', '#b5cad6'], ['1', '#aeb0cb']]
    .forEach(([k, c]) => bg.addColorStop(Number(k), c));
  g.fillStyle = bg;
  g.fillRect(0, 0, w, w);
  const c = w / 2;
  const side = (rot) => {
    g.save();
    g.translate(c, c);
    g.rotate(rot);
    g.fillStyle = 'rgba(96,104,126,.42)'; // the darker wedges towards two corners
    g.beginPath();
    g.moveTo(-w * 0.21, -w * 0.21);
    g.lineTo(-w * 0.47, -w * 0.45);
    g.lineTo(-w * 0.33, -w * 0.45);
    g.closePath();
    g.fill();
    for (let i = 0; i < 46; i++) {
      const u = i / 45 - 0.5;
      g.strokeStyle = i % 2 ? 'rgba(70,78,98,.5)' : 'rgba(255,255,255,.55)';
      g.lineWidth = w * 0.0011;
      g.beginPath();
      g.moveTo(u * w * 0.38, -w * 0.2);
      g.lineTo(u * w * 0.42, -w * 0.27);
      g.lineTo(u * w * 0.86, -w * 0.43);
      g.lineTo(u * w * 0.86, -w * 0.462);
      g.stroke();
      g.fillStyle = 'rgba(66,72,92,.75)';
      g.fillRect(u * w * 0.86 - w * 0.0045, -w * 0.484, w * 0.009, w * 0.02);
    }
    g.restore();
  };
  [0, 1, 2, 3].forEach((k) => side((k * Math.PI) / 2));
  g.fillStyle = 'rgba(48,54,72,.85)';
  g.font = `500 ${w * 0.044}px sans-serif`;
  g.textAlign = 'center';
  g.fillText('Willow', c, w * 0.8);
}

/** Wiring chip plus the dark qubit chip on indium bumps. Lies flat, 2.4 wide. The qubit chip flips with set(k). */
function willowChip(kit) {
  const { THREE, at, group } = kit;
  const base = kit.chip(2.4, 2.4, 0.06, { substrate: 'silicon', res: 512, draw: (g, w) => drawCarrier(g, w) });
  const { map } = base.userData.top.material;
  base.userData.top.material = new THREE.MeshPhysicalMaterial({
    map, color: 0xc2c6cf, metalness: 0.7, roughness: 0.3, iridescence: 0.1, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520,
  });
  const bumps = [];
  for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) bumps.push({ p: [(i - 5) * 0.083, 0.046, (j - 5) * 0.083] });
  const indium = kit.instances(new THREE.CylinderGeometry(0.014, 0.018, 0.03, 8), 'steel', bumps);
  const slab = at(kit.box(1, 0.055, 1, 'silicon', 0.006), 0, 0.028, 0);
  slab.receiveShadow = false;
  const grid = qubitGrid(kit);
  const face = group(grid.qubits, grid.couplers);
  face.scale.setScalar(0.064);
  face.rotation.x = Math.PI; // the qubits are on the underside
  const flip = group(slab, face);
  const seat = at(group(flip), 0, 0.062, 0);
  return {
    object: group(base, indium, seat),
    seat,
    grid,
    /** 0 = bonded face down, 1 = lifted, turned over and leaning back so its qubits can be seen. */
    set(k) {
      const lift = kit.ramp(k, 0, 0.55);
      const turn = kit.ramp(k, 0.2, 1);
      flip.position.set(0, lift * 0.95, 0);
      flip.rotation.x = -Math.PI * turn;
      flip.scale.setScalar(1 + lift * 0.55);
    },
  };
}

/** Everything the looms need: one cable shape, repeated in eight rectangular blocks around the plates. */
const LOOMS = 8;
const ACROSS = 12;
function loom(radius, y, { rows = 2, pitch = 0.05, tint = null } = {}) {
  const out = [];
  for (let k = 0; k < LOOMS; k++) {
    const a = (k / LOOMS) * Math.PI * 2;
    for (let i = 0; i < ACROSS; i++) {
      for (let j = 0; j < rows; j++) {
        const [u, v] = [(i - (ACROSS - 1) / 2) * pitch, radius - j * 0.07];
        const e = { p: [Math.cos(a) * u + Math.sin(a) * v, y, -Math.sin(a) * u + Math.cos(a) * v], r: [0, a, 0] };
        if (tint) e.c = tint(k, i, j);
        out.push(e);
      }
    }
  }
  return out;
}

/** Merges the still meshes under `root` that share a material, so a detailed object costs few draw calls. */
function bake(kit, root) {
  const sets = new Map();
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const key = `${o.material.uuid}${o.castShadow}${o.receiveShadow}${o.renderOrder}`;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(o);
  });
  sets.forEach((list) => {
    if (list.length < 2) return;
    const parts = list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      Object.keys(g.attributes).forEach((k) => { if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); });
      return g.applyMatrix4(home.clone().multiply(o.matrixWorld));
    });
    const one = new kit.THREE.Mesh(kit.mergeGeometries(parts), list[0].material);
    one.castShadow = list[0].castShadow;
    one.receiveShadow = list[0].receiveShadow;
    list.forEach((o) => o.parent.remove(o));
    root.add(one);
  });
  return root;
}

export function buildMachine(kit) {
  const { THREE, at, group } = kit;
  const coax = kit.paint(0x857a70, { metalness: 1, roughness: 0.32 });
  const coaxBlack = kit.paint(0x2c2b2d, { metalness: 0.75, roughness: 0.36 });
  const wire = kit.paint(0xcfb07a, { metalness: 1, roughness: 0.32 });
  const brass = kit.paint(0xf3cb68, { metalness: 1, roughness: 0.3 });
  const plateGold = kit.paint(0xedc36c, { metalness: 1, roughness: 0.42 });
  const yellow = kit.paint(0xf6d11d, { roughness: 0.42 });
  const P = [ // plate height and radius, measured from Google's photograph
    { id: 'p0', y: 2.16, r: 1.6 }, { id: 'p1', y: 1.32, r: 1.57 }, { id: 'p2', y: 0.62, r: 1.27 },
    { id: 'p3', y: -0.06, r: 1.17 }, { id: 'p4', y: -1.02, r: 1.19 },
  ];
  const G = Object.fromEntries(P.map((p) => [p.id, at(new THREE.Group(), 0, p.y, 0)]));
  const shade = (k, i, j) => (((k * 7 + i * 3 + j * 5) % 5) < 2 ? 0xffffff : 0xd9d2cb);

  // One cable from one plate to the next: sideways bends, and a shift in radius where the bundle narrows.
  const cable = (drop, { bends = 0, amp = 0, shift = 0, from = 0.18, to = 0.82, r = 0.0135, seg = 22, sides = 5 }) => {
    const pts = [];
    const n = Math.max(6, Math.round(bends * 4) + 4);
    for (let q = 0; q <= n; q++) {
      const v = q / n;
      const u = kit.clamp((v - from) / (to - from));
      pts.push([Math.sin(u * Math.PI * 2 * bends) * amp * Math.min(1, Math.sin(u * Math.PI) * 2.2), -v * drop, shift * kit.ramp(v, 0.12, 0.62)]);
    }
    return new THREE.TubeGeometry(kit.curve(pts), seg, r, sides);
  };
  const ferrule = (r, h) => new THREE.CylinderGeometry(r, r, h, 7, 1, true);
  const bar = new THREE.BoxGeometry(0.62, 0.055, 0.19);
  const barList = (radius, y) => loom(radius - 0.035, y, { rows: 1 }).filter((_, i) => i % ACROSS === 0)
    .map((e, k) => { const a = (k / LOOMS) * Math.PI * 2; return { ...e, p: [Math.sin(a) * (radius - 0.035), y, Math.cos(a) * (radius - 0.035)] }; });

  P.forEach((p, i) => {
    const g = G[p.id];
    g.add(kit.plate(p.r, 0.045, plateGold));
    g.add(kit.instances(new THREE.CylinderGeometry(0.017, 0.017, 0.09, 6), 'steel', Array.from({ length: 24 }, (_, k) => {
      const a = ((k + 0.5) / 24) * Math.PI * 2;
      return { p: [Math.sin(a) * p.r * 0.95, k % 3 ? 0.03 : -0.05, Math.cos(a) * p.r * 0.95] };
    })));
    const next = P[i + 1];
    if (!next) return;
    const drop = p.y - next.y;
    for (let k = 0; k < 4; k++) { // posts stand between the bundles
      const a = ((k + 0.25) / 4) * Math.PI * 2;
      const r = next.r * 0.93;
      g.add(kit.rod([Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a) * r, -drop, Math.cos(a) * r], 0.026, 'steelBrushed'));
    }
    g.add(kit.rod([0.12, 0, 0.2], [0.12, -drop, 0.2], 0.05, 'steelBrushed'), kit.rod([-0.2, 0, -0.1], [-0.2, -drop, -0.1], 0.08, 'steelBrushed'));
  });

  const span = (i) => P[i].y - P[i + 1].y;
  const hang = (shape, m, list) => { const o = kit.instances(shape, m, list); o.castShadow = false; return o; }; // two thirds of the model
  const R = [1.2, 1.2, 0.9, 0.9]; // loom radius at the top of each gap
  // gap 1: thin bronze wires gather into black cables
  G.p0.add(hang(cable(span(0) * 0.45, { bends: 1.5, amp: 0.04, from: 0.05, to: 0.95, r: 0.007, seg: 18, sides: 4 }), wire, loom(R[0], 0, { rows: 1 })));
  G.p0.add(hang(cable(span(0) * 0.56, { bends: 0.5, amp: 0.045, from: 0, to: 0.5, r: 0.0145, seg: 10 }), coaxBlack, loom(R[0], -span(0) * 0.44)));
  // gap 2: straight, narrowing
  G.p1.add(hang(cable(span(1), { shift: R[2] - R[1], seg: 11 }), coax, loom(R[1], 0, { tint: shade })));
  // gaps 3 and 4: the famous bends
  G.p2.add(hang(cable(span(2), { bends: 1.5, amp: 0.05, from: 0.1, to: 0.84, seg: 16 }), coax, loom(R[2], 0, { tint: shade })));
  G.p3.add(hang(cable(span(3), { bends: 2, amp: 0.062, from: 0.2, to: 0.86, seg: 21 }), coax, loom(R[3], 0, { tint: shade })));

  [[G.p0, R[0], span(0)], [G.p1, R[2], span(1)], [G.p2, R[2], span(2)], [G.p3, R[3], span(3)]].forEach(([g, r, d], i) => {
    g.add(kit.instances(ferrule(0.021, 0.075), brass, loom(r, -d + 0.085)));
    g.add(kit.instances(ferrule(0.018, 0.04), 'steel', loom(r, -d + 0.15)));
    if (i === 1) g.add(kit.instances(bar, plateGold, barList(r, -d + 0.05)));
  });
  const heads = group(kit.instances(ferrule(0.021, 0.07), brass, loom(R[1], 0.055)), kit.instances(ferrule(0.015, 0.05), 'steel', loom(R[1], 0.11)));
  G.p1.add(heads, kit.instances(ferrule(0.02, 0.11), yellow, loom(R[1], -0.09)));
  G.p2.add(kit.instances(ferrule(0.018, 0.05), 'steel', loom(R[2], -0.05)));
  G.p3.add(kit.instances(ferrule(0.018, 0.05), 'steel', loom(R[3], -0.05)), kit.instances(ferrule(0.021, 0.12), yellow, loom(R[3], -0.13)));

  // lid of the outer vacuum can, with the ports the cables come in through
  const lid = at(group(
    kit.plate(1.86, 0.11, 'aluminium'),
    kit.instances(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 6), 'steel', Array.from({ length: 32 }, (_, k) => {
      const a = (k / 32) * Math.PI * 2;
      return { p: [Math.sin(a) * 1.76, 0.07, Math.cos(a) * 1.76] };
    })),
    kit.instances(new THREE.CylinderGeometry(0.17, 0.19, 0.2, 32), 'steel', Array.from({ length: 6 }, (_, k) => {
      const a = ((k + 0.5) / 6) * Math.PI * 2;
      return { p: [Math.sin(a) * 1.15, 0.13, Math.cos(a) * 1.15] };
    })),
    at(kit.cylinder(0.34, 0.26, 'steelBrushed'), 0, 0.16, 0),
    ...[0, 1, 2, 3].map((k) => {
      const a = ((k + 0.25) / 4) * Math.PI * 2;
      return kit.rod([Math.sin(a) * 1.45, 0, Math.cos(a) * 1.45], [Math.sin(a) * 1.45, -0.56, Math.cos(a) * 1.45], 0.035, 'steelBrushed');
    }),
    kit.instances(cable(0.56, { bends: 1, amp: 0.05, from: 0.05, to: 0.95, r: 0.007, seg: 16, sides: 4 }), wire, loom(R[0], 0, { rows: 1 })),
  ), 0, P[0].y + 0.6, 0);

  // filters under the coldest plate, some with white sleeves, then thin white leads to the package
  const isWhite = (k) => k % 2 === 1;
  const all = loom(R[3], -0.25);
  const block = (k) => all.slice(k * ACROSS * 2, (k + 1) * ACROSS * 2);
  const pick = (test) => Array.from({ length: LOOMS }, (_, k) => k).filter(test).flatMap(block);
  const quiet = at(group(
    kit.instances(new THREE.CylinderGeometry(0.0235, 0.0235, 0.4, 8), brass, pick((k) => !isWhite(k))),
    kit.instances(new THREE.CylinderGeometry(0.0235, 0.0235, 0.2, 8), 'white', pick(isWhite).map((e) => ({ ...e, p: [e.p[0], -0.17, e.p[2]] }))),
    kit.instances(new THREE.CylinderGeometry(0.0235, 0.0235, 0.2, 8), brass, pick(isWhite).map((e) => ({ ...e, p: [e.p[0], -0.36, e.p[2]] }))),
    kit.instances(ferrule(0.013, 0.09), 'steel', loom(R[3], -0.49)),
    kit.instances(cable(0.26, { shift: -0.42, r: 0.0065, seg: 9, sides: 4 }), 'white', loom(R[3], -0.5, { pitch: 0.042 })),
  ), 0, P[4].y, 0);

  // package: aluminium-plated board with a connector for every line around its edge, hung from a copper arm
  const socket = [];
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) * 0.062;
      const [x, y] = [[u, 0.33], [0.33, u], [u, -0.33], [-0.33, u]][s];
      socket.push({ p: [x, y, 0.02], r: [0, 0, s % 2 ? Math.PI / 2 : 0] });
    }
  }
  const pack = at(group(
    kit.box(0.66, 0.66, 0.05, 'aluminium', 0.03),
    at(kit.box(0.42, 0.42, 0.03, 'goldMatte', 0.02), 0, 0, 0.03),
    kit.instances(new THREE.CylinderGeometry(0.017, 0.017, 0.11, 10), 'gold', socket),
    at(kit.box(0.2, 0.92, 0.05, 'copper', 0.02), 0, 0.1, -0.06),
    kit.instances(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6).rotateX(Math.PI / 2), 'steel', [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, y]) => ({ p: [x * 0.175, y * 0.175, 0.05] }))),
  ), 0, -2.02, 0);
  const cap = at(group(kit.plate(0.47, 0.05, 'gold'), ...[0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    return kit.rod([Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], [Math.sin(a) * 0.2, 0.5, Math.cos(a) * 0.2], 0.028, 'gold');
  })), 0, -1.52, 0);
  const can = at(group(
    kit.lathe([[0.452, 0], [0.452, -0.98], [0.43, -1.03], [0.38, -1.05], [0, -1.05]], 'steelBrushed', 96),
    kit.lathe([[0.44, 0], [0.44, -1]], new THREE.MeshStandardMaterial({ color: 0x9a9ea6, metalness: 1, roughness: 0.5, side: THREE.BackSide }), 96),
    at(kit.torus(0.457, 0.014, 'steel'), 0, -0.01, 0),
    at(kit.torus(0.457, 0.008, 'steel'), 0, -0.5, 0),
    at(decal(kit, LOGO, 1, { geometry: new THREE.CylinderGeometry(0.4535, 0.4535, 0.104, 48, 1, true, -0.95, 1.9) }), 0, -0.26, 0), // wrapped round the front
  ), 0, -1.555, 0);

  const willow = willowChip(kit);
  const stand = group(willow.object);
  const chip = at(group(stand), 0, -2.02, 0.06);

  // room-temperature racks: rows of blue cards with violet leads
  const cards = [];
  const leds = [];
  const plugs = [];
  const leads = [];
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 4; r++) {
      const [x0, y0] = [(c - 1) * 1.36, 0.62 + r * 0.92];
      for (let i = 0; i < 12; i++) {
        const x = x0 + (i - 5.5) * 0.088;
        const tint = [0x1f62c4, 0x2a73da, 0x1a55ad][(c + r * 2 + i) % 3];
        cards.push({ p: [x, y0, 0.44], c: tint });
        leds.push({ p: [x, y0 + 0.29, 0.468], c: 0x45f08c });
        for (let q = 0; q < 4; q++) plugs.push({ p: [x, y0 + 0.17 - q * 0.1, 0.48], r: [Math.PI / 2, 0, 0] });
        if (i % 3 === 0) {
          const end = x0 + (i < 6 ? -0.6 : 0.6);
          leads.push([[x, y0 - 0.13, 0.48], [x + 0.02, y0 - 0.17, 0.64], [(x + end) / 2, y0 - 0.38, 0.62], [end, y0 - 0.4, 0.5]]);
        }
      }
    }
  }
  const lights = kit.instances(new THREE.BoxGeometry(0.03, 0.014, 0.01), new THREE.MeshBasicMaterial(), leds);
  const racks = at(group(
    ...[-1, 0, 1].map((c) => at(kit.cabinet(1.28, 4.1, 0.8, { m: 'darkMetal', panels: 4, lights: null }), c * 1.36, 0, 0)),
    kit.instances(new THREE.BoxGeometry(0.074, 0.66, 0.05), kit.paint(0xffffff, { roughness: 0.4 }), cards), lights,
    kit.instances(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 8), 'gold', plugs),
    kit.cables(leads, 0.011, kit.paint(0x5a49c8, { roughness: 0.5 }), { seg: 14, sides: 5 }),
    at(kit.floorShadow(3.4), 0, 0.01, 0.2),
  ), 0, 14, 0);

  [lid, ...P.map((p) => G[p.id]), quiet, cap, pack, can, racks].forEach((o) => bake(kit, o));
  const others = ['p0', 'p1', 'p2', 'p3', 'p4', 'lid', 'quiet', 'can', 'pack', 'cap'];
  const lit = new THREE.Color();
  let open = 0;
  let turn = 0;
  return {
    object: group(lid, ...P.map((p) => G[p.id]), quiet, cap, pack, can, chip, racks),
    parts: {
      lid: { object: lid, explode: [0, 0.75, 0] },
      p0: { object: G.p0, explode: [0, 0.52, 0] },
      p1: { object: G.p1, explode: [0, 0.3, 0] },
      p2: { object: G.p2, explode: [0, 0.1, 0], anchor: [1.27, 0, 0.1] },
      p3: { object: G.p3, explode: [0, -0.1, 0], anchor: [0.24, -0.5, 0.92] },
      p4: { object: G.p4, explode: [0, -0.3, 0] },
      quiet: { object: quiet, explode: [0, -0.3, 0], anchor: [0.24, -0.3, 0.92] },
      cap: { object: cap, explode: [0, -0.3, 0] },
      pack: { object: pack, explode: [0, -0.62, 0], anchor: [0.35, 0.1, 0.05] },
      can: { object: can, explode: [0, -1.85, 0] },
      chip: { object: chip, explode: [0, -0.62, 0], anchor: [0.62, 0.28, 0.75] },
      grid: { object: willow.seat, anchor: [0.72, 1.05, 0.1] },
      decoder: { object: racks, explode: [0, -16, 0], anchor: [0.7, 3.2, 0.5] },
    },
    shots: {
      hero: { pos: [0, 0.75, 15.4], look: [0, -0.28, 0], hide: ['decoder'], sealed: ['chip', 'grid'] }, // the chip is inside the can
      cryostat: { pos: [3.2, 2.4, 13], look: [0, 0.05, 0], explode: 0.8, hide: ['decoder'] },
      looms: { pos: [1.7, 0.5, 5.4], look: [0.05, -0.12, 0], explode: 0, hide: ['decoder'] },
      quiet: { pos: [1.5, -1.5, 4.6], look: [0.05, -1.3, 0], explode: 0, hide: ['decoder'] },
      shield: { pos: [1.35, -1.75, 4.6], look: [0, -2.68, 0], hide: ['decoder'] },
      chip: { pos: [0, -0.4, 6.6], look: [0, -2.67, 0.1], hide: ['decoder', ...others] },
      grid: { pos: [0, 0.1, 5.9], look: [0, -1.9, 0.3], hide: ['decoder', ...others] },
      decoder: { pos: [3.8, 1.3, 11.8], look: [0, 0.15, 0], hide: [...others, 'chip'] },
    },
    update({ t, dt, chapter }) {
      const ease = (from, to, k) => (dt ? kit.damp(from, to, k, dt) : to);
      const near = chapter === 'chip' || chapter === 'grid';
      open = ease(open, near ? 1 : 0, 3.4);
      turn = ease(turn, chapter === 'grid' ? 1 : 0, 2.6);
      stand.scale.setScalar(kit.lerp(0.165, 1, open));
      stand.rotation.set(kit.lerp(Math.PI / 2, 0.42, open), 0, 0);
      willow.object.rotation.y = open * (0.62 + Math.sin(t * 0.3) * 0.14 - turn * 0.5);
      willow.set(turn);
      // couplers switch on in four alternating patterns, the way a random circuit uses them
      const beat = t * 0.55;
      const glow = Math.sin((beat % 1) * Math.PI) ** 2 * turn;
      LINKS.forEach((l, i) => {
        const pattern = (l.dz ? 2 : 0) + (Math.abs(l.a.x + l.a.z) % 2);
        const on = pattern === Math.floor(beat) % 4 ? glow : 0;
        willow.grid.couplers.setColorAt(i, lit.setRGB(0.55 + on * 1.7, 0.36 + on * 1.05, 0.06 + on * 0.2));
      });
      willow.grid.couplers.instanceColor.needsUpdate = true;
    },
  };
}

/** Pattern printed on each die of the wafer. */
function drawDie(g, w) {
  g.fillStyle = '#8b93a3';
  g.fillRect(0, 0, w, w);
  g.save();
  g.translate(w / 2, w / 2);
  g.strokeStyle = '#2a303b';
  g.lineWidth = w * 0.006;
  SITES.forEach(({ x, z }) => {
    const [cx, cy, a] = [x * w * 0.058, z * w * 0.058, w * 0.02];
    g.beginPath();
    g.moveTo(cx - a, cy);
    g.lineTo(cx + a, cy);
    g.moveTo(cx, cy - a);
    g.lineTo(cx, cy + a);
    g.stroke();
  });
  g.restore();
}

export function buildProcess(kit) {
  const { THREE, at, group, ramp, clamp } = kit;
  const TAU = Math.PI * 2;
  const rand = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

  // steps 0–2: one wafer
  const disc = kit.lathe([[0, -0.03], [1.73, -0.03], [1.76, 0], [1.73, 0.03], [0, 0.03]], 'silicon', 128);
  const film = kit.at(kit.cylinder(1.725, 0.02, kit.paint(0xe4e8ee, { metalness: 1, roughness: 0.17 }), { seg: 128 }), 0, 0.04, 0);
  const resist = at(kit.cylinder(1.725, 0.02, kit.paint(0xc9482b, { roughness: 0.25, opacity: 0.8 }), { seg: 128 }), 0, 0.062, 0);
  const spots = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) + Math.abs(j) < 4) spots.push([i * 0.62, j * 0.62]);
  spots.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const dies = kit.instances(
    new THREE.PlaneGeometry(0.56, 0.56).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: kit.texture(512, 512, drawDie), metalness: 0.85, roughness: 0.28 }),
    spots.map(([x, z]) => ({ p: [x, 0.076, z] })),
  );
  const wafer = group(disc, film, resist, dies);
  const atoms = kit.instances(new THREE.SphereGeometry(0.022, 8, 6), 'aluminium', Array.from({ length: 220 }, () => ({ p: [0, 0, 0] })));
  atoms.frustumCulled = false;
  const boat = at(group(
    kit.lathe([[0.1, 0], [0.34, 0], [0.42, 0.26], [0.36, 0.26], [0.3, 0.06], [0, 0.06]], 'darkMetal'),
    at(kit.cylinder(0.32, 0.03, kit.paint(0xffa45c, { emissive: 1.6 })), 0, 0.16, 0),
  ), 0, 2.35, 0);
  boat.rotation.x = Math.PI;

  const mask = group(
    kit.box(1.15, 0.05, 1.15, 'glass', 0.01),
    at(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
      map: kit.texture(512, 512, drawDie), metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide,
    })), 0, 0.03, 0),
    at(kit.box(1.3, 0.09, 0.09, 'black', 0.02), 0, 0, 0.6), at(kit.box(1.3, 0.09, 0.09, 'black', 0.02), 0, 0, -0.6),
    at(kit.box(0.09, 0.09, 1.3, 'black', 0.02), 0.6, 0, 0), at(kit.box(0.09, 0.09, 1.3, 'black', 0.02), -0.6, 0, 0),
  );
  const violet = new THREE.MeshBasicMaterial({ color: 0x5a5cff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.4, 1, 4, 1, true).rotateY(Math.PI / 4), violet);
  const scanner = group(at(mask, 0, 1.5, 0), at(cone, 0, 0.76, 0));
  cone.scale.y = 1.38;

  // step 3: a junction, enlarged about a hundred thousand times
  const alu1 = kit.paint(0xdfe3e8, { metalness: 1, roughness: 0.3 });
  const alu2 = kit.paint(0xffffff, { metalness: 1, roughness: 0.3 });
  const barrier = kit.paint(0x4f8dff, { roughness: 0.2, opacity: 0.75 });
  const first = at(kit.box(3.1, 0.2, 0.5, alu1, 0.05), 0, 0.1, 0);
  const skin = at(kit.box(3.14, 0.23, 0.55, barrier, 0.06), 0, 0.105, 0);
  const over = [[-1.45, 0], ...Array.from({ length: 41 }, (_, i) => {
    const x = (i / 40 - 0.5) * 1.1;
    return [x, 0.235 * (1 - ramp(Math.abs(x), 0.27, 0.45))];
  }), [1.45, 0]];
  const outline = new THREE.Shape([...over, ...[...over].reverse().map(([a, b]) => [a, b + 0.2])].map(([a, b]) => new THREE.Vector2(a, b)));
  const second = kit.mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.46, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }), alu2);
  second.rotation.y = Math.PI / 2;
  second.position.x = -0.23;
  const finger2 = group(second);
  const vapour = kit.instances(new THREE.SphereGeometry(0.03, 8, 6), 'aluminium', Array.from({ length: 120 }, () => ({ p: [0, 0, 0] })));
  vapour.frustumCulled = false;
  const junction = group(at(kit.box(3.7, 0.5, 3.3, 'silicon', 0.05), 0, -0.25, 0), first, skin, finger2, vapour);

  // steps 4 and 5: the pair of chips, then the board
  const willow = willowChip(kit);
  const face = group(willow.object);
  const board = group(
    at(kit.box(3.7, 0.1, 3.7, 'aluminium', 0.05), 0, -0.1, 0),
    kit.instances(new THREE.LatheGeometry([[0, 0.17], [0.045, 0.17], [0.045, 0.1], [0.075, 0.08], [0.075, -0.06], [0.1, -0.08], [0.1, -0.15]].map(([a, b]) => new THREE.Vector2(a, b)), 20), kit.paint(0xf3cb68, { metalness: 1, roughness: 0.28 }), Array.from({ length: 36 }, (_, k) => {
      const [s, i] = [Math.floor(k / 9), k % 9];
      const u = (i - 4) * 0.36;
      const [x, z] = [[u, 1.68], [1.68, u], [u, -1.68], [-1.68, u]][s];
      return { p: [x, 0.07, z] };
    })),
  );
  const bonds = [];
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i < 30; i++) {
      const u = (i - 14.5) * 0.074;
      const [q, w] = [[1.17, 0.03], [1.42, -0.04]];
      const path = [[u, q[1], q[0]], [u, 0.13, q[0] + 0.07], [u * 1.04, 0.1, w[0] - 0.08], [u * 1.06, w[1], w[0]]];
      const a = (s * Math.PI) / 2;
      bonds.push(path.map(([x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)]));
    }
  }
  const wires = kit.cables(bonds, 0.0085, 'aluminium', { seg: 12, sides: 5 });
  const perWire = wires.geometry.index.count;
  const lid = group(
    at(kit.box(3.05, 0.09, 3.05, 'aluminium', 0.05), 0, 0.33, 0),
    ...[[0, 1.48, 3.05, 0.09], [0, -1.48, 3.05, 0.09], [1.48, 0, 0.09, 3.05], [-1.48, 0, 0.09, 3.05]].map(([x, z, w, d]) => at(kit.box(w, 0.32, d, 'aluminium', 0.03), x, 0.15, z)),
    at(kit.box(2.8, 0.02, 2.8, 'black', 0.005), 0, 0.28, 0),
  );

  const place = new THREE.Object3D();
  const rain = (mesh, n, on, t, aim) => {
    mesh.visible = on > 0.01;
    if (!mesh.visible) return;
    for (let i = 0; i < n; i++) {
      aim((Math.max(0, t) * 0.55 + rand(i)) % 1, i);
      place.scale.setScalar(on * (0.55 + rand(i + 9) * 0.7));
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    object: group(wafer, atoms, boat, scanner, junction, board, face, wires, lid),
    camera: { pos: [0, 3.1, 5.6], look: [0, 0.2, 0] },
    shots: [
      { pos: [0, 3.2, 6.5], look: [0, 0.05, 0] },
      { pos: [0.4, 3.4, 6.6], look: [0, 0.85, 0] },
      { pos: [1.8, 3.3, 5.6], look: [0, 0.55, 0] },
      { pos: [3.7, 3.3, 5.5], look: [0, -0.12, 0] },
      { pos: [1.2, 3, 4.8], look: [0, 0.3, 0] },
      { pos: [2.5, 4.6, 7.3], look: [0, 0.42, 0] },
    ],
    update({ s, t }) {
      const away = ramp(s, 3, 3.14);
      wafer.visible = away < 0.99;
      wafer.position.set(-7 * away, (1 - ramp(s, -0.35, 0.45)) * 2.4, 0);
      wafer.rotation.set((1 - ramp(s, 0, 0.8)) * 1.1, s < 2 ? ramp(s, 0, 1.9) * TAU * 0.25 : TAU * 0.25, 0);
      const grown = ramp(s, 1.2, 1.9);
      film.visible = grown > 0.01;
      film.scale.set(1, Math.max(0.02, grown), 1);
      film.position.y = 0.03 + 0.01 * grown;
      const dep = ramp(s, 1.02, 1.2) * (1 - ramp(s, 1.86, 1.98));
      boat.visible = dep > 0.01;
      boat.position.y = 2.35 + (1 - dep) * 1.6;
      rain(atoms, 220, dep, t, (v, i) => {
        const a = rand(i + 40) * TAU;
        const r = 0.26 + (Math.sqrt(rand(i + 80)) * 1.6 - 0.26) * v;
        place.position.set(Math.cos(a) * r, 2.1 - v * 2.04, Math.sin(a) * r);
      });

      const coat = ramp(s, 2, 2.12);
      const expose = clamp((s - 2.14) / 0.72) * spots.length;
      resist.visible = coat > 0.01 && s < 2.99;
      resist.scale.set(coat, 1, coat);
      resist.material.opacity = 0.8 * (1 - ramp(s, 2.9, 2.98));
      dies.visible = s > 2.14;
      dies.count = Math.min(spots.length, Math.floor(expose));
      const on = ramp(s, 2, 2.14) * (1 - ramp(s, 2.88, 2.96));
      scanner.visible = on > 0.01 && s >= 2 && s < 3;
      const k = Math.min(spots.length - 1, Math.floor(expose));
      scanner.position.set(spots[k][0], (1 - on) * 2.4, spots[k][1]);
      scanner.rotation.y = 0;
      wafer.rotation.y = s >= 2 ? 0 : wafer.rotation.y;
      violet.opacity = 0.42 * Math.sin((expose % 1) * Math.PI) ** 0.6 * (expose < spots.length ? 1 : 0);

      const j = ramp(s, 3.02, 3.16) * (1 - ramp(s, 4, 4.1));
      junction.visible = j > 0.01;
      junction.scale.setScalar(Math.max(0.01, j));
      junction.position.x = (1 - ramp(s, 3.02, 3.16)) * 3;
      const f1 = ramp(s, 3.12, 3.36);
      first.scale.set(1, Math.max(0.02, f1), 1);
      first.position.y = 0.1 * f1;
      first.visible = f1 > 0.01;
      const ox = ramp(s, 3.4, 3.55);
      skin.visible = ox > 0.01;
      barrier.opacity = 0.75 * ox;
      const f2 = ramp(s, 3.6, 3.84);
      finger2.visible = f2 > 0.01;
      finger2.scale.set(1, Math.max(0.02, f2), 1);
      const [v1, v2] = [ramp(s, 3.1, 3.16) * (1 - ramp(s, 3.33, 3.39)), ramp(s, 3.57, 3.63) * (1 - ramp(s, 3.81, 3.87))];
      rain(vapour, 120, Math.max(v1, v2), t, (v, i) => {
        const [a, b] = [rand(i + 11) - 0.5, rand(i + 57) - 0.5];
        if (v1 > v2) place.position.set(a * 3 - (1 - v) * 1.5, 0.2 + (1 - v) * 2.2, b * 0.5);
        else place.position.set(a * 0.5, 0.3 + (1 - v) * 2.2, b * 2.8 + (1 - v) * 1.5);
      });

      const pair = ramp(s, 4.04, 4.2);
      face.visible = pair > 0;
      face.position.set((1 - pair) * -4, -0.02, 0);
      willow.set(1 - ramp(s, 4.34, 4.88));
      face.rotation.y = 0.5 * (1 - ramp(s, 4.86, 5.1));
      const b = ramp(s, 5, 5.2);
      board.visible = b > 0.01;
      board.position.y = (1 - b) * -1.6;
      board.scale.setScalar(Math.max(0.01, b));
      const n = Math.floor(clamp((s - 5.22) / 0.4) * bonds.length);
      wires.visible = n > 0;
      wires.geometry.setDrawRange(0, (perWire / bonds.length) * n);
      const shut = ramp(s, 5.6, 5.98);
      lid.visible = shut > 0.01;
      lid.position.set(0, 0.62 + (1 - shut) * 2.2, 0);
      lid.rotation.x = -0.5;
      lid.position.z = -0.95 * shut;
    },
  };
}

/** Surface-code patch of the given distance centred on the grid: its data qubits, checks and one tile per check. */
function patch(kit, distance) {
  const { THREE } = kit;
  const n = (distance - 1) / 2;
  const data = new Map();
  for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) data.set(`${a - b},${a + b}`, [a - b, a + b]);
  const checks = [];
  for (let a = -n - 1; a <= n; a++) {
    for (let b = -n - 1; b <= n; b++) {
      const [edgeA, edgeB] = [a === -n - 1 || a === n, b === -n - 1 || b === n];
      const odd = (((a + b) % 2) + 2) % 2;
      const x = a - b;
      const z = a + b + 1;
      if (!(edgeA && edgeB) && !(edgeA && odd) && !(edgeB && !odd) && INDEX.has(`${x},${z}`)) checks.push({ x, z, odd });
    }
  }
  const pos = [];
  const col = [];
  const tint = [new THREE.Color(0x3f7f8c), new THREE.Color(0x8a7a52)];
  checks.forEach(({ x, z, odd }) => {
    const around = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dz]) => data.get(`${x + dx},${z + dz}`));
    around.forEach((p, i) => {
      const q = around[(i + 1) % 4];
      if (!p || !q) return;
      [[x, z], q, p].forEach(([u, v]) => { pos.push(u, 0, v); col.push(tint[odd].r, tint[odd].g, tint[odd].b); });
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const tiles = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  return { data, checks, tiles };
}

/** A travelling wave drawn as a flat ribbon. wave() rewrites it in place. */
function waveRibbon(kit, n, color, width) {
  const { THREE } = kit;
  const buf = new Float32Array(n * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(buf, 3));
  const idx = [];
  for (let i = 0; i < n - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  mesh.frustumCulled = false;
  /** The packet runs along z at height y; centre and spread are in units of z. */
  mesh.wave = (x, y, z0, z1, centre, spread, amp, k, phase, alpha) => {
    mesh.visible = alpha > 0.01;
    if (!mesh.visible) return;
    mesh.material.opacity = alpha;
    for (let i = 0; i < n; i++) {
      const z = z0 + ((z1 - z0) * i) / (n - 1);
      const u = (z - centre) / spread;
      const env = Math.exp(-u * u);
      const h = amp * env * Math.sin(k * (z - centre) + phase);
      const slope = amp * env * k * Math.cos(k * (z - centre) + phase);
      const len = Math.hypot(1, slope);
      const w = width * (0.12 + env);
      buf.set([x, y + h + w / len, z - (slope * w) / len, x, y + h - w / len, z + (slope * w) / len], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
  };
  return mesh;
}

export function buildCore(kit) {
  const { THREE, at, group, ramp, clamp, lerp } = kit;
  const grid = qubitGrid(kit);
  grid.qubits.material.metalness = 0.35;
  grid.couplers.material.metalness = 0.4;
  // the chip's metal surface, fading out at its edge so the grid floats
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
    map: kit.texture(512, 512, (g, w) => {
      const f = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      f.addColorStop(0, 'rgba(70,72,84,1)');
      f.addColorStop(0.5, 'rgba(62,62,72,.95)');
      f.addColorStop(1, 'rgba(50,46,52,0)');
      g.fillStyle = f;
      g.fillRect(0, 0, w, w);
    }),
    transparent: true, metalness: 0.75, roughness: 0.42, depthWrite: false,
  }));
  ground.receiveShadow = true;
  ground.renderOrder = -1;

  // the pair we follow: qubits at (0, 0) and (1, 0)
  const [A, B] = [INDEX.get('0,0'), INDEX.get('1,0')];
  const pairLink = LINKS.findIndex((l) => l.x === 0.5 && l.z === 0);
  const spheres = [0, 1].map(() => kit.blochSphere({ color: 0xf6f2e8 }));
  spheres.forEach((b, i) => { b.object.scale.setScalar(0.31); b.object.position.set(i, 0.66, 0); });
  const bond = kit.beam([0.3, 0.66, 0], [0.7, 0.66, 0], { color: 0xffd27a, r: 0.03, k: 0 });
  const spark = at(kit.glow(0xffc24a, 0.9, 0), 0.5, 0.12, 0);

  // each of the pair has a drive line in front and a winding readout resonator behind
  const strip = kit.paint(0xc9d2e2, { metalness: 0.9, roughness: 0.3 });
  const drives = [0, 1].map((x) => at(kit.box(0.03, 0.02, 0.6, strip, 0.005), x + 0.16, 0.012, 0.52));
  const lineMat = [0, 1].map(() => kit.paint(0xc9d2e2, { metalness: 0.4, roughness: 0.4, emissive: 0 }));
  const cell = [-0.5, 1.5]; // the empty squares beside them
  const meander = (i) => {
    const x = cell[i];
    const pts = [[i ? 1.2 : -0.2, 0.02, -0.13], [i ? 1.24 : -0.24, 0.02, -0.2]];
    for (let k = 0; k < 5; k++) pts.push([x + (k % 2 ? 0.24 : -0.24) * (i ? 1 : -1), 0.02, -0.22 - k * 0.12], [x + (k % 2 ? -0.24 : 0.24) * (i ? 1 : -1), 0.02, -0.22 - k * 0.12]);
    return pts;
  };
  const resonators = [0, 1].map((i) => kit.tube(meander(i), 0.014, lineMat[i], { seg: 170, sides: 6 }));
  const near = group(...drives, ...resonators);

  const pulse = waveRibbon(kit, 180, 0xffffff, 0.011);
  const tones = [0, 1].map(() => waveRibbon(kit, 160, 0xffffff, 0.011));
  const results = [BLUE, ORANGE].map((c, i) => at(kit.glow(c, 1.5, 0), i, 0.66, 0));

  const patches = [3, 5, 7].map((d) => patch(kit, d));
  patches.forEach((p, i) => { p.tiles.position.y = 0.006 + i * 0.002; });
  // one slip per patch size: the data qubit that flips and the two checks that notice (same colour, either side)
  const SLIPS = [{ q: [1, 1] }, { q: [-2, 2] }, { q: [3, -1] }].map(({ q: [x, z] }) => ({
    x, z, data: INDEX.get(`${x},${z}`), checks: [INDEX.get(`${x - 1},${z}`), INDEX.get(`${x + 1},${z}`)],
  }));
  const halo = [0, 1, 2].map(() => kit.glow(0xffffff, 1.6, 0));
  const chain = kit.beam([0, 0, 0], [1, 0, 0], { color: 0xfff3b0, r: 0.05, k: 0 });
  const role = SITES.map((s) => patches.findIndex((p) => p.data.has(`${s.x},${s.z}`)));
  const check = SITES.map((s) => patches.findIndex((p) => p.checks.some((c) => c.x === s.x && c.z === s.z)));

  const [zero, one, plain, dim, hot, alarm, coupler, bright, c] = [
    BLUE, ORANGE, 0xe9edf4, 0x6b7688, 0xff4d6d, 0xfff0a0, 0x9a6f1c, 0xffcf5e, 0,
  ].map((x) => new THREE.Color(x));
  const object = group(ground, grid.qubits, grid.couplers, near, spheres[0].object, spheres[1].object, bond, spark, pulse, ...tones, ...results, ...patches.map((p) => p.tiles), ...halo, chain);

  return {
    object,
    camera: { pos: [1.4, 2.3, 4.2], look: [0.5, 0.25, 0] },
    shots: [
      { pos: [1.9, 3.2, 5.6], look: [0.5, 0.15, 0] },
      { pos: [-0.9, 1.5, 3.4], look: [0.3, 0.4, 0.15] },
      { pos: [0.5, 1.6, 3.3], look: [0.5, 0.36, 0] },
      { pos: [-1.5, 1.9, 3.3], look: [0.45, 0.32, -0.25] },
      { pos: [0, 21, 14.5], look: [0, 0, 0.35] },
    ],
    update({ step, p, t }) {
      const code = step === 4;
      near.visible = !code;
      spheres.forEach((b) => { b.object.visible = step > 0 && !code; });

      // state of the pair: polar angle for the rotation, then an exact controlled-phase on |++⟩
      const tip = step === 1 ? ramp(p, 0.22, 0.7) * (Math.PI / 2) : Math.PI / 2;
      const phi = step === 2 ? ramp(p, 0.18, 0.72) * Math.PI : 0;
      const asked = step === 3 ? ramp(p, 0.42, 0.56) : 0;
      const reach = (1 + Math.cos(phi)) / 2;
      if (step === 1) {
        spheres[0].set({ x: Math.sin(tip), y: 0, z: Math.cos(tip) });
        spheres[1].set({ x: 0, y: 0, z: 1 });
      } else if (step === 2) {
        spheres.forEach((b) => b.set({ x: reach, y: Math.sin(phi) / 2, z: 0 }));
      } else if (step === 3) {
        spheres.forEach((b, i) => b.set({ x: 0, y: 0, z: asked * (i ? -1 : 1) }));
      }
      bond.intensity(step === 2 ? Math.sin(phi / 2) * 0.9 : step === 3 ? 0.9 * (1 - asked) : 0);

      const gate = step === 2 ? ramp(p, 0.1, 0.22) * (1 - ramp(p, 0.7, 0.84)) : 0;
      spark.material.opacity = gate * 0.85;
      spark.scale.setScalar(0.7 + gate * 0.5);

      // microwave packet arriving along the drive line
      const arrive = lerp(3.4, 0.35, clamp((p - 0.02) / 0.7));
      pulse.wave(0.16, 0.24, 0.1, 3.4, arrive, 0.52, 0.17, 19, t * 9, step === 1 ? 0.95 * ramp(p, 0, 0.08) * (1 - ramp(p, 0.62, 0.78)) : 0);
      // readout tone goes in, comes back shifted for one of the two
      tones.forEach((r, i) => {
        const inward = p < 0.45;
        const at0 = inward ? lerp(-3.4, -0.5, clamp(p / 0.42)) : lerp(-0.5, -3.6, clamp((p - 0.48) / 0.5));
        r.wave(cell[i], 0.26, -3.4, -0.05, at0, 0.45, 0.16, 17, (inward ? -t : t) * 8 + (inward ? 0 : i * 1.9), step === 3 ? 0.95 * ramp(p, 0, 0.08) : 0);
        r.material.color.copy(inward ? plain : i ? one : zero);
        lineMat[i].emissive.copy(i ? one : zero);
        lineMat[i].emissiveIntensity = step === 3 ? asked * 1.1 : 0;
      });
      results.forEach((g) => { g.material.opacity = step === 3 ? asked * 0.55 : 0; });

      // error correction: three slips, each in a patch one size larger than the last
      const beat = clamp(p, 0, 0.999) * 3;
      const which = Math.floor(beat);
      const u = beat - which;
      const slip = SLIPS[which];
      const err = code ? ramp(u, 0.2, 0.28) * (1 - ramp(u, 0.76, 0.86)) : 0;
      const seen = code ? ramp(u, 0.38, 0.46) * (1 - ramp(u, 0.8, 0.9)) : 0;
      const linkUp = code ? ramp(u, 0.56, 0.66) * (1 - ramp(u, 0.8, 0.9)) : 0;
      patches.forEach((q, i) => {
        const grown = i < which ? 1 : i === which ? ramp(u, 0, 0.16) : 0;
        q.tiles.visible = code && grown > 0.01;
        q.tiles.material.opacity = grown * (i === which ? 0.92 : 0);
        if (i === which - 1 && u < 0.16) q.tiles.material.opacity = 0.92 * (1 - ramp(u, 0, 0.16));
      });
      halo[0].position.set(slip.x, 0.3, slip.z);
      halo[0].material.color.copy(hot);
      halo[0].material.opacity = err * 0.85;
      [1, 2].forEach((k) => {
        halo[k].position.set(slip.x + (k === 1 ? -1 : 1), 0.3, slip.z);
        halo[k].material.color.copy(alarm);
        halo[k].material.opacity = seen * 0.7;
      });
      chain.position.set(slip.x, 0.2, slip.z);
      chain.scale.set(0.05, 2, 0.05);
      chain.rotation.set(0, 0, Math.PI / 2);
      chain.intensity(linkUp * 1.2);

      const cool = step === 0 ? clamp(p * 1.25) : 1;
      for (let i = 0; i < SITES.length; i++) {
        const s = SITES[i];
        if (code) {
          const inside = role[i] >= 0 && role[i] <= which;
          const checking = check[i] >= 0 && check[i] <= which;
          c.copy(inside ? plain : dim);
          if (checking) c.lerp(plain, 0.25).lerp(alarm, 0.18 + 0.18 * Math.sin(t * 2.4 + (s.z % 2) * Math.PI) ** 2);
          if (!inside && !checking) c.multiplyScalar(0.55);
          if (i === slip.data) c.lerp(hot, err);
          if (slip.checks.includes(i)) c.lerp(alarm, seen);
        } else {
          const late = ((s.x * 37 + s.z * 59 + 700) % 11) / 11; // hot at first, each settles in its own time
          const settled = ramp(cool, late * 0.55, late * 0.55 + 0.4);
          c.copy(one).lerp(zero, settled * (0.92 + 0.08 * Math.sin(t * 1.3 + i)));
          if (i === A || i === B) {
            let p1 = step === 1 && i === A ? (1 - Math.cos(tip)) / 2 : 0;
            if (step === 2) p1 = 0.5;
            if (step === 3) p1 = lerp(0.5, i === B ? 1 : 0, asked);
            if (step > 0) c.copy(zero).lerp(one, p1);
          } else if (step > 0) c.lerp(dim, 0.72);
        }
        grid.qubits.setColorAt(i, c);
      }
      grid.qubits.instanceColor.needsUpdate = true;
      LINKS.forEach((l, i) => {
        c.copy(coupler);
        if (code) c.multiplyScalar(0.8);
        if (i === pairLink) c.lerp(bright, gate).multiplyScalar(1 + gate * 1.6);
        grid.couplers.setColorAt(i, c);
      });
      grid.couplers.instanceColor.needsUpdate = true;
    },
  };
}
