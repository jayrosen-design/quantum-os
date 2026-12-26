// D-Wave Advantage2: a black walk-in cabinet, the cold column inside it, nested magnetic shields, and a chip of woven
// loops set on its corner in a gold plate.
import * as THREE from 'three';
import { loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('dwave-white');
const ZERO = 0x3f7bff;
const ONE = 0xff8a2b;
const GLOW = '#ff8a1e';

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

/** Give a flat face the reflections of a very slightly domed one, so polished metal never looks like flat paint. */
function dome(geo, k) {
  const { position: p, normal: n } = geo.attributes;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    if (n.getZ(i) < 0.95) continue;
    v.set(p.getX(i) * k, p.getY(i) * k, 1).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

/** Fraction of the way round a repeating cycle, from 0 up to 1. */
const cycle = (x) => x - Math.floor(x);

const Z = [Math.PI / 2, 0, 0]; // turns a cylinder to point along z
const plain = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** A picture on a plane that seems lit from behind. */
function sign(kit, w, h, res, draw) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: kit.texture(res[0], res[1], draw), transparent: true, depthWrite: false }));
  return o;
}

/** The product name, set sideways and lit in orange with a white 2, as on the real door. */
function lettering(g, w, h) {
  g.save();
  g.translate(w / 2, h * 0.02);
  g.rotate(Math.PI / 2);
  const size = w * 0.62;
  g.textBaseline = 'middle';
  g.font = `400 ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  g.shadowColor = 'rgba(255,130,20,.75)';
  g.shadowBlur = w * 0.09;
  g.fillStyle = GLOW;
  g.beginPath();
  g.arc(w * 0.42, 0, w * 0.4, 0, Math.PI * 2);
  g.fill();
  const total = h * 0.96 - w * 0.9;
  const text = 'dvantage';
  const widths = [...text, '2'].map((c) => g.measureText(c).width);
  const gap = (total - widths.reduce((a, b) => a + b, 0)) / widths.length;
  let x = w * 0.9;
  [...text, '2'].forEach((c, i) => {
    if (c === '2') { g.fillStyle = '#ffffff'; g.shadowColor = 'rgba(200,225,255,.8)'; }
    g.fillText(c, x, 0);
    x += widths[i] + gap;
  });
  g.shadowBlur = 0;
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.fillText('a', w * 0.42, -w * 0.02);
  g.restore();
}

// Room coordinates: door faces +z, the lower racks stand on the +x side. 1 metre = 1.47 units.
const H = 4.4;
const X0 = -2.575;
const X1 = 1.125;
const ZF = 1.55;
const AXIS = [0.2, 0, 0.35]; // the cold column

/** One wall made of flat panels with fine gaps. cols: [start, end] pairs along the wall, rows: heights of the seams. */
function wall(kit, cols, rows, thick, m, place) {
  const g = new THREE.Group();
  cols.forEach(([a, b]) => rows.slice(1).forEach((top, i) => {
    const o = kit.box(b - a - 0.014, top - rows[i] - 0.014, thick, m, 0.012);
    place(o, (a + b) / 2, (top + rows[i]) / 2);
    g.add(o);
  }));
  return g;
}

function shell(kit) {
  const skin = kit.paint(0x1b1c20, { metalness: 0.55, roughness: 0.42 });
  const g = new THREE.Group();
  const y = [-H / 2, 1.25, H / 2];
  g.add(wall(kit, [[X0, -0.85], [-0.85, -0.36]], y, 0.07, skin, (o, a, b) => o.position.set(a, b, ZF - 0.035)));
  g.add(wall(kit, [[0.76, X1]], [-H / 2, H / 2], 0.07, skin, (o, a, b) => o.position.set(a, b, ZF - 0.035)));
  g.add(wall(kit, [[X0, -1.4], [-1.4, -0.1], [-0.1, X1]], y, 0.07, skin, (o, a, b) => o.position.set(a, b, -ZF + 0.035)));
  const side = (x) => (o, a, b) => { o.rotation.y = Math.PI / 2; o.position.set(x, b, a); };
  g.add(wall(kit, [[-ZF + 0.07, -0.5], [-0.5, 0.55], [0.55, ZF - 0.07]], y, 0.07, skin, side(X0 + 0.035)));
  g.add(wall(kit, [[-ZF + 0.07, -0.55], [-0.55, 0.62], [0.62, ZF - 0.07]], [-H / 2, 0.95, H / 2], 0.07, skin, side(X1 - 0.035)));
  g.add(kit.at(kit.box(X1 - X0, 0.05, ZF * 2, 'black', 0.01), (X0 + X1) / 2, -H / 2 - 0.02, 0));
  g.add(kit.at(kit.box(0.02, 0.09, 0.05, 'steel', 0.006), -0.9, 0, ZF + 0.02));
  const dots = sign(kit, 0.72, 1.0, [360, 500], (c, w, h) => {
    c.fillStyle = GLOW;
    c.shadowColor = 'rgba(255,130,20,.8)';
    c.shadowBlur = 22;
    [[0.34, 0.2], [0.34, 0.44], [0.66, 0.5], [0.66, 0.75]].forEach(([x, r]) => { c.beginPath(); c.ellipse(x * w, r * h, w * 0.115, w * 0.115, 0, 0, Math.PI * 2); c.fill(); });
  });
  dots.rotation.y = Math.PI / 2;
  const name = sign(kit, 0.86, 0.19, [1024, 226], (c, w) => stamp(c, LOGO, 0, 0, w));
  return kit.group(bake(kit, g), kit.at(dots, X1 + 0.004, 1.56, 0.05), kit.at(name, X0 + 0.56, 1.93, ZF + 0.004));
}

function door(kit) {
  const skin = kit.paint(0x17181c, { metalness: 0.6, roughness: 0.36 });
  const g = wall(kit, [[-0.36, 0.76]], [-H / 2, -1.28, H / 2], 0.07, skin, (o, a, b) => o.position.set(a, b, ZF - 0.03));
  return kit.group(bake(kit, g), kit.at(sign(kit, 0.62, 3.1, [320, 1600], lettering), 0.2, 0.42, ZF + 0.009));
}

/** Three low glass-fronted cabinets for the controls and part of the cooling system. */
function racks(kit) {
  const g = new THREE.Group();
  const skin = kit.paint(0x1a1b1f, { metalness: 0.5, roughness: 0.4 });
  const glass = [];
  const top = 0.86;
  const base = -2.07;
  for (let k = 0; k < 3; k++) {
    const z = 1.02 - k * 1.02;
    g.add(kit.at(kit.box(1.36, top - base, 0.99, skin, 0.02), X1 + 0.7, (top + base) / 2, z));
    [-0.36, 0.36].forEach((dz) => [0.24, 1.2].forEach((dx) => {
      g.add(kit.at(kit.box(0.2, 0.05, 0.17, 'black', 0.01), X1 + dx, -H / 2 + 0.0, z + dz));
      g.add(kit.at(kit.cylinder(0.035, 0.14, 'black', { seg: 16 }), X1 + dx, -H / 2 + 0.07, z + dz));
    }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.86, top - base - 0.16), new THREE.MeshPhysicalMaterial({
      metalness: 0.2,
      roughness: 0.08,
      map: kit.texture(256, 800, (c, w, h) => {
        c.fillStyle = '#0a0f18';
        c.fillRect(0, 0, w, h);
        for (let n = 0; n < 13; n++) {
          const y = 40 + n * 56;
          c.fillStyle = n % 4 === k ? '#1d2a3b' : '#131b27';
          c.fillRect(22, y, w - 44, 46);
          for (let i = 0; i < 12; i++) { c.fillStyle = noise(n * 13 + i + k * 77) > 0.62 ? ['#57d7a8', '#6fb3ff', '#ffb45c'][(n + i) % 3] : '#223247'; c.fillRect(36 + i * 15, y + 18, 7, 4); }
        }
        if (k === 0) { c.fillStyle = '#9ec8ff'; c.fillRect(40, 48, 90, 30); }
      }),
    }));
    face.material.emissive.set(0xffffff);
    face.material.emissiveMap = face.material.map;
    face.material.emissiveIntensity = 0.5;
    face.rotation.y = Math.PI / 2;
    glass.push(kit.at(face, X1 + 1.384, (top + base) / 2, z));
    if (k !== 1) g.add(kit.at(kit.box(0.012, top - base - 0.24, 0.014, kit.paint(0xff8a2b, { emissive: 0.7 }), 0), X1 + 1.39, (top + base) / 2, z + (k ? -0.38 : 0.38)));
    g.add(kit.at(kit.box(0.02, 0.1, 0.03, 'steel', 0.006), X1 + 1.4, -0.55, z - 0.45));
  }
  const name = sign(kit, 0.36, 1.75, [220, 1080], lettering);
  name.rotation.y = Math.PI / 2;
  return kit.group(bake(kit, g), ...glass, kit.at(name, X1 + 1.392, -0.35, 0));
}

/** Pump, pipes and electronics that stand beside the column inside the room. */
function services(kit) {
  const g = new THREE.Group();
  const [x, , z] = AXIS;
  const flange = (p, turn) => { const f = kit.cylinder(0.17, 0.05, 'aluminium', { seg: 40 }); f.rotation.set(...turn); g.add(kit.at(f, ...p)); const f2 = kit.cylinder(0.17, 0.05, 'steel', { seg: 40 }); f2.rotation.set(...turn); f2.position.set(...p); f2.translateY(0.06); g.add(f2); };
  g.add(kit.tube([[x + 0.12, 1.62, z - 0.12], [x + 0.12, 1.95, z - 0.14], [x + 0.13, 2.12, z - 0.4], [x + 0.16, 2.14, z - 0.8], [x + 0.17, 2.13, -1.02], [x + 0.18, 1.98, -1.22], [x + 0.18, 1.6, -1.25], [x + 0.18, 0.9, -1.25]], 0.105, 'aluminium', { seg: 90, sides: 28 }));
  flange([x + 0.12, 1.72, z - 0.12], [0, 0, 0]);
  flange([x + 0.155, 2.14, z - 0.72], Z);
  flange([x + 0.18, 1.5, -1.25], [0, 0, 0]);
  g.add(kit.at(kit.cylinder(0.2, 0.62, 'steelBrushed', { seg: 48 }), x + 0.18, 0.68, -1.25), kit.at(kit.cylinder(0.24, 0.05, 'aluminium', { seg: 48 }), x + 0.18, 1.0, -1.25), kit.at(kit.cylinder(0.24, 0.05, 'aluminium', { seg: 48 }), x + 0.18, 0.36, -1.25));
  for (let k = 0; k < 9; k++) g.add(kit.at(kit.cylinder(0.215, 0.012, 'steel', { seg: 48 }), x + 0.18, 0.46 + k * 0.05, -1.25));
  // a frame behind the column: control electronics on top, gas handling and a pump below
  const ex = x - 1.35;
  const knobs = [];
  const unit = kit.paint(0x6c7688, { metalness: 0.6, roughness: 0.4 });
  for (let k = 0; k < 4; k++) {
    const y = 0.42 + k * 0.32;
    g.add(kit.at(kit.box(1.0, 0.29, 0.62, unit, 0.02), ex, y, -0.75));
    for (let i = 0; i < 12; i++) g.add(kit.at(kit.mesh(plain(0.045, 0.16, 0.012), 'darkMetal'), ex - 0.41 + i * 0.075, y, -0.435));
  }
  g.add(kit.at(kit.box(1.0, 0.86, 0.05, 'steelBrushed', 0.02), ex, -0.22, -0.47));
  for (let k = 0; k < 14; k++) knobs.push({ p: [ex - 0.38 + (k % 5) * 0.19, 0.06 - Math.floor(k / 5) * 0.27, -0.42], r: Z });
  g.add(kit.at(kit.box(1.0, 0.72, 0.6, 'grey', 0.05), ex, -1.72, -0.75));
  [-0.24, 0.24].forEach((d) => g.add(kit.at(kit.cylinder(0.19, 0.6, 'steelBrushed', { seg: 40 }), ex + d, -1.03, -0.75), kit.at(kit.cylinder(0.05, 0.14, 'brass', { seg: 20 }), ex + d, -0.68, -0.75)));
  [[-0.53, -0.29], [0.53, -0.29], [-0.53, 0.29], [0.53, 0.29]].forEach(([dx, dz]) => g.add(kit.at(kit.box(0.06, 3.76, 0.06, 'aluminium', 0.01), ex + dx, -0.32, -0.75 + dz)));
  const leads = [];
  for (let k = 0; k < 16; k++) { const a = k / 15; leads.push([[x - 0.32 + a * 0.12, 1.66, z - 0.2 + a * 0.2], [x - 0.5, 1.9 + a * 0.08, z - 0.35], [x - 0.95 + a * 0.2, 1.86 + a * 0.06, -0.55], [x - 1.35 + a * 0.5, 1.62, -0.7]]); }
  return kit.group(bake(kit, g), kit.instances(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 20), 'darkMetal', knobs), kit.cables(leads, 0.016, kit.paint(0x2c3f66, { roughness: 0.5 }), { seg: 26, sides: 6 }));
}

/** A disc wrapped in crinkled copper foil, as in D-Wave's photographs. */
function foil(kit, r, h, seed) {
  const geo = new THREE.CylinderGeometry(r, r, h, 110, 4).toNonIndexed();
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const R = Math.hypot(x, z);
    if (R < r * 0.9) continue;
    const n = noise(Math.round(Math.atan2(z, x) * 60) * 3 + Math.round(y * 200) + seed);
    p.setXYZ(i, x * (1 - n * 0.035), y + (n - 0.5) * h * 0.12, z * (1 - n * 0.035));
  }
  geo.computeVertexNormals();
  return kit.mesh(geo, kit.paint(0xd4875a, { metalness: 1, roughness: 0.27 }));
}

/** Refrigerator column from the room-temperature flange down to the gold plate above the processor. */
function column(kit) {
  const g = new THREE.Group();
  const pins = [];
  const coils = [];
  const wires = [];
  const levels = [[1.56, 0.58, 'steelBrushed', 0.09], [1.12, 0.5, 'aluminium', 0.05], [0.74, 0.46, 'gold', 0.045], [0.4, 0.43, 'gold', 0.045]];
  levels.forEach(([y, r, m, h], i) => {
    const holes = Array.from({ length: 7 }, (_, k) => [Math.cos(k * 0.9 + i) * r * 0.62, Math.sin(k * 0.9 + i) * r * 0.62, r * (k % 2 ? 0.07 : 0.12)]);
    g.add(kit.at(kit.plate(r, h, m, { holes }), 0, y, 0));
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; pins.push({ p: [Math.cos(a) * r * 0.93, y + h / 2 + 0.012, Math.sin(a) * r * 0.93] }); }
    const next = [1.12, 0.74, 0.4, 0.1][i];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.5;
      const R = [0.44, 0.41, 0.38, 0.36][i];
      g.add(kit.rod([Math.cos(a) * R, y, Math.sin(a) * R], [Math.cos(a) * R, next, Math.sin(a) * R], 0.013, i ? 'gold' : 'steel', 10));
    }
    for (let k = 0; k < 18; k++) { // copper wire looms follow the posts from stage to stage
      const a = [-0.55, 1.75, 3.6][k % 3] + Math.floor(k / 3) * 0.085;
      const R = r * 0.74;
      const P = (f, rr, da = 0) => [Math.cos(a + da) * rr, y + (next - y) * f, Math.sin(a + da) * rr];
      const j = noise(k + i * 20) - 0.5;
      wires.push([P(0.06, R), P(0.35, R + 0.02 + j * 0.05, 0.06 + j * 0.12), P(0.68, R - 0.02 + j * 0.04, -0.05 - j * 0.12), P(0.95, R - 0.03)]);
    }
  });
  g.add(kit.at(kit.cylinder(0.075, 0.42, 'steel', { seg: 28 }), -0.18, 1.33, 0.05), kit.at(kit.cylinder(0.12, 0.09, 'copper', { seg: 36 }), -0.18, 1.19, 0.05), kit.at(kit.cylinder(0.06, 0.36, 'steel', { seg: 28 }), -0.18, 0.93, 0.05), kit.at(kit.cylinder(0.1, 0.08, 'copper', { seg: 36 }), -0.18, 0.8, 0.05));
  g.add(kit.at(kit.cylinder(0.14, 0.11, 'gold', { seg: 40 }), 0.12, 0.83, 0), kit.at(kit.cylinder(0.11, 0.12, 'steel', { seg: 40 }), 0.1, 0.49, 0));
  [-0.12, 0.13].forEach((x, n) => { coils.push(Array.from({ length: 64 }, (_, k) => { const a = (k / 63) * Math.PI * 2 * 5; return [x + Math.cos(a) * 0.07, (n ? 0.68 : 0.33) - (k / 63) * 0.18, 0.1 + Math.sin(a) * 0.07]; })); });
  // valves and ports on the top flange
  [[-0.33, 0.2, 0.05, 0.28], [-0.12, -0.3, 0.045, 0.2], [0.36, 0.18, 0.04, 0.16], [0.05, 0.36, 0.035, 0.22], [-0.38, -0.12, 0.035, 0.18]].forEach(([x, z, r, h]) => {
    g.add(kit.at(kit.cylinder(r, h, 'steel', { seg: 24 }), x, 1.6 + h / 2, z), kit.at(kit.cylinder(r * 1.5, 0.03, 'aluminium', { seg: 24 }), x, 1.6 + h, z), kit.at(kit.cylinder(r * 1.5, 0.025, 'aluminium', { seg: 24 }), x, 1.62, z));
  });
  g.add(kit.at(kit.box(0.2, 0.32, 0.17, 'grey', 0.02), -0.2, 1.78, 0.02), kit.at(kit.box(0.12, 0.12, 0.13, 'black', 0.015), -0.2, 1.98, 0.02));

  // two foil-wrapped plates, gold blocks and posts, then the round plate that carries the sample holder
  g.add(kit.at(foil(kit, 0.42, 0.075, 5), 0, 0.1, 0), kit.at(kit.box(0.2, 0.07, 0.2, 'gold', 0.01), 0, 0.03, 0), kit.at(foil(kit, 0.12, 0.1, 40), 0, -0.05, 0));
  [0.6, 2.7, 4.8].forEach((a) => g.add(kit.at(kit.cylinder(0.019, 0.2, 'brass', { seg: 18 }), Math.cos(a) * 0.29, -0.03, Math.sin(a) * 0.29)));
  g.add(kit.at(foil(kit, 0.35, 0.05, 90), 0, -0.14, 0), kit.at(kit.box(0.2, 0.06, 0.18, 'gold', 0.01), 0, -0.2, 0));
  g.add(kit.at(kit.cylinder(0.105, 0.13, 'gold', { seg: 6 }), 0, -0.27, 0), kit.at(kit.plate(0.275, 0.04, 'gold'), 0, -0.35, 0));
  g.add(kit.at(kit.cylinder(0.09, 0.08, 'gold', { seg: 6 }), 0, -0.4, 0));
  return kit.group(
    bake(kit, g),
    kit.instances(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 6), 'steel', pins),
    kit.cables(coils, 0.011, 'steel', { seg: 150, sides: 6 }),
    kit.cables(wires, 0.0075, kit.paint(0xb56f3e, { metalness: 0.75, roughness: 0.4 }), { seg: 12, sides: 5 }),
  );
}

// Connectors on the sample holder, read off D-Wave's processor drawing: x, y in the plate's own units, then the angle.
const SLOTS = [
  [0, 0.33, 0], [-0.26, 0.21, 1], [0.26, 0.21, -1], [-0.51, -0.02, 2], [0.51, -0.02, 2], [-0.26, -0.24, -1], [0.26, -0.24, 1], [0, -0.37, 0],
  [-0.36, 0.82, 1], [0.36, 0.82, -1], [-0.19, 0.68, 1], [0.19, 0.68, -1], [-0.61, 0.57, 1], [0.61, 0.57, -1], [-0.44, 0.43, 1], [0.44, 0.43, -1],
  [-0.69, 0.24, 2], [0.69, 0.24, 2], [-0.69, -0.17, 2], [0.69, -0.17, 2], [-0.44, -0.41, -1], [0.44, -0.41, 1], [-0.61, -0.49, -1], [0.61, -0.49, 1],
  [-0.17, -0.54, 0], [0.17, -0.54, 0], [-0.34, -0.71, 0], [0, -0.71, 0], [0.34, -0.71, 0], [-0.34, -0.88, 0], [0, -0.88, 0], [0.34, -0.88, 0],
  [-0.61, -0.79, -1], [0.61, -0.79, 1],
];
const CHIP = 0.2; // side of the chip, in the plate's units

/** The gold sample holder, facing +z, about 2 units tall, with the chip on its corner in the middle. */
function sampleHolder(kit) {
  const outline = (w, h, c) => {
    const s = new THREE.Shape();
    return s.moveTo(-w + c, -h).lineTo(w - c, -h).lineTo(w, -h + c).lineTo(w, h - c).lineTo(w - c, h).lineTo(-w + c, h).lineTo(-w, h - c).lineTo(-w, -h + c).lineTo(-w + c, -h);
  };
  const slab = (shape, depth, m, bevel = 0.012) => kit.mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }), m);
  const g = new THREE.Group();
  g.add(kit.at(slab(outline(0.8, 0.99, 0.28), 0.06, 'gold'), 0, 0, -0.07));
  const board = kit.paint(0xcf9a70, { metalness: 0.8, roughness: 0.36 });
  g.add(kit.at(slab(outline(0.755, 0.94, 0.265), 0.012, board, 0.004), 0, 0, 0.004));

  // copper tracks fan out from the chip to the connectors
  const tracks = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.86), new THREE.MeshStandardMaterial({
    transparent: true,
    metalness: 0.7,
    roughness: 0.4,
    map: kit.texture(900, 1116, (c, w, h) => {
      const at = (x, y) => [w / 2 + (x / 1.5) * w, h / 2 - (y / 1.86) * h];
      c.strokeStyle = '#e6b07a';
      c.lineWidth = 1.6;
      SLOTS.forEach(([x, y, a]) => {
        const t = (a * Math.PI) / 4;
        for (let i = -4; i <= 4; i++) {
          const [px, py] = [x + Math.cos(t) * i * 0.02, y + Math.sin(t) * i * 0.02];
          const r = Math.hypot(px, py);
          c.beginPath();
          c.moveTo(...at(px, py));
          c.lineTo(...at((px / r) * 0.2, (py / r) * 0.2));
          c.stroke();
        }
      });
    }),
  }));
  tracks.position.z = 0.0215;
  tracks.receiveShadow = true;

  // gold frame round the chip, with an ear on either side
  const ring = new THREE.Shape().moveTo(0, -0.245).lineTo(0.13, -0.115).lineTo(0.35, -0.075).lineTo(0.35, 0.075).lineTo(0.13, 0.115).lineTo(0, 0.245)
    .lineTo(-0.13, 0.115).lineTo(-0.35, 0.075).lineTo(-0.35, -0.075).lineTo(-0.13, -0.115).lineTo(0, -0.245);
  const q = 0.168;
  ring.holes.push(new THREE.Path().moveTo(0, -q).lineTo(-q, 0).lineTo(0, q).lineTo(q, 0).lineTo(0, -q));
  g.add(kit.at(slab(ring, 0.02, 'gold', 0.005), 0, 0, 0.022));
  const bed = kit.box(0.235, 0.235, 0.01, kit.paint(0xe9edf4, { metalness: 0.9, roughness: 0.3 }), 0);
  bed.rotation.z = Math.PI / 4;
  g.add(kit.at(bed, 0, 0, 0.022));

  const bolts = [];
  [[-0.29, 0], [0.29, 0], [-0.56, 0.86], [0.56, 0.86], [-0.71, 0.7], [0.71, 0.7], [-0.72, -0.66], [0.72, -0.66]].forEach(([x, y]) => bolts.push({ p: [x, y, 0.045], r: Z, s: 1.5 }));
  const body = [];
  const latch = [];
  const teeth = [];
  SLOTS.forEach(([x, y, a]) => {
    const t = (a * Math.PI) / 4;
    const n = [-Math.sin(t), Math.cos(t)];
    const out = x * n[0] + y * n[1] < 0 ? -1 : 1;
    const put = (d) => [x + n[0] * d * out, y + n[1] * d * out];
    body.push({ p: [...put(0.012), 0.05], r: [0, 0, t] });
    latch.push({ p: [...put(-0.026), 0.052], r: [0, 0, t] });
    for (let i = -5; i <= 5; i++) { const [px, py] = put(-0.05); teeth.push({ p: [px + Math.cos(t) * i * 0.018, py + Math.sin(t) * i * 0.018, 0.027], r: [0, 0, t] }); }
    [-0.135, 0.135].forEach((d) => bolts.push({ p: [x + Math.cos(t) * d, y + Math.sin(t) * d, 0.034], r: Z, s: 0.72 }));
  });

  const chip = new THREE.Group();
  const die = kit.mesh(plain(CHIP, CHIP, 0.012), kit.paint(0x0d1322, { metalness: 0.6, roughness: 0.22 }));
  chip.add(die);
  chip.rotation.z = Math.PI / 4;
  chip.position.z = 0.036;

  // bond wires from the edge of the chip to the frame
  const bonds = [];
  const [cs, sn] = [Math.SQRT1_2, Math.SQRT1_2];
  for (let side = 0; side < 4; side++) {
    for (let i = -8; i <= 8; i++) {
      const line = [[CHIP / 2 - 0.006, 0.043], [CHIP / 2 + 0.006, 0.052], [CHIP / 2 + 0.014, 0.03]].map(([d, z]) => {
        const s = (i / 8) * (CHIP / 2 - 0.01);
        const [x, y] = [[d, s], [-d, s], [s, d], [s, -d]][side];
        return [x * cs - y * sn, x * sn + y * cs, z];
      });
      bonds.push(line);
    }
  }
  const wires = kit.cables(bonds, 0.0009, 'gold', { seg: 6, sides: 4 });

  return {
    plate: kit.group(bake(kit, g), tracks, kit.instances(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 20), 'steel', bolts)),
    chip,
    wires,
    sockets: kit.group(
      kit.instances(plain(0.2, 0.05, 0.05), kit.paint(0x2459b8, { roughness: 0.4 }), body),
      kit.instances(plain(0.225, 0.02, 0.058), kit.paint(0xf3f3ee, { roughness: 0.5 }), latch),
      kit.instances(plain(0.007, 0.028, 0.006), 'steel', teeth),
    ),
    looms: looms(kit),
  };
}

/** Bundles of fine copper wire that bulge out to both sides and gather at the shoulders. */
function looms(kit) {
  const paths = [];
  SLOTS.forEach(([x, y, a], n) => {
    const side = x < 0 || (x === 0 && n % 2) ? -1 : 1;
    const t = (a * Math.PI) / 4;
    const count = n < 8 ? 5 : 7;
    const bulge = 1.02 + noise(n) * 0.16 - Math.abs(y + 0.1) * 0.12;
    const sag = y - 0.1 - noise(n + 30) * 0.1;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1) - 0.5;
      const j = noise(n * 9 + i) - 0.5;
      const [px, py] = [x + Math.cos(t) * f * 0.16, y + Math.sin(t) * f * 0.16];
      const lift = n < 8 ? 0.2 : 0.13;
      paths.push([
        [px, py, 0.07], [px + side * 0.05, py - 0.02, lift + j * 0.03],
        [kitLerp(px, side * bulge, 0.6), kitLerp(py, sag, 0.7) + j * 0.05, lift + 0.03 + j * 0.05],
        [side * (bulge + j * 0.06), kitLerp(sag, 0.5, 0.3) + j * 0.05, 0.07 + j * 0.09],
        [side * (0.92 + j * 0.05), 0.62 + j * 0.05 + y * 0.06, 0.0 + j * 0.07], [side * (0.6 + j * 0.05), 1.0 + j * 0.03, -0.09 + j * 0.05],
      ]);
    }
  });
  return kit.cables(paths, 0.0075, kit.paint(0xb87f58, { metalness: 0.78, roughness: 0.36 }), { seg: 26, sides: 5 });
}
const kitLerp = (a, b, f) => a + (b - a) * f;

/** A long thin closed loop lying in the xy plane: half length L, half width W, line width r. */
function loopGeometry(L, W, r, depth) {
  const track = new THREE.Shape().moveTo(-L + W, -W).lineTo(L - W, -W).absarc(L - W, 0, W, -Math.PI / 2, Math.PI / 2, false).lineTo(-L + W, W).absarc(-L + W, 0, W, Math.PI / 2, Math.PI * 1.5, false);
  const w = W - r;
  track.holes.push(new THREE.Path().moveTo(-L + W, -w).absarc(-L + W, 0, w, Math.PI * 1.5, Math.PI / 2, true).lineTo(L - W, w).absarc(L - W, 0, w, Math.PI / 2, -Math.PI / 2, true).lineTo(-L + W, -w));
  return new THREE.ExtrudeGeometry(track, { depth, bevelEnabled: false, curveSegments: 5 });
}

/**
 * A patch of the Zephyr pattern, `cells` × `cells`, in cell units, centred on the origin and lying in the xy plane.
 * Every qubit is a loop two cells long. The one near the middle and its twenty partners are picked out.
 */
function weave(kit, cells = 6) {
  const LANE = 1 / 8;
  const list = [[], []]; // plain and picked loops for each direction
  const pick = { w: 2, k: 1, j: 0, z: 1 };
  const place = (u, w, k, j, z) => { // centre of a loop, u = 1 is horizontal
    const across = w + (k * 2 + j + 0.5) * LANE - cells / 2;
    const along = 2 * z + 1 + j - cells / 2;
    return u ? [along, -across, 0.05] : [across, -along, 0];
  };
  const chosen = [];
  const friends = [];
  for (let u = 0; u < 2; u++) {
    for (let w = 0; w < cells; w++) {
      for (let k = 0; k < 4; k++) {
        for (let j = 0; j < 2; j++) {
          for (let z = 0; 2 * z + j + 2 <= cells; z++) {
            const o = { p: place(u, w, k, j, z), r: [0, 0, u ? 0 : Math.PI / 2] };
            const start = 2 * z + j;
            const from = 2 * pick.z + pick.j;
            const self = u === 1 && w === pick.w && k === pick.k && j === pick.j && z === pick.z;
            const crosses = u === 0 && (w === from || w === from + 1) && (start === pick.w || start + 1 === pick.w);
            const external = u === 1 && w === pick.w && k === pick.k && j === pick.j && Math.abs(z - pick.z) === 1;
            const odd = u === 1 && w === pick.w && k === pick.k && j !== pick.j && (start === from - 1 || start === from + 1);
            if (self) chosen.push(o); else if (crosses || external || odd) friends.push(o); else list[u].push(o);
          }
        }
      }
    }
  }
  const loop = loopGeometry(0.95, LANE * 0.36, LANE * 0.15, 0.022);
  const metal = kit.paint(0x8f9bb5, { metalness: 0.9, roughness: 0.32 });
  const partner = kit.paint(0x35c7a4, { metalness: 0.35, roughness: 0.32, emissive: 0.25 });
  const star = kit.paint(0xffc33d, { metalness: 0.5, roughness: 0.26, emissive: 0.35 });
  const links = [];
  const live = [];
  const c0 = chosen[0].p;
  for (let i = 0; i < cells * 8; i++) {
    for (let j = 0; j < cells * 8; j++) {
      const p = [(i + 0.5) * LANE - cells / 2, -((j + 0.5) * LANE - cells / 2), 0.036];
      if (Math.abs(p[1] - c0[1]) < 0.01 && Math.abs(p[0] - c0[0]) < 1) live.push({ p: [p[0], p[1], 0.052] }); else links.push({ p });
    }
  }
  const o = kit.group(
    kit.instances(loop, metal, [...list[0], ...list[1]]), kit.instances(loop, partner, friends), kit.instances(loop, star, chosen),
    kit.instances(plain(LANE * 0.34, LANE * 0.34, 0.03), kit.paint(0x46506a, { metalness: 0.7, roughness: 0.4 }), links),
    kit.instances(plain(LANE * 0.5, LANE * 0.5, 0.06), kit.paint(0xfff3d2, { emissive: 0.7 }), live),
  );
  o.children.forEach((m) => { m.castShadow = false; m.receiveShadow = false; });
  return { object: o, partner, star, count: friends.length };
}

/** Wall of a can with a wide window cut out of it, so that the layers inside can be seen. */
function openCan(kit, r, thick, top, bottom, open, m) {
  const a0 = Math.PI / 2 + open / 2;
  const a1 = Math.PI / 2 - open / 2 + Math.PI * 2;
  const bend = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 72 }).rotateX(Math.PI / 2);
  const ring = (from, to) => { const s = new THREE.Shape(); s.absarc(0, 0, to, a0, a1, false); s.absarc(0, 0, from, a1, a0, true); return s; };
  const side = kit.mesh(bend(ring(r - thick, r), top - bottom), m);
  side.position.y = top;
  const lip = kit.at(kit.mesh(bend(ring(r - thick, r + 0.035), 0.03), m), 0, top + 0.015, 0);
  const floor = kit.at(kit.mesh(bend(ring(0.02, r), thick), m), 0, bottom + thick, 0);
  return [side, lip, floor];
}

/** Four nested cans. Outside in: aluminium, two layers of magnetic alloy, then the superconducting one. */
function shields(kit) {
  const mu = kit.paint(0x8f969f, { metalness: 1, roughness: 0.38 });
  const tin = kit.paint(0xd9b08c, { metalness: 1, roughness: 0.2 });
  const layers = [];
  const add = (...args) => layers.push(bake(kit, kit.group(...openCan(kit, ...args))));
  add(0.72, 0.018, -0.12, -1.72, 1.55, 'aluminium');
  add(0.65, 0.022, -0.2, -1.65, 1.85, mu);
  add(0.58, 0.022, -0.28, -1.58, 2.15, 'steelBrushed');
  add(0.51, 0.014, -0.36, -1.51, 2.45, tin);
  return kit.group(...layers);
}

/** Lines of a sideways magnetic field that part around the cans, with beads drifting along them. */
function field(kit, R) {
  const [FROM, TO] = [-1.12, 2.3];
  const fade = (x) => kit.clamp((x - FROM) / 0.45) * kit.clamp((TO - x) / 0.8);
  const paths = [];
  [-0.42, -0.95, -1.45].forEach((y) => {
    [-1.15, -0.78, -0.45, -0.16, 0.62, 0.95, 1.3].forEach((far) => {
      const pts = [];
      for (let i = 0; i <= 70; i++) {
        const x = FROM + (i / 70) * (TO - FROM);
        let [lo, hi] = [Math.sqrt(Math.max(0, R * R - x * x)), 4]; // find the streamline z(x) by halving
        for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (mid * (1 - (R * R) / (x * x + mid * mid)) < Math.abs(far)) lo = mid; else hi = mid; }
        pts.push([x, y, Math.sign(far) * lo]);
      }
      paths.push(pts);
    });
  });
  const ink = new THREE.MeshBasicMaterial({ vertexColors: true });
  const line = kit.cables(paths, 0.0055, ink, { seg: 70, sides: 5 });
  const [near, far, c] = [new THREE.Color(0x7d9ff0), new THREE.Color(0xdfe6f3), new THREE.Color()]; // fades into the page
  const p = line.geometry.attributes.position;
  const tint = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.copy(far).lerp(near, fade(p.getX(i))).toArray(tint, i * 3);
  line.geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const BEADS = 5;
  const beads = kit.instances(new THREE.SphereGeometry(0.02, 10, 8), kit.paint(0x2f62e0, { emissive: 0.6 }), Array.from({ length: paths.length * BEADS }, () => ({ p: [0, 0, 0] })));
  [line, beads].forEach((o) => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; });
  const m = new THREE.Matrix4();
  return {
    object: kit.group(line, beads),
    update(t) {
      paths.forEach((path, n) => {
        for (let k = 0; k < BEADS; k++) {
          const f = cycle(t * 0.07 + k / BEADS + noise(n) * 0.2) * 70;
          const i = Math.min(69, Math.floor(f));
          const [a, b] = [path[i], path[i + 1]];
          const x = kitLerp(a[0], b[0], f - i);
          const s = Math.max(0.001, fade(x));
          beads.setMatrixAt(n * BEADS + k, m.makeScale(s, s, s).setPosition(x, a[1], kitLerp(a[2], b[2], f - i)));
        }
      });
      beads.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The 17-qubit dual-rail processor: a bright metal plate with a copper-red field of coaxial pins. */
function gateChip(kit) {
  const g = new THREE.Group();
  const s = new THREE.Shape().moveTo(-1.02, -1.0).lineTo(-0.78, -1.0).lineTo(-0.62, -1.36).lineTo(0.62, -1.36).lineTo(0.78, -1.0).lineTo(1.02, -1.0)
    .lineTo(1.02, 1.0).lineTo(0.78, 1.0).lineTo(0.62, 1.36).lineTo(-0.62, 1.36).lineTo(-0.78, 1.0).lineTo(-1.02, 1.0).lineTo(-1.02, -1.0);
  const lid = kit.mesh(dome(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 4 }), 0.35), kit.paint(0xd9dde4, { metalness: 1, roughness: 0.3 }));
  g.add(lid, kit.at(kit.box(2.1, 2.1, 0.22, 'steelBrushed', 0.03), 0, 0, -0.16));
  const copper = kit.box(1.5, 1.5, 0.03, kit.paint(0xd07a62, { metalness: 0.95, roughness: 0.3 }), 0.01);
  dome(copper.geometry, 0.3);
  g.add(kit.at(copper, 0, 0, 0.19));
  const pins = [];
  const cores = [];
  const turn = 0.2;
  for (let i = -7; i <= 7; i++) {
    for (let j = -7; j <= 7; j++) {
      const [a, b] = [(i + (j % 2 ? 0.5 : 0)) * 0.152, j * 0.132];
      const [x, y] = [a * Math.cos(turn) - b * Math.sin(turn), a * Math.sin(turn) + b * Math.cos(turn)];
      if (Math.abs(x) < 0.66 && Math.abs(y) < 0.66) { pins.push({ p: [x, y, 0.255], r: Z }); cores.push({ p: [x, y, 0.32], r: Z }); }
    }
  }
  const rim = [];
  for (let k = -4; k <= 4; k++) [-1, 1].forEach((q) => { rim.push({ p: [k * 0.2, q * 0.87, 0.2], r: Z }); rim.push({ p: [q * 0.89, k * 0.2, 0.2], r: Z }); });
  const corner = [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ p: [x * 0.88, y * 0.88 + y * 0.03, 0.24], r: Z })));
  const text = sign(kit, 1.1, 0.24, [880, 192], (c, w, h) => {
    c.fillStyle = '#23262c';
    c.textAlign = 'center';
    c.font = `600 ${h * 0.3}px "Trebuchet MS", system-ui, sans-serif`;
    c.fillText('Dual-rail qubits', w / 2, h * 0.42);
    c.font = `400 ${h * 0.24}px "Trebuchet MS", system-ui, sans-serif`;
    c.fillText('Gate-model processor', w / 2, h * 0.8);
  });
  const stand = kit.box(2.3, 2.3, 0.3, 'glass', 0.04);
  const cap = new THREE.LatheGeometry([[0.015, 0.06], [0.03, 0.06], [0.036, 0.05], [0.036, -0.02], [0.046, -0.025], [0.046, -0.06], [0, -0.06]].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 14);
  return kit.group(
    bake(kit, g), kit.at(stand, 0, -0.06, -0.48), kit.at(text, 0, -1.17, 0.188),
    kit.instances(cap, kit.paint(0xc98460, { metalness: 1, roughness: 0.28 }), pins),
    kit.instances(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 8), 'gold', cores),
    kit.instances(new THREE.CylinderGeometry(0.034, 0.038, 0.07, 18), 'steel', rim),
    kit.instances(new THREE.CylinderGeometry(0.078, 0.085, 0.1, 6), 'copper', corner),
  );
}

const TURN = -0.62; // the cabinet stands at an angle, so both the door and the glass racks show
const PLATE = 0.45; // scale of the sample holder inside the machine
const PLATE_Y = -0.88;
/** From room coordinates to scene coordinates. */
const world = (x, y, z) => [x * Math.cos(TURN) + z * Math.sin(TURN), y, z * Math.cos(TURN) - x * Math.sin(TURN)];

export function buildMachine(kit) {
  const at = (o) => kit.at(o, ...AXIS);
  const walls = shell(kit);
  const front = door(kit);
  const low = racks(kit);
  const side = services(kit);
  const cold = at(column(kit));
  const cans = at(shields(kit));
  const lines = field(kit, 0.78);
  const magnet = at(lines.object);

  const holder = sampleHolder(kit);
  const patch = weave(kit);
  patch.object.scale.setScalar((CHIP * 0.94) / 6);
  patch.object.position.z = 0.0065;
  holder.chip.add(patch.object);
  const mount = (...list) => { const g = kit.at(kit.group(...list), AXIS[0], PLATE_Y, AXIS[2] + 0.02); g.scale.setScalar(PLATE); return g; };
  const board = mount(holder.plate, holder.wires, holder.sockets, holder.looms);
  const die = mount(holder.chip);

  const second = kit.at(gateChip(kit), -3.8, 0, 0);
  second.rotation.set(-0.12, 0.3, 0);
  const turned = kit.group(walls, front, low, side, cold, cans, magnet, board, die, second);
  turned.rotation.y = TURN;

  const cx = AXIS[0];
  const cz = AXIS[2] + 0.02 + 0.036 * PLATE;
  const inside = ['shell', 'door', 'racks'];
  return {
    object: kit.group(turned),
    parts: {
      shell: { object: walls },
      door: { object: front, explode: [-1.5, 0, 1.5], anchor: [0.7, 0.9, ZF] },
      racks: { object: low },
      services: { object: side },
      cryostat: { object: cold, explode: [0, 0, 0], anchor: [0.46, 0.74, 0.1] },
      shields: { object: cans, explode: [0, 0, 0], anchor: [0.5, -0.4, 0.52] },
      board: { object: board, explode: [0, 0, 0], anchor: [0.72, 0.5, 0.05] },
      chip: { object: die },
      weave: { object: patch.object, explode: [0, 0, 0], anchor: [0.9, 0.44, 0.06] },
      gate: { object: second, explode: [0, 0, 0], anchor: [0.88, 0.9, 0.3] },
      field: { object: magnet },
    },
    shots: {
      hero: { pos: [-1.85, 0.7, 17.4], look: [-1.85, -0.42, 0] },
      room: { pos: world(2.7, 1.5, 11.4), look: world(-0.2, -0.05, 0.8), explode: 1 },
      cryostat: { pos: world(1.7, 1.6, 8.6), look: world(-0.1, 0.32, -0.1), explode: 0, hide: [...inside, 'shields'] },
      shields: { pos: world(1.35, 0.35, 5.4), look: world(0.2, -0.88, 0.35), explode: 0, hide: [...inside, 'services'] },
      board: { pos: world(0.62, -0.72, 3.1), look: world(0.2, -0.86, 0.37), explode: 0, hide: [...inside, 'services', 'shields'] },
      weave: { pos: world(cx - 0.006, PLATE_Y - 0.035, cz + 0.196), look: world(cx - 0.019, PLATE_Y, cz), explode: 0, hide: [...inside, 'services', 'shields', 'board'] },
      gate: { pos: world(-3.0, 0.5, 6.9), look: world(-3.8, -0.02, 0), explode: 0, hide: [...inside, 'services', 'shields'] },
    },
    update({ t, chapter }) {
      patch.object.visible = !['hero', 'room', 'cryostat'].includes(chapter);
      second.visible = chapter === 'gate' || chapter === 'weave';
      lines.object.children.forEach((o) => { o.visible = chapter === 'shields'; });
      if (chapter === 'shields') lines.update(t);
      patch.star.emissiveIntensity = 0.4 + 0.15 * Math.sin(t * 1.6);
      patch.partner.emissiveIntensity = 0.25 + 0.15 * Math.sin(t * 1.6 - 0.9);
    },
  };
}

/** Three kinds of layer, a stack of steps: the chip is built as a magnified block, then shrinks into the real plate. */
export function buildProcess(kit) {
  const { ramp, lerp, clamp } = kit;
  const [LX, LZ] = [3.0, 2.0];
  const nb = kit.paint(0xb4bdcf, { metalness: 1, roughness: 0.26 });
  const nb2 = kit.paint(0xd2d8e4, { metalness: 1, roughness: 0.24 });
  const skinMat = kit.paint(0x4d8dff, { roughness: 0.12, opacity: 0.8 });
  const slab = (h, m) => kit.mesh(plain(LX, 1, LZ).translate(0, 0.5, 0).scale(1, h, 1), m);
  const silicon = kit.at(kit.box(LX, 0.22, LZ, 'silicon', 0.02), 0, -0.11, 0);
  const lower = slab(0.13, nb);
  const skin = slab(0.035, skinMat);
  const upper = slab(0.16, nb2);
  const Y = [0, 0.13, 0.165, 0.325]; // floor of each layer, then the top of the sandwich

  const posts = [];
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) posts.push([i * 0.56, j * 0.6]);
  const post = kit.instances(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 32), nb2, posts.map(([x, z]) => ({ p: [x, 0.245, z] })));
  const seam = kit.instances(new THREE.CylinderGeometry(0.124, 0.124, 0.034, 32), kit.paint(0x4d8dff, { roughness: 0.2, emissive: 0.25 }), posts.map(([x, z]) => ({ p: [x, 0.1475, z] })));
  const maskMat = kit.paint(0xd2452c, { roughness: 0.25, opacity: 0.85 });
  const masks = kit.instances(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 32), maskMat, posts.map(([x, z]) => ({ p: [x, 0.352, z] })));
  const ions = kit.instances(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 6), kit.paint(0x5a5cff, { emissive: 0.8 }), Array.from({ length: 90 }, () => ({ p: [0, 0, 0] })));
  ions.castShadow = false;
  const haze = kit.glow(0x6a6cff, 1, 0);
  haze.scale.set(4.6, 1.5, 1);
  haze.position.set(0, 1.15, 0);

  // glass-like fill, with a bump over every post until it is polished
  const fillMat = kit.paint(0xa9c8f5, { roughness: 0.06, metalness: 0.05, opacity: 0.4 });
  const fill = kit.mesh(plain(LX, 1, LZ).translate(0, 0.5, 0), fillMat);
  fill.castShadow = false;
  fill.add(new THREE.LineSegments(new THREE.EdgesGeometry(fill.geometry), new THREE.LineBasicMaterial({ color: 0x5c86c9, transparent: true, opacity: 0.7 })));
  const bumps = kit.instances(new THREE.SphereGeometry(0.17, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), fillMat, posts.map(([x, z]) => ({ p: [x, 0, z] })));
  bumps.castShadow = false;
  const pad = kit.group(
    kit.at(kit.cylinder(0.92, 0.07, kit.paint(0xe9e4d8, { roughness: 0.9 })), 0, 0.035, 0), kit.at(kit.cylinder(0.94, 0.1, 'steelBrushed'), 0, 0.12, 0), kit.at(kit.cylinder(0.16, 1.7, 'steel'), 0, 1.0, 0),
    ...Array.from({ length: 6 }, (_, k) => kit.at(kit.cylinder(0.045, 0.05, 'darkMetal', { seg: 20 }), Math.cos(k * 1.047) * 0.66, 0.19, Math.sin(k * 1.047) * 0.66)),
  );

  // two directions of loops, then a coupler on each crossing
  const flat = [-Math.PI / 2, 0, 0];
  const warp = Array.from({ length: 6 }, (_, k) => [0, 0.36, (k - 2.5) * 0.31]);
  const weft = Array.from({ length: 9 }, (_, k) => [(k - 4) * 0.32, 0.47, 0]);
  const warpLoops = kit.instances(loopGeometry(1.42, 0.1, 0.034, 0.05), nb2, warp.map((p) => ({ p, r: flat })));
  const weftLoops = kit.instances(loopGeometry(0.93, 0.1, 0.034, 0.05), nb, weft.map((p) => ({ p, r: [-Math.PI / 2, 0, Math.PI / 2] })));
  const ties = [];
  warp.forEach(([, , z]) => weft.forEach(([x]) => ties.push([x, 0.545, z])));
  const couplers = kit.instances(plain(0.085, 0.05, 0.085), kit.paint(0xffc33d, { metalness: 0.7, roughness: 0.3, emissive: 0.15 }), ties.map((p) => ({ p })));
  [warpLoops, weftLoops, couplers, post, ions].forEach((o) => { o.frustumCulled = false; });

  const block = kit.group(silicon, lower, skin, upper, post, seam, masks, fill, bumps, warpLoops, weftLoops, couplers);

  // the real plate that the finished chip goes into
  const holder = sampleHolder(kit);
  const patch = weave(kit);
  patch.object.scale.setScalar((CHIP * 0.94) / 6);
  patch.object.position.z = 0.0065;
  holder.chip.add(patch.object);
  const hanger = bake(kit, kit.group(kit.at(kit.cylinder(0.2, 0.16, 'gold', { seg: 6 }), 0, 1.07, -0.04), kit.at(kit.plate(0.61, 0.08, 'gold'), 0, 1.18, -0.04), kit.at(kit.cylinder(0.22, 0.3, 'gold', { seg: 6 }), 0, 1.37, -0.04), kit.at(foil(kit, 0.78, 0.11, 90), 0, 1.6, -0.04)));
  const cans = shields(kit);
  cans.scale.setScalar(1 / PLATE);
  cans.position.y = 0.88 / PLATE;
  const plate = kit.group(holder.plate, holder.chip, holder.wires, holder.sockets, holder.looms, hanger, cans);
  const MID = 0.55; // height of the chip once it hangs in front of the camera
  const total = (o) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count);
  const wiresAll = total(holder.wires);
  const loomsAll = total(holder.looms);

  const m = new THREE.Matrix4();
  const lying = new THREE.Quaternion();
  const facing = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 4)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
  const spinWarp = new THREE.Quaternion().setFromEuler(new THREE.Euler(...flat));
  const spinWeft = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2));
  const v = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const land = (o, s, a, b, y) => { const k = ramp(s, a, b); o.visible = k > 0.001; o.position.y = y + (1 - k) ** 2 * 2.6; };
  const dropIn = (mesh, list, q, s, from, gap) => {
    list.forEach((p, i) => { const k = ramp(s, from + i * gap, from + i * gap + 0.14); mesh.setMatrixAt(i, m.compose(v.set(p[0], p[1] + (1 - k) ** 2 * 1.7, p[2]), q, one)); });
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    object: kit.at(kit.group(block, plate, pad, ions, haze), 0, 0, 0),
    camera: { pos: [2.3, 2.2, 4.6], look: [0, 0.35, 0] },
    shots: [
      { pos: [2.0, 1.75, 4.7], look: [0, 0.32, 0] },
      { pos: [1.2, 2.0, 4.2], look: [0, 0.32, 0] },
      { pos: [-1.7, 2.1, 4.7], look: [0, 0.42, 0] },
      { pos: [-1.5, 2.6, 3.7], look: [0, 0.25, 0] },
      { pos: [0.42, 0.72, 1.62], look: [0, 0.555, 0] },
      { pos: [1.4, 1.4, 8.3], look: [0, 0.44, 0] },
    ],
    update({ s, t }) {
      // 1 stack the sandwich
      land(lower, s, 0.04, 0.32, Y[0]);
      land(skin, s, 0.34, 0.6, Y[1]);
      land(upper, s, 0.62, 0.9, Y[2]);

      // 2 carve the posts
      const etched = ramp(s, 1.34, 1.74);
      const built = s >= 1;
      post.visible = built;
      seam.visible = built;
      upper.scale.y = 1 - etched;
      if (etched >= 1) upper.visible = false;
      if (etched > 0.98) skin.visible = false;
      const masked = ramp(s, 1.04, 1.18) * (1 - ramp(s, 1.82, 1.96));
      masks.visible = masked > 0.01;
      maskMat.opacity = masked * 0.85;
      masks.position.y = (1 - ramp(s, 1.04, 1.18)) * 0.5 + ramp(s, 1.82, 1.96) * 0.4;
      const beam = ramp(s, 1.24, 1.34) * (1 - ramp(s, 1.7, 1.8));
      ions.visible = beam > 0.01;
      haze.visible = ions.visible;
      haze.material.opacity = beam * 0.4;
      if (ions.visible) {
        for (let i = 0; i < ions.count; i++) {
          const f = cycle(t * 0.8 + noise(i));
          ions.setMatrixAt(i, m.makeScale(beam, beam, beam).setPosition((noise(i + 50) - 0.5) * LX * 0.95, lerp(1.5, 0.3, f), (noise(i + 150) - 0.5) * LZ * 0.95));
        }
        ions.instanceMatrix.needsUpdate = true;
      }

      // 3 fill and polish; 4 more fill buries each layer of wire
      const poured = ramp(s, 2.05, 2.36);
      const polished = ramp(s, 2.52, 2.88);
      const top = lerp(lerp(0.02, 0.32, poured), 0.2, polished) + ramp(s, 3.36, 3.48) * 0.1 + ramp(s, 3.78, 3.9) * 0.09;
      fill.visible = poured > 0.01;
      fill.position.y = Y[1];
      fill.scale.y = top;
      bumps.visible = poured > 0.5 && polished < 0.99;
      bumps.position.y = Y[1] + top - 0.02;
      bumps.scale.y = Math.max(0.01, ramp(poured, 0.5, 1) * (1 - polished) * 0.55);
      const onto = ramp(s, 2.4, 2.52) * (1 - ramp(s, 2.9, 3.0));
      pad.visible = onto > 0.01;
      const sweep = (s - 2.46) * 14;
      pad.position.set(Math.sin(sweep) * 0.75, Y[1] + top + (1 - onto) * 2.8, Math.cos(sweep * 0.7) * 0.35);
      pad.rotation.y = t * 2.2;
      warpLoops.visible = s > 3.02;
      weftLoops.visible = s > 3.44;
      couplers.visible = s > 3.82;
      if (warpLoops.visible) dropIn(warpLoops, warp, spinWarp, s, 3.04, 0.035);
      if (weftLoops.visible) dropIn(weftLoops, weft, spinWeft, s, 3.46, 0.024);
      couplers.scale.y = Math.max(0.01, ramp(s, 3.82, 3.92));
      couplers.position.y = 0.545 * (1 - couplers.scale.y);

      // 5 shrink to real proportions and settle into the plate
      const go = ramp(s, 4.03, 4.32);
      block.visible = go < 1;
      block.quaternion.slerpQuaternions(lying, facing, go);
      block.scale.set(lerp(1, CHIP / LX, go), lerp(1, 0.02, go), lerp(1, CHIP / LZ, go));
      block.position.set(0, lerp(0, MID, go), lerp(0, 0.05, go) + Math.sin(go * Math.PI) * 0.3);
      const rise = ramp(s, 4.02, 4.28);
      plate.visible = rise > 0.01;
      plate.position.y = MID - (1 - rise) ** 2 * 5;
      holder.chip.visible = go >= 1;
      const bonded = ramp(s, 4.42, 4.85);
      holder.wires.visible = bonded > 0.01;
      holder.wires.geometry.setDrawRange(0, Math.round((bonded * wiresAll) / 3) * 3);

      // 6 plug in the looms and close the shields
      const plugged = ramp(s, 5.04, 5.48);
      holder.looms.visible = plugged > 0.001;
      holder.looms.geometry.setDrawRange(0, Math.round((plugged * loomsAll) / 3) * 3);
      cans.children.forEach((can, i) => { // the innermost shield goes up first
        const closed = clamp((s - 5.42 - (3 - i) * 0.07) / 0.3);
        can.visible = closed > 0.01;
        can.position.y = -((1 - closed) ** 2) * 2.4;
      });
    },
  };
}

const NX = 121;
const SPAN = 1.9;
const xAt = (i) => -SPAN + (i / (NX - 1)) * SPAN * 2;
/** Energy landscape of one loop. r raises the hill in the middle, h tilts the ground. */
const energy = (x, r, h) => (1 - Math.min(1, r)) * 1.5 * x * x + r * 1.5 * (x * x - 1) ** 2 - h * x;

/** Lowest quantum state in that landscape, solved on a grid: its energy and where the qubit is likely to be found. */
function groundState(r, h) {
  const dx = (2 * SPAN) / (NX - 1);
  const off = -1 / (2 * 3.2 * dx * dx);
  const diag = Array.from({ length: NX }, (_, i) => energy(xAt(i), r, h) - 2 * off);
  let [lo, hi] = [-3, 6];
  for (let k = 0; k < 46; k++) { // count the levels below E, and close in on the first
    const E = (lo + hi) / 2;
    let d = 1;
    let below = 0;
    for (let i = 0; i < NX; i++) { d = diag[i] - E - (i ? (off * off) / d : 0); if (d < 0) below += 1; }
    if (below) hi = E; else lo = E;
  }
  let psi = new Array(NX).fill(1);
  const c = new Array(NX);
  for (let n = 0; n < 4; n++) {
    const b = [...psi];
    for (let i = 0; i < NX; i++) {
      const w = diag[i] - lo + 1e-7 - (i ? off * c[i - 1] : 0);
      c[i] = off / w;
      b[i] = (b[i] - (i ? off * b[i - 1] : 0)) / w;
    }
    for (let i = NX - 2; i >= 0; i--) b[i] -= c[i] * b[i + 1];
    const norm = Math.sqrt(b.reduce((s, x) => s + x * x, 0));
    psi = b.map((x) => x / norm);
  }
  return { E: lo, prob: psi.map((x) => x * x) };
}

const MQ = 65; // positions that split the likelihood into equal shares
function quantiles(prob) {
  const out = new Float32Array(MQ);
  let sum = 0;
  let i = 0;
  for (let q = 0; q < MQ; q++) {
    const goal = 0.004 + (q / (MQ - 1)) * 0.992;
    while (i < NX - 1 && sum + prob[i] < goal) { sum += prob[i]; i += 1; }
    out[q] = xAt(i - 0.5 + (goal - sum) / prob[i]);
  }
  return out;
}

/** A 6 × 3 patch of loops with mixed couplings: its true best pattern, some near misses, and how it settles. */
function puzzle() {
  const [W, D] = [6, 3];
  const n = W * D;
  const bonds = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { if (i + 1 < W) bonds.push([j * W + i, j * W + i + 1]); if (j + 1 < D) bonds.push([j * W + i, (j + 1) * W + i]); }
  const J = bonds.map((_, k) => (noise(k * 2.7 + 4) > 0.5 ? 1 : -1)); // +1 wants a match, -1 wants a difference
  const cost = (bits) => bonds.reduce((e, [a, b], k) => e - J[k] * (((bits >> a) ^ (bits >> b)) & 1 ? -1 : 1), 0);
  let best = [Infinity, 0];
  const near = [];
  for (let bits = 0; bits < 2 ** (n - 1); bits++) { // every pattern, up to flipping all loops at once
    const e = cost(bits);
    if (e < best[0]) best = [e, bits];
    if (bits % 4801 === 7) near.push([e, bits]);
  }
  const spin = (bits, i) => ((bits >> i) & 1 ? -1 : 1);
  const goal = Array.from({ length: n }, (_, i) => spin(best[1], i));
  // average pull on each loop while the quantum blur fades
  const K = 33;
  const path = [];
  let mean = goal.map((g) => g * 0.01);
  for (let k = 0; k < K; k++) {
    const blur = 3.2 * (1 - k / (K - 1)) ** 1.4;
    for (let it = 0; it < 80; it++) {
      const pull = goal.map((g) => g * 0.3);
      bonds.forEach(([a, b], q) => { pull[a] += J[q] * mean[b]; pull[b] += J[q] * mean[a]; });
      mean = mean.map((x, i) => x * 0.5 + 0.5 * (pull[i] / Math.hypot(pull[i], blur + 1e-3)));
    }
    path.push([...mean]);
  }
  const others = near.sort((a, b) => a[0] - b[0]).slice(0, 14).filter((_, i) => i % 2 === 0).slice(0, 6).map(([, bits]) => Array.from({ length: n }, (_, i) => spin(bits, i)));
  return { W, D, n, bonds, J, goal, path, others };
}

/** One loop, its energy landscape, then a patch of loops settling together. */
export function buildCore(kit) {
  const { ramp, lerp, clamp } = kit;
  const blue = new THREE.Color(ZERO);
  const orange = new THREE.Color(ONE);
  const c = new THREE.Color();
  const m = new THREE.Matrix4();

  // --- the loop: a flattened ring of niobium with two junctions, and beads for the current each way round
  const PATH = 240;
  const track = (grow) => Array.from({ length: PATH + 1 }, (_, i) => { // clockwise from above, starting at the back
    const a = (i / PATH) * Math.PI * 2;
    const [sx, sz] = [Math.sin(a), -Math.cos(a)];
    const k = (Math.abs(sx) ** 3.2 + Math.abs(sz) ** 3.2) ** (-1 / 3.2);
    return [sx * k * (1.5 + grow), 0, sz * k * (0.86 + grow)];
  });
  const metal = kit.paint(0x8d9ab8, { metalness: 1, roughness: 0.22 });
  const body = kit.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(track(0).slice(0, PATH).filter((_, i) => i % 3 === 0).map((p) => new THREE.Vector3(...p)), true), 200, 0.13, 14, true), metal);
  body.scale.y = 0.62;
  const junctions = kit.instances(kit.box(0.09, 0.24, 0.36, 'white', 0.02).geometry, kit.paint(0xffffff, { roughness: 0.3, emissive: 0.25 }), [-0.2, 0.2].map((x) => ({ p: [x, 0, 0.86] })));
  const BEADS = 44;
  const lanes = [track(0.075), track(-0.075)];
  const bead = kit.instances(new THREE.SphereGeometry(0.044, 14, 10), new THREE.MeshBasicMaterial(), Array.from({ length: BEADS * 2 }, (_, i) => ({ p: [0, 0, 0], c: i < BEADS ? ZERO : ONE })));
  bead.castShadow = false;
  bead.frustumCulled = false;
  const arrow = (color, up) => {
    const mm = kit.paint(color, { emissive: 0.7, roughness: 0.4 });
    const o = kit.group(kit.at(kit.cylinder(0.05, 0.9, mm, { seg: 20 }), 0, 0.45, 0), kit.at(kit.mesh(new THREE.ConeGeometry(0.14, 0.32, 28), mm), 0, 1.02, 0));
    if (!up) o.rotation.x = Math.PI;
    return o;
  };
  const flux = [arrow(ZERO, false), arrow(ONE, true)];
  const loop = kit.group(body, junctions, bead, ...flux);
  const current = (t, share) => {
    for (let i = 0; i < BEADS * 2; i++) {
      const one = i >= BEADS;
      const turn = cycle(t * 0.09 + (i % BEADS) / BEADS) * PATH;
      const lane = lanes[one ? 1 : 0];
      const p = lane[Math.floor(one ? PATH - turn : turn)];
      const k = Math.sqrt(one ? share : 1 - share);
      bead.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p[0], 0.1, p[2]));
    }
    bead.instanceMatrix.needsUpdate = true;
    flux.forEach((o, i) => { const k = i ? share : 1 - share; o.visible = k > 0.02; o.scale.setScalar(Math.max(0.01, Math.sqrt(k))); });
  };

  // --- the landscape: exact ground states along the path, solved once and blended between frames
  const K = 41;
  const at = (u, tilt) => (tilt ? [1 + u * 0.4, 0.95 * u ** 2.2] : [u, 0]);
  const table = [0, 1].map((tilt) => Array.from({ length: K }, (_, k) => {
    const [r, h] = at(k / (K - 1), tilt);
    const { E, prob } = groundState(r, h);
    return { E, q: quantiles(prob), one: prob.reduce((s, p, i) => s + (xAt(i) > 0 ? p : 0), 0) };
  }));
  const [SX, SY, DEPTH] = [1.35, 0.62, 0.95];
  const RIM = 2.9; // the picture stops where the walls reach this height
  const wallAt = (dir, r, h) => { let [lo, hi] = [1.1, SPAN]; for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; if (energy(dir * mid, r, h) < RIM) lo = mid; else hi = mid; } return dir * lo; };
  const ROWS = 4; // back edge, front edge, then the front edge again and the floor for the cut face
  const pos = new Float32Array(NX * ROWS * 3);
  const nor = new Float32Array(NX * ROWS * 3);
  const col = new Float32Array(NX * ROWS * 3);
  const index = [];
  for (let i = 0; i < NX; i++) {
    const x = xAt(i);
    const side = clamp(Math.abs(x) * 1.3);
    c.set(0x3b4a78).lerp(x < 0 ? blue : orange, side * 0.75);
    for (let row = 0; row < ROWS; row++) {
      const k = (row * NX + i) * 3;
      pos[k] = x * SX;
      pos[k + 1] = -0.6;
      pos[k + 2] = row ? DEPTH : -DEPTH;
      nor[k + 2] = row > 1 ? 1 : 0;
      const dim = row === 3 ? 0.12 : 1;
      col.set([c.r * dim, c.g * dim, c.b * dim], k);
      if (i && (row === 1 || row === 3)) { const a = row * NX + i; index.push(a - NX - 1, a - 1, a - NX, a - 1, a, a - NX); }
    }
  }
  const landGeo = new THREE.BufferGeometry();
  landGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  landGeo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  landGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  landGeo.setIndex(index);
  const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const land = new THREE.Mesh(landGeo, landMat);
  land.frustumCulled = false;
  const LINES = 9;
  const linePos = new Float32Array(LINES * NX * 3);
  const lineIndex = [];
  for (let l = 0; l < LINES; l++) for (let i = 0; i < NX; i++) { const k = l * NX + i; linePos[k * 3] = xAt(i) * SX; linePos[k * 3 + 2] = lerp(-DEPTH, DEPTH, l / (LINES - 1)); if (i) lineIndex.push(k - 1, k); }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setIndex(lineIndex);
  const contour = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0xc9d8ff, transparent: true, opacity: 0.34 }));
  contour.frustumCulled = false;
  const SWARM = 460;
  const swarm = kit.instances(new THREE.SphereGeometry(0.026, 10, 8), new THREE.MeshBasicMaterial(), Array.from({ length: SWARM }, () => ({ p: [0, 0, 0], c: 0xffffff })));
  swarm.castShadow = false;
  swarm.frustumCulled = false;
  const scene2 = kit.group(land, contour, swarm);

  const landscape = (t, tilt, u) => {
    const [r, h] = at(u, tilt);
    const f = u * (K - 1);
    const k0 = Math.min(K - 2, Math.floor(f));
    const [A, B, w] = [table[tilt][k0], table[tilt][k0 + 1], f - k0];
    const E = lerp(A.E, B.E, w);
    const [left, right] = [wallAt(-1, r, h), wallAt(1, r, h)];
    for (let i = 0; i < NX; i++) {
      const x = i < NX / 2 ? lerp(left, 0, i / ((NX - 1) / 2)) : lerp(0, right, i / ((NX - 1) / 2) - 1);
      const y = energy(x, r, h) * SY;
      const slope = ((energy(x + 0.01, r, h) - energy(x - 0.01, r, h)) * SY) / (0.02 * SX);
      const len = Math.hypot(slope, 1);
      for (let row = 0; row < ROWS; row++) pos[(row * NX + i) * 3] = x * SX;
      for (let l = 0; l < LINES; l++) linePos[(l * NX + i) * 3] = x * SX;
      for (let row = 0; row < 3; row++) pos[(row * NX + i) * 3 + 1] = y;
      for (let row = 0; row < 2; row++) { nor[(row * NX + i) * 3] = -slope / len; nor[(row * NX + i) * 3 + 1] = 1 / len; }
      for (let l = 0; l < LINES; l++) linePos[(l * NX + i) * 3 + 1] = y + 0.004;
    }
    landGeo.attributes.position.needsUpdate = true;
    landGeo.attributes.normal.needsUpdate = true;
    lineGeo.attributes.position.needsUpdate = true;
    for (let i = 0; i < SWARM; i++) { // each dot keeps its share of the likelihood, so it flows as the state changes
      const q = clamp(noise(i) + 0.02 * Math.sin(t * 1.3 + i)) * (MQ - 1);
      const q0 = Math.min(MQ - 2, Math.floor(q));
      const x = lerp(lerp(A.q[q0], A.q[q0 + 1], q - q0), lerp(B.q[q0], B.q[q0 + 1], q - q0), w);
      const floor = Math.min(energy(x, r, h), E);
      const y = lerp(floor, E, 0.12 + 0.88 * noise(i + 700)) * SY + 0.03;
      swarm.setMatrixAt(i, m.makeTranslation(x * SX, y, (noise(i + 300) - 0.5) * DEPTH * 1.7));
      swarm.setColorAt(i, c.set(0xffffff).lerp(x < 0 ? blue : orange, clamp(Math.abs(x) * 2.2)));
    }
    swarm.instanceMatrix.needsUpdate = true;
    swarm.instanceColor.needsUpdate = true;
    return lerp(A.one, B.one, w);
  };

  // --- the patch
  const P = puzzle();
  const GAP = 1.02;
  const cell = (i) => [(i % P.W - (P.W - 1) / 2) * GAP, (Math.floor(i / P.W) - (P.D - 1) / 2) * GAP];
  const RB = 16;
  const rings = kit.instances(new THREE.TorusGeometry(0.3, 0.035, 10, 48).rotateX(Math.PI / 2), metal, P.goal.map((_, i) => ({ p: [cell(i)[0], 0, cell(i)[1]] })));
  const discs = kit.instances(new THREE.CylinderGeometry(0.235, 0.235, 0.03, 40), kit.paint(0xffffff, { roughness: 0.45, emissive: 0 }), P.goal.map((_, i) => ({ p: [cell(i)[0], 0, cell(i)[1]], c: 0xffffff })));
  const flow = kit.instances(new THREE.SphereGeometry(0.036, 10, 8), new THREE.MeshBasicMaterial(), Array.from({ length: P.n * RB }, () => ({ p: [0, 0, 0], c: ZERO })));
  flow.castShadow = false;
  flow.frustumCulled = false;
  const barList = P.bonds.flatMap(([a, b], k) => { // a whole bar wants a match, a broken bar wants a difference
    const [p, q] = [cell(a), cell(b)];
    const r = [0, p[1] === q[1] ? 0 : Math.PI / 2, 0];
    const mid = [(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2];
    const dir = p[1] === q[1] ? [1, 0] : [0, 1];
    return P.J[k] > 0 ? [{ p: mid, r, s: [0.34, 1, 1], k }] : [-1, 1].map((d) => ({ p: [mid[0] + dir[0] * d * 0.115, 0, mid[2] + dir[1] * d * 0.115], r, s: [0.11, 1, 1], k }));
  });
  const bars = kit.instances(plain(1, 0.05, 0.075), kit.paint(0xffffff, { metalness: 0.3, roughness: 0.4 }), barList.map((b) => ({ ...b, c: 0x8892ad })));
  const base = kit.at(kit.box(P.W * GAP + 0.2, 0.08, P.D * GAP + 0.2, kit.paint(0x1a2440, { metalness: 0.8, roughness: 0.35 }), 0.03), 0, -0.12, 0);

  // reading out: a digit over every loop, and small pictures of other runs behind
  const digit = (text, color) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: kit.texture(96, 128, (g, w, h) => { g.fillStyle = color; g.font = `600 ${h * 0.86}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h * 0.54); }) });
  const lean = -Math.PI / 2;
  const digits = [1, -1].map((want) => {
    const list = P.goal.map((g, i) => [g, i]).filter(([g]) => g === want).map(([, i]) => i);
    const o = kit.instances(new THREE.PlaneGeometry(0.3, 0.4), digit(want > 0 ? '0' : '1', '#ffffff'), list.map((i) => ({ p: [cell(i)[0], 0.05, cell(i)[1]], r: [lean, 0, 0] })));
    o.castShadow = false;
    o.receiveShadow = false;
    o.userData.list = list;
    return o;
  });
  const runs = [...P.others.slice(0, 3), P.goal, ...P.others.slice(3)];
  const [PX, TILES] = [0.142, runs.length];
  const tiles = kit.instances(plain(PX * 0.86, PX * 0.86, 0.05), new THREE.MeshBasicMaterial(), runs.flatMap((run) => run.map((g) => ({ p: [0, 0, 0], c: g > 0 ? ZERO : ONE }))));
  tiles.frustumCulled = false;
  const frame = kit.group(...[-1, 1].flatMap((d) => [kit.at(kit.box(1.03, 0.035, 0.07, 'gold', 0.01), 0, d * 0.28, 0), kit.at(kit.box(0.035, 0.595, 0.07, 'gold', 0.01), d * 0.497, 0, 0)]));
  const sweepBar = kit.beam([0, 0.02, -1.75], [0, 0.02, 1.75], { color: 0xdfe9ff, r: 0.07, k: 0 });
  const patch = kit.group(rings, discs, flow, bars, base, ...digits, tiles, frame, sweepBar);

  const size = new THREE.Vector3();
  const white = new THREE.Color(0xf4f7ff);
  const dull = new THREE.Color(0x4b5570);
  const upset = new THREE.Color(0x7d4350);
  const settle = (t, u, certain) => {
    const f = u * (P.path.length - 1);
    const k0 = Math.min(P.path.length - 2, Math.floor(f));
    const mean = (i) => lerp(lerp(P.path[k0][i], P.path[k0 + 1][i], f - k0), P.goal[i], certain);
    for (let i = 0; i < P.n; i++) {
      const p0 = (1 + mean(i)) / 2;
      const [x, z] = cell(i);
      discs.setColorAt(i, c.copy(dull).lerp(mean(i) > 0 ? blue : orange, Math.abs(mean(i))));
      for (let b = 0; b < RB; b++) {
        const zero = b < Math.round(p0 * RB);
        const a = (b / RB) * Math.PI * 2 + t * (zero ? 0.9 : -0.9);
        flow.setMatrixAt(i * RB + b, m.makeTranslation(x + Math.sin(a) * 0.3, 0.05, z - Math.cos(a) * 0.3));
        flow.setColorAt(i * RB + b, zero ? blue : orange);
      }
    }
    barList.forEach(({ k }, n) => {
      const [a, b] = P.bonds[k];
      const happy = P.J[k] * mean(a) * mean(b);
      bars.setColorAt(n, c.copy(dull).lerp(happy > 0 ? white : upset, Math.abs(happy)));
    });
    [discs, flow, bars].forEach((o) => { o.instanceColor.needsUpdate = true; });
    flow.instanceMatrix.needsUpdate = true;
  };

  return {
    object: kit.group(loop, scene2, patch),
    camera: { pos: [0, 2.6, 6.6], look: [0, 0.2, 0] },
    shots: [
      { pos: [0.5, 2.9, 5.3], look: [0, 0.02, 0] },
      { pos: [0.7, 2.1, 7.1], look: [0, 0.25, 0] },
      { pos: [-0.7, 2.0, 6.9], look: [0, 0.2, 0] },
      { pos: [0.6, 5.6, 6.5], look: [0, -0.05, 0.05] },
      { pos: [0, 5.0, 7.9], look: [0, 0.35, -0.5] },
    ],
    update({ step, p, t }) {
      const single = step < 3;
      loop.visible = single;
      scene2.visible = step === 1 || step === 2;
      patch.visible = !single;
      if (step === 0) { // first one way, then the other, then both
        const other = ramp(p, 0.26, 0.42);
        const both = ramp(p, 0.58, 0.78);
        loop.position.set(0, 0, 0);
        loop.scale.setScalar(1.12);
        current(t, lerp(other, 0.5, both));
      } else if (single) {
        const place = step === 1 ? ramp(p, 0, 0.16) : 1;
        loop.position.set(0, lerp(0, -0.98, place), lerp(0, 0.95, place));
        loop.scale.setScalar(lerp(1.12, 0.46, place));
        scene2.position.y = lerp(-2.4, 0, place);
        const u = step === 1 ? ramp(p, 0.24, 0.9) : ramp(p, 0.08, 0.88);
        current(t, landscape(t, step - 1, u));
      } else {
        const u = step === 3 ? ramp(p, 0.08, 0.9) : 1;
        const scan = step === 4 ? clamp((p - 0.06) / 0.36) : 0;
        settle(t, u, step === 4 ? ramp(p, 0, 0.1) : 0);
        const edge = lerp(-3.3, 3.3, scan);
        sweepBar.position.x = edge;
        sweepBar.intensity(scan > 0 && scan < 1 ? 0.9 : 0);
        digits.forEach((o) => {
          o.visible = scan > 0;
          o.userData.list.forEach((i, n) => {
            const [x, z] = cell(i);
            const k = Math.max(0.0001, ramp(edge, x, x + 0.45));
            o.setMatrixAt(n, m.makeRotationX(lean).scale(size.setScalar(k)).setPosition(x, 0.03, z));
          });
          o.instanceMatrix.needsUpdate = true;
        });
        tiles.visible = step === 4 && p > 0.44;
        frame.visible = step === 4 && p > 0.82;
        if (tiles.visible) {
          const crown = ramp(p, 0.8, 0.92);
          for (let r = 0; r < TILES; r++) {
            const k = ramp(p, 0.45 + r * 0.04, 0.53 + r * 0.04);
            const best = runs[r] === P.goal;
            for (let i = 0; i < P.n; i++) {
              const x = (r - (TILES - 1) / 2) * 1.08 + (i % P.W - (P.W - 1) / 2) * PX;
              const y = 1.12 + (best ? crown * 0.3 : 0) - (Math.floor(i / P.W) - 1) * PX + (1 - k) * 0.6;
              tiles.setMatrixAt(r * P.n + i, m.makeScale(Math.max(0.0001, k), Math.max(0.0001, k), 1).setPosition(x, y, -2.0));
            }
          }
          tiles.instanceMatrix.needsUpdate = true;
          frame.position.set(0, 1.12 + crown * 0.3, -2.0);
          frame.scale.setScalar(Math.max(0.01, crown));
        }
      }
    },
  };
}
