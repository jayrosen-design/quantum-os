// IBM Quantum System Two, how a Nighthawk chip is built, and how its fixed-frequency transmons compute.
import * as THREE from 'three';
import { loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('ibm-white');
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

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

const roundRect = (path, x, y, w, h, r) => {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  path.lineTo(x + w, y + h - r);
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  path.lineTo(x + r, y + h);
  path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  path.lineTo(x, y + r);
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return path;
};

const extrude = (shape, depth, bevel = 0.012, curveSegments = 5, bevelSegments = 1) => new THREE.ExtrudeGeometry(shape, {
  depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments, curveSegments,
}).translate(0, 0, bevel - depth / 2);

/** Standing slab w×h with rounded-rectangle windows [[x, y, w, h, r], …]; its faces look along ±z. */
const slab = (kit, w, h, depth, m, windows = [], r = 0.04, curves = 5) => {
  const s = roundRect(new THREE.Shape(), -w / 2, -h / 2, w, h, r);
  windows.forEach(([x, y, ww, hh, rr]) => s.holes.push(roundRect(new THREE.Path(), x - ww / 2, y - hh / 2, ww, hh, rr)));
  return kit.mesh(extrude(s, depth, 0.012, curves), m);
};

/** Points evenly spaced round a w×h rectangle, for bolts. */
const around = (w, h, nx, ny) => [
  ...Array.from({ length: nx }, (_, i) => (i / nx - 0.5) * w).flatMap((x) => [[x, h / 2], [-x, -h / 2]]),
  ...Array.from({ length: ny }, (_, i) => (i / ny - 0.5) * h).flatMap((y) => [[w / 2, -y], [-w / 2, y]]),
];

/** Milled aluminium panel: a grid of rounded pockets, like the doors of IBM's cryostats. */
const pocketPanel = (kit, w, h, cols, rows, { depth = 0.1, back = -1 } = {}) => {
  const m = 0.13;
  const g = 0.055;
  const cw = (w - 2 * m - (cols - 1) * g) / cols;
  const ch = (h - 2 * m - (rows - 1) * g) / rows;
  const holes = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) holes.push([-w / 2 + m + cw / 2 + i * (cw + g), -h / 2 + m + ch / 2 + j * (ch + g), cw, ch, 0.05]);
  }
  return kit.group(slab(kit, w, h, depth, 'aluminium', holes, 0.04, 2), kit.at(kit.box(w - 0.04, h - 0.04, 0.03, 'aluminium', 0.01), 0, 0, (back * depth) / 2));
};

/** Hexagonal plate with a flat side towards +z. */
const hexPlate = (kit, r, h, m, holes = [], inner = 0) => {
  const s = new THREE.Shape();
  const k = 0.12;
  for (let i = 0; i < 6; i++) {
    const [a, b, c] = [i - 1, i, i + 1].map((n) => new THREE.Vector2(Math.cos(n * 60 * DEG) * r, Math.sin(n * 60 * DEG) * r));
    const p = b.clone().lerp(a, k);
    const q = b.clone().lerp(c, k);
    if (i) s.lineTo(p.x, p.y); else s.moveTo(p.x, p.y);
    s.quadraticCurveTo(b.x, b.y, q.x, q.y);
  }
  [...(inner ? [[0, 0, inner]] : []), ...holes].forEach(([x, z, hr]) => s.holes.push(new THREE.Path().absarc(x, -z, hr, 0, TAU, true)));
  const mesh = kit.mesh(extrude(s, h, 0.01, 14, 2), m);
  mesh.geometry.rotateX(-Math.PI / 2);
  return mesh;
};

/** Flat flexible cable: a strip of the given width swept along points that lie in a plane of constant x. */
const flexGeometry = (points, x, width, seg = 26) => {
  const c = new THREE.CatmullRomCurve3(points.map(([y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const p = c.getPoint(i / seg);
    pos.push(p.x - width / 2, p.y, p.z, p.x + width / 2, p.y, p.z);
    uv.push(0, i / seg, 1, i / seg);
    if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

const brushed = (kit, stops, { text = null, w = 512, h = 1024, metalness = 0.62, roughness = 0.3 } = {}) => new THREE.MeshStandardMaterial({
  metalness,
  roughness,
  map: kit.texture(w, h, (g) => {
    const l = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, c]) => l.addColorStop(p, c));
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.035;
    for (let i = 0; i < 900; i++) {
      g.fillStyle = i % 2 ? '#fff' : '#000';
      g.fillRect(0, (i * 7919) % h, w, 1);
    }
    g.globalAlpha = 1;
    if (text) text(g, w, h);
  }),
});

const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const MONO = '"SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace';

/** Perforated rack door: brushed frame, with the equipment showing faintly through the mesh. */
const rackDoor = (kit) => brushed(kit, [[0, '#a9afb6'], [0.3, '#7d838b'], [0.62, '#8d939b'], [0.86, '#d5d9de'], [1, '#eef0f2']], {
  w: 640,
  h: 2048,
  metalness: 0.5,
  roughness: 0.36,
  text: (g, w, h) => {
    const [x0, y0, x1, y1] = [w * 0.09, h * 0.03, w * 0.91, h * 0.955];
    const units = g.createLinearGradient(0, y0, 0, y1);
    units.addColorStop(0, '#454a52');
    units.addColorStop(0.6, '#5a6068');
    units.addColorStop(1, '#8b9199');
    g.fillStyle = units;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let k = 0; k < 13; k++) {
      const y = y0 + 40 + k * 142;
      g.fillStyle = k % 4 === 3 ? 'rgba(226,230,235,.36)' : 'rgba(20,23,28,.4)';
      g.fillRect(x0 + 46, y, x1 - x0 - 92, 112);
      g.fillStyle = '#cfe2ff';
      for (let j = 0; j < 7; j++) if ((k * 5 + j * 3) % 4) g.fillRect(x0 + 70 + j * 22, y + 88, 8, 6);
    }
    g.fillStyle = 'rgba(238,241,244,.5)';
    for (let y = y0; y < y1; y += 9) g.fillRect(x0, y, x1 - x0, 3.4);
    for (let x = x0; x < x1; x += 9) g.fillRect(x, y0, 3.4, y1 - y0);
    g.strokeStyle = 'rgba(28,31,36,.55)';
    g.lineWidth = 3;
    g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  },
});

/** Nighthawk's 12 × 10 grid: 120 qubits, 218 couplers and a reset element beside every qubit. */
const drawLattice = (g, w, h, { lines = true } = {}) => {
  const [nx, ny] = [12, 10];
  const pitch = Math.min(w / (nx + 2.6), h / (ny + 0.9));
  const [ox, oy] = [(w - pitch * (nx - 1)) / 2, (h - pitch * (ny - 1)) / 2];
  g.fillStyle = '#8592a8';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#232c3c';
  g.lineCap = 'round';
  if (lines) { // readout and control lines fanning out to the chip edge
    g.lineWidth = pitch * 0.035;
    for (let j = 0; j < ny * 2 - 1; j++) {
      const y = oy + (j / 2) * pitch;
      [[0, ox - pitch * 0.55], [w, w - ox + pitch * 0.55]].forEach(([edge, x]) => {
        const s = Math.sign(edge - x) || -1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + s * pitch * 0.5, y);
        g.lineTo(x + s * pitch * 0.8, h / 2 + (y - h / 2) * 1.03);
        g.lineTo(edge, h / 2 + (y - h / 2) * 1.03);
        g.stroke();
      });
    }
  }
  const couple = (x, y, horizontal) => {
    g.save();
    g.translate(x, y);
    if (!horizontal) g.rotate(Math.PI / 2);
    g.strokeStyle = '#1b2331';
    g.lineWidth = pitch * 0.17;
    g.beginPath(); g.moveTo(-pitch * 0.24, 0); g.lineTo(pitch * 0.24, 0); g.stroke();
    g.strokeStyle = '#d7deea';
    g.lineWidth = pitch * 0.085;
    g.beginPath(); g.moveTo(-pitch * 0.23, 0); g.lineTo(pitch * 0.23, 0); g.stroke();
    g.fillStyle = '#ffd9a0';
    g.fillRect(-pitch * 0.035, -pitch * 0.1, pitch * 0.07, pitch * 0.2);
    g.restore();
  };
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const [x, y] = [ox + i * pitch, oy + j * pitch];
      if (i < nx - 1) couple(x + pitch / 2, y, true);
      if (j < ny - 1) couple(x, y + pitch / 2, false);
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const [x, y] = [ox + i * pitch, oy + j * pitch];
      const u = pitch * 0.205;
      g.fillStyle = '#1b2331';
      g.fillRect(x - u * 1.2, y - u * 1.2, u * 2.4, u * 2.4);
      g.fillStyle = '#f3f6fb'; // the two pads of a floating transmon, joined by its junction
      g.fillRect(x - u, y - u, u * 2, u * 0.82);
      g.fillRect(x - u, y + u * 0.18, u * 2, u * 0.82);
      g.fillStyle = '#ffb45e';
      g.fillRect(x - u * 0.1, y - u * 0.2, u * 0.2, u * 0.4);
      g.strokeStyle = '#1b2331'; // reset element on the diagonal
      g.lineWidth = pitch * 0.09;
      g.beginPath(); g.moveTo(x + u * 1.1, y + u * 1.1); g.lineTo(x + u * 1.9, y + u * 1.9); g.stroke();
      g.fillStyle = '#9fc0ff';
      g.beginPath(); g.arc(x + u * 1.72, y + u * 1.72, pitch * 0.055, 0, TAU); g.fill();
    }
  }
};

const drawBoard = (g, w, h) => {
  g.fillStyle = '#14181a';
  g.fillRect(0, 0, w, h);
  const p = w / 118;
  const [ix, iy] = [w * 0.03, h * 0.15];
  for (let j = 0; j * p * 0.87 < h - 14; j++) {
    for (let i = 0; i < 118; i++) {
      const [x, y] = [(i + (j % 2 ? 0.75 : 0.25)) * p, 9 + j * p * 0.87];
      if (x > ix + p && x < w - ix - p && y > iy && y < h - iy) continue;
      g.fillStyle = (i * 31 + j * 17) % 97 === 0 ? '#2a3033' : '#b9c0c2';
      g.beginPath(); g.arc(x, y, p * 0.27, 0, TAU); g.fill();
    }
  }
  g.fillStyle = '#0b0e0f';
  g.fillRect(ix + p, iy, w - 2 * (ix + p), h - 2 * iy);
};

const drawLid = (g, w, h) => {
  const l = g.createLinearGradient(0, 0, w, h);
  [[0, '#8f9597'], [0.35, '#b9bdbf'], [0.7, '#d2d5d6'], [0.88, '#9da2a4'], [1, '#7f8587']].forEach(([p, c]) => l.addColorStop(p, c));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f7f9fa';
  stamp(g, LOGO, w * 0.04, h * 0.083, h * 0.217);
  g.font = `700 ${h * 0.088}px ${SANS}`;
  g.fillText('Quantum', w * 0.04 + h * 0.247, h * 0.165);
  g.font = `700 ${h * 0.074}px ${MONO}`;
  g.fillText('NIGHTHAWK R2', w * 0.04, h * 0.7);
  g.font = `400 ${h * 0.074}px ${MONO}`;
  g.fillText('120 programmable qubits', w * 0.04, h * 0.805);
  g.fillText('square lattice', w * 0.04, h * 0.91);
};

const metal = (map, metalness = 0.75, roughness = 0.3) => new THREE.MeshStandardMaterial({ map, metalness, roughness });

/** Plane standing up and facing +z, painted with a canvas. */
const decal = (kit, w, h, px, draw, metalness, roughness) => kit.mesh(
  new THREE.PlaneGeometry(w, h), metal(kit.texture(px, Math.round((px * h) / w), draw), metalness, roughness),
);

/** The processor package as separate layers facing +z: gold carrier, board, interposer, qubit chip, lid. */
const nighthawk = (kit) => {
  const bolts = [];
  [-1, 1].forEach((x) => [-1, 1].forEach((y) => bolts.push({ p: [x * 0.56, y * 0.265, 0.035], r: [Math.PI / 2, 0, 0] })));
  const carrier = kit.group(
    slab(kit, 1.22, 0.64, 0.06, 'gold', [], 0.05),
    kit.instances(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 6), 'steel', bolts),
  );
  const board = kit.group(kit.box(1, 0.5, 0.03, 'black', 0.008), kit.at(decal(kit, 0.99, 0.49, 2048, drawBoard, 0.3, 0.45), 0, 0, 0.0162));
  const interposer = kit.group(kit.box(0.84, 0.325, 0.022, 'silicon', 0.004), kit.at(decal(kit, 0.83, 0.315, 1536, (g, w, h) => {
    g.fillStyle = '#39465c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 74; i++) { // wiring runs from the board edge to a bump under every element
      const top = i % 2;
      const x = w * (0.02 + (0.96 * i) / 73);
      const inner = w / 2 + (x - w / 2) * 0.62;
      const depth = h * (0.16 + ((i * 7) % 9) * 0.035);
      g.strokeStyle = ['#e7c48e', '#a9b7cf', '#d99a70'][i % 3];
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(x, top ? 0 : h);
      g.lineTo(x, top ? h * 0.05 : h * 0.95);
      g.lineTo(inner, top ? h * 0.12 : h * 0.88);
      g.lineTo(inner, top ? depth : h - depth);
      g.stroke();
    }
    g.fillStyle = '#eef2f8';
    for (let i = 0; i < 46; i++) for (let j = 0; j < 17; j++) { g.beginPath(); g.arc(w * (0.18 + (0.64 * i) / 45), h * (0.16 + (0.68 * j) / 16), 3.4, 0, TAU); g.fill(); }
  }, 0.7, 0.32), 0, 0, 0.0115));
  const chip = kit.group(kit.box(0.5, 0.325, 0.022, 'silicon', 0.004), kit.at(decal(kit, 0.494, 0.319, 2048, drawLattice, 0.72, 0.3), 0, 0, 0.0115));
  const lid = kit.group(kit.box(0.9, 0.34, 0.03, 'steelBrushed', 0.006), kit.at(decal(kit, 0.89, 0.33, 1600, drawLid, 0.5, 0.34), 0, 0, 0.0155));
  return { carrier, board, interposer, chip, lid };
};

/** One arm of the enclosure: control electronics behind perforated doors. Its length runs along +x. */
const rackArm = (kit, mats, { L, S, H, open, tall }) => {
  const g = new THREE.Group();
  const doors = new THREE.Group();
  const base = 0.2;
  const band = 0.56;
  const dw = (L - 0.12) / 2;
  const dh = H - base - band - 0.05;
  const cy = base + dh / 2;
  g.add(kit.at(kit.box(L - 0.02, band, S, mats.band, 0.015), L / 2, H - band / 2, 0));
  g.add(kit.at(kit.box(L - 0.06, base - 0.03, S - 0.06, mats.foot, 0.01), L / 2, base / 2, 0));
  g.add(kit.at(kit.box(0.06, dh + 0.03, S, mats.end, 0.012), L - 0.03, cy, 0));
  const crown = weld(kit, 'glass', kit.at(kit.box(L, 0.34, 0.02, 'glass', 0), L / 2, H + 0.17, S / 2 - 0.01),
    kit.at(kit.box(L, 0.34, 0.02, 'glass', 0), L / 2, H + 0.17, -S / 2 + 0.01), kit.at(kit.box(0.02, 0.34, S, 'glass', 0), L - 0.01, H + 0.17, 0));
  crown.castShadow = false;
  if (tall) g.add(crown);
  const list = [];
  [0, 1].forEach((k) => [1, -1].forEach((side) => list.push({ p: [0.05 + dw * (k + 0.5) + k * 0.02, cy, side * (S / 2 - 0.02)], s: [dw - 0.015, dh, 0.04], front: side === open })));
  const slabGeo = new THREE.BoxGeometry(1, 1, 1);
  g.add(kit.instances(slabGeo, mats.door, list.filter((d) => !d.front)));
  if (open) {
    doors.add(kit.instances(slabGeo, mats.door, list.filter((d) => d.front)));
    const [plates, dark, leds, knobs] = [[], [], [], []];
    const paths = [];
    [0, 1].forEach((bay) => {
      const x0 = 0.05 + dw * (bay + 0.5) + bay * 0.02;
      for (let row = 0; row < 10; row++) {
        const y = base + 0.3 + row * ((dh - 0.5) / 9);
        const z = open * (S / 2 - 0.29);
        if (row % 5 === 4) { dark.push({ p: [x0, y, z], s: [dw * 0.84, 0.13, 0.1] }); continue; }
        for (let m = 0; m < 9; m++) {
          const x = x0 + ((m - 4) / 9) * dw * 0.84;
          plates.push({ p: [x, y, z], s: [(dw * 0.84) / 9 - 0.008, 0.22, 0.12], c: (m * 3 + row) % 7 === 0 ? 0xaeb6c2 : 0xd9dde3 });
          leds.push({ p: [x, y + 0.085, z + open * 0.062], c: (m + row * 2) % 5 ? 0x6fa4ff : 0xffffff });
          knobs.push({ p: [x, y + 0.02, z + open * 0.07], r: [Math.PI / 2, 0, 0] }, { p: [x, y - 0.045, z + open * 0.07], r: [Math.PI / 2, 0, 0] });
          if ((m + row) % 2) {
            const side = m < 4.5 ? -1 : 1;
            paths.push([[x, y - 0.045, z + open * 0.08], [x + side * 0.02, y - 0.1, z + open * 0.15], [x0 + side * dw * 0.38, y - 0.12, z + open * 0.13], [x0 + side * dw * 0.44, y - 0.02, z]]);
          }
        }
      }
    });
    g.add(kit.at(kit.box(L - 0.08, dh, S - 0.66, 'black', 0.01), L / 2, cy, 0));
    g.add(kit.instances(new THREE.BoxGeometry(1, 1, 1), mats.module, plates), kit.instances(new THREE.BoxGeometry(1, 1, 1), 'darkMetal', dark));
    g.add(kit.instances(new THREE.CylinderGeometry(0.013, 0.013, 0.03, 8), 'brass', knobs));
    const lights = kit.instances(new THREE.BoxGeometry(0.02, 0.01, 0.006), new THREE.MeshBasicMaterial({ color: 0xffffff }), leds);
    lights.castShadow = false;
    g.add(lights, kit.cables(paths, 0.0065, mats.lead, { seg: 10, sides: 5 }));
    const frame = [];
    [0.02, 0.05 + dw + 0.01, L - 0.08].forEach((x) => frame.push(kit.at(kit.box(0.05, dh, 0.06, 'steel', 0.008), x, cy, open * (S / 2 - 0.1))));
    g.add(weld(kit, 'steel', frame));
  }
  g.add(doors);
  return { object: g, doors };
};

/** The cold inside: hexagonal gold plates, three cooling units side by side, and curtains of flat cable. */
const chandelier = (kit) => {
  const flexTex = kit.texture(64, 512, (g, w, h) => {
    g.fillStyle = '#c98452';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7c4527';
    for (let i = 0; i < 8; i++) g.fillRect(4 + i * 7.4, 0, 2.6, h);
  });
  const flexMat = new THREE.MeshStandardMaterial({ map: flexTex, metalness: 0.55, roughness: 0.34, side: THREE.DoubleSide });
  const copper = kit.paint(0xf0b094, { metalness: 0.9, roughness: 0.34 });
  const stages = [ // id, y, radius, metal
    ['k50', 1.02, 1.0, 'aluminium'], ['k4', 0.42, 0.95, 'gold'], ['still', -0.12, 0.88, 'gold'], ['cold', -0.6, 0.8, 'gold'], ['mxc', -1.08, 0.74, 'gold'],
  ];
  const columns = [30, 150, 270].map((a) => [Math.cos(a * DEG) * 0.33, Math.sin(a * DEG) * 0.33]);
  const object = new THREE.Group();
  const out = {};
  stages.forEach(([id, y, r, m], i) => {
    const g = kit.at(new THREE.Group(), 0, y, 0);
    out[id] = g;
    object.add(g);
    const holes = columns.map(([x, z]) => [x, z, 0.15]);
    for (let k = 0; k < 6; k++) holes.push([Math.cos((k * 60 + 30) * DEG) * r * 0.72, Math.sin((k * 60 + 30) * DEG) * r * 0.72, 0.035]);
    for (let k = 0; k < 6; k++) holes.push([Math.cos(k * 60 * DEG) * r * 0.78, Math.sin(k * 60 * DEG) * r * 0.78, 0.055]);
    g.add(hexPlate(kit, r, 0.06, m, holes));
    const bolts = [];
    for (let s = 0; s < 6; s++) {
      const n = (s * 60 + 30) * DEG;
      for (let k = -4; k <= 4; k++) {
        const t = (k / 9) * r;
        bolts.push({ p: [Math.cos(n) * r * 0.835 - Math.sin(n) * t, 0.036, Math.sin(n) * r * 0.835 + Math.cos(n) * t] });
      }
    }
    g.add(kit.instances(new THREE.CylinderGeometry(0.014, 0.014, 0.025, 6), 'steel', bolts));

    const next = stages[i + 1];
    const [gold, steel, cu, flex] = [[], [], [], []];
    const drop = next ? y - next[1] : 0;
    [90, 210, 330].forEach((deg) => { // cable banks on the three open sides
      const turn = new THREE.Group();
      turn.rotation.y = (90 - deg) * DEG;
      const clampZ = r * 0.866 + 0.02;
      turn.add(kit.at(kit.box(r * 0.92, 0.05, 0.05, 'gold', 0.008), 0, 0.02, clampZ));
      gold.push(turn);
      const flaps = new THREE.Group();
      flaps.rotation.y = turn.rotation.y;
      for (let k = 0; k < 4; k++) {
        const f = kit.at(kit.box(r * 0.215, 0.12, 0.014, copper, 0.004), (k - 1.5) * r * 0.23, 0.1, clampZ + 0.02);
        f.rotation.x = 0.42;
        flaps.add(f);
      }
      cu.push(flaps);
      if (!next) return;
      const z1 = next[2] * 0.866 + 0.045;
      const n = 9;
      for (let k = 0; k < n; k++) {
        for (let layer = 0; layer < 2; layer++) {
          const x = (k - (n - 1) / 2) * (r * 0.92 / n) * (1 - layer * 0.06);
          const bow = 0.05 + layer * 0.045 + ((k * 5) % 3) * 0.008;
          const geo = flexGeometry([[0.02, clampZ + 0.028], [-drop * 0.16, clampZ + bow], [-drop * 0.45, clampZ + bow * 0.7], [-drop * 0.7, z1 + bow * 0.95], [-drop * 0.93, z1 + 0.012], [-drop + 0.045, z1 - 0.005]], x, (r * 0.92 / n) * 0.86);
          geo.rotateY(turn.rotation.y);
          flex.push(geo);
        }
      }
    });
    if (next) {
      const f = kit.mesh(kit.mergeGeometries(flex), flexMat);
      g.add(f);
      columns.forEach(([x, z], c) => {
        const a = Math.atan2(z, x);
        [-0.7, 0, 0.7].forEach((da) => steel.push(kit.rod([x + Math.cos(a + da * 2) * 0.13, 0, z + Math.sin(a + da * 2) * 0.13], [x + Math.cos(a + da * 2) * 0.13, -drop, z + Math.sin(a + da * 2) * 0.13], 0.014, 'steel', 10)));
        if (i < 2) { // pulse tubes with copper heat links
          steel.push(kit.at(kit.cylinder(0.06, drop, 'steel', { seg: 24 }), x - 0.045, -drop / 2, z), kit.at(kit.cylinder(0.035, drop, 'steel', { seg: 20 }), x + 0.06, -drop / 2, z));
          cu.push(kit.at(kit.cylinder(0.13, 0.08, copper, { seg: 32 }), x, 0.08, z));
          gold.push(kit.at(kit.cylinder(0.12, 0.1, 'gold', { seg: 32 }), x, -drop + 0.09, z));
        } else { // still, heat exchanger coil
          const pts = Array.from({ length: 70 }, (_, k) => { const t = (k / 70) * TAU * 6; return [x + Math.cos(t) * 0.085, -0.07 - (k / 70) * (drop - 0.16), z + Math.sin(t) * 0.085]; });
          steel.push(kit.tube(pts, 0.013, 'steel', { seg: 150, sides: 6 }));
          if (c === 0 || i === 2) steel.push(kit.at(kit.cylinder(0.05, drop, 'steel', { seg: 20 }), x, -drop / 2, z));
        }
      });
      g.add(weld(kit, 'steel', steel));
    } else {
      gold.push(...columns.map(([x, z]) => kit.at(kit.lathe([[0, 0], [0.15, 0], [0.15, 0.17], [0.1, 0.21], [0, 0.21]], 'gold', 32), x, 0.03, z)));
    }
    g.add(weld(kit, 'gold', gold), weld(kit, copper, cu));
  });
  return { object, stages: out };
};

/** Bright machined aluminium. */
const milled = (kit) => kit.paint(0xf3f5f7, { metalness: 0.62, roughness: 0.36 });

/** Hexagonal vacuum vessel seen with its front door swung open. */
const vessel = (kit) => {
  const g = new THREE.Group();
  const alu = milled(kit);
  const [s, top, bottom] = [1.24, 1.38, -2.06];
  const h = top - bottom;
  const apothem = s * 0.866;
  const place = (o, deg, out = 0) => { // panel facing outwards in direction deg
    o.position.set(Math.cos(deg * DEG) * (apothem + out), (top + bottom) / 2, Math.sin(deg * DEG) * (apothem + out));
    o.rotation.y = (90 - deg) * DEG;
    return o;
  };
  const shell = [210, 270, 330].map((d) => place(pocketPanel(kit, s - 0.05, h - 0.1, 3, 8), d));
  [30, 90, 150].forEach((d) => shell.push(place(slab(kit, s - 0.05, h - 0.1, 0.1, 'aluminium', [[0, 0, s - 0.27, h - 0.42, 0.14]]), d)));
  shell.push(kit.at(hexPlate(kit, s + 0.03, 0.12, 'aluminium', [30, 150, 270].map((a) => [Math.cos(a * DEG) * 0.33, Math.sin(a * DEG) * 0.33, 0.14])), 0, top, 0));
  shell.push(kit.at(hexPlate(kit, s + 0.03, 0.12, 'aluminium'), 0, bottom, 0));
  g.add(weld(kit, alu, shell));
  g.add(kit.instances(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6), 'steel', [30, 90, 150].flatMap((d) => {
    const [c, n] = [Math.cos(d * DEG), Math.sin(d * DEG)];
    return around(s - 0.17, h - 0.32, 5, 14).map(([x, y]) => ({
      p: [c * (apothem + 0.055) + n * x, (top + bottom) / 2 + y, n * (apothem + 0.055) - c * x], r: [Math.PI / 2, 0, -(90 - d) * DEG],
    }));
  })));
  g.add(weld(kit, 'steel', Array.from({ length: 6 }, (_, k) => kit.at(
    kit.cylinder(0.05, h - 0.04, 'steel', { seg: 20 }), Math.cos(k * 60 * DEG) * (s - 0.01), (top + bottom) / 2, Math.sin(k * 60 * DEG) * (s - 0.01),
  ))));

  const heads = [30, 150, 270].flatMap((a) => {
    const [x, z] = [Math.cos(a * DEG) * 0.33, Math.sin(a * DEG) * 0.33];
    return [kit.at(kit.cylinder(0.13, 0.3, 'steel', { seg: 32 }), x, top + 0.16, z), kit.at(kit.box(0.2, 0.18, 0.2, 'steel', 0.02), x, top + 0.38, z)];
  });
  g.add(weld(kit, 'steel', heads));
  g.add(kit.cables([30, 150, 270].flatMap((a) => [0, 1].map((k) => {
    const [cx, cz] = [Math.cos(a * DEG), Math.sin(a * DEG)];
    return [[cx * 0.43, top + 0.36 + k * 0.05, cz * 0.43], [cx * 0.7, top + 0.45, cz * 0.7 + k * 0.1], [cx * 1.0, top + 0.36, cz * 1.0 + k * 0.12], [cx * 1.13, top + 0.08, cz * 1.13 + k * 0.1]];
  })), 0.028, 'darkMetal', { seg: 24, sides: 8 }));

  const leaf = pocketPanel(kit, s - 0.16, h - 0.24, 3, 8, { back: 1 });
  leaf.children.forEach((c) => { c.position.x = (s - 0.16) / 2; });
  const hinge = kit.group(weld(kit, alu, leaf));
  hinge.position.set(-s / 2 + 0.06, (top + bottom) / 2, apothem + 0.07);
  hinge.rotation.y = -128 * DEG;
  return { shell: g, leaf: hinge };
};

/** IBM's rectangular modular cryostats, two joined in a row, with l-couplers crossing between them. */
const modularPair = (kit) => {
  const [w, h, d] = [2.3, 4.1, 1.7];
  const copper = kit.paint(0xf0b094, { metalness: 0.9, roughness: 0.34 });
  const [shell, gold, cu, steel] = [[], [], [], []];
  [-1, 1].forEach((side) => {
    const x = side * (w / 2 + 0.01);
    const px = side * (w / 2 - 0.3);
    shell.push(kit.at(slab(kit, w, h, 0.16, 'aluminium', [[0, 0.02, w - 0.3, h - 0.44, 0.34]]), x, 0, d / 2));
    shell.push(kit.at(pocketPanel(kit, w - 0.1, h - 0.1, 5, 8), x, 0, -d / 2));
    shell.push(kit.at(kit.box(w, 0.12, d, 'aluminium', 0.02), x, h / 2 - 0.06, 0), kit.at(kit.box(w, 0.12, d, 'aluminium', 0.02), x, -h / 2 + 0.06, 0));
    const wall = pocketPanel(kit, d - 0.1, h - 0.1, 3, 8);
    wall.rotation.y = side * Math.PI / 2;
    shell.push(kit.at(wall, side * (w - 0.02), 0, 0));
    const leaf = pocketPanel(kit, w - 0.5, h - 0.5, 3, 5, { back: 1 });
    leaf.children.forEach((c) => { c.position.x = -side * (w - 0.5) / 2; });
    leaf.rotation.y = side * 122 * DEG;
    shell.push(kit.at(leaf, side * (w - 0.2), 0.05, d / 2 + 0.14));
    [0.95, 0.42, -0.14, -0.55, -0.95].forEach((y, i) => {
      const pw = [1.36, 1.3, 1.24, 0.98, 0.9][i];
      gold.push(kit.at(kit.box(pw, 0.05, 0.9, 'gold', 0.012), x, y, 0));
      if (i < 3) {
        gold.push(kit.at(kit.box(pw + 0.08, 0.1, 0.04, 'gold', 0.01), x, y - 0.02, 0.5));
        for (let k = 0; k < 4; k++) {
          const f = kit.at(kit.box(0.3, 0.2, 0.014, copper, 0.004), x + (k - 1.5) * 0.325, y + 0.16, 0.55);
          f.rotation.x = 0.4;
          cu.push(f);
        }
      }
    });
    [-0.24, 0, 0.24].forEach((dx, k) => {
      steel.push(kit.at(kit.cylinder(0.045, 1.9, 'steel', { seg: 20 }), x + dx, 0, 0.1 - (k % 2) * 0.24));
      gold.push(kit.at(kit.cylinder(0.075, 0.2, 'gold', { seg: 24 }), x + dx, -0.8, 0.1 - (k % 2) * 0.24));
      steel.push(kit.at(kit.cylinder(0.1, 0.55, 'darkMetal', { seg: 28 }), x + dx * 1.4, 1.35, 0));
    });
    gold.push(kit.at(slab(kit, 0.86, 0.5, 0.05, 'gold', [], 0.04), px, -1.3, 0.2));
    [-0.3, 0.3].forEach((dx) => gold.push(kit.at(kit.box(0.05, 0.3, 0.05, 'gold', 0.01), px + dx, -1.05, 0.2)));
  });
  const g = kit.group(weld(kit, milled(kit), shell), weld(kit, 'gold', gold), weld(kit, copper, cu), weld(kit, 'steel', steel));
  const lidMat = metal(kit.texture(1024, 512, (c, cw, ch) => { c.fillStyle = '#14181a'; c.fillRect(0, 0, cw, ch); drawLid(c, cw, ch); }), 0.45, 0.35);
  g.add(kit.instances(new THREE.PlaneGeometry(0.66, 0.32), lidMat, [-1, 1].map((k) => ({ p: [k * (w / 2 - 0.3), -1.3, 0.232] }))));
  g.add(kit.cables([0, 1, 2, 3].map((k) => { // four links, as in the 2026 demonstration
    const y = -1.18 - k * 0.075;
    return [[-0.46, y, 0.24], [-0.38, y, 0.42], [-0.2, y - 0.02, 0.5], [0, y - 0.03, 0.52], [0.2, y - 0.02, 0.5], [0.38, y, 0.42], [0.46, y, 0.24]];
  }), 0.02, 'steel', { seg: 40, sides: 8 }));
  return g;
};

export function buildMachine(kit) {
  const [S, L, H, floor] = [1.46, 1.72, 4.25, -2.22];
  const apothem = S * 0.866;
  const mats = {
    band: brushed(kit, [[0, '#cfd4da'], [0.42, '#f1f3f5'], [0.6, '#a5abb2'], [1, '#5d636b']], { h: 256, metalness: 0.7, roughness: 0.22 }),
    foot: brushed(kit, [[0, '#c9ced4'], [1, '#eceef1']], { h: 128 }),
    end: brushed(kit, [[0, '#cdd2d8'], [0.2, '#a3aab2'], [0.55, '#8d949d'], [0.8, '#bfc5cb'], [1, '#eef0f2']], { roughness: 0.2, metalness: 0.7 }),
    door: rackDoor(kit),
    module: kit.paint(0xffffff, { metalness: 0.5, roughness: 0.4 }),
    lead: kit.paint(0x2c5fd0, { roughness: 0.45 }),
  };
  const arms = [[-30, 0], [-150, -1], [90, 0]].map(([deg, open]) => {
    const arm = rackArm(kit, mats, { L, S, H, open, tall: deg !== 90 });
    arm.object.rotation.y = deg * DEG;
    const [cx, cz] = [Math.cos(deg * DEG), -Math.sin(deg * DEG)];
    const holder = kit.at(kit.group(arm.object), cx * (apothem + 0.03), floor, cz * (apothem + 0.03));
    return { holder, dir: [cx, cz], doors: arm.doors };
  });

  const doorMat = brushed(kit, [[0, '#a4aab2'], [0.12, '#7a818a'], [0.42, '#4b525b'], [0.62, '#596069'], [0.8, '#8a9099'], [0.9, '#d4d8dd'], [1, '#f2f4f5']], {
    w: 1024,
    h: 2360,
    metalness: 0.66,
    roughness: 0.2,
    text: (g) => {
      g.fillStyle = 'rgba(255,255,255,.95)';
      stamp(g, LOGO, 62, 70, 330);
      g.font = `700 62px ${SANS}`;
      g.fillText('Quantum', 62, 290);
      g.font = `400 50px ${SANS}`;
      g.fillText('System Two', 62, 358);
    },
  });
  const mirror = (deg, material) => {
    const g = kit.group(
      kit.at(kit.box(S - 0.05, H - 0.81, 0.05, material, 0.01), 0, 0.2 + (H - 0.81) / 2, 0),
      kit.at(kit.box(S - 0.05, 0.56, 0.05, mats.band, 0.012), 0, H - 0.28, 0),
      kit.at(kit.box(S - 0.05, 0.17, 0.05, mats.foot, 0.01), 0, 0.085, 0),
    );
    g.position.set(Math.cos(deg * DEG) * apothem, floor, Math.sin(deg * DEG) * apothem);
    g.rotation.y = (90 - deg) * DEG;
    return g;
  };
  const door = mirror(90, doorMat);
  door.add(weld(kit, 'darkMetal', [-1, 1].map((k) => kit.at(kit.box(0.12, H - 0.02, 0.1, 'darkMetal', 0.01), k * (S / 2 + 0.035), H / 2, -0.04))));
  const sides = kit.group(mirror(210, mats.end), mirror(330, mats.end));

  const cryo = vessel(kit);
  const cold = chandelier(kit);
  const qpu = nighthawk(kit);
  const payload = kit.at(new THREE.Group(), 0, -0.5, 0.56);
  payload.add(
    qpu.carrier, kit.at(qpu.board, 0, 0, 0.05), kit.at(qpu.interposer, 0, 0, 0.078), kit.at(qpu.chip, 0, 0, 0.101), kit.at(qpu.lid, 0, 0, 0.13),
    weld(kit, 'gold', [-0.42, 0.42].map((x) => kit.at(kit.box(0.07, 0.36, 0.05, 'gold', 0.01), x, 0.42, -0.03))),
  );
  cold.stages.mxc.add(payload);
  const twin = (o, x, y, z) => [210, 330].map((deg) => { // two more processors on the other sides
    const c = kit.group(kit.at(o.clone(), x, y, z));
    c.position.set(Math.cos(deg * DEG) * 0.5, -0.46, Math.sin(deg * DEG) * 0.5);
    c.rotation.y = (90 - deg) * DEG;
    return c;
  });
  const strap = kit.box(0.07, 0.34, 0.05, 'gold', 0.01);
  cold.stages.mxc.add(
    weld(kit, 'gold', twin(slab(kit, 1.0, 0.54, 0.05, 'gold', [], 0.05), 0, 0, 0), twin(strap, 0.36, 0.36, -0.03), twin(strap, -0.36, 0.36, -0.03)),
    weld(kit, 'black', twin(kit.box(0.82, 0.42, 0.03, 'black', 0.008), 0, 0, 0.04)),
    weld(kit, 'steelBrushed', twin(kit.box(0.72, 0.28, 0.03, 'steelBrushed', 0.006), 0, 0, 0.065)),
  );

  const future = modularPair(kit);
  future.position.y = 0.1;
  const plinth = kit.at(hexPlate(kit, 3.55, 0.08, 'white'), 0, floor - 0.05, 0);
  plinth.castShadow = false;
  const shade = kit.at(kit.floorShadow(4.6, 0.3), 0, floor - 0.1, 0);

  const cover = ['door', 'racks', 'armR', 'armB', 'sides', 'rackDoors'];
  const all = [...cover, 'plinth'];
  const sealed = ['k50', 'flex', 'still', 'cold', 'mxc', 'processor', 'chip', 'interposer']; // inside the closed vessel
  // parts that wait out of sight: which chapters may show them, so nothing flies past while the page opens
  const waiting = [[future, ['chip', 'future']], [cryo.leaf, ['racks', 'vessel', 'flex']]];
  return {
    object: kit.group(...arms.map((a) => a.holder), door, sides, cryo.shell, cryo.leaf, cold.object, future, plinth, shade),
    parts: {
      door: { object: door, explode: [0, 0, 1.4], anchor: [0.72, 2.6, 0.03] },
      racks: { object: arms[1].holder, explode: [arms[1].dir[0] * 0.55, 0, arms[1].dir[1] * 0.55], anchor: [-0.41, 2.62, 1.08] },
      armR: { object: arms[0].holder, explode: [arms[0].dir[0] * 0.55, 0, arms[0].dir[1] * 0.55] },
      armB: { object: arms[2].holder, explode: [0, 0, -0.55] },
      rackDoors: { object: arms[1].doors, explode: [0, 0, 0] },
      sides: { object: sides, explode: [0, 0, -0.55] },
      leaf: { object: cryo.leaf, explode: [0, 0, 0] },
      vessel: { object: cryo.shell, explode: [0, 0, 0], anchor: [0.62, 0.9, 1.1] },
      flex: { object: cold.stages.k4, explode: [0, 0.18, 0], anchor: [0.3, -0.24, 0.96] },
      k50: { object: cold.stages.k50, explode: [0, 0.36, 0] },
      still: { object: cold.stages.still, explode: [0, 0, 0] },
      cold: { object: cold.stages.cold, explode: [0, -0.18, 0] },
      mxc: { object: cold.stages.mxc, explode: [0, -0.36, 0] },
      processor: { object: qpu.lid, explode: [0, 0.44, 0.2], anchor: [0.44, 0.1, 0.02] },
      chip: { object: qpu.chip, explode: [0, 0, 0.34], anchor: [0.2, 0.1, 0.02] },
      interposer: { object: qpu.interposer, explode: [0, -0.08, 0.14] },
      future: { object: future, explode: [0, 0, 0], anchor: [0, -1.2, 0.95] },
      plinth: { object: plinth, explode: [0, 0, 0] },
      shade: { object: shade, explode: [0, 0, 0] },
    },
    shots: {
      hero: { pos: [-1.46, 0.9, 18.7], look: [-1.46, -0.2, 0], hide: ['future', 'leaf'], sealed },
      door: { pos: [-4.4, 0.9, 11.6], look: [-0.45, -0.05, 0.3], explode: 0, hide: ['future', 'leaf'], sealed },
      racks: { pos: [1.8, 0.5, 8.0], look: [-1.5, -0.12, 0.95], hide: ['future', 'leaf', 'door', 'rackDoors', 'armR'] },
      vessel: { pos: [2.6, 1.0, 9.8], look: [-0.35, -0.12, 0], explode: 0, hide: ['future', ...cover] },
      flex: { pos: [1.9, 0.55, 5.0], look: [0.05, -0.12, 0], explode: 0, hide: ['future', 'vessel', 'leaf', ...cover] },
      processor: { pos: [-0.62, -1.3, 3.95], look: [-0.02, -1.5, 0.6], explode: 0, hide: ['future', 'vessel', 'leaf', ...all] },
      chip: { pos: [-0.75, -1.4, 3.75], look: [-0.06, -1.88, 0.95], hide: ['future', 'vessel', 'leaf', 'processor', ...all] },
      future: { pos: [-1.9, 1.0, 14.6], look: [-0.15, 0, 0], explode: 0, hide: ['vessel', 'leaf', 'k50', 'flex', 'still', 'cold', 'mxc', ...all] },
    },
    update({ chapter }) {
      waiting.forEach(([o, when]) => { if (!when.includes(chapter)) o.visible = false; });
    },
  };
}


// ---- How it is made -------------------------------------------------------------------------------------------------

/** Repeatable random number from 0 to 1. */
const chance = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

const DIES = []; // positions of the chips on the wafer, in the order the scanner visits them
for (let j = -3; j <= 3; j++) {
  const row = [];
  for (let i = -2; i <= 2; i++) if (Math.hypot(Math.abs(i * 0.56) + 0.24, Math.abs(j * 0.4) + 0.17) < 1.5) row.push([i * 0.56, j * 0.4]);
  DIES.push(...(j % 2 ? row.reverse() : row));
}

const waferScene = (kit) => {
  const wafer = new THREE.Group();
  const disc = kit.lathe([[0, -0.03], [1.57, -0.03], [1.6, -0.01], [1.6, 0.01], [1.57, 0.03], [0, 0.03]], 'silicon', 128);
  const film = kit.lathe([[0, 0], [1.56, 0], [1.56, 0.012], [0, 0.012]], kit.paint(0xaab4c8, { metalness: 0.95, roughness: 0.2 }), 128);
  film.position.y = 0.032;
  const dies = kit.instances(new THREE.PlaneGeometry(0.52, 0.36).rotateX(-Math.PI / 2), metal(kit.texture(768, 532, (g, w, h) => {
    drawLattice(g, w, h);
    g.strokeStyle = '#e8edf6';
    g.lineWidth = 8;
    g.strokeRect(4, 4, w - 8, h - 8);
  }), 0.8, 0.26), DIES.map(([x, z]) => ({ p: [x, 0.047, z] })));
  dies.castShadow = false;
  wafer.add(disc, film, dies);

  const rack = new THREE.Group(); // carrier with the rest of the batch
  const slots = Array.from({ length: 9 }, (_, i) => ({ p: [0, 0.16 + i * 0.17, 0] }));
  rack.add(kit.instances(new THREE.CylinderGeometry(1.6, 1.6, 0.05, 96), 'silicon', slots));
  rack.add(weld(kit, 'white', [-1, 1].flatMap((z) => [
    kit.at(kit.box(1.7, 1.9, 0.08, 'white', 0.03), 0, 0.85, z * 1.68),
    ...slots.map(({ p }) => kit.at(kit.box(1.5, 0.05, 0.16, 'white', 0.01), 0, p[1] - 0.055, z * 1.58)),
  ]), kit.at(kit.box(1.9, 0.09, 3.45, 'white', 0.03), 0, -0.12, 0), kit.at(kit.box(1.9, 0.09, 3.45, 'white', 0.03), 0, 1.83, 0)));

  const scanner = kit.group(
    kit.lathe([[0.3, 0], [0.44, 0.12], [0.62, 0.3], [0.62, 0.95], [0.5, 1.02], [0.5, 1.4], [0.68, 1.46], [0.68, 1.62], [0, 1.62]], 'white', 64),
    kit.at(kit.torus(0.625, 0.022, 'steel'), 0, 0.42, 0), kit.at(kit.torus(0.625, 0.022, 'steel'), 0, 0.84, 0),
    kit.at(kit.cylinder(0.29, 0.03, 'glass'), 0, 0.0, 0),
  );
  const mask = kit.group(kit.box(1.5, 0.05, 1.1, 'glass', 0.02), kit.at(kit.mesh(new THREE.PlaneGeometry(1.1, 0.77).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: kit.texture(512, 358, (g, w, h) => { g.fillStyle = '#29344a'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 12; i++) for (let j = 0; j < 10; j++) g.fillRect(50 + i * 36, 22 + j * 32, 18, 18); }),
    transparent: true, side: THREE.DoubleSide,
  })), 0, 0.03, 0));
  mask.position.y = 2.0;
  scanner.add(mask);
  const light = kit.beam([0, 0, 0], [0, 1, 0], { color: 0x4f6dff, r: 0.2, k: 1 });
  const flash = kit.at(kit.glow(0x4f6dff, 1.1, 0.8), 0, 0.1, 0);
  const object = kit.group(wafer, rack, scanner, light, flash);
  return {
    object,
    update(step, q) {
      const out = step ? 1 : kit.ramp(q, 0.08, 0.5);
      const back = step ? 1 : kit.ramp(q, 0.55, 0.92);
      const p = step ? q : 0;
      const exposing = kit.clamp((p - 0.3) / 0.52);
      const f = exposing * (DIES.length - 1);
      const at = Math.min(DIES.length - 2, Math.floor(f));
      const move = kit.ramp(f - at, 0.55, 1);
      const on = kit.ramp(p, 0.26, 0.3) * (1 - kit.ramp(p, 0.82, 0.87));
      const x = kit.lerp(DIES[at][0], DIES[at + 1][0], move);
      const z = kit.lerp(DIES[at][1], DIES[at + 1][1], move);
      wafer.position.set(kit.lerp(kit.lerp(-1.2, 0.75, out), 0, back) - x * on, kit.lerp(0.33, 0, out) + Math.sin(out * Math.PI) * 0.25, -z * on);
      wafer.rotation.set(0.0, (1 - out) * -1.2, Math.sin(out * Math.PI) * -0.12);
      rack.position.set(-1.2 - kit.ramp(q, 0.5, 0.96) * 5.6, 0, 0);
      rack.visible = !step && q < 0.98;
      film.visible = step === 1 && p > 0.005;
      film.scale.set(Math.max(0.01, kit.ramp(p, 0, 0.24)), 1, Math.max(0.01, kit.ramp(p, 0, 0.24)));
      dies.visible = p > 0.3;
      dies.count = Math.max(1, Math.min(DIES.length, p > 0.83 ? DIES.length : at + 1));
      scanner.position.y = kit.lerp(4.4, 0.62, kit.ramp(p, 0.12, 0.28)) + kit.ramp(p, 0.86, 1) * 4;
      scanner.visible = step === 1 && p > 0.05 && p < 0.99;
      const pulse = on * (1 - kit.ramp(f - at, 0.5, 0.62));
      light.set([0, 0.05, 0], [0, 0.62, 0]).intensity(pulse * 1.1);
      flash.material.opacity = pulse * 0.75;
    },
  };
};

const junctionScene = (kit) => {
  const pad = kit.paint(0xb9c2d4, { metalness: 0.95, roughness: 0.22 });
  const alu = kit.paint(0xf1f2f4, { metalness: 0.85, roughness: 0.3 });
  const tile = kit.at(kit.box(4.6, 0.3, 2.9, 'silicon', 0.03), 0, -0.15, 0);
  const pads = weld(kit, pad, kit.at(kit.box(1.35, 0.09, 1.9, pad, 0.02), -1.45, 0.045, 0), kit.at(kit.box(1.35, 0.09, 1.9, pad, 0.02), 1.45, 0.045, 0),
    kit.at(kit.box(0.92, 0.09, 0.26, pad, 0.02), 0.42, 0.045, 0.82));
  /** Flat strip that steps up and over whatever it crosses. profile: [[distance, height], …] */
  const strip = (profile, width, t) => {
    const s = new THREE.Shape(profile.map(([d, y]) => new THREE.Vector2(d, y)).concat([...profile].reverse().map(([d, y]) => new THREE.Vector2(d, y + t))));
    return kit.mesh(new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).translate(0, 0, -width / 2), alu);
  };
  const lower = strip([[0, 0.1], [0.26, 0.1], [0.32, 0.015], [1.5, 0.015]], 0.24, 0.075); // starts on the left pad, runs along x
  lower.position.x = -1.06;
  const upperShape = strip([[0, 0.1], [0.24, 0.1], [0.3, 0.015], [0.6, 0.015], [0.69, 0.12], [1.01, 0.12], [1.1, 0.015], [1.3, 0.015]], 0.24, 0.075);
  upperShape.rotation.y = Math.PI / 2; // runs along −z, over the first strip
  const upper = kit.at(kit.group(upperShape), 0.14, 0, 0.86);
  const skin = kit.at(kit.box(1.18, 0.02, 0.3, kit.paint(0x4d8dff, { opacity: 0.8, emissive: 0.35, roughness: 0.2 }), 0.008), -0.15, 0.104, 0);
  skin.castShadow = false;
  const n = 46;
  const gas = kit.instances(new THREE.SphereGeometry(0.038, 12, 8), kit.paint(0xff6b5b, { roughness: 0.35 }), Array.from({ length: n * 2 }, () => ({ p: [0, 0, 0] })));
  const m = new THREE.Matrix4();
  const pairs = [0, 1].map(() => kit.glow(0x2f6bff, 0.42, 0));
  const object = kit.group(tile, pads, lower, upper, skin, gas, ...pairs);
  return {
    object,
    update(p, t) {
      const a = kit.ramp(p, 0.06, 0.3);
      const b = kit.ramp(p, 0.62, 0.86);
      lower.scale.x = Math.max(0.01, a);
      lower.visible = a > 0.01;
      upper.scale.z = Math.max(0.01, b);
      upper.visible = b > 0.01;
      const oxide = kit.ramp(p, 0.34, 0.58);
      skin.visible = oxide > 0.01;
      skin.material.opacity = oxide * 0.8;
      const breath = kit.ramp(p, 0.28, 0.36) * (1 - kit.ramp(p, 0.52, 0.62));
      gas.visible = breath > 0.01;
      for (let i = 0; i < n; i++) { // oxygen molecules drifting down on to the metal
        const u = chance(i, 1);
        const fall = (p * 5 + chance(i, 2)) % 1;
        const [x, y, z] = [-0.15 + (u - 0.5) * 1.9, 0.14 + (1 - fall) * 1.5, (chance(i, 3) - 0.5) * 1.1];
        const spin = i + p * 9;
        const k = breath * Math.min(1, (1 - fall) * 4);
        m.makeScale(k, k, k).setPosition(x + Math.cos(spin) * 0.03, y + Math.sin(spin) * 0.02, z);
        gas.setMatrixAt(i * 2, m);
        m.makeScale(k, k, k).setPosition(x - Math.cos(spin) * 0.03, y - Math.sin(spin) * 0.02, z);
        gas.setMatrixAt(i * 2 + 1, m);
      }
      gas.instanceMatrix.needsUpdate = true;
      pairs.forEach((g, i) => { // charge crossing the finished junction
        const u = (t * 0.35 + i * 0.5) % 1;
        const x = u < 0.6 ? kit.lerp(-1.3, 0.14, u / 0.6) : 0.14;
        g.position.set(x, u < 0.6 ? 0.16 : 0.27, u < 0.6 ? 0 : kit.lerp(0, 0.85, (u - 0.6) / 0.4));
        g.material.opacity = kit.ramp(p, 0.88, 0.98) * Math.sin(u * Math.PI) * 0.9;
      });
    },
  };
};

const wiringScene = (kit) => {
  const [W, D] = [4.2, 2.5];
  const base = kit.group(kit.box(W, 0.42, D, 'silicon', 0.02));
  const viaMat = kit.paint(0xf0b27c, { metalness: 0.95, roughness: 0.28 });
  const tones = [0xe9c58a, 0xc3ccdb, 0xe39a74].map((c) => kit.paint(c, { metalness: 0.95, roughness: 0.26 }));
  const level = (k) => 0.42 / 2 + 0.17 + k * 0.32;
  const layers = [0, 1, 2].map((k) => {
    const traces = [];
    const vias = [];
    const along = k % 2 === 0;
    for (let i = 0; i < 11; i++) {
      const off = (i / 10 - 0.5) * (along ? D : W) * 0.86;
      const length = (along ? W : D) * (0.42 + 0.5 * (((i * 7 + k * 3) % 6) / 6));
      const shift = (((i * 5 + k) % 5) / 5 - 0.4) * ((along ? W : D) * 0.94 - length);
      traces.push(kit.at(along ? kit.box(length, 0.05, 0.075, tones[k], 0.01) : kit.box(0.075, 0.05, length, tones[k], 0.01), along ? shift : off, 0, along ? off : shift));
      const ends = along ? [[shift - length / 2 + 0.05, off], [shift + length / 2 - 0.05, off]] : [[off, shift - length / 2 + 0.05], [off, shift + length / 2 - 0.05]];
      ends.forEach(([x, z]) => vias.push(kit.at(kit.cylinder(0.045, 0.32, viaMat, { seg: 14 }), x, -0.16, z)));
    }
    const film = kit.at(kit.box(W, 0.3, D, 'oxide', 0.01), 0, -0.14, 0);
    film.castShadow = false;
    film.receiveShadow = false;
    return kit.group(film, weld(kit, tones[k], traces), weld(kit, viaMat, vias));
  });
  const through = kit.instances(new THREE.CylinderGeometry(0.05, 0.05, 0.44, 14), viaMat, Array.from({ length: 48 }, (_, i) => ({ p: [((i % 12) / 11 - 0.5) * W * 0.88, 0, (Math.floor(i / 12) / 3 - 0.5) * D * 0.86] })));
  const caps = kit.instances(new THREE.SphereGeometry(0.075, 18, 12), 'steel', Array.from({ length: 48 }, (_, i) => ({ p: [((i % 12) / 11 - 0.5) * W * 0.88, 0, (Math.floor(i / 12) / 3 - 0.5) * D * 0.86] })));
  const sparks = Array.from({ length: 5 }, () => kit.glow(0x2f6bff, 0.4, 0));
  const object = kit.group(base, through, ...layers, caps, ...sparks);
  return {
    object,
    update(p, t) {
      layers.forEach((l, k) => {
        const land = kit.ramp(p, 0.06 + k * 0.23, 0.27 + k * 0.23);
        l.visible = land > 0.002;
        l.position.y = level(k) + (1 - land) * 1.7;
      });
      const c = kit.ramp(p, 0.76, 0.9);
      caps.position.y = level(2) + 0.09 + (1 - c) * 0.8;
      caps.visible = c > 0.01;
      sparks.forEach((g, i) => { // signals going up through the layers
        const u = (t * 0.4 + i * 0.2) % 1;
        const x = (((i * 5) % 11) / 10 - 0.5) * W * 0.8;
        g.position.set(x + kit.ramp(u, 0.3, 0.7) * 0.5, kit.lerp(-0.2, level(2) + 0.15, kit.ramp(u, 0, 0.3) * 0.45 + kit.ramp(u, 0.7, 1) * 0.55), D / 2 + 0.03);
        g.material.opacity = kit.ramp(p, 0.88, 0.97) * Math.sin(u * Math.PI) * 0.95;
      });
    },
  };
};

const stackScene = (kit) => {
  const qpu = nighthawk(kit);
  const holder = new THREE.Group(); // package faces +z here; the group is tipped back so it lies flat on the bench
  const bumps = kit.instances(new THREE.SphereGeometry(0.0062, 10, 8), 'steel', Array.from({ length: 23 * 15 }, (_, i) => ({ p: [((i % 23) / 22 - 0.5) * 0.45, (Math.floor(i / 23) / 14 - 0.5) * 0.28, 0.019], s: [1, 1, 1.25] })));
  const flip = kit.group(qpu.chip);
  const base = kit.group(qpu.interposer, bumps);
  holder.add(qpu.carrier, qpu.board, base, flip, qpu.lid);
  holder.scale.setScalar(3.6);
  const plateTop = kit.group(kit.at(hexPlate(kit, 1.7, 0.12, 'gold', Array.from({ length: 6 }, (_, k) => [Math.cos(k * 60 * DEG) * 1.2, Math.sin(k * 60 * DEG) * 1.2, 0.12])), 0, 0, 0),
    weld(kit, 'gold', [-1.5, 1.5].map((x) => kit.at(kit.box(0.24, 0.9, 0.18, 'gold', 0.03), x, -0.45, 0))));
  const glow = kit.at(kit.glow(0x2f6bff, 0.5, 0), 0, 0, 0);
  holder.add(glow);
  const object = kit.group(holder, plateTop);
  return {
    object,
    update(step, p) {
      const bond = step === 4 ? p : 1;
      const pack = step === 5 ? p : 0;
      const turn = kit.ramp(bond, 0.18, 0.55);
      const press = kit.ramp(bond, 0.58, 0.82);
      const packing = step === 5;
      [qpu.carrier, qpu.board, qpu.lid].forEach((o) => { o.visible = packing; });
      flip.rotation.x = Math.PI * turn;
      flip.position.set(0, 0, kit.lerp(0.26 + Math.sin(turn * Math.PI) * 0.06, 0.0365, press));
      const settle = kit.ramp(pack, 0.02, 0.22);
      qpu.carrier.position.z = kit.lerp(-0.5, -0.082, settle);
      qpu.board.position.z = kit.lerp(-0.3, -0.03, settle);
      qpu.lid.position.z = kit.lerp(0.75, 0.068, kit.ramp(pack, 0.24, 0.46));
      const rise = kit.ramp(pack, 0.5, 0.82);
      holder.rotation.x = -Math.PI / 2 * (1 - rise);
      holder.position.y = rise * -0.35;
      plateTop.visible = pack > 0.5;
      plateTop.position.set(0, 1.6 + (1 - kit.ramp(pack, 0.55, 0.9)) * 2.6, -0.28);
      bumps.visible = true;
      glow.material.opacity = Math.sin(kit.clamp((bond - 0.8) / 0.2) * Math.PI) * 0.8 * (packing ? 0 : 1);
      glow.position.set(0.1, -0.165, 0.02);
    },
  };
};

/** How a Nighthawk chip is made: wafer, exposure, junction, wiring, bonding, package. */
export function buildProcess(kit) {
  const wafer = waferScene(kit);
  const junction = junctionScene(kit);
  const wiring = wiringScene(kit);
  const stack = stackScene(kit);
  const shade = kit.at(kit.floorShadow(3.4, 0.26), 0, -0.75, 0);
  const grow = (o, on, k) => {
    o.visible = on;
    o.scale.setScalar(kit.lerp(0.72, 1, kit.ramp(k, 0, 0.1)));
  };
  return {
    object: kit.group(wafer.object, junction.object, wiring.object, stack.object, shade),
    camera: { pos: [0, 3.4, 5.6], look: [0, 0.1, 0] },
    shots: [
      { pos: [0.6, 3.3, 8.0], look: [-0.1, 0.4, 0] },
      { pos: [0.4, 3.5, 5.7], look: [0, 0.35, 0] },
      { pos: [-1.3, 2.6, 4.2], look: [0, 0.05, 0.1] },
      { pos: [2.2, 2.1, 5.4], look: [0, 0.35, 0] },
      { pos: [0.9, 2.1, 4.0], look: [0, 0.25, 0] },
      { pos: [0, 1.1, 7.2], look: [0, 0.15, 0] },
    ],
    update({ step, p, s, t }) {
      grow(wafer.object, step < 2, s);
      grow(junction.object, step === 2, p);
      grow(wiring.object, step === 3, p);
      grow(stack.object, step > 3, s - 4);
      shade.position.y = [-0.22, -0.22, -0.36, -0.36, -0.5, -0.5 - kit.ramp(p, 0.4, 0.7) * 1.1][step];
      if (step < 2) wafer.update(step, p);
      if (step === 2) junction.update(p, t);
      if (step === 3) wiring.update(p, t);
      if (step > 3) stack.update(step, p);
    },
  };
}

// ---- How it computes -------------------------------------------------------------------------------------------------

const ZERO = 0x5b8cff;
const ONE = 0xe8663d;
const QX = 1.8; // each qubit sits at x = ±QX
const TOP = 0.09;

/** Short burst of microwaves: beads on a line under a bell curve. set(from, to, u) puts the burst at fraction u. */
const burst = (kit, color, n = 220) => {
  const object = kit.instances(new THREE.SphereGeometry(0.02, 6, 5), kit.paint(color, { emissive: 0.9 }), Array.from({ length: n }, () => ({ p: [0, 0, 0] })));
  object.castShadow = false;
  object.frustumCulled = false;
  const m = new THREE.Matrix4();
  return {
    object,
    set(from, to, u, { width = 0.24, waves = 6, amp = 0.17, k = 1 } = {}) {
      object.visible = k > 0.01 && u > -0.3 && u < 1.3;
      if (!object.visible) return;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const env = Math.exp(-(((f - u) / width) ** 2)) * k;
        const size = Math.max(0.0001, Math.min(1, env * 1.7));
        m.makeScale(size, size, size).setPosition(
          kit.lerp(from[0], to[0], f), kit.lerp(from[1], to[1], f) + amp * env * Math.sin((f - u) * TAU * waves), kit.lerp(from[2], to[2], f),
        );
        object.setMatrixAt(i, m);
      }
      object.instanceMatrix.needsUpdate = true;
    },
    color(hex) { object.material.color.setHex(hex); object.material.emissive.setHex(hex); },
  };
};

/** Two transmons, the coupler between them, their drive and flux lines, reset elements and readout resonators. */
const processorTile = (kit) => {
  const g = new THREE.Group();
  const film = kit.paint(0x6f86b4, { metalness: 0.85, roughness: 0.36 });
  const metalPad = kit.paint(0xdfe6f5, { metalness: 0.9, roughness: 0.25 });
  const amber = kit.paint(0xe3b27a, { metalness: 0.9, roughness: 0.28 });
  g.add(kit.at(kit.box(6.7, 0.22, 4.2, 'silicon', 0.03), 0, -0.13, 0));
  const windows = [[0, 0, 5.1, 1.24, 0.12], [0, -1.2, 0.34, 0.9, 0.06]];
  [-1, 1].forEach((k) => windows.push([k * QX, 1.28, 1.7, 1.0, 0.1], [k * 2.98, 0, 0.62, 0.22, 0.05], [k * QX, -1.1, 0.7, 0.6, 0.08], [k * QX, 0.7, 0.14, 0.12, 0.03]));
  const sheet = slab(kit, 6.6, 4.1, 0.05, film, windows, 0.06);
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.y = 0.045;
  g.add(sheet);

  const bright = [];
  const coupler = [];
  [-1, 1].forEach((k) => {
    const x = k * QX;
    bright.push(kit.at(kit.box(1.02, 0.07, 0.36, metalPad, 0.02), x, 0.055, -0.29), kit.at(kit.box(1.02, 0.07, 0.36, metalPad, 0.02), x, 0.055, 0.29));
    bright.push(kit.at(kit.box(0.05, 0.05, 0.12, metalPad, 0.01), x, 0.05, -0.07), kit.at(kit.box(0.05, 0.05, 0.1, metalPad, 0.01), x, 0.06, 0.05));
    bright.push(kit.at(kit.box(0.72, 0.05, 0.07, metalPad, 0.01), k * 2.95, 0.045, 0)); // microwave drive line
    // readout resonator: a folded line
    const runs = 5;
    for (let i = 0; i < runs; i++) bright.push(kit.at(kit.box(1.3, 0.05, 0.05, metalPad, 0.01), x, 0.045, -0.98 - i * 0.15));
    for (let i = 0; i < runs - 1; i++) bright.push(kit.at(kit.box(0.05, 0.05, 0.2, metalPad, 0.01), x + (i % 2 ? -0.63 : 0.63), 0.045, -1.055 - i * 0.15));
    bright.push(kit.at(kit.box(0.05, 0.05, 0.46, metalPad, 0.01), x, 0.045, -0.72));
    coupler.push(kit.at(kit.box(0.5, 0.06, 0.09, amber, 0.015), x, 0.05, 0.92), kit.at(kit.box(0.09, 0.06, 0.34, amber, 0.015), x, 0.05, 1.12));
  });
  bright.push(kit.at(kit.box(6.3, 0.05, 0.07, metalPad, 0.01), 0, 0.085, -1.92)); // shared readout line
  coupler.push(kit.at(kit.box(1.7, 0.06, 0.13, amber, 0.02), 0, 0.055, -0.29), kit.at(kit.box(0.62, 0.06, 0.26, amber, 0.02), 0, 0.055, 0.42));
  coupler.push(kit.at(kit.box(0.09, 0.05, 1.0, amber, 0.01), 0, 0.045, 1.22));
  [-1, 1].forEach((k) => coupler.push(kit.at(kit.box(0.05, 0.05, 0.54, amber, 0.01), k * 0.16, 0.05, 0.04))); // the two arms of the SQUID loop
  g.add(weld(kit, metalPad, bright), weld(kit, amber, coupler));
  // Josephson junctions
  g.add(kit.instances(new THREE.BoxGeometry(0.11, 0.075, 0.05), kit.paint(0xffffff, { emissive: 0.7 }), [
    { p: [-QX, 0.06, 0] }, { p: [QX, 0.06, 0] }, { p: [-0.16, 0.06, 0.06], s: 0.85 }, { p: [0.16, 0.06, 0.06], s: 0.85 },
  ]));
  return g;
};

/** Readout plot: every run of the chip adds one dot, in the left cloud for |0⟩ or the right for |1⟩. */
const SHOTS = 220;
const outcome = (i) => (chance(i, 5) < 0.5 ? 0 : 1);
const iqPlane = (kit, seed) => {
  const [W, H] = [1.16, 0.92];
  const card = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false,
    map: kit.texture(696, 552, (g, w, h) => {
      g.fillStyle = 'rgba(9,18,40,0.86)';
      g.beginPath();
      g.roundRect(4, 4, w - 8, h - 8, 34);
      g.fill();
      g.strokeStyle = 'rgba(210,222,250,0.32)';
      g.lineWidth = 3;
      g.stroke();
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(w / 2, 40); g.lineTo(w / 2, h - 40); g.moveTo(40, h / 2); g.lineTo(w - 40, h / 2);
      g.stroke();
    }),
  }));
  const spots = Array.from({ length: SHOTS }, (_, i) => {
    const r = Math.sqrt(-2 * Math.log(1 - chance(i, seed) * 0.985)) * 0.062;
    const a = chance(i, seed + 1) * TAU;
    return [(outcome(i) ? 0.26 : -0.26) + r * Math.cos(a), r * Math.sin(a) + (outcome(i) ? 0.07 : -0.07), 0.012];
  });
  const dots = kit.instances(new THREE.CircleGeometry(0.0125, 12), new THREE.MeshBasicMaterial(), spots.map((p, i) => ({ p, c: outcome(i) ? ONE : ZERO })));
  dots.castShadow = false;
  const last = kit.glow(0xffffff, 0.2, 0);
  const object = kit.group(card, dots, last);
  return {
    object,
    set(n, fresh, k) {
      object.visible = k > 0.01;
      object.scale.setScalar(Math.max(0.01, k));
      dots.count = Math.max(1, Math.min(SHOTS, n));
      dots.visible = n > 0;
      const j = Math.max(0, Math.min(SHOTS, n) - 1);
      last.position.set(...spots[j]);
      last.position.z = 0.03;
      last.material.opacity = n > 0 ? fresh : 0;
    },
  };
};

/** Reset, turn, link and read: one Bell pair on two fixed-frequency transmons with a tunable coupler. */
export function buildCore(kit) {
  const { clamp, lerp, ramp } = kit;
  const tile = processorTile(kit);
  const SY = 1.62; // height of the spheres
  const SR = 0.66;
  const spheres = [-1, 1].map((k) => {
    const b = kit.blochSphere({ color: 0xffffff });
    b.object.scale.setScalar(SR);
    b.object.position.set(k * QX, SY, 0);
    b.object.add(kit.at(kit.sphere(0.055, kit.paint(ZERO, { emissive: 0.8 })), 0, 1, 0), kit.at(kit.sphere(0.055, kit.paint(ONE, { emissive: 0.8 })), 0, -1, 0));
    return b;
  });
  const halo = [-1, 1].map((k) => [ZERO, ONE].map((c) => kit.at(kit.glow(c, 1.9, 0), k * QX, 0.16, 0)));
  const stems = kit.cables([-1, 1].map((k) => [[k * QX, 0.12, 0], [k * QX, 0.5, 0], [k * QX, SY - SR - 0.05, 0]]), 0.006, kit.paint(0xaebde0, { opacity: 0.45 }), { seg: 4, sides: 5 });

  // reset: energy leaves for a cold strip in front of the chip
  const ice = kit.paint(0x9ccdf5, { metalness: 0.6, roughness: 0.3 });
  const cold = weld(kit, ice, [-1, 1].map((k) => kit.at(kit.box(1.5, 0.1, 0.36, ice, 0.03), k * QX, 0.08, 1.58)));
  const gates = [-1, 1].map((k) => kit.at(kit.glow(0x9fd0ff, 0.8, 0), k * QX, 0.16, 0.92));
  const quanta = [-1, 1].flatMap((k) => Array.from({ length: 6 }, () => ({ k, o: kit.glow(ONE, 0.26, 0) })));

  const drives = [-1, 1].map(() => burst(kit, 0xdfe9ff));
  const flux = burst(kit, 0xe3b27a, 40);
  const squid = kit.at(kit.glow(0xe3b27a, 1.15, 0), 0, 0.14, 0.06);
  const probes = [-1, 1].map(() => burst(kit, 0xdfe9ff));

  // the link between the two arrows, coloured by the phase the pair has picked up
  const linkMat = kit.paint(0xffffff, { emissive: 0.75, opacity: 0.9, roughness: 0.4 });
  const link = kit.cables([0, 1, 2].map((j) => Array.from({ length: 33 }, (_, i) => {
    const u = i / 32;
    const swell = Math.sin(u * Math.PI) * 0.17;
    const a = u * TAU * 1.5 + (j / 3) * TAU;
    return [lerp(-QX + SR * 0.16, QX - SR * 0.16, u), SY + Math.cos(a) * swell, Math.sin(a) * swell];
  })), 0.017, linkMat, { seg: 96, sides: 8 });
  link.castShadow = false;

  const planes = [-1, 1].map((k, i) => {
    const q = iqPlane(kit, 20 + i * 7);
    q.object.position.set(k * 0.62, SY + 0.98, -0.5);
    return q;
  });

  const object = kit.group(
    tile, stems, cold, ...spheres.map((b) => b.object), ...halo.flat(), ...gates, ...quanta.map((q) => q.o),
    ...drives.map((d) => d.object), flux.object, squid, ...probes.map((q) => q.object), link, ...planes.map((q) => q.object),
  );
  const TALLY = 6; // runs shown one at a time in the last step; the dots between them fill in as the counts would

  return {
    object,
    camera: { pos: [0, 3.0, 8.8], look: [0, 0.95, 0] },
    shots: [
      { pos: [-1.3, 3.2, 8.8], look: [0, 0.9, 0.1] },
      { pos: [1.5, 3.0, 8.8], look: [0, 0.9, 0] },
      { pos: [0, 2.8, 8.5], look: [0, 0.95, 0] },
      { pos: [0.4, 3.2, 9.0], look: [0, 1.2, 0] },
    ],
    update({ step, p }) {
      // step 1: amplitude damping from |1⟩, z = 1 − 2·e^(−t/T)
      const open = step === 0 ? ramp(p, 0.16, 0.26) * (1 - ramp(p, 0.8, 0.9)) : 0;
      const left = step === 0 ? Math.exp(-Math.max(0, p - 0.24) * 9) * (1 - ramp(p, 0.7, 0.84)) : 0;
      // step 2: the arrow turns by the area under the pulse
      const at = step === 1 ? lerp(-0.35, 1.45, ramp(p, 0.05, 0.75)) : 2;
      const turned = step === 0 ? 0 : step === 1 ? 0.5 + 0.5 * Math.tanh((at - 0.92) * 4.4) : 1;
      const theta = (Math.PI / 2) * clamp(turned * 1.02 - 0.005);
      // step 3: a controlled phase φ leaves each arrow with x = (1 + cos φ)/2, y = sin φ/2
      const phi = step < 2 ? 0 : step === 2 ? Math.PI * ramp(p, 0.2, 0.82) : Math.PI;
      const pulse = step === 2 ? ramp(p, 0.14, 0.26) * (1 - ramp(p, 0.78, 0.9)) : 0;
      // step 4: one last turn on the right, then runs of the chip
      const last = step === 3 ? ramp(p, 0.02, 0.2) : 0;
      const run = step === 3 ? clamp((p - 0.26) / 0.72) * TALLY : 0;
      const shot = Math.min(TALLY - 1, Math.floor(run));
      const u = step === 3 && p > 0.26 ? clamp(run - shot) : 0;
      const seen = step === 3 && p > 0.26 ? ramp(u, 0.34, 0.42) * (shot === TALLY - 1 ? 1 : 1 - ramp(u, 0.92, 1)) : 0;
      const n = step === 3 && p > 0.26 ? Math.floor(((shot + ramp(u, 0.72, 0.99)) / TALLY) * SHOTS) : 0;
      const bit = outcome(Math.max(0, Math.floor(((shot + 1) / TALLY) * SHOTS) - 1));

      let v = { x: 0, y: 0, z: 1 - 2 * left };
      if (step === 1) v = { x: Math.sin(theta), y: 0, z: Math.cos(theta) };
      if (step >= 2) v = { x: (1 + Math.cos(phi)) / 2, y: Math.sin(phi) / 2, z: 0 };
      if (step === 3) v = { x: 0, y: 0, z: seen * (bit ? -1 : 1) };
      const p1 = (1 - v.z) / 2;
      spheres.forEach((b) => b.set(v));
      halo.forEach(([zero, one]) => { zero.material.opacity = (1 - p1) * 0.5; one.material.opacity = p1 * 0.62; });

      gates.forEach((g) => { g.material.opacity = open * 0.9; });
      quanta.forEach(({ k, o }, i) => {
        const f = (p * 4.2 + (i % 6) / 6) % 1;
        o.position.set(k * QX + Math.sin(i * 2.4) * 0.06 * (1 - f), 0.16, lerp(0.3, 1.6, f));
        o.material.opacity = open * Math.min(1, left * 2.4) * Math.sin(f * Math.PI);
      });

      drives.forEach((d, i) => {
        const k = i ? 1 : -1;
        const w = step === 3 && i ? lerp(-0.35, 1.45, last) : at;
        d.set([k * 3.75, TOP + 0.2, 0], [k * (QX + 0.3), TOP + 0.2, 0], w, { k: step === 1 || (step === 3 && last < 1) ? 1 : 0, amp: 0.2 });
      });

      flux.set([0, TOP + 0.08, 2.3], [0, TOP + 0.08, 0.2], step === 2 ? ramp(p, 0.06, 0.24) * 1.4 - 0.2 : 9, { waves: 0, amp: 0, width: 0.28 });
      squid.material.opacity = pulse * 0.95;
      const tied = Math.sin(phi / 2) * (1 - seen);
      link.visible = tied > 0.02;
      linkMat.color.setHex(kit.phaseHex(phi));
      linkMat.emissive.setHex(kit.phaseHex(phi));
      linkMat.opacity = tied * 0.9;

      probes.forEach((q, i) => {
        const k = i ? 1 : -1;
        const back = u > 0.36;
        q.color(back ? (bit ? ONE : ZERO) : 0xdfe9ff);
        const from = [k * 3.7, TOP + 0.16, -1.92];
        const to = [k * (QX - 0.1), TOP + 0.16, -1.92];
        q.set(from, to, back ? lerp(1.2, -0.3, ramp(u, 0.36, 0.74)) : lerp(-0.3, 1.2, ramp(u, 0, 0.34)), { k: u > 0 && u < 0.98 ? 1 : 0, amp: 0.15 });
      });
      planes.forEach((q) => q.set(n, seen * ramp(u, 0.7, 0.8), step === 3 ? ramp(p, 0.14, 0.26) : 0));
    },
  };
}
