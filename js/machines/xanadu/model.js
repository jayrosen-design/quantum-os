// Xanadu Aurora: four server racks of light chips and fibre, how the modules are made, and how squeezed light computes.
import { bake, bend, lamps, loop, metals, pulse, tracks } from '../psiquantum/model.js';
import { decal, loadLogo } from '../../core/logos.js';

const LOGO = await loadLogo('xanadu-white');
const ICE = 0xa5dcff;
const CREAM = 0xffe2a6;
const FIBRE = 0xf4b82e;
const ROSE = 0xff5f7e;
const TRACK = 0x7f90bd;

const range = (n) => Array.from({ length: n }, (_, i) => i);
const TAU = Math.PI * 2;

/* ---------- the three chips, tops at y = 0 ---------- */

const G = { w: 0.05, h: 0.045 };
const lift = (pts, y = G.h * 0.7) => pts.map(([x, , z]) => [x, y, z]);

/** 8 × 5 mm source chip: pump light fans out to four rings, then pairs of squeezed pulses mix. */
function sourcePaths() {
  const Z = [-0.84, -0.28, 0.28, 0.84];
  const rails = Z.map((z, i) => {
    const mate = Z[i % 2 ? i - 1 : i + 1];
    const mid = (z + mate) / 2;
    const near = mid + Math.sign(z - mid) * 0.032;
    return [[-2, 0, 0], ...bend(-1.8, 0, -1.4, z < 0 ? -0.56 : 0.56), ...bend(-1.3, z < 0 ? -0.56 : 0.56, -0.9, z), ...bend(0.32, z, 0.62, near), ...bend(0.78, near, 1.08, z), ...bend(1.2, z, 1.42, near), ...bend(1.54, near, 1.76, z), [2, 0, z]];
  });
  const rings = Z.map((z) => loop(-0.3, z - 0.215, 0.17, 0.12));
  return { rails, rings, Z };
}

/** 14.6 × 4.5 mm refinery chip: eight inputs, two four-to-one switch trees, one splitter that links the two winners. */
function refineryPaths() {
  const z0 = (i) => (i - 3.5) * 0.19;
  const z1 = (i) => (z0(i & ~1) + z0(i | 1)) / 2;
  const z2 = (i) => (i < 4 ? -0.4 : 0.4);
  const lanes = range(8).map((i) => {
    const s = i < 4 ? -1 : 1;
    const a = i % 2 ? 1 : -1;
    const b = (i >> 1) % 2 ? 1 : -1;
    return [[-2.6, 0, z0(i)], [-2.2, 0, z0(i)], ...bend(-2.2, z0(i), -2.0, z1(i) + a * 0.05), [-1.0, 0, z1(i) + a * 0.05], ...bend(-1.0, z1(i) + a * 0.05, -0.8, z1(i)), ...bend(-0.6, z1(i), -0.3, z2(i) + b * 0.05), [0.8, 0, z2(i) + b * 0.05], ...bend(0.8, z2(i) + b * 0.05, 1.0, z2(i)), ...bend(1.2, z2(i), 1.6, s * 0.032), ...bend(1.85, s * 0.032, 2.25, z2(i)), [2.6, 0, z2(i)]];
  });
  const first = [0, 2, 4, 6].map(z1);
  return { lanes, first, second: [-0.4, 0.4] };
}

/** Silicon QPU chip: splitters, a bright reference beam, and pairs of light sensors. */
function qpuPaths() {
  const Z = [-0.86, -0.36, 0.14, 0.64];
  const n = 0.032;
  const lanes = Z.map((z, i) => {
    const m1 = i < 2 ? -0.61 : 0.39;
    const s1 = i % 2 ? 1 : -1;
    const path = [[-2, 0, z], ...bend(-1.6, z, -1.25, m1 + s1 * n), ...bend(-1.05, m1 + s1 * n, -0.7, z)];
    if (i === 1 || i === 2) { const s2 = i === 1 ? -1 : 1; path.push(...bend(-0.4, z, -0.1, -0.11 + s2 * n), ...bend(0.1, -0.11 + s2 * n, 0.4, z)); }
    path.push([1.0, 0, z], [1.72, 0, z]);
    return path;
  });
  const reference = [[-2, 0, 1.08], [0.35, 0, 1.08], ...bend(0.35, 1.08, 0.7, 0.92), [1.0, 0, 0.92], [1.0, 0, -0.98]];
  return { lanes, reference, Z };
}

const GRID_ART = (base, line, dots) => (g, w, h) => {
  const l = g.createLinearGradient(0, 0, w, h);
  base.forEach((c, i) => l.addColorStop(i / (base.length - 1), c));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  g.fillStyle = dots;
  for (let x = 4; x < w; x += 14) for (let y = 4; y < h; y += 14) if ((x * 3 + y * 5) % 11 < 7) g.fillRect(x, y, 7, 7);
  g.strokeStyle = line;
  g.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const x = w * (0.05 + i * 0.058);
    [0, 1].forEach((s) => { g.beginPath(); g.moveTo(x, s ? h * 0.95 : h * 0.05); g.lineTo(x, s ? h * 0.9 : h * 0.1); g.lineTo(x + w * 0.03, s ? h * 0.86 : h * 0.14); g.stroke(); });
  }
};

const LOOKS = {
  source: { w: 4, d: 2.5, art: GRID_ART(['#1c3f8f', '#2b79b8', '#4a5fc4', '#2a3f92'], 'rgba(255,214,150,.4)', 'rgba(8,14,54,.4)'), side: 0x1d2a58 },
  refinery: { w: 5.2, d: 1.6, art: GRID_ART(['#31506e', '#4d7f95', '#3f6486', '#2c4666'], 'rgba(255,240,214,.35)', 'rgba(8,20,40,.3)'), side: 0x2c4058 },
  qpu: { w: 4, d: 2.5, art: GRID_ART(['#33302f', '#544a52', '#3c3440', '#2b2a30'], 'rgba(255,196,120,.45)', 'rgba(0,0,0,.35)'), side: 0x2a282c },
};

function lightChip(kit, kind) {
  const { group, at, box, paint, instances, THREE } = kit;
  const M = metals(kit);
  const L = LOOKS[kind];
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const art = kit.mesh(new THREE.PlaneGeometry(L.w - 0.02, L.d - 0.02).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({
    map: kit.texture(1024, Math.round((1024 * L.d) / L.w), L.art), metalness: 0.55, roughness: 0.24, iridescence: kind === 'source' ? 1 : 0.35, iridescenceIOR: 1.8,
  }));
  const base = group(at(box(L.w, 0.26, L.d, paint(L.side, { metalness: 0.4, roughness: 0.3 }), 0.02), 0, -0.132, 0), art);
  const guide = paint(kind === 'qpu' ? 0xc6bccb : 0xc3cfee, { roughness: 0.3, metalness: 0.2 });
  const pads = instances(unit, M.gold, range(Math.round(L.w / 0.18) - 1).flatMap((i) => [-1, 1].map((s) => ({ p: [-L.w / 2 + 0.18 + i * 0.18, 0.012, s * (L.d / 2 - 0.09)], s: [0.1, 0.024, 0.1] }))));
  const metal = group(pads);
  let guides;
  let flows;
  let hot = null;
  if (kind === 'source') {
    const P = sourcePaths();
    guides = tracks(kit, [...P.rails, ...P.rings.map((r) => [...r, r[0]])], G.w, G.h, guide);
    hot = paint(0xff7b4a, { roughness: 0.4, emissive: 0.35 });
    metal.add(tracks(kit, P.Z.map((z) => loop(-0.3, z - 0.215, 0.17, 0.12, G.h + 0.012).slice(4, 11)), 0.035, 0.015, hot));
    metal.add(tracks(kit, P.Z.map((z) => [[1.13, G.h, z], [1.2, G.h, z]]), 0.09, 0.02, M.gold));
    flows = [...P.rails.map((r) => pulse(kit, lift(r), 0.05, CREAM, { width: 0.04, seg: 90 })), ...P.rings.map((r) => pulse(kit, lift([...r, r[0]]), 0.05, ROSE, { width: 0.2, seg: 40, closed: true }))];
  } else if (kind === 'refinery') {
    const P = refineryPaths();
    guides = tracks(kit, P.lanes, G.w * 0.8, G.h, guide);
    const bars = (x, z) => [-1, 0, 1].map((k) => ({ p: [x, 0.03, z + k * 0.1], s: [k ? 1.0 : 0.94, 0.06, k ? 0.05 : 0.035] }));
    metal.add(instances(unit, M.gold, [...P.first.flatMap((z) => bars(-1.5, z).slice(0, 3)), ...P.second.flatMap((z) => bars(0.25, z))]));
    flows = [1, 6].map((i) => pulse(kit, lift(P.lanes[i]), 0.05, CREAM, { width: 0.04, seg: 90 }));
  } else {
    const P = qpuPaths();
    guides = tracks(kit, [...P.lanes, P.reference], G.w, G.h, guide);
    metal.add(
      instances(unit, M.gold, [{ p: [-0.75, 0.05, 1.08], s: [1.5, 0.04, 0.09] }, ...P.Z.map((z) => ({ p: [0.72, 0.05, z], s: [0.4, 0.035, 0.08] }))]),
      instances(unit, paint(0x4f8f8a, { roughness: 0.3, metalness: 0.4, emissive: 0.15 }), P.Z.flatMap((z) => [-1, 1].map((s) => ({ p: [1.62, 0.04, z + s * 0.085], s: [0.2, 0.08, 0.1] })))),
      instances(unit, M.gold, P.Z.flatMap((z) => [-1, 1].map((s) => ({ p: [1.8, 0.03, z + s * 0.085], s: [0.14, 0.05, 0.07] })))),
    );
    flows = [...P.lanes.map((r) => pulse(kit, lift(r), 0.05, CREAM, { width: 0.045, seg: 90 })), pulse(kit, lift(P.reference), 0.05, ROSE, { width: 0.4, seg: 90 })];
  }
  [guides, metal, art].forEach((o) => o.traverse((c) => { c.castShadow = false; }));
  return { object: group(base, guides, metal, ...flows), base, guides, metal, flows, hot, w: L.w, d: L.d };
}

/* ---------- the modules that slide out of the racks ---------- */

const BOARD_ART = (g, w, h) => {
  g.fillStyle = '#10192b';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,150,210,.26)';
  g.lineWidth = 2;
  for (let i = 0; i < 30; i++) {
    const y = h * (0.05 + i * 0.031);
    g.beginPath();
    g.moveTo(w, y);
    g.lineTo(w * (0.82 - (i % 6) * 0.02), y);
    g.lineTo(w * (0.72 - (i % 6) * 0.02), h * (0.3 + i * 0.013));
    g.lineTo(w * 0.55, h * (0.3 + i * 0.013));
    g.stroke();
  }
  g.fillStyle = 'rgba(220,230,255,.5)';
  for (let i = 0; i < 60; i++) g.fillRect(w * (0.6 + ((i * 37) % 36) / 100), h * (0.06 + ((i * 53) % 88) / 100), 4, 4);
};

/** A tray carrying one packaged chip. The front panel is at −x, the chip faces +y. l × d × thin. */
function chipModule(kit, kind, { l = 1.3, d = 0.56, chipL = 0.46, front = 0x35363c } = {}) {
  const M = metals(kit);
  const { group, at, box, paint, instances, cables, THREE } = kit;
  const c = lightChip(kit, kind);
  const k = chipL / c.w;
  c.object.scale.setScalar(k);
  c.object.position.set(0, 0.052, 0);
  const cd = c.d * k;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const board = kit.mesh(new THREE.PlaneGeometry(l - 0.02, d - 0.02).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: kit.texture(1024, Math.round((1024 * d) / l), BOARD_ART), roughness: 0.42, metalness: 0.25 }));
  const y = 0.021;
  const parts = (m, list) => instances(unit, m, list.map(([x, z, w, dd, h = 0.02]) => ({ p: [x, y + h / 2, z], s: [w, h, dd] })));
  const still = group(
    box(l, 0.03, d, paint(0x1b2233, { metalness: 0.4, roughness: 0.4 }), 0.006),
    at(board, 0, 0.0165, 0),
    at(box(chipL + 0.12, 0.022, cd + 0.1, M.gold, 0.006), 0, 0.024, 0),
    parts('black', [...range(5).map((i) => [chipL / 2 + 0.16, -0.18 + i * 0.09, 0.06, 0.05]), [l / 2 - 0.2, 0, 0.13, 0.13, 0.03], [l / 2 - 0.2, -0.18, 0.1, 0.07], [l / 2 - 0.2, 0.18, 0.1, 0.07]]),
    parts(M.steel, range(9).map((i) => [chipL / 2 + 0.24, -0.2 + i * 0.05, 0.02, 0.014])),
    parts(paint(0xc99a58, { roughness: 0.5 }), range(6).map((i) => [-chipL / 2 - 0.2 - (i % 2) * 0.07, d / 2 - 0.07 - (i > 2 ? d - 0.14 : 0), 0.035, 0.022])),
    parts(M.gold, range(20).map((i) => [l / 2 - 0.03, -d / 2 + 0.06 + (i / 19) * (d - 0.12), 0.045, 0.01, 0.006])),
    at(box(0.03, 0.12, d + 0.03, paint(front, { metalness: 0.4, roughness: 0.4 }), 0.008), -l / 2, 0.02, 0),
  );
  const n = kind === 'refinery' ? 8 : 6;
  const block = (s) => at(box(0.05, 0.03, cd * 0.62, 'glass', 0.003), s * (chipL / 2 + 0.028), 0.052, 0);
  const strand = (s) => range(n).map((i) => {
    const z = (i / (n - 1) - 0.5) * cd * 0.5;
    const e = s * (chipL / 2 + 0.03);
    const zf = (i / (n - 1) - 0.5) * 0.12;
    return s < 0
      ? [[e, 0.054, z], [e - 0.08, 0.056, z], [-l / 2 + 0.16, 0.05, -d * 0.24 + zf], [-l / 2, 0.05, -d * 0.24 + zf]]
      : [[e, 0.054, z], [e + 0.05, 0.075 + i * 0.002, z], [e + 0.13, 0.08 + i * 0.002, d * 0.22 + zf * 0.4], [e, 0.08, d * 0.37 + zf * 0.4], [-0.1, 0.06, d * 0.4 + zf * 0.4], [-l / 2 + 0.16, 0.05, d * 0.3 + zf], [-l / 2, 0.05, d * 0.3 + zf]];
  });
  const yellow = paint(FIBRE, { roughness: 0.35, emissive: 0.22 });
  const side = (s) => group(block(s), cables(strand(s), 0.0042, yellow, { seg: 30, sides: 6 }));
  const [left, right] = [side(-1), side(1)];
  const bonds = cables(range(Math.round(chipL / 0.022)).flatMap((i) => [-1, 1].map((s) => { const x = -chipL / 2 + 0.02 + i * 0.021; return [[x, 0.055, s * (cd / 2 - 0.01)], [x, 0.072, s * (cd / 2 + 0.012)], [x, 0.037, s * (cd / 2 + 0.035)]]; })), 0.0014, M.gold, { seg: 6, sides: 4 });
  return { object: group(bake(kit, still), c.object, left, right, bonds), chip: c, left, right, bonds, still };
}

/** Coiled fibre: a gold-edged drum with visible turns. Axis along y. .run(t) sends light round it. */
function spool(kit, r = 0.22, h = 0.07) {
  const { group, at, cylinder, cables, paint, lathe } = kit;
  const M = metals(kit);
  const coil = cables([range(8 * 28 + 1).map((i) => { const a = (i / 28) * TAU; const v = i / (8 * 28); return [Math.cos(a) * r, (v - 0.5) * h * 0.86, Math.sin(a) * r]; })], h * 0.056, paint(FIBRE, { roughness: 0.3, emissive: 0.2 }), { seg: 8 * 28, sides: 6 });
  const drum = group(
    cylinder(r * 0.97, h, paint(0xe9c98a, { roughness: 0.4, metalness: 0.2 })),
    lathe([[r * 0.34, h / 2], [r * 1.12, h / 2], [r * 1.12, h / 2 + 0.008], [r * 0.34, h / 2 + 0.008], [r * 0.34, h / 2]], paint(0xfff0d2, { roughness: 0.3, metalness: 0.1, opacity: 0.5 }), 64),
    at(cylinder(r * 0.34, h + 0.03, M.gold), 0, 0.004, 0), at(cylinder(r * 0.12, h + 0.045, 'black'), 0, 0.004, 0),
  );
  const ring = (v) => range(49).map((i) => { const a = (i / 48) * TAU; return [Math.cos(a) * r, (v - 0.5) * h * 0.8, Math.sin(a) * r]; });
  const lights = [0.15, 0.5, 0.85].map((v) => pulse(kit, ring(v), h * 0.13, 0xfff1c8, { width: 0.09, seg: 60, closed: true }));
  return { object: group(drum, coil, ...lights), run: (t, k = 1) => lights.forEach((l, i) => l.at((((-t * 0.55 + i * 0.37) % 1) + 1) % 1, k)) };
}

/** Fibre delay module: blue controller, small splitter box and the spool. */
function delayModule(kit, { l = 1.3, d = 0.56 } = {}) {
  const { group, at, box, cables, paint, instances, THREE } = kit;
  const M = metals(kit);
  const s = spool(kit, 0.2, 0.075);
  s.object.position.set(0.34, 0.062, 0);
  const yellow = paint(FIBRE, { roughness: 0.35, emissive: 0.22 });
  const still = group(
    box(l, 0.03, d, paint(0x767983, { metalness: 0.45, roughness: 0.38 }), 0.006),
    at(box(0.34, 0.11, 0.3, paint(0x5563a6, { metalness: 0.4, roughness: 0.32 }), 0.012), -0.34, 0.07, 0.06),
    at(box(0.15, 0.08, 0.13, paint(0x3a3b42, { metalness: 0.4, roughness: 0.4 }), 0.01), 0.0, 0.055, 0.05),
    at(box(0.03, 0.12, d + 0.03, paint(0x4a5592, { metalness: 0.45, roughness: 0.36 }), 0.008), -l / 2, 0.02, 0),
    instances(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 12), M.steel, [[-0.47, -0.05], [-0.21, -0.05], [-0.47, 0.17], [-0.21, 0.17]].map(([x, z]) => ({ p: [x, 0.127, z] }))),
    instances(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 12), M.steel, [[-0.58, -0.24], [0.6, -0.24], [-0.58, 0.24], [0.6, 0.24]].map(([x, z]) => ({ p: [x, 0.02, z] }))),
  );
  const run = [[-l / 2, 0.05, -0.18], [-0.45, 0.05, -0.18], [-0.1, 0.045, -0.2], [0.2, 0.05, -0.215], [0.34, 0.06, -0.2]];
  const back = [[0.34, 0.06, 0.2], [0.22, 0.06, 0.18], [0.12, 0.055, 0.07], [0.07, 0.055, 0.05]];
  const mid = [[-0.07, 0.055, 0.05], [-0.12, 0.06, 0.05], [-0.17, 0.06, 0.06]];
  const out = [[-0.51, 0.06, 0.06], [-0.56, 0.055, 0.06], [-l / 2, 0.05, 0.06]];
  still.add(cables([run, back, mid, out], 0.006, yellow, { seg: 24, sides: 8 }));
  const light = pulse(kit, run, 0.014, 0xfff1c8, { width: 0.14, seg: 40 });
  const detail = group(s.object, light);
  return { object: group(bake(kit, still), detail), detail, run: (t) => { s.run(t); light.at((t * 0.5) % 1.5 - 0.2, 1); } };
}

/* ---------- racks: 1.36 wide, 4.6 tall, 1.6 deep, centred on the origin ---------- */

const [RW, RH, RD] = [1.36, 4.6, 1.6];
const FRONT = RD / 2 - 0.06;
const RACK_X = (i) => (i - 1.5) * 1.43;

const paints = new WeakMap();
function finish(kit) {
  if (!paints.has(kit)) {
    paints.set(kit, {
      frame: kit.paint(0x35363d, { metalness: 0.6, roughness: 0.38 }),
      frameDeep: kit.paint(0x15161a, { metalness: 0.3, roughness: 0.6 }),
      taupe: kit.paint(0x8d8a87, { metalness: 0.45, roughness: 0.42 }),
      grey: kit.paint(0x55565c, { metalness: 0.45, roughness: 0.42 }),
      dark: kit.paint(0x34353b, { metalness: 0.45, roughness: 0.4 }),
      blue: kit.paint(0x4a5592, { metalness: 0.45, roughness: 0.36, emissive: 0.05 }),
      lit: kit.paint(0xf2c795, { roughness: 0.45, emissive: 0.5 }),
      led: kit.paint(0x7fe3ff, { emissive: 1.6 }),
      ledWarm: kit.paint(0xffb347, { emissive: 1.4 }),
      yellow: kit.paint(FIBRE, { roughness: 0.35, emissive: 0.25 }),
    });
  }
  return paints.get(kit);
}

function rackFrame(kit) {
  const F = finish(kit);
  const { group, instances, THREE } = kit;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const bars = [];
  [-1, 1].forEach((x) => [-1, 1].forEach((z) => bars.push({ p: [x * (RW / 2 - 0.04), 0, z * (RD / 2 - 0.045)], s: [0.08, RH, 0.09] })));
  [-1, 1].forEach((y) => {
    [-1, 1].forEach((z) => bars.push({ p: [0, y * (RH / 2 - 0.05), z * (RD / 2 - 0.045)], s: [RW, 0.1, 0.09] }));
    [-1, 1].forEach((x) => bars.push({ p: [x * (RW / 2 - 0.04), y * (RH / 2 - 0.05), 0], s: [0.08, 0.1, RD] }));
  });
  [-1, 1].forEach((x) => range(3).forEach((i) => bars.push({ p: [x * (RW / 2 - 0.03), -1.1 + i * 1.1, 0], s: [0.03, 0.06, RD] })));
  const rails = [-1, 1].map((x) => ({ p: [x * 0.575, 0, FRONT - 0.03], s: [0.05, RH - 0.2, 0.05] }));
  const holes = [-1, 1].flatMap((x) => range(64).map((i) => ({ p: [x * 0.575, -2.1 + i * 0.066, FRONT - 0.004], s: [0.018, 0.026, 0.004] })));
  const ducts = [-1, 1].flatMap((x) => range(46).map((i) => ({ p: [x * (RW / 2 - 0.06), -2.1 + i * 0.092, 0.36], s: [0.04, 0.05, 0.2] })));
  return group(
    instances(unit, F.frame, bars), instances(unit, F.frame, rails), instances(unit, F.frameDeep, holes), instances(unit, F.frameDeep, ducts),
    instances(unit, F.frameDeep, [{ p: [0, RH / 2 - 0.02, 0], s: [RW - 0.1, 0.02, RD - 0.1] }, { p: [0, -RH / 2 + 0.03, 0], s: [RW - 0.1, 0.03, RD - 0.1] }]),
    instances(new THREE.CylinderGeometry(0.045, 0.06, 0.08, 16), F.frameDeep, [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ p: [x * (RW / 2 - 0.1), -RH / 2 - 0.04, z * (RD / 2 - 0.12)] })))),
    instances(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 24).rotateX(Math.PI / 2), metals(kit).steel, [{ p: [0, RH / 2 - 0.05, RD / 2 + 0.004] }]),
  );
}

/** Things sold by the "U": plain boxes with ears, handles, vents and a few lamps. top: y of the upper edge. */
function unitBox(kit, top, h, look = 'grey', extra = 'vent') {
  const F = finish(kit);
  const { group, at, box, instances, THREE } = kit;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const y = top - h / 2;
  const g = group(at(box(1.08, h - 0.014, 1.1, F[look], 0.01), 0, y, FRONT - 0.56), at(box(1.2, h - 0.014, 0.02, F[look], 0.006), 0, y, FRONT + 0.006));
  g.add(instances(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 12).rotateX(Math.PI / 2), metals(kit).steel, [-1, 1].flatMap((x) => (h > 0.15 ? [-1, 1] : [0]).map((v) => ({ p: [x * 0.575, y + v * (h / 2 - 0.045), FRONT + 0.02] })))));
  if (extra === 'vent') g.add(instances(unit, F.frameDeep, range(26).map((i) => ({ p: [-0.36 + i * 0.022, y, FRONT + 0.017], s: [0.01, h * 0.5, 0.003] }))));
  if (extra === 'ports') g.add(instances(new THREE.CylinderGeometry(0.018, 0.022, 0.03, 14).rotateX(Math.PI / 2), metals(kit).gold, range(10).map((i) => ({ p: [-0.4 + i * 0.07, y, FRONT + 0.026] }))));
  if (extra === 'knobs') g.add(instances(new THREE.CylinderGeometry(0.03, 0.034, 0.04, 24).rotateX(Math.PI / 2), F.frameDeep, [-0.38, -0.26, 0.24].map((x) => ({ p: [x, y, FRONT + 0.03] }))), at(box(0.24, h * 0.46, 0.006, F.frameDeep, 0), -0.02, y, FRONT + 0.018));
  if (extra !== 'none') g.add(instances(unit, F.led, [{ p: [0.42, y, FRONT + 0.018], s: [0.016, 0.016, 0.004] }]), instances(unit, F.ledWarm, [{ p: [0.46, y, FRONT + 0.018], s: [0.016, 0.016, 0.004] }]));
  if (h > 0.22) g.add(instances(unit, metals(kit).steel, [-1, 1].flatMap((x) => [{ p: [x * 0.51, y, FRONT + 0.06], s: [0.016, h * 0.62, 0.016] }, { p: [x * 0.51, y + h * 0.29, FRONT + 0.035], s: [0.016, 0.016, 0.05] }, { p: [x * 0.51, y - h * 0.29, FRONT + 0.035], s: [0.016, 0.016, 0.05] }])));
  return g;
}

/** A crate of upright cards. skip: slot left empty for a detailed card. */
function crate(kit, top, h, n, { look = 'dark', skip = -1, only = null } = {}) {
  const F = finish(kit);
  const { group, instances, THREE } = kit;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const y = top - h / 2;
  const pitch = 1.06 / n;
  const slots = (only || range(n)).filter((i) => i !== skip).map((i) => -0.53 + (i + 0.5) * pitch);
  const inner = h - 0.1;
  const g = group(
    instances(unit, F.taupe, [-1, 1].map((s) => ({ p: [0, y + s * (h / 2 - 0.025), FRONT - 0.3], s: [1.18, 0.034, 0.66] }))),
    instances(unit, F.frameDeep, [{ p: [0, y, FRONT - 0.95], s: [1.1, h, 0.02] }]),
    instances(unit, F[look], slots.map((x) => ({ p: [x, y, FRONT + 0.012], s: [pitch - 0.012, inner, 0.03] }))),
    instances(unit, F.dark, slots.map((x) => ({ p: [x, y, FRONT - 0.45], s: [pitch * 0.62, inner * 0.94, 0.88] }))),
    instances(unit, F.frameDeep, slots.map((x) => ({ p: [x, y - inner * 0.3, FRONT + 0.032], s: [pitch * 0.3, inner * 0.2, 0.012] }))),
    instances(unit, metals(kit).steel, slots.flatMap((x) => [-1, 1].map((s) => ({ p: [x, y + s * (inner / 2 - 0.03), FRONT + 0.03], s: [0.018, 0.018, 0.01] })))),
    instances(unit, F.led, slots.map((x) => ({ p: [x, y + inner * 0.3, FRONT + 0.029], s: [0.02, 0.01, 0.004] }))),
  );
  g.userData.slot = (i) => -0.53 + (i + 0.5) * pitch;
  return g;
}

const LAY = { sources: 2.1, blueA: 1.2, blueB: 0.42, refinery: -0.24, routing: -0.62, qpu: -1.18 };

function laserRack(kit) {
  const g = kit.group(rackFrame(kit));
  let y = 2.12;
  [[0.12, 'dark', 'vent'], [0.12, 'grey', 'knobs'], [0.2, 'grey', 'knobs'], [0.12, 'dark', 'ports'], [0.24, 'grey', 'knobs'], [0.2, null], [0.2, 'taupe', 'ports'], [0.12, 'dark', 'vent'], [0.2, 'grey', 'knobs'], [0.2, 'grey', 'knobs'], [0.3, 'dark', 'logo'], [0.12, 'dark', 'ports'], [0.12, 'dark', 'ports'], [0.12, 'dark', 'ports'], [0.12, 'dark', 'vent'], [0.3, 'dark', 'vent']].forEach(([h, look, extra]) => {
    if (look) g.add(unitBox(kit, y, h, look, extra === 'logo' ? 'none' : extra));
    if (extra === 'logo') g.add(kit.at(decal(kit, LOGO, 0.82, { lit: 0.7 }), 0, y - h / 2, FRONT + 0.02));
    y -= h + 0.016;
  });
  g.add(unitBox(kit, -1.72, 0.34, 'taupe', 'vent'));
  return g;
}

function computeRack(kit, { skip = {}, drawers = 2 } = {}) {
  const g = kit.group(
    rackFrame(kit),
    crate(kit, LAY.sources, 0.62, 8, { look: 'grey', skip: skip.sources }),
    unitBox(kit, 1.46, 0.23, 'taupe', 'ports'),
    crate(kit, LAY.blueA, 0.62, 8, { look: 'blue', skip: skip.blueA }),
    unitBox(kit, 0.56, 0.12, 'grey', 'vent'),
    crate(kit, LAY.blueB, 0.62, 8, { look: 'blue', skip: skip.blueB }),
    crate(kit, LAY.routing, 0.5, 8, { look: 'blue', only: [1, 2, 4, 5, 7] }),
  );
  if (!skip.refinery) g.add(unitBox(kit, LAY.refinery, 0.34, 'taupe', 'ports'));
  range(drawers).forEach((i) => { if (!(skip.qpu && i === 0)) g.add(unitBox(kit, LAY.qpu - i * 0.24, 0.22, 'taupe', 'ports')); });
  return g;
}

/** Turns a flat module into an upright card whose chip faces left (−x) and whose front panel faces out (+z). */
function upright(kit, o) {
  o.quaternion.setFromRotationMatrix(new kit.THREE.Matrix4().makeBasis(new kit.THREE.Vector3(0, 0, -1), new kit.THREE.Vector3(-1, 0, 0), new kit.THREE.Vector3(0, 1, 0)));
  return o;
}

/** A drawer with the lid off: chip module in a shallow tray, front panel at +z. */
function drawer(kit, kind, chipL) {
  const F = finish(kit);
  const { group, at, box } = kit;
  const m = chipModule(kit, kind, { l: 1.0, d: 0.86, chipL, front: 0x8d8a87 });
  m.object.rotation.y = 0;
  m.object.position.y = -0.03;
  const tray = bake(kit, group(
    at(box(1.08, 0.02, 1.06, F.taupe, 0.006), 0, -0.075, 0),
    ...[-1, 1].map((s) => at(box(0.02, 0.15, 1.06, F.taupe, 0.006), s * 0.53, -0.01, 0)),
    at(box(1.2, 0.2, 0.024, F.taupe, 0.008), 0, 0.01, 0.53),
    at(box(1.08, 0.15, 0.02, F.taupe, 0.006), 0, -0.01, -0.52),
  ));
  return { object: group(tray, m.object), inner: m.object, chip: m.chip };
}

/* ---------- the cold photon counters ---------- */

function cryostats(kit) {
  const { group, at, cylinder, lathe, instances, cables, box, THREE } = kit;
  const M = metals(kit);
  const F = finish(kit);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const f = kit.fridge({ lines: 16, coil: true });
  // 36 sensors in a copper block under the coldest plate
  const pods = range(36).map((i) => [(i % 6 - 2.5) * 0.15, (Math.floor(i / 6) - 2.5) * 0.15]);
  f.payload.add(
    at(box(1.02, 0.07, 1.02, M.copper, 0.015), 0, -0.22, 0),
    at(cylinder(0.12, 0.2, M.gold), 0, -0.1, 0),
    instances(new THREE.CylinderGeometry(0.044, 0.05, 0.13, 20), M.gold, pods.map(([x, z]) => ({ p: [x, -0.31, z] }))),
    instances(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 12), M.steel, pods.map(([x, z]) => ({ p: [x, -0.4, z] }))),
  );
  const paths = pods.map(([x, z], i) => {
    const a = Math.atan2(z, x) + 0.02;
    const R = 0.98 + (i % 5) * 0.02;
    return [[x, -0.42, z], [x, -0.52 - (i % 4) * 0.02, z], [Math.cos(a) * 0.7, -0.56, Math.sin(a) * 0.7], [Math.cos(a) * R, -0.3, Math.sin(a) * R], [Math.cos(a) * R * 1.02, 0.4, Math.sin(a) * R * 1.02], [Math.cos(a) * 1.16, 1.4, Math.sin(a) * 1.16], [Math.cos(a) * 1.24, 2.9, Math.sin(a) * 1.24]];
  });
  f.payload.add(cables(paths, 0.0085, F.yellow, { seg: 40, sides: 6 }));
  const lights = [2, 9, 16, 23, 31, 34].map((i) => pulse(kit, [...paths[i]].reverse(), 0.02, 0xfff1c8, { width: 0.05, seg: 60 }));
  f.payload.add(...lights);
  const sparks = [2, 9, 16, 23, 31, 34].map((i) => at(kit.glow(0xfff1c8, 0.42, 0), pods[i][0], -0.36, pods[i][1]));
  f.payload.add(...sparks);

  const closed = at(group(
    lathe([[0, -1.5], [1.2, -1.5], [1.3, -1.44], [1.3, 0.5], [1.38, 0.5], [1.38, 0.58], [1.33, 0.58], [1.33, 2.14], [1.46, 2.14], [1.46, 2.26], [0, 2.26]], kit.paint(0xc9ced8, { metalness: 0.5, roughness: 0.36 }), 96),
    instances(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 6), 'darkMetal', range(28).map((i) => ({ p: [Math.cos((i / 28) * TAU) * 1.4, 2.29, Math.sin((i / 28) * TAU) * 1.4] }))),
    at(cylinder(0.3, 0.5, M.steel), 0.5, 2.5, 0.2), at(cylinder(0.22, 0.7, M.steel), -0.5, 2.6, -0.1),
  ), 3.25, 0, -0.9);
  const frame = instances(unit, F.frame, [
    { p: [1.6, 0.1, -1.7], s: [0.12, 4.9, 0.12] }, { p: [4.95, 0.1, -1.7], s: [0.12, 4.9, 0.12] },
    { p: [1.6, 2.5, -1.7], s: [6.7, 0.12, 0.12] }, { p: [1.6, -2.3, -1.7], s: [6.7, 0.12, 0.12] },
  ]);
  const object = group(bake(kit, group(...Object.values(f.stages), f.object, closed, frame)));
  // bake() leaves the moving light where it was, inside the payload
  return {
    object,
    update(t) {
      lights.forEach((l, i) => {
        const u = (t * 0.22 + i * 0.173) % 1.25;
        l.at(u, u < 1 ? 1 : 0);
        sparks[i].material.opacity = u > 0.97 ? Math.exp(-(u - 0.97) * 12) : 0;
      });
    },
  };
}

/* ---------- the machine ---------- */

export function buildMachine(kit) {
  const { group, at, cables, floorShadow } = kit;
  const F = finish(kit);
  const z = FRONT;

  const racks = [
    laserRack(kit), computeRack(kit, { skip: { sources: 0 } }), computeRack(kit, { skip: { refinery: true } }), computeRack(kit, { skip: { blueA: 0, qpu: true }, drawers: 1 }),
  ].map((o, i) => at(group(bake(kit, o), at(floorShadow(1.7), 0, -RH / 2 - 0.08, 0.1)), RACK_X(i), 0, 0));
  // the lit shelf: seed laser and pulse carver
  const litTop = 2.12 - (0.12 + 0.12 + 0.2 + 0.12 + 0.24 + 5 * 0.016);
  const lit = at(group(bake(kit, unitBox(kit, 0, 0.2, 'lit', 'knobs')), at(kit.glow(0xffc98a, 1.5, 0.4), 0, -0.1, FRONT + 0.1)), RACK_X(0), litTop, 0);

  // yellow fibre between the routing crates and the QPU drawers, and to the neighbouring racks
  const loops = [];
  const slot = (i) => -0.53 + (i + 0.5) * (1.06 / 8);
  const [yr, yq] = [LAY.routing - 0.12, LAY.qpu - 0.11];
  range(3).forEach((r) => {
    const X = RACK_X(r + 1);
    [[1, -1, 0], [2, -1, 1], [4, 1, 1], [5, 1, 0]].forEach(([c, s, k]) => {
      const [x0, out, e] = [X + slot(c), 0.6 + (1 - k) * 0.1, 0.12 + k * 0.05];
      const down = yq - (1 - k) * 0.12;
      loops.push([[x0, yr, z + 0.03], [x0, yr + 0.02, z + 0.1], [x0 + s * 0.04, yr + 0.18, z + e + 0.05], [x0 + s * 0.16, yr + 0.02, z + e + 0.05], [X + s * (out - 0.12), yr - 0.03, z + e], [X + s * out, yr - 0.14, z + e], [X + s * out, down + 0.12, z + e], [X + s * (out - 0.12), down, z + e], [X + s * 0.26, down, z + e], [X + s * 0.16, yq, z + 0.09], [X + s * (0.09 + k * 0.05), yq, z + 0.03]]);
    });
    if (r < 2) {
      range(2).forEach((k) => loops.push([[X + slot(7), yr - k * 0.06, z + 0.03], [X + slot(7) + 0.02, yr - k * 0.06, z + 0.14], [X + 0.74, yr - 0.2 - k * 0.06, z + 0.24], [X + 1.1, yq - 0.3 - k * 0.07, z + 0.22], [X + 1.3, yq - 0.02 - k * 0.24, z + 0.12], [X + 1.36 + k * 0.07, yq - k * 0.24, z + 0.03]]));
    }
  });
  // pump light leaves the laser rack over the top
  const feeds = range(3).flatMap((r) => range(3).map((k) => {
    const x1 = RACK_X(r + 1) - 0.3 + k * 0.3;
    const x0 = RACK_X(0) - 0.24 + r * 0.17 + k * 0.05;
    const top = RH / 2;
    const h = 0.18 + r * 0.13 + k * 0.03;
    return [[x0, top, -0.2 - k * 0.05], [x0, top + h * 0.75, -0.2 - k * 0.05], [x0 + (x1 - x0) * 0.2, top + h, -0.1], [x0 + (x1 - x0) * 0.8, top + h, 0], [x1, top + h * 0.7, 0.05 + k * 0.04], [x1, top, 0.05 + k * 0.04]];
  }));
  const fibres = group(cables(loops, 0.0125, F.yellow, { seg: 60, sides: 7 }), cables(feeds, 0.0125, F.yellow, { seg: 44, sides: 7 }));
  const flying = [0, 3, 5, 6, 8, 10, 13].map((i) => pulse(kit, loops[i % loops.length], 0.03, 0xfff1c8, { width: 0.045, seg: 90 }));
  const pumping = [1, 4, 8].map((i) => pulse(kit, feeds[i], 0.03, ROSE, { width: 0.05, seg: 70, hot: 0.4 }));
  fibres.add(...flying, ...pumping);

  const card = chipModule(kit, 'source', { front: 0x55565c });
  const cardPart = at(group(upright(kit, card.object)), RACK_X(1) + slot(0), LAY.sources - 0.31, z - 0.63);
  const delay = delayModule(kit);
  const delayPart = at(group(upright(kit, delay.object)), RACK_X(3) + slot(0), LAY.blueA - 0.31, z - 0.63);
  const refinery = drawer(kit, 'refinery', 0.8);
  const refineryPart = at(refinery.object, RACK_X(2), LAY.refinery - 0.16, z - 0.52);
  const qpu = drawer(kit, 'qpu', 0.52);
  const qpuPart = at(qpu.object, RACK_X(3), LAY.qpu - 0.11, z - 0.52);
  const cold = cryostats(kit);
  const coldPart = at(cold.object, 9, 0, 0);
  coldPart.add(at(floorShadow(3), 0.8, -2.42, 0));

  const mods = ['sources', 'refinery', 'qpu', 'fibre'];
  const others = (id, first) => [...mods.filter((m) => m !== id), 'detectors', 'racks', 'loops', ...range(first).map((i) => `rack${i}`)];
  // chips and fibres inside closed modules can't be seen from across the room
  const inside = [card.chip.object, card.left, card.right, card.bonds, refinery.inner, qpu.inner, delay.detail];
  return {
    object: at(group(...racks, lit, fibres, cardPart, delayPart, refineryPart, qpuPart, coldPart, lamps(kit, [[-4, 5, 8, 1.7], [8, 3, 5, 0.9, 0xcfe4ff], [6, 4, -6, 2.2, 0xa9d6ff], [-7, 2, -4, 1.4, 0xa9d6ff]])), 0, -0.1, 0),
    parts: {
      racks: { object: lit, explode: [0, 0, 0], anchor: [-0.5, 0, FRONT] },
      ...Object.fromEntries(racks.map((o, i) => [`rack${i}`, { object: o, explode: [0, 0, 0] }])),
      loops: { object: fibres, explode: [0, 0, 0] },
      sources: { object: cardPart, explode: [0, 0, 1.32], anchor: [-0.05, -0.21, 0.02] },
      detectors: { object: coldPart, explode: [0, 0, 0], anchor: [0.4, -1.0, 0.4] },
      refinery: { object: refineryPart, explode: [0, 0, 1.12], anchor: [0.3, 0.05, -0.24] },
      fibre: { object: delayPart, explode: [0, 0, 1.32], anchor: [-0.1, 0.12, -0.34] },
      qpu: { object: qpuPart, explode: [0, 0, 1.12], anchor: [0.2, 0.05, -0.27] },
    },
    shots: {
      hero: { pos: [-4.5, 1.0, 12.4], look: [0.0, -0.25, 0], hide: ['detectors'] },
      racks: { pos: [-5.7, 1.2, 6.6], look: [-1.35, 0.3, 0.2], explode: 0, hide: ['detectors'] },
      sources: { pos: [RACK_X(1) + slot(0) - 1.2, 2.1, 3.6], look: [RACK_X(1) + slot(0) + 0.05, 1.74, 1.42], hide: others('sources', 1) },
      detectors: { pos: [7.4, -0.9, 6.4], look: [9.5, -0.15, 0], explode: 0, hide: ['racks', 'rack0', 'rack1', 'rack2', 'rack3', 'loops', ...mods] },
      refinery: { pos: [RACK_X(2) - 1.0, 1.35, 3.75], look: [RACK_X(2) - 0.02, -0.46, 1.4], hide: others('refinery', 2) },
      fibre: { pos: [RACK_X(3) + slot(0) - 1.3, 1.25, 3.7], look: [RACK_X(3) + slot(0) + 0.05, 0.84, 1.42], hide: others('fibre', 3) },
      qpu: { pos: [RACK_X(3) - 0.95, 0.35, 3.5], look: [RACK_X(3) - 0.02, -1.36, 1.4], hide: others('qpu', 3) },
    },
    update({ t, chapter }) {
      inside.forEach((o) => { o.visible = chapter !== 'hero'; });
      flying.forEach((f, i) => f.at((t * 0.24 + i * 0.19) % 1.25 - 0.12, 1));
      pumping.forEach((f, i) => f.at((t * 0.3 + i * 0.4) % 1.4 - 0.15, 1));
      const cycle = (chip, v, n) => chip.flows.forEach((f, i) => { if (i < n) f.at((t * v + i * 0.013) % 1.35 - 0.12, 0.95); else f.at((t * 0.8 + i * 0.2) % 1, 0.8); });
      cycle(card.chip, 0.3, 4);
      cycle(refinery.chip, 0.26, 2);
      cycle(qpu.chip, 0.26, 4);
      qpu.chip.flows[4].fill(0.32);
      delay.run(t);
      cold.update(t);
    },
  };
}

/* ---------- how it is made ---------- */

/** Quartz tube, glowing coils and a boat of wafers whose colour shifts as the film thickens. */
function furnace(kit) {
  const { group, at, box, instances, paint, plate, rod, THREE } = kit;
  const N = 13;
  const wafer = plate(1.12, 0.035, 'silicon').geometry.rotateZ(Math.PI / 2);
  const film = new THREE.MeshPhysicalMaterial({ color: 0x9aa0a8, metalness: 0.6, roughness: 0.2, emissiveIntensity: 0.14, iridescence: 0.7, iridescenceIOR: 1.9 });
  const wafers = instances(wafer, film, range(N).map((i) => ({ p: [(i - (N - 1) / 2) * 0.3, 0, 0] })));
  const heat = paint(0xff6a2a, { roughness: 0.5, emissive: 1.1 });
  const coils = instances(new THREE.TorusGeometry(1.66, 0.04, 10, 100).rotateY(Math.PI / 2), heat, range(7).map((i) => ({ p: [-2.4 + i * 0.8, 0, 0] })));
  coils.castShadow = false;
  const quartz = kit.mesh(new THREE.CylinderGeometry(1.46, 1.46, 5.9, 80, 1, true).rotateZ(Math.PI / 2), 'glass');
  quartz.castShadow = false;
  const rims = instances(new THREE.TorusGeometry(1.46, 0.05, 12, 80).rotateY(Math.PI / 2), metals(kit).steel, [-2.95, 2.95].map((x) => ({ p: [x, 0, 0] })));
  const boat = group(...[-1, 1].flatMap((k) => [rod([-2.3, -0.92, k * 0.62], [2.3, -0.92, k * 0.62], 0.05, 'glass', 12)]), rod([-2.3, -1.13, 0], [2.3, -1.13, 0], 0.05, 'glass', 12));
  const shell = at(box(6.1, 0.24, 2.7, paint(0x3b3f48, { metalness: 0.5, roughness: 0.45 }), 0.04), 0, -1.95, 0);
  const gas = instances(new THREE.SphereGeometry(0.026, 8, 6), paint(0xa5dcff, { emissive: 0.9 }), range(120).map(() => ({ p: [0, 0, 0] })));
  gas.castShadow = false;
  gas.frustumCulled = false;
  const h = (i, n) => { const v = Math.sin((i + 1) * 12.9898 + n * 37.719) * 43758.5453; return v - Math.floor(v); };
  const seed = range(120).map((i) => [h(i, 1), 1.18 + h(i, 2) * 0.2, h(i, 3) * TAU, 0.7 + h(i, 4) * 0.6]);
  const m4 = new THREE.Matrix4();
  const TINTS = [0x8d939c, 0xb98f58, 0xa45a9c, 0x5a55d0, 0x4a86e6].map((c) => new THREE.Color(c)); // thin-film colours in the order they appear
  return {
    object: group(wafers, coils, quartz, rims, boat, shell, at(kit.glow(0xff6a2a, 7, 0.22), 0, 0, -1.4)),
    gas,
    update(p, t) {
      const grown = kit.ramp(p, 0.12, 0.95);
      const c = Math.min(TINTS.length - 1.001, grown * (TINTS.length - 1));
      film.color.lerpColors(TINTS[Math.floor(c)], TINTS[Math.floor(c) + 1], c % 1);
      film.emissive.copy(film.color);
      const flow = kit.ramp(p, 0.04, 0.14) * (1 - kit.ramp(p, 0.95, 1) * 0.6);
      seed.forEach(([ph, r, a, v], i) => {
        const x = ((ph + t * 0.12 * v) % 1) * 6.4 - 3.2;
        const s = flow * Math.min(1, (3.2 - Math.abs(x)) * 3);
        gas.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(x, Math.cos(a) * r, Math.sin(a) * r));
      });
      gas.instanceMatrix.needsUpdate = true;
    },
  };
}

export function buildProcess(kit) {
  const { group, at, box, paint, ramp, lerp, glow, cables, floorShadow, THREE } = kit;
  const oven = furnace(kit);
  const ovenSet = group(oven.object, oven.gas);

  // the source chip, then its two siblings
  const chips = ['source', 'refinery', 'qpu'].map((k) => lightChip(kit, k));
  const [src, ref, qpu] = chips;
  const film = box(1, 1, 2.48, paint(0x5b77d8, { metalness: 0.4, roughness: 0.18, opacity: 0.93 }), 0);
  const curtain = kit.mesh(new THREE.PlaneGeometry(2.7, 1.5).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb18cff, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, map: kit.texture(8, 128, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#000'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(0, 0, w, h); }) }));
  curtain.castShadow = false;
  curtain.receiveShadow = false;
  const burn = range(5).map((i) => at(glow(0xb18cff, 0.9, 0.7), 0, 0.05, -1 + i * 0.5));
  const front = group(curtain, ...burn);
  curtain.position.y = 0.75;
  const glass = box(4, 1, 2.5, new THREE.MeshPhysicalMaterial({ color: 0xa9c8ff, transparent: true, opacity: 0.2, roughness: 0.08, clearcoat: 1, depthWrite: false }), 0);
  glass.castShadow = false;
  src.object.add(film, front, glass);
  const trio = group(...chips.map((c) => c.object));
  const warm = [-0.84, -0.28, 0.28, 0.84].map((z) => at(glow(0xff7b4a, 0.6, 0), -0.05, 0.16, z - 0.2));
  src.object.add(...warm);

  const card = chipModule(kit, 'source', { front: 0x55565c });
  const cardSet = group(card.object);
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
  const up = upright(kit, new THREE.Object3D()).quaternion.clone();
  const leftHome = card.left.position.clone();

  const F = finish(kit);
  const SLOT = 3;
  const rack = bake(kit, computeRack(kit, { skip: { sources: SLOT } }));
  const slotX = -0.53 + (SLOT + 0.5) * (1.06 / 8);
  const slotY = LAY.sources - 0.31;
  const slotZ = FRONT - 0.63;
  const run = [[slotX, slotY - 0.14, FRONT + 0.05], [slotX, slotY - 0.14, FRONT + 0.22], [slotX + 0.16, slotY - 0.5, FRONT + 0.34], [slotX + 0.24, LAY.blueA - 0.2, FRONT + 0.26], [slotX + 0.22, LAY.blueA - 0.42, FRONT + 0.05]];
  const run2 = [[slotX, slotY + 0.14, FRONT + 0.05], [slotX, slotY + 0.14, FRONT + 0.2], [slotX - 0.35, slotY + 0.32, FRONT + 0.34], [-0.72, slotY + 0.1, FRONT + 0.3], [-0.82, 0.4, FRONT + 0.2], [-0.8, -1.2, FRONT + 0.2], [-0.5, LAY.qpu - 0.11, FRONT + 0.16], [-0.12, LAY.qpu - 0.11, FRONT + 0.03]];
  const plugs = cables([run, run2], 0.014, F.yellow, { seg: 60, sides: 8 });
  const plugLight = [run2, run].map((r) => pulse(kit, r, 0.034, 0xfff1c8, { width: 0.06, seg: 70 }));
  const rackSet = group(rack, plugs, ...plugLight, at(floorShadow(1.8), 0, -RH / 2 - 0.08, 0));

  const shots = [
    { pos: [-5.2, 2.5, 8.2], look: [0, -0.25, 0] },
    { pos: [-2.5, 3.6, 5.5], look: [0, 0.02, 0.05] },
    { pos: [2.7, 3.5, 5.6], look: [0, 0.15, -0.05] },
    { pos: [-1.2, 5.2, 8.4], look: [0, 0.05, 0] },
    { pos: [0.3, 5.2, 4.8], look: [0, 0, 0.05] },
    { pos: [-2.9, 2.5, 5.5], look: [0.08, 1.2, 0.5] },
  ];
  const SPREAD = [[-0.7, 1.55, -0.6], [0, 0, 0], [0.7, -1.5, 0.6]];
  return {
    object: group(ovenSet, trio, cardSet, rackSet, lamps(kit, [[-4, 5, 7, 1.5], [6, 4, -5, 1.6, 0xa9d6ff], [6, 3, 5, 0.6]])),
    camera: shots[0],
    shots,
    update({ s, t }) {
      const cool = 1 - ramp(s, 1, 1.14);
      ovenSet.visible = cool > 0.01;
      ovenSet.scale.setScalar(Math.max(0.01, cool));
      oven.update(Math.min(1, s), t);

      const born = ramp(s, 1.02, 1.18);
      const away = ramp(s, 4, 4.16);
      trio.visible = born > 0.01 && away < 0.99;
      const apart = ramp(s, 3.04, 3.34);
      chips.forEach((c, i) => {
        const rise = i ? ramp(s, 3.12 + i * 0.12, 3.42 + i * 0.12) : 1;
        c.object.visible = rise > 0.01;
        const [x, y, z] = SPREAD[i];
        c.object.position.set(x * apart, y * apart - (1 - rise) * 1.6, z * apart);
        c.object.scale.setScalar(Math.max(0.01, born * (1 - away) * lerp(1, 0.86, apart) * (i ? rise : 1)));
      });

      // etch: a front sweeps across and leaves only the tracks
      const e = lerp(-2, 2, ramp(s, 1.24, 1.86));
      film.visible = e < 1.99;
      film.scale.set(Math.max(0.001, 2 - e), G.h + 0.006, 1);
      film.position.set((2 + e) / 2, (G.h + 0.006) / 2, 0);
      const lit = ramp(s, 1.18, 1.26) * (1 - ramp(s, 1.84, 1.92));
      front.visible = lit > 0.01;
      front.position.x = e;
      curtain.material.opacity = 0.42 * lit;
      burn.forEach((g, i) => { g.material.opacity = lit * (0.6 + 0.25 * Math.sin(t * 9 + i * 1.7)); });

      // bury in glass, then land the heaters on top
      const depth = ramp(s, 2.08, 2.4) * 0.12;
      glass.visible = depth > 0.001;
      glass.scale.y = Math.max(0.001, depth);
      glass.position.y = depth / 2;
      const land = ramp(s, 2.42, 2.68);
      src.metal.visible = land > 0.01;
      src.metal.position.y = lerp(1.3, depth - G.h - 0.012 + 0.004, land);
      const on = ramp(s, 2.7, 2.82);
      src.hot.emissiveIntensity = 0.25 + on * (0.8 + 0.25 * Math.sin(t * 2.2));
      warm.forEach((g) => { g.material.opacity = on * 0.4 * (1 - apart); g.visible = on > 0.01; });
      src.flows.forEach((f, i) => { if (i < 4) f.at((t * 0.3 + i * 0.02) % 1.3 - 0.1, on); else f.at((t * 0.7 + i * 0.2) % 1, on * 0.9); });
      const show = ramp(s, 3.6, 3.75);
      ref.flows.forEach((f, i) => f.at((t * 0.26 + i * 0.02) % 1.3 - 0.1, show));
      qpu.flows.forEach((f, i) => { if (i < 4) f.at((t * 0.26 + i * 0.02) % 1.3 - 0.1, show); else f.fill(show * 0.35); });

      // fibre blocks feel for the light, then lock
      const boarded = ramp(s, 4.06, 4.24);
      const seat = ramp(s, 5.02, 5.32);
      cardSet.visible = boarded > 0.01;
      cardSet.scale.setScalar(Math.max(0.01, boarded * lerp(3.3, 1, seat)));
      cardSet.quaternion.slerpQuaternions(flat, up, seat);
      const slide = ramp(s, 5.42, 5.76);
      cardSet.position.set(slotX * seat, slotY * seat, lerp(0, slotZ + (1 - slide) * 1.35, seat));
      const near = ramp(s, 4.26, 4.5);
      const hunt = (1 - ramp(s, 4.5, 4.8)) * Math.cos(Math.min(1, Math.max(0, s - 4.5) / 0.3) * 13) * 0.045;
      card.left.position.set(leftHome.x - (1 - near) * 0.5, (1 - near) * 0.25, hunt);
      card.right.position.set((1 - near) * 0.5, (1 - near) * 0.25, -hunt);
      card.left.visible = near > 0.01;
      card.right.visible = near > 0.01;
      const through = near > 0.98 ? Math.exp(-((hunt / 0.013) ** 2)) : 0;
      card.chip.flows.forEach((f, i) => { if (i < 4) f.at((t * 0.45 + i * 0.012) % 1.3 - 0.1, through); else f.at((t * 0.8 + i * 0.2) % 1, through * 0.85); });

      const rackIn = ramp(s, 5.06, 5.36);
      rackSet.visible = rackIn > 0.01;
      rackSet.position.y = -(1 - rackIn) * 5.5;
      plugs.visible = s > 5.8;
      plugLight.forEach((l, i) => l.at((t * 0.4 + i * 0.5) % 1.3 - 0.1, ramp(s, 5.82, 5.9)));
    },
  };
}

/* ---------- the qubit and how it computes ---------- */

// The state the 2025 GKP chip makes when three outputs each hold 3 photons: four peaks of alternating sign.
const PEAKS = [-1.5, -0.5, 0.5, 1.5].map((k) => k * Math.sqrt(TAU));
const SIGNS = [-0.6, 1, -1, 0.6];
const SIGMA = 0.42;
const NORM = SIGNS.reduce((n, c) => n + c * c, 0);
const wignerOf = (x, p) => {
  let w = 0;
  for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) w += SIGNS[j] * SIGNS[k] * Math.exp(-(((x - (PEAKS[j] + PEAKS[k]) / 2) / SIGMA) ** 2)) * Math.cos(p * (PEAKS[j] - PEAKS[k]));
  return (w * Math.exp(-((p * SIGMA) ** 2))) / NORM;
};

/**
 * A Wigner function drawn as a landscape. Height is computed on the graphics card from the formula.
 * .set({ sx, sp, ang, mix, k }): spread along x and p (1 = empty light), rotation, share of grid state, brightness.
 */
function landscape(kit, { size = 4.6, reach = 6.2, amp = 1.1, seg = 150 } = {}) {
  const { THREE } = kit;
  const u = {
    sx: { value: 1 }, sp: { value: 1 }, ang: { value: 0 }, mixer: { value: 0 }, k: { value: 1 }, amp: { value: amp }, zoom: { value: reach / (size / 2) }, half: { value: size / 2 },
    peaks: { value: new THREE.Vector4(...PEAKS) }, signs: { value: new THREE.Vector4(...SIGNS) }, sig: { value: SIGMA }, norm: { value: NORM },
    hi: { value: new THREE.Color(0xffffff) }, mid: { value: new THREE.Color(0x4aa3e8) }, low: { value: new THREE.Color(0x12304a) }, neg: { value: new THREE.Color(ROSE) },
  };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `uniform float sx,sp,ang,mixer,amp,zoom,sig,norm;uniform vec4 peaks,signs;varying float vW;varying vec3 vN;varying vec3 vE;varying vec2 vP;
float W(vec2 q){q*=zoom;float c=cos(ang),s=sin(ang);q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);
float g=exp(-q.x*q.x/(sx*sx)-q.y*q.y/(sp*sp))/(sx*sp);if(mixer<.002)return g;float w=0.;
for(int j=0;j<4;j++)for(int k=0;k<4;k++){float d=(q.x-(peaks[j]+peaks[k])*.5)/sig;w+=signs[j]*signs[k]*exp(-d*d)*cos(q.y*(peaks[j]-peaks[k]));}
return mix(g,w*exp(-q.y*q.y*sig*sig)/norm,mixer);}
void main(){vec2 q=position.xz;float h=W(q);float e=.012;float hx=W(q+vec2(e,0.));float hz=W(q+vec2(0.,e));vW=h;vP=q;
vN=normalize(normalMatrix*vec3(-(hx-h)*amp/e,1.,-(hz-h)*amp/e));vec4 p=modelViewMatrix*vec4(position.x,h*amp,position.z,1.);vE=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform vec3 hi,mid,low,neg;uniform float k,half_;varying float vW;varying vec3 vN;varying vec3 vE;varying vec2 vP;
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float a=abs(vW);vec3 c=vW>0.?mix(mix(low,mid,smoothstep(0.,.32,a)),hi,smoothstep(.3,.95,a)):mix(low,neg,smoothstep(0.,.3,a));
float l=.42+.6*max(0.,dot(n,normalize(vec3(-.35,.75,.55))))+.35*pow(1.-abs(dot(n,vE)),3.);
float v=vW*10.;float f=abs(fract(v-.5)-.5)/max(fwidth(v),1e-4);float iso=(1.-smoothstep(.6,1.6,f))*smoothstep(.02,.06,a);
vec2 g=abs(fract(vP*3.-.5)-.5)/fwidth(vP*3.);float grid=(1.-smoothstep(.4,1.4,min(g.x,g.y)))*.16;
vec3 col=c*l+vec3(.75,.9,1.)*(iso*.35+grid*(1.-smoothstep(.0,.2,a)));
float r=length(vP)/half_;float al=smoothstep(1.,.62,r)*max(.55,smoothstep(0.,.12,a));gl_FragColor=vec4(col,al*k);if(gl_FragColor.a<.01)discard;
#include <colorspace_fragment>
}`,
  }));
  o.material.uniforms.half_ = u.half;
  o.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), size * 0.75);
  o.set = ({ sx = 1, sp = 1 / sx, ang = 0, mix = 0, k = 1 }) => {
    u.sx.value = sx; u.sp.value = sp; u.ang.value = ang; u.mixer.value = mix; u.k.value = k;
    o.visible = k > 0.01;
  };
  return o;
}

const DECK_ART = (g, w, h) => {
  g.fillStyle = '#12304a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(165,220,255,.09)';
  for (let x = 0; x < w; x += 12) for (let y = 0; y < h; y += 12) if ((x * 5 + y * 3) % 7) g.fillRect(x, y, 6, 6);
};

function deck(kit, w, d, x = 0, z = 0) {
  const { group, at, box, paint, THREE } = kit;
  const top = kit.mesh(new THREE.PlaneGeometry(w - 0.03, d - 0.03).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: kit.texture(1024, Math.max(64, Math.round((1024 * d) / w)), DECK_ART), metalness: 0.5, roughness: 0.25 }));
  return at(group(at(box(w, 0.3, d, paint(0x0f2233, { metalness: 0.5, roughness: 0.3 }), 0.03), 0, -0.153, 0), top), x, 0, z);
}

const T = { w: 0.11, h: 0.09 };
const onTrack = (pts) => pts.map(([x, , z]) => [x, T.h * 0.6, z]);
const flash = (kit, pts, color, o = {}) => {
  const core = pulse(kit, onTrack(pts), 0.065, color, { width: 0.045, seg: 140, ...o });
  const halo = pulse(kit, onTrack(pts), 0.22, color, { width: 0.06, seg: 70, hot: 0, ...o });
  return { object: kit.group(core, halo), at(u, k = 1) { core.at(u, k); halo.at(u, k * 0.28); }, fill(k) { core.fill(k); halo.fill(k * 0.2); } };
};

function stationSqueeze(kit) {
  const { group, at, ramp, lerp, paint, rod } = kit;
  const bus = [[-5.2, 0, 1.72], [5.2, 0, 1.72]];
  const ring = loop(0, 1.72 - 0.74, 0.66, 0.5);
  const guide = paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const pump = flash(kit, bus, ROSE);
  const out = flash(kit, bus, 0xd8f0ff, { width: 0.03 });
  const turn = flash(kit, [...ring, ring[0]], ROSE, { width: 0.2, closed: true });
  const hill = at(landscape(kit, { size: 5.6, reach: 4.4, amp: 1.7 }), 0, 1.35, -1.5);
  const wire = paint(ICE, { emissive: 0.5 });
  const rim = kit.torus(2.5, 0.008, wire, 120);
  rim.position.set(0, 1.35, -1.5);
  const lines = group(rod([-0.9, 0.1, 0.95], [-2.45, 1.33, -1.0], 0.006, wire, 6), rod([0.9, 0.1, 0.95], [2.45, 1.33, -1.0], 0.006, wire, 6));
  return {
    object: group(deck(kit, 10.6, 2.5, 0, 1.2), tracks(kit, [bus, [...ring, ring[0]]], T.w, T.h, guide), pump.object, out.object, turn.object, hill, rim, lines),
    update(p, t) {
      pump.at(lerp(0.02, 1.05, ramp(p, 0, 0.62) * 0.55 + Math.max(0, p) * 0.45), 1 - ramp(p, 0.3, 0.5));
      turn.at(1 - ((t * 0.5) % 1), ramp(p, 0.2, 0.34) * (1 - 0.8 * ramp(p, 0.62, 0.85)));
      out.at(lerp(0.5, 0.93, ramp(p, 0.46, 1)), ramp(p, 0.44, 0.54));
      const q = ramp(p, 0.26, 0.72);
      hill.set({ sx: Math.exp(-q * 1.05) * (1 + Math.sin(t * 1.4) * 0.015), sp: Math.exp(q * 1.05), ang: 0.5 });
    },
  };
}

const RAIL_Z = [-1.35, -0.45, 0.45, 1.35];
/** Four rails crossing at five splitters. */
function meshPaths(x0, x1) {
  const n = 0.075;
  const pair = [[1, 0, 3, 2], [0, 2, 1, 3], [1, 0, 3, 2]];
  const X = [-2.7, 0, 2.7];
  return RAIL_Z.map((z, i) => {
    const path = [[x0, 0, z]];
    X.forEach((x, l) => {
      const j = pair[l][i];
      if (j === i) return;
      const mid = (z + RAIL_Z[j]) / 2;
      const near = mid + Math.sign(z - mid) * n;
      path.push(...bend(x - 0.95, z, x - 0.3, near), ...bend(x + 0.3, near, x + 0.95, z));
    });
    path.push([x1, 0, z]);
    return path;
  });
}

function stationMix(kit) {
  const { group, at, ramp, lerp, paint, instances, THREE } = kit;
  const guide = paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const paths = meshPaths(-5.2, 5.2);
  const lights = paths.map((q) => flash(kit, q, 0xd8f0ff, { width: 0.03 }));
  const hills = RAIL_Z.map(() => landscape(kit, { size: 1.8, reach: 5.2, amp: 0.85, seg: 70 }));
  const heaters = [[-1.35, -1.35], [-1.35, 0.45], [1.35, -0.45], [1.35, 1.35]];
  const hot = paint(0xff7b4a, { roughness: 0.4, emissive: 0.6 });
  const tie = (a, b) => {
    const pts = range(17).map((i) => { const u = i / 16; return [0, 1.05 + Math.sin(u * Math.PI) * 0.75, lerp(a, b, u)]; });
    return pulse(kit, pts, 0.03, CREAM, { seg: 40, hot: 0.5 });
  };
  const ties = [[0, 1], [2, 3], [1, 2]].map(([a, b]) => tie(RAIL_Z[a], RAIL_Z[b]));
  const mover = group(...hills.map((h, i) => at(h, 0, 0.85, RAIL_Z[i])), ...ties);
  return {
    object: group(
      deck(kit, 10.6, 4), tracks(kit, paths, T.w, T.h, guide),
      instances(new THREE.BoxGeometry(0.8, 0.03, 0.06), hot, heaters.map(([x, z]) => ({ p: [x, T.h + 0.05, z] }))),
      instances(new THREE.BoxGeometry(0.1, 0.14, 0.24), metals(kit).gold, heaters.flatMap(([x, z]) => [-1, 1].map((s) => ({ p: [x + s * 0.4, 0.07, z - 0.12] })))),
      ...lights.map((l) => l.object), mover,
    ),
    update(p) {
      const x = lerp(-3.6, 3.7, p);
      lights.forEach((l) => l.at((x + 5.2) / 10.4, 1));
      mover.position.x = x;
      const first = ramp(x, -2.9, -2.3);
      const second = ramp(x, -0.3, 0.3);
      const third = ramp(x, 2.4, 3.0);
      const turnA = ramp(x, -1.75, -0.95) * 0.9;
      const turnB = ramp(x, 0.95, 1.75) * 0.7;
      // alone, a pulse that shares its squeezing with another looks round and blurred
      hills.forEach((h, i) => {
        const inner = i === 1 || i === 2;
        const blur = Math.max(first * 0.55, inner ? second * 0.8 : 0, third);
        const q = 1.0 * (1 - blur);
        const wide = 1 + blur * 0.85;
        const ang = (i % 2 ? Math.PI / 2 : 0) + (i % 2 === 0 ? turnA : 0) + (inner ? turnB : 0);
        h.set({ sx: Math.exp(-q) * wide, sp: Math.exp(q) * wide, ang });
      });
      ties[0].fill(first * 0.8);
      ties[1].fill(first * 0.8);
      ties[2].fill(second * 0.8);
    },
  };
}

function stationCount(kit) {
  const { group, at, box, ramp, paint, sphere, glow, instances, rod, THREE } = kit;
  const guide = paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const Z = [1.85, 1.35, 0.85];
  const X = [-3.0, -2.0, -1.0];
  const counted = Z.map((z, i) => [[-5.0, 0, z], ...bend(-4.7, z, -3.9, 2.25 - i * 0.62), [X[i] - 0.12, 0, 2.25 - i * 0.62]]);
  const kept = [[-5.0, 0, 0.35], ...bend(-4.7, 0.35, -3.2, -0.35), [0.15, 0, -0.35]];
  const M = metals(kit);
  const ends = counted.map((c) => c[c.length - 1]);
  const lights = counted.map((c) => flash(kit, c, 0xd8f0ff, { width: 0.05 }));
  const keep = flash(kit, kept, CREAM, { width: 0.05 });
  const sensors = group(
    instances(new THREE.BoxGeometry(0.62, 0.12, 0.46), M.gold, ends.map(([x, , z]) => ({ p: [x + 0.12, 0.06, z] }))),
    instances(new THREE.BoxGeometry(0.24, 0.04, 0.2), paint(0x9ad9ff, { roughness: 0.2, metalness: 0.5, emissive: 0.25 }), ends.map(([x, , z]) => ({ p: [x + 0.12, 0.14, z] }))),
  );
  const cold = ends.map(([x, , z]) => at(glow(0x9ad9ff, 1.5, 0), x + 0.12, 0.2, z));
  const bead = paint(0xffffff, { emissive: 0.8, roughness: 0.3 });
  const beads = ends.map(([x, , z]) => range(3).map((i) => {
    const g = at(group(sphere(0.105, bead, 20), glow(0xbfe8ff, 0.55, 0.5)), x + 0.12, 0.42 + i * 0.29, z);
    return g;
  }));
  const S = at(landscape(kit, { size: 5.6, reach: 6.0, amp: 1.25, seg: 170 }), 0.1, 2.15, -2.3);
  const wire = paint(ICE, { emissive: 0.5 });
  const rim = kit.torus(2.55, 0.008, wire, 120);
  rim.position.set(0.1, 2.15, -2.3);
  const lines = group(rod([1.84, 0.12, -0.35], [2.55, 2.12, -1.65], 0.006, wire, 6), rod([1.5, 0.12, -0.35], [-2.2, 2.12, -1.25], 0.006, wire, 6));
  return {
    object: group(at(group(deck(kit, 5.4, 3.7, -2.45, 0.95), tracks(kit, [...counted, kept], T.w, T.h, guide), at(box(3.0, 0.05, 1.95, M.copper, 0.01), -1.85, 0.0, 1.63), sensors, ...cold, ...lights.map((l) => l.object), keep.object, ...beads.flat()), 1.7, 0, 0), S, rim, lines),
    update(p, t) {
      const run = ramp(p, 0.02, 0.32) * 1.02;
      const gone = 1 - ramp(run, 0.92, 1);
      lights.forEach((l) => l.at(run, gone));
      keep.at(ramp(p, 0.02, 0.5) * 0.96, 1 - 0.5 * ramp(p, 0.5, 0.7));
      beads.forEach((col, j) => col.forEach((b, i) => {
        const k = ramp(p, 0.3 + i * 0.05 + j * 0.02, 0.35 + i * 0.05 + j * 0.02);
        b.visible = k > 0.01;
        b.scale.setScalar(Math.max(0.01, k));
      }));
      const heard = ramp(p, 0.3, 0.36);
      cold.forEach((g) => { g.material.opacity = heard * 0.55; g.visible = heard > 0.01; });
      const m = ramp(p, 0.5, 0.82);
      S.set({ sx: 1.9, sp: 1.9, mix: m, k: ramp(p, 0.0, 0.08) });
      S.rotation.y = -0.35 + Math.sin(t * 0.25) * 0.12;
    },
  };
}

function stationWeave(kit) {
  const { group, at, ramp, paint, instances, THREE } = kit;
  const guide = paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const n = 0.075;
  const corner = (x, z) => range(9).map((k) => { const a = (Math.PI / 2) * (1 - k / 8); return [x + Math.cos(a) * 0.4, 0, z + Math.sin(a) * 0.4]; });
  const top = [[-5.4, 0, -0.55], ...bend(-4.6, -0.55, -4.0, -n), ...bend(-3.5, -n, -2.9, -0.55), [-2.3, 0, -0.55], ...corner(-2.3, -0.95), [-1.9, 0, -1.2]];
  const low = [[-5.4, 0, 0.55], ...bend(-4.6, 0.55, -4.0, n), ...bend(-3.5, n, -2.9, 0.55), [-2.5, 0, 0.55]];
  const back = [[-1.55, 0, 0.55], [-1.4, 0, 0.55], ...corner(-1.4, 0.15), [-1.0, 0, -1.2]];
  const drum = spool(kit, 0.62, 0.26);
  drum.object.position.set(-2.03, 0.62, 0.62);
  drum.object.rotation.x = 0;
  const legs = kit.cables([[[-2.52, 0.06, 0.55], [-2.62, 0.2, 0.6], [-2.66, 0.46, 0.66], [-2.62, 0.6, 0.8]], [[-1.44, 0.6, 0.8], [-1.4, 0.46, 0.66], [-1.44, 0.2, 0.6], [-1.54, 0.06, 0.55]]], 0.018, paint(FIBRE, { emissive: 0.25, roughness: 0.35 }), { seg: 24, sides: 8 });
  const [a, b, c] = [flash(kit, top, CREAM, { width: 0.05 }), flash(kit, low, CREAM, { width: 0.07 }), flash(kit, back, CREAM, { width: 0.12 })];

  // the web: 12 pulses per tick, newest column nearest the chip
  const [ROWS, TICKS, DX, DZ] = [12, 10, 0.56, 0.42];
  const zs = range(ROWS).map((r) => (r - (ROWS - 1) / 2) * DZ);
  const y = (i, r) => Math.sin(i * 0.55 + r * 0.4) * 0.1;
  const span = (p, q) => {
    const d = new THREE.Vector3(...q).sub(new THREE.Vector3(...p));
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    return { p: p.map((v, k) => (v + q[k]) / 2), r: [e.x, e.y, e.z], s: [1, d.length(), 1] };
  };
  const P = (i, r) => [i * DX, y(i, r), zs[r]];
  const order = range(TICKS).reverse(); // oldest first, so a growing count adds the newest last
  const node = paint(CREAM, { roughness: 0.25, emissive: 0.55 });
  const inTick = paint(ICE, { emissive: 0.55, roughness: 0.4 });
  const acrossTicks = paint(FIBRE, { emissive: 0.55, roughness: 0.4 });
  const nodes = instances(new THREE.SphereGeometry(0.072, 14, 10), node, order.flatMap((i) => range(ROWS).map((r) => ({ p: P(i, r) }))));
  const pairs = instances(new THREE.CylinderGeometry(0.024, 0.024, 1, 6), inTick, order.flatMap((i) => range(ROWS - 1).map((r) => span(P(i, r), P(i, r + 1)))));
  const links = instances(new THREE.CylinderGeometry(0.02, 0.02, 1, 6), acrossTicks, order.slice(1).flatMap((i) => range(ROWS / 2).map((r) => span(P(i, r * 2 + (i % 2)), P(i + 1, r * 2 + (i % 2))))));
  [nodes, pairs, links].forEach((o) => { o.castShadow = false; o.computeBoundingSphere(); });
  const web = group(nodes, pairs, links);
  web.rotation.y = Math.PI / 2; // time runs away from the chips
  const edge = at(kit.glow(CREAM, 3, 0), 0, 0.75, -0.7);
  return {
    object: group(at(group(deck(kit, 4.9, 2.6, -3.15, 0.1), tracks(kit, [top, low, back], T.w, T.h, guide), drum.object, legs, a.object, b.object, c.object), 3.15, 0, 1.3), web, edge),
    update(p, t) {
      const ticks = 1 + p * (TICKS - 1);
      const done = Math.min(TICKS, Math.floor(ticks + 1e-6));
      const u = ticks % 1;
      nodes.count = done * ROWS;
      pairs.count = done * (ROWS - 1);
      links.count = Math.max(0, done - 1) * (ROWS / 2);
      web.position.set(0, 0.75, -0.75 + (TICKS - ticks) * DX);
      a.at(u, 1);
      b.at(u, 1);
      c.at(u, 1);
      drum.run(t);
      edge.material.opacity = 0.35 * (1 - ramp(u, 0, 0.4));
    },
  };
}

function stationRead(kit) {
  const { group, at, ramp, lerp, paint, sphere, glow, beam, THREE } = kit;
  const X = [-2.6, 0, 2.6];
  const Z = [1.55, -0.3, -2.15];
  const ANG = [0, Math.PI / 2, Math.PI / 4];
  const YAW = -Math.PI / 4; // turns every landscape so that all three cuts can be seen from the front
  const size = 3.3;
  const reach = 6.0;
  const zoom = reach / (size / 2);
  const film = new THREE.MeshBasicMaterial({ color: ICE, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
  const curveMat = paint(CREAM, { emissive: 1.0 });
  const dotMat = paint(0xffffff, { emissive: 1.0 });
  const wire = paint(ICE, { emissive: 0.45 });
  const sites = X.map((x, i) => {
    const hill = at(landscape(kit, { size, reach, amp: 0.6, seg: 130 }), 0, 0, 0);
    // the reading is the landscape added up along the direction we don't look at
    const [c, s] = [Math.cos(ANG[i]), Math.sin(ANG[i])];
    const N = 90;
    const raw = range(N + 1).map((k) => {
      const a = (k / N - 0.5) * 2 * reach;
      let sum = 0;
      for (let v = -reach; v <= reach; v += 0.12) sum += wignerOf(c * a + s * v, -s * a + c * v);
      return Math.max(0, sum);
    });
    const max = Math.max(...raw);
    const pts = raw.map((v, k) => [((k / N - 0.5) * 2 * reach) / zoom, (v / max) * 0.95, 0]);
    const curve = kit.tube(pts, 0.017, curveMat, { seg: 260, sides: 6 });
    curve.castShadow = false;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(size, 1.3), film);
    pane.position.y = 0.6;
    const pick = [pts.reduce((m, q) => (q[1] > m[1] && q[0] > 0.05 ? q : m), [0, 0]), pts.reduce((m, q) => (q[1] > m[1] && q[0] < -0.05 ? q : m), [0, 0]), pts.reduce((m, q) => (q[1] > m[1] ? q : m), [0, 0])][i];
    const dot = group(sphere(0.085, dotMat, 20), glow(0xffffff, 0.9, 0.7));
    const sheet = at(group(curve, pane, dot), 0, 0.42, 0);
    const rim = kit.torus(size / 2 - 0.12, 0.007, wire, 100);
    const ray = beam([0, 3.0, 0], [0, 0.5, 0], { color: ROSE, r: 0.07, k: 0.8 });
    const spot = at(glow(ROSE, 1.3, 0.8), 0, 0.5, 0);
    const o = at(group(hill, rim, sheet, ray, spot), x, 0.55, Z[i]);
    o.rotation.y = YAW;
    return { o, hill, sheet, curve, dot, pick, ray, spot };
  });
  const wires = [0, 1].map((i) => {
    const pts = range(25).map((k) => { const u = k / 24; return [lerp(X[i] + sites[i].pick[0] * Math.cos(ANG[i] + YAW), X[i + 1], u), lerp(0.97 + sites[i].pick[1], 1.0, u) + Math.sin(u * Math.PI) * 0.9, lerp(Z[i] - sites[i].pick[0] * Math.sin(ANG[i] + YAW), Z[i + 1], u)]; });
    return [kit.tube(pts, 0.007, paint(CREAM, { emissive: 0.4 }), { seg: 50, sides: 6 }), pulse(kit, pts, 0.05, CREAM, { width: 0.08, seg: 80 })];
  });
  const START = [1.3, 0.2, 1.5];
  return {
    object: group(deck(kit, 9.0, 7.4, 0, -0.3), ...sites.map((s) => s.o), ...wires.flat()),
    update(p) {
      sites.forEach((s, i) => {
        const t0 = i * 0.33;
        const turn = ramp(p, t0 + 0.02, t0 + 0.12);
        s.sheet.rotation.y = lerp(START[i], ANG[i], turn);
        const read = ramp(p, t0 + 0.12, t0 + 0.17);
        const rise = ramp(p, t0 + 0.14, t0 + 0.22);
        s.ray.visible = read > 0.01 && p < t0 + 0.27;
        s.spot.material.opacity = 0.8 * read * (1 - ramp(p, t0 + 0.23, t0 + 0.28));
        s.curve.visible = rise > 0.01;
        s.curve.scale.y = Math.max(0.01, rise);
        const fall = ramp(p, t0 + 0.2, t0 + 0.25);
        s.dot.visible = fall > 0.01;
        s.dot.position.set(s.pick[0], lerp(1.5, s.pick[1], fall), 0);
        s.hill.set({ mix: 1, k: 1 - 0.72 * ramp(p, t0 + 0.2, t0 + 0.27) });
      });
      wires.forEach(([line, light], i) => {
        const go = ramp(p, i * 0.33 + 0.24, i * 0.33 + 0.35);
        line.visible = go > 0.02;
        light.at(go * 1.1 - 0.05, go > 0.01 && go < 0.99 ? 1 : 0);
      });
    },
  };
}

export function buildCore(kit) {
  const { group, at } = kit;
  const GAP = 20;
  const stations = [stationSqueeze, stationMix, stationCount, stationWeave, stationRead].map((f) => f(kit));
  const cams = [
    { pos: [-0.6, 4.6, 9.0], look: [0, 1.15, -0.3] },
    { pos: [-4.8, 6.0, 8.0], look: [-0.1, 0.25, 0.1] },
    { pos: [-0.9, 5.6, 9.0], look: [0.0, 1.0, -0.2] },
    { pos: [-2.3, 5.8, 8.1], look: [0.1, 0.15, -1.3] },
    { pos: [-1.0, 6.7, 10.6], look: [-0.2, 0.4, -0.3] },
  ];
  const shots = cams.map(({ pos, look }, i) => ({ pos: [pos[0] + i * GAP, pos[1], pos[2]], look: [look[0] + i * GAP, look[1], look[2]] }));
  return {
    object: group(...stations.map((s, i) => at(s.object, i * GAP, 0, 0))),
    camera: shots[0],
    shots,
    update({ step, p, t }) {
      stations.forEach((s, i) => {
        s.object.visible = Math.abs(i - step) < 2;
        s.update(i === step ? p : Number(i < step), t);
      });
    },
  };
}
