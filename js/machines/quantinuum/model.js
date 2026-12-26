// Quantinuum Helios. The trap follows Fig. 2 of the Helios paper (arXiv 2511.05465): a storage ring, one X-shaped
// junction and two straight legs. The ring is drawn larger than its true 2.8 mm so that it reads at page size.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three';
import { loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('quantinuum-dark');
const TEAL = 0x7df0ff; // barium fluoresces at 493 nm
const GREEN = 0x2cff62; // 515 nm gate light
const VIOLET = 0x8a6bff; // stand-in for 369 nm cooling light, which the eye cannot see
const ZERO = 0x5b9dff;
const ONE = 0xff9a4d;

/* ---------- Trap layout, in chip units ---------- */

const RING = { x: -2.44, r: 2.1, open: 0.3 };
const LEG = 0.48; // half the distance between the legs
const PITCH = 0.96; // distance between gate zones, so 45° beams cross a zone in both legs
const ZONES = [0, 1, 2, 3].map((i) => 2.35 + i * PITCH);
const LEG_END = 8.6;
const ION_Y = 0.13;

/** Pale gold with a little diffuse in it, so flat faces do not go black in a dark studio. */
const satin = (kit, color = 0xf2d49a, o = {}) => kit.paint(color, { metalness: 0.78, roughness: 0.3, emissive: 0.07, ...o });

/** Evenly spaced samples along a smooth curve in the chip plane: { n, len, at(s, out) }. */
function track(points) {
  const c = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  c.arcLengthDivisions = 1200;
  const len = c.getLength();
  const n = Math.round(len * 40);
  const xs = new Float32Array(n + 1);
  const zs = new Float32Array(n + 1);
  c.getSpacedPoints(n).forEach((p, i) => { xs[i] = p.x; zs[i] = p.z; });
  return {
    len,
    /** Writes [x, z, unit tangent x, unit tangent z] at distance s. */
    at(s, out) {
      const f = Math.min(n - 1e-4, Math.max(0, (s / len) * n));
      const i = Math.floor(f);
      const k = f - i;
      const dx = xs[i + 1] - xs[i];
      const dz = zs[i + 1] - zs[i];
      const d = Math.hypot(dx, dz) || 1;
      out[0] = xs[i] + dx * k;
      out[1] = zs[i] + dz * k;
      out[2] = dx / d;
      out[3] = dz / d;
      return out;
    },
  };
}

const NECK = [[0, 0], [-0.2, 0.2], [-0.36, 0.38], [-0.43, 0.56]];
const ringPoints = () => {
  const pts = [...NECK];
  for (let i = 1; i < 60; i++) {
    const a = RING.open + (i / 60) * (Math.PI * 2 - 2 * RING.open);
    pts.push([RING.x + RING.r * Math.cos(a), RING.r * Math.sin(a)]);
  }
  return [...pts, ...NECK.map(([x, z]) => [x, -z]).reverse()];
};
const legPoints = (side) => [[0, 0], [0.2, 0.2 * side], [0.38, 0.38 * side], [0.62, LEG * side], [1.2, LEG * side],
  [3, LEG * side], [5, LEG * side], [7, LEG * side], [LEG_END, LEG * side]];

const makeTracks = () => ({ ring: track(ringPoints()), legs: [track(legPoints(-1)), track(legPoints(1))] });

/** Rectangular strip swept along a track at a sideways offset: the radio-frequency rails. */
function strip(tr, offset, width, y, h, from = 0, to = tr.len) {
  const n = Math.max(2, Math.round((to - from) * 14));
  const pos = [];
  const nor = [];
  const idx = [];
  const p = [0, 0, 0, 0];
  const a = offset - width / 2;
  const b = offset + width / 2;
  for (let i = 0; i <= n; i++) {
    tr.at(from + ((to - from) * i) / n, p);
    const [nx, nz] = [-p[3], p[2]];
    const put = (o, yy, N) => { pos.push(p[0] + nx * o, yy, p[1] + nz * o); nor.push(...N); };
    put(a, y + h, [0, 1, 0]); put(b, y + h, [0, 1, 0]);
    put(a, y, [-nx, 0, -nz]); put(a, y + h, [-nx, 0, -nz]);
    put(b, y + h, [nx, 0, nz]); put(b, y, [nx, 0, nz]);
    if (i) {
      const q = i * 6;
      [0, 2, 4].forEach((k) => { const u = q - 6 + k; const v = q + k; idx.push(u, u + 1, v, u + 1, v + 1, v); });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const byX = (a, b) => a.p[0] - b.p[0];
/** Reorder triangles from left to right, so a draw range can reveal them behind a moving line. */
function sortedByX(g) {
  const { index, attributes: { position } } = g;
  const tri = Array.from({ length: index.count / 3 }, (_, i) => [index.getX(i * 3), index.getX(i * 3 + 1), index.getX(i * 3 + 2)]);
  tri.sort((a, b) => position.getX(a[0]) - position.getX(b[0]));
  g.setIndex(tri.flat());
  return g;
}

/* ---------- The trap chip ---------- */

const CHIP = { x0: -6, x1: 10.2, z: 5.3 };
const MESA = [[-6, -5.3], [-5.2, -5.3], [-4.4, -3], [-0.6, -3], [0.6, -1.9], [7.4, -1.9], [9.1, -5.3], [10.2, -5.3]];
const mesaOutline = [...MESA, ...MESA.map(([x, z]) => [x, -z]).reverse()];

/** Fan-out wiring: hundreds of fine lines from the electrodes to the bond pads, painted in gold. */
function drawWiring(g, w, h, lower) {
  const X = (x) => ((x - CHIP.x0) / (CHIP.x1 - CHIP.x0)) * w;
  const Y = (z) => ((z + CHIP.z) / (2 * CHIP.z)) * h;
  const sheen = g.createLinearGradient(0, 0, w, h);
  (lower ? ['#8c7446', '#c2a467', '#7d673d', '#b3955a'] : ['#d9bd86', '#f6e2b4', '#c3a266', '#f1d9a5', '#b0935a'])
    .forEach((c, i, all) => sheen.addColorStop(i / (all.length - 1), c));
  g.fillStyle = sheen;
  g.fillRect(0, 0, w, h);
  g.lineJoin = 'round';
  const line = (pts, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
    g.stroke();
  };
  const facet = (pts, color) => {
    g.fillStyle = color;
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
    g.fill();
  };
  [-1, 1].forEach((s) => {
    facet([[0.4, s * 0.9], [6.6, s * 0.9], [9.6, s * 5.1], [2.6, s * 5.1]], s > 0 ? 'rgba(255,236,190,.28)' : 'rgba(70,46,14,.26)');
    facet([[-4.9, s * 2.3], [-0.9, s * 2.75], [-2, s * 5.1], [-5.9, s * 5.1]], s > 0 ? 'rgba(60,40,12,.24)' : 'rgba(255,238,200,.25)');
    const pair = (pts, k) => { // dark gap with a bright lip, so each trace reads as an edge
      line(pts, w * 0.0009, 'rgba(58,37,10,.72)');
      if (k % 2) line(pts.map(([x, z]) => [x + 0.02, z]), w * 0.0005, 'rgba(255,246,220,.55)');
    };
    for (let i = 0; i < 74; i++) { // legs to the long edges
      const f = i / 73;
      pair([[1 + f * 7.2, s * 0.92], [1 + f * 7.2, s * (1 + Math.abs(f - 0.5) * 0.7)], [-0.2 + f * 9.9, s * 4.6], [-0.2 + f * 9.9, s * 5.3]], i);
    }
    for (let i = 0; i < 46; i++) { // ring to the near corners
      const f = i / 45;
      const a = 0.55 + f * 1.75;
      const r = RING.r + 0.42;
      pair([[RING.x + r * Math.cos(a), s * r * Math.sin(a)], [RING.x + (r + 0.35) * Math.cos(a), s * (r + 0.35) * Math.sin(a)],
        [-0.7 - f * 4.7, s * 4.6], [-0.7 - f * 4.7, s * 5.3]], i);
    }
    for (let i = 0; i < 16; i++) { // short edges
      const f = i / 15;
      pair([[8.8, s * (0.25 + f * 0.5)], [9.4, s * (0.3 + f * 3.6)], [10.2, s * (0.3 + f * 3.6)]], i);
      const a = Math.PI - f * 0.78;
      const r = RING.r + 0.42;
      pair([[RING.x + r * Math.cos(a), s * r * Math.sin(a)], [-5.5, s * (0.12 + f * 3.9)], [-6, s * (0.12 + f * 3.9)]], i);
    }
  });
  if (!lower) {
    g.fillStyle = 'rgba(255,240,205,.9)';
    for (let i = 0; i < 150; i++) {
      const x = CHIP.x0 + ((i + 0.5) / 150) * (CHIP.x1 - CHIP.x0);
      [-1, 1].forEach((s) => g.fillRect(X(x) - w * 0.0016, Y(s * 5.1) - h * 0.012, w * 0.0032, h * 0.024));
    }
  }
}

function flatShape(outline) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    g.attributes.uv.setXY(i, (p.getX(i) - CHIP.x0) / (CHIP.x1 - CHIP.x0), (p.getY(i) + CHIP.z) / (2 * CHIP.z));
  }
  return g.rotateX(-Math.PI / 2);
}

/**
 * The trap, surface at y = 0. Groups: base (lower tier), mesa (upper tier with wiring), electrodes, bonds.
 * Only the electrodes near the ions are modelled; there are 1,228 on the real chip.
 */
function makeTrap(kit, tracks) {
  const { mesh, at, instances } = kit;
  const gold = satin(kit, 0xf4d799);
  const wall = satin(kit, 0xe3bd74, { roughness: 0.34 });
  const pale = satin(kit, 0xfff0cd, { roughness: 0.28 });
  const mint = satin(kit, 0x8fe9d8, { metalness: 0.45, emissive: 0.16 });
  const top = (lower) => {
    const map = kit.texture(lower ? 1024 : 2304, lower ? 646 : 1454, (g, w, h) => drawWiring(g, w, h, lower));
    return new THREE.MeshStandardMaterial({ map, metalness: 0.62, roughness: 0.4, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: lower ? 0.07 : 0.14 });
  };
  const length = CHIP.x1 - CHIP.x0;
  const mid = (CHIP.x0 + CHIP.x1) / 2;
  const rect = [[CHIP.x0, -CHIP.z], [CHIP.x1, -CHIP.z], [CHIP.x1, CHIP.z], [CHIP.x0, CHIP.z]];

  const base = kit.group(
    at(kit.box(length, 0.5, CHIP.z * 2, wall, 0.03), mid, -1.05, 0),
    at(mesh(flatShape(rect), top(true)), 0, -0.795, 0),
  );
  const body = new THREE.ExtrudeGeometry(new THREE.Shape(mesaOutline.map(([x, z]) => new THREE.Vector2(x, -z))), {
    depth: 0.76, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2,
  }).rotateX(-Math.PI / 2);
  const mesa = kit.group(at(mesh(body, wall), 0, -0.79, 0), at(mesh(flatShape(mesaOutline), top(false)), 0, -0.005, 0));

  const rails = [];
  const pads = [];
  const lit = [];
  const outer = [];
  const p = [0, 0, 0, 0];
  const lay = (tr, from, to, zoneAt) => {
    rails.push(strip(tr, 0.125, 0.07, 0, 0.026, from, to), strip(tr, -0.125, 0.07, 0, 0.026, from, to));
    const n = Math.round((to - from) / 0.112);
    for (let i = 0; i < n; i++) {
      const s = from + ((i + 0.5) / n) * (to - from);
      tr.at(s, p);
      const r = [0, -Math.atan2(p[3], p[2]), 0];
      (zoneAt && zoneAt(p[0]) ? lit : pads).push({ p: [p[0], 0.006, p[1]], r });
      [-1, 1].forEach((k) => outer.push({ p: [p[0] - p[3] * 0.25 * k, 0.006, p[1] + p[2] * 0.25 * k], r }));
    }
  };
  const inZone = (x) => ZONES.some((z) => Math.abs(x - z) < 0.3);
  lay(tracks.ring, 0.2, tracks.ring.len - 0.2);
  tracks.legs.forEach((l) => lay(l, 0.2, l.len, inZone));
  const electrodes = kit.group(
    mesh(sortedByX(kit.mergeGeometries(rails)), pale),
    instances(new THREE.BoxGeometry(0.096, 0.02, 0.15), gold, pads.sort(byX)),
    instances(new THREE.BoxGeometry(0.096, 0.026, 0.15), mint, lit.sort(byX)),
    instances(new THREE.BoxGeometry(0.096, 0.02, 0.145), gold, outer.sort(byX)),
    instances(new THREE.BoxGeometry(0.12, 0.022, 0.12), pale, [[0.163, 0], [-0.163, 0], [0, 0.163], [0, -0.163]]
      .map(([x, z]) => ({ p: [x, 0.006, z], r: [0, Math.PI / 4, 0] }))),
    at(kit.box(0.09, 0.022, 0.09, gold, 0), 0, 0.006, 0),
  );
  electrodes.children.forEach((o) => { o.castShadow = false; });

  const wires = [];
  const arc = new THREE.TorusGeometry(0.42, 0.022, 5, 12, Math.PI);
  for (let i = 0; i < 74; i++) {
    const x = CHIP.x0 + ((i + 0.5) / 74) * length;
    [-1, 1].forEach((s) => wires.push({ p: [x, -0.95 + (i % 2) * 0.05, s * (CHIP.z + 0.25)], r: [0, Math.PI / 2, 0], s: [1, 1.25, 1] }));
  }
  for (let i = 0; i < 44; i++) {
    const z = -CHIP.z + ((i + 0.5) / 44) * CHIP.z * 2;
    [CHIP.x0 - 0.25, CHIP.x1 + 0.25].forEach((x) => wires.push({ p: [x, -0.95, z], s: [1, 1.25, 1] }));
  }
  const bonds = instances(arc, satin(kit, 0xf4d799), wires);
  bonds.castShadow = false;
  const dimmable = [...base.children, ...mesa.children, bonds].map((o) => [o.material, o.material.color.clone(), o.material.emissiveIntensity]);
  /** Turn the studio down on the chip (0 to 1) so the ions and tracks stand out behind text. */
  const night = new THREE.Color(0x07282c);
  const dim = (k) => dimmable.forEach(([m, c, e]) => { m.color.copy(c).lerp(night, 0.88 * k); m.emissiveIntensity = e * (1 - 0.8 * k); });
  return { object: kit.group(base, mesa, electrodes, bonds), base, mesa, electrodes, bonds, dim, wireCount: wires.length };
}

/** Black carrier with gold bond fingers, sized to the trap. Its top face is y = −1.3 in chip units. */
function makeCarrier(kit) {
  const fingers = [];
  const { x0, x1, z } = CHIP;
  for (let i = 0; i < 74; i++) {
    const x = x0 + ((i + 0.5) / 74) * (x1 - x0);
    [-1, 1].forEach((s) => fingers.push({ p: [x, -1.29, s * (z + 1.05)], r: [0, Math.PI / 2, 0] }));
  }
  for (let i = 0; i < 44; i++) {
    const zz = -z + ((i + 0.5) / 44) * z * 2;
    [x0 - 1.05, x1 + 1.05].forEach((x) => fingers.push({ p: [x, -1.29, zz] }));
  }
  const slab = kit.paint(0x353d42, { metalness: 0.25, roughness: 0.42, emissive: 0.1 });
  return kit.group(
    kit.at(kit.box(20, 1, 16.2, slab, 0.16), 2.1, -1.81, 0),
    kit.instances(new THREE.BoxGeometry(0.62, 0.03, 0.11), 'gold', fingers),
  );
}

/* ---------- 98 ions on a timetable ---------- */

const N = 98;
const BATCH = 16;
const BEAT = 2.6; // seconds per batch
const BEATS = 11;
const HOME = 0.3; // stop short of the junction
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * k * (k * (6 * k - 15) + 10); };

/**
 * Positions of all 98 ions as a pure function of time. The ring turns like a conveyor and hands over 16 ions at a
 * time; they wait in the cache, meet the lasers, retire to the far end of the legs, then all file back into the ring.
 */
function timetable(tracks) {
  const ringLen = tracks.ring.len - 2 * HOME;
  const gap = ringLen / N;
  const slot = (k) => tracks.ring.len - HOME - (k + 0.5) * gap;
  const legS = (x) => tracks.legs[0].len - (LEG_END - x);
  const cache = (j) => legS(0.78 + (7 - j) * 0.135);
  const logic = (j) => legS(ZONES[3 - Math.floor(j / 2)] + (j % 2 ? -0.045 : 0.045));
  const store = (b, j) => legS(LEG_END - 0.12 - ((b * 8 + j) % 24) * 0.055 - (b >= 3 ? 1.36 : 0));
  const tmp = [0, 0, 0, 0];

  const place = (k, time, out) => {
    const beat = ((time / BEAT) % BEATS + BEATS) % BEATS;
    const b = Math.floor(k / BATCH);
    const i = k % BATCH;
    const j = i >> 1; // place in its leg, front first
    const side = i % 2;
    if (b === 6 || beat < b) { // still in the ring
      let s = slot(k);
      for (let q = 0; q < Math.min(6, beat); q++) s += BATCH * gap * smooth((beat - q) / 0.5);
      tracks.ring.at(Math.min(tracks.ring.len, s), out);
      return out;
    }
    const leg = tracks.legs[side];
    const x = beat - b;
    const late = (i / BATCH) * 0.3;
    if (beat < 8.4) {
      const enter = smooth((x - 0.02 - late) / 0.5);
      if (enter < 1) { // ring → junction → cache
        const s0 = slot(k) + b * BATCH * gap;
        const total = tracks.ring.len - s0 + cache(j);
        const s = s0 + total * enter;
        if (s < tracks.ring.len) return tracks.ring.at(s, out);
        return leg.at(s - tracks.ring.len, out);
      }
      const toLogic = smooth((x - 1 - j * 0.02) / 0.32);
      const toStore = smooth((x - 1.92 - j * 0.02) / 0.34);
      return leg.at(cache(j) + (logic(j) - cache(j)) * toLogic + (store(b, j) - logic(j)) * toStore, out);
    }
    // everyone files back, last in first out, and refills the ring from its lower neck
    const rank = (5 - b) * BATCH + (7 - j) * 2 + side;
    const go = smooth((beat - 8.4 - (rank / 96) * 0.9) / 1.6);
    const s1 = slot(2 + rank);
    const total = store(b, j) + s1;
    const s = total * go;
    if (s < store(b, j)) return leg.at(store(b, j) - s, out);
    return tracks.ring.at(s - store(b, j), out);
  };
  /** How strongly the gate lasers shine: once a batch has settled in the logic zones. */
  const gate = (time) => {
    const beat = ((time / BEAT) % BEATS + BEATS) % BEATS;
    if (beat < 1 || beat > 7) return 0;
    const f = beat % 1;
    return smooth((f - 0.42) / 0.1) * (1 - smooth((f - 0.8) / 0.1));
  };
  return { place, gate, tmp };
}

/** Glowing ions as one instanced mesh plus one point cloud. set(i, x, y, z) then flush(). */
function makeIons(kit, n, { r = 0.03, size = 0.032, color = TEAL } = {}) {
  const balls = kit.instances(new THREE.SphereGeometry(r, 12, 8), kit.paint(color, { emissive: 1.5, roughness: 0.4 }),
    Array.from({ length: n }, () => ({ p: [0, 0, 0] })));
  balls.castShadow = false;
  balls.receiveShadow = false;
  balls.frustumCulled = false;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const dots = new THREE.Points(geo, new THREE.PointsMaterial({
    map: kit.glow(color).material.map, color, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  dots.frustumCulled = false;
  const m = new THREE.Matrix4();
  return {
    object: kit.group(balls, dots),
    balls,
    dots,
    set(i, x, y, z) { m.makeTranslation(x, y, z); balls.setMatrixAt(i, m); geo.attributes.position.setXYZ(i, x, y, z); },
    flush() { balls.instanceMatrix.needsUpdate = true; geo.attributes.position.needsUpdate = true; },
  };
}

/** The 515 nm gate beams: parallel to the chip at ±45°, each crossing one zone in each leg. */
function makeGateBeams(kit, reach = 2.7) {
  const beams = [];
  [0, 2].forEach((z) => [1, -1].forEach((s) => {
    const x = ZONES[z] + PITCH / 2;
    beams.push(kit.beam([x - reach, ION_Y, -reach * s], [x + reach, ION_Y, reach * s], { color: GREEN, r: 0.03, k: 0.8 }));
  }));
  return { object: kit.group(...beams), beams, set(k) { beams.forEach((b) => b.intensity(k)); } };
}

/* ---------- The cold stage the chip bolts to ---------- */

const octagon = (r, cut) => [[-r, -r + cut], [-r + cut, -r], [r - cut, -r], [r, -r + cut], [r, r - cut], [r - cut, r], [-r + cut, r], [-r, r - cut]];
function platter(kit, outline, h, m, hole = 0) {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  if (hole) s.holes.push(new THREE.Path(octagon(hole, hole * 0.3).reverse().map(([x, z]) => new THREE.Vector2(x, z))));
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.025, 0);
  return kit.mesh(g, m);
}

function makeStage(kit) {
  const { at, cylinder, lathe, instances } = kit;
  const steel = kit.paint(0x6a747d, { metalness: 0.75, roughness: 0.38 });
  const gold = satin(kit, 0xf0cf8f);
  const bolt = kit.paint(0xc3cad1, { metalness: 0.75, roughness: 0.3 });
  const circle = (n, r, y, o = {}) => Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return { p: [Math.cos(a) * r, y, Math.sin(a) * r], ...o };
  });
  const flange = kit.group(
    lathe([[0, 0], [2.5, 0], [2.54, 0.04], [2.54, 0.13], [2.5, 0.17], [2.1, 0.17], [2.08, 0.2], [2.08, 0.46], [2.03, 0.52], [1.36, 0.52], [1.32, 0.48], [1.32, 0.42], [0, 0.42]], steel, 128),
    instances(new THREE.CylinderGeometry(0.085, 0.085, 0.17, 20), bolt, circle(20, 1.7, 0.6)),
    instances(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), 'black', circle(20, 1.7, 0.69)),
    instances(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 20), 'black', circle(16, 2.32, 0.18)),
    at(cylinder(1.12, 0.34, 'darkMetal'), 0, 0.62, 0),
  );
  const screws = (r, y, s = 1) => [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ p: [a * r, y, b * r], s })));
  const lower = kit.group(
    platter(kit, octagon(1.55, 0.62), 0.26, gold),
    instances(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 20), bolt, [...screws(1.12, 0.3), ...[-1, 1].flatMap((s) => [{ p: [s * 1.38, 0.3, 0.5] }, { p: [s * 1.38, 0.3, -0.5] }, { p: [0.5, 0.3, s * 1.38] }, { p: [-0.5, 0.3, s * 1.38] }])]),
    at(kit.box(0.5, 0.2, 0.05, gold, 0.02), 0, 0.02, 1.57), at(kit.box(0.05, 0.2, 0.5, gold, 0.02), 1.57, 0.02, 0),
    instances(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 24), bolt, screws(0.92, 0.36)),
  );
  const connectors = [-1, 1].flatMap((s) => [{ p: [s * 1.14, 0.14, 0.42] }, { p: [s * 1.14, 0.14, -0.42] }]);
  const upper = kit.group(
    platter(kit, octagon(1.22, 0.34), 0.24, gold, 0.4),
    instances(new THREE.BoxGeometry(0.14, 0.13, 0.56), 'steelBrushed', connectors.map((c) => ({ ...c, p: [c.p[0] * 1.06, 0.2, c.p[2]] }))),
    instances(new THREE.CylinderGeometry(0.034, 0.034, 0.44, 20), bolt, screws(1.04, 0.42)),
    instances(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 20), gold, screws(1.04, 0.27)),
    // flexible ribbons carrying 273 control voltages down through the flange
    kit.cables([-1, 1].flatMap((s) => Array.from({ length: 11 }, (_, i) => {
      const z = -0.68 + i * 0.136;
      return [[s * 1.2, 0.2, z], [s * 1.46, 0.16, z], [s * 1.62, -0.1, z], [s * 1.5, -0.42, z * 0.9], [s * 1.22, -0.58, z * 0.8]];
    })), 0.026, 'copper', { seg: 20, sides: 6 }),
  );
  return { flange, lower, upper };
}

/** Small steering mirrors at the chip's edge, where the gate light enters. */
function makePorts(kit) {
  const list = [];
  [0, 2].forEach((z) => [1, -1].forEach((sx) => [1, -1].forEach((sz) => {
    const x = ZONES[z] + PITCH / 2;
    list.push({ p: [x + sx * 6.85, -0.55, sz * 6.85], r: [0, sx * sz > 0 ? Math.PI / 4 : -Math.PI / 4, 0] });
  })));
  return kit.group(
    kit.instances(new THREE.BoxGeometry(0.5, 1.5, 0.9), 'steelBrushed', list),
    kit.instances(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 24).rotateZ(Math.PI / 2), 'sapphire', list.map((o) => ({ ...o, p: [o.p[0], ION_Y, o.p[2]] }))),
  );
}

/* ---------- The enclosure ---------- */

function makeEnclosure(kit) {
  const { at, box, instances } = kit;
  const W = 4.6;
  const H = 3.5;
  const D = 2.7;
  const skin = (w, h, text) => {
    const map = kit.texture(1024, Math.round((1024 * h) / w), (g, cw, ch) => {
      const a = g.createLinearGradient(cw * 0.75, 0, 0, ch);
      a.addColorStop(0, '#f4fbf9'); a.addColorStop(0.45, '#cfeee6'); a.addColorStop(1, '#6cc9b8');
      g.fillStyle = a;
      g.fillRect(0, 0, cw, ch);
      if (!text) return;
      g.fillStyle = '#123338';
      stamp(g, LOGO, cw * 0.625, ch * 0.1, cw * 0.32);
      g.font = `700 ${cw * 0.066}px system-ui, sans-serif`;
      g.fillText('HELIOS', cw * 0.622, ch * 0.245);
      g.lineWidth = cw * 0.0026; // the ring and legs, as a mark
      g.strokeStyle = 'rgba(18,51,56,.13)';
      const [cx, cy, r] = [cw * 0.25, ch * 0.62, cw * 0.13];
      for (let i = 0; i < 4; i++) {
        const k = i * cw * 0.013;
        g.beginPath(); g.arc(cx, cy, r + k, 0, Math.PI * 2); g.stroke();
      }
    });
    return new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.34 });
  };
  const front = kit.mesh(new THREE.PlaneGeometry(W - 0.04, H - 0.04), skin(W, H, true));
  const side = kit.mesh(new THREE.PlaneGeometry(D - 0.04, H - 0.04), skin(D, H, false));
  side.rotation.y = -Math.PI / 2;
  const cab = kit.group(
    at(box(W, H, D, kit.paint(0xd4e9e4, { roughness: 0.4, metalness: 0.1 }), 0.05), 0, H / 2, 0),
    at(front, 0, H / 2, D / 2 + 0.004), at(side, -W / 2 - 0.004, H / 2, 0),
    at(box(0.014, H - 0.04, 0.012, 'darkMetal', 0), 0.02, H / 2, D / 2 + 0.002),
  );
  // the row of electronics racks that stands beside it
  const rackM = kit.paint(0xc2d3d0, { roughness: 0.45, metalness: 0.35 });
  const n = 4;
  const racks = Array.from({ length: n }, (_, i) => ({ p: [W / 2 + 0.62 + i * 0.98, 1.42, -0.62] }));
  const units = racks.flatMap(({ p }) => Array.from({ length: 11 }, (_, k) => ({ p: [p[0], 0.3 + k * 0.225, p[2] + 0.62], c: k % 4 === 1 ? 0x9fd8cf : 0x5c6c70 })));
  const leds = racks.flatMap(({ p }, i) => Array.from({ length: 11 }, (_, k) => ({ p: [p[0] - 0.26 + ((i * 7 + k * 3) % 5) * 0.03, 0.3 + k * 0.225, p[2] + 0.655], s: (i + k) % 3 ? 1 : 1.8 })));
  const g = kit.group(
    cab,
    instances(new RoundedBoxGeometry(0.94, 2.84, 1.2, 2, 0.03), rackM, racks),
    instances(new THREE.BoxGeometry(0.76, 0.19, 0.05), kit.paint(0xffffff, { metalness: 0.75, roughness: 0.4 }), units),
    instances(new THREE.BoxGeometry(0.05, 0.02, 0.01), kit.paint(TEAL, { emissive: 1.6 }), leds),
    at(kit.floorShadow(4.4, 0.7), 0, -0.02, 0), at(kit.floorShadow(3.4, 0.6), 4.6, -0.02, -0.3),
  );
  g.position.y = -1.7;
  return g;
}

/* ---------- buildMachine ---------- */

const K = 0.2; // chip units → scene units

export function buildMachine(kit) {
  const { at, group } = kit;
  const tracks = makeTracks();
  const trap = makeTrap(kit, tracks);
  const carrier = makeCarrier(kit);
  const stage = makeStage(kit);
  const times = timetable(tracks);
  const ions = makeIons(kit, N, { r: 0.026, size: 0.06 });
  const beams = makeGateBeams(kit, 6.7);

  const chip = group(trap.object, ions.object, beams.object);
  const plate = group(carrier, makePorts(kit));
  [chip, plate].forEach((g) => { g.scale.setScalar(K); });
  const LIFT = 0.76;
  at(chip, -2.1 * K, LIFT, 0);
  at(plate, -2.1 * K, LIFT, 0);
  at(stage.flange, 0, -1.72, 0);
  at(stage.lower, 0, -0.92, 0);
  at(stage.upper, 0, -0.36, 0);
  const enclosure = makeEnclosure(kit);
  const CLOSE = { chip: 0.45, ring: 1, junction: 1, zones: 1 };
  let dim = 0;
  const shadow = at(kit.floorShadow(4.6, 0.55), 0, -1.75, 0);
  const mark = (x, z) => { const o = at(new THREE.Object3D(), x, ION_Y, z); chip.add(o); return o; };

  return {
    object: group(chip, plate, stage.upper, stage.lower, stage.flange, enclosure, shadow),
    parts: {
      enclosure: { object: enclosure, explode: [0, 0, 0], anchor: [-2.2, 3.5, 1.35] },
      flange: { object: stage.flange, explode: [0, -1.05, 0], anchor: [2.1, 0.4, 0.4] },
      lower: { object: stage.lower, explode: [0, -0.62, 0] },
      stage: { object: stage.upper, explode: [0, -0.1, 0], anchor: [1.22, 0.16, 0.6] },
      carrier: { object: plate, explode: [0, 0.62, 0], anchor: [11.6, -1.5, 7] },
      chip: { object: chip, explode: [0, 1.25, 0], anchor: [7.5, 0, -2.6] },
      ring: { object: mark(RING.x, -RING.r) },
      junction: { object: mark(0, 0) },
      zones: { object: mark(ZONES[3], -LEG) },
    },
    shots: {
      hero: { pos: [2.4, 9.3, 9.8], look: [0, -0.85, 0.1], hide: ['enclosure'] },
      enclosure: { pos: [-4.3, 1.1, 15.8], look: [0.95, -0.15, 0], explode: 0, hide: ['chip', 'carrier', 'stage', 'lower', 'flange'] },
      stage: { pos: [3.6, 4.4, 12], look: [0, 0, 0], hide: ['enclosure'] },
      chip: { pos: [1.7, 7.8, 6.3], look: [-0.2, 0.6, 0.1], explode: 0, hide: ['enclosure'] },
      ring: { pos: [-0.82, 3.1, 2.05], look: [-0.8, 0.78, 0.04], explode: 0, hide: ['enclosure'] },
      junction: { pos: [-0.8, 1.5, 0.92], look: [-0.36, 0.78, 0], explode: 0, hide: ['enclosure'] },
      zones: { pos: [1.75, 2.05, 1.5], look: [0.42, 0.78, 0], explode: 0, hide: ['enclosure'] },
    },
    update({ t, dt, chapter }) {
      dim = dt ? kit.damp(dim, CLOSE[chapter] || 0, 3.5, dt) : CLOSE[chapter] || 0;
      trap.dim(dim);
      const time = t + 3.9; // open on a loaded gate zone
      for (let k = 0; k < N; k++) {
        times.place(k, time, times.tmp);
        ions.set(k, times.tmp[0], ION_Y, times.tmp[1]);
      }
      ions.flush();
      beams.set((chapter === 'zones' ? 0.5 : 0.85) * times.gate(time)); // softer behind the zones text
    },
  };
}

/* ---------- How it is made ---------- */

/** Straight cut around the trap: the two blocks that are removed to leave the narrow waist. */
const NOTCH = [[-5.2, -5.3], [-4.4, -3], [-0.6, -3], [0.6, -1.9], [7.4, -1.9], [9.1, -5.3]];

export function buildProcess(kit) {
  const { at, group, ramp, lerp } = kit;
  const tracks = makeTracks();
  const trap = makeTrap(kit, tracks);
  const carrier = makeCarrier(kit);
  const stage = makeStage(kit);
  const ions = makeIons(kit, N, { r: 0.03, size: 0.05 });
  const mid = 2.1;
  const len = CHIP.x1 - CHIP.x0;

  // step 1: layers on a wafer
  const face = new THREE.Mesh(new THREE.CircleGeometry(11.2, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
    metalness: 0.55,
    roughness: 0.3,
    map: kit.texture(1024, 1024, (g, w) => {
      const f = g.createLinearGradient(0, 0, w, w);
      ['#5d7691', '#8aa4b8', '#4b6079', '#7c97ae', '#435671'].forEach((c, i) => f.addColorStop(i / 4, c));
      g.fillStyle = f;
      g.fillRect(0, 0, w, w);
      g.strokeStyle = 'rgba(14,26,40,.55)';
      g.lineWidth = 3;
      for (let i = -3; i <= 4; i++) {
        const [x, y] = [(0.5 + (i - 0.5) * 0.768) * w, (0.5 + (i - 0.5) * 0.482) * w];
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, w); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
    }),
  }));
  const wafer = at(group(kit.cylinder(11.4, 0.5, kit.paint(0x56697e, { metalness: 0.6, roughness: 0.3 }), { seg: 128 }), at(face, 0, 0.256, 0)), mid, -1.6, 0);
  const layer = (h, m) => kit.box(len, h, CHIP.z * 2, m, 0.03);
  const drawTraces = (g, w, h) => {
    g.lineWidth = w * 0.004;
    g.strokeStyle = '#ffb98c';
    for (let i = 0; i < 38; i++) {
      const x = ((i + 0.5) / 38) * w;
      const y = h * (0.5 + 0.13 * (i % 2 ? 1 : -1));
      g.beginPath(); g.moveTo(x, i % 2 ? h : 0); g.lineTo(x, y); g.lineTo(x + w * 0.03, h / 2); g.stroke();
    }
  };
  const copper = kit.chip(len, CHIP.z * 2, 0.16, { substrate: kit.paint(0x3a4552, { metalness: 0.5, roughness: 0.4, emissive: 0.08 }), draw: drawTraces, res: 90, metalness: 0.6, roughness: 0.35 });
  const oxide = layer(0.3, kit.paint(0x9fd0ff, { opacity: 0.42, roughness: 0.15, emissive: 0.12 }));
  const film = layer(0.16, satin(kit, 0xf4d89e, { roughness: 0.26, emissive: 0.2, metalness: 0.7 }));
  const stack = [copper, oxide, film];
  const rest = [-1.24, -0.98, -0.72];

  // step 2: pattern swept into the gold behind a line of ultraviolet light
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(CHIP.z * 2, 7), new THREE.MeshBasicMaterial({
    map: kit.texture(4, 128, (g, w, h) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = f; g.fillRect(0, 0, w, h); }),
    color: VIOLET, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  curtain.rotation.y = Math.PI / 2;
  const mask = kit.chip(len, CHIP.z * 2, 0.14, {
    substrate: 'glass',
    res: 60,
    metalness: 0.3,
    draw: (g, w, h) => {
      const X = (x) => ((x - CHIP.x0) / len) * w;
      const Z = (z) => ((z + CHIP.z) / (2 * CHIP.z)) * h;
      g.strokeStyle = '#d9c6ff';
      g.lineWidth = (0.36 / len) * w;
      const p = [0, 0, 0, 0];
      [tracks.ring, ...tracks.legs].forEach((tr) => {
        g.beginPath();
        for (let i = 0; i <= 160; i++) { tr.at((i / 160) * tr.len, p); g.lineTo(X(p[0]), Z(p[1])); }
        g.stroke();
      });
    },
  });
  const [rails, pads, lit, outer, cross, dot] = trap.electrodes.children;
  const railCount = rails.geometry.index.count;

  // plain gold that covers the wiring until the light has passed
  const veil = kit.mesh(flatShape(mesaOutline), new THREE.MeshStandardMaterial({
    color: 0xf4d89e, metalness: 0.7, roughness: 0.26, emissive: 0xf4d89e, emissiveIntensity: 0.2, transparent: true,
    alphaMap: kit.texture(256, 2, (g, w, h) => {
      const f = g.createLinearGradient(w * 0.49, 0, w * 0.51, 0);
      f.addColorStop(0, '#000'); f.addColorStop(1, '#fff');
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
    }),
  }));
  veil.position.y = 0.003;
  veil.material.alphaMap.repeat.x = 0.5;

  // step 3: the offcuts that leave the waist
  const cut = [1, -1].map((s) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(NOTCH.map(([x, z]) => new THREE.Vector2(x, z * s))), { depth: 0.74, bevelEnabled: false });
    return kit.mesh(g.rotateX(-Math.PI / 2), satin(kit, 0xf4d89e, { roughness: 0.26, emissive: 0.16, metalness: 0.7 }));
  });
  const blade = kit.beam([0, 0, 0], [0, 1, 0], { color: 0xbfe4ff, r: 0.05, k: 0 });
  const spark = kit.glow(0xd6ecff, 1.4, 0);

  // step 4: bonding tool
  const tool = group(kit.lathe([[0, 0], [0.05, 0.02], [0.22, 1.1], [0.3, 1.2], [0.3, 2.6], [0, 2.6]], 'steel'), at(kit.cylinder(0.42, 0.5, 'darkMetal'), 0, 2.8, 0));

  // step 6: atoms, ionising light
  const atoms = makeIons(kit, 60, { r: 0.028, size: 0.09, color: 0xffd9a0 });
  const ionise = kit.beam([-4.54, ION_Y, -5], [-4.54, ION_Y, 5], { color: VIOLET, r: 0.06, k: 0 });
  const hole = at(kit.cylinder(0.05, 0.02, 'black', { seg: 24 }), RING.x - RING.r, 0.012, 0);

  const chip = group(trap.object, veil, ...cut, hole);
  const sheet = group(wafer, ...stack, curtain, mask, blade, spark);
  const world = group(chip, carrier, sheet, ions.object, atoms.object, ionise, tool);
  world.scale.setScalar(K);
  world.position.x = -mid * K;
  const frame = group(stage.upper, stage.lower, stage.flange);
  const ringLen = tracks.ring.len - 0.6;
  const p4 = [0, 0, 0, 0];

  return {
    object: group(world, frame),
    camera: { pos: [2, 5, 7], look: [0, 0, 0] },
    shots: [
      { pos: [3.4, 3.7, 6.6], look: [0, 0.1, 0] },
      { pos: [1.6, 4.6, 5.4], look: [0, 0.15, 0] },
      { pos: [2.2, 3.6, 5.2], look: [0.1, -0.1, 0] },
      { pos: [1.7, 4.4, 4.9], look: [0, -0.1, 0] },
      { pos: [5, 5, 9.6], look: [0, -0.75, 0] },
      { pos: [-1.6, 2.6, 3], look: [-0.5, 0, 0] },
    ],
    update({ t, s }) {
      sheet.visible = s < 3.35;
      wafer.visible = s < 2.6;
      wafer.position.y = -1.6 - ramp(s, 2, 2.6) * 9;
      stack.forEach((o, i) => {
        const land = ramp(s, 0.08 + i * 0.27, 0.32 + i * 0.27);
        o.position.set(mid, rest[i] + (1 - land) * 7, 0);
        o.visible = land > 0.001 && s < (i === 2 ? 1.002 : 2.02);
      });

      const x = lerp(CHIP.x0 - 0.2, CHIP.x1 + 0.2, ramp(s, 1.12, 1.9));
      const f = kit.clamp((x - CHIP.x0) / len);
      veil.visible = f < 0.999;
      veil.material.alphaMap.offset.x = 0.5 - f * 0.5;
      const lamp = ramp(s, 1.05, 1.12) * (1 - ramp(s, 1.9, 1.96));
      curtain.visible = lamp > 0.01;
      curtain.material.opacity = 0.55 * lamp;
      curtain.position.set(x, 3.5, 0);
      mask.visible = s > 1.001 && s < 2.3;
      mask.position.set(mid, 3.4 + (1 - ramp(s, 1, 1.12)) * 6 + ramp(s, 1.94, 2.2) * 9, 0);
      chip.visible = s > 1.001;
      const shown = (o) => { const a = o.instanceMatrix.array; let n = 0; const all = a.length / 16; while (n < all && a[n * 16 + 12] < x) n++; o.count = n; };
      [pads, lit, outer].forEach(shown);
      rails.geometry.setDrawRange(0, Math.floor((railCount / 3) * kit.clamp((x + 4.7) / 13.4)) * 3);
      cross.visible = x > 0.2;
      dot.visible = x > 0;
      trap.base.visible = s > 2.001;

      const free = ramp(s, 2.45, 2.95);
      cut.forEach((o, i) => {
        o.visible = s >= 1 && free < 0.99;
        o.position.set(0, -0.765 - free * 5, (i ? -1 : 1) * free * 3.5);
        o.rotation.x = (i ? -1 : 1) * free * 0.5;
      });
      const slice = ramp(s, 2.05, 2.45);
      const cutting = s > 2.05 && s < 2.45;
      const seg = slice * (NOTCH.length - 1);
      const q = Math.min(NOTCH.length - 2, Math.floor(seg));
      const bx = lerp(NOTCH[q][0], NOTCH[q + 1][0], seg - q);
      const bz = -lerp(NOTCH[q][1], NOTCH[q + 1][1], seg - q);
      blade.intensity(cutting ? 1 : 0);
      if (cutting) blade.set([bx, 0, bz], [bx, 7, bz]);
      spark.position.set(bx, 0, bz);
      spark.material.opacity = cutting ? 0.8 : 0;

      const down = ramp(s, 3.02, 3.3);
      carrier.visible = s > 3.001;
      carrier.position.y = -(1 - down) * 7;
      const wired = ramp(s, 3.35, 3.95);
      const count = s < 3 ? 0 : Math.round(trap.wireCount * wired);
      trap.bonds.count = count;
      tool.visible = s > 3.3 && s < 3.98;
      if (count && tool.visible) {
        const a = trap.bonds.instanceMatrix.array;
        const k = (count - 1) * 16;
        tool.position.set(a[k + 12], a[k + 13] + 0.55 + 0.25 * Math.abs(Math.sin(t * 9)), a[k + 14]);
      }

      const lift = ramp(s, 4, 4.2) * (1 - ramp(s, 4.35, 4.8));
      world.position.y = lift * 1.3;
      frame.visible = s > 4.001;
      const rise = 1 - ramp(s, 4.05, 4.5);
      stage.upper.position.y = -1.12 - rise * 3;
      stage.lower.position.y = -1.68 - rise * 4.2;
      stage.flange.position.y = -2.48 - rise * 5.4;

      const fill = ramp(s, 5.12, 5.95) * N;
      const loading = s > 5.06;
      ions.object.visible = s >= 5;
      for (let k = 0; k < N; k++) {
        if (k < fill) {
          const along = (0.5 + (fill - k - 0.5) / N) % 1; // enters at the loading hole, then the ring turns
          tracks.ring.at(0.3 + along * ringLen, p4);
          ions.set(k, p4[0], ION_Y + 0.004 * Math.sin(t * 9 + k), p4[1]);
        } else ions.set(k, 0, -500, 0);
      }
      ions.flush();
      atoms.object.visible = loading;
      for (let k = 0; k < 60; k++) {
        const u = (t * 0.7 + k * 0.618) % 1;
        const spread = 0.05 + u * 0.8;
        atoms.set(k, RING.x - RING.r + Math.sin(k * 12.9) * spread, 0.02 + u * 3.4, Math.cos(k * 7.7) * spread);
      }
      atoms.flush();
      ionise.intensity(loading ? 0.8 : 0);
      hole.visible = s >= 5;
    },
  };
}

/* ---------- How it computes ---------- */

/** A close-up of one gate zone: BY + YB crystals shuttled together, cooled, turned, entangled and read. */
export function buildCore(kit) {
  const { at, group, ramp, lerp } = kit;
  const gold = satin(kit, 0xe9bd70);
  const pale = satin(kit, 0xfff0cd, { roughness: 0.3 });
  const M = 41;
  const DX = 0.3;
  const ex = (i) => (i - (M - 1) / 2) * DX;
  const rowOf = (z, d) => Array.from({ length: M }, (_, i) => ({ p: [ex(i), 0, z], s: [1, 1, d], c: 0xffffff }));
  const seg = new THREE.BoxGeometry(DX * 0.88, 0.12, 1);
  const centre = kit.instances(seg, kit.paint(0xffffff, { metalness: 0.45, roughness: 0.36, emissive: 0 }), rowOf(0, 0.62));
  const floor = group(
    at(kit.box(M * DX + 0.1, 0.3, 4.3, satin(kit, 0xbdae8a, { roughness: 0.5, emissive: 0.03 }), 0.04), 0, -0.26, 0),
    centre, kit.instances(seg, gold, rowOf(1.22, 0.72)), kit.instances(seg, gold, rowOf(-1.22, 0.72)),
    at(kit.box(M * DX, 0.17, 0.34, pale, 0.03), 0, 0.02, 0.58), at(kit.box(M * DX, 0.17, 0.34, pale, 0.03), 0, 0.02, -0.58),
  );
  floor.position.y = -1.25;

  // the voltage landscape, drawn as a curtain behind the ions
  const L = 160;
  const curveGeo = new THREE.BufferGeometry();
  const ribbon = new Float32Array((L + 1) * 6);
  curveGeo.setAttribute('position', new THREE.BufferAttribute(ribbon, 3));
  curveGeo.setIndex(Array.from({ length: L }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  const land = new THREE.Mesh(curveGeo, new THREE.MeshBasicMaterial({ color: 0x58e0d6, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  const lineGeo = new THREE.BufferGeometry();
  const top = new Float32Array((L + 1) * 3);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(top, 3));
  const rim = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x9bf5ee, transparent: true, opacity: 0.9 }));
  land.frustumCulled = false;
  rim.frustumCulled = false;

  const ion = (r, color, halo) => {
    const g = group(kit.sphere(r, kit.paint(color, { roughness: 0.25, emissive: 0.35 }), 40), kit.glow(halo, r * 5, 0.35));
    return g;
  };
  const Ba = [ion(0.21, 0xbfeaf5, TEAL), ion(0.21, 0xbfeaf5, TEAL)];
  const Yb = [ion(0.17, 0x8d86a8, 0xb9a8ff), ion(0.17, 0x8d86a8, 0xb9a8ff)];
  const flare = Ba.map(() => kit.glow(TEAL, 2.4, 0));

  const spheres = Ba.map((_, i) => {
    const b = kit.blochSphere({ color: 0xffffff });
    b.object.scale.setScalar(0.62);
    b.object.position.set(i ? 1.55 : -1.55, 1.3, 0);
    return b;
  });
  const stems = spheres.map((_, i) => kit.rod([i ? 1.55 : -1.55, 0.6, 0], [i ? 0.72 : -0.72, 0.24, 0], 0.008, kit.paint(0xdfe6f5, { emissive: 0.5 })));

  const cool = [0, 1].map(() => kit.beam([0, 0, 0], [1, 0, 0], { color: VIOLET, r: 0.055, k: 0 }));
  const green = [0, 1, 2, 3].map(() => kit.beam([0, 0, 0], [1, 0, 0], { color: GREEN, r: 0.075, k: 0 }));
  const blue = kit.beam([-7, 0, 0.02], [7, 0, 0.02], { color: 0x35d6ff, r: 0.22, k: 0 });

  // a lens and two counters collect the light
  const lens = at(kit.lathe([[0, -0.16], [0.9, -0.1], [1.35, 0], [0.9, 0.1], [0, 0.16]], 'sapphire'), 0, 2.1, 0);
  const hoop = at(kit.torus(1.38, 0.06, 'darkMetal'), 0, 2.1, 0);
  const lamps = [-1, 1].map((s) => {
    const m = kit.paint(0xffffff, { emissive: 0, roughness: 0.4 });
    return { m, o: group(at(kit.box(0.62, 0.34, 0.62, 'darkMetal', 0.06), s * 0.62, 3.1, 0), at(kit.box(0.4, 0.07, 0.03, m, 0.01), s * 0.62, 3.1, 0.32)) };
  });
  const reader = group(lens, hoop, ...lamps.map((l) => l.o));
  const PH = 48;
  const photons = makeIons(kit, PH, { r: 0.022, size: 0.13 });

  const tint = new THREE.Color();
  const low = new THREE.Color(0xf0c882);
  const high = new THREE.Color(0x5ff0e2);
  const zero = new THREE.Color(ZERO);
  const one = new THREE.Color(ONE);
  const white = new THREE.Color(0xf4f8ff);
  const diag = (x, dir, len = 6) => [[x - len * 0.707, 0, -dir * len * 0.707], [x + len * 0.707, 0, dir * len * 0.707]];
  cool[0].set(...diag(-0.24, 1));
  cool[1].set(...diag(0.24, 1));

  return {
    object: group(floor, land, rim, ...Ba, ...Yb, ...flare, ...spheres.map((b) => b.object), ...stems, ...cool, ...green, blue, reader, photons.object),
    camera: { pos: [0, 2.4, 9], look: [0, 0.3, 0] },
    shots: [
      { pos: [-2.6, 2.7, 8.4], look: [0, -0.1, 0] },
      { pos: [-1.2, 2.5, 6.2], look: [0, -0.2, 0] },
      { pos: [0.8, 2, 7.6], look: [0, 0.45, 0] },
      { pos: [0, 3.2, 7.6], look: [0, 0.35, 0] },
      { pos: [0.6, 1.7, 9.4], look: [0, 1.05, 0] },
    ],
    update({ t, step, p }) {
      const meet = step ? 1 : ramp(p, 0.05, 0.86);
      const c = lerp(4.7, 0.48, meet); // each crystal rides its own well to the middle
      const merged = step ? 1 : ramp(p, 0.7, 0.92);
      const heat = step === 0 ? 0.03 + 0.09 * ramp(p, 0.3, 0.8) : step === 1 ? lerp(0.13, 0.012, ramp(p, 0.1, 0.85)) : 0.01;
      const pulse = step === 3 ? ramp(p, 0.12, 0.2) * (1 - ramp(p, 0.8, 0.88)) : 0;
      const stretch = 0.075 * pulse * Math.sin(t * 13);
      const jig = (k) => heat * (Math.sin(t * 11 + k * 1.7) + 0.6 * Math.sin(t * 17.3 + k * 4.1));
      const bob = (k) => heat * 0.8 * Math.sin(t * 14.1 + k * 2.3);
      const half = 0.2;
      Ba[0].position.set(-c - half + jig(0) - stretch, bob(0), 0);
      Yb[0].position.set(-c + half + jig(1) - stretch * 0.4, bob(1), 0);
      Yb[1].position.set(c - half + jig(2) + stretch * 0.4, bob(2), 0);
      Ba[1].position.set(c + half + jig(3) + stretch, bob(3), 0);

      const wells = (x) => {
        const w = (u, d) => Math.exp(-(((x - u) / d) ** 2));
        return 0.62 - lerp(0.95 * Math.max(w(-c, 0.62), w(c, 0.62)), 0.95 * w(0, 1.05), merged);
      };
      for (let i = 0; i <= L; i++) {
        const x = (i / L - 0.5) * M * DX;
        const y = wells(x) - 0.42;
        ribbon.set([x, -1.16, -1.62, x, y, -1.62], i * 6);
        top.set([x, y, -1.62], i * 3);
      }
      curveGeo.attributes.position.needsUpdate = true;
      lineGeo.attributes.position.needsUpdate = true;
      const quiet = step > 1 ? 0.35 : 1;
      land.material.opacity = 0.16 * quiet;
      rim.material.opacity = 0.9 * quiet;
      for (let i = 0; i < M; i++) centre.setColorAt(i, tint.copy(high).lerp(low, kit.clamp((wells(ex(i)) + 0.33) / 0.8)));
      centre.instanceColor.needsUpdate = true;

      const cooling = step === 1 ? ramp(p, 0.04, 0.12) * (1 - ramp(p, 0.9, 0.98)) : 0;
      cool.forEach((b) => b.intensity(0.45 * cooling));

      // state of each barium qubit, exactly as the gates leave it
      const turn = (from, to) => (step < 2 ? 0 : step > 2 ? 1 : ramp(p, from, to)) * (Math.PI / 2);
      const a = [turn(0.1, 0.42), turn(0.52, 0.84)];
      const theta = step < 3 ? 0 : step > 3 ? Math.PI / 2 : ramp(p, 0.14, 0.86) * (Math.PI / 2); // RZZ angle
      const len = Math.cos(theta);
      const show = step === 2 || step === 3;
      spheres.forEach((b, i) => {
        b.object.visible = show;
        stems[i].visible = show;
        b.set({ x: Math.sin(a[i]) * len, y: 0, z: Math.cos(a[i]) * len });
        b.arrow.children.forEach((o) => { o.material.color.copy(zero).lerp(white, Math.sin(a[i])); if (o.material.emissive) o.material.emissive.copy(o.material.color); });
      });
      const hit = (from, to) => (step === 2 ? ramp(p, from, from + 0.05) * (1 - ramp(p, to - 0.05, to)) : 0);
      const both = step === 4 ? ramp(p, 0.03, 0.06) * (1 - ramp(p, 0.13, 0.16)) : 0;
      const k = [hit(0.08, 0.44) + both, hit(0.5, 0.86) + both];
      [0, 1].forEach((i) => {
        const x = Ba[i].position.x;
        green[i].set(...diag(x, 1)).intensity(0.55 * Math.max(k[i], pulse));
        green[i + 2].set(...diag(x, -1)).intensity(0.55 * pulse);
      });

      // readout: one run where both ions stay dark, then one where both shine
      const run = step === 4 ? (p < 0.56 ? 1 : 0) : -1;
      const light = step === 4 ? ramp(p, 0.22, 0.27) * (1 - ramp(p, 0.5, 0.54)) + ramp(p, 0.6, 0.66) : 0;
      const bright = run === 0 ? light : 0;
      blue.intensity(0.55 * light);
      reader.visible = step === 4;
      flare.forEach((f, i) => { f.position.copy(Ba[i].position); f.material.opacity = bright; });
      Ba.forEach((b) => { b.children[1].material.opacity = step === 4 ? 0.1 + 0.5 * bright : 0.35; });
      lamps.forEach(({ m }) => {
        m.color.copy(run === 0 ? one : zero);
        m.emissive.copy(m.color);
        m.emissiveIntensity = 1.6 * light;
      });
      photons.object.visible = bright > 0.02;
      for (let i = 0; i < PH; i++) {
        const u = (t * 0.9 + i * 0.618034) % 1;
        const from = Ba[i % 2].position;
        const aim = Math.sin(i * 12.9898) * 1.15;
        const zed = Math.cos(i * 78.233) * 0.9;
        const s = i % 2 ? 0.62 : -0.62;
        const v = Math.min(1, u / 0.62);
        const w = Math.max(0, (u - 0.62) / 0.38);
        photons.set(i, lerp(lerp(from.x, aim, v), s, w), lerp(2.1 * v, 2.95, w), lerp(zed * v, 0, w));
      }
      photons.flush();
    },
  };
}
