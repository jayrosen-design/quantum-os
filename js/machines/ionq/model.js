// IonQ Tempo. The cabinet row follows IonQ's product image. The trap is the bowtie-shaped surface trap seen through a
// round window in IonQ's photographs, and the optics follow the beam layout in arXiv 2606.06455: green Raman beams
// steered from both sides by acousto-optic deflectors onto a chain of barium ions that never moves.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three';
import { decal, loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('ionq-white');
const BLUE = 0x6fc4ff; // the chain, as a camera with a 493 nm filter would show it
const GREEN = 0x59ff3d; // 532 nm gate light
const VIOLET = 0x8a6bff;
const ZERO = 0x5b9dff;
const ONE = 0xff9a4d;
const N = 64; // ions in the working register

/** Pale gold with some diffuse in it, so flat faces keep their colour in a dark studio. */
const satin = (kit, color = 0xf2d49a, o = {}) => kit.paint(color, { metalness: 0.78, roughness: 0.3, emissive: 0.07, ...o });
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/* ---------- Glowing ions: one instanced mesh and one point cloud ---------- */

function makeIons(kit, n, { r = 0.004, size = 0.02, color = BLUE } = {}) {
  const balls = kit.instances(new THREE.SphereGeometry(r, 12, 8), kit.paint(color, { emissive: 1.6, roughness: 0.4 }),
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
    dots,
    set(i, x, y, z) { m.makeTranslation(x, y, z); balls.setMatrixAt(i, m); geo.attributes.position.setXYZ(i, x, y, z); },
    flush() { balls.instanceMatrix.needsUpdate = true; geo.attributes.position.needsUpdate = true; },
  };
}

/* ---------- The trap: a gold bowtie. Chain along z, surface normal +y, surface at y = 0 ---------- */

const HALF = 0.62; // half length of the chip
const WAIST = 0.075; // half width of the narrow part
const FLARE = 0.36;
const BOW = [[-0.34, -HALF], [0.34, -HALF], [0.34, -0.52], [WAIST, -FLARE], [WAIST, FLARE], [0.34, 0.52], [0.34, HALF], [-0.34, HALF],
  [-0.34, 0.52], [-WAIST, FLARE], [-WAIST, -FLARE], [-0.34, -0.52]];
const SPAN = 0.66; // length of the chain
const RISE = 0.04; // height of the chain above the chip
const ionZ = (i) => (i / (N - 1) - 0.5) * SPAN;

function drawBowtie(g, w, h) {
  const X = (x) => (x / 0.68 + 0.5) * w;
  const Y = (z) => (z / (2 * HALF) + 0.5) * h;
  const sheen = g.createLinearGradient(0, 0, w, h);
  ['#e8cd97', '#fae9c2', '#cfae72', '#f4dfae', '#bd9d63'].forEach((c, i) => sheen.addColorStop(i / 4, c));
  g.fillStyle = sheen;
  g.fillRect(0, 0, w, h);
  g.lineJoin = 'round';
  [-1, 1].forEach((s) => {
    g.fillStyle = s > 0 ? 'rgba(255,246,220,.3)' : 'rgba(80,54,18,.22)';
    g.beginPath();
    [[-0.34, 0.5], [-WAIST, FLARE], [WAIST, FLARE], [0.34, 0.5], [0.34, HALF], [-0.34, HALF]].forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z * s)) : g.moveTo(X(x), Y(z * s))));
    g.fill();
    for (let i = 0; i < 40; i++) { // traces fan out from the waist to pads at each end
      const f = (i / 39 - 0.5) * 2;
      if (Math.abs(f) < 0.12) continue;
      const pts = [[f * WAIST * 0.94, s * (FLARE - 0.24 * (1 - Math.abs(f)))], [f * WAIST * 0.94, s * FLARE], [f * 0.31, s * 0.53], [f * 0.31, s * HALF]];
      g.strokeStyle = 'rgba(60,38,10,.8)';
      g.lineWidth = w * 0.0035;
      g.beginPath();
      pts.forEach(([x, z], k) => (k ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
      g.stroke();
    }
  });
}

function makeTrap(kit) {
  const { at, group, instances } = kit;
  const wall = satin(kit, 0xe6c484, { roughness: 0.34, emissive: 0.13 });
  const map = kit.texture(840, 1530, drawBowtie);
  const topMat = new THREE.MeshStandardMaterial({ map, metalness: 0.62, roughness: 0.36, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.2 });
  const outline = new THREE.Shape(BOW.map(([x, z]) => new THREE.Vector2(x, -z)));
  const body = kit.mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.13, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).rotateX(-Math.PI / 2), wall);
  body.position.y = -0.136;
  const face = new THREE.ShapeGeometry(outline);
  const p = face.attributes.position;
  for (let i = 0; i < p.count; i++) face.attributes.uv.setXY(i, p.getX(i) / 0.68 + 0.5, p.getY(i) / (2 * HALF) + 0.5);
  const top = at(kit.mesh(face.rotateX(-Math.PI / 2), topMat), 0, 0.0008, 0);

  const pale = satin(kit, 0xfff2d4, { roughness: 0.26 });
  const gold = satin(kit, 0xf4d799);
  const pads = [];
  for (let i = 0; i < 46; i++) {
    const z = ((i + 0.5) / 46 - 0.5) * 0.76;
    [-1, 1].forEach((s) => pads.push({ p: [s * 0.057, 0.001, z] }));
    pads.push({ p: [0, 0.001, z], s: [0.62, 1, 1] });
  }
  const electrodes = group(
    at(kit.box(0.016, 0.006, 0.9, pale, 0.002), 0.027, 0.001, 0), at(kit.box(0.016, 0.006, 0.9, pale, 0.002), -0.027, 0.001, 0),
    instances(new THREE.BoxGeometry(0.03, 0.005, 0.0135), gold, pads),
  );
  // lower tier with bond pads, then wires down to the carrier at each end
  const tier = at(kit.box(0.76, 0.12, 1.36, satin(kit, 0xcdb077, { roughness: 0.42, emissive: 0.12 }), 0.01), 0, -0.196, 0);
  const wires = [];
  for (let i = 0; i < 34; i++) {
    const f = (i + 0.5) / 34 - 0.5;
    [-1, 1].forEach((s) => wires.push({ p: [f * 0.66, -0.15, s * 0.69], r: [0, Math.PI / 2, 0] }));
  }
  const bonds = instances(new THREE.TorusGeometry(0.062, 0.0035, 5, 12, Math.PI), satin(kit, 0xf4d799), wires);
  bonds.castShadow = false;
  const flat = group(body, top, electrodes, tier, bonds);
  flat.traverse((o) => { o.receiveShadow = false; }); // the shadow map is too coarse for a part this small
  const dimmed = [body, top, tier, electrodes.children[0], electrodes.children[2], bonds].map((o) => [o.material, o.material.color.clone(), o.material.emissiveIntensity]);
  const night = new THREE.Color(0x0b1a30);
  const dim = (k) => dimmed.forEach(([m, c, e]) => { m.color.copy(c).lerp(night, 0.86 * k); m.emissiveIntensity = e * (1 - 0.8 * k); });
  return { object: flat, body, top, electrodes, bonds, tier, dim, wireCount: wires.length };
}

/** Machined aluminium block with a rounded pocket and brass screws, as seen through the window. */
function makeBlock(kit) {
  const { at, group, instances } = kit;
  const round = (w, h, r) => {
    const s = new THREE.Shape();
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0);
    s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2);
    s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI);
    s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
    return s;
  };
  const extrude = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 }).rotateX(-Math.PI / 2);
  const metal = kit.paint(0x8790a0, { metalness: 0.8, roughness: 0.36, emissive: 0.03 });
  const plate = round(0.98, 1.16, 0.12);
  plate.holes.push(new THREE.Path(round(0.5, 0.84, 0.2).getPoints(12).reverse()));
  const lip = round(0.8, 1.0, 0.1);
  lip.holes.push(new THREE.Path(round(0.56, 0.9, 0.22).getPoints(12).reverse()));
  const screws = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ p: [a * 0.88, -0.03, b * 1.05] })));
  const brass = kit.paint(0xe6c988, { metalness: 0.8, roughness: 0.3 });
  return group(
    at(kit.mesh(extrude(plate, 0.2, 0.012), metal), 0, -0.3, 0),
    at(kit.mesh(extrude(lip, 0.03, 0.008), metal), 0, -0.09, 0),
    at(kit.box(1.04, 0.05, 1.72, kit.paint(0x1d2025, { metalness: 0.4, roughness: 0.5 }), 0.02), 0, -0.3, 0),
    instances(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 24), brass, screws),
    instances(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 6), 'black', screws.map(({ p }) => ({ p: [p[0], 0.0, p[2]] }))),
  );
}

/* ---------- Vacuum chamber: short drum, round window on top, side windows for the beams ---------- */

const ringOf = (n, r, y, o = {}) => Array.from({ length: n }, (_, i) => {
  const a = ((i + 0.5) / n) * Math.PI * 2;
  return { p: [Math.cos(a) * r, y, Math.sin(a) * r], ...o };
});

function makeChamber(kit) {
  const { at, group, instances, lathe } = kit;
  const steel = kit.paint(0x7a8591, { metalness: 0.85, roughness: 0.32, emissive: 0.03 });
  const bolt = kit.paint(0xd8dde2, { metalness: 0.75, roughness: 0.3 });
  const drum = group(
    lathe([[0, -0.86], [1.62, -0.86], [1.66, -0.82], [1.66, -0.6], [1.6, -0.56], [1.56, -0.56], [1.56, -0.5], [0, -0.5]], steel, 128),
    ...[[-0.62, 0.62], [Math.PI - 0.62, Math.PI + 0.62]].map(([a, b]) => { // walls front and back; the sides stay open for light
      const g = new THREE.CylinderGeometry(1.58, 1.58, 0.6, 48, 1, true, a, b - a);
      const m = kit.mesh(g, steel.clone());
      m.material.side = THREE.DoubleSide;
      return at(m, 0, -0.22, 0);
    }),
  );
  const port = (s) => { // side window
    const g = group(
      kit.mesh(new THREE.TorusGeometry(0.34, 0.06, 16, 64), steel), kit.mesh(new THREE.TorusGeometry(0.44, 0.035, 12, 64), steel),
      kit.mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 48).rotateX(Math.PI / 2), 'sapphire'),
      instances(new THREE.CylinderGeometry(0.026, 0.026, 0.1, 12).rotateX(Math.PI / 2), bolt, Array.from({ length: 10 }, (_, i) => ({ p: [Math.cos(i * 0.628) * 0.44, Math.sin(i * 0.628) * 0.44, 0.03] }))),
    );
    g.rotation.y = s * Math.PI * 0.5;
    g.position.set(s * 1.62, RISE, 0);
    return g;
  };
  const frames = [-1, 1].map((s) => {
    const sh = new THREE.Shape([[-1, -0.56], [1, -0.56], [1, 0.36], [-1, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)));
    sh.holes.push(new THREE.Path().absarc(0, RISE, 0.36, 0, Math.PI * 2, true));
    const m = kit.mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 40 }), steel);
    m.rotation.y = s * Math.PI * 0.5;
    m.position.set(s * 1.5, 0, 0);
    return m;
  });
  const feet = instances(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6), bolt, ringOf(18, 1.61, -0.55));
  const lid = group(
    lathe([[1.24, 0.36], [1.24, 0.5], [1.28, 0.54], [1.66, 0.54], [1.7, 0.5], [1.7, 0.36], [1.66, 0.32], [1.28, 0.32], [1.24, 0.36]], steel, 128),
    instances(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 6), bolt, ringOf(22, 1.49, 0.58)),
    at(kit.cylinder(1.25, 0.05, 'glass', { seg: 96 }), 0, 0.46, 0),
  );
  lid.children[2].castShadow = false;
  const body = group(drum, ...frames, port(-1), port(1), feet);
  body.traverse((o) => { o.receiveShadow = false; });
  return { body, lid };
}

/* ---------- Optics on each side: fibre, deflector, lens ---------- */

const AOD = 3.62; // distance of the deflectors from the chain
const LENS = 2.45;

function makeOptics(kit) {
  const { at, group } = kit;
  const black = kit.paint(0x2b3038, { metalness: 0.45, roughness: 0.4, emissive: 0.05 });
  const side = (s) => {
    const lens = kit.lens(0.34);
    lens.rotation.y = Math.PI / 2;
    const lens2 = kit.lens(0.24);
    lens2.rotation.y = Math.PI / 2;
    const cell = group( // acousto-optic deflector: a crystal with a copper transducer that sound runs through
      at(kit.box(0.42, 0.16, 0.62, black, 0.03), 0, -0.24, 0), at(kit.box(0.42, 0.12, 0.62, black, 0.03), 0, 0.24, 0),
      at(kit.box(0.34, 0.34, 0.4, 'sapphire', 0.01), 0, 0, 0), at(kit.box(0.3, 0.3, 0.09, 'copper', 0.01), 0, 0, 0.27),
      at(kit.cylinder(0.03, 0.4, 'brass'), 0, 0.42, 0.2), at(kit.box(0.16, 0.42, 0.16, black, 0.02), 0, -0.52, 0),
    );
    const collimator = kit.mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 32).rotateZ(Math.PI / 2), 'steelBrushed');
    return group(
      at(lens, s * LENS, RISE, 0), at(lens2, s * 3.06, RISE, 0), at(cell, s * AOD, RISE, 0), at(collimator, s * 4.3, RISE, 0),
      at(kit.box(0.14, 0.62, 0.2, black, 0.02), s * 4.3, -0.42, 0),
      kit.tube([[s * 4.55, RISE, 0], [s * 4.95, RISE, 0.02], [s * 5.05, -0.2, 0.5], [s * 4.7, -0.62, 0.95], [s * 4.1, -0.7, 1.2]], 0.032, kit.paint(0xf2c14e, { roughness: 0.4 }), { seg: 40 }),
    );
  };
  return { left: side(-1), right: side(1) };
}

/** Two pairs of steered beams. aim(which, z, k) points one pair at height z along the chain with brightness k. */
function makeSteering(kit) {
  const legs = [0, 1].map(() => [-1, 1].map((s) => ({
    s,
    a: kit.beam([0, 0, 0], [1, 0, 0], { color: GREEN, r: 0.02, k: 0 }),
    b: kit.beam([0, 0, 0], [1, 0, 0], { color: GREEN, r: 0.02, k: 0 }),
    c: kit.beam([0, 0, 0], [1, 0, 0], { color: GREEN, r: 0.007, k: 0 }),
  })));
  const p = [0, 1, 2, 3].map(() => new THREE.Vector3());
  return {
    object: kit.group(...legs.flat().flatMap(({ a, b, c }) => [a, b, c])),
    aim(which, z, k) {
      legs[which].forEach(({ s, a, b, c }) => {
        p[0].set(s * 4.1, RISE, 0);
        p[1].set(s * AOD, RISE, 0);
        p[2].set(s * LENS, RISE, z);
        p[3].set(-s * 0.02, RISE, z);
        a.set(p[0], p[1]).intensity(k * 0.7);
        b.set(p[1], p[2]).intensity(k * 0.7);
        c.set(p[2], p[3]).intensity(k);
      });
    },
  };
}

// which ions meet, one pair per beat
const PAIRS = [[9, 50], [31, 36], [4, 22], [58, 12], [44, 27], [17, 61], [38, 2], [53, 29]];

/* ---------- The cabinet row ---------- */

function makeRow(kit) {
  const { at, group, instances } = kit;
  const W = 1;
  const H = 3;
  const D = 1.25;
  const shell = kit.paint(0x3a4048, { metalness: 0.55, roughness: 0.42, emissive: 0.04 });
  const door = (upper) => {
    const map = kit.texture(256, 768, (g, w, h) => {
      const f = g.createLinearGradient(0, 0, w * 0.4, h);
      f.addColorStop(0, '#59616e'); f.addColorStop(0.5, '#3b424d'); f.addColorStop(1, '#262b33');
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
      const spill = g.createLinearGradient(0, upper ? h : 0, 0, upper ? h * 0.45 : h * 0.55); // light from the strip
      spill.addColorStop(0, 'rgba(196,226,255,.95)'); spill.addColorStop(0.12, 'rgba(120,170,230,.5)'); spill.addColorStop(0.45, 'rgba(70,120,190,.18)'); spill.addColorStop(1, 'rgba(60,110,180,0)');
      g.fillStyle = spill;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(8,10,14,.5)';
      for (let y = 4; y < h; y += 8) g.fillRect(6, y, w - 12, 3.4);
    });
    return new THREE.MeshStandardMaterial({ map, metalness: 0.45, roughness: 0.38, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.32 });
  };
  const doorMats = [door(false), door(true)];
  const lamp = kit.paint(0xe8f4ff, { emissive: 1.9 });
  const bank = (xs) => {
    return group(
      instances(new RoundedBoxGeometry(W * 0.985, H, D, 2, 0.03), shell, xs.map((x) => ({ p: [x, H / 2, 0] }))),
      ...doorMats.map((m, k) => instances(new RoundedBoxGeometry(W * 0.93, 1.42, 0.05, 2, 0.015), m, xs.map((x) => ({ p: [x, k ? 2.27 : 0.75, D / 2 + 0.03] })))),
      instances(new THREE.BoxGeometry(W * 0.93, 0.03, 0.03), lamp, xs.map((x) => ({ p: [x, 1.51, D / 2 + 0.05] }))),
    );
  };
  const left = bank([-4, -3, -2, -1]);
  const right = bank([1, 2, 3, 4]);
  const glassMap = kit.texture(256, 768, (g, w, h) => {
    const f = g.createLinearGradient(0, h, w, 0);
    f.addColorStop(0, '#0b1017'); f.addColorStop(0.55, '#1b2430'); f.addColorStop(0.56, '#475568'); f.addColorStop(1, '#8b9cb2');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#eaf4ff';
    g.font = '600 26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('Tempo', w / 2, h * 0.25);
  });
  const pane = at(kit.box(0.93, 2.94, 0.06, new THREE.MeshStandardMaterial({ color: 0x0a0d12, metalness: 0.3, roughness: 0.08 }), 0.015), 0, H / 2, D / 2 + 0.06);
  const sheen = at(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.9), new THREE.MeshStandardMaterial({ map: glassMap, metalness: 0.2, roughness: 0.12, emissive: 0xffffff, emissiveMap: glassMap, emissiveIntensity: 0.35 })), 0, H / 2, D / 2 + 0.092);
  const bay = group(
    at(kit.box(W * 0.985, H, D, shell, 0.03), 0, H / 2, 0), pane, sheen,
    at(kit.box(0.93, 0.034, 0.03, lamp, 0), 0, 1.51, D / 2 + 0.1),
  );
  const badge = decal(kit, LOGO, 0.76, { lit: 0.7 });
  left.add(at(badge, -4.02, 2.74, D / 2 + 0.06));
  // a polished floor: the strip and the doors above it, mirrored and fading out
  const mirrored = new THREE.Mesh(new THREE.PlaneGeometry(9, 3), new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.5,
    map: kit.texture(1024, 512, (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      for (let k = 0; k < 9; k++) {
        const f = g.createLinearGradient(0, 0, 0, h * 0.85);
        f.addColorStop(0, '#0d1824'); f.addColorStop(0.36, '#22405f'); f.addColorStop(0.5, '#3b6a99'); f.addColorStop(0.62, '#12243a'); f.addColorStop(1, '#000');
        g.fillStyle = f;
        g.fillRect(((k + 0.035) / 9) * w, 0, (0.93 / 9) * w, h);
      }
      g.shadowColor = '#9fd0ff';
      g.shadowBlur = 26;
      g.fillStyle = '#9ccaf5';
      g.fillRect(0, h * 0.492, w, h * 0.012);
    }),
  }));
  mirrored.position.set(0, -1.5, D / 2 + 0.05);
  // light from the strips spilling onto the floor
  const spill = kit.glow(0x7fbcff, 1, 0.16);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(13, 5), new THREE.MeshBasicMaterial({
    map: spill.material.map, color: 0x4f8fd6, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  floor.rotation.x = -Math.PI / 2;
  const base = group(at(kit.floorShadow(6.2, 0.7), 0, 0.005, 0), at(floor, 0, 0.01, 1.6), mirrored);
  [left, right, bay, base].forEach((g) => { g.position.y = -1.5; });
  return { left, right, bay, base };
}

/* ---------- Superion 256: what comes next ---------- */

function makeSuperion(kit) {
  const { at, group, instances } = kit;
  const outline = [[-0.9, -1.72], [0.62, -1.72], [1.18, -1.2], [1.18, -0.62], [0.66, -0.3], [0.66, 0.3], [1.18, 0.62], [1.18, 1.2], [0.62, 1.72], [-0.6, 1.72], [-1.18, 1.2], [-1.18, -1.2], [-0.6, -1.72]];
  const g0 = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.05, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
  const board = kit.mesh(g0, kit.paint(0x0f6a50, { metalness: 0.15, roughness: 0.42, emissive: 0.12 }));
  const traces = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.4), new THREE.MeshStandardMaterial({
    transparent: true,
    metalness: 0.5,
    roughness: 0.4,
    map: kit.texture(920, 1360, (g, w, h) => {
      const c = [w * 0.44, h * 0.5];
      const line = (pts, a) => { g.strokeStyle = `rgba(148,226,190,${a})`; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
      g.lineWidth = 2;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
        for (let i = 0; i < 22; i++) {
          const k = i * 6.4;
          line([[c[0] + a * (52 + k * 0.05), c[1] + b * (8 + i * 2)], [c[0] + a * (76 + k), c[1] + b * (30 + i * 3)], [c[0] + a * (76 + k), c[1] + b * (150 + k * 1.2)], [c[0] + a * (120 + k * 1.5), c[1] + b * (360 + k * 0.7)]], 0.42);
        }
      });
      g.fillStyle = 'rgba(214,190,120,.9)';
      for (let i = 0; i < 520; i++) { const x = (Math.sin(i * 12.9898) * 43758.5453) % 1; const y = (Math.sin(i * 78.233) * 12543.123) % 1; g.fillRect(w * (0.5 + x * 0.44), h * (0.5 + y * 0.46), 3, 3); }
    }),
  }));
  traces.position.z = 0.0615;
  const die = kit.chip(0.52, 0.52, 0.05, {
    substrate: satin(kit, 0xe9c98a),
    res: 900,
    metalness: 0.55,
    roughness: 0.3,
    draw: (g, w, h) => {
      const f = g.createLinearGradient(0, 0, w, h);
      f.addColorStop(0, '#6b4c33'); f.addColorStop(0.5, '#a07a55'); f.addColorStop(1, '#5a3f2b');
      g.fillStyle = f; g.fillRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88);
      g.fillStyle = '#e59a8c';
      for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) g.fillRect(w * (0.2 + i * 0.0385), h * (0.2 + j * 0.0385), w * 0.025, h * 0.025);
      g.strokeStyle = '#ffe2b0'; g.lineWidth = 2; g.strokeRect(w * 0.16, h * 0.16, w * 0.68, h * 0.68);
      g.fillStyle = '#ffdc9a';
      for (let i = 0; i < 30; i++) { const q = 0.07 + i * 0.0296; [[q, 0.02], [q, 0.95], [0.02, q], [0.95, q]].forEach(([x, y]) => g.fillRect(w * x, h * y, w * 0.014, h * 0.03)); }
    },
  });
  die.rotation.x = Math.PI / 2;
  const slots = [[-0.86, 1.34, 0.72], [0.86, 1.34, -0.72], [-0.86, -1.34, -0.72], [0.86, -1.34, 0.72]];
  const parts = Array.from({ length: 46 }, (_, i) => ({ p: [-0.85 + (i % 8) * 0.062, 0.55 - Math.floor(i / 8) * 0.2 - (i % 3) * 0.02, 0.085], s: [1, i % 3 ? 1 : 1.7, 1] }));
  const holes = [[-0.95, 1.05], [0.95, 1.02], [-0.95, -1.05], [0.95, -1.02], [0.1, 1.5], [0.1, -1.5]].map(([x, y]) => ({ p: [x, y, 0.066] }));
  const pcb = group(
    board, traces, at(die, -0.12, 0, 0.09),
    instances(new RoundedBoxGeometry(0.16, 0.86, 0.12, 2, 0.02), 'black', slots.map(([x, y, a]) => ({ p: [x, y, 0.11], r: [0, 0, a] }))),
    instances(new THREE.BoxGeometry(0.035, 0.05, 0.035), kit.paint(0xb9a07a, { metalness: 0.4, roughness: 0.4 }), parts),
    instances(new THREE.TorusGeometry(0.055, 0.018, 8, 28), 'gold', holes),
  );
  // the orange-topped cabinet behind it
  const amber = kit.texture(1024, 256, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#f0b27c'); f.addColorStop(0.45, '#d96a1f'); f.addColorStop(1, '#5e2407');
    g.fillStyle = f; g.fillRect(0, 0, w, h);
    const r = g.createLinearGradient(0, 0, w, 0);
    r.addColorStop(0, 'rgba(40,10,0,.45)'); r.addColorStop(0.3, 'rgba(255,190,130,.25)'); r.addColorStop(0.6, 'rgba(60,18,0,.3)'); r.addColorStop(1, 'rgba(255,200,150,.2)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
    stamp(g, LOGO, w * 0.025, h * 0.07, h * 0.62);
  });
  const champagne = kit.paint(0xddd0b6, { metalness: 0.6, roughness: 0.36, emissive: 0.14 });
  const seams = [-2, -0.65, 0.7, 1.7].map((x) => ({ p: [x, 1.35, 0.606] }));
  const cab = group(
    at(kit.box(5.6, 2.7, 1.2, champagne, 0.03), 0, 1.35, 0),
    at(new THREE.Mesh(new THREE.PlaneGeometry(5.56, 1.28), new THREE.MeshPhysicalMaterial({ map: amber, roughness: 0.16, clearcoat: 1, emissive: 0xffffff, emissiveMap: amber, emissiveIntensity: 0.4 })), 0, 2.02, 0.604),
    at(kit.box(5.58, 0.028, 0.03, kit.paint(0xffdcae, { emissive: 1.8 }), 0), 0, 1.36, 0.606),
    instances(new THREE.BoxGeometry(0.014, 2.68, 0.012), 'black', seams),
    at(kit.floorShadow(3.8, 0.7), 0, 0.01, 0.2),
  );
  cab.position.set(1.7, -1.7, -2.2);
  pcb.rotation.set(-0.16, 0.5, 0.05);
  pcb.scale.setScalar(0.66);
  pcb.position.set(0.05, -0.82, 1.6);
  return { object: group(cab, pcb), pcb };
}

/* ---------- buildMachine ---------- */

export function buildMachine(kit) {
  const { at, group } = kit;
  const row = makeRow(kit);
  const trap = makeTrap(kit);
  const chamber = makeChamber(kit);
  const optics = makeOptics(kit);
  const steer = makeSteering(kit);
  const ions = makeIons(kit, N, { r: 0.0042, size: 0.034 });
  const chip = group(at(trap.object, 0, 0, 0), makeBlock(kit), ions.object);
  const bench = group(at(kit.box(10.2, 0.16, 3.1, kit.paint(0x39434f, { metalness: 0.6, roughness: 0.42, emissive: 0.05 }), 0.05), 0, -0.98, 0));
  const holes = [];
  for (let x = -4.8; x <= 4.81; x += 0.3) for (let z = -1.35; z <= 1.36; z += 0.3) if (Math.hypot(x, z) > 1.8) holes.push({ p: [x, -0.899, z] });
  bench.add(kit.instances(new THREE.CircleGeometry(0.035, 12).rotateX(-Math.PI / 2), 'black', holes));
  const light = group(steer.object);
  const core = group(bench, chamber.body, chamber.lid, chip, optics.left, optics.right, light);
  core.rotation.x = 0.92; // tip the window toward the viewer
  const next = makeSuperion(kit);
  const inner = ['bench', 'body', 'lid', 'chip', 'left', 'right', 'light'];
  const outer = ['row', 'rowRight', 'cabinet', 'floor'];
  const CLOSE = { chain: 1, trap: 0.25, beams: 0.5 };
  let dim = 0;

  return {
    object: group(row.left, row.right, row.bay, row.base, core, next.object),
    parts: {
      row: { object: row.left, explode: [-7, 0, 0] },
      rowRight: { object: row.right, explode: [7, 0, 0] },
      cabinet: { object: row.bay, explode: [0, 0, -2], anchor: [0, 2.6, 0.72] },
      floor: { object: row.base },
      bench: { object: bench, explode: [0, -0.9, 0] },
      body: { object: chamber.body, explode: [0, -0.35, 0] },
      vacuum: { object: chamber.lid, explode: [0, 1.5, 0], anchor: [1.35, 0.55, -0.7] },
      chip: { object: chip, explode: [0, 0.35, 0] },
      left: { object: optics.left, explode: [-0.4, -0.35, 0] },
      right: { object: optics.right, explode: [0.4, -0.35, 0] },
      light: { object: light, explode: [0, 0.35, 0] },
      trap: { object: chip.add(at(new THREE.Object3D(), 0.3, 0, -0.56)).children[3] },
      chain: { object: chip.add(at(new THREE.Object3D(), 0, RISE, -0.2)).children[4] },
      beams: { object: optics.right.add(at(new THREE.Object3D(), AOD, 0.5, 0)).children[6] },
      superion: { object: next.object, anchor: [0, -0.8, 1.75] },
    },
    shots: {
      hero: { pos: [7, 1.5, 12.6], look: [-0.7, 0.2, 0], hide: [...inner, 'vacuum', 'superion'] },
      cabinet: { pos: [-5.4, 0.5, 10], look: [-2, -0.1, 0], explode: 0, hide: [...inner, 'vacuum', 'superion'] },
      vacuum: { pos: [-1.6, 1.4, 10.6], look: [-0.25, 0.55, 0], hide: [...outer, 'superion', 'left', 'right', 'light', 'bench'] },
      trap: { pos: [0.6, 1.5, 4.5], look: [-0.12, 0, 0], explode: 0, hide: [...outer, 'vacuum', 'superion', 'body', 'left', 'right', 'light', 'bench'] },
      chain: { pos: [0.34, 0.62, 0.5], look: [-0.02, 0.0, 0.02], explode: 0, hide: [...outer, 'vacuum', 'superion', 'body', 'left'] },
      beams: { pos: [5.9, 3.9, 8.1], look: [0.85, -0.1, 0], explode: 0, hide: [...outer, 'vacuum', 'superion', 'left'] },
      superion: { pos: [-1.2, 0.9, 9.8], look: [0.7, -0.3, 0], explode: 0, hide: [...outer, ...inner, 'vacuum'] },
    },
    update({ t, dt, chapter }) {
      dim = dt ? kit.damp(dim, CLOSE[chapter] || 0, 3.5, dt) : CLOSE[chapter] || 0;
      trap.dim(dim);
      const beat = t / 1.7 + 0.4;
      const [a, b] = PAIRS[Math.floor(beat) % PAIRS.length];
      const f = beat % 1;
      const k = smooth(f / 0.16) * (1 - smooth((f - 0.72) / 0.16));
      steer.aim(0, ionZ(a), k);
      steer.aim(1, ionZ(b), k);
      for (let i = 0; i < N; i++) {
        const sway = k * 0.0022 * Math.sin(t * 34) * Math.cos((i / (N - 1)) * Math.PI * 2);
        ions.set(i, sway + 0.0004 * Math.sin(t * 9 + i * 2.1), RISE, ionZ(i));
      }
      ions.flush();
    },
  };
}

/* ---------- buildProcess: wafer to a loaded, aligned trap ---------- */

export function buildProcess(kit) {
  const { at, group, ramp, lerp } = kit;
  const trap = makeTrap(kit);
  const block = makeBlock(kit);
  const chamber = makeChamber(kit);
  const optics = makeOptics(kit);
  const steer = makeSteering(kit);
  const ions = makeIons(kit, N, { r: 0.0045, size: 0.034 });
  const atoms = makeIons(kit, N, { r: 0.004, size: 0.04, color: 0xffcf9a });

  // steps 1 and 2: a wafer covered in bowties, exposed one site at a time
  const K = 0.36;
  const sites = [];
  for (let r = 0; r < 9; r++) {
    for (let c = -7; c <= 7; c++) {
      const [x, z] = [(r % 2 ? -c : c) * 0.29, (r - 4) * 0.5];
      if (Math.hypot(x, z) < 2.12) sites.push([x, z]);
    }
  }
  const waferMat = new THREE.MeshStandardMaterial({
    metalness: 0.5,
    roughness: 0.28,
    transparent: true,
    map: kit.texture(1024, 1024, (g, w) => {
      const f = g.createLinearGradient(0, 0, w, w);
      ['#5a6f8c', '#93abc2', '#4a5c78', '#7d95b0', '#3f506a'].forEach((c, i) => f.addColorStop(i / 4, c));
      g.fillStyle = f;
      g.fillRect(0, 0, w, w);
      g.strokeStyle = 'rgba(12,22,38,.45)';
      g.lineWidth = 2;
      sites.forEach(([x, z]) => g.strokeRect((x / 4.8 + 0.5) * w - 0.145 * (w / 4.8), (z / 4.8 + 0.5) * w - 0.25 * (w / 4.8), 0.29 * (w / 4.8), 0.5 * (w / 4.8)));
    }),
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x55677f, metalness: 0.6, roughness: 0.3, transparent: true });
  const outline = new THREE.Shape(BOW.map(([x, z]) => new THREE.Vector2(x, -z)));
  const printMat = new THREE.MeshStandardMaterial({ color: 0xf4d89e, metalness: 0.7, roughness: 0.28, emissive: 0xf4d89e, emissiveIntensity: 0.14, transparent: true });
  const prints = kit.instances(new THREE.ShapeGeometry(outline).rotateX(-Math.PI / 2), printMat, sites.map(([x, z]) => ({ p: [x, 0.004, z], s: [K, 1, K] })));
  const wafer = group(
    at(kit.mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.06, 128), rimMat), 0, -0.034, 0),
    new THREE.Mesh(new THREE.CircleGeometry(2.38, 96).rotateX(-Math.PI / 2), waferMat), prints,
  );
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.13, 1.9, 4, 1, true).rotateY(Math.PI / 4), new THREE.MeshBasicMaterial({
    color: VIOLET, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    alphaMap: kit.texture(4, 128, (g, w, h) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#111'); f.addColorStop(1, '#bbb'); g.fillStyle = f; g.fillRect(0, 0, w, h); }),
  }));
  const objective = group(
    kit.lathe([[0.2, 0], [0.34, 0.06], [0.44, 0.1], [0.46, 0.16], [0.46, 0.66], [0.52, 0.7], [0.52, 0.86], [0.34, 0.9]], kit.paint(0x39434f, { metalness: 0.6, roughness: 0.35, emissive: 0.05 }), 64),
    at(kit.cylinder(0.3, 0.03, 'sapphire'), 0, 0.05, 0),
  );

  // the pieces that come away to leave the bowtie
  const side = new THREE.Shape([[WAIST + 0.004, -FLARE], [0.34, -0.516], [0.34, 0.516], [WAIST + 0.004, FLARE]].map(([x, z]) => new THREE.Vector2(x, -z)));
  const scrapMat = new THREE.MeshStandardMaterial({ color: 0xcfae6c, metalness: 0.7, roughness: 0.32, emissive: 0xcfae6c, emissiveIntensity: 0.1, transparent: true });
  const scraps = [1, -1].map((k) => {
    const m = kit.mesh(new THREE.ExtrudeGeometry(side, { depth: 0.13, bevelEnabled: false }).rotateX(-Math.PI / 2), scrapMat);
    if (k < 0) m.rotation.y = Math.PI;
    return m;
  });
  const spark = kit.glow(0xffe2a8, 0.3, 0);
  const path = [[0.34, -0.52], [WAIST, -FLARE], [WAIST, FLARE], [0.34, 0.52]];

  // air in the chamber
  const AIR = 420;
  const air = makeIons(kit, AIR, { r: 0.007, size: 0.06, color: 0xcfe2ff });

  // the metal source and two loading lasers
  const target = group(
    at(kit.box(0.16, 0.12, 0.16, kit.paint(0xd9dce0, { metalness: 0.6, roughness: 0.6 }), 0.02), 0, 0, 0),
    at(kit.cylinder(0.02, 0.5, 'steelBrushed'), 0.2, -0.04, 0.1, 0, 0, Math.PI / 2),
  );
  target.position.set(0.5, 0.06, 0.62);
  const pulse = kit.beam([0.85, 1.5, 1.3], [0.47, 0.12, 0.58], { color: 0x9fd8ff, r: 0.014, k: 0 });
  const flash = at(kit.glow(0xffd9a0, 0.5, 0), 0.47, 0.13, 0.57);
  const strip = kit.beam([-1.5, RISE + 0.02, 0.39], [1.5, RISE + 0.02, 0.39], { color: VIOLET, r: 0.012, k: 0 });
  const halo = [0, 1].map(() => kit.glow(0x9dff8a, 0.16, 0));

  const bench = at(kit.box(10.2, 0.16, 3.1, kit.paint(0x46525f, { metalness: 0.4, roughness: 0.46, emissive: 0.14 }), 0.05), 0, -0.98, 0);
  const trapGroup = group(trap.object, ...scraps, spark);

  return {
    object: group(wafer, cone, objective, trapGroup, block, chamber.body, chamber.lid, bench, optics.left, optics.right, air.object, ions.object, atoms.object,
      target, pulse, flash, strip, steer.object, ...halo),
    camera: { pos: [0, 4, 6], look: [0, 0, 0] },
    shots: [
      { pos: [2.6, 4.6, 7], look: [0, 0.35, 0] },
      { pos: [0.72, 1.05, 1.4], look: [0, -0.05, 0] },
      { pos: [0.86, 1.02, 1.52], look: [0, -0.1, 0.03] },
      { pos: [2.8, 5, 6.6], look: [0, 0.1, 0] },
      { pos: [1.05, 1.15, 1.55], look: [0.1, 0.02, 0.16] },
      { pos: [1.7, 8.3, 9.4], look: [0, -0.1, 0] },
    ],
    update({ t, s }) {
      // 1: print
      const early = s < 1.42;
      const site = Math.min(sites.length - 1, Math.floor(ramp(s, 0.06, 0.86) * sites.length));
      const print = s > 0.04 && s < 0.87;
      wafer.visible = early;
      prints.count = s < 0.06 ? 0 : site + 1;
      prints.visible = prints.count > 0;
      const [sx, sz] = sites[site];
      cone.visible = print;
      cone.position.set(sx, 0.96, sz);
      cone.material.opacity = 0.3 + 0.35 * Math.abs(Math.sin(t * 26));
      const up = ramp(s, 0.86, 0.98);
      objective.visible = s < 0.98;
      objective.position.set(sx * (1 - up), 1.9 + up * 3, sz * (1 - up));
      const fade = 1 - ramp(s, 1.04, 1.4);
      [waferMat, rimMat, printMat].forEach((m) => { m.opacity = fade; });
      wafer.position.y = -1.4 * (1 - fade);

      // 2: one die grows to fill the view, then loses its sides
      const grow = ramp(s, 1, 1.32);
      trapGroup.visible = s > 1.001;
      trapGroup.scale.setScalar(lerp(K, 1, grow));
      trapGroup.position.y = lerp(0.02, 0, grow) + Math.sin(grow * Math.PI) * 0.15;
      const off = ramp(s, 1.62, 1.92);
      scraps.forEach((o, i) => {
        o.visible = off < 0.995;
        o.position.set((i ? -1 : 1) * off * 0.5, -0.132 - off * off * 0.7, 0);
        o.rotation.z = (i ? 1 : -1) * off * 0.6;
      });
      scrapMat.opacity = 1 - off;
      const cut = kit.clamp((s - 1.34) / 0.28) * 2;
      spark.material.opacity = cut > 0 && cut < 2 ? 0.9 : 0;
      const u = (cut % 1) * 3;
      const i0 = Math.min(2, Math.floor(u));
      const sgn = cut < 1 ? 1 : -1;
      spark.position.set(sgn * lerp(path[i0][0], path[i0 + 1][0], u - i0), 0.01, lerp(path[i0][1], path[i0 + 1][1], u - i0));

      // 3: carrier and wires
      const sit = ramp(s, 2.02, 2.36);
      trap.tier.visible = s > 2.001;
      trap.tier.position.y = -0.196 - (1 - sit) * 0.9;
      trap.bonds.count = Math.floor(ramp(s, 2.4, 2.92) * trap.wireCount);
      trap.bonds.visible = trap.bonds.count > 0;

      // 4: the chamber closes and is pumped out
      const base = ramp(s, 3.02, 3.36);
      block.visible = s > 3.001;
      block.position.y = -(1 - base) * 1.4;
      chamber.body.visible = s > 3.001;
      chamber.body.position.y = -(1 - base) * 2.6;
      const shut = ramp(s, 3.3, 3.62);
      chamber.lid.visible = s > 3.1 && (s <= 4.02 || s > 5.3);
      chamber.lid.position.y = (1 - shut) * 3.4;
      const left = Math.floor(ramp(s, 3.24, 3.4) * AIR * (1 - ramp(s, 3.62, 3.95)));
      air.object.visible = left > 2 && s < 4;
      if (air.object.visible) {
        for (let i = 0; i < AIR; i++) {
          const a = i * 2.39996 + 0.12 * Math.sin(t * 0.9 + i);
          const r = 1.46 * Math.sqrt((i + 0.5) / AIR) * (0.95 + 0.05 * Math.sin(t * 1.7 + i * 3));
          air.set(i, Math.cos(a) * r, i < left ? 0.06 + 0.32 * (0.5 + 0.5 * Math.sin(i * 12.9 + t * 1.3)) : -90, Math.sin(a) * r);
        }
        air.flush();
      }

      // 5: ablate, ionise, trap
      const load = s < 4 ? -1 : Math.min(1, s - 4);
      target.visible = load > 0.001 && s < 5.3;
      const flow = load > 0 && load < 0.93 ? 1 : 0;
      const beat = (t * 2.2) % 1;
      pulse.intensity(flow * (beat < 0.16 ? 1.2 : 0));
      flash.material.opacity = flow * Math.max(0, 1 - beat * 3);
      strip.intensity(flow * 0.55);
      ions.object.visible = load > 0.001;
      atoms.object.visible = flow > 0;
      if (ions.object.visible) {
        let caught = 0;
        for (let i = 0; i < N; i++) caught += smooth((load - 0.16 - (0.72 * i) / N) / 0.03);
        const gap = SPAN / (N - 1);
        for (let i = 0; i < N; i++) {
          const f = (load - 0.05 - (0.72 * i) / N) / 0.14; // 0 leaves the metal, 1 joins the chain
          const slot = (i - (Math.max(caught, 1) - 1) / 2) * gap;
          const z = lerp(0.57, slot, smooth(f));
          const x = lerp(0.47, 0, smooth(f * 1.15)) + (f < 1 ? 0.03 * Math.sin(i * 7 + f * 5) : 0);
          const y = RISE + (f < 1 ? 0.2 * Math.sin(Math.PI * kit.clamp(f)) * (0.7 + 0.3 * Math.sin(i * 3)) + 0.05 * (1 - kit.clamp(f)) : 0);
          const ionised = f > 0.5;
          const live = f > 0;
          ions.set(i, x + 0.0004 * Math.sin(t * 9 + i * 2.1), live && ionised ? y : -90, z);
          atoms.set(i, x, live && !ionised ? y : -90, z);
        }
        ions.flush();
        atoms.flush();
      }

      // 6: optics slide in and the beams find their ions
      const arrive = ramp(s, 5.04, 5.4);
      const on = s > 5.02;
      [optics.left, optics.right].forEach((o, i) => { o.visible = on; o.position.x = (i ? 1 : -1) * (1 - arrive) * 5; });
      bench.visible = on;
      trap.electrodes.visible = s < 5.4; // too small to see from here
      bench.position.y = -0.98 - (1 - arrive) * 2;
      const lit = on ? ramp(s, 5.42, 5.52) : 0;
      const miss = 1 - ramp(s, 5.55, 5.88);
      const [za, zb] = [ionZ(9), ionZ(50)];
      steer.aim(0, za + miss * 0.16 * Math.sin(s * 60), lit);
      steer.aim(1, zb + miss * 0.16 * Math.cos(s * 47), lit);
      halo.forEach((h, i) => { h.position.set(0, RISE, i ? zb : za); h.material.opacity = lit * (1 - miss) * 0.9; });
    },
  };
}

/* ---------- buildCore: one entangling gate on a chain ---------- */

// equilibrium positions of 11 ions in a harmonic trap, closer together in the middle (James, 1998, scaled)
const REST = [-3.8, -2.93, -2.17, -1.42, -0.7, 0, 0.7, 1.42, 2.17, 2.93, 3.8].map((x) => x * 0.92);
const PAIR = [2, 8];

export function buildCore(kit) {
  const { at, group, ramp, lerp, instances } = kit;
  const M = REST.length;

  // the narrow waist of the trap, running left to right under the chain
  const gold = satin(kit, 0xe6c07c);
  const pale = satin(kit, 0xfff0cd, { roughness: 0.28 });
  const pads = [];
  for (let i = 0; i < 44; i++) [-1, 1].forEach((k) => pads.push({ p: [(i - 21.5) * 0.3, 0.03, k * 0.94] }));
  const dc = Array.from({ length: 44 }, (_, i) => ({ p: [(i - 21.5) * 0.3, 0.03, 0], s: [1, 1, 0.5] }));
  const ridge = group(
    at(kit.box(13.4, 0.42, 2.5, satin(kit, 0xc4b594, { roughness: 0.46, emissive: 0.03 }), 0.06), 0, -0.22, 0),
    instances(new THREE.BoxGeometry(0.265, 0.08, 0.52), gold, [...pads, ...dc]),
    at(kit.box(13.2, 0.1, 0.26, pale, 0.03), 0, 0.03, 0.42), at(kit.box(13.2, 0.1, 0.26, pale, 0.03), 0, 0.03, -0.42),
  );
  ridge.position.y = -0.9;

  const mats = REST.map(() => kit.paint(0xffffff, { roughness: 0.22, emissive: 0.6 }));
  const balls = REST.map((x, i) => at(kit.sphere(0.13, mats[i], 32), x, 0, 0));
  const glows = REST.map(() => kit.glow(BLUE, 0.9, 0.4));
  balls.forEach((b) => { b.castShadow = false; });

  // two ghost branches: the chain sways both ways at once during the gate
  const ghosts = [1, -1].map(() => {
    const m = kit.paint(0xcfe6ff, { emissive: 0.8 });
    m.transparent = true;
    m.depthWrite = false;
    const g = instances(balls[0].geometry, m, REST.map((x) => ({ p: [x, 0, 0] })));
    g.castShadow = false;
    g.frustumCulled = false;
    return g;
  });
  const place = new THREE.Matrix4();
  const LINE = 120;
  const waves = [1, -1].map(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINE + 1) * 3), 3));
    const o = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true }));
    o.frustumCulled = false;
    return o;
  });

  const spheres = PAIR.map((n, i) => {
    const b = kit.blochSphere({ color: 0xffffff });
    b.object.scale.setScalar(0.66);
    b.object.position.set(REST[n] + (i ? 1 : -1), 1.45, 0);
    return b;
  });
  const stems = PAIR.map((n, i) => kit.rod([REST[n] + (i ? 0.62 : -0.62), 0.92, 0], [REST[n] + (i ? 0.08 : -0.08), 0.16, 0], 0.008, kit.paint(0xdfe6f5, { emissive: 0.5 })));

  // steering optics behind the chain: one deflector, one lens, two beams
  const black = kit.paint(0x2b3038, { metalness: 0.45, roughness: 0.4, emissive: 0.05 });
  const bar = kit.mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.4, 48).rotateZ(Math.PI / 2).scale(1, 1, 0.5), 'sapphire');
  const holder = kit.instances(new RoundedBoxGeometry(0.22, 1.5, 0.7, 2, 0.04), black, [-2.3, 2.3].map((x) => ({ p: [x, -0.25, 0] })));
  const lens = at(group(bar, holder), 0, 0, -4.4);
  const cell = at(group(at(kit.box(0.9, 0.5, 0.5, 'sapphire', 0.02), 0, 0, 0), at(kit.box(0.2, 0.6, 0.6, 'copper', 0.02), -0.56, 0, 0), at(kit.box(1.5, 0.18, 0.7, black, 0.03), 0, -0.36, 0)), 0, 0, -8);
  const rig = group(lens, cell);
  const beams = PAIR.map(() => [0, 1, 2, 3].map(() => kit.beam([0, 0, 0], [1, 0, 0], { color: GREEN, r: 0.055, k: 0 })));
  PAIR.forEach((n, i) => {
    const x = REST[n];
    beams[i][0].set([0, 0, -11], [0, 0, -8]);
    beams[i][1].set([0, 0, -8], [x, 0, -4.4]);
    beams[i][2].set([x, 0, -4.4], [x, 0, 0]);
    beams[i][3].set([x, 0, 0], [x, 0, 7]);
  });
  const sheet = kit.beam([-8, 0, 0], [8, 0, 0], { color: VIOLET, r: 0.2, k: 0 });

  // what the camera sees: three shots of the same chain
  const picture = (bright) => kit.texture(640, 160, (g, w, h) => {
    g.fillStyle = '#030a14';
    g.fillRect(0, 0, w, h);
    REST.forEach((x, i) => {
      const cx = (x / 8.4 + 0.5) * w;
      const pair = PAIR.includes(i);
      if (pair && bright) {
        const f = g.createRadialGradient(cx, h / 2, 0, cx, h / 2, h * 0.32);
        f.addColorStop(0, '#fff'); f.addColorStop(0.3, '#ffc089'); f.addColorStop(1, 'rgba(255,140,60,0)');
        g.fillStyle = f;
        g.fillRect(cx - h / 2, 0, h, h);
      } else {
        g.strokeStyle = pair ? '#5b9dff' : 'rgba(91,157,255,.35)';
        g.lineWidth = pair ? 4 : 2;
        g.beginPath(); g.arc(cx, h / 2, h * 0.11, 0, Math.PI * 2); g.stroke();
      }
    });
  });
  const images = [picture(true), picture(false)];
  const RUNS = [0, 1, 0];
  const frames = RUNS.map((k, i) => {
    const m = new THREE.MeshBasicMaterial({ map: images[k], transparent: true });
    const f = group(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), m), at(kit.box(4.54, 1.24, 0.06, black, 0.03), 0, 0, -0.04));
    f.position.set(0, 1.35 + i * 1.32, -0.6 - i * 0.12);
    f.userData.m = m;
    return f;
  });

  const zero = new THREE.Color(ZERO);
  const one = new THREE.Color(ONE);
  const white = new THREE.Color(0xf4f8ff);
  const grey = new THREE.Color(0x8d99ab);
  const tint = new THREE.Color();
  const amp = (x) => 0.1 + 0.34 * Math.cos((x / 8) * Math.PI); // the whole chain bows together

  return {
    object: group(ridge, ...balls, ...glows, ...ghosts, ...waves, ...spheres.map((b) => b.object), ...stems, rig, ...beams.flat(), sheet, ...frames),
    camera: { pos: [0, 3, 10], look: [0, 0.3, 0] },
    shots: [
      { pos: [-3.2, 3.3, 9.4], look: [-0.1, -0.15, 0] },
      { pos: [-1.8, 4.3, 10.8], look: [-0.15, 0.4, 0] },
      { pos: [0, 4.6, 11.2], look: [0, 0.4, 0] },
      { pos: [0.9, 2.7, 12.8], look: [0, 1.8, 0] },
    ],
    update({ t, step, p }) {
      const heat = step ? 0.004 : lerp(0.15, 0.004, ramp(p, 0.12, 0.72));
      const ready = step ? 1 : ramp(p, 0.76, 0.86);
      const turn = (step === 0 ? 0 : step > 1 ? 1 : ramp(p, 0.24, 0.8)) * (Math.PI / 2);
      const gate = step < 2 ? 0 : step > 2 ? 1 : ramp(p, 0.16, 0.84);
      const len = Math.cos(gate * (Math.PI / 2));
      const sway = step === 2 ? Math.sin(gate * Math.PI) ** 2 * Math.sin(gate * Math.PI * 12) : 0;
      const run = step === 3 ? Math.min(2, Math.floor(p * 3)) : -1;
      const q = step === 3 ? p * 3 - run : 0;
      const seen = step === 3 ? ramp(q, 0.22, 0.36) * (run === 2 ? 1 : 1 - ramp(q, 0.86, 0.98)) : 0;

      sheet.intensity(step === 0 ? 0.5 * ramp(p, 0.05, 0.14) * (1 - ramp(p, 0.88, 0.97)) : 0.5 * seen);
      for (let i = 0; i < M; i++) {
        const k = PAIR.indexOf(i);
        const x = REST[i] + heat * Math.sin(t * 11 + i * 1.7);
        const y = heat * Math.sin(t * 13.7 + i * 2.9);
        balls[i].position.set(x, y, heat * Math.cos(t * 9.1 + i * 4.3));
        glows[i].position.copy(balls[i].position);
        tint.copy(grey).lerp(zero, ready);
        if (k >= 0 && step > 0 && step < 3) tint.lerp(white, k === 0 ? Math.sin(turn) : gate);
        if (k >= 0 && step === 3) tint.copy(white).lerp(RUNS[run] ? zero : one, ramp(q, 0.12, 0.24));
        const bright = k >= 0 && step === 3 && RUNS[run] === 0 ? seen : 0;
        if (step === 3) tint.multiplyScalar(lerp(0.4, 1, bright));
        mats[i].color.copy(tint);
        mats[i].emissive.copy(tint);
        mats[i].emissiveIntensity = step === 3 ? 0.18 + 1.5 * bright : 0.55;
        glows[i].material.color.copy(tint);
        glows[i].material.opacity = step === 3 ? 0.1 + 0.9 * bright : 0.45;
        glows[i].scale.setScalar(0.9 + 1.5 * bright);
        ghosts.forEach((g, n) => g.setMatrixAt(i, place.makeTranslation(REST[i], (n ? -1 : 1) * sway * amp(REST[i]) * 1.4, 0)));
      }
      const swing = step === 2 ? Math.sin(gate * Math.PI) : 0;
      ghosts.forEach((g) => { g.visible = swing > 0.02; g.material.opacity = 0.4 * swing; g.instanceMatrix.needsUpdate = true; });
      waves.forEach((o, n) => {
        o.visible = swing > 0.02;
        o.material.opacity = 0.75 * swing;
        const a = o.geometry.attributes.position;
        for (let i = 0; i <= LINE; i++) { const x = (i / LINE - 0.5) * 7.6; a.setXYZ(i, x, (n ? -1 : 1) * sway * amp(x) * 1.4, 0); }
        a.needsUpdate = true;
      });

      const show = step === 1 || step === 2;
      spheres.forEach((b, i) => {
        b.object.visible = show;
        stems[i].visible = show;
        const a = i ? 0 : turn;
        b.set({ x: Math.sin(a) * len, y: 0, z: Math.cos(a) * len });
        b.arrow.children.forEach((o) => { o.material.color.copy(zero).lerp(white, Math.sin(a)); if (o.material.emissive) o.material.emissive.copy(o.material.color); });
      });
      rig.visible = step === 1 || step === 2;
      const hit = step === 1 ? ramp(p, 0.16, 0.24) * (1 - ramp(p, 0.8, 0.88)) : 0;
      const both = step === 2 ? ramp(p, 0.08, 0.16) * (1 - ramp(p, 0.84, 0.92)) : 0;
      beams[0].forEach((b) => b.intensity(0.75 * Math.max(hit, both)));
      beams[1].forEach((b) => b.intensity(0.75 * both));

      frames.forEach((f, i) => {
        const k = step === 3 ? ramp(p * 3, i + 0.3, i + 0.5) : 0;
        f.visible = k > 0.01;
        f.userData.m.opacity = k;
        f.scale.setScalar(0.9 + 0.1 * k);
      });
    },
  };
}
