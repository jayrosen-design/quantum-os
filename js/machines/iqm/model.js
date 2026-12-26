// IQM Radiance in its row of cabinets, how a Crystal chip is built, and how its tunable qubits and couplers compute.
import * as THREE from 'three';
import { loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('iqm-white');
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const CYAN = 0x18d2de;
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';

/** Bake objects into one mesh so a hundred parts cost one draw call. */
const weld = (kit, m, ...objects) => {
  const geos = [];
  objects.flat().forEach((o) => {
    o.updateMatrixWorld(true);
    o.traverse((c) => {
      if (!c.isMesh) return;
      const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
      Object.keys(g.attributes).forEach((k) => { if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); });
      geos.push(g.applyMatrix4(c.matrixWorld));
    });
  });
  return kit.mesh(kit.mergeGeometries(geos), m);
};

/** Solid made from an outline [[x, y], …], with optional holes, standing up and centred on z = 0. */
const prism = (kit, outline, depth, m, { holes = [], bevel = 0.012 } = {}) => {
  const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  holes.forEach((h) => s.holes.push(h instanceof THREE.Path ? h : new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y)))));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 40,
  });
  return kit.mesh(g.translate(0, 0, bevel - depth / 2), m);
};

/** The same, lying down: outline points are [x, −z] and the solid is centred on y = 0. */
const flat = (kit, outline, height, m, options) => {
  const o = prism(kit, outline, height, m, options);
  o.geometry.rotateX(-Math.PI / 2);
  return o;
};

const circle = (r, n = 96) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]);

/** Thin line along straight segments. */
const seam = (kit, points, w, m) => points.slice(1).map((b, i) => {
  const a = points[i];
  const d = [b[0] - a[0], b[1] - a[1]];
  const bar = kit.mesh(new THREE.BoxGeometry(Math.hypot(...d) + w * 0.6, w, w), m);
  bar.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
  bar.rotation.z = Math.atan2(d[1], d[0]);
  return bar;
});

/** Transparent picture on a plane that faces +z. */
const sticker = (kit, w, h, px, draw, options = {}) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: kit.texture(px, Math.round((px * h) / w), draw), transparent: true, depthWrite: false, ...options,
  }));
  return o;
};

const writeName = (g, x, y, size, color, glow = null) => { // centred on x, y
  if (!LOGO) return;
  const w = size * 2.1;
  if (glow) { g.shadowColor = glow; g.shadowBlur = size * 0.17; }
  for (let i = 0; i < (glow ? 2 : 1); i++) stamp(g, LOGO, x - w / 2, y - w / LOGO.r / 2, w, color);
  g.shadowBlur = 0;
};

// ---- The machine ------------------------------------------------------------------------------------------------------
// Heights are measured from the floor. The proportions follow IQM's own picture of Radiance.

const [H, W, D] = [3.97, 1.09, 1.5];
const bodyPlan = (w, d, c = 0.13) => [[-w / 2, d / 2], [-w / 2, -d / 2 + c], [-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2]];
const frontOutline = (e = 0) => {
  const a = 0.505 + e;
  const b = 0.435 + e;
  const right = [[b, -e], [b, 0.095], [a, 0.21], [a, 1.065], [b, 1.165], [b, 2.12], [a, 2.22], [a, 3.06], [a - 0.09, 3.16 + e]];
  return [...right, ...[...right].reverse().map(([x, y]) => [-x, y])];
};

const palette = (kit) => ({
  shell: kit.paint(0xd3d8de, { roughness: 0.5 }),
  panel: kit.paint(0xeceff2, { roughness: 0.42 }),
  light: kit.paint(CYAN, { emissive: 0.75, roughness: 0.6 }),
  slot: kit.paint(0x20262c, { roughness: 0.6 }),
  night: kit.paint(0x24272c, { metalness: 0.35, roughness: 0.42 }),
});

const cabinet = (kit, m, { open = false } = {}) => {
  const g = new THREE.Group();
  const front = D / 2;
  const depth = open ? D - 0.42 : D;
  const shell = [kit.at(flat(kit, bodyPlan(W - 0.02, depth), 3.14, m.shell), 0, 0.09 + 1.57, open ? -0.21 : 0), kit.at(flat(kit, bodyPlan(W, D + 0.05), 0.72, m.shell), 0, 3.61, 0.025)];
  if (open) shell.push(...[-1, 1].map((k) => kit.at(kit.box(0.05, 3.14, 0.44, m.shell, 0.01), k * (W / 2 - 0.035), 1.66, front - 0.2)));
  g.add(weld(kit, m.shell, shell));
  g.add(kit.at(kit.box(W - 0.04, 0.09, D - 0.06, 'grey', 0.01), 0, 0.045, 0));
  const face = new THREE.Group();
  face.add(kit.at(prism(kit, frontOutline(0.017), 0.03, m.light, { bevel: 0 }), 0, 0.07, front + 0.02));
  face.add(kit.at(prism(kit, frontOutline(), 0.05, m.panel), 0, 0.07, front + 0.045));
  g.add(weld(kit, m.slot, [-1, 1].map((k) => kit.at(kit.box(0.05, 0.86, 0.03, m.slot, 0.008), k * 0.49, 1.71, front + 0.022))));
  g.add(face);
  return { object: g, face };
};

/** Pulse electronics: frames of slim cards, patch panels above, the battery supply below. */
const electronics = (kit, m) => {
  const g = new THREE.Group();
  const [cards, dark, jacks, leds, paths] = [[], [], [], [], []];
  const z = D / 2 - 0.2;
  [0.96, 1.72, 2.48].forEach((y, k) => {
    dark.push({ p: [0, y, z - 0.03], s: [0.92, 0.56, 0.2] });
    for (let i = 0; i < 17; i++) {
      const x = (i - 8) * 0.051;
      cards.push({ p: [x, y, z + 0.085], s: [0.045, 0.5, 0.04], c: i === 8 ? 0x9fa8b5 : 0xe9edf2 });
      for (let j = 0; j < 5; j++) if (i !== 8) jacks.push({ p: [x, y + 0.16 - j * 0.075, z + 0.115], r: [Math.PI / 2, 0, 0] });
      leds.push({ p: [x, y + 0.215, z + 0.107], c: (i * 5 + k) % 4 ? 0x2fd6a3 : 0xffffff });
      if (i % 2 === 0 && i !== 8) {
        paths.push([[x, y + 0.01, z + 0.12], [x, y - 0.03, z + 0.17], [x, y - 0.2, z + 0.18], [x * 0.97, y - 0.31, z + 0.15], [x * 0.94, y - 0.36, z + 0.08]]);
      }
    }
  });
  [2.94, 3.08].forEach((y) => {
    dark.push({ p: [0, y, z], s: [0.92, 0.11, 0.18] });
    for (let i = 0; i < 24; i++) jacks.push({ p: [(i - 11.5) * 0.036, y, z + 0.1], r: [Math.PI / 2, 0, 0] });
  });
  dark.push({ p: [0, 0.42, z], s: [0.92, 0.36, 0.2] }, { p: [0, 1.35, z], s: [0.92, 0.1, 0.18] }, { p: [0, 2.11, z], s: [0.92, 0.1, 0.18] });
  dark.push({ p: [0, 1.75, z - 0.2], s: [0.97, 3.1, 0.02] }, { p: [0, 0.6, z], s: [0.92, 0.04, 0.18] });
  g.add(kit.instances(new THREE.BoxGeometry(1, 1, 1), m.night, dark));
  g.add(kit.instances(new THREE.BoxGeometry(1, 1, 1), kit.paint(0xffffff, { metalness: 0.45, roughness: 0.42 }), cards));
  g.add(kit.instances(new THREE.CylinderGeometry(0.0105, 0.0105, 0.03, 8), 'gold', jacks));
  const lights = kit.instances(new THREE.BoxGeometry(0.014, 0.014, 0.008), new THREE.MeshBasicMaterial(), leds);
  lights.castShadow = false;
  g.add(lights, kit.cables(paths, 0.0078, kit.paint(0x4a5a9c, { roughness: 0.5 }), { seg: 14, sides: 6 }));
  g.add(kit.at(sticker(kit, 0.24, 0.12, 192, (c, w, h) => { // battery supply display
    c.fillStyle = '#0d1a22';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#7fe8d2';
    for (let i = 0; i < 5; i++) c.fillRect(18 + i * 32, 58 - i * 8, 20, 22 + i * 8);
  }), 0.26, 0.45, z + 0.103));
  return g;
};

/** Doorway that holds the cryostat. */
const portal = (kit, m) => {
  const g = new THREE.Group();
  const [w, top] = [1.09, 3.15];
  const outline = [[-w, 0], [-w, H], [w, H], [w, 0], [0.93, 0], [0.93, 2.74], [0.53, top], [-0.53, top], [-0.93, 2.74], [-0.93, 0]];
  const frame = (z, d) => kit.at(prism(kit, outline, d, m.panel), 0, 0, z);
  g.add(weld(kit, m.panel, frame(D / 2, 0.16), frame(-D / 2, 0.1)));
  g.add(weld(kit, m.shell, [-1, 1].map((k) => kit.at(kit.box(0.1, H - 0.02, D - 0.1, m.shell, 0.01), k * 1.03, H / 2, 0)), kit.at(kit.box(2.1, 0.7, D - 0.1, m.shell, 0.01), 0, 3.57, 0)));
  const line = [[1.09, 2.08], [1.01, 2.18], [1.01, 2.8], [0.93, 2.9], [0.6, 3.23], [0.68, 3.23], [1.02, 3.23], [1.09, 3.17]];
  g.add(kit.at(weld(kit, m.slot, seam(kit, line.slice(0, 4), 0.012, m.slot), seam(kit, line.slice(4), 0.012, m.slot),
    seam(kit, line.slice(0, 4).map(([x, y]) => [-x, y]), 0.012, m.slot), seam(kit, line.slice(4).map(([x, y]) => [-x, y]), 0.012, m.slot)), 0, 0, D / 2 + 0.08));
  g.add(kit.at(sticker(kit, 1.3, 0.52, 1024, (c, cw, ch) => writeName(c, cw / 2, ch / 2, 230, '#ffffff', 'rgba(10,150,165,.95)')), 0, 3.57, D / 2 + 0.083));
  g.add(weld(kit, 'aluminium', kit.at(kit.box(1.5, 0.08, 1.2, 'aluminium', 0.01), 0, top + 0.02, 0)));
  return g;
};

const CAN = { r: 0.6, top: 3.12, bottom: 0.69 };
const vacuumCan = (kit) => {
  const { r, top, bottom } = CAN;
  const h = top - bottom;
  const g = kit.group(
    kit.at(kit.lathe([[0, 0], [r - 0.05, 0], [r, 0.05], [r, h], [r - 0.05, h]], kit.paint(0xcfd4d9, { metalness: 0.92, roughness: 0.36 }), 96), 0, bottom, 0),
    kit.at(kit.torus(r + 0.012, 0.02, 'steel'), 0, top - 0.02, 0),
  );
  const arc = 1.85;
  const stripe = (c, w, grow) => {
    const px = w / (arc * r);
    const [n, b] = [(0.11 + grow) * px, (0.255 + grow) * px];
    const y = [0, 0.48, 0.63, 1.62, 1.77, h].map((v) => v * px);
    c.beginPath();
    [[n, y[0]], [n, y[1]], [b, y[2]], [b, y[3]], [n, y[4]], [n, y[5]]].forEach(([x, v], i) => (i ? c.lineTo(w / 2 + x, v) : c.moveTo(w / 2 + x, v)));
    [[n, y[5]], [n, y[4]], [b, y[3]], [b, y[2]], [n, y[1]], [n, y[0]]].forEach(([x, v]) => c.lineTo(w / 2 - x, v));
    c.closePath();
  };
  const skin = new THREE.Mesh(
    new THREE.CylinderGeometry(r + 0.004, r + 0.004, h - 0.05, 64, 1, true, -arc / 2, arc),
    new THREE.MeshStandardMaterial({
      transparent: true, roughness: 0.4, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.9,
      map: kit.texture(1024, Math.round((1024 * h) / (arc * r)), (c, w) => {
        c.lineJoin = 'round';
        stripe(c, w, 0.012);
        c.fillStyle = '#13c6d2';
        c.fill();
        stripe(c, w, -0.004);
        c.fillStyle = '#f2f5f7';
        c.fill();
        writeName(c, w / 2, 1.13 * (w / (arc * r)), 118, '#1fb4c0');
      }),
      emissiveMap: kit.texture(1024, Math.round((1024 * h) / (arc * r)), (c, w, ch) => {
        c.fillStyle = '#000';
        c.fillRect(0, 0, w, ch);
        stripe(c, w, 0.012);
        c.fillStyle = '#12c4d0';
        c.fill();
        stripe(c, w, -0.004);
        c.fillStyle = '#000';
        c.fill();
      }),
    }),
  );
  skin.position.y = (top + bottom) / 2;
  g.add(skin);
  return g;
};

/** Gas-handling rack: black, on adjustable feet, with hoses to the next cabinet. */
const gasRack = (kit, m) => {
  const front = D / 2 - 0.02;
  const g = new THREE.Group();
  g.add(weld(kit, m.night, kit.at(kit.box(W - 0.05, 2.34, D - 0.06, m.night, 0.02), 0, 1.36, 0), kit.at(kit.box(W - 0.05, 1.4, D - 0.02, m.night, 0.02), 0, 3.26, 0)));
  g.add(weld(kit, 'steel', kit.at(kit.box(W - 0.04, 0.02, D - 0.03, 'steel', 0.004), 0, 2.545, 0), kit.at(kit.box(0.035, 0.4, 0.05, 'steel', 0.015), -0.34, 2.18, front + 0.02),
    ...[2.4, 1.2, 0.4].map((y) => kit.at(kit.box(0.03, 0.09, 0.02, 'steel', 0.004), 0.5, y, front - 0.02))));
  g.add(kit.at(kit.box(0.2, 1.4, 0.03, kit.paint(0x33373d, { metalness: 0.4, roughness: 0.4 }), 0.03), -0.36, 1.0, front));
  const ports = [1.67, 1.57, 1.47, 1.37, 1.27, 1.17, 0.54, 0.43].map((y) => ({ p: [-0.35, y, front + 0.02] }));
  g.add(kit.instances(new THREE.TorusGeometry(0.03, 0.011, 10, 24), 'steel', ports));
  g.add(kit.cables([1.47, 1.37, 1.27, 1.17].map((y, i) => [[-0.35, y, front + 0.02], [-0.4, y - 0.02, front + 0.11], [-0.52, y - 0.05 - i * 0.004, front + 0.13], [-0.64, 1.3 - i * 0.03, front + 0.08], [-0.7, 1.31 - i * 0.03, front - 0.04]]), 0.02, 'aluminium', { seg: 30, sides: 10 }));
  g.add(kit.instances(new THREE.CylinderGeometry(0.035, 0.05, 0.19, 16), 'darkMetal', [[-0.4, 0.6], [0.4, 0.6], [-0.4, -0.6], [0.4, -0.6]].map(([x, z]) => ({ p: [x, 0.1, z] }))));
  return g;
};

/** Everything under the can: five round plates, straight coaxial lines, attenuators, heat exchanger, chip case. */
const chandelier = (kit) => {
  const plates = [
    { id: 'k50', y: 2.98, r: 0.53, m: 'aluminium' }, { id: 'k4', y: 2.52, r: 0.5, m: 'gold' }, { id: 'still', y: 2.08, r: 0.45, m: 'gold' },
    { id: 'cp', y: 1.7, r: 0.41, m: 'gold' }, { id: 'mxc', y: 1.33, r: 0.39, m: 'gold' },
  ];
  const stages = {};
  const object = new THREE.Group();
  const lines = [];
  [0.262, 0.215].forEach((z) => { for (let i = 0; i < 26; i++) lines.push([(i - 12.5) * 0.0205, z]); });
  plates.forEach((s, i) => {
    const g = kit.at(new THREE.Group(), 0, s.y, 0);
    stages[s.id] = g;
    object.add(g);
    const holes = Array.from({ length: 9 }, (_, k) => [Math.cos(k * 40 * DEG + 0.5) * s.r * 0.78, Math.sin(k * 40 * DEG + 0.5) * s.r * 0.78, k % 2 ? 0.022 : 0.035]).filter(([, z]) => z < 0.1);
    const metalwork = [kit.plate(s.r, 0.034, s.m, { holes, bevel: 0.006 })];
    g.add(kit.instances(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 6), 'steel', Array.from({ length: 30 }, (_, k) => ({ p: [Math.cos(k * 12 * DEG) * s.r * 0.94, 0.024, Math.sin(k * 12 * DEG) * s.r * 0.94] }))));
    const next = plates[i + 1];
    if (next) {
      const drop = s.y - next.y;
      const poles = [40, 140, 220, 320].map((a) => kit.rod([Math.cos(a * DEG) * next.r * 0.86, -0.02, Math.sin(a * DEG) * next.r * 0.86], [Math.cos(a * DEG) * next.r * 0.86, -drop + 0.02, Math.sin(a * DEG) * next.r * 0.86], 0.013, 'steel'));
      g.add(weld(kit, 'steel', poles));
      g.add(kit.cables(lines.map(([x, z]) => {
        const bow = i % 2 ? 0.014 : -0.014;
        return [[x, 0.05, z], [x, -drop * 0.25, z], [x + bow, -drop * 0.42, z + 0.022], [x - bow, -drop * 0.6, z + 0.022], [x, -drop * 0.78, z], [x, -drop, z]];
      }), 0.0052, i < 2 ? 'steel' : 'copper', { seg: 18, sides: 6 }));
      const pads = lines.map(([x, z]) => ({ p: [x, -drop + 0.055, z] }));
      g.add(kit.instances(new THREE.CylinderGeometry(0.0088, 0.0088, 0.062, 8), i % 2 ? 'brass' : 'steel', pads)); // attenuators
      metalwork.push(kit.at(kit.box(0.56, 0.03, 0.09, s.m, 0.006), 0, 0.03, 0.238)); // clamp bar for the lines
    }
    g.add(weld(kit, s.m, metalwork));
  });
  stages.k50.add(weld(kit, 'steel', kit.at(kit.cylinder(0.12, 0.34, 'steel'), -0.12, -0.19, -0.16), kit.at(kit.cylinder(0.05, 0.42, 'steel'), 0.2, -0.22, -0.14)));
  stages.k4.add(weld(kit, 'copper', kit.at(kit.cylinder(0.15, 0.05, 'copper'), -0.12, 0.05, -0.16), kit.at(kit.cylinder(0.09, 0.1, 'copper'), -0.12, 0.11, -0.16)));
  stages.still.add(kit.at(kit.lathe([[0, 0], [0.13, 0], [0.13, 0.12], [0.1, 0.15], [0, 0.15]], 'gold'), 0, 0.02, -0.12));
  stages.still.add(kit.tube(Array.from({ length: 140 }, (_, k) => [Math.cos((k / 140) * TAU * 6) * 0.11, -0.05 - (k / 140) * 0.27, -0.12 + Math.sin((k / 140) * TAU * 6) * 0.11]), 0.013, 'steel', { seg: 300 }));
  stages.mxc.add(kit.at(kit.lathe([[0, 0], [0.12, 0], [0.12, 0.13], [0.08, 0.17], [0, 0.17]], 'gold'), 0, 0.02, -0.12));
  // the coldest end: two amplifier boxes and the chip case on a bracket
  stages.mxc.add(weld(kit, 'gold', kit.at(kit.box(0.44, 0.34, 0.03, 'gold', 0.01), 0, -0.19, -0.02), kit.at(kit.box(0.44, 0.03, 0.12, 'gold', 0.01), 0, -0.03, 0)));
  const small = casing(kit, { detail: false });
  small.base.scale.setScalar(0.132);
  small.base.rotation.x = Math.PI / 2;
  small.base.position.set(0, -0.27, 0.05);
  stages.mxc.add(small.base);
  stages.mxc.add(kit.cables(lines.slice(0, 26).map(([x, z], k) => {
    const a = (0.12 + (k / 25) * 0.76) * Math.PI;
    return [[x, -0.02, z], [x, -0.09, z], [x * 0.9 - Math.cos(a) * 0.03, -0.13, 0.17], [-Math.cos(a) * 0.17, -0.27 + Math.sin(a) * 0.17, 0.09], [-Math.cos(a) * 0.15, -0.27 + Math.sin(a) * 0.15, 0.065]];
  }), 0.0045, 'copper', { seg: 22, sides: 6 }));
  return { object, stages };
};

// ---- Crystal 54 and its case ---------------------------------------------------------------------------------------------

const ROWS = [
  [2, 4, 6, 8], [1, 3, 5, 7, 9], [0, 2, 4, 6, 8], [1, 3, 5, 7, 9], [0, 2, 4, 6, 8, 10], [1, 3, 5, 7, 9],
  [0, 2, 4, 6, 8, 10], [1, 3, 5, 7, 9], [2, 4, 6, 8, 10], [1, 3, 5, 7, 9], [2, 4, 6],
];
const QUBITS = ROWS.flatMap((row, y) => row.map((x) => [x - 5, y - 5]));
const LINKS = QUBITS.flatMap(([x, y]) => [[1, 1], [-1, 1]]
  .filter(([dx, dy]) => QUBITS.some(([a, b]) => a === x + dx && b === y + dy))
  .map(([dx, dy]) => [x + dx / 2, y + dy / 2, dx]));

/** The qubit chip, 1 × 1 with its circuit on top: 54 qubits and 90 couplers, laid out as in IQM's drawing. */
const crystal = (kit) => {
  const u = 0.082;
  const g = new THREE.Group();
  g.add(kit.at(kit.box(1, 0.05, 1, 'silicon', 0.006), 0, -0.026, 0));
  g.add(kit.at(kit.box(0.985, 0.004, 0.985, kit.paint(0x55647f, { metalness: 0.85, roughness: 0.34 }), 0), 0, 0, 0));
  const pale = kit.paint(0xf0f4fb, { metalness: 0.6, roughness: 0.28 });
  const green = kit.paint(0x1fcf98, { metalness: 0.35, roughness: 0.35, emissive: 0.12 });
  const p = (x, y, h) => [x * u, h, y * u];
  g.add(kit.instances(new THREE.CylinderGeometry(0.03, 0.031, 0.012, 28), pale, QUBITS.map(([x, y]) => ({ p: p(x, y, 0.008) }))));
  g.add(kit.instances(new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 18), 'darkMetal', QUBITS.map(([x, y]) => ({ p: p(x, y, 0.0155) }))));
  g.add(kit.instances(new THREE.CapsuleGeometry(0.0125, 0.03, 4, 10).rotateX(Math.PI / 2), green, LINKS.map(([x, y, d]) => ({ p: p(x, y, 0.006), r: [0, d * 45 * DEG, 0], s: [1, 0.55, 1] }))));
  const pads = [];
  for (let i = 0; i < 24; i++) [[-0.47, 0], [0.47, 0], [0, -0.47], [0, 0.47]].forEach(([a, b]) => pads.push({ p: [a || (i - 11.5) * 0.037, 0.003, b || (i - 11.5) * 0.037] }));
  g.add(kit.instances(new THREE.BoxGeometry(0.018, 0.004, 0.018), 'aluminium', pads));
  return g;
};

/** Chip that routes the signals: gold lines from the edge to an array of bumps under the qubit chip. */
const routingChip = (kit, size) => kit.group(kit.box(size, 0.05, size, 'silicon', 0.006), kit.at(kit.mesh(new THREE.PlaneGeometry(size - 0.01, size - 0.01).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
  metalness: 0.6, roughness: 0.35, map: kit.texture(1024, 1024, (g, w) => {
    g.fillStyle = '#1b2740';
    g.fillRect(0, 0, w, w);
    g.lineWidth = 3;
    const n = 26;
    for (let side = 0; side < 4; side++) {
      g.save();
      g.translate(w / 2, w / 2);
      g.rotate((side * Math.PI) / 2);
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * 33;
        const b = (i - (n - 1) / 2) * 16;
        g.strokeStyle = i % 3 ? '#d6a561' : '#9fb0cf';
        g.beginPath();
        g.moveTo(a, -w / 2 + 12); g.lineTo(a, -w / 2 + 70); g.lineTo(b, -300); g.lineTo(b, -150 - (i % 5) * 26);
        g.stroke();
        g.fillStyle = '#e9d9b8';
        g.fillRect(a - 8, -w / 2 + 6, 16, 26);
      }
      g.restore();
    }
  }),
})), 0, 0.0262, 0));

/** Round gold case, radius 1.35, lying flat. The chip sits in a diamond-shaped window. */
function casing(kit, { detail = true } = {}) {
  const R = 1.35;
  const tab = (a, w, l) => { const t = kit.box(w, 0.1, l, 'gold', 0.025); t.position.set(Math.cos(a) * (R + l * 0.28), -0.03, Math.sin(a) * (R + l * 0.28)); t.rotation.y = Math.PI / 2 - a; return t; };
  const tabs = [20, 62, 118, 160, 200, 242, 298, 340].map((d) => tab(d * DEG, d % 40 === 0 || d === 62 || d === 118 ? 0.26 : 0.18, 0.34));
  const k = 0.56;
  const base = new THREE.Group();
  base.add(weld(kit, 'gold', kit.at(flat(kit, circle(R), 0.07, 'gold', { holes: [[[k, 0], [0, k], [-k, 0], [0, -k]]], bevel: 0.01 }), 0, 0.035, 0), kit.at(kit.cylinder(R - 0.01, 0.07, 'gold', { seg: 96 }), 0, -0.04, 0), tabs));
  const around = (n, r, y, off = 0) => Array.from({ length: n }, (_, i) => ({ p: [Math.cos((i / n) * TAU + off) * r, y, Math.sin((i / n) * TAU + off) * r] }));
  base.add(kit.instances(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 20), 'brass', around(12, R - 0.1, 0.09, 0.13)));
  const router = kit.at(routingChip(kit, 0.76), 0, 0.022, 0);
  router.rotation.y = Math.PI / 4;
  const chip = kit.at(crystal(kit), 0, 0.085, 0);
  chip.scale.setScalar(0.52);
  chip.rotation.y = Math.PI / 4;
  if (!detail) { base.add(router, chip); return { base }; }
  base.add(kit.instances(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 16), 'black', [...around(16, 1.05, 0.0715, 0.1), ...around(10, 0.82, 0.0715, 0.45)]));
  base.add(kit.instances(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 20), 'steel', around(4, 0.72, 0.09, Math.PI / 4)));
  const lines = [];
  for (let i = 0; i < 48; i++) { // printed lines from the window to the edge
    const a = (i / 48) * TAU + 0.03;
    const q = Math.min(0.6, 0.6 / (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) + 0.02);
    lines.push([[Math.cos(a) * q, 0.0712, Math.sin(a) * q], [Math.cos(a) * 0.98, 0.0712, Math.sin(a) * 0.98]]);
  }
  base.add(kit.cables(lines, 0.004, kit.paint(0xa8743a, { metalness: 0.8, roughness: 0.4 }), { seg: 1, sides: 4 }));
  const lid = kit.group(weld(kit, 'gold',
    kit.at(flat(kit, circle(R - 0.02), 0.08, 'gold', { bevel: 0.012 }), 0, 0.04, 0),
    kit.at(kit.torus(0.8, 0.014, 'gold'), 0, 0.082, 0), kit.at(kit.torus(1.16, 0.014, 'gold'), 0, 0.082, 0),
    kit.at(kit.cylinder(0.2, 0.05, 'gold'), 0, 0.1, 0), tab(75 * DEG, 0.18, 0.5), tab(255 * DEG, 0.18, 0.5)),
  kit.instances(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 20), 'steel', around(12, R - 0.12, 0.095, 0.13)));
  lid.add(kit.at(sticker(kit, 0.62, 0.25, 512, (c, w, h) => writeName(c, w / 2, h / 2, 118, 'rgba(96,58,16,.85)')).rotateX(-Math.PI / 2), 0, 0.0825, 0.5));
  return { base, router, chip, lid };
}

/** Rows of supercomputer racks behind the machine. */
const cluster = (kit) => {
  const g = new THREE.Group();
  const spots = [];
  for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) spots.push([(i - 2.6) * 0.98, 1.72, -3.1 - row * 2.4]);
  g.add(kit.instances(new THREE.BoxGeometry(0.95, 3.44, 1.4), kit.paint(0x1c1f25, { metalness: 0.4, roughness: 0.45 }), spots.map((p) => ({ p }))));
  const door = new THREE.MeshStandardMaterial({
    metalness: 0.3, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.9,
    map: kit.texture(256, 960, (c, w, h) => {
      c.fillStyle = '#17191e';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#2c3038';
      for (let y = 26; y < h - 20; y += 9) for (let x = 14; x < w - 12; x += 9) c.fillRect(x, y, 5, 5);
      c.fillStyle = '#4a505a';
      c.fillRect(w - 30, h * 0.44, 8, 120);
    }),
    emissiveMap: kit.texture(256, 960, (c, w, h) => {
      c.fillStyle = '#000';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 120; i++) {
        c.fillStyle = ['#5fb4ff', '#58e0b8', '#ffffff', '#5fb4ff'][i % 4];
        c.fillRect(24 + ((i * 53) % 20) * 9, 40 + ((i * 37) % 96) * 9, 4, 3);
      }
    }),
  });
  g.add(kit.instances(new THREE.PlaneGeometry(0.89, 3.34), door, spots.map(([x, y, z]) => ({ p: [x, y, z + 0.702] }))));
  g.add(kit.instances(new THREE.BoxGeometry(0.95, 0.04, 0.4), 'aluminium', spots.map(([x, , z]) => ({ p: [x, 3.66, z] }))));
  return g;
};

export function buildMachine(kit) {
  const m = palette(kit);
  const floor = -2.0;
  const place = (o, x) => kit.at(o, x, floor, 0);
  const left = cabinet(kit, m, { open: true });
  left.face.add(kit.at(sticker(kit, 0.72, 2.72, 512, (c, w, h) => { // ventilation holes
    c.fillStyle = 'rgba(120,130,140,.75)';
    for (let y = 8; y < h - 8; y += 11) {
      if (y % 176 < 14) continue;
      for (let x = 10 + ((y / 11) % 2) * 5; x < w - 8; x += 11) { c.beginPath(); c.arc(x, y, 2.7, 0, TAU); c.fill(); }
    }
  }), 0, 1.66, D / 2 + 0.0715));
  const middle = cabinet(kit, m);
  const right = cabinet(kit, m);
  const cards = electronics(kit, m);
  const doorway = portal(kit, m);
  const can = vacuumCan(kit);
  const cold = chandelier(kit);
  const gas = gasRack(kit, m);
  const X = { left: -2.75, portal: -1.1, middle: 0.55, gas: 1.64, right: 2.74 };

  const pack = casing(kit);
  const big = kit.at(kit.group(pack.base, pack.router, pack.chip, pack.lid), 0, 0, 0);
  big.scale.setScalar(1.12);
  pack.lid.position.y = 0.14;
  const racks = kit.at(cluster(kit), 0, floor, 0);
  const shade = kit.at(kit.floorShadow(5.2, 0.34), 0, floor - 0.01, 0);
  shade.scale.set(1, 0.42, 1);

  const row = ['left', 'cards', 'portal', 'middle', 'gas', 'right'];
  const inner = ['k50', 'k4', 'still', 'cp', 'mxc'];
  const parts = {
    left: { object: place(left.object, X.left) },
    leaf: { object: left.face },
    cards: { object: place(cards, X.left), anchor: [0.36, 2.4, 0.7] },
    portal: { object: place(doorway, X.portal), anchor: [0.98, 2.6, 0.85] },
    can: { object: place(can, X.portal), anchor: [0.2, 2.2, 0.57] },
    ...Object.fromEntries(inner.map((id) => [id, { object: cold.stages[id], explode: [0, 0, 0] }])),
    middle: { object: place(middle.object, X.middle) },
    gas: { object: place(gas, X.gas) },
    right: { object: place(right.object, X.right) },
    lid: { object: pack.lid, explode: [0.1, 1.05, -1.15] },
    chip: { object: pack.chip, explode: [0, 0.2, 0], anchor: [0.3, 0.02, -0.1] },
    router: { object: pack.router },
    case: { object: pack.base, anchor: [0.95, 0.09, 0.4] },
    centre: { object: racks, anchor: [2.6, 2.9, -2.4] },
    shade: { object: shade },
  };
  Object.values(parts).forEach((p) => { p.explode ||= [0, 0, 0]; });
  parts.k4.anchor = [0.24, -0.2, 0.28];
  const zoom = ['case', 'lid', 'router', 'chip'];
  const sealed = inner; // while the can is closed
  // parts that wait out of sight: which chapters may show them, so nothing flies past while the page opens
  const waiting = [[['centre'], ['racks', 'centre']], [zoom, ['cold', 'case', 'chip', 'racks']]];
  return {
    object: kit.group(parts.left.object, parts.cards.object, parts.portal.object, parts.can.object, place(cold.object, X.portal), parts.middle.object, parts.gas.object, parts.right.object, big, racks, shade),
    parts,
    shots: {
      hero: { pos: [-0.55, 0.6, 16.4], look: [-0.88, -0.25, 0], hide: ['centre', ...zoom], sealed },
      row: { pos: [-6.6, 1.1, 14.2], look: [-0.1, -0.05, 0], explode: 0, hide: ['centre', ...zoom], sealed },
      can: { pos: [0.2, 0.15, 7.6], look: [X.portal + 0.05, 0.0, 0.2], explode: 0, hide: ['centre', 'left', 'leaf', 'cards', ...zoom] },
      cold: { pos: [0.1, 0.6, 4.9], look: [X.portal, 0.03, 0], explode: 0, hide: ['centre', 'can', 'shade', 'leaf', ...row, ...zoom] },
      case: { pos: [-1.0, 4.9, 7.2], look: [0, 0.5, -0.1], hide: ['centre', 'can', 'shade', 'leaf', ...row, ...inner] },
      chip: { pos: [0.36, 2.2, 1.75], look: [0, 0.14, 0.02], hide: ['centre', 'can', 'shade', 'leaf', 'case', 'lid', ...row, ...inner] },
      racks: { pos: [-1.5, 0.35, 7.2], look: [-2.5, 0.05, 0.5], explode: 0, hide: ['centre', 'leaf', ...zoom] },
      centre: { pos: [10.2, 4.4, 13.4], look: [0.1, -0.3, -0.9], explode: 0, hide: zoom },
    },
    update({ chapter }) {
      waiting.forEach(([ids, when]) => { if (!when.includes(chapter)) ids.forEach((id) => { parts[id].object.visible = false; }); });
    },
  };
}

// ---- How it is made -------------------------------------------------------------------------------------------------------

/** Repeatable random number from 0 to 1. */
const chance = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

const plus = (l, w, x = 0, y = 0) => [[w, w], [w, l], [-w, l], [-w, w], [-l, w], [-l, -w], [-w, -w], [-w, -l], [w, -l], [w, -w], [l, -w], [l, w]].map(([a, b]) => [a + x, b + y]);
const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Ribbon that follows a profile of [distance, height], with a given width: strips and arches of evaporated metal. */
const ribbon = (kit, profile, width, t, m) => {
  const s = new THREE.Shape([...profile, ...[...profile].reverse().map(([d, y]) => [d, y + t])].map(([d, y]) => new THREE.Vector2(d, y)));
  return kit.mesh(new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2), m);
};

/** Cloud of small balls that stream from one place to another. */
const stream = (kit, n, r, m) => {
  const object = kit.instances(new THREE.SphereGeometry(r, 10, 8), m, Array.from({ length: n }, () => ({ p: [0, 0, 0] })));
  object.frustumCulled = false;
  const mat = new THREE.Matrix4();
  return {
    object,
    set(k, clock, place) {
      object.visible = k > 0.01;
      if (!object.visible) return;
      for (let i = 0; i < n; i++) {
        const f = (clock + chance(i, 2)) % 1;
        const q = Math.max(0.0001, k * Math.min(1, (1 - f) * 6, f * 6));
        mat.makeScale(q, q, q).setPosition(...place(i, f));
        object.setMatrixAt(i, mat);
      }
      object.instanceMatrix.needsUpdate = true;
    },
  };
};

const T = 0.07; // height of the niobium film on the cut-out
const QX = -0.75; // where the qubit sits on it
const LINE = 1.35; // where the signal line runs

const cutout = (kit) => {
  const { clamp, ramp, lerp } = kit;
  const nb = kit.paint(0x9fb0cc, { metalness: 0.92, roughness: 0.24 });
  const alu = kit.paint(0xf2f3f5, { metalness: 0.75, roughness: 0.32 });
  const pocket = plus(1.04, 0.36, QX, 0);
  const island = plus(0.78, 0.15, QX, 0);
  const slots = [rect(LINE - 0.2, LINE - 0.1, -1.38, 1.38), rect(LINE + 0.1, LINE + 0.2, -1.38, 1.38)];
  const kept = (h, m) => weld(kit, m, flat(kit, rect(-2.3, 2.3, -1.5, 1.5), h, m, { holes: [pocket, ...slots], bevel: 0 }), flat(kit, island, h, m, { bevel: 0 }));
  const block = kit.at(kit.box(4.6, 0.5, 3.0, 'silicon', 0.02), 0, -0.251, 0);
  const film = kept(T, nb);
  const waste = weld(kit, nb, flat(kit, pocket, T, nb, { holes: [island], bevel: 0 }), slots.map((o) => flat(kit, o, T, nb, { bevel: 0 })));
  const resistMat = kit.paint(0xd8522f, { roughness: 0.25, metalness: 0.1, opacity: 0.86 });
  const resist = kept(0.06, resistMat);

  const target = kit.group(kit.cylinder(1.25, 0.16, nb, { seg: 72 }), kit.at(kit.cylinder(1.36, 0.12, 'steel', { seg: 72 }), 0, 0.13, 0), kit.at(kit.cylinder(0.3, 0.6, 'steel'), 0, 0.45, 0));
  const atoms = stream(kit, 150, 0.026, nb);
  const gas = stream(kit, 110, 0.024, kit.paint(0x35b8c4, { roughness: 0.4 }));
  const vapour = stream(kit, 80, 0.0105, alu);

  // two junctions side by side: each a strip from the qubit crossed by a strip from the ground metal
  const at = 0.9;
  const first = kit.group(...[-1, 1].map((k) => {
    const o = ribbon(kit, [[0, T], [0.07, T], [0.085, 0.004], [0.23, 0.004]], 0.055, 0.02, alu);
    o.rotation.y = -Math.PI / 2;
    o.position.set(QX + k * 0.085, 0, 0);
    return o;
  }));
  first.position.z = 0.72;
  const skins = weld(kit, 'oxide', [-1, 1].map((k) => kit.at(kit.box(0.064, 0.026, 0.15, 'oxide', 0.004), QX + k * 0.085, 0.014, 0.875)));
  skins.castShadow = false;
  const second = [-1, 1].map((k) => {
    const o = ribbon(kit, [[0, T], [0.09, T], [0.105, 0.004], [0.265, 0.004], [0.285, 0.03], [0.35, 0.03], [0.37, 0.004], [0.4, 0.004]], 0.055, 0.02, alu);
    if (k > 0) o.rotation.y = Math.PI;
    return kit.at(kit.group(o), QX + k * 0.4, 0, at);
  });

  const arch = Array.from({ length: 21 }, (_, i) => [-Math.cos((i / 20) * Math.PI) * 0.25, Math.sin((i / 20) * Math.PI) * 0.2]);
  const bridges = [-1.1, -0.55, 0, 0.55, 1.1].map((z) => kit.at(weld(kit, alu, ribbon(kit, arch, 0.17, 0.022, alu), [-1, 1].map((k) => kit.at(kit.box(0.09, 0.022, 0.2, alu, 0.004), k * 0.27, 0.01, 0))), LINE, T, z));
  const signal = kit.glow(0x2f6bff, 0.36, 0);

  const object = kit.group(block, film, waste, resist, target, atoms.object, gas.object, vapour.object, first, skins, ...second, ...bridges, signal);
  const lift = (o, k, y0 = 0, h = T) => { o.visible = k > 0.01; o.scale.y = Math.max(0.01, k); o.position.y = y0 + (h / 2) * k; };
  return {
    object,
    update(step, p, t) {
      const grow = step ? 1 : ramp(p, 0.14, 0.82);
      lift(film, grow);
      lift(waste, step ? (step > 1 ? 0 : 1 - ramp(p, 0.42, 0.76)) : grow);
      lift(resist, step === 1 ? ramp(p, 0.06, 0.24) * (1 - ramp(p, 0.82, 0.96)) : 0, T, 0.06);
      target.visible = step === 0 && p < 0.995;
      target.position.y = 2.15 + (1 - ramp(p, 0, 0.12)) * 1.6 + ramp(p, 0.86, 1) * 2.4;
      atoms.set(step === 0 ? ramp(p, 0.08, 0.16) * (1 - ramp(p, 0.78, 0.86)) : 0, p * 5, (i, f) => {
        const [a, q] = [chance(i, 1) * TAU, Math.sqrt(chance(i, 3))];
        return [Math.cos(a) * q * lerp(1.1, 2.1, f), lerp(2.05, 0.06, f), Math.sin(a) * q * lerp(1.0, 1.35, f)];
      });
      gas.set(step === 1 ? ramp(p, 0.3, 0.42) * (1 - ramp(p, 0.74, 0.84)) : 0, p * 5, (i, f) => [(chance(i, 1) - 0.5) * 4.2, lerp(1.7, 0.08, f), (chance(i, 3) - 0.5) * 2.7]);

      const a = step > 2 ? 1 : step === 2 ? ramp(p, 0.12, 0.36) : 0;
      const b = step > 2 ? 1 : step === 2 ? ramp(p, 0.62, 0.86) : 0;
      first.visible = a > 0.01;
      first.scale.z = Math.max(0.01, a);
      const skin = step > 2 ? 1 : step === 2 ? ramp(p, 0.4, 0.56) : 0;
      skins.visible = skin > 0.01;
      skins.scale.set(1, Math.max(0.01, skin), 1);
      second.forEach((o) => { o.visible = b > 0.01; o.scale.x = Math.max(0.01, b); });
      const one = step === 2 ? ramp(p, 0.06, 0.12) * (1 - ramp(p, 0.33, 0.39)) : 0;
      const two = step === 2 ? ramp(p, 0.56, 0.62) * (1 - ramp(p, 0.84, 0.9)) : 0;
      vapour.set(Math.max(one, two), p * 6, (i, f) => { // the two slanted directions of the evaporation
        const [x, z] = [QX + (chance(i, 1) - 0.5) * 0.62, at - 0.06 + (chance(i, 3) - 0.5) * 0.36];
        const up = (1 - f) * 0.95;
        return two > one ? [x + up * 0.75, 0.04 + up, z] : [x, 0.04 + up, z + up * 0.6];
      });

      bridges.forEach((o, i) => {
        const k = step === 3 ? ramp(p, 0.1 + i * 0.11, 0.3 + i * 0.11) : 0;
        o.visible = k > 0.01;
        o.scale.set(1, Math.max(0.01, k), 1);
      });
      const u = (t * 0.32) % 1;
      signal.position.set(LINE, T + 0.03, lerp(1.4, -1.4, u));
      signal.material.opacity = step === 3 ? clamp((p - 0.84) / 0.1) * Math.sin(u * Math.PI) * 0.9 : 0;
    },
  };
};

const assembly = (kit) => {
  const { ramp, lerp } = kit;
  const pack = casing(kit);
  const bumps = kit.instances(new THREE.SphereGeometry(0.0072, 10, 8), 'steel', Array.from({ length: 19 * 19 }, (_, i) => ({ p: [((i % 19) / 18 - 0.5) * 0.46, 0.055, (Math.floor(i / 19) / 18 - 0.5) * 0.46], s: [1, 1.3, 1] })));
  pack.router.add(bumps);
  const plate = kit.group(kit.plate(1.55, 0.12, 'gold', { holes: Array.from({ length: 9 }, (_, i) => [Math.cos(i * 40 * DEG) * 1.18, Math.sin(i * 40 * DEG) * 1.18, i % 2 ? 0.07 : 0.11]) }),
    weld(kit, 'gold', [20, 118, 200, 298].map((d) => kit.at(kit.cylinder(0.06, 0.62, 'gold', { seg: 24 }), Math.cos(d * DEG) * 1.42, -0.36, Math.sin(d * DEG) * 1.42))));
  const object = kit.group(pack.base, pack.router, pack.chip, pack.lid, plate);
  return {
    object,
    update(step, p) {
      const last = step === 5;
      const turn = last ? 1 : ramp(p, 0.16, 0.56);
      const press = last ? 1 : ramp(p, 0.6, 0.84);
      pack.base.visible = last;
      pack.base.position.y = last ? lerp(-0.7, 0, ramp(p, 0.02, 0.24)) : 0;
      pack.chip.rotation.set(0, Math.PI / 4, Math.PI * turn, 'XYZ');
      pack.chip.position.y = 0.022 + lerp(0.36 + Math.sin(turn * Math.PI) * 0.09, 0.069, press);
      pack.lid.visible = last;
      pack.lid.position.y = 0.075 + (1 - ramp(p, 0.26, 0.52)) * 1.5;
      plate.visible = last && p > 0.45;
      plate.position.y = 0.74 + (1 - ramp(p, 0.52, 0.84)) * 2.6;
      object.scale.setScalar(last ? 1 : 2.9);
      object.position.y = last ? -0.1 : 0;
    },
  };
};

/** How a Crystal chip is made: film, etch, junctions, bridges, bonding, case. */
export function buildProcess(kit) {
  const chip = cutout(kit);
  const pack = assembly(kit);
  const shade = kit.at(kit.floorShadow(3.3, 0.26), 0, -0.55, 0);
  return {
    object: kit.group(chip.object, pack.object, shade),
    camera: { pos: [0, 3.2, 5.6], look: [0, 0, 0] },
    shots: [
      { pos: [2.6, 2.7, 6.6], look: [0, 0.75, 0] },
      { pos: [-1.4, 4.2, 5.2], look: [0, 0.1, 0] },
      { pos: [QX + 0.62, 0.92, 2.15], look: [QX + 0.02, 0.1, 0.82] },
      { pos: [LINE + 1.7, 1.45, 2.7], look: [LINE - 0.35, 0.05, 0] },
      { pos: [1.3, 3.1, 5.7], look: [0, 0.6, 0] },
      { pos: [0.4, 2.7, 6.6], look: [0, 0.35, 0] },
    ],
    update({ step, p, t }) {
      chip.object.visible = step < 4;
      pack.object.visible = step > 3;
      shade.visible = step !== 2;
      if (step < 4) chip.update(step, p, t); else pack.update(step, p);
    },
  };
}

// ---- How it computes --------------------------------------------------------------------------------------------------------

const ZERO = 0x5b8cff;
const ONE = 0xe8663d;
const PALE = 0xdfe9ff;
const GREEN = 0x25d59c;
const AX = 1.6; // the two qubits sit at x = ∓AX
const FOOT = 0.66; // height of the lowest rung

/** Short burst of microwaves: beads on a line under a bell curve, shown at fraction u of the way. */
const burst = (kit, color, n = 200) => {
  const object = kit.instances(new THREE.SphereGeometry(0.019, 6, 5), kit.paint(color, { emissive: 0.9 }), Array.from({ length: n }, () => ({ p: [0, 0, 0] })));
  object.castShadow = false;
  object.frustumCulled = false;
  const m = new THREE.Matrix4();
  return {
    object,
    set(from, to, u, k, shape) {
      object.visible = k > 0.01;
      if (!object.visible) return;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const env = Math.exp(-(((f - u) / 0.22) ** 2)) * k;
        const size = Math.max(0.0001, Math.min(1, env * 1.8));
        m.makeScale(size, size, size).setPosition(kit.lerp(from[0], to[0], f), from[1] + env * shape(f - u), kit.lerp(from[2], to[2], f));
        object.setMatrixAt(i, m);
      }
      object.instanceMatrix.needsUpdate = true;
    },
  };
};

/** Two tunable qubits and the coupler between them, each with its own current line. */
const pairTile = (kit) => {
  const film = kit.paint(0x6d7fb0, { metalness: 0.85, roughness: 0.36 });
  const metal = kit.paint(0xe6ecf8, { metalness: 0.85, roughness: 0.26 });
  const green = kit.paint(GREEN, { metalness: 0.4, roughness: 0.32, emissive: 0.12 });
  const g = new THREE.Group();
  g.add(kit.at(kit.box(6.3, 0.2, 2.9, 'silicon', 0.03), 0, -0.13, 0));
  const holes = [plus(0.66, 0.24, -AX, 0), plus(0.66, 0.24, AX, 0), rect(-0.9, 0.9, -0.2, 0.2), ...[-AX, 0, AX].map((x) => rect(x - 0.09, x + 0.09, -1.38, x ? -0.72 : -0.3)), ...[-1, 1].map((k) => rect(k * 2.72 - 0.4, k * 2.72 + 0.4, -0.08, 0.08))];
  g.add(kit.at(flat(kit, rect(-3.1, 3.1, -1.4, 1.4), 0.05, film, { holes, bevel: 0.004 }), 0, 0, 0));
  g.add(weld(kit, metal, [-AX, AX].map((x) => kit.at(flat(kit, plus(0.56, 0.13, x, 0), 0.06, metal, { bevel: 0.006 }), 0, 0.01, 0)), [-1, 1].map((k) => kit.at(kit.box(0.8, 0.04, 0.05, metal, 0.008), k * 2.72, 0.01, 0)),
    [-AX, AX].map((x) => kit.at(kit.box(0.05, 0.04, 0.68, metal, 0.008), x, 0.01, 1.05))));
  g.add(weld(kit, green, kit.at(kit.box(1.72, 0.05, 0.08, green, 0.012), 0, 0.012, 0), kit.at(kit.box(0.44, 0.06, 0.24, green, 0.05), 0, 0.016, 0), kit.at(kit.box(0.05, 0.04, 1.08, green, 0.008), 0, 0.01, 0.84)));
  g.add(kit.instances(new THREE.TorusGeometry(0.06, 0.012, 10, 28).rotateX(Math.PI / 2), kit.paint(0xffffff, { emissive: 0.6 }), [[-AX, 0.62], [0, 0.0], [AX, 0.62]].map(([x, z]) => ({ p: [x, 0.055, z] }))));
  return g;
};

const label = (kit, text, color) => sticker(kit, 0.36, 0.2, 256, (c, w, h) => {
  c.fillStyle = color;
  c.font = `500 104px ${SANS}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, w / 2, h / 2);
});

/** Energy ladder of one qubit. The rungs get closer together on the way up, which is what makes it a qubit. */
const ladder = (kit, side) => {
  const tones = [ZERO, ONE, 0xc3cce0];
  const rungs = tones.map((c) => kit.box(0.9, 0.026, 0.26, kit.paint(c, { emissive: 0.45, roughness: 0.5 }), 0.012));
  const names = ['|0⟩', '|1⟩', '|2⟩'].map((n, i) => label(kit, n, ['#8fb0ff', '#ff946f', '#c3cce0'][i]));
  const balls = tones.map((c) => kit.group(kit.sphere(0.105, kit.paint(0xffffff, { emissive: 0.35, roughness: 0.25 })), kit.glow(c, 0.85, 0.85)));
  const rails = kit.paint(0x8fa0c8, { opacity: 0.35, roughness: 0.6 });
  const posts = [-1, 1].map((k) => kit.mesh(new THREE.BoxGeometry(0.012, 1, 0.012).translate(0, 0.5, 0), rails));
  posts.forEach((o, i) => { o.position.set((i ? 1 : -1) * 0.45, 0, 0); o.castShadow = false; });
  const object = kit.at(kit.group(...rungs, ...names, ...balls, ...posts), side * AX, FOOT, 0);
  return {
    object,
    set(e1, e2, chances) {
      [0, e1, e1 + e2].forEach((y, i) => {
        rungs[i].position.y = y;
        names[i].position.set(side * 0.7, y, 0);
        balls[i].position.y = y + 0.13;
        const k = Math.sqrt(chances[i]);
        balls[i].visible = k > 0.03;
        balls[i].scale.setScalar(Math.max(0.01, k));
      });
      posts.forEach((o) => { o.scale.y = e1 + e2; });
    },
  };
};

const TONES = 7;
/** Seven qubits on one readout line, and the dips they make in the signal that comes back. */
const chorus = (kit) => {
  const film = kit.paint(0x6d7fb0, { metalness: 0.85, roughness: 0.36 });
  const metal = kit.paint(0xe6ecf8, { metalness: 0.85, roughness: 0.26 });
  const x = (i) => (i - 3) * 0.86;
  const zq = (i) => (i % 2 ? -1.12 : -0.52);
  const g = new THREE.Group();
  g.add(kit.at(kit.box(6.9, 0.2, 3.4, 'silicon', 0.03), 0, -0.13, 0), kit.at(kit.box(6.8, 0.05, 3.3, film, 0.01), 0, 0, 0));
  const parts = [kit.at(kit.box(6.7, 0.05, 0.07, metal, 0.01), 0, 0.04, 1.3)];
  const dark = [];
  for (let i = 0; i < TONES; i++) {
    parts.push(kit.at(flat(kit, plus(0.24, 0.065), 0.05, metal, { bevel: 0.004 }), x(i), 0.045, zq(i)));
    dark.push({ p: [x(i), 0.026, 0.62], s: [0.62, 0.006, 1.06] });
    const w = 0.5 - i * 0.022; // each resonator is a little shorter, so its note is a little higher
    for (let j = 0; j < 6; j++) parts.push(kit.at(kit.box(w, 0.04, 0.035, metal, 0.006), x(i), 0.045, 0.24 + j * 0.15));
    for (let j = 0; j < 5; j++) parts.push(kit.at(kit.box(0.035, 0.04, 0.185, metal, 0.006), x(i) + (j % 2 ? -1 : 1) * (w / 2 - 0.0175), 0.045, 0.315 + j * 0.15));
    parts.push(kit.at(kit.box(0.035, 0.04, 0.24 - zq(i) - 0.22, metal, 0.006), x(i), 0.045, (0.24 + zq(i) + 0.22) / 2), kit.at(kit.box(0.3, 0.04, 0.04, metal, 0.006), x(i), 0.045, 1.16));
  }
  g.add(weld(kit, metal, parts), kit.instances(new THREE.BoxGeometry(1, 1, 1), 'silicon', dark));
  g.add(weld(kit, kit.paint(GREEN, { metalness: 0.4, roughness: 0.32, emissive: 0.12 }), Array.from({ length: TONES - 1 }, (_, i) => {
    const a = [x(i), zq(i)];
    const b = [x(i + 1), zq(i + 1)];
    const o = kit.box(0.42, 0.05, 0.1, 'silicon', 0.03);
    o.position.set((a[0] + b[0]) / 2, 0.05, (a[1] + b[1]) / 2);
    o.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    return o;
  })));
  const lamps = Array.from({ length: TONES }, (_, i) => [ZERO, ONE].map((c) => kit.at(kit.glow(c, 0.8, 0), x(i), 0.12, zq(i))));

  const N = 420;
  const [base, high] = [0.92, 1.05];
  const line = kit.instances(new THREE.SphereGeometry(0.0165, 6, 5), kit.paint(PALE, { emissive: 0.8 }), Array.from({ length: N }, () => ({ p: [0, 0, 0] })));
  const dots = Array.from({ length: TONES }, () => [ZERO, ONE].map((c) => kit.group(kit.sphere(0.058, kit.paint(c, { emissive: 0.7 })), kit.glow(c, 0.42, 0.7))));
  const ticks = [-1, 1].map((k) => kit.instances(new THREE.BoxGeometry(0.012, 0.09, 0.012), kit.paint(k < 0 ? ZERO : ONE, { emissive: 0.6 }), Array.from({ length: TONES }, (_, i) => ({ p: [x(i) + k * 0.15, base - 0.14, 0] }))));
  [line, ...ticks].forEach((o) => { o.castShadow = false; o.frustumCulled = false; });
  const screen = kit.at(kit.group(line, ...ticks, ...dots.flat()), 0, 0, 1.3);
  const wave = burst(kit, PALE, 320);
  g.add(...lamps.flat(), screen, wave.object);
  const m = new THREE.Matrix4();
  return {
    object: g,
    update(p) {
      const RUNS = 3;
      const f = kit.clamp((p - 0.12) / 0.86) * RUNS;
      const run = Math.min(RUNS - 1, Math.floor(f));
      const u = kit.clamp(f - run);
      const pull = kit.ramp(u, 0.34, 0.5) * (run === RUNS - 1 ? 1 : 1 - kit.ramp(u, 0.92, 1));
      const show = kit.ramp(p, 0.04, 0.16);
      const bits = (i) => (chance(i + 1, 11 + run * 3) < 0.5 ? 0 : 1);
      const dip = (i) => x(i) + (bits(i) ? 0.15 : -0.15) * pull;
      screen.visible = show > 0.01;
      screen.scale.set(1, Math.max(0.01, show), 1);
      wave.set([-3.6, 0.2, 1.3], [3.6, 0.2, 1.3], kit.lerp(-0.4, 1.4, kit.ramp(u, 0, 0.62)), p > 0.12 && u < 0.7 ? 1 : 0,
        (d) => 0.07 * (Math.sin(d * 88) + Math.sin(d * 131) + 0.7 * Math.sin(d * 57)));
      for (let i = 0; i < N; i++) {
        // a third of the beads are spread evenly, the rest crowd into the seven dips where the line is steep
        const j0 = i % TONES;
        const px = i < 140 ? (i / 139 - 0.5) * 6.7 : dip(j0) + 0.05 * Math.tan(((Math.floor((i - 140) / TONES) + 0.5) / 40 - 0.5) * 2.7);
        let y = 1;
        for (let j = 0; j < TONES; j++) y -= 0.86 / (1 + ((px - dip(j)) / 0.05) ** 2);
        m.makeTranslation(px, base + high * Math.max(0, y), 0);
        line.setMatrixAt(i, m);
      }
      line.instanceMatrix.needsUpdate = true;
      dots.forEach((pair, i) => pair.forEach((o, b) => {
        o.visible = pull > 0.02 && bits(i) === b;
        o.position.set(dip(i), base + high * 0.14, 0);
        o.scale.setScalar(Math.max(0.01, pull));
      }));
      lamps.forEach((pair, i) => pair.forEach((o, b) => { o.material.opacity = bits(i) === b ? pull * 0.85 : 0; }));
    },
  };
};

/** Tune, lift, trade, return, read: a CZ gate as energy that hops across a coupler and comes back with its sign flipped. */
export function buildCore(kit) {
  const { lerp, ramp, clamp } = kit;
  const tile = pairTile(kit);
  const [a, b] = [ladder(kit, -1), ladder(kit, 1)];
  const [A1, A2, B1, B2] = [0.98, 0.76, 1.2, 0.98]; // rung spacings at rest
  const chipSide = kit.group(tile, a.object, b.object);

  const drives = [-1, 1].map(() => burst(kit, PALE));
  const current = [-AX, 0, AX].map((x) => Array.from({ length: 5 }, () => kit.at(kit.glow(x ? PALE : GREEN, 0.24, 0), x, 0.08, 1)));
  const loops = [-AX, 0, AX].map((x) => kit.at(kit.glow(x ? PALE : GREEN, x ? 0.8 : 1.5, 0), x, 0.12, x ? 0.62 : 0));

  // the way across: from the middle rung on the right, down through the coupler, to the top rung on the left
  const path = [[AX - 0.45, FOOT + A2 + 0.13, 0], [0.75, FOOT + 0.62, 0], [0.3, 0.42, 0], [0, 0.2, 0], [-0.3, 0.42, 0], [-0.72, FOOT + 1.05, 0], [-AX + 0.45, FOOT + A1 + A2 + 0.13, 0]];
  const curve = new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...q)), false, 'centripetal');
  const pipeMat = kit.paint(GREEN, { emissive: 0.6, opacity: 0.6, roughness: 0.4 });
  const pipe = kit.mesh(new THREE.TubeGeometry(curve, 120, 0.018, 8), pipeMat);
  pipe.castShadow = false;
  const packets = Array.from({ length: 9 }, () => kit.glow(ONE, 0.42, 0));
  const spot = new THREE.Vector3();

  const hands = [0, Math.PI].map((phi) => {
    const m = kit.paint(kit.phaseHex(phi), { emissive: 0.6 });
    return kit.group(kit.mesh(new THREE.BoxGeometry(0.03, 1, 0.03).translate(0, 0.5, 0), m), kit.mesh(new THREE.ConeGeometry(0.075, 0.16, 20), m));
  });
  const dial = kit.at(kit.group(...hands), 0, 2.78, 0);
  const ring = kit.torus(0.42, 0.009, kit.paint(0xaebde0, { emissive: 0.3 }));
  ring.rotation.x = 0;
  dial.add(ring, kit.at(kit.sphere(0.03, kit.paint(kit.phaseHex(0), { emissive: 0.6 })), 0, 0.42, 0), kit.at(kit.sphere(0.03, kit.paint(kit.phaseHex(Math.PI), { emissive: 0.6 })), 0, -0.42, 0));

  const many = chorus(kit);
  chipSide.add(pipe, dial, ...drives.map((d) => d.object), ...current.flat(), ...loops, ...packets);
  const wiggle = (d) => 0.19 * Math.sin(d * TAU * 6);
  return {
    object: kit.group(chipSide, many.object),
    camera: { pos: [0, 2.6, 9.0], look: [0, 1.42, 0] },
    shots: [
      { pos: [-1.5, 2.8, 9.0], look: [0, 1.38, 0] },
      { pos: [1.2, 2.6, 9.0], look: [0, 1.38, 0] },
      { pos: [0, 2.4, 8.8], look: [0, 1.45, 0] },
      { pos: [-0.8, 2.5, 8.8], look: [0, 1.45, 0] },
      { pos: [0.6, 3.9, 10.4], look: [0, 0.8, 0.2] },
    ],
    update({ step, p, t }) {
      const reading = step === 4;
      chipSide.visible = !reading;
      many.object.visible = reading;
      if (reading) { many.update(p); return; }

      // tuning: more current, lower rungs; both settle at their working points
      const sway = step === 0 ? 1 - ramp(p, 0.72, 0.95) : 0;
      const ka = 1 - 0.24 * sway * (0.5 - 0.5 * Math.cos(p * TAU * 2.1));
      const kb = 1 - 0.24 * sway * (0.5 - 0.5 * Math.cos(p * TAU * 2.1 - 2.2)) * ramp(p, 0.02, 0.2);
      // the gate: the right qubit is lowered until its first step equals the second step on the left
      const on = step === 2 ? ramp(p, 0.06, 0.24) : step === 3 ? 1 - ramp(p, 0.74, 0.92) : 0;
      const theta = step === 2 ? (Math.PI / 2) * ramp(p, 0.3, 0.94) : step === 3 ? Math.PI / 2 + (Math.PI / 2) * ramp(p, 0.06, 0.68) : 0;
      const lift = step === 0 ? 0 : step === 1 ? Math.sin((Math.PI / 2) * ramp(p, 0.24, 0.74)) ** 2 : 1;
      const stay = Math.cos(theta) ** 2;
      a.set(A1 * ka, A2 * ka, [1 - lift, lift * stay, lift * (1 - stay)]);
      b.set(lerp(B1, A2, on) * kb, lerp(B2, 0.6, on) * kb, [1 - lift * stay, lift * stay, 0]);

      drives.forEach((d, i) => {
        const k = i ? 1 : -1;
        d.set([k * 3.9, 0.3, 0], [k * (AX + 0.25), 0.3, 0], lerp(-0.4, 1.4, ramp(p, 0.06, 0.78)), step === 1 ? 1 : 0, wiggle);
      });
      const flow = [step === 0 ? 1 - ka : 0, on * 0.24, step === 0 ? 1 - kb : on * 0.14].map((v) => clamp(v / 0.2));
      current.forEach((row, j) => row.forEach((o, i) => {
        const f = (t * 0.8 + i / 5) % 1;
        o.position.z = lerp(1.42, j === 1 ? 0.2 : 0.7, f);
        o.material.opacity = flow[j] * Math.sin(f * Math.PI);
      }));
      loops.forEach((o, j) => { o.material.opacity = flow[j] * 0.8; });

      pipe.visible = on > 0.02;
      pipeMat.opacity = on * 0.55;
      const rate = Math.abs(Math.sin(2 * theta)); // how fast energy is crossing
      packets.forEach((o, i) => {
        const f = (Math.max(0, p) * 5 + i / 9) % 1;
        curve.getPointAt(step === 3 ? 1 - f : f, spot);
        o.position.copy(spot);
        o.material.opacity = on * rate * Math.sin(f * Math.PI);
      });

      // the arrow is the amplitude of the state |11⟩: it shrinks to nothing and grows back the other way
      dial.visible = step > 1;
      dial.scale.setScalar(step === 2 ? Math.max(0.01, ramp(p, 0, 0.12)) : 1);
      const amp = Math.cos(theta);
      hands.forEach((h, i) => {
        const size = (i ? -amp : amp) * 0.36;
        h.visible = size > 0.02;
        h.rotation.z = i ? Math.PI : 0;
        h.children[0].scale.y = Math.max(0.01, size - 0.08);
        h.children[1].position.y = Math.max(0.02, size - 0.08);
      });
    },
  };
}
