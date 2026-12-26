// Amazon Web Services: Ocelot. The chip layout is traced from figure 1b of the Nature paper (arXiv 2409.13025):
// five tantalum storage resonators in a U, four transmon ancillas between them, a buffer and its filter on each.
import { decal, loadLogo } from '../../core/logos.js';

const LOGO = await loadLogo('amazon-dark');
const STORE = 0x0f9f9a;
const BUFFER = 0x86b833;
const ANCILLA = 0xd1497f;
const BLUE = 0x5b8cff;
const ORANGE = 0xe8663d;

const K = 0.0061; // figure pixels → scene units
const P = (x, y) => [(x - 261) * K, (y - 407) * K];
const flipY = (list) => list.map(([x, y]) => [x, 814 - y]);
const shiftX = (list, d) => list.map(([x, y]) => [x + d, y]);
const S2 = [[196, 334], [232, 334], [232, 374], [245, 374], [245, 340], [261, 340], [261, 376], [273, 376], [273, 334], [279, 334]];
const TRACKS = [
  shiftX(S2, 96), S2, [[179, 334], [160, 334], [160, 398], [126, 398], [126, 416], [160, 416], [160, 480], [179, 480]],
  flipY(S2), shiftX(flipY(S2), 96),
];
const ANCILLAS = [[283, 338], [187, 338], [187, 476], [283, 476]];
const FILTERS = [[333, 262, 1], [237, 262, 1], [125, 552, -1], [237, 552, -1], [333, 552, -1]]; // x, outer end, direction in
const BUFFERS = [[312, 334], [216, 334], [141, 480], [216, 480], [312, 480]];
const READOUTS = [[283, 352, 1], [187, 352, 1], [187, 462, -1], [283, 462, -1]];

/** Sharp-cornered path → evenly rounded one, as [x, z] pairs. */
function rounded(points, r = 5) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const toward = (p) => { const d = Math.hypot(p[0] - b[0], p[1] - b[1]); const k = Math.min(r, d / 2) / d; return [b[0] + (p[0] - b[0]) * k, b[1] + (p[1] - b[1]) * k]; };
    const [s, e] = [toward(a), toward(c)];
    for (let q = 0; q <= 4; q++) {
      const t = q / 4;
      out.push([0, 1].map((n) => (1 - t) ** 2 * s[n] + 2 * t * (1 - t) * b[n] + t * t * e[n]));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}
const coil = ([x, y, d]) => rounded(Array.from({ length: 9 }, (_, i) => [[x - 4, y + d * i * 4], [x + 4, y + d * i * 4]]).flatMap((e, i) => (i % 2 ? e.reverse() : e)), 1.8);

/** Tantalum ground plane with the slots etched either side of every line, plus the control lines out to the pads. */
function drawBase(g, w) {
  const u = w / (2.8 * 0.985);
  const at = ([x, y]) => { const [a, b] = P(x, y); return [w / 2 + a * u, w / 2 + b * u]; };
  const bg = g.createLinearGradient(0, 0, w, w);
  [['#7f8897'], ['#969dab'], ['#7c8492']].forEach(([c], i) => bg.addColorStop(i / 2, c));
  g.fillStyle = bg;
  g.fillRect(0, 0, w, w);
  const line = (pts, wide, thin, metal = '#a4abb9') => {
    [[wide, '#1c222c'], [thin, metal]].forEach(([lw, c]) => {
      g.lineWidth = lw * w;
      g.strokeStyle = c;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
      g.stroke();
    });
  };
  g.lineJoin = 'round';
  for (let s = 0; s < 4; s++) {
    g.save();
    g.translate(w / 2, w / 2);
    g.rotate((s * Math.PI) / 2);
    for (let i = 0; i < 13; i++) {
      const v = (i - 6) / 6;
      const pad = v * 0.41 * w;
      const inner = v * (s % 2 ? 0.27 : 0.33) * w;
      const depth = (s % 2 ? 0.355 : 0.31) - (Math.abs(i - 6) % 3) * 0.012;
      line([[pad, -0.478 * w], [pad, -0.452 * w], [inner, -(depth + 0.03) * w], [inner, -(depth - 0.05) * w]], 0.0042, 0.0016);
      g.fillStyle = '#1c222c';
      g.fillRect(pad - 0.0125 * w, -0.488 * w, 0.025 * w, 0.032 * w);
      g.fillStyle = '#c2c8d2';
      g.fillRect(pad - 0.008 * w, -0.484 * w, 0.016 * w, 0.022 * w);
    }
    g.restore();
  }
  line([[380, 394], [140, 394]].map(at), 0.004, 0.0015);
  line([[380, 420], [140, 420]].map(at), 0.004, 0.0015);
  TRACKS.forEach((t) => line(rounded(t).map(at), 0.0125, 0.0052));
  READOUTS.forEach((r) => line(coil(r).map(at), 0.0042, 0.0018));
}

const ribbon = (kit, points, r, m, y = 0) => {
  const o = kit.tube(rounded(points).map((p) => { const [x, z] = P(...p); return [x, 0, z]; }), r, m, { seg: 150, sides: 8 });
  o.scale.y = 0.4;
  o.position.y = y;
  return o;
};

/** Lower chip, 2.8 wide, lying flat with its surface at y = 0. */
function baseChip(kit, { indium = true } = {}) {
  const { THREE, at, group } = kit;
  const die = at(kit.chip(2.8, 2.8, 0.09, { res: 512, metalness: 0.88, roughness: 0.3, draw: drawBase }), 0, -0.045, 0);
  const teal = kit.paint(STORE, { metalness: 0.45, roughness: 0.25, emissive: 0.18 });
  const tracks = TRACKS.map((t) => ribbon(kit, t, 0.0145, teal, 0.004));
  const green = kit.paint(BUFFER, { metalness: 0.4, roughness: 0.3, emissive: 0.12 });
  const stubs = FILTERS.flatMap(([x, y, d]) => [0, 1, 2, 3].flatMap((i) => {
    const [cx, cz] = P(x, y + d * (6 + i * 13));
    return [{ p: [cx, 0.007, cz], s: [0.03, 0.014, 0.045] }, { p: [cx, 0.006, cz - 0.016], s: [0.125, 0.012, 0.018] }, { p: [cx, 0.006, cz + 0.016], s: [0.125, 0.012, 0.018] }];
  }));
  const trunks = FILTERS.map(([x, y, d], i) => {
    const [bx, by] = BUFFERS[i];
    return ribbon(kit, [[x, y], [x, y + d * 58], [bx, y + d * 58], [bx, by]], 0.006, green, 0.003);
  });
  const filters = group(kit.instances(new THREE.BoxGeometry(1, 1, 1), green, stubs), ...trunks);
  const bumps = [];
  for (let i = -9; i <= 9; i++) for (let j = -8; j <= 8; j++) if ((i + j) % 2 === 0) bumps.push({ p: [i * 0.117, 0.017, j * 0.115] });
  const balls = kit.instances(new THREE.CylinderGeometry(0.011, 0.014, 0.034, 10), 'steel', bumps);
  balls.visible = indium;
  return { object: group(die, ...tracks, filters, balls), tracks, filters, balls, count: bumps.length, teal };
}

/** Upper chip, 2.24 × 1.96. Built face up; faceDown() turns it over. Surface at y = 0. */
function qubitChip(kit) {
  const { THREE, at, group } = kit;
  const silicon = new THREE.MeshPhysicalMaterial({
    color: 0xd7dade, metalness: 0.95, roughness: 0.18, iridescence: 0.12, iridescenceIOR: 1.5, iridescenceThicknessMinimum: 240, iridescenceThicknessMaximum: 420,
  });
  // the polished back, seen when the chip lies face down
  const back = at(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.92).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({
    metalness: 0.8, roughness: 0.2, map: kit.texture(512, 512, (g, w, h) => {
      const f = g.createLinearGradient(0, 0, w, h);
      [[0, '#f6f5f2'], [0.24, '#d3dae4'], [0.42, '#fbfaf8'], [0.6, '#d9d3df'], [0.78, '#e9eef0'], [1, '#bfc8d6']].forEach(([k, c]) => f.addColorStop(k, c));
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
    }),
  })), 0, -0.0918, 0);
  const body = at(kit.box(2.24, 0.09, 1.96, silicon, 0.012), 0, -0.046, 0);
  const film = at(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.92).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
    metalness: 0.85, roughness: 0.32, map: kit.texture(1024, 896, (g, w, h) => {
      g.fillStyle = '#c3c8d0';
      g.fillRect(0, 0, w, h);
      const u = w / 2.2;
      const box = ([x, y], a, b) => { const [cx, cz] = P(x, y); g.fillRect(w / 2 - cx * u - a / 2, h / 2 + cz * u - b / 2, a, b); };
      g.fillStyle = '#262c37';
      ANCILLAS.forEach((p) => box(p, 108, 100));
      BUFFERS.forEach((p) => box(p, 52, 52));
      g.fillStyle = '#9aa2af';
      for (let x = 24; x < w; x += 34) for (let y = 24; y < h; y += 34) g.fillRect(x, y, 3, 3);
    }),
  })), 0, 0.0005, 0);
  film.receiveShadow = true;
  // mirrored in x so that everything lines up once the chip is turned over about its z axis
  const M = (p) => { const [x, z] = P(...p); return [-x, z]; };
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const pink = kit.paint(ANCILLA, { metalness: 0.4, roughness: 0.3, emissive: 0.15 });
  const transmons = kit.instances(unit, pink, ANCILLAS.flatMap((p) => {
    const [x, z] = M(p);
    return [{ p: [x, 0.012, z - 0.052], s: [0.1, 0.024, 0.052] }, { p: [x, 0.012, z + 0.052], s: [0.1, 0.024, 0.052] }, { p: [x, 0.012, z], s: [0.012, 0.018, 0.054] }];
  }));
  const couplers = kit.instances(unit, 'aluminium', ANCILLAS.flatMap((p) => [-1, 1].map((d) => {
    const [x, z] = M(p);
    return { p: [x + d * 0.088, 0.01, z], s: [0.022, 0.02, 0.15] };
  })));
  const buffers = kit.instances(unit, kit.paint(BUFFER, { metalness: 0.4, roughness: 0.3, emissive: 0.12 }), BUFFERS.flatMap((p) => {
    const [x, z] = M(p);
    return [{ p: [x - 0.03, 0.01, z], s: [0.022, 0.02, 0.08] }, { p: [x + 0.03, 0.01, z], s: [0.022, 0.02, 0.08] }, { p: [x, 0.01, z - 0.034], s: [0.07, 0.02, 0.014] }, { p: [x, 0.01, z + 0.034], s: [0.07, 0.02, 0.014] }, { p: [x, 0.01, z], s: [0.014, 0.02, 0.06] }];
  }));
  return { object: group(body, back, film, transmons, couplers, buffers), transmons, couplers, buffers };
}

/** Circuit board, bond wires and round carrier, sized around the lower chip. */
function carrier(kit) {
  const { THREE, at, group } = kit;
  const square = (s) => { const p = new THREE.Path(); p.moveTo(-s, -s); p.lineTo(-s, s); p.lineTo(s, s); p.lineTo(s, -s); p.closePath(); return p; };
  const slab = (shape, holes, depth, m, bevel = 0.015) => {
    shape.holes.push(...holes);
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 72 });
    return kit.mesh(g.rotateX(-Math.PI / 2), m);
  };
  const brass = kit.paint(0xf0cc7c, { metalness: 1, roughness: 0.3 });
  const satin = kit.paint(0xe6c47a, { metalness: 1, roughness: 0.46 });
  const ring = slab(new THREE.Shape().absarc(0, 0, 2.96, 0, Math.PI * 2), [square(1.86)], 0.16, brass);
  const rim = kit.lathe([[2.94, 0.18], [2.985, 0.165], [2.99, 0.01], [2.96, -0.02]], brass, 160);
  const floor = at(kit.cylinder(2.9, 0.1, satin, { seg: 96 }), 0, -0.1, 0);
  const board = at(kit.box(3.7, 0.05, 3.7, kit.paint(0x17382f, { metalness: 0.15, roughness: 0.42 }), 0.01), 0, 0, 0);
  const pedestal = at(kit.box(2.9, 0.06, 2.9, satin, 0.01), 0, 0.03, 0);
  const tracesTex = kit.texture(1024, 1024, (g, w) => {
    g.translate(w / 2, w / 2);
    for (let s = 0; s < 4; s++) {
      g.strokeStyle = '#f0cd85';
      g.fillStyle = '#f7d894';
      g.lineWidth = w * 0.0042;
      for (let i = 0; i < 13; i++) {
        const v = (i - 6) / 6;
        const [a, b] = [v * 0.323 * w, v * 0.44 * w];
        g.beginPath();
        g.moveTo(a, -0.414 * w);
        g.lineTo(a, -0.434 * w);
        g.lineTo(b, -0.465 * w);
        g.lineTo(b, -0.496 * w);
        g.stroke();
        g.fillRect(a - 0.007 * w, -0.43 * w, 0.014 * w, 0.02 * w);
      }
      g.rotate(Math.PI / 2);
    }
  });
  const traces = at(new THREE.Mesh(new THREE.PlaneGeometry(3.68, 3.68).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tracesTex, transparent: true, metalness: 0.9, roughness: 0.3 })), 0, 0.027, 0);
  const screws = [];
  const sockets = [];
  for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * Math.PI * 2; screws.push({ p: [Math.sin(a) * 2.68, 0.2, Math.cos(a) * 2.68] }); }
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => screws.push({ p: [x * 1.68, 0.05, z * 1.68] }));
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i < 5; i++) {
      const v = (i - 2) * 0.36;
      const a = (s * Math.PI) / 2;
      const [x, z] = [v, 2.34];
      sockets.push({ p: [x * Math.cos(a) + z * Math.sin(a), 0.17, -x * Math.sin(a) + z * Math.cos(a)] });
    }
  }
  const socket = new THREE.LatheGeometry([[0, 0.02], [0.022, 0.02], [0.022, 0.13], [0.03, 0.13], [0.03, 0.03], [0.055, 0.03], [0.055, 0.2], [0.082, 0.2], [0.082, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
  const bonds = [];
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i < 39; i++) {
      const v = (i - 19) / 19;
      const u = v * 1.18;
      const a = (s * Math.PI) / 2;
      const top = 0.15 + (i % 3) * 0.012;
      bonds.push([[u, 0.153, 1.36], [u, top + 0.09, 1.41], [u * 1.01, top + 0.06, 1.5], [u * 1.015, 0.03, 1.555]]
        .map(([x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)]));
    }
  }
  const wires = kit.cables(bonds, 0.0065, 'aluminium', { seg: 12, sides: 5 });
  const metalwork = group(
    ring, rim, floor, board, pedestal, traces,
    kit.instances(new THREE.CylinderGeometry(0.075, 0.08, 0.05, 6), 'steel', screws),
    kit.instances(socket, 'steel', sockets),
    at(decal(kit, LOGO, 0.62, { geometry: new THREE.PlaneGeometry(0.62, 0.386).rotateX(-Math.PI / 2) }), 0, 0.179, 2.68),
  );
  return { object: group(metalwork, wires), metalwork, wires, bonds: bonds.length };
}
const SEAT = 0.15; // height of the lower chip's surface above the board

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
  const base = baseChip(kit);
  const chips = at(group(base.object), 0, SEAT, 0);
  const upper = qubitChip(kit);
  const hinge = group(upper.object);
  hinge.rotation.z = Math.PI;
  const top = at(group(hinge), 0, SEAT + 0.034, 0);
  const pack = carrier(kit);

  // light bouncing to and fro along each track
  const curves = TRACKS.map((t) => kit.curve(rounded(t).map((p) => { const [x, z] = P(...p); return [x, 0.03, z]; })));
  const lights = TRACKS.map(() => kit.glow(0x4fe0d8, 0.26, 0));
  chips.add(...lights);
  const feeds = FILTERS.map(([x, y, d], i) => kit.curve(rounded([[x, y], [x, y + d * 58], [BUFFERS[i][0], y + d * 58], BUFFERS[i]]).map((p) => { const [a, b] = P(...p); return [a, 0.035, b]; })));
  const pairs = feeds.map(() => [kit.glow(0xe9ff9a, 0.15, 0), kit.glow(0xe9ff9a, 0.15, 0)]);
  chips.add(...pairs.flat());

  // the refrigerator: open gold frame, few cables, and one long arm ending in a magnetic shield
  const brass = kit.paint(0xf3cb68, { metalness: 1, roughness: 0.3 });
  const satin = kit.paint(0xedc36c, { metalness: 1, roughness: 0.42 });
  const f = kit.fridge({
    stages: [{ id: '50k', y: 2.2, r: 1.3 }, { id: '4k', y: 1.3, r: 1.16 }, { id: 'still', y: 0.62, r: 1 }, { id: 'mxc', y: -0.06, r: 0.96 }],
    lines: 14, lineMetal: 'steel', plateMetal: satin, rodMetal: brass, coil: false,
  });
  const arm = [];
  for (let i = 0; i < 9; i++) arm.push({ p: [0, -0.3 - i * 0.12, 0.062], r: [Math.PI / 2, 0, 0] });
  const isolators = [];
  for (let i = 0; i < 8; i++) isolators.push({ p: [0.36, -0.28 - i * 0.115, 0.12] });
  const loops = isolators.map(({ p: [x, y] }) => [[x + 0.08, y + 0.02, 0.2], [x + 0.24, y + 0.03, 0.22], [x + 0.24, y - 0.09, 0.22], [x + 0.08, y - 0.095, 0.2]]);
  const shieldBody = at(group(
    kit.lathe([[0.3, 0.02], [0.3, -1.06], [0.285, -1.1], [0.25, -1.12], [0, -1.12]], 'steelBrushed', 96),
    at(kit.torus(0.302, 0.012, 'steel'), 0, 0.02, 0), at(kit.torus(0.302, 0.007, 'steel'), 0, -0.52, 0),
    at(kit.cylinder(0.29, 0.03, satin), 0, 0.02, 0),
  ), 0, -1.36, 0);
  const flange = group(
    kit.lathe([[1.36, 0.02], [1.36, -0.16], [1.66, -0.16], [1.72, -0.1], [1.72, 0.12], [1.66, 0.18], [0, 0.18]], 'white', 128),
    at(kit.torus(1.5, 0.03, 'black'), 0, -0.17, 0), at(kit.torus(1.62, 0.014, 'steel'), 0, -0.17, 0),
  );
  flange.position.y = 2.5;
  const posts = [];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + 0.2; posts.push(kit.rod([Math.sin(a) * 1.0, 1.3, Math.cos(a) * 1.0], [Math.sin(a) * 0.93, -0.06, Math.cos(a) * 0.93], 0.022, brass)); }
  const struts = [[-0.13, 0], [0.13, 0]].map(([x, z]) => at(kit.box(0.05, 1.32, 0.09, brass, 0.012), x, -0.7, z));
  const cold = at(group(
    f.object, flange, ...posts, ...struts,
    at(kit.box(0.24, 1.24, 0.04, satin, 0.012), 0, -0.7, 0.02),
    kit.instances(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 16), 'darkMetal', arm),
    kit.instances(new THREE.BoxGeometry(0.16, 0.088, 0.16), 'steel', isolators),
    kit.cables(loops, 0.009, 'white', { seg: 16, sides: 6 }),
    at(kit.box(0.05, 1.1, 0.12, brass, 0.01), 0.25, -0.68, 0.1), shieldBody,
  ), 0, 14, 0);

  bake(kit, cold);
  bake(kit, pack.metalwork);

  let turn = 0;
  let glowing = 0;
  let feeding = 0;
  const spot = new THREE.Vector3();
  return {
    object: group(chips, top, pack.object, cold),
    parts: {
      top: { object: top, explode: [0, 1.15, 0], anchor: [1.0, 0.1, 0.8] },
      ancillas: { object: hinge, anchor: [-P(...ANCILLAS[2])[0], 0.03, P(...ANCILLAS[2])[1]] },
      cats: { object: chips, anchor: [P(273, 0)[0], 0.02, P(0, 450)[1]] },
      buffers: { object: base.filters, anchor: [P(237, 0)[0] + 0.05, 0.02, P(0, 530)[1]] },
      package: { object: pack.object, explode: [0, -1.05, 0], anchor: [-2.35, 0.2, 1.15] },
      fridge: { object: cold, explode: [0, -14, 0], anchor: [1.0, -0.05, 0.1] },
    },
    shots: {
      hero: { pos: [4.9, 10.2, 7.3], look: [0.31, -0.5, 0.62] },
      stack: { pos: [3.8, 4.9, 11.3], look: [0, -0.12, 0], hide: ['fridge'] },
      cats: { pos: [0.2, 5.95, 4.5], look: [0, 0.1, 0], explode: 0, hide: ['fridge', 'top', 'package'] },
      buffers: { pos: [-0.02, 3.4, 4.7], look: [-0.45, 0.1, 0.4], explode: 0, hide: ['fridge', 'top', 'package'] },
      ancillas: { pos: [0.4, 5.9, 4.9], look: [0, 0.85, 0.12], hide: ['fridge', 'package'] },
      package: { pos: [-2.9, 3.5, 5.6], look: [-1.5, 0.05, 0.3], explode: 0, hide: ['fridge'] },
      fridge: { pos: [2.6, 0.95, 13], look: [0, 0.05, 0], hide: ['top', 'cats', 'package'] },
    },
    update({ t, dt, chapter }) {
      const ease = (from, to, k) => (dt ? kit.damp(from, to, k, dt) : to);
      turn = ease(turn, chapter === 'ancillas' ? 1 : 0, 3);
      hinge.rotation.z = Math.PI * (1 - turn);
      glowing = ease(glowing, chapter === 'cats' || chapter === 'buffers' ? 1 : 0, 4);
      pack.wires.visible = chapter !== 'stack';
      base.teal.emissiveIntensity = 0.18 + glowing * (0.2 + 0.1 * Math.sin(t * 1.6));
      lights.forEach((l, i) => {
        curves[i].getPointAt(0.5 - 0.5 * Math.cos(t * 1.1 + i * 1.3), spot);
        l.position.copy(spot);
        l.material.opacity = glowing * 0.9;
        l.visible = glowing > 0.01;
      });
      feeding = ease(feeding, chapter === 'buffers' ? 1 : 0, 4);
      pairs.forEach((pair, i) => {
        const v = (Math.max(0, t) * 0.35 + i * 0.2) % 1;
        feeds[i].getPointAt(v, spot);
        pair.forEach((g, k) => {
          g.position.set(spot.x + (k ? 0.032 : -0.032), spot.y, spot.z);
          g.material.opacity = feeding * Math.sin(v * Math.PI) ** 0.5;
          g.visible = feeding > 0.01;
        });
      });
    },
  };
}

export function buildProcess(kit) {
  const { THREE, at, group, ramp, clamp, lerp } = kit;
  const upper = qubitChip(kit);
  const spin = group(upper.object);
  const die = group(spin);
  const base = baseChip(kit, { indium: true });
  const pack = carrier(kit);
  const perWire = pack.wires.geometry.index.count / pack.bonds;

  // step 0: a fine beam writes the circuits
  const gun = group(
    kit.lathe([[0.02, 0], [0.12, 0.2], [0.3, 0.34], [0.3, 0.5], [0.42, 0.56], [0.42, 1.5], [0, 1.5]], 'steelBrushed', 72),
    at(kit.torus(0.42, 0.02, 'black'), 0, 0.8, 0), at(kit.torus(0.42, 0.02, 'black'), 0, 1.2, 0),
  );
  const ray = kit.beam([0, 0, 0], [0, 1, 0], { color: 0x28b7c9, r: 0.02 });
  const tip = kit.glow(0x28b7c9, 0.4, 0);
  const sites = [...ANCILLAS, ...BUFFERS].map((p) => { const [x, z] = P(...p); return [-x, z]; });

  // step 1: needles touch each junction, and a column shows the pitch it will have
  const needle = (d) => {
    const g = group(
      kit.rod([0, 0, 0], [d * 0.55, 0.36, 0.12], 0.012, 'steel'), kit.rod([d * 0.55, 0.36, 0.12], [d * 1.9, 0.62, 0.3], 0.045, 'black'),
      at(kit.box(0.3, 0.2, 0.26, 'darkMetal', 0.03), d * 1.95, 0.62, 0.3),
    );
    return g;
  };
  const probes = [needle(-1), needle(1)];
  const pitch = [0.86, 0.5, 1, 0.68]; // relative spread only: the four ancillas sit between 5.20 and 5.32 GHz
  const pillars = pitch.map(() => kit.mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 32).translate(0, 0.5, 0), kit.paint(ANCILLA, { roughness: 0.35, emissive: 0.12 })));
  const caps = pitch.map(() => kit.glow(ANCILLA, 0.5, 0));

  // step 3: bumps on the upper chip and the corner spacers
  const list = [];
  for (let i = -9; i <= 9; i++) for (let j = -8; j <= 8; j++) if ((i + j) % 2 === 0) list.push({ p: [i * 0.117, 0.014, j * 0.115] });
  const bumps = kit.instances(new THREE.CylinderGeometry(0.011, 0.014, 0.028, 10), 'steel', list);
  const spacers = kit.instances(new THREE.BoxGeometry(0.1, 0.03, 0.1), 'darkMetal', [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ p: [x * 0.98, 0.015, z * 0.86] })));
  const plate = new THREE.Object3D();
  const grow = (mesh, k, lift) => {
    mesh.visible = k > 0.001;
    if (!mesh.visible) return;
    list.forEach(({ p }, i) => {
      const s = ramp(k * 1.5 - ((p[0] + 1.1) / 2.2) * 0.5, 0, 0.5);
      plate.position.set(p[0], lift * s + (1 - s) * 0.5, p[2]);
      plate.scale.setScalar(Math.max(0.001, s * (1 + 1.1 * (1 - s))));
      plate.updateMatrix();
      mesh.setMatrixAt(i, plate.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  spin.add(bumps, spacers);
  const trackCounts = base.tracks.map((m) => m.geometry.index.count);
  const etch = kit.glow(0x4fe0d8, 0.42, 0);
  const heads = TRACKS.map((t) => kit.curve(rounded(t).map((p) => { const [x, z] = P(...p); return [x, 0.02, z]; })));
  const head = new THREE.Vector3();
  const floor = at(kit.floorShadow(4), 0, -0.6, 0);

  return {
    object: group(die, base.object, pack.object, gun, ray, tip, ...probes, ...pillars, ...caps, etch, floor),
    camera: { pos: [0, 3, 5], look: [0, 0.2, 0] },
    shots: [
      { pos: [1.6, 2.6, 4.4], look: [0, 0.42, 0] },
      { pos: [-0.6, 2.2, 4.6], look: [0, 0.38, 0] },
      { pos: [0.2, 4.1, 4.4], look: [0, 0, 0.05] },
      { pos: [0, 5.4, 7.4], look: [0, 0, 0.1] },
      { pos: [2.6, 1.9, 5.2], look: [0, 0.25, 0] },
      { pos: [2.6, 8, 7.4], look: [0, -0.05, 0.1] },
    ],
    update({ s }) {
      // where the two chips are: alone, set aside, side by side, then stacked
      const aside = ramp(s, 2, 2.16);
      const back = ramp(s, 3, 3.16);
      const over = ramp(s, 4.06, 4.42);
      const turn = ramp(s, 4.12, 4.56);
      const press = ramp(s, 4.62, 4.86);
      const settle = ramp(s, 5, 5.2);
      const enter = 1 - ramp(s, 0, 0.14);
      die.position.set(
        lerp(lerp(lerp(0, -5.2, aside), -1.62, back), 0, over),
        enter * 1.2 + Math.sin(over * Math.PI) * 0.5 + lerp(0, 1.05, over) * (1 - press) + press * lerp(0.036, SEAT + 0.036, settle),
        0,
      );
      spin.rotation.z = Math.PI * turn;
      const slide = ramp(s, 2, 2.18);
      base.object.visible = slide > 0.001;
      base.object.position.set(lerp(lerp(5.2, 0, slide), 1.38, back) * (1 - ramp(s, 4, 4.3)), SEAT * settle, 0);

      // step 0
      const scan = clamp((s - 0.16) / 0.68) * sites.length;
      const n = Math.min(sites.length - 1, Math.floor(scan));
      const on = ramp(s, 0.04, 0.16) * (1 - ramp(s, 0.88, 0.98));
      const next = sites[Math.min(sites.length - 1, n + 1)];
      const go = ramp(scan - n, 0.72, 1);
      const [gx, gz] = [lerp(sites[n][0], next[0], go), lerp(sites[n][1], next[1], go)];
      gun.visible = on > 0.01;
      gun.position.set(gx * 0.45, 0.95 + (1 - on) * 2, gz * 0.45);
      ray.set([gx * 0.45, 0.95, gz * 0.45], [gx, 0.02, gz]).intensity(on > 0.98 && go < 0.02 ? 0.9 : 0);
      tip.position.set(gx, 0.04, gz);
      tip.material.opacity = on > 0.98 && go < 0.02 ? 0.9 : 0;
      const made = s >= 1 ? 9 : scan;
      upper.transmons.count = clamp(Math.floor(made), 0, 4) * 3;
      upper.couplers.count = clamp(Math.floor(made), 0, 4) * 2;
      upper.buffers.count = clamp(Math.floor(made) - 4, 0, 5) * 5;
      upper.transmons.visible = upper.transmons.count > 0;
      upper.couplers.visible = upper.couplers.count > 0;
      upper.buffers.visible = upper.buffers.count > 0;

      // step 1
      const testing = ramp(s, 1.02, 1.14) * (1 - ramp(s, 2, 2.08));
      const which = clamp((s - 1.12) / 0.74) * 4;
      const q = Math.min(3, Math.floor(which));
      const hop = Math.sin(clamp((which - q - 0.8) / 0.2) * Math.PI) * 0.12;
      probes.forEach((g, i) => {
        g.visible = testing > 0.01;
        const j = Math.min(3, q + 1);
        const m = ramp(which - q, 0.8, 1);
        g.position.set(lerp(sites[q][0], sites[j][0], m), 0.03 + (1 - testing) * 1.6 + hop, lerp(sites[q][1], sites[j][1], m) + (i ? 0.035 : -0.035));
      });
      pillars.forEach((c, i) => {
        const h = pitch[i] * ramp(which, i + 0.15, i + 0.75) * testing;
        c.visible = h > 0.01;
        c.scale.y = Math.max(0.01, h);
        c.position.set(sites[i][0], 0.05, sites[i][1]);
        caps[i].position.set(sites[i][0], 0.05 + h, sites[i][1]);
        caps[i].material.opacity = c.visible ? 0.5 : 0;
      });

      // step 2: each track is cut in turn
      const cut = clamp((s - 2.2) / 0.7) * 5;
      base.tracks.forEach((m, i) => {
        const k = clamp(cut - i);
        m.visible = k > 0.001;
        m.geometry.setDrawRange(0, Math.floor((trackCounts[i] * k) / 6) * 6);
      });
      const now = Math.min(4, Math.floor(cut));
      heads[now].getPointAt(clamp(cut - now), head);
      etch.position.copy(head);
      etch.material.opacity = cut > 0 && cut < 5 ? 0.95 : 0;
      base.filters.visible = s > 2.9;

      // step 3
      const planted = clamp((s - 3.18) / 0.62);
      grow(bumps, planted, 0.014);
      grow(base.balls, planted, 0.017);
      spacers.visible = s > 3.8;
      spacers.position.y = (1 - ramp(s, 3.8, 3.94)) * 0.4;

      // step 5
      pack.object.visible = settle > 0.001;
      pack.metalwork.position.y = (settle - 1) * 2.6;
      const sewn = Math.floor(clamp((s - 5.24) / 0.66) * pack.bonds);
      pack.wires.visible = sewn > 0;
      pack.wires.geometry.setDrawRange(0, sewn * perWire);
      floor.material.opacity = 0.28 * (1 - settle);
    },
  };
}

/** The light in one track, drawn as a landscape: height is the Wigner function of the state. */
function landscape(kit) {
  const { THREE } = kit;
  const [NX, NY] = [64, 46];
  const [X, Y] = [3.15, 2.1]; // half-widths in units of the wave's amplitude
  const count = NX * NY;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 4);
  const h = new Float32Array(count);
  const uv = new Float32Array(count * 2);
  const idx = [];
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const v = j * NX + i;
      uv.set([i / (NX - 1), j / (NY - 1)], v * 2);
      pos.set([((i / (NX - 1)) * 2 - 1) * X * 0.46, 0, ((j / (NY - 1)) * 2 - 1) * Y * 0.46], v * 3);
      if (i < NX - 1 && j < NY - 1) idx.push(v, v + NX, v + 1, v + 1, v + NX, v + NX + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const map = kit.texture(1024, 704, (g, w, hh) => {
    g.fillStyle = '#9a9a9a';
    g.fillRect(0, 0, w, hh);
    g.strokeStyle = '#fff';
    g.lineWidth = 2.6;
    for (let i = 0; i <= 42; i++) { g.beginPath(); g.moveTo((i / 42) * w, 0); g.lineTo((i / 42) * w, hh); g.stroke(); }
    for (let i = 0; i <= 28; i++) { g.beginPath(); g.moveTo(0, (i / 28) * hh); g.lineTo(w, (i / 28) * hh); g.stroke(); }
  });
  const object = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map, vertexColors: true, transparent: true, roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide,
  }));
  object.frustumCulled = false;
  const [B, O, W, D, plain] = [BLUE, ORANGE, 0xf7f3ea, 0x120d0a, 0x6d6258].map((c) => new THREE.Color(c));

  /**
   * a: size of the wave. plus, minus: weight of each mound. ripple: −1 to 1, sign and strength of the interference.
   * turn: rotation of the map. dx, dy: a nudge. fade: overall opacity.
   */
  const set = ({ a, plus = 1, minus = 1, ripple = 0, turn = 0, dx = 0, dy = 0, fade = 1 }) => {
    const [ct, st] = [Math.cos(turn), Math.sin(turn)];
    const mix = 2 * ripple * Math.sqrt(plus * minus);
    const split = Math.min(1, a * 1.1); // an empty track is neither blue nor orange
    const norm = 1 / (plus + minus + mix * Math.exp(-2 * a * a));
    for (let v = 0; v < count; v++) {
      const x = pos[v * 3] / 0.46 - dx;
      const y = pos[v * 3 + 2] / 0.46 - dy;
      const u = x * ct + y * st;
      const w = y * ct - x * st;
      const p = plus * Math.exp(-2 * ((u - a) ** 2 + w * w));
      const m = minus * Math.exp(-2 * ((u + a) ** 2 + w * w));
      const f = mix * Math.exp(-2 * (u * u + w * w)) * Math.cos(4 * a * w);
      const z = (p + m + f) * norm;
      h[v] = z;
      pos[v * 3 + 1] = z * 0.95;
      // blue on the right, orange on the left; ripples pale above the plane and dark below it
      const side = Math.min(1, Math.max(0, 0.5 - (pos[v * 3] / 0.46) / 1.1));
      const mound = Math.min(1, (p + m) * norm * 2.4);
      const crest = Math.min(1, Math.max(0, f * norm) * 1.5);
      const trough = Math.min(1, Math.max(0, -f * norm) * 1.9);
      const ex = 1 - Math.abs(pos[v * 3]) / (X * 0.46);
      const ey = 1 - Math.abs(pos[v * 3 + 2]) / (Y * 0.46);
      for (let k = 0; k < 3; k++) {
        const key = k === 0 ? 'r' : k === 1 ? 'g' : 'b';
        const tone = W[key] * 0.8 + (B[key] + (O[key] - B[key]) * side - W[key] * 0.8) * split;
        let c = plain[key] + (tone - plain[key]) * mound;
        c += (W[key] - c) * crest * (1 - mound * 0.6);
        c += (D[key] - c) * trough * (1 - mound * 0.6);
        col[v * 4 + k] = c;
      }
      col[v * 4 + 3] = fade * Math.min(1, Math.max(mound, Math.min(1, ex * 3.2) * Math.min(1, ey * 3.2) * 0.92));
    }
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const v = j * NX + i;
        const gx = (h[j * NX + Math.min(NX - 1, i + 1)] - h[j * NX + Math.max(0, i - 1)]) * 0.95 / ((4 * X * 0.46) / (NX - 1));
        const gz = (h[Math.min(NY - 1, j + 1) * NX + i] - h[Math.max(0, j - 1) * NX + i]) * 0.95 / ((4 * Y * 0.46) / (NY - 1));
        const l = 1 / Math.hypot(gx, 1, gz);
        nor[v * 3] = -gx * l;
        nor[v * 3 + 1] = l;
        nor[v * 3 + 2] = -gz * l;
      }
    }
    ['position', 'normal', 'color'].forEach((k) => { geo.attributes[k].needsUpdate = true; });
  };
  return { object, set };
}

export function buildCore(kit) {
  const { THREE, at, group, ramp, clamp, lerp } = kit;
  const SIZE = 1.5; // amplitude of the wave: a little over two photons
  const cats = [0, 1, 2, 3, 4].map(() => landscape(kit));
  const seat = [[4.7, -1.75], [1.85, -1.75], [-0.75, 0], [1.85, 1.75], [4.7, 1.75]]; // same U as on the chip
  const post = [[3.28, -1.75], [0.42, -1.12], [0.42, 1.12], [3.28, 1.75]];

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
    map: kit.texture(512, 512, (g, w) => {
      const f = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      f.addColorStop(0, 'rgba(66,56,46,1)');
      f.addColorStop(0.45, 'rgba(54,44,34,.9)');
      f.addColorStop(1, 'rgba(44,34,24,0)');
      g.fillStyle = f;
      g.fillRect(0, 0, w, w);
    }),
    transparent: true, metalness: 0.8, roughness: 0.42, depthWrite: false,
  }));
  ground.renderOrder = -1;
  ground.position.y = -0.5;

  // the hardware in front of the map: one track, its buffer and filter, and a helper
  const teal = kit.paint(STORE, { metalness: 0.4, roughness: 0.25, emissive: 0.5 });
  const green = kit.paint(BUFFER, { metalness: 0.4, roughness: 0.3, emissive: 0.4 });
  const pink = kit.paint(ANCILLA, { metalness: 0.4, roughness: 0.3, emissive: 0.4 });
  const path = [[-0.95, 0]];
  for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.26; path.push([x, i % 2 ? 0.34 : 0], [x, i % 2 ? 0 : 0.34]); }
  path.push([0.86, 0]);
  const track = kit.tube(rounded(path.map(([x, z]) => [x, z]), 0.1).map(([x, z]) => [x, 0, z]), 0.032, teal, { seg: 240, sides: 10 });
  track.scale.y = 0.5;
  const bufferBox = group(
    kit.instances(new THREE.BoxGeometry(1, 1, 1), green, [
      { p: [0, 0, -0.1], s: [0.26, 0.05, 0.05] }, { p: [0, 0, 0.1], s: [0.26, 0.05, 0.05] }, { p: [-0.11, 0, 0], s: [0.05, 0.05, 0.2] },
      { p: [0.11, 0, 0], s: [0.05, 0.05, 0.2] }, { p: [0, 0, 0], s: [0.035, 0.05, 0.2] },
      ...[0, 1, 2, 3].flatMap((i) => [{ p: [-0.42 - i * 0.2, 0, 0], s: [0.055, 0.04, 0.3] }, { p: [-0.33 - i * 0.2, 0, 0], s: [0.055, 0.04, 0.3] }]),
      { p: [-0.6, 0, 0], s: [0.95, 0.025, 0.035] },
    ]),
  );
  const near = at(group(track, at(bufferBox, -1.12, 0, 0)), 0, -0.46, 1.42);
  const pairs = Array.from({ length: 6 }, () => [kit.glow(0xfff1d0, 0.3, 0), kit.glow(0xfff1d0, 0.3, 0)]);

  // dots that follow the pull of the buffer, dα/dt = −α*(α² − α₀²), traced once here
  const TRAIL = 48;
  const flow = Array.from({ length: 96 }, (_, i) => {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 0.25 + 2.3 * Math.sqrt(((i * 7) % 96) / 96);
    let [x, y] = [Math.cos(a) * r, Math.sin(a) * r * 0.75];
    const line = new Float32Array(TRAIL * 2);
    for (let k = 0; k < TRAIL; k++) {
      line.set([x, y], k * 2);
      const [re, im] = [x * x - y * y - SIZE * SIZE, 2 * x * y];
      const [vx, vy] = [-(x * re + y * im), -(x * im - y * re)];
      const step = 0.022 / (1 + Math.hypot(vx, vy) * 0.18);
      x += vx * step;
      y += vy * step;
    }
    return line;
  });
  const dots = kit.instances(new THREE.SphereGeometry(0.016, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe7c4 }), flow.map(() => ({ p: [0, 0, 0] })));
  dots.frustumCulled = false;
  const mark = new THREE.Object3D();
  const wells = [BLUE, ORANGE].map((c, i) => {
    const o = kit.torus(0.36, 0.008, new THREE.MeshBasicMaterial({ color: c, transparent: true }), 72);
    o.position.set((i ? -1 : 1) * SIZE * 0.46, 0.012, 0);
    return o;
  });

  // helpers: a transmon with its three lowest levels standing over it
  const rung = new THREE.BoxGeometry(0.3, 0.014, 0.05);
  const helpers = post.map(() => {
    const pads = kit.instances(new THREE.BoxGeometry(0.34, 0.05, 0.15), pink, [{ p: [0, 0, -0.12] }, { p: [0, 0, 0.12] }]);
    const bars = kit.instances(rung, new THREE.MeshBasicMaterial({ color: 0xf0d9e2 }), [0, 1, 2].map((k) => ({ p: [0, 0.26 + k * 0.2, 0] })));
    const g0 = at(kit.glow(0xffffff, 0.46, 0), 0, 0.28, 0.03);
    const f0 = at(kit.glow(0xffffff, 0.46, 0), 0, 0.68, 0.03);
    return { object: group(pads, bars, g0, f0), g0, f0 };
  });
  const quietColor = new THREE.Color(0xffffff);
  const alarm = new THREE.Color(0xffe14a);
  const links = post.flatMap((p, i) => [i, i + 1].map((c) => ({ i, beam: kit.beam([p[0], -0.4, p[1]], [seat[c][0], -0.3, seat[c][1]], { color: ANCILLA, r: 0.035, k: 0 }) })));
  const finger = [1, 2].map((i) => kit.beam([post[i][0], 0.1, post[i][1]], [seat[2][0] + 0.2, 0.25, seat[2][1]], { color: 0xffe14a, r: 0.028, k: 0 }));
  const ring = kit.torus(1.12, 0.014, new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true }), 120);
  ring.position.set(seat[2][0], -0.02, seat[2][1]);
  ring.scale.set(1.25, 0.86, 1);
  const lost = kit.glow(0xfff1d0, 0.5, 0);
  const tie = kit.beam([-0.2, 0, 1.45], [-1.6, 0, 0], { color: ANCILLA, r: 0.03, k: 0 });
  const tie2 = kit.beam([0.2, 0, 1.45], [1.6, 0, 0], { color: ANCILLA, r: 0.03, k: 0 });

  return {
    object: group(ground, ...cats.map((c) => c.object), near, ...pairs.flat(), dots, ...wells, ...helpers.map((h) => h.object), ...links.map((l) => l.beam), ...finger, ring, lost, tie, tie2),
    camera: { pos: [0, 2.4, 5.2], look: [0, 0.1, 0.35] },
    shots: [
      { pos: [0.2, 2.65, 5.5], look: [-0.4, 0, 0.42] },
      { pos: [-0.6, 2.7, 4.3], look: [0, 0.16, 0.05] },
      { pos: [0, 4.2, 6], look: [0, 0.02, 0.35] },
      { pos: [1.3, 8.7, 11], look: [2.05, 0, 0.2] },
      { pos: [0.6, 7.9, 11.2], look: [2, 0, 0.25] },
    ],
    update({ step, p, t }) {
      const row = step >= 3;
      near.visible = step === 0;
      dots.visible = step === 1;
      wells.forEach((w) => { w.visible = step === 1; });

      // two photons at a time leave the buffer and enter the track
      pairs.forEach((pair, i) => {
        const v = (Math.max(0, t) * 0.42 + i / pairs.length) % 1;
        const on = step === 0 ? ramp(p, 0.02, 0.12) * Math.sin(v * Math.PI) ** 0.7 : 0;
        pair.forEach((g, k) => {
          g.material.opacity = on;
          g.position.set(lerp(-1.95, 0.1, v), -0.4 + Math.sin(v * Math.PI) * 0.05, 1.42 + (k ? 0.055 : -0.055));
        });
      });

      cats.forEach((c, i) => { c.object.visible = row || i === 2 || (step === 2 && i === 1); });
      if (step === 0) {
        cats[2].object.position.set(0, 0, -0.1);
        cats[2].set({ a: SIZE * ramp(p, 0.12, 0.82), ripple: 1 });
      } else if (step === 1) {
        // three nudges, each pulled back exponentially
        let [dx, dy] = [0, 0];
        [[0.1, -0.7, 0.45], [0.38, -0.5, -0.75], [0.66, -0.95, 0.2]].forEach(([at0, x, y]) => {
          const since = p - at0;
          if (since <= 0) return;
          const k = ramp(since, 0, 0.03) * Math.exp(-Math.max(0, since - 0.03) * 17);
          dx += x * k;
          dy += y * k;
        });
        cats[2].object.position.set(0, 0, 0);
        cats[2].set({ a: SIZE, plus: 1, minus: 0, dx, dy });
        flow.forEach((line, i) => {
          const v = (Math.max(0, t) * 0.26 + i * 0.137) % 1;
          const k = v * (TRAIL - 1.001);
          const n = Math.floor(k);
          const f = k - n;
          mark.position.set(lerp(line[n * 2], line[n * 2 + 2], f) * 0.46, 0.03, lerp(line[n * 2 + 1], line[n * 2 + 3], f) * 0.46);
          mark.scale.setScalar(Math.sin(v * Math.PI) + 0.001);
          mark.updateMatrix();
          dots.setMatrixAt(i, mark.matrix);
        });
        dots.instanceMatrix.needsUpdate = true;
        wells[1].material.opacity = 0.75;
      } else if (step === 2) {
        const turn = ramp(p, 0.22, 0.8) * Math.PI;
        cats[1].object.position.set(-1.62, 0, -0.25);
        cats[1].set({ a: SIZE, plus: 1, minus: 0 });
        cats[2].object.position.set(1.62, 0, -0.25);
        cats[2].set({ a: SIZE, plus: 1, minus: 0, turn });
      } else {
        const slipped = step === 3 ? ramp(p, 0.24, 0.29) : 1;
        cats.forEach((c, i) => {
          c.object.position.set(seat[i][0], 0, seat[i][1]);
          c.set({ a: SIZE, ripple: i === 2 ? 1 - 2 * slipped : 1 });
        });
      }

      lost.material.opacity = step === 3 ? ramp(p, 0.2, 0.24) * (1 - ramp(p, 0.32, 0.46)) : 0;
      lost.position.set(seat[2][0], 0.3 + ramp(p, 0.22, 0.46) * 1.5, seat[2][1]);

      const asking = step === 3 ? ramp(p, 0.42, 0.54) * (1 - ramp(p, 0.78, 0.88)) : 0;
      links.forEach((l) => { l.beam.visible = row; l.beam.intensity(row ? 0.1 + asking * (0.75 + 0.25 * Math.sin(t * 3)) : 0); });
      const told = step === 3 ? ramp(p, 0.74, 0.88) : step === 4 ? 1 - ramp(p, 0.8, 0.9) : 0;
      const read = step === 4 ? ramp(p, 0.06, 0.24) : 0;
      const pointing = step === 4 ? ramp(p, 0.34, 0.5) * (1 - ramp(p, 0.8, 0.9)) : 0;
      finger.forEach((b) => b.intensity(pointing * 0.9));
      ring.visible = pointing > 0.01;
      ring.material.opacity = pointing;

      helpers.forEach((h, i) => {
        h.object.visible = row || (step === 2 && i === 0);
        if (step === 2) {
          h.object.position.set(0, -0.44, 1.5);
          h.g0.material.opacity = 0.9;
          h.f0.material.opacity = 0.9;
          h.g0.material.color.copy(quietColor);
          h.f0.material.color.copy(quietColor);
          return;
        }
        h.object.position.set(post[i][0], -0.44, post[i][1]);
        const flagged = i === 1 || i === 2;
        const up = flagged ? told : 0;
        const both = asking * (1 - told);
        h.g0.material.opacity = clamp((1 - up) * 0.9) * (0.75 + read * 0.25);
        h.f0.material.opacity = clamp(Math.max(up, both * 0.9)) * 0.95;
        h.g0.material.color.copy(quietColor);
        h.f0.material.color.copy(quietColor).lerp(alarm, up);
        h.g0.scale.setScalar(0.4 + read * 0.18);
        h.f0.scale.setScalar(0.4 + up * 0.28 + (flagged ? read * 0.14 : 0));
      });
      const hold = step === 2 ? ramp(p, 0.04, 0.2) : 0;
      tie.intensity(hold * 0.45);
      tie2.intensity(hold * (0.45 + 0.5 * ramp(p, 0.2, 0.3) * (1 - ramp(p, 0.78, 0.9))));
    },
  };
}
