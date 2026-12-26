// PsiQuantum: cold steel cabinets full of photonic chips, how an Omega chip is made, and how single photons compute.
import { loadLogo, nameplate } from '../../core/logos.js';

const LOGO = await loadLogo('psiquantum-white');
const NITRIDE = 0xa9b8dc;
const CREAM = 0xffe2a6;
const ZERO = 0x5b8cff;
const ONE = 0xff9a4d;
const BTO = 0x8a7cf0;
const WIRE = 0x35d6b4;

const range = (n) => Array.from({ length: n }, (_, i) => i);

/* ---------- light and track helpers, also used by ../xanadu/model.js ---------- */

/** Smooth S-bend from one lane to another, lying in the XZ plane. */
export const bend = (x0, z0, x1, z1, y = 0, n = 10) => range(n + 1).map((i) => {
  const t = i / n;
  return [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * (t * t * (3 - 2 * t))];
});

/** Closed racetrack centred on (x, z): straight sides of length `l` along x. */
export const loop = (x, z, r, l = 0, y = 0, n = 14) => [
  ...range(n + 1).map((i) => { const a = -Math.PI / 2 + (i / n) * Math.PI; return [x + l / 2 + Math.cos(a) * r, y, z + Math.sin(a) * r]; }),
  ...range(n + 1).map((i) => { const a = Math.PI / 2 + (i / n) * Math.PI; return [x - l / 2 + Math.cos(a) * r, y, z + Math.sin(a) * r]; }),
];

/** Raised tracks with a rectangular cross-section, all in one mesh. Paths lie in the XZ plane; y is the underside. */
export function tracks(kit, paths, w, h, m) {
  const pos = [];
  const nor = [];
  const quad = (a, b, c, d, n) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) nor.push(...n); };
  paths.forEach((p) => {
    const closed = Math.hypot(p[0][0] - p[p.length - 1][0], p[0][2] - p[p.length - 1][2]) < 1e-3;
    const pts = p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[2] - p[i - 1][2]) > 1e-6);
    const side = pts.map((_, i) => {
      const last = pts.length - 1;
      const a = i ? pts[i - 1] : pts[closed ? last - 1 : 0];
      const b = i < last ? pts[i + 1] : pts[closed ? 1 : last];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l];
    });
    for (let i = 0; i < pts.length - 1; i++) {
      const [A, B, s, t] = [pts[i], pts[i + 1], side[i], side[i + 1]];
      const at = (q, k, sg, y) => [q[0] + (k[0] * sg * w) / 2, q[1] + y, q[2] + (k[1] * sg * w) / 2];
      quad(at(A, s, -1, h), at(A, s, 1, h), at(B, t, 1, h), at(B, t, -1, h), [0, 1, 0]);
      quad(at(A, s, 1, h), at(A, s, 1, 0), at(B, t, 1, 0), at(B, t, 1, h), [s[0], 0, s[1]]);
      quad(at(A, s, -1, 0), at(A, s, -1, h), at(B, t, -1, h), at(B, t, -1, 0), [-s[0], 0, -s[1]]);
    }
  });
  const { THREE } = kit;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return kit.mesh(g, m);
}

/**
 * A pulse of light inside a track. .at(u, k): centre it at u (0 to 1 along the path) with brightness k.
 * .fill(k): light the whole path evenly.
 */
export function pulse(kit, points, r, color, { width = 0.1, seg = 90, closed = false, hot = 0.75 } = {}) {
  const { THREE } = kit;
  const geo = new THREE.TubeGeometry(kit.curve(points), seg, r, 8);
  const o = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, u: { value: 0 }, w: { value: width }, k: { value: 0 }, ring: { value: closed ? 1 : 0 }, hot: { value: hot } },
    vertexShader: 'varying float s;varying vec3 n;varying vec3 e;void main(){s=uv.x;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 c;uniform float u,w,k,ring,hot;varying float s;varying vec3 n;varying vec3 e;void main(){float d=s-u;if(ring>.5)d-=floor(d+.5);float g=w>5.?1.:exp(-d*d/(w*w));float f=abs(dot(normalize(n),normalize(e)));gl_FragColor=vec4(mix(c,vec3(1.),g*g*pow(f,3.)*hot),g*(.25+.75*f*f)*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const U = o.material.uniforms;
  o.at = (u, k = 1, w = width) => { U.u.value = u; U.k.value = k; U.w.value = w; o.visible = k > 0.004; return o; };
  o.fill = (k) => o.at(0.5, k, 9);
  o.tint = (hex) => { U.c.value.set(hex); return o; };
  return o.at(0, 0);
}

/** Merge everything in a group that never moves on its own into one mesh per material. Small instance sets are unpacked too. */
export function bake(kit, root) {
  const { THREE } = kit;
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert();
  const sets = new Map();
  const used = [];
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || !o.material.isMeshStandardMaterial || (o.isInstancedMesh && (o.instanceColor || o.count * o.geometry.attributes.position.count > 9000))) return;
    const key = `${o.material.uuid}${o.castShadow}${o.receiveShadow}`;
    if (!sets.has(key)) sets.set(key, { from: o, list: [] });
    const plain = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const flat = new THREE.BufferGeometry();
    const n = plain.attributes.position.count;
    flat.setAttribute('position', plain.attributes.position);
    flat.setAttribute('normal', plain.attributes.normal);
    flat.setAttribute('uv', plain.attributes.uv || new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    const place = m4.multiplyMatrices(home, o.matrixWorld).clone();
    range(o.isInstancedMesh ? o.count : 1).forEach((i) => {
      const g = flat.clone();
      if (o.isInstancedMesh) { o.getMatrixAt(i, m4); g.applyMatrix4(m4); }
      sets.get(key).list.push(g.applyMatrix4(place));
    });
    used.push(o);
  });
  used.forEach((o) => o.removeFromParent());
  sets.forEach(({ from, list }) => {
    const o = kit.mesh(kit.mergeGeometries(list), from.material);
    o.castShadow = from.castShadow;
    o.receiveShadow = from.receiveShadow;
    root.add(o);
  });
  return root;
}

/** Folded superconducting wire lying over a track that runs along x. */
const hairpin = (x, z, l, n = 6, w = 0.13, y = 0) => {
  const p = [];
  range(n + 1).forEach((i) => {
    const X = x - l / 2 + (i / n) * l;
    const s = i % 2 ? 1 : -1;
    p.push([X, y, z - (s * w) / 2], [X, y, z + (s * w) / 2]);
  });
  return p;
};

/* ---------- surfaces ---------- */

/** Hand-finished stainless: faint vertical grain and cloudy patches, so big flat panels catch light unevenly. */
function brushed(kit, seed = 3) {
  let s = seed * 7919;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const paintIt = (base, spread, cloud, sheen = false) => (g, w, h) => {
    g.fillStyle = `rgb(${base},${base},${base})`;
    g.fillRect(0, 0, w, h);
    if (sheen) { // soft window-light falling across the sheet
      const l = g.createLinearGradient(0, h, w * 0.9, 0);
      [[0, 88], [0.22, 132], [0.42, 238], [0.55, 255], [0.68, 176], [0.86, 116], [1, 168]].forEach(([k, v]) => l.addColorStop(k, `rgb(${v},${v},${v + 2})`));
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 46; i++) {
      const [x, y, r] = [rnd() * w, rnd() * h, (0.08 + rnd() * 0.24) * w];
      const c = g.createRadialGradient(x, y, 0, x, y, r);
      const v = rnd() > 0.5 ? 255 : 0;
      c.addColorStop(0, `rgba(${v},${v},${v},${cloud})`);
      c.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = c;
      g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 2600; i++) {
      const v = Math.round(base + (rnd() - 0.5) * spread);
      g.fillStyle = `rgba(${v},${v},${v},${sheen ? 0.16 : 0.5})`;
      g.fillRect(rnd() * w, rnd() * h, 1, h * (0.05 + rnd() * 0.3));
    }
  };
  const rough = kit.texture(512, 512, paintIt(118, 60, 0.12));
  return new kit.THREE.MeshStandardMaterial({
    color: 0xe6eaf0, metalness: 0.62, roughness: 0.85, map: kit.texture(512, 512, paintIt(222, 120, 0.07, true)), roughnessMap: rough, bumpMap: rough, bumpScale: 0.6,
  });
}

/** Machined metals with some diffuse light in them: flat shelves and plates would mirror the dark studio otherwise. */
const metalSets = new WeakMap();
export function metals(kit) {
  if (!metalSets.has(kit)) {
    metalSets.set(kit, {
      gold: kit.paint(0xf2b655, { metalness: 0.62, roughness: 0.34 }),
      goldMatte: kit.paint(0xdc9a45, { metalness: 0.55, roughness: 0.5 }),
      copper: kit.paint(0xc97a54, { metalness: 0.78, roughness: 0.4 }),
      steel: kit.paint(0xc4cad3, { metalness: 0.65, roughness: 0.3 }),
      red: kit.paint(0xd3202a, { metalness: 0.1, roughness: 0.38, emissive: 0.08 }),
    });
  }
  return metalSets.get(kit);
}

/** Gold plate with a baked reflection falling across it. */
function goldSheet(kit) {
  return new kit.THREE.MeshStandardMaterial({
    metalness: 0.55,
    roughness: 0.34,
    map: kit.texture(256, 256, (g, w, h) => {
      const l = g.createLinearGradient(0, h, w, h * 0.12);
      [[0, '#a5661c'], [0.2, '#e39c36'], [0.36, '#ffdf98'], [0.47, '#ffe6ac'], [0.56, '#f7bf5b'], [0.78, '#b9741f'], [1, '#eaa945']].forEach(([k, c]) => l.addColorStop(k, c));
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
    }),
  });
}

/** Soft extra lamps for a scene, so metal has an edge to catch. */
export function lamps(kit, list) {
  return kit.group(...list.map(([x, y, z, k, c = 0xffffff]) => {
    const l = new kit.THREE.DirectionalLight(c, k);
    l.position.set(x, y, z);
    return l;
  }));
}

/** Patterned silicon under thin films splits light into colours. */
const rainbow = (kit, map = null) => new kit.THREE.MeshPhysicalMaterial({
  color: map ? 0xffffff : 0x9aa0c8, map, metalness: 0.7, roughness: 0.22, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 520,
});

/* ---------- the Omega chip as a relief, 4.2 × 2.6, top surface at y = 0 ---------- */

const LANES = [-0.9, -0.3, 0.3, 0.9];
const G = { w: 0.055, h: 0.06 };

function omegaPaths() {
  const lanes = LANES.map((z, i) => {
    const inner = i === 1 || i === 2;
    const toMid = z < 0 ? 1 : -1;
    const near = 0.262; // how far a lane moves to meet its neighbour
    const pairIn = i % 2 ? -near : near;
    const path = [[-2.1, 0, z], ...bend(-0.95, z, -0.65, z + pairIn), ...bend(-0.4, z + pairIn, -0.1, z)];
    if (inner) path.push(...bend(0.0, z, 0.3, z + toMid * near), ...bend(0.5, z + toMid * near, 0.8, z));
    path.push([2.1, 0, z]);
    return path;
  });
  const rings = LANES.map((z) => loop(-1.62, z - 0.24, 0.15, 0.1));
  const drops = LANES.map((z) => [[-1.95, 0, z - 0.48], [-1.35, 0, z - 0.48], ...bend(-1.35, z - 0.48, -1.1, z - 0.36), [-0.86, 0, z - 0.36]]);
  return { lanes, rings, drops };
}

/** Dummy fill and wiring that covers the empty parts of a real die. */
const DIE_ART = (g, w, h) => {
  const l = g.createLinearGradient(0, 0, w, h);
  [[0, '#2f2a86'], [0.3, '#3b4fb4'], [0.5, '#2a7f9c'], [0.68, '#5a3fa8'], [0.85, '#8b3f8f'], [1, '#33307f']].forEach(([k, c]) => l.addColorStop(k, c));
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 9) {
    for (let y = 0; y < h; y += 9) {
      g.fillStyle = (x * 7 + y * 13) % 5 ? 'rgba(10,8,40,.42)' : 'rgba(190,205,255,.2)';
      g.fillRect(x, y, 5, 5);
    }
  }
  g.strokeStyle = 'rgba(214,190,140,.4)';
  g.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const x = w * (0.036 + i * 0.038);
    [0, 1].forEach((s) => {
      g.beginPath();
      g.moveTo(x, s ? h * 0.95 : h * 0.05);
      g.lineTo(x, s ? h * (0.9 - (i % 4) * 0.02) : h * (0.1 + (i % 4) * 0.02));
      g.lineTo(x + w * 0.05, s ? h * (0.87 - (i % 4) * 0.02) : h * (0.13 + (i % 4) * 0.02));
      g.stroke();
    });
  }
};

function omegaChip(kit) {
  const M = metals(kit);
  const { group, at, box, paint, cables, instances, THREE } = kit;
  const P = omegaPaths();
  const guideMat = paint(NITRIDE, { roughness: 0.3, metalness: 0.25 });
  const art = kit.mesh(new THREE.PlaneGeometry(4.18, 2.58).rotateX(-Math.PI / 2), rainbow(kit, kit.texture(1024, 634, DIE_ART)));
  const base = group(
    at(box(4.2, 0.34, 2.6, paint(0x2a2440, { roughness: 0.35, metalness: 0.4 }), 0.02), 0, -0.2, 0),
    at(box(4.2, 0.06, 2.6, paint(0x4a4378, { roughness: 0.16, metalness: 0.35 }), 0.012), 0, -0.0305, 0),
    art,
  );
  const guides = tracks(kit, [...P.lanes, ...P.drops, ...P.rings.map((r) => [...r, r[0]])], G.w, G.h, guideMat);

  const dets = [...LANES.map((z) => [1.68, z, 0.5]), ...LANES.map((z) => [-0.98, z - 0.36, 0.2])];
  const wireMat = paint(WIRE, { roughness: 0.25, metalness: 0.5, emissive: 0.22 });
  const wires = tracks(kit, dets.map(([x, z, l]) => hairpin(x, z, l, l > 0.4 ? 12 : 6, 0.17, G.h)), 0.02, 0.022, wireMat);

  const crystal = instances(new THREE.BoxGeometry(1, 1, 1), paint(BTO, { roughness: 0.12, metalness: 0.1, emissive: 0.12, opacity: 0.92 }), LANES.map((z) => ({ p: [1.08, G.h + 0.035, z], s: [0.46, 0.07, 0.15] })));
  const electrodes = instances(new THREE.BoxGeometry(1, 1, 1), M.gold, LANES.flatMap((z) => [-1, 1].map((s) => ({ p: [1.08, 0.055, z + s * 0.125], s: [0.46, 0.11, 0.05] }))));

  // tungsten and copper walls round the output detectors, with a lid over the far two
  const pillar = new THREE.BoxGeometry(1, 1, 1);
  const zs = [-1.2, -0.6, 0, 0.6, 1.2];
  const walls = instances(pillar, M.gold, zs.flatMap((z) => range(8).map((i) => ({ p: [1.4 + i * 0.08, 0.17, z], s: [0.045, 0.34, 0.05] }))));
  const lid = at(box(0.72, 0.045, 1.32, M.gold, 0.012), 1.68, 0.36, -0.6);
  const cage = group(walls, lid);

  const pads = instances(pillar, M.gold, range(18).flatMap((i) => [-1, 1].map((s) => ({ p: [-1.95 + i * 0.16, 0.02, s * 1.22], s: [0.09, 0.04, 0.09] }))));
  const heaters = tracks(kit, LANES.map((z) => [[-1.67 - 0.05, G.h, z - 0.09], [-1.52, G.h, z - 0.09]]), 0.03, 0.018, paint(0xd84b3a, { roughness: 0.4, emissive: 0.35 }));
  const vias = cables([-1, 1].flatMap((s) => range(5).map((i) => [[-1.8 + i * 0.5, 0.05, s * 1.2], [-1.8 + i * 0.5, 0.18, s * 1.12], [-1.8 + i * 0.5, 0.02, s * 1.04]])), 0.013, M.copper, { seg: 8, sides: 5 });
  const metal = group(pads, heaters, vias);

  const light = LANES.map((_, i) => pulse(kit, P.lanes[i].map(([x, , z]) => [x, G.h * 0.7, z]), 0.05, CREAM, { width: 0.035, seg: 140 }));
  const spin = LANES.map((_, i) => pulse(kit, [...P.rings[i], P.rings[i][0]].map(([x, , z]) => [x, G.h * 0.7, z]), 0.05, 0xff6a4a, { width: 0.16, seg: 60, closed: true }));
  [guides, wires, crystal, electrodes, walls, pads, metal].forEach((o) => { o.castShadow = false; });
  return {
    object: group(base, guides, wires, crystal, electrodes, cage, metal, ...light, ...spin),
    art, wires, crystal, electrodes, walls, lid, metal, light, spin,
  };
}

/* ---------- a packaged chip: about 1.5 wide, plate top at y = 0 ---------- */

const PCB_ART = (g, w, h) => {
  g.fillStyle = '#0d4a34';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#1b6a4d';
  g.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = h * (0.06 + i * 0.035);
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w * (0.18 + (i % 5) * 0.05), y);
    g.lineTo(w * (0.34 + (i % 5) * 0.05), h * (0.2 + i * 0.024));
    g.lineTo(w * 0.7, h * (0.2 + i * 0.024));
    g.stroke();
  }
  g.fillStyle = '#d8f2e4';
  g.font = `600 ${Math.round(h * 0.034)}px sans-serif`;
  [['J1', 0.9, 0.86], ['L219', 0.52, 0.12], ['L220', 0.52, 0.2], ['R7', 0.3, 0.9]].forEach(([s, x, y]) => g.fillText(s, w * x, h * y));
  g.strokeStyle = '#d8f2e4';
  g.lineWidth = 3;
  g.strokeRect(w * 0.7, h * 0.24, w * 0.19, h * 0.56);
};

function photonicPackage(kit) {
  const fibres = 14;
  const M = metals(kit);
  const { group, at, box, instances, cables, paint, texture, THREE } = kit;
  const omega = omegaChip(kit);
  omega.object.scale.setScalar(0.135);
  omega.object.position.set(-0.36, 0.085, 0);
  const metalPlate = group(
    at(box(1.6, 0.05, 1.2, goldSheet(kit), 0.02), 0, -0.025, 0),
    at(box(0.6, 0.035, 0.42, M.goldMatte, 0.01), -0.36, 0.015, 0),
    at(box(0.05, 0.16, 1.2, M.gold, 0.015), 0.8, 0.03, 0),
  );
  const boardTop = new THREE.MeshStandardMaterial({ map: texture(700, 900, PCB_ART), roughness: 0.45, metalness: 0.1 });
  const board = group(at(box(0.8, 0.035, 1.04, 'pcb', 0.008), 0.33, 0.02, 0));
  const art = kit.mesh(new THREE.PlaneGeometry(0.79, 1.03).rotateX(-Math.PI / 2), boardTop);
  board.add(at(art, 0.33, 0.0385, 0));
  const small = (w, h, d, m, list) => instances(new THREE.BoxGeometry(w, h, d), m, list.map(([x, z, r = 0]) => ({ p: [x, 0.038 + h / 2, z], r: [0, r, 0] })));
  board.add(
    small(0.07, 0.035, 0.035, paint(0x3f8fe0, { roughness: 0.4 }), [[0.33, -0.42], [0.42, -0.42], [0.33, -0.34], [0.12, 0.42], [0.2, 0.42], [0.12, 0.35], [0.28, 0.42], [0.42, 0.42]]),
    small(0.022, 0.03, 0.037, M.steel, [[0.285, -0.42], [0.375, -0.42], [0.465, -0.42], [0.285, -0.34], [0.375, -0.34], [0.075, 0.42], [0.165, 0.42], [0.245, 0.42], [0.325, 0.42], [0.375, 0.42], [0.465, 0.42]]),
    small(0.05, 0.02, 0.05, paint(0xc99a58, { roughness: 0.5 }), [[0.05, -0.12], [0.05, 0], [0.05, 0.12], [0.17, -0.06], [0.17, 0.08]]),
    small(0.03, 0.016, 0.018, 'black', range(14).map((i) => [0.24 + (i % 3) * 0.05, -0.24 + Math.floor(i / 3) * 0.1])),
    at(box(0.11, 0.05, 0.6, paint(0xcfc6a8, { roughness: 0.6 }), 0.008), 0.6, 0.062, 0.02),
    small(0.07, 0.056, 0.008, M.gold, range(24).map((i) => [0.6, -0.255 + i * 0.024])),
  );
  const screws = instances(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 20), M.steel, [[0, -0.46], [0.68, -0.46], [0.68, 0.46], [0, 0.46], [-0.7, -0.5], [-0.7, 0.5]].map(([x, z]) => ({ p: [x, 0.05, z] })));
  const sockets = instances(new THREE.CylinderGeometry(0.018, 0.018, 0.032, 6), 'black', [[0, -0.46], [0.68, -0.46], [0.68, 0.46], [0, 0.46], [-0.7, -0.5], [-0.7, 0.5]].map(([x, z]) => ({ p: [x, 0.0505, z] })));
  const bonds = cables(range(26).map((i) => { const z = -0.15 + i * 0.012; return [[-0.09, 0.092, z], [-0.075, 0.115, z], [-0.05, 0.04, z]]; }), 0.0018, M.gold, { seg: 6, sides: 4 });
  const block = box(0.1, 0.05, 0.24, 'glass', 0.004);
  const fan = cables(range(fibres).map((i) => { // the strip leaves the chip, turns flat through a quarter circle and runs off behind
    const z = -0.1 + (i / (fibres - 1)) * 0.2;
    const r = 0.14 + z;
    const turn = range(9).map((k) => { const a = (k / 8) * (Math.PI / 2); return [-0.08 - Math.sin(a) * r, 0.006 + k * 0.004, z - r + Math.cos(a) * r]; });
    return [[0, 0, z], [-0.04, 0.002, z], ...turn, [-0.08 - r, 0.06, -0.6], [-0.06 - r, 0.16, -1.2], [-0.02 - r, 0.42, -2.0], [0.04 - r, 0.9, -2.8]];
  }), 0.0046, paint(0xf3efe4, { roughness: 0.35, emissive: 0.14 }), { seg: 90, sides: 5 });
  const holder = group(at(block, 0.02, 0.012, 0), fan);
  holder.position.set(-0.71, 0.085, 0);
  const screwSet = group(screws, sockets);
  return { object: group(metalPlate, board, screwSet, bonds, omega.object, holder), omega, holder, board, metalPlate, bonds, screwSet };
}

/* ---------- the cabinet: 2 wide, 4 tall, 1.7 deep ---------- */

const [W, H, D] = [2, 4, 1.7];

function clamps(kit, list, z) {
  const { instances, group, THREE } = kit;
  const block = new THREE.BoxGeometry(0.07, 0.11, 0.06);
  const arm = new THREE.BoxGeometry(0.1, 0.022, 0.022);
  const grip = new THREE.CapsuleGeometry(0.021, 0.1, 4, 10).rotateZ(Math.PI / 2);
  const put = (dx, dz) => list.map(([x, y, a]) => ({ p: [x + Math.cos(a) * dx, y + Math.sin(a) * dx, z + dz], r: [0, 0, a] }));
  return group(
    instances(block, 'steel', put(-0.02, 0.03)),
    instances(arm, 'steel', put(0.05, 0.075)),
    instances(grip, metals(kit).red, put(0.13, 0.095)),
  );
}

function cabinetDoor(kit, steel) {
  const { group, at, box, instances, lathe, THREE } = kit;
  const rail = new THREE.BoxGeometry(1, 1, 1);
  const bars = [];
  [-0.42, 0.42].forEach((x) => [-0.05, 0.05].forEach((o) => bars.push({ p: [x + o, 0, 0.055], s: [0.034, H * 0.94, 0.11] })));
  [0.02, -1.36, 1.4].forEach((y) => bars.push({ p: [0, y, 0.045], s: [W * 0.9, 0.05, 0.08] }));
  [[-W / 2 + 0.05, 0, 0.05, H], [W / 2 - 0.05, 0, 0.05, H]].forEach(([x, y, w, h]) => bars.push({ p: [x, y, 0.045], s: [w, h * 0.985, 0.03] }));
  [-1, 1].forEach((s) => bars.push({ p: [0, s * (H / 2 - 0.04), 0.045], s: [W * 0.97, 0.05, 0.03] }));
  const door = group(box(W * 0.985, H * 0.985, 0.07, steel, 0.015), instances(rail, metals(kit).steel, bars));
  const ports = [[0.12, 1.02], [-0.14, 0.42], [0.1, -0.52], [-0.12, -1.72 + 0.62]];
  ports.forEach(([x, y]) => {
    const f = lathe([[0.1, 0], [0.19, 0], [0.19, 0.04], [0.145, 0.05], [0.14, 0.1], [0.165, 0.105], [0.165, 0.135], [0.1, 0.135], [0.1, 0]], 'steel', 48);
    f.rotation.x = Math.PI / 2;
    const g = kit.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 40).rotateX(Math.PI / 2), 'blackGloss');
    door.add(at(f, x, y, 0.035), at(g, x, y, 0.13));
  });
  door.add(instances(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 6).rotateX(Math.PI / 2), 'darkMetal', ports.flatMap(([x, y]) => range(10).map((k) => {
    const a = (k / 10) * Math.PI * 2;
    return { p: [x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, 0.175] };
  }))));
  const list = [];
  range(8).forEach((i) => { const y = -1.78 + i * 0.508; list.push([W / 2 - 0.02, y, 0.25], [-W / 2 + 0.02, y, Math.PI - 0.25]); });
  range(4).forEach((i) => { const x = -0.72 + i * 0.48; list.push([x, H / 2 - 0.02, Math.PI / 2 - 0.2], [x, -H / 2 + 0.03, -Math.PI / 2 + 0.2]); });
  door.add(clamps(kit, list, 0.04), at(nameplate(kit, LOGO, 1.22), 0, -0.05, 0.125));
  return door;
}

function cabinetShell(kit, steel) {
  const M = metals(kit);
  const { group, at, box, instances, cylinder, torus, tube, THREE } = kit;
  const t = 0.07;
  const rail = new THREE.BoxGeometry(1, 1, 1);
  const bars = [];
  [-1, 1].forEach((s) => {
    range(4).forEach((i) => bars.push({ p: [s * (W / 2 + 0.03), 0, -0.62 + i * 0.4], s: [0.06, H * 0.96, 0.04] }));
    [-1.4, 0, 1.4].forEach((y) => bars.push({ p: [s * (W / 2 + 0.025), y, 0], s: [0.05, 0.05, D * 0.96] }));
    bars.push({ p: [s * (W / 2 - 0.06), 0, D / 2 - 0.05], s: [0.12, H, 0.1] });
    bars.push({ p: [0, s * (H / 2 - 0.05), D / 2 - 0.05], s: [W, 0.1, 0.1] });
  });
  const shell = group(
    at(box(t, H, D, steel, 0.012), W / 2 - t / 2, 0, 0), at(box(t, H, D, steel, 0.012), -W / 2 + t / 2, 0, 0),
    at(box(W, H, t, steel, 0.012), 0, 0, -D / 2 + t / 2), at(box(W, t, D, steel, 0.012), 0, H / 2 - t / 2, 0), at(box(W, t, D, steel, 0.012), 0, -H / 2 + t / 2, 0),
    instances(rail, steel, bars),
    instances(rail, M.copper, [ // inner heat shield
      { p: [W / 2 - 0.1, 0, -0.02], s: [0.012, H - 0.24, D - 0.24] }, { p: [-W / 2 + 0.1, 0, -0.02], s: [0.012, H - 0.24, D - 0.24] },
      { p: [0, H / 2 - 0.1, -0.02], s: [W - 0.2, 0.012, D - 0.24] }, { p: [0, -H / 2 + 0.1, -0.02], s: [W - 0.2, 0.012, D - 0.24] },
    ]),
    instances(rail, 'steel', [-0.5, 0.5].flatMap((z) => [{ p: [0, -H / 2 - 0.1, z], s: [W * 0.92, 0.1, 0.13] }])),
    instances(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 20), 'darkMetal', [-1, 1].flatMap((x) => [-0.5, 0.5].map((z) => ({ p: [x * 0.8, -H / 2 - 0.2, z] })))),
  );
  // vacuum-jacketed helium line and service neck on the roof
  const y = H / 2;
  shell.add(
    at(cylinder(0.24, 0.16, 'steel'), -0.35, y + 0.08, -0.1), at(torus(0.26, 0.03, 'steel'), -0.35, y + 0.16, -0.1),
    tube([[-0.35, y + 0.16, -0.1], [-0.35, y + 0.5, -0.1], [-0.35, y + 0.72, -0.22], [-0.35, y + 0.78, -0.5], [-0.35, y + 0.78, -1.5]], 0.12, 'steel', { seg: 48, sides: 24 }),
    at(torus(0.14, 0.022, 'darkMetal'), -0.35, y + 0.42, -0.1),
    at(cylinder(0.12, 0.2, 'steel'), 0.42, y + 0.1, 0.2), at(torus(0.13, 0.022, 'steel'), 0.42, y + 0.2, 0.2),
    at(cylinder(0.07, 0.3, 'steel'), 0.42, y + 0.32, 0.2), at(cylinder(0.11, 0.09, M.red), 0.42, y + 0.5, 0.2),
    at(box(0.34, 0.24, 0.3, 'black'), 0.52, y + 0.12, -0.42),
  );
  return shell;
}

function backplane(kit) {
  const M = metals(kit);
  const { group, at, box, instances, cables, THREE } = kit;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const y = (i) => -1.62 + i * 0.36;
  return group(
    at(box(1.66, 3.62, 0.07, M.copper, 0.015), 0, 0, -0.66),
    instances(unit, M.copper, range(7).map((i) => ({ p: [-0.6 + i * 0.2, 0, -0.6], s: [0.05, 3.5, 0.08] }))),
    instances(unit, M.goldMatte, range(10).flatMap((i) => [-0.42, 0.42].map((x) => ({ p: [x, y(i) - 0.035, -0.52], s: [0.46, 0.05, 0.12] })))),
    cables([-0.72, 0.72].map((x) => [[x, 1.85, -0.5], [x, 1.0, -0.5], [x, -1.0, -0.5], [x, -1.72, -0.5]]), 0.05, M.steel, { seg: 8, sides: 18 }),
    cables(range(10).map((i) => [[-0.72, y(i) + 0.07, -0.5], [-0.3, y(i) + 0.07, -0.51], [0.3, y(i) + 0.07, -0.51], [0.72, y(i) + 0.07, -0.5]]), 0.022, M.steel, { seg: 6, sides: 10 }),
  );
}

const SLOTS = range(25).map((i) => [-0.56 + (i % 5) * 0.28, -0.4 + Math.floor(i / 5) * 0.2]);
const FRONT = 22; // the package that comes out for a closer look

/** Shelves of packaged chips. ys: height of each; skip: slot left empty for the detailed package. */
function shelves(kit, ys, { skip = -1, fibre = 9 } = {}) {
  const M = metals(kit);
  const { group, instances, cables, paint, THREE } = kit;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const slots = ys.flatMap((y) => SLOTS.filter((_, i) => i !== skip).map(([x, z]) => [x, y, z]));
  const flex = new THREE.PlaneGeometry(0.1, 0.62, 1, 14);
  const p = flex.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 0.62 + 0.5; p.setXYZ(i, p.getX(i), Math.sin(v * Math.PI) * 0.13, (v - 0.5) * 0.26 + 0.02); }
  flex.computeVertexNormals();
  const flexMat = paint(0xe07a1f, { roughness: 0.35, metalness: 0.2 });
  flexMat.side = THREE.DoubleSide;
  return group(
    instances(unit, M.goldMatte, ys.map((y) => ({ p: [0, y, 0], s: [1.5, 0.035, 1.12] }))),
    instances(unit, M.gold, ys.flatMap((y) => [{ p: [0, y - 0.005, 0.57], s: [1.52, 0.075, 0.03] }, { p: [0, y + 0.03, -0.53], s: [1.46, 0.08, 0.06] }])),
    instances(unit, M.gold, slots.map(([x, y, z]) => ({ p: [x, y + 0.023, z], s: [0.25, 0.012, 0.175] }))),
    instances(unit, paint(0x0f5a3f, { roughness: 0.5 }), slots.map(([x, y, z]) => ({ p: [x + 0.052, y + 0.033, z], s: [0.125, 0.008, 0.155] }))),
    instances(unit, rainbow(kit), slots.map(([x, y, z]) => ({ p: [x - 0.057, y + 0.036, z], s: [0.078, 0.012, 0.05] }))),
    instances(unit, paint(0xcfc6a8), slots.map(([x, y, z]) => ({ p: [x + 0.094, y + 0.042, z], s: [0.017, 0.012, 0.09] }))),
    instances(unit, 'black', ys.flatMap((y) => range(7).map((i) => ({ p: [-0.54 + i * 0.18, y + 0.055, 0.56], s: [0.1, 0.05, 0.05] })))),
    instances(flex, flexMat, ys.flatMap((y) => [-0.68, 0.68].map((x) => ({ p: [x, y + 0.05, 0.42] })))),
    cables(ys.flatMap((y, k) => range(fibre).map((i) => {
      const x = -0.56 + (i / (fibre - 1)) * 1.12;
      const d = 0.05 + ((i * 7 + k * 5) % 6) * 0.011;
      return [[x, y + 0.055, 0.58], [x + 0.03, y + 0.05, 0.62 + d], [x + 0.09, y - 0.07 - d, 0.62 + d * 0.9], [x + 0.17, y - 0.04, 0.61 + d], [x + 0.18, y + 0.05, 0.585]];
    })), 0.0042, paint(0xf6f1e4, { roughness: 0.35, emissive: 0.12 }), { seg: ys.length > 1 ? 14 : 30, sides: 5 }),
  );
}

export function buildMachine(kit) {
  const { group, at, cables, paint, floorShadow } = kit;
  const steel = brushed(kit);
  const y = (i) => -1.62 + i * 0.36;
  const picked = 6;

  const shell = bake(kit, cabinetShell(kit, steel));
  const door = at(bake(kit, cabinetDoor(kit, steel)), 0, 0, D / 2 + 0.04);
  const spine = bake(kit, backplane(kit));
  const helium = [-0.72, 0.72].map((x, s) => pulse(kit, (s ? [[x, -1.7, -0.5], [x, 1.85, -0.5]] : [[x, 1.85, -0.5], [x, -1.7, -0.5]]), 0.1, 0x1f7dff, { width: 0.11, seg: 30, hot: 0.15 }));
  const across = range(10).map((i) => pulse(kit, [[-0.72, y(i) + 0.07, -0.5], [0.72, y(i) + 0.07, -0.5]], 0.055, 0x1f7dff, { width: 0.2, seg: 20, hot: 0.15 }));
  spine.add(...helium, ...across);

  const stack = at(shelves(kit, range(10).filter((i) => i !== picked).map(y)), 0, 0, 0.05);
  const blade = at(shelves(kit, [0], { skip: FRONT, fibre: 13 }), 0, y(picked), 0.05);

  const pack = photonicPackage(kit);
  pack.object.scale.setScalar(0.156);
  const packPart = at(group(pack.object), SLOTS[FRONT][0], y(picked) + 0.028, 0.05 + SLOTS[FRONT][1]);

  // two more cabinets behind, as in the Milpitas test hall; the nearer one stands open
  const row = new kit.THREE.Group();
  [[2.55, -1.5, true], [5.0, -3.1, false]].forEach(([x, z, open]) => {
    const c = at(cabinetShell(kit, steel), x, 0, z);
    if (open) c.add(at(shelves(kit, range(10).map(y), { fibre: 6 }), 0, 0, 0.05), backplane(kit));
    else c.add(at(cabinetDoor(kit, steel), 0, 0, D / 2 + 0.04));
    row.add(c);
  });
  bake(kit, row);
  [[2.55, -1.5], [5.0, -3.1]].forEach(([x, z]) => row.add(at(floorShadow(2.1), x, -H / 2 - 0.255, z)));

  const yellow = paint(0xf2c230, { roughness: 0.4, emissive: 0.1 });
  const droop = (x0, z0, x1, z1, k) => {
    const top = H / 2;
    const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    return [[x0, top, z0], [x0, top + 0.3 + k * 0.05, z0], [x0 + (mx - x0) * 0.35, top + 0.62 + k * 0.09, z0 + (mz - z0) * 0.35], [mx, top + 0.62 + k * 0.1, mz], [x1 + (mx - x1) * 0.35, top + 0.62 + k * 0.09, z1 + (mz - z1) * 0.35], [x1, top + 0.3 + k * 0.05, z1], [x1, top, z1]];
  };
  const runs = [];
  range(5).forEach((k) => {
    runs.push(droop(0.62 + k * 0.05, 0.5 - k * 0.06, 2.55 - 0.72 + k * 0.05, -1.0 - k * 0.06, k));
    runs.push(droop(2.55 + 0.62 + k * 0.05, -1.0 - k * 0.06, 5.0 - 0.72 + k * 0.05, -2.6 - k * 0.06, k));
  });
  const link = group(cables(runs, 0.017, yellow, { seg: 44, sides: 7 }));
  const flying = [0, 5, 2, 7].map((i) => pulse(kit, runs[i], 0.045, CREAM, { width: 0.035, seg: 90 }));
  link.add(...flying);

  shell.add(at(floorShadow(2.3), 0, -H / 2 - 0.255, 0));
  const inner = ['door', 'row', 'network'];
  const alone = [...inner, 'shell', 'cold', 'stack', 'blade'];
  const sealed = ['package', 'chip']; // behind the closed door
  return {
    object: at(group(shell, door, spine, stack, blade, packPart, row, link, lamps(kit, [[3, 5, 8, 1.5], [-6, 2, 4, 0.9, 0xdfe9ff], [7, 3, -5, 1.6, 0xcfdcff]])), -0.35, -0.1, 0),
    parts: {
      shell: { object: shell, explode: [0, 0, 0], anchor: [1, 1, 0.8] },
      cabinet: { object: door, explode: [0, 0, 0], anchor: [0.95, 0.55, 0.1] },
      door: { object: door, explode: [0, 0, 0] },
      cold: { object: spine, explode: [0, 0, 0], anchor: [0.72, 0.72, -0.45] },
      stack: { object: stack, explode: [0, 0, 0] },
      blade: { object: blade, explode: [0, 0.06, 1.75], anchor: [0.76, 0.02, 0.5] },
      package: { object: packPart, explode: [0, 0.3, 1.95], anchor: [0.05, 0.03, 0.08] },
      chip: { object: pack.omega.object, explode: [0, 0, 0], anchor: [1.7, 0.4, -1.1] },
      row: { object: row, explode: [0, 0, 0] },
      network: { object: link, explode: [0, 0, 0], anchor: [1.3, H / 2 + 0.8, -0.4] },
    },
    shots: {
      hero: { pos: [-4.7, 1.2, 12.8], look: [0.95, -0.12, -0.6], sealed },
      cabinet: { pos: [-3.4, 0.9, 7.6], look: [-0.3, 0.1, 0.3], explode: 0, hide: ['row', 'network'], sealed },
      cold: { pos: [1.5, 0.9, 8.6], look: [-0.35, 0, -0.2], explode: 0, hide: [...inner, 'stack', 'blade', 'package'] },
      blade: { pos: [-2.7, 2.9, 6.9], look: [-0.25, 0.3, 1.2], hide: inner },
      package: { pos: [-0.6, 1.26, 2.95], look: [-0.385, 0.76, 2.4], hide: alone },
      chip: { pos: [-0.51, 1.009, 2.651], look: [-0.435, 0.785, 2.407], hide: alone },
      network: { pos: [-4.0, 4.1, 10.2], look: [1.35, 0.7, -0.8], explode: 0 },
    },
    update({ t }) {
      helium.forEach((h, i) => h.at((t * 0.16 + i * 0.4) % 1.2 - 0.1, 0.85));
      across.forEach((h, i) => h.at((t * 0.3 + (9 - i) * 0.11) % 1.4 - 0.2, 0.7));
      flying.forEach((f, i) => f.at((t * 0.2 + i * 0.27) % 1.3 - 0.15, 1));
      pack.omega.light.forEach((l, i) => l.at((t * 0.17 + i * 0.31) % 1.5 - 0.1, i === 3 ? 0.4 : 0.9));
      pack.omega.spin.forEach((l, i) => l.at((t * 0.7 + i * 0.2) % 1, 0.8));
    },
  };
}

/* ---------- how it is made ---------- */

const UP = 0.135; // size of the chip inside its package

function scanner(kit) {
  const { group, at, box, lathe, cylinder, torus, instances, paint, beam, THREE } = kit;
  const M = metals(kit);
  const cells = [];
  for (let iz = -7; iz <= 7; iz++) {
    const row = [];
    for (let ix = -5; ix <= 5; ix++) {
      const [x, z] = [ix * 0.33, iz * 0.22];
      if (Math.hypot(Math.abs(x) + 0.15, Math.abs(z) + 0.1) < 1.84) row.push([x, z]);
    }
    cells.push(...(iz % 2 ? row.reverse() : row));
  }
  const tile = new THREE.PlaneGeometry(0.3, 0.19).rotateX(-Math.PI / 2);
  const done = instances(tile, rainbow(kit, kit.texture(256, 160, DIE_ART)), cells.map(([x, z]) => ({ p: [x, 0.036, z] })));
  const blank = instances(tile, paint(0x5a5f86, { metalness: 0.5, roughness: 0.3 }), cells.map(([x, z]) => ({ p: [x, 0.034, z] })));
  done.castShadow = false;
  blank.castShadow = false;
  const wafer = group(kit.plate(1.9, 0.06, rainbow(kit)), blank, done);
  const stage = group(wafer, at(kit.plate(2.05, 0.09, M.steel), 0, -0.09, 0));

  const lens = group(
    lathe([[0, 0], [0.34, 0], [0.4, 0.05], [0.4, 0.3], [0.56, 0.36], [0.56, 0.9], [0.5, 0.96], [0.5, 1.3], [0.36, 1.36], [0, 1.36]], 'black'),
    at(cylinder(0.3, 0.03, 'sapphire'), 0, -0.01, 0), at(torus(0.57, 0.02, M.gold), 0, 0.5, 0), at(torus(0.57, 0.02, M.steel), 0, 0.78, 0), at(torus(0.41, 0.014, M.steel), 0, 0.16, 0),
  );
  lens.position.y = 0.72;
  const mask = kit.mesh(new THREE.PlaneGeometry(1.0, 0.64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
    map: kit.texture(512, 328, (g, w, h) => {
      g.fillStyle = '#23262e';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d9d2ff';
      g.lineWidth = 7;
      const X = (x) => (x / 4.2 + 0.5) * w;
      const Z = (z) => (z / 2.6 + 0.5) * h;
      const P = omegaPaths();
      [...P.lanes, ...P.rings.map((r) => [...r, r[0]]), ...P.drops].forEach((q) => { g.beginPath(); q.forEach(([x, , z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); });
    }),
    emissive: 0x7a5cff, emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.2, side: THREE.DoubleSide,
  }));
  const frame = group(at(box(1.3, 0.05, 0.12, M.steel), 0, 0, 0.4), at(box(1.3, 0.05, 0.12, M.steel), 0, 0, -0.4), at(box(0.12, 0.05, 0.9, M.steel), 0.58, 0, 0), at(box(0.12, 0.05, 0.9, M.steel), -0.58, 0, 0), mask);
  frame.position.y = 2.5;
  const rays = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].flatMap(([a, b]) => [
    beam([a * 0.42, 3.6, b * 0.26], [a * 0.42, 2.52, b * 0.26], { color: 0x8a6bff, r: 0.05, k: 0.7 }),
    beam([a * 0.4, 2.48, b * 0.25], [a * 0.2, 2.1, b * 0.14], { color: 0x8a6bff, r: 0.045, k: 0.8 }),
    beam([a * 0.2, 0.7, b * 0.14], [a * 0.13, 0.04, b * 0.08], { color: 0x8a6bff, r: 0.04, k: 1 }),
  ]);
  const spot = at(kit.glow(0x9a7dff, 0.9, 0.9), 0, 0.06, 0);
  return {
    object: group(stage, lens, frame, ...rays, spot),
    update(p) {
      const first = 38;
      const q = first + p * 15;
      const i = Math.min(cells.length - 2, Math.floor(q));
      const f = kit.ramp(q - i, 0.3, 0.9);
      stage.position.x = -kit.lerp(cells[i][0], cells[i + 1][0], f);
      stage.position.z = -kit.lerp(cells[i][1], cells[i + 1][1], f);
      done.count = i + 1;
    },
  };
}

/** Barium titanate, magnified: large barium at the corners, titanium in the middle, oxygen on the faces. */
function perovskite(kit) {
  const { group, instances, paint, THREE } = kit;
  const [NX, NY, NZ, A] = [6, 4, 3, 0.27];
  const at = (x, y, z) => [(x - NX / 2) * A, y * A, (z - NZ / 2) * A];
  const [ba, ti, o] = [[], [], []];
  for (let y = 0; y <= NY; y++) {
    for (let x = 0; x <= NX; x++) for (let z = 0; z <= NZ; z++) ba.push({ p: at(x, y, z) });
    for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) o.push({ p: at(x + 0.5, y, z + 0.5) });
    if (y === NY) break;
    for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) ti.push({ p: at(x + 0.5, y + 0.56, z + 0.5) }); // titanium sits off centre: that is what a voltage can push
    for (let x = 0; x <= NX; x++) for (let z = 0; z < NZ; z++) o.push({ p: at(x, y + 0.5, z + 0.5) });
    for (let x = 0; x < NX; x++) for (let z = 0; z <= NZ; z++) o.push({ p: at(x + 0.5, y + 0.5, z) });
  }
  const ball = (r) => new THREE.SphereGeometry(r, 12, 9);
  const kinds = [
    [ball(0.068), paint(0x9d8bff, { roughness: 0.25, metalness: 0.2 }), ba],
    [ball(0.042), paint(0x5fc3ff, { roughness: 0.2, metalness: 0.3, emissive: 0.15 }), ti],
    [ball(0.034), paint(0xff7a66, { roughness: 0.35 }), o],
  ];
  const meshes = kinds.map(([g, m, l]) => { const k = instances(g, m, l); k.castShadow = false; k.frustumCulled = false; return k; });
  const N = 96;
  const rain = kinds.map(([g, m], j) => {
    const k = instances(g, m, range(N / 3).map(() => ({ p: [0, 0, 0] })));
    k.castShadow = false;
    k.frustumCulled = false;
    k.userData.seed = range(N / 3).map((i) => { const h = (n) => { const v = Math.sin((i + 1) * 12.9898 + j * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); }; return [(h(1) - 0.5) * NX * A, (h(2) - 0.5) * NZ * A, h(3), 0.7 + h(4) * 0.5]; });
    return k;
  });
  const m4 = new THREE.Matrix4();
  return {
    object: group(...meshes, ...rain),
    size: [(NX * A) / 2, NY * A, (NZ * A) / 2],
    update(grow, falling, t) {
      meshes.forEach((m, i) => { m.count = Math.floor(grow * kinds[i][2].length + 1e-6); m.visible = m.count > 0; });
      const top = grow * NY * A;
      rain.forEach((k) => {
        k.visible = falling > 0.02;
        k.userData.seed.forEach(([x, z, ph, v], i) => {
          const f = (ph + t * 0.55 * v) % 1;
          const s = falling * Math.min(1, f * 8);
          m4.makeScale(s, s, s).setPosition(kit.lerp(x * 0.35, x, f), kit.lerp(top + 1.5, top, f), kit.lerp(z * 0.35, z, f));
          k.setMatrixAt(i, m4);
        });
        k.instanceMatrix.needsUpdate = true;
      });
    },
  };
}

export function buildProcess(kit) {
  const { group, at, box, paint, rod, instances, ramp, lerp, THREE } = kit;
  const print = scanner(kit);
  const pack = photonicPackage(kit);
  const o = pack.omega;
  const zoom = group(pack.object);

  // layers that come and go while the chip is built, in the chip's own space
  const film = at(box(4.18, 1, 2.58, paint(0x9fafd8, { roughness: 0.2, metalness: 0.25, opacity: 0.9 }), 0), 0, 0, 0);
  const resist = tracks(kit, (() => { const P = omegaPaths(); return [...P.lanes, ...P.drops, ...P.rings.map((r) => [...r, r[0]])]; })(), G.w + 0.012, 0.05, 'resist');
  const streaks = instances(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 5), paint(0xb79bff, { emissive: 1.4 }), range(150).map((i) => {
    const h = (n) => { const v = Math.sin((i + 1) * 91.7 + n * 17.3) * 9631.1; return v - Math.floor(v); };
    return { p: [(h(1) - 0.5) * 4.1, h(2) * 1.7, (h(3) - 0.5) * 2.5] };
  }));
  streaks.castShadow = false;
  const plasma = group(streaks, ...[-1.2, 0, 1.2].map((x) => at(kit.glow(0x8f6bff, 2.6, 0.32), x, 0.8, 0)));
  const sheet = box(4.18, 0.02, 2.58, paint(0x9fe9da, { roughness: 0.12, metalness: 0.85, opacity: 0.8 }), 0);
  o.object.add(film, resist, plasma, sheet);

  // magnified crystal above the switch it belongs to
  const crystal = perovskite(kit);
  const inset = at(group(crystal.object, at(box(1.75, 0.05, 0.94, paint(0x4a4378, { roughness: 0.2, metalness: 0.4 }), 0.01), 0, -0.1, 0)), 0.45, 1.25, 0.1);
  const leader = paint(0xf0dcae, { emissive: 0.5 });
  const lines = group(rod([0.85, 0.14, 0.9], [-0.42, 1.12, 0.57], 0.005, leader, 6), rod([1.31, 0.14, 0.9], [1.32, 1.12, 0.57], 0.005, leader, 6));

  const flash = LANES.map((z) => at(kit.glow(WIRE, 0.7, 0), 1.6, 0.14, z));
  o.object.add(...flash);
  const lab = group(zoom, inset, lines);
  const omegaHome = o.object.position.clone();
  const holderHome = pack.holder.position.x;

  const shots = [
    { pos: [3.2, 4.7, 7.2], look: [0, 1.3, 0] },
    { pos: [-2.6, 3.1, 5.6], look: [0, 0.15, 0] },
    { pos: [4.1, 2.35, 4.4], look: [0.45, 0.1, 0.05] },
    { pos: [2.7, 2.3, 7.5], look: [0.25, 1.1, 0.1] },
    { pos: [4.5, 2.4, 4.4], look: [0.4, 0.1, 0] },
    { pos: [-1.6, 4.6, 7.2], look: [0.0, 0.05, -0.1] },
  ];
  return {
    object: group(print.object, lab, lamps(kit, [[3, 5, 8, 1.3], [-6, 3, 4, 0.8, 0xdfe9ff], [7, 3, -5, 1.4, 0xcfdcff]])),
    camera: shots[1],
    shots,
    update({ s, t }) {
      const shrink = 1 - ramp(s, 1, 1.14);
      print.object.visible = shrink > 0.01;
      print.object.scale.setScalar(Math.max(0.01, shrink));
      print.update(Math.min(1, s));
      const rise = ramp(s, 1.04, 1.2);
      lab.visible = rise > 0.01;
      lab.scale.setScalar(Math.max(0.01, rise));

      // etch: bare film sinks away under plasma, tracks stay, resist is stripped
      const etched = ramp(s, 1.3, 1.76);
      film.visible = etched < 0.995;
      film.scale.y = Math.max(0.002, (G.h - 0.002) * (1 - etched));
      film.position.y = film.scale.y / 2 + 0.001;
      const strip = ramp(s, 1.82, 1.95);
      resist.visible = strip < 0.99;
      resist.position.y = G.h + 0.001;
      resist.scale.y = Math.max(0.01, 1 - strip);
      const burn = ramp(s, 1.2, 1.32) * (1 - ramp(s, 1.74, 1.84));
      plasma.visible = burn > 0.01;
      streaks.position.y = -((t * 1.1) % 0.34);
      streaks.scale.set(1, burn, 1);
      plasma.children.slice(1).forEach((g) => { g.material.opacity = 0.32 * burn; });

      // superconducting film lands everywhere, then only the folded wires are kept
      const land = ramp(s, 2.05, 2.36);
      const cut = ramp(s, 2.48, 2.7);
      sheet.visible = s > 2 && cut < 0.99;
      sheet.position.y = lerp(1.5, G.h + 0.013, land);
      sheet.material.opacity = 0.8 * Math.min(1, land * 2) * (1 - cut);
      o.wires.visible = s > 2.36;
      o.light.forEach((l, i) => {
        const run = s > 2.7 && s <= 3 ? ramp(s, 2.7, 2.97) * 0.9 : 0;
        l.at(run, run && i !== 1 ? 1 - ramp(run, 0.84, 0.9) : 0);
        flash[i].material.opacity = run && i !== 1 ? ramp(run, 0.82, 0.88) * 0.9 : 0;
      });
      o.spin.forEach((l) => l.at(0, 0));

      // crystal grows, first as atoms in the magnified view
      const grow = ramp(s, 3.16, 3.8);
      const show = ramp(s, 3.02, 3.14) * (1 - ramp(s, 4, 4.12));
      inset.visible = show > 0.01;
      lines.visible = show > 0.6;
      inset.scale.setScalar(Math.max(0.01, show));
      crystal.update(grow, ramp(s, 3.1, 3.18) * (1 - ramp(s, 3.76, 3.86)), t);
      o.crystal.visible = grow > 0.01;
      o.crystal.scale.y = Math.max(0.01, grow);
      o.crystal.position.y = G.h * (1 - o.crystal.scale.y);

      // metal: electrodes, walls, lid, wiring
      const metal = ramp(s, 4.12, 4.36);
      [o.electrodes, o.metal].forEach((m) => { m.visible = metal > 0.01; m.scale.y = Math.max(0.01, metal); });
      o.art.visible = metal > 0.5;
      const wall = ramp(s, 4.3, 4.6);
      o.walls.visible = wall > 0.01;
      o.walls.scale.y = Math.max(0.01, wall);
      const lid = ramp(s, 4.58, 4.8);
      o.lid.visible = lid > 0.01;
      o.lid.position.y = 0.36 + (1 - lid) * 1.3;

      // pull back: the same chip, now a small part on its package
      const back = ramp(s, 5, 5.3);
      const k = lerp(1, UP * 2.75, back) / UP;
      zoom.scale.setScalar(k);
      zoom.position.set(-lerp(omegaHome.x, -0.06, back) * k, -omegaHome.y * k, 0);
      const plate = ramp(s, 5.08, 5.36);
      const board = ramp(s, 5.28, 5.55);
      const fix = ramp(s, 5.52, 5.64);
      const fibre = ramp(s, 5.6, 5.88);
      pack.metalPlate.visible = plate > 0.01;
      pack.metalPlate.position.y = -(1 - plate) * 0.7;
      pack.board.visible = board > 0.01;
      pack.board.position.set((1 - board) * 1.4, (1 - board) * 0.25, 0);
      pack.screwSet.visible = fix > 0.01;
      pack.screwSet.position.y = (1 - fix) * 0.3;
      pack.bonds.visible = fix > 0.9;
      pack.holder.visible = fibre > 0.01;
      pack.holder.position.x = holderHome - (1 - fibre) * 0.9;
    },
  };
}

/* ---------- the qubit and how it computes ---------- */

const T = { w: 0.12, h: 0.1 }; // track size on the large chip
const TRACK = 0x6b7aa8; // darker than the real film, so the light inside it stands out
const lengthOf = (pts) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0);
const lift = (pts, y = T.h * 0.6) => pts.map(([x, , z]) => [x, y, z]);
const arc = (cx, cz, r, a0, a1, n = 10) => range(n + 1).map((i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r]; });

/** A bright pulse with a soft halo spilling on to the chip around it. */
function photon(kit, points, color, { width = 0.05, r = 0.07, hot = 0.75, closed = false } = {}) {
  const pts = lift(points);
  const core = pulse(kit, pts, r, color, { width, seg: 160, hot, closed });
  const halo = pulse(kit, pts, r * 3.4, color, { width: width * 1.35, seg: 80, hot: 0, closed });
  const object = kit.group(core, halo);
  return { object, length: lengthOf(points), at(u, k = 1) { core.at(u, k); halo.at(u, k * 0.3); } };
}

const SLAB_ART = (g, w, h) => {
  g.fillStyle = '#1b2036';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(150,170,230,.10)';
  for (let x = 0; x < w; x += 12) for (let y = 0; y < h; y += 12) if ((x * 5 + y * 3) % 7) g.fillRect(x, y, 6, 6);
};

function slab(kit, w = 10.6, d = 5) {
  const { group, at, box, paint, THREE } = kit;
  const top = kit.mesh(new THREE.PlaneGeometry(w - 0.04, d - 0.04).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: kit.texture(1024, Math.round((1024 * d) / w), SLAB_ART), metalness: 0.55, roughness: 0.2 }));
  return group(at(box(w, 0.4, d, paint(0x171a2c, { metalness: 0.5, roughness: 0.25 }), 0.03), 0, -0.205, 0), top);
}

/** Superconducting wire over a track, with gold contacts. .hit(k) shows it firing. Set `turned` when the track runs along z. */
function detector(kit, x, z, { turned = false, l = 0.72 } = {}) {
  const { group, at, box, paint, glow } = kit;
  const m = paint(WIRE, { roughness: 0.25, metalness: 0.4, emissive: 0.25 });
  let wire = hairpin(0, 0, l, 10, 0.34, T.h);
  if (turned) wire = wire.map(([a, y, b]) => [b, y, a]);
  const M = metals(kit);
  const pads = [-1, 1].map((s) => (turned ? at(box(0.16, 0.12, 0.16, M.gold, 0.01), s * 0.28, 0.06, (s * l) / 2) : at(box(0.16, 0.12, 0.16, M.gold, 0.01), (s * l) / 2, 0.06, s * 0.28)));
  const spark = at(glow(0x9dffe6, 1.5, 0), 0, 0.2, 0);
  const object = at(group(tracks(kit, [wire], 0.045, 0.035, m), ...pads, spark), x, 0, z);
  return { object, hit(k) { m.emissiveIntensity = 0.25 + k * 1.6; spark.material.opacity = k * 0.95; spark.visible = k > 0.01; } };
}

/** The electrical blip a detector sends out: a sharp rise and a slow fall. */
function blip(kit, x, z, w = 1.3) {
  const pts = range(41).map((i) => { const u = i / 40; const v = u < 0.2 ? 0 : (1 - Math.exp(-(u - 0.2) * 40)) * Math.exp(-(u - 0.2) * 5); return [(u - 0.5) * w, v * 0.95, 0]; });
  const o = pulse(kit, pts, 0.028, 0x9dffe6, { seg: 100, hot: 0.3 });
  o.position.set(x, 0.55, z);
  return { object: o, show(k) { o.visible = k > 0.01; o.fill(k); o.scale.set(1, Math.max(0.05, k), 1); } };
}

function stationSource(kit) {
  const { group, ramp } = kit;
  const guide = kit.paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const bus = [[-5.3, 0, 1.35], [5.3, 0, 1.35]];
  const ring = loop(-1.4, 0.32, 0.86, 0.3);
  const drop = [[0, 0, -0.71], [-1.6, 0, -0.71], ...arc(-1.6, -1.09, 0.38, Math.PI / 2, Math.PI * 1.5), [0.1, 0, -1.47]];
  const kept = [...drop, ...bend(0.1, -1.47, 1.5, -0.55), [5.3, 0, -0.55]];
  const told = [...drop, ...bend(0.1, -1.47, 1.2, -1.95), [2.75, 0, -1.95]];
  const pump = photon(kit, bus, 0xff4f38, { width: 0.045 });
  const circ = photon(kit, [...ring, ring[0]], 0xff4f38, { width: 0.2, closed: true });
  const a = photon(kit, kept, CREAM, { width: 0.022 });
  const b = photon(kit, told, 0xff9ec4, { width: 0.034 });
  const det = detector(kit, 2.35, -1.95);
  const click = blip(kit, 2.35, -1.95);
  return {
    object: group(slab(kit), tracks(kit, [bus, [...ring, ring[0]], kept, told], T.w, T.h, guide), pump.object, circ.object, a.object, b.object, det.object, click.object),
    update(p, t) {
      pump.at(p * 2.6 - 0.05, 1 - 0.5 * ramp(p, 0.15, 0.22));
      circ.at(-t * 0.55, ramp(p, 0.13, 0.22) * (1 - 0.8 * ramp(p, 0.3, 0.42)));
      const v = 1.02 / 0.58; // both twins move at the same speed
      const u = Math.max(0, p - 0.28) * v;
      const born = ramp(p, 0.27, 0.32);
      a.at(Math.min(0.9, u) - 0.012, born);
      b.at((u * a.length) / b.length + 0.012, born * (1 - ramp((u * a.length) / b.length, 0.9, 0.97)));
      const hit = ramp((u * a.length) / b.length, 0.9, 0.97);
      det.hit(hit * (1 - 0.45 * ramp(p, 0.85, 1)));
      click.show(hit);
    },
  };
}

function stationRail(kit) {
  const { group, at, ramp, paint, box, phaseHex, blochSphere } = kit;
  const guide = paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const Z = 0.95;
  const rail = (s) => [[-5.3, 0, s * Z], ...bend(-3.7, s * Z, -2.9, s * 0.09), ...bend(-2.35, s * 0.09, -1.55, s * Z), ...bend(1.55, s * Z, 2.35, s * 0.09), ...bend(2.9, s * 0.09, 3.7, s * Z), [5.3, 0, s * Z]];
  const paths = [rail(-1), rail(1)];
  const zero = photon(kit, paths[0], ZERO, { width: 0.04, r: 0.085 });
  const one = photon(kit, paths[1], ONE, { width: 0.04, r: 0.085 });
  const heat = paint(0xffffff, { roughness: 0.4, emissive: 0.9 });
  const M = metals(kit);
  const heater = group(at(box(2.1, 0.035, 0.05, heat, 0.01), 0, T.h + 0.16, -Z), at(box(0.12, 0.28, 0.42, M.gold, 0.01), -1.05, 0.14, -Z - 0.18), at(box(0.12, 0.28, 0.42, M.gold, 0.01), 1.05, 0.14, -Z - 0.18));
  const warm = at(kit.glow(0xffffff, 1.9, 0.5), 0, 0.25, -Z);
  const b = blochSphere({ color: CREAM });
  b.object.scale.setScalar(0.92);
  b.object.position.set(0, 1.6, -1.5);
  const phi = (2 * Math.PI) / 3;
  const color = new kit.THREE.Color();
  const PHASES = range(33).map((i) => phaseHex((i / 32) * phi));
  const state = { x: 0, y: 0, z: 1 };
  return {
    object: group(slab(kit), tracks(kit, paths, T.w, T.h, guide), zero.object, one.object, heater, warm, b.object),
    update(p) {
      const u = 0.03 + p * 0.9;
      const split = ramp(u, 0.21, 0.29) * (Math.PI / 2);
      const turn = ramp(u, 0.38, 0.62);
      const join = ramp(u, 0.7, 0.78) * (Math.PI / 2);
      // splitter = quarter turn about x, heater = turn about z, splitter again
      const [y1, z1] = [Math.sin(split), Math.cos(split)];
      const [x2, y2] = [-Math.sin(turn * phi) * y1, Math.cos(turn * phi) * y1];
      state.x = x2;
      state.y = y2 * Math.cos(join) + z1 * Math.sin(join);
      state.z = z1 * Math.cos(join) - y2 * Math.sin(join);
      b.set(state);
      const p0 = (1 + state.z) / 2;
      zero.at(u, Math.sqrt(p0) * 1.1);
      one.at(u, Math.sqrt(1 - p0) * 1.1);
      color.set(PHASES[Math.round(turn * 32)]);
      heat.color.copy(color);
      heat.emissive.copy(color);
      warm.material.color.copy(color);
      warm.material.opacity = 0.25 + 0.5 * turn;
    },
  };
}

function stationSwitch(kit) {
  const { group, at, box, instances, ramp, paint, glow, THREE } = kit;
  const guide = paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const M = metals(kit);
  const z0 = (i) => -1.96 + i * 0.56;
  const z1 = (i) => (z0(i & ~1) + z0(i | 1)) / 2;
  const z2 = (i) => (z1(i & ~2) + z1(i | 2)) / 2;
  const lane = (i) => [[-4.6, 0, z0(i)], ...bend(-2.7, z0(i), -1.7, z1(i)), ...bend(-0.7, z1(i), 0.5, z2(i)), ...bend(1.5, z2(i), 3.0, 0), [5.3, 0, 0]];
  const paths = range(8).map(lane);
  const rings = range(8).map((i) => loop(-3.9, z0(i) - 0.235, 0.15, 0.06));
  const WORKED = [2, 5, 6];
  const PICK = 5;
  const ends = { 2: 0.29, 6: 0.31 };
  const flying = WORKED.map((i) => [i, photon(kit, paths[i], CREAM, { width: 0.028, r: 0.075 })]);
  const lamps8 = range(8).map((i) => at(glow(WORKED.includes(i) ? 0x9dffe6 : 0xff4f38, 0.55, 0), -4.98, 0.22, z0(i)));
  const block = [[-1.35, [0, 2, 4, 6].map(z1)], [0.85, [0, 4].map(z2)], [3.35, [0]]].flatMap(([x, zs]) => zs.map((z) => [x, z]));
  const route = [[-1.35, z1(PICK)], [0.85, z2(PICK)], [3.35, 0]];
  const idle = block.filter(([x, z]) => !route.some(([a, b]) => a === x && Math.abs(b - z) < 1e-6));
  const crystalGeo = new THREE.BoxGeometry(0.72, 0.13, 0.26);
  const on = paint(BTO, { roughness: 0.15, metalness: 0.1, emissive: 0.15 });
  const live = route.map(([x, z]) => at(glow(BTO, 1.7, 0), x, 0.25, z));
  const spots = range(8).map((i) => at(box(0.16, 0.14, 0.2, 'darkMetal', 0.01), -4.98, 0.07, z0(i)));
  return {
    object: group(
      slab(kit), tracks(kit, [...paths, ...rings.map((r) => [...r, r[0]])], T.w * 0.85, T.h, guide),
      instances(crystalGeo, paint(0x5d549c, { roughness: 0.2, metalness: 0.1 }), idle.map(([x, z]) => ({ p: [x, T.h + 0.065, z] }))),
      instances(crystalGeo, on, route.map(([x, z]) => ({ p: [x, T.h + 0.065, z] }))),
      instances(new THREE.BoxGeometry(0.72, 0.22, 0.07), M.gold, block.flatMap(([x, z]) => [-1, 1].map((s) => ({ p: [x, 0.11, z + s * 0.19] })))),
      ...spots, ...lamps8, ...live, ...flying.map(([, f]) => f.object),
    ),
    update(p) {
      const known = ramp(p, 0.16, 0.24);
      lamps8.forEach((l, i) => { l.material.opacity = known * (WORKED.includes(i) ? 0.95 : 0.35); });
      const set = ramp(p, 0.26, 0.38);
      on.emissiveIntensity = 0.15 + set * 0.9;
      live.forEach((l) => { l.material.opacity = set * 0.7; l.visible = set > 0.01; });
      flying.forEach(([i, f]) => {
        const u = 0.09 + ramp(p, 0.08, 0.36) * 0.2 + ramp(p, 0.34, 0.98) * 0.66;
        const k = ramp(p, 0.06, 0.14);
        if (i === PICK) f.at(u, k * 1.15);
        else f.at(Math.min(u, ends[i]), k * (1 - ramp(p, 0.4, 0.52)));
      });
    },
  };
}

/** Six photons entangled in a ring: the resource state of the 2023 fusion paper. */
const petrie = (r) => [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]].map((v) => v.map((c) => c * r));

function stationFusion(kit) {
  const { group, ramp, lerp, paint, instances, rod, THREE } = kit;
  const guide = paint(TRACK, { roughness: 0.3, metalness: 0.2 });
  const Q = Math.PI / 2;
  // two rails arrive from each side, the inner pair cross, then neighbours meet at splitters
  const lanes = [
    [[-5.3, 0, -0.75], [-1.55, 0, -0.75], ...arc(-1.55, -0.3, 0.45, -Q, 0), [-1.1, 0, 0.0]],
    [[-5.3, 0, -1.35], [-0.8, 0, -1.35], ...arc(-0.8, -0.9, 0.45, -Q, 0), [-0.35, 0, 0.0]],
    [[5.3, 0, -1.35], [0.8, 0, -1.35], ...arc(0.8, -0.9, 0.45, -Q, -2 * Q), [0.35, 0, 0.0]],
    [[5.3, 0, -0.75], [1.55, 0, -0.75], ...arc(1.55, -0.3, 0.45, -Q, -2 * Q), [1.1, 0, 0.0]],
  ];
  const zbend = (x0, za, x1, zb) => bend(za, x0, zb, x1).map(([z, , x]) => [x, 0, z]);
  const after = [-1.1, 0.35, -0.35, 1.1];
  const meet = [-0.79, -0.66, 0.66, 0.79];
  const outOf = [-1.1, -0.35, 0.35, 1.1];
  const slot = [0, 2, 1, 3];
  const full = lanes.map((l, i) => {
    const s = slot[i];
    return [...l, ...zbend(l[l.length - 1][0], 0, after[i], 0.62), ...zbend(after[i], 0.78, meet[s], 1.1), ...zbend(meet[s], 1.3, outOf[s], 1.62), [outOf[s], 0, 2.35]];
  });
  const lights = full.map((f, i) => photon(kit, f, i % 3 ? ONE : ZERO, { width: 0.045, r: 0.08 }));
  const dets = outOf.map((x) => detector(kit, x, 1.98, { turned: true, l: 0.5 }));
  const HITS = [0, 2];
  const clicks = HITS.map((i) => blip(kit, outOf[i], 1.98, 0.62));

  const ball = new THREE.SphereGeometry(0.13, 24, 16);
  const mat = paint(CREAM, { roughness: 0.3, emissive: 0.45 });
  const bondMat = paint(0xbfd0ff, { roughness: 0.4, emissive: 0.25 });
  const cluster = (sx) => {
    const pts = range(6).map((k) => { const a = (k / 6) * Math.PI * 2 + (sx < 0 ? 0 : Math.PI); return new THREE.Vector3(Math.cos(a) * 0.85, Math.sin(a) * 0.66, Math.sin(a) * 0.45); });
    const g = group(
      instances(ball, mat, pts.slice(1).map((v) => ({ p: v.toArray() }))),
      ...pts.map((v, k) => rod(v.toArray(), pts[(k + 1) % 6].toArray(), 0.026, bondMat, 10)),
    );
    g.position.set(sx * 2.5, 1.75, -1.05);
    return { g, free: pts[0].clone().add(g.position) };
  };
  const [A, B] = [cluster(-1), cluster(1)];
  const movers = [A, B].map(({ free }, i) => {
    const m = kit.sphere(0.13, mat, 24);
    const halo = kit.glow(CREAM, 0.9, 0.7);
    const g = group(m, halo);
    g.userData = { from: free, to: new THREE.Vector3(i ? 2.6 : -2.6, 0.15, -1.05) };
    return g;
  });
  const knit = pulse(kit, range(25).map((i) => { const u = i / 24; return [lerp(A.free.x, B.free.x, u), 1.75 + Math.sin(u * Math.PI) * 0.35, -1.05]; }), 0.05, CREAM, { seg: 60, hot: 0.4 });
  const halo = pulse(kit, range(25).map((i) => { const u = i / 24; return [lerp(A.free.x, B.free.x, u), 1.75 + Math.sin(u * Math.PI) * 0.35, -1.05]; }), 0.16, CREAM, { seg: 60, hot: 0 });
  return {
    object: group(slab(kit), tracks(kit, full, T.w * 0.9, T.h, guide), ...lights.map((l) => l.object), ...dets.map((d) => d.object), ...clicks.map((c) => c.object), A.g, B.g, ...movers, knit, halo),
    update(p, t) {
      const fall = ramp(p, 0.04, 0.24);
      movers.forEach((m) => {
        m.position.lerpVectors(m.userData.from, m.userData.to, fall);
        m.scale.setScalar(Math.max(0.01, 1 - 0.75 * ramp(p, 0.16, 0.25)));
        m.visible = p < 0.25;
      });
      const run = ramp(p, 0.22, 0.72);
      const u = 0.3 + run * 0.66;
      const live = ramp(p, 0.2, 0.27) * (1 - ramp(u, 0.89, 0.95));
      lights.forEach((l) => l.at(u, live * 0.75));
      const hit = ramp(p, 0.68, 0.74);
      dets.forEach((d, i) => d.hit(HITS.includes(i) ? hit * (1 - 0.4 * ramp(p, 0.85, 1)) : 0));
      clicks.forEach((c) => c.show(hit));
      const join = ramp(p, 0.76, 0.9);
      knit.fill(join * 0.95);
      halo.fill(join * 0.3);
      const bob = Math.sin(t * 0.8) * 0.03;
      A.g.position.y = 1.75 + bob * (1 - fall);
      B.g.position.y = 1.75 + bob * (1 - fall);
    },
  };
}

function stationWeb(kit) {
  const { group, at, ramp, paint, instances, THREE } = kit;
  const [NX, NY, NZ, A] = [5, 3, 3, 1.18];
  const ball = new THREE.SphereGeometry(0.075, 12, 9);
  const stick = new THREE.CylinderGeometry(0.018, 0.018, 1, 6);
  const link = new THREE.CylinderGeometry(0.034, 0.034, 1, 8);
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const span = (a, b) => {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    e.setFromQuaternion(q.setFromUnitVectors(up, d.clone().normalize()));
    return { p: a.map((c, k) => (c + b[k]) / 2), r: [e.x, e.y, e.z], s: [1, d.length(), 1] };
  };
  const dot = paint(0xcfdcff, { roughness: 0.3, emissive: 0.35 });
  const thread = paint(0x8ea6e8, { roughness: 0.4, emissive: 0.25 });
  const fused = paint(CREAM, { roughness: 0.3, emissive: 0.75 });
  const pos = (x, y, z) => [(x - (NX - 1) / 2) * A, (y - (NY - 1) / 2) * A, (z - (NZ - 1) / 2) * A];
  const LOST = [2, 1, 2];
  const layers = range(NX).map((x) => {
    const sites = range(NY).flatMap((y) => range(NZ).map((z) => [x, y, z]));
    const arms = petrie(0.36);
    const add = (a, b) => a.map((c, k) => c + b[k]);
    const side = [];
    const back = [];
    sites.forEach(([sx, sy, sz]) => {
      const c = pos(sx, sy, sz);
      if (sy < NY - 1) side.push(span(add(c, [0, 0.36, 0]), add(pos(sx, sy + 1, sz), [0, -0.36, 0])));
      if (sz < NZ - 1) side.push(span(add(c, [0, 0, 0.36]), add(pos(sx, sy, sz + 1), [0, 0, -0.36])));
      if (sx > 0 && !(sx === LOST[0] && sy === LOST[1] && sz === LOST[2])) back.push(span(add(pos(sx - 1, sy, sz), [0.36, 0, 0]), add(c, [-0.36, 0, 0])));
    });
    const body = group(
      instances(ball, dot, sites.flatMap((s) => arms.map((a) => ({ p: add(pos(...s), a) })))),
      instances(stick, thread, sites.flatMap((s) => arms.map((a, k) => span(add(pos(...s), a), add(pos(...s), arms[(k + 1) % 6]))))),
    );
    const joins = group(instances(link, fused, side), back.length ? instances(link, fused, back) : null);
    body.children.concat(joins.children).forEach((o) => { o.castShadow = false; });
    return { body, joins };
  });
  const red = paint(0xff4b3e, { emissive: 1.1 });
  const [la, lb] = [pos(LOST[0] - 1, LOST[1], LOST[2]), pos(...LOST)];
  const gap = kit.rod([la[0] + 0.36, la[1], la[2]], [lb[0] - 0.36, lb[1], lb[2]], 0.04, red, 10);
  const alarm = at(kit.glow(0xff4b3e, 1.6, 0), (la[0] + lb[0]) / 2, la[1], la[2]);
  const cell = new THREE.BoxGeometry(A, A, A);
  const flag = paint(0xff8a5c, { opacity: 0.2, emissive: 0.5 });
  flag.depthWrite = false;
  const flags = [-0.5, 0.5].map((d) => { const m = kit.mesh(cell, flag); m.position.set((la[0] + lb[0]) / 2, la[1] + d * A, la[2] - A / 2); m.castShadow = false; m.receiveShadow = false; return m; });
  const spinner = group(...layers.flatMap((l) => [l.body, l.joins]), gap, alarm, ...flags);
  spinner.position.y = 1.6;
  return {
    object: group(at(slab(kit, 10.6, 5), 0, -0.9, 0), spinner),
    update(p, t) {
      spinner.rotation.y = -0.5 + Math.sin(t * 0.22) * 0.22;
      layers.forEach(({ body, joins }, i) => {
        const inn = ramp(p, i * 0.1, i * 0.1 + 0.13);
        body.visible = inn > 0.01;
        body.position.set((1 - inn) * 0.7, (1 - inn) * -1.1, 0);
        body.scale.setScalar(Math.max(0.01, 0.6 + 0.4 * inn));
        const j = ramp(p, i * 0.1 + 0.1, i * 0.1 + 0.18);
        joins.visible = j > 0.5;
      });
      const lost = ramp(p, 0.36, 0.42);
      gap.visible = lost > 0.5;
      alarm.material.opacity = lost * (0.75 + 0.15 * Math.sin(t * 2));
      const check = ramp(p, 0.62, 0.76);
      flags.forEach((f) => { f.visible = check > 0.01; });
      flag.opacity = check * 0.2;
    },
  };
}

export function buildCore(kit) {
  const { group, at } = kit;
  const GAP = 20;
  const stations = [stationSource, stationRail, stationSwitch, stationFusion, stationWeb].map((f) => f(kit));
  const cams = [
    { pos: [0.4, 5.2, 6.9], look: [0.15, 0.15, -0.35] },
    { pos: [0.3, 4.8, 9.2], look: [0, 0.85, -0.3] },
    { pos: [-5.7, 7.2, 8.0], look: [-0.85, 0, 0.1] },
    { pos: [0.5, 5.0, 8.8], look: [0, 0.8, 0.05] },
    { pos: [2.5, 4.1, 10.3], look: [0.2, 1.3, 0] },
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
