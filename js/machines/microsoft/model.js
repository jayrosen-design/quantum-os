// Majorana 2 in three scenes. The package follows Microsoft's June 2026 photographs; the chip follows Fig. 1 of
// arXiv:2606.03884. Wire and gate widths are drawn several times wider than life so they can be seen.
import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { decal, loadLogo } from '../../core/logos.js';

const LOGO = await loadLogo('microsoft-dark');
const TAU = Math.PI * 2;
const TEAL = 0x12a79b;
const ZERO = 0x5b8cff;
const ONE = 0xe8663d;

/** Outline of a convex polygon (anticlockwise) with rounded corners, as points that carry their outward normal. */
export function outline(pts, r, n = 8) {
  const out = [];
  pts.forEach((v, i) => {
    const normal = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
    const n0 = normal(pts[(i + pts.length - 1) % pts.length], v);
    const n1 = normal(v, pts[(i + 1) % pts.length]);
    const k = r / (1 + n0[0] * n1[0] + n0[1] * n1[1]);
    const c = [v[0] - k * (n0[0] + n1[0]), v[1] - k * (n0[1] + n1[1])];
    const a0 = Math.atan2(n0[1], n0[0]);
    const turn = (Math.atan2(n1[1], n1[0]) - a0 + TAU) % TAU;
    for (let j = 0; j <= n; j++) {
      const a = a0 + (turn * j) / n;
      out.push({ x: c[0] + r * Math.cos(a), y: c[1] + r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) });
    }
  });
  return out;
}
export const rect = (w, h, r = 0.05, x = 0, y = 0, n = 8) => outline(
  [[x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2]], r, n,
);
export const round = (r, x = 0, y = 0, n = 40) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * TAU;
  return { x: x + r * Math.cos(a), y: y + r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) };
});

/** Slab facing +z with rolled edges and smooth normals, so polished metal catches the light like a machined part. */
export function slabGeo(edge, d, { holes = [], bevel = 0.03, steps = 4, z = 0 } = {}) {
  const wall = (pts, sign) => {
    const pos = [];
    const nor = [];
    const idx = [];
    const prof = [];
    for (let k = 0; k <= steps; k++) prof.push([-d / 2 + bevel, -Math.PI / 2 + (k / steps) * (Math.PI / 2)]);
    for (let k = 0; k <= steps; k++) prof.push([d / 2 - bevel, (k / steps) * (Math.PI / 2)]);
    prof.forEach(([z0, a]) => pts.forEach((p) => {
      const off = sign * bevel * (Math.cos(a) - 1);
      pos.push(p.x + p.nx * off, p.y + p.ny * off, z0 + bevel * Math.sin(a) + z);
      nor.push(sign * p.nx * Math.cos(a), sign * p.ny * Math.cos(a), Math.sin(a));
    }));
    const n = pts.length;
    for (let k = 0; k < prof.length - 1; k++) {
      for (let i = 0; i < n; i++) {
        const [a, b, c, e] = [k * n + i, k * n + ((i + 1) % n), (k + 1) * n + i, (k + 1) * n + ((i + 1) % n)];
        if (sign > 0) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 2), 2));
    g.setIndex(idx);
    return g;
  };
  const path = (pts, by) => pts.map((p) => new THREE.Vector2(p.x + p.nx * by, p.y + p.ny * by));
  const shape = new THREE.Shape(path(edge, -bevel));
  holes.forEach((h) => shape.holes.push(new THREE.Path(path(h, bevel))));
  const front = new THREE.ShapeGeometry(shape);
  const back = front.clone();
  back.setIndex([...back.index.array].reverse());
  back.attributes.normal.array.forEach((_, i, a) => { if (i % 3 === 2) a[i] = -1; });
  return new THREE.BufferGeometry().copy(mergeGeometries([
    wall(edge, 1), ...holes.map((h) => wall(h, -1)), front.translate(0, 0, d / 2 + z), back.translate(0, 0, -d / 2 + z),
  ]));
}

export const slab = (kit, edge, d, m, opts) => kit.mesh(slabGeo(edge, d, opts), m);
/** Many small rounded plates as one mesh. list: [[x, y, w, h], …] or outlines. */
export const plates = (kit, list, d, m, { r = 0.02, bevel = 0.012, z = 0 } = {}) => kit.mesh(mergeGeometries(list.map((q) => slabGeo(
  typeof q[0] === 'number' ? rect(q[2], q[3], Math.min(r, q[2] / 2.01, q[3] / 2.01), q[0], q[1], 3) : q, d, { bevel, steps: 2, z },
))), m);

function label(kit, text, w, h, { color = '#1b1a17', weight = 400, size = 0.6 } = {}) {
  const map = kit.texture(Math.round(w * 520), Math.round(h * 520), (g, W, H) => {
    g.fillStyle = color;
    g.font = `${weight} ${H * size}px "Segoe UI", Inter, "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, W / 2, H / 2);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6 }));
}

const SWEEP = {
  gold: ['#fff4d8', '#f3d9a2', '#ffeec4', '#dcb878', '#f0d093', '#c99f5e'],
  copper: ['#ffc9a6', '#e79a70', '#f8b990', '#cf7d54', '#e59a72', '#b9663f'],
  graphite: ['#8a98a5', '#697683', '#8796a3', '#56626e', '#74828f', '#4b5661'],
};
/** Plated metal with a soft sweep of light across it, spanning about `span` units. */
export function plated(kit, span, tilt = 0.7, tone = 'gold') {
  const map = kit.texture(256, 256, (g, w, h) => {
    const l = g.createLinearGradient(0, h * (0.5 - tilt / 2), w, h * (0.5 + tilt / 2));
    SWEEP[tone].forEach((c, i) => l.addColorStop(i / 5, c));
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
  });
  map.repeat.set(1 / span, 1 / span);
  map.offset.set(0.5, 0.5);
  return new THREE.MeshStandardMaterial({ map, metalness: 0.82, roughness: 0.3 });
}

/** Soft volume of light: bright where it is thick, fading at the edge. k sets its brightness. */
export function mist(kit, color, k = 1, { hug = 1.6 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: k } },
    vertexShader: 'varying vec3 n;varying vec3 e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: `uniform vec3 c;uniform float k;varying vec3 n;varying vec3 e;void main(){float f=abs(dot(normalize(n),normalize(e)));float s=pow(f,${hug.toFixed(2)});gl_FragColor=vec4(mix(c,vec3(1.),pow(f,8.)*.22),s*k);\n#include <colorspace_fragment>\n}`,
    transparent: true,
    depthWrite: false,
    blending: kit.tone === 'light' ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  return m;
}
export const haze = (kit, geo, m) => { const o = new THREE.Mesh(geo, m); o.renderOrder = 3; return o; };

/** Socket-cap screw facing +z. */
export function screw(kit, r, tall, m) {
  const head = kit.lathe([[r * 0.55, tall * 0.98], [r * 0.6, tall], [r * 0.9, tall], [r, tall * 0.88], [r, 0]].reverse(), m, 40);
  const socket = kit.mesh(new THREE.LatheGeometry([[r * 0.58, tall], [r * 0.52, tall * 0.35], [0, tall * 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), 6), 'darkMetal');
  const g = kit.group(head, socket);
  g.rotation.x = Math.PI / 2;
  return g;
}

/** The whole package, standing upright and facing +z, as separate groups. */
function buildPackage(kit) {
  const railHoles = [-1, 1].flatMap((sx) => [-0.62, 0, 0.62].map((y) => round(0.105, sx * 1.46, y, 28)));
  const gold = plated(kit, 4.6);
  const bolt = kit.paint(0xf1d29a, { metalness: 0.92, roughness: 0.22 });
  const body = kit.group(
    slab(kit, rect(3.62, 4.06, 0.5, 0, 0, 20), 0.4, gold, { holes: [rect(2.3, 3.7, 0.12), ...railHoles], bevel: 0.03 }),
    kit.at(slab(kit, rect(3.7, 4.14, 0.54, 0, 0, 20), 0.52, gold, { holes: [rect(3.44, 3.88, 0.42, 0, 0, 20)], bevel: 0.05 }), 0, 0, 0.0),
    kit.at(slab(kit, rect(2.44, 3.8, 0.14), 0.08, gold), 0, 0, -0.2),
  );
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, y]) => {
    body.add(kit.at(slab(kit, round(0.2), 0.04, bolt, { bevel: 0.012 }), x * 1.46, y * 1.28, 0.215));
    body.add(kit.at(screw(kit, 0.155, 0.17, bolt), x * 1.46, y * 1.28, 0.23));
  });

  // the blue circuit board
  const W = 2.24;
  const H = 3.62;
  const art = kit.texture(1120, 1810, (g, w, h) => {
    g.fillStyle = '#1c5b9f';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#18528f';
    [[0, 0, w, 90], [0, h - 90, w, 90], [30, 560, w - 60, 700]].forEach((q) => g.fillRect(...q));
    g.strokeStyle = '#4b8bcb';
    g.lineWidth = 3;
    for (let i = 0; i < 26; i++) {
      const x = 150 + i * 32;
      [[140, 330], [430, 610], [1200, 1380], [1480, 1670]].forEach(([y0, y1], k) => {
        const j = (i - 12.5) * (k % 2 ? 10 : -8);
        g.beginPath();
        g.moveTo(x, y0);
        g.lineTo(x, y0 + 40);
        g.lineTo(x + j, y1 - 50);
        g.lineTo(x + j, y1);
        g.stroke();
      });
    }
    g.fillStyle = '#e9c98a';
    const dots = (x0, y0, nx, ny) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { g.beginPath(); g.arc(x0 + i * 15, y0 + j * 16, 4.4, 0, 7); g.fill(); } };
    dots(300, 60, 15, 3); dots(620, 60, 15, 3); dots(470, 500, 22, 4); dots(900, 520, 9, 3);
    dots(300, 1705, 15, 3); dots(620, 1705, 15, 3); dots(470, 1250, 22, 4); dots(900, 1240, 9, 3);
    g.fillStyle = '#e4eefb';
    g.font = '500 32px "Segoe UI", Inter, Arial, sans-serif';
    g.fillText('MAJORANA 2', 40, h - 28);
    g.font = '400 24px "Segoe UI", Inter, Arial, sans-serif';
    g.fillText('SA-001', w - 130, 40);
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: art, roughness: 0.42, metalness: 0.2 }));
  const pins = [];
  [1, -1].forEach((s) => [-0.36, 0.36].forEach((cx) => {
    for (let i = 0; i < 13; i++) [0, 0.055].forEach((dy) => pins.push({ p: [cx + (i - 6) * 0.046, s * (1.335 + dy), 0.045], s: [0.018, 0.034, 0.05] }));
  }));
  const board = kit.group(
    slab(kit, rect(W, H, 0.06), 0.05, kit.paint(0x174d86, { roughness: 0.45, metalness: 0.1 }), { bevel: 0.01 }),
    kit.at(face, 0, 0, 0.032),
    kit.instances(new THREE.BoxGeometry(1, 1, 1), 'aluminium', pins),
    plates(kit, [[-0.72, 0.96, 0.5, 0.52], [0.72, 0.96, 0.5, 0.52], [-0.72, -0.96, 0.5, 0.52], [0.72, -0.96, 0.5, 0.52]], 0.03, plated(kit, 1.2), { z: 0.04 }),
  );
  [[-1.02, 1.3], [1.02, 1.3], [-1.02, -1.3], [1.02, -1.3]].forEach(([x, y]) => board.add(kit.at(screw(kit, 0.075, 0.08, bolt), x, y, 0.026)));
  board.add(kit.instances(new THREE.TorusGeometry(0.04, 0.014, 8, 24), 'gold', [[-0.98, 0.8], [0.12, 0.8], [-0.98, -0.8], [0.12, -0.8], [-1.03, 1.5], [1.03, 1.5], [-1.03, -1.5], [1.03, -1.5]].map(([x, y]) => ({ p: [x, y, 0.03] }))));
  board.position.z = -0.1;

  // the gold clamp bars that hold the wiring down
  const bars = new THREE.Group();
  const strip = plated(kit, 2.1, 0.25);
  [[1.62, 1.98, 0.19], [1.1, 1.78, 0.36], [-1.1, 1.78, 0.36], [-1.62, 1.98, 0.19]].forEach(([y, w, h]) => {
    bars.add(kit.at(slab(kit, rect(w, h, 0.05), 0.1, strip, { bevel: 0.018 }), 0, y, 0));
    [-1, 1].forEach((s) => {
      bars.add(kit.at(slab(kit, round(0.068, 0, 0, 28), 0.02, bolt, { bevel: 0.008 }), s * (w / 2 - 0.2), y, 0.055));
      bars.add(kit.at(kit.mesh(new THREE.CircleGeometry(0.026, 6), 'darkMetal'), s * (w / 2 - 0.2), y, 0.07));
    });
  });
  bars.add(kit.at(decal(kit, LOGO, 0.84), 0, 1.1, 0.058), kit.at(label(kit, 'Majorana 2', 1.1, 0.28), 0, -1.1, 0.058));
  bars.position.z = 0.1;

  // the carrier: bond pads round the edge, lines fanning in to a small die
  const cw = 0.92;
  const ch = 1.06;
  const fan = kit.texture(920, 1060, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#4440b4');
    base.addColorStop(1, '#2a2675');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.lineWidth = 2.2;
    g.strokeStyle = '#a99ad6';
    const cx = w / 2;
    const cy = h / 2;
    for (let i = 0; i < 64; i++) {
      const f = (i + 0.5) / 64 - 0.5;
      [-1, 1].forEach((s) => {
        g.beginPath(); // top and bottom edges
        g.moveTo(cx + f * w * 0.8, cy + s * h * 0.42);
        g.lineTo(cx + f * w * 0.8, cy + s * (h * 0.13 + (0.5 - Math.abs(f)) * h * 0.2));
        g.lineTo(cx + f * 104, cy + s * 58);
        g.stroke();
        g.beginPath(); // left and right edges
        g.moveTo(cx + s * w * 0.41, cy + f * h * 0.78);
        g.lineTo(cx + s * (w * 0.2 + (0.5 - Math.abs(f)) * w * 0.16), cy + f * h * 0.3);
        g.lineTo(cx + s * 60, cy + f * 100);
        g.stroke();
      });
    }
    g.fillStyle = '#d9cdf2';
    [-1, 1].forEach((s) => { // the long star that points left and right
      g.beginPath();
      g.moveTo(cx + s * 62, cy - 48);
      g.lineTo(cx + s * 190, cy - 66);
      g.lineTo(cx + s * 340, cy);
      g.lineTo(cx + s * 190, cy + 66);
      g.lineTo(cx + s * 62, cy + 48);
      g.fill();
    });
    g.strokeStyle = '#211d3f';
    g.lineWidth = 3;
    for (let i = -5; i <= 5; i++) [-1, 1].forEach((s) => { g.beginPath(); g.moveTo(cx + s * 60, cy + i * 8); g.lineTo(cx + s * 335, cy + i * 1.6); g.stroke(); });
  });
  const pads = [];
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 40; i++) {
      const f = (i + 0.5) / 40 - 0.5;
      [-1, 1].forEach((s) => {
        pads.push({ p: [f * cw * 0.8, s * (ch / 2 - 0.035 - k * 0.045), 0.034], s: [0.012, 0.032, 0.012] });
        pads.push({ p: [s * (cw / 2 - 0.035 - k * 0.045), f * ch * 0.8, 0.034], s: [0.032, 0.012, 0.012] });
      });
    }
  }
  const carrier = kit.group(
    slab(kit, rect(cw + 0.12, ch + 0.12, 0.09), 0.05, 'aluminium', { bevel: 0.012, z: -0.04 }),
    slab(kit, rect(cw, ch, 0.012), 0.06, kit.paint(0x2c2870, { roughness: 0.3, metalness: 0.4 }), { bevel: 0.006 }),
    kit.at(new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), new THREE.MeshStandardMaterial({ map: fan, roughness: 0.26, metalness: 0.6 })), 0, 0, 0.036),
    kit.instances(new THREE.BoxGeometry(1, 1, 1), 'gold', pads),
    kit.at(slab(kit, rect(0.16, 0.14, 0.006), 0.035, kit.paint(0xe9e2d2, { metalness: 0.7, roughness: 0.25 }), { bevel: 0.004 }), 0, 0, 0.05),
    plates(kit, [[0, 0.045, 0.13, 0.012], [0, -0.045, 0.13, 0.012], [-0.055, 0, 0.012, 0.075], [0.055, 0, 0.012, 0.075]], 0.004, 'gold', { z: 0.069, bevel: 0.001, r: 0.002 }),
  );
  carrier.position.set(-0.52, 0, 0.02);

  // the grey plate with its two windows
  const shield = kit.group(
    slab(kit, rect(2.27, 1.44, 0.03), 0.1, kit.paint(0xc4b9bb, { metalness: 0.85, roughness: 0.34 }), {
      holes: [rect(1.12, 1.26, 0.13, -0.52, 0), rect(0.32, 0.58, 0.11, 0.62, 0)], bevel: 0.022,
    }),
    slab(kit, rect(1.115, 1.255, 0.128, -0.52, 0), 0.03, kit.paint(0xdfe3ea, { metalness: 0.3, roughness: 0.3 }), { holes: [rect(1.0, 1.14, 0.08, -0.52, 0)], bevel: 0.008, z: -0.02 }),
    kit.at(slab(kit, rect(0.42, 0.68, 0.05), 0.03, 'pcb'), 0.62, 0, -0.1),
    kit.at(slab(kit, rect(0.15, 0.32, 0.02), 0.04, 'blackGloss', { bevel: 0.008 }), 0.62, 0, -0.07),
  );
  shield.position.z = 0.1;
  return { body, board, bars, carrier, shield };
}

const COLS = [-2.45, 2.45]; // tetron centres, µm
const ROWS = [1.55, 0.55, -0.55, -1.55]; // wire heights, µm
/** The four-tetron unit cell, 10 µm across, facing +z. Returned layer by layer. */
function buildCell(kit) {
  const L = 3.5;
  const wires = [];
  COLS.forEach((x) => ROWS.forEach((y) => wires.push([x, y, L, 0.11])));
  const spines = [[COLS[0], 1.05, 0.07, 1.0], [COLS[1], 1.6, 0.07, 2.1], [COLS[0], -1.6, 0.07, 2.1], [COLS[1], -1.05, 0.07, 1.0]];
  const lead = kit.paint(TEAL, { metalness: 0.85, roughness: 0.22 });
  const base = slab(kit, rect(10.2, 5.7, 0.18), 0.34, plated(kit, 11, 0.8, 'graphite'), { bevel: 0.05, z: -0.17 });

  // first layer: wide plates either side of every wire that set how many electrons are underneath
  const tuning = [];
  COLS.forEach((x) => {
    [[2.16, 0.86], [1.05, 0.72], [-1.05, 0.72], [-2.16, 0.86]].forEach(([y, h]) => {
      [-1, 1].forEach((s) => tuning.push([x + s * (L / 4 + 0.05), y, L / 2 - 0.12, h]));
    });
  });
  const edge = [];
  [-4.62, -0.42, 0.42, 4.62].forEach((x) => [-1, 1].forEach((s) => {
    const pts = [[x - 0.09, s * 2.2], [x + 0.09, s * 2.2], [x + 0.21, s * 2.7], [x + 0.21, s * 3.02], [x - 0.21, s * 3.02], [x - 0.21, s * 2.7]];
    edge.push(outline(s > 0 ? pts : pts.reverse(), 0.03, 3));
  }));
  const bright = kit.paint(0xf1d29a, { metalness: 0.92, roughness: 0.2 });
  const g1 = kit.group(
    plates(kit, tuning, 0.07, plated(kit, 13), { z: 0.055, r: 0.05, bevel: 0.025 }),
    plates(kit, edge, 0.16, bright, { z: 0.08, bevel: 0.03 }),
  );

  // second layer: small cutters at each wire end that open and close the way in
  const cut = [];
  COLS.forEach((x) => ROWS.forEach((y) => [-1, 1].forEach((s) => cut.push([x + s * (L / 2 + 0.17), y, 0.1, 0.34]))));
  [-4.62, -0.42, 0.42, 4.62].forEach((x) => [1.05, 0, -1.05].forEach((y) => cut.push([x, y, 0.36, 0.09])));
  [1.55, 0, -1.55].forEach((y) => cut.push([0, y, 0.12, 0.3]));
  const g2 = plates(kit, cut, 0.15, 'steel', { z: 0.14, r: 0.03, bevel: 0.025 });

  // third layer: the quantum dots that listen
  const dots = [];
  [-4.62, -0.42, 0.42, 4.62].forEach((x) => ROWS.forEach((y) => dots.push([x, y, 0.27, 0.62])));
  COLS.forEach((x) => dots.push([x, 0, L - 0.05, 0.16]));
  const g3 = plates(kit, dots, 0.17, plated(kit, 13, 0.5, 'copper'), { z: 0.17, r: 0.07, bevel: 0.035 });

  // stair-step wiring that carries each gate out to the edge
  const line = [];
  const run = (x0, y0, x1, y1) => line.push([(x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) + 0.05, Math.abs(y1 - y0) + 0.05]);
  [-1, 1].forEach((sy) => COLS.forEach((cx) => [-1, 1].forEach((sx) => {
    for (let i = 0; i < 6; i++) {
      const x0 = cx + sx * (0.32 + i * 0.13);
      const y0 = sy * (2.24 + i * 0.075);
      run(x0, y0, x0 + sx * (0.5 + i * 0.06), y0);
      run(x0 + sx * (0.5 + i * 0.06), y0, x0 + sx * (0.5 + i * 0.06), sy * 2.8);
    }
  })));
  const lines = plates(kit, line, 0.05, bright, { z: 0.115, r: 0.015, bevel: 0.012 });
  const h = kit.group(plates(kit, wires, 0.09, lead, { z: 0.045, r: 0.055, bevel: 0.03 }), plates(kit, spines, 0.08, lead, { z: 0.04, r: 0.03, bevel: 0.022 }));
  return { base, h, g1, g2, g3, lines };
}

/** Radius of the glow around a wire: a soft ball at each end, fading into the wire in ripples. */
const endMode = (x, L) => {
  const d = Math.min(x + L / 2, L / 2 - x);
  const bump = (at, width) => Math.exp(-(((d - at) / width) ** 2));
  return bump(0.42, 0.27) + 0.4 * bump(1.02, 0.2) + 0.17 * bump(1.5, 0.18) + 0.03 * Math.min(1, d * 4);
};
function modeGeo(L, r = 0.3) {
  const pts = Array.from({ length: 161 }, (_, i) => {
    const u = -Math.cos((i / 160) * Math.PI); // more points near the ends, where the shape turns
    return new THREE.Vector2(0.0005 + endMode((u * L) / 2, L) * r, (u * L) / 2);
  });
  return new THREE.LatheGeometry(pts, 32).rotateZ(-Math.PI / 2);
}

/** One H on its own, lying in XY and facing +z, with the end modes Microsoft looks for. */
function buildTetron(kit) {
  const L = 4.2;
  const lead = kit.paint(TEAL, { metalness: 0.85, roughness: 0.2 });
  const modes = mist(kit, 0xff9a1f, 0.85, { hug: 1.2 });
  const g = kit.group(
    slab(kit, rect(5.6, 3.1, 0.2), 0.16, kit.paint(0xd4dee2, { metalness: 0.5, roughness: 0.28 }), { z: -0.26, bevel: 0.04 }),
    slab(kit, rect(5.6, 3.1, 0.2), 0.05, kit.paint(0x7fd8cf, { emissive: 0.15, roughness: 0.25 }), { z: -0.15, bevel: 0.015 }),
    slab(kit, rect(5.6, 3.1, 0.2), 0.12, plated(kit, 6, 0.8, 'graphite'), { z: -0.06, bevel: 0.03 }),
    plates(kit, [[0, 0.75, L, 0.17], [0, -0.75, L, 0.17], [0, 0, 0.1, 1.5]], 0.13, lead, { z: 0.06, r: 0.08, bevel: 0.05 }),
  );
  const ends = [];
  [0.75, -0.75].forEach((y) => {
    g.add(kit.at(haze(kit, modeGeo(L + 0.45, 0.36), modes), 0, y, 0.12));
    [-1, 1].forEach((s) => { const e = kit.at(kit.glow(0xff9d2e, 1.1, 0.6), s * (L / 2 - 0.12), y, 0.2); ends.push(e); g.add(e); });
  });
  g.userData.ends = ends;
  return g;
}

/** The material stack cut into steps so every layer shows. Heights are exaggerated; order is as published. */
const STACK = [ // name, height, colour, metalness
  ['GaSb substrate', 0.62, 0x4a4f57, 0.7], ['buffer', 0.5, 0x7d858d, 0.6], ['bottom barrier', 0.24, 0x9ccfc8, 0.25],
  ['InAsSb', 0.14, 0xf0b56a, 0.35], ['InAs', 0.24, 0xf7dca6, 0.35], ['top barrier', 0.3, 0x9ccfc8, 0.25],
];
function buildStack(kit) {
  const g = new THREE.Group();
  let y = -1.35;
  STACK.forEach(([, h, color, metalness], i) => {
    const w = 3.5 - i * 0.36;
    const o = kit.at(kit.box(w, h, 2.1, kit.paint(color, { metalness, roughness: 0.3 }), 0.025), (3.5 - w) / 2, y + h / 2, 0);
    y += h;
    g.add(o);
  });
  const wire = kit.mesh(new THREE.CapsuleGeometry(0.17, 1.75, 8, 24).rotateX(Math.PI / 2).scale(1.25, 1, 1), kit.paint(TEAL, { metalness: 0.85, roughness: 0.2 }));
  g.add(kit.at(wire, 0.9, y + 0.1, 0));
  const pool = kit.at(kit.glow(0xffb347, 1.5, 0.55), 0.9, y - 0.45, 1.12);
  g.add(pool);
  g.userData = { pool };
  return g;
}

export function buildMachine(kit) {
  const pack = buildPackage(kit);
  const c = buildCell(kit);
  const cell = kit.group(c.base, c.h, c.g1, c.g2, c.g3, c.lines);
  cell.scale.setScalar(0.5);
  const tetron = buildTetron(kit);
  const stack = buildStack(kit);
  const chip = ['case', 'board', 'bars', 'carrier', 'shield'];
  const micro = ['cell', 'tetron', 'stack'];
  const spread = { case: -1.5, board: -0.55, bars: 0.35, carrier: 1.25, shield: 2.15 };
  return {
    object: kit.group(...Object.values(pack), cell, tetron, stack),
    parts: {
      case: { object: pack.body, explode: [0, 0, spread.case], anchor: [-1.5, 0.62, 0.22] },
      board: { object: pack.board, explode: [0, 0, spread.board], anchor: [0.95, -1.05, 0.05] },
      bars: { object: pack.bars, explode: [0, 0, spread.bars] },
      carrier: { object: pack.carrier, explode: [0, 0, spread.carrier], anchor: [0.05, 0.06, 0.08] },
      shield: { object: pack.shield, explode: [0, 0, spread.shield], anchor: [1.0, 0.5, 0.05] },
      cell: { object: cell, anchor: [-4.2, 1.55, 0.2] },
      tetron: { object: tetron, anchor: [2.0, 0.75, 0.2] },
      stack: { object: stack, anchor: [0.9, 0.95, 1.0] },
    },
    shots: {
      hero: { pos: [-4.25, 1.62, 10.6], look: [-0.45, -0.28, 0], hide: micro },
      case: { pos: [-6.5, 2.98, 8.06], look: [0, 0.08, 0], explode: 0, hide: micro },
      board: { pos: [-8.6, 3.4, 8.4], look: [0, 0, 0.3], hide: micro },
      carrier: { pos: [-1.9, 0.9, 5.7], look: [0, 0, 0.6], explode: 0.42, hide: [...micro, 'case', 'board', 'bars'] },
      cell: { pos: [-2.3, -5.3, 10.0], look: [-0.14, -0.05, 0], hide: [...chip, 'tetron', 'stack'] },
      tetron: { pos: [-4.0, -5.6, 9.2], look: [-0.05, 0, 0], hide: [...chip, 'cell', 'stack'] },
      stack: { pos: [-5.1, 3.3, 7.3], look: [-0.05, -0.15, 0], hide: [...chip, 'cell', 'tetron'] },
    },
    update({ t }) {
      tetron.userData.ends.forEach((e, i) => { e.material.opacity = 0.5 + 0.2 * Math.sin(t * 1.6 + (i < 2 ? 0 : 1.3)); });
      stack.userData.pool.material.opacity = 0.5 + 0.12 * Math.sin(t * 1.4);
    },
  };
}

const land = (kit, o, s, a, b, drop = 2.4) => { // part settles from above between s = a and s = b
  const k = kit.ramp(s, a, b);
  o.visible = s > a;
  o.position.z = (1 - k) ** 2 * drop;
};

export function buildProcess(kit) {
  // 1: atoms arriving one layer at a time
  const NX = 13;
  const NY = 11;
  const NZ = 9;
  const PITCH = 0.29;
  const tint = [0x4a4f57, 0x4a4f57, 0x7d858d, 0x7d858d, 0x7d858d, 0x9ccfc8, 0xf0b56a, 0xf2c98a, 0xf2c98a, 0x9ccfc8, 0x9ccfc8];
  const tints = tint.map((c) => new THREE.Color(c));
  const atoms = [];
  for (let i = 0; i < NX; i++) {
    for (let k = 0; k < NZ; k++) {
      const inner = i > 0 && i < NX - 1 && k > 0 && k < NZ - 1;
      const at = { x: (i - (NX - 1) / 2) * PITCH, z: (k - (NZ - 1) / 2) * PITCH, seed: i * 7 + k * 13 };
      for (let j = inner ? NY - 2 : 0; j < NY; j++) atoms.push({ ...at, j });
      if (inner) for (let below = 0; below < 3; below++) atoms.push({ ...at, below }); // inside, only the layers still open to view
    }
  }
  const crystalMesh = kit.instances(new THREE.SphereGeometry(0.155, 12, 9), kit.paint(0xffffff, { roughness: 0.28, metalness: 0.25 }), atoms.map((a) => ({ p: [a.x, 0, a.z], c: tint[a.j || 0] })));
  crystalMesh.frustumCulled = false;
  const crystal = kit.group(crystalMesh);
  const M = new THREE.Matrix4();

  // 2–5: the tile, facing up
  const c = buildCell(kit);
  const tile = kit.group(c.base, c.h, c.g1, c.g2, c.g3, c.lines);
  tile.scale.setScalar(0.52);
  const FW = 46;
  const FH = 26;
  const cells = [];
  for (let i = 0; i < FW; i++) {
    for (let k = 0; k < FH; k++) {
      const x = ((i + 0.5) / FW - 0.5) * 10;
      const y = ((k + 0.5) / FH - 0.5) * 5.5;
      cells.push({ x, y, late: ((i * 11 + k * 17) % 19) / 19 });
    }
  }
  const sheen = (q) => new THREE.Color(0x7d9499).lerp(new THREE.Color(0xf2fafb), 0.5 + 0.5 * Math.sin(q.x * 0.75 - q.y * 0.55 + 0.6)).getHex();
  const film = kit.instances(new THREE.BoxGeometry(1, 1, 1), kit.paint(0xffffff, { metalness: 0.8, roughness: 0.24 }), cells.map((q) => ({ p: [q.x, q.y, 0.05], c: sheen(q) })));
  film.castShadow = false;
  film.frustumCulled = false;
  tile.add(film);
  const rain = kit.instances(new THREE.SphereGeometry(0.045, 8, 6), kit.paint(0x8ea6a8, { metalness: 0.9, roughness: 0.2 }), Array.from({ length: 90 }, () => ({ p: [0, 0, 0] })));
  rain.frustumCulled = false;
  const oxide = slab(kit, rect(10.1, 5.6, 0.16), 0.1, 'oxide', { bevel: 0.02 });
  tile.add(oxide);
  const flat = kit.group(tile, rain);
  flat.rotation.x = -Math.PI / 2;

  // 6: the package closes round it
  const pack = buildPackage(kit);
  const box = kit.group(...Object.values(pack));
  box.rotation.x = -Math.PI / 2;
  const homes = Object.values(pack).map((o) => o.position.z);

  const object = kit.group(crystal, flat, box);
  return {
    object,
    camera: { pos: [-1.8, 4.0, 5.4], look: [0, 0, 0] },
    shots: [
      { pos: [-4.6, 3.4, 8.3], look: [0, 0.1, 0] },
      { pos: [-3.4, 4.6, 7.2], look: [0, 0.35, 0] },
      { pos: [-1.2, 6.4, 5.6], look: [0, 0, 0] },
      { pos: [3.4, 4.4, 7.0], look: [0, 0.15, 0] },
      { pos: [-2.6, 5.6, 6.4], look: [0, 0.15, 0] },
      { pos: [-2.6, 7.4, 7.0], look: [0, 0, 0] },
    ],
    update({ t, s }) {
      const zoom = kit.ramp(s, 1, 1.22);
      crystal.visible = zoom < 0.98;
      if (crystal.visible) {
        crystal.scale.setScalar(1 - zoom * 0.97);
        crystal.rotation.y = 0.35;
        const grown = kit.clamp(s / 0.92) * (NY + 1.2);
        atoms.forEach((a, i) => {
          const j = a.j ?? Math.floor(grown) - a.below;
          const real = j >= 0 && (a.j !== undefined || j < NY - 2);
          const late = ((a.seed + j * 5) % 23) / 23;
          const k = real ? kit.ramp(grown, j + late * 0.9, j + late * 0.9 + 1.1) : 0;
          const size = Math.max(0.001, Math.min(1, k * 4));
          M.makeScale(size, size, size).setPosition(a.x + (1 - k) * (late - 0.5) * 0.9, (j - 5) * PITCH * 0.86 + (1 - k) ** 1.5 * 2.2, a.z);
          crystalMesh.setMatrixAt(i, M);
          if (real) crystalMesh.setColorAt(i, tints[j]);
        });
        crystalMesh.instanceMatrix.needsUpdate = true;
        crystalMesh.instanceColor.needsUpdate = true;
      }

      const packed = kit.ramp(s, 5, 5.42);
      flat.visible = zoom > 0.02 && packed < 0.99;
      tile.scale.setScalar(0.52 * kit.lerp(0.25 + 0.75 * zoom, 0.028, packed));
      tile.position.set(kit.lerp(0, -0.52, packed), 0, kit.lerp(0, 0.05, packed));
      c.h.visible = s > 1.88;

      const etch = kit.clamp((s - 2) / 0.85);
      film.visible = s > 1.12 && s < 2.98;
      if (film.visible) {
        const thick = kit.ramp(s, 1.15, 1.85);
        cells.forEach((q, i) => {
          const gone = kit.ramp(etch * 1.35, (q.x + 5) / 10 + q.late * 0.12, (q.x + 5) / 10 + q.late * 0.12 + 0.2);
          const on = kit.clamp(thick * 1.6 - q.late * 0.6) * (1 - gone);
          const wide = gone > 0.98 || on < 0.001 ? 0.001 : 1.002 - gone * 0.8;
          M.makeScale((10 / FW) * wide, (5.5 / FH) * wide, Math.max(0.001, 0.11 * on))
            .setPosition(q.x, q.y, 0.055 * on + gone * 0.5 * (1 - gone));
          film.setMatrixAt(i, M);
        });
        film.instanceMatrix.needsUpdate = true;
      }
      const wet = kit.ramp(s, 1.05, 1.2) * (1 - kit.ramp(s, 1.7, 1.92));
      rain.visible = wet > 0.01;
      if (rain.visible) {
        for (let i = 0; i < 90; i++) {
          const f = ((t * 0.35 + s * 1.5 + i * 0.6180339) % 1 + 1) % 1;
          M.makeScale(wet, wet, wet).setPosition((((i * 0.7548776) % 1) - 0.5) * 5, (((i * 0.5698402) % 1) - 0.5) * 2.7, 0.1 + (1 - f) * 2.3);
          rain.setMatrixAt(i, M);
        }
        rain.instanceMatrix.needsUpdate = true;
      }

      const coat = kit.ramp(s, 3.05, 3.7);
      oxide.visible = s > 3.03;
      oxide.position.z = 0.09 + (1 - coat) ** 2 * 3;
      land(kit, c.g1, s, 4.02, 4.3, 4);
      land(kit, c.lines, s, 4.14, 4.4, 4);
      land(kit, c.g2, s, 4.34, 4.6, 4);
      land(kit, c.g3, s, 4.62, 4.88, 4);

      box.visible = s > 5.12;
      Object.values(pack).forEach((o, i) => {
        const [a, dir] = [[0.14, -3.2], [0.2, -2.2], [0.5, 4.2], [0.3, -1.2], [0.42, 3]][i]; // body, board, bars, carrier, shield
        const k = kit.ramp(s - 5, a, a + 0.36);
        o.position.z = homes[i] + (1 - k) ** 2 * dir;
        o.visible = s - 5 > a;
      });
    },
  };
}

/** A travelling microwave drawn as a ribbon along x. Set u.on, u.t and u.gain. */
export function ripple(kit, len, color) {
  const u = { t: { value: 0 }, on: { value: 1 }, gain: { value: 1 }, c: { value: new THREE.Color(color) } };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(len, 1, 160, 1), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float t,gain;varying float e;varying float v;void main(){float x=uv.x;float env=sin(3.14159*x);env*=env;
      float y=sin(x*34.-t*9.)*env*.2*gain;v=uv.y;e=env;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,y+(uv.y-.5)*.055,0.,1.);}`,
    fragmentShader: 'uniform vec3 c;uniform float on;varying float e;varying float v;void main(){float s=1.-pow(abs(v-.5)*2.,2.);gl_FragColor=vec4(c,e*on*s);\n#include <colorspace_fragment>\n}',
  }));
  o.frustumCulled = false;
  return Object.assign(o, { u });
}

export function buildCore(kit) {
  const L = 4.2;
  const D = 0.85; // half the distance between the two wires
  const GAP = 3.5; // distance to the second qubit
  const X = L / 2 + 0.72;
  const skin = kit.paint(0x27cdbc, { metalness: 0.55, roughness: 0.16, opacity: 0.3, emissive: 0.1 });
  skin.depthWrite = false;
  const capsule = new THREE.CapsuleGeometry(0.18, L - 0.1, 10, 28).rotateZ(Math.PI / 2);
  const lobes = modeGeo(L + 0.5, 0.42);

  // the semiconductor underneath, with a faint grid of atoms
  const grid = kit.texture(512, 512, (g, w) => {
    g.fillStyle = '#0d4550';
    g.fillRect(0, 0, w, w);
    g.fillStyle = '#4fa3a6';
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { g.beginPath(); g.arc((i + 0.5) * 32, (j + 0.5) * 32, 2.6, 0, 7); g.fill(); }
  });
  grid.wrapS = THREE.RepeatWrapping;
  grid.wrapT = THREE.RepeatWrapping;
  grid.repeat.set(0.42, 0.42);
  const deck = slab(kit, rect(8.2, 7.4, 0.3), 0.24, new THREE.MeshStandardMaterial({ map: grid, metalness: 0.35, roughness: 0.42 }), { bevel: 0.06 });
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, -0.46, 1.55);

  const makeH = () => {
    const mats = [mist(kit, ZERO, 1, { hug: 1.1 }), mist(kit, ONE, 1, { hug: 1.1 })];
    const g = new THREE.Group();
    const clouds = mats.map(() => new THREE.Group());
    [-D, D].forEach((z) => {
      const wire = kit.at(kit.mesh(capsule, skin), 0, 0, z);
      wire.castShadow = false;
      g.add(wire);
      mats.forEach((m, i) => clouds[i].add(kit.at(haze(kit, lobes, m), 0, 0, z)));
    });
    const bridge = kit.mesh(new THREE.CapsuleGeometry(0.09, 2 * D - 0.12, 8, 20).rotateX(Math.PI / 2), skin);
    bridge.castShadow = false;
    g.add(bridge, ...clouds);
    return Object.assign(g, { mats, clouds });
  };
  const A = makeH();
  const B = makeH();

  // Cooper pairs drifting in the wires
  const PAIRS = 32;
  const pairs = kit.instances(new THREE.SphereGeometry(0.046, 14, 10), kit.paint(0xc9fff6, { emissive: 0.5 }), Array.from({ length: PAIRS * 2 }, () => ({ p: [0, 0, 0] })));
  pairs.frustumCulled = false;
  pairs.castShadow = false;
  const M = new THREE.Matrix4();

  // quantum dots: soft pools of electrons
  const ball = new THREE.SphereGeometry(1, 36, 20);
  const pool = (x, z, sx, sz) => { const o = kit.at(haze(kit, ball, mist(kit, 0xffd79a, 0.4, { hug: 1.4 })), x, 0, z); o.scale.set(sx, 0.16, sz); return o; };
  const dots = {
    d1: pool(-X, -D, 0.3, 0.44), d2: pool(X, -D, 0.3, 0.44), d3: pool(-X, D, 0.3, 0.44), d4: pool(X, D, 0.3, 0.44),
    dl: pool(0, D + 0.95, 1.8, 0.24), e3: pool(-X, GAP - D, 0.3, 0.44), e4: pool(X, GAP - D, 0.3, 0.44),
  };
  // cutter gates: a shut gate sits across the path, an open one lifts clear
  const metal = kit.paint(0xf2cf92, { metalness: 0.75, roughness: 0.32, emissive: 0.08 });
  const gate = (x, z, turn) => { const o = kit.at(kit.box(0.07, 0.34, 0.42, metal, 0.03), x, 0, z); o.rotation.y = turn; return o; };
  const near = L / 2 + 0.33;
  const cut = {
    a1: gate(-near, -D, 0), a2: gate(near, -D, 0), a3: gate(-near, D, 0), a4: gate(near, D, 0),
    x13: gate(-X, 0, Math.PI / 2), l3: gate(-X + 0.42, D + 0.68, 0.95), l4: gate(X - 0.42, D + 0.68, -0.95),
    b3: gate(-near, GAP - D, 0), b4: gate(near, GAP - D, 0), s3: gate(-X, GAP / 2, Math.PI / 2), s4: gate(X, GAP / 2, Math.PI / 2),
  };

  // the three loops an electron can go round, each followed by a bright bead
  const loop = (pts) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    const m = mist(kit, 0xffd894, 0, { hug: 0.8 });
    return { c, m, o: haze(kit, new THREE.TubeGeometry(c, 240, 0.035, 10, true), m) };
  };
  const loops = {
    z: loop([[-X, D], [-1.4, D], [0, D], [1.4, D], [X, D], [X - 0.35, D + 0.7], [1.3, D + 0.95], [0, D + 0.95], [-1.3, D + 0.95], [-X + 0.35, D + 0.7]]),
    x: loop([[-X, -D], [-1.4, -D], [-0.2, -D], [0, -D + 0.25], [0, 0], [0, D - 0.25], [-0.2, D], [-1.4, D], [-X, D], [-X - 0.05, 0]]),
    zz: loop([[-X, D], [-1.4, D], [0, D], [1.4, D], [X, D], [X + 0.05, GAP / 2], [X, GAP - D], [1.4, GAP - D], [0, GAP - D], [-1.4, GAP - D], [-X, GAP - D], [-X - 0.05, GAP / 2]]),
  };
  const beads = Array.from({ length: 6 }, (_, i) => kit.glow(0xffe3ad, 0.66 - i * 0.08, 0.95 - i * 0.15));
  const spot = new THREE.Vector3();

  const splitters = [0, 1].map(() => kit.group(kit.sphere(0.07, kit.paint(0xfff1e6, { emissive: 0.9 }), 20), kit.glow(ONE, 0.75, 0.9)));
  const lineMat = kit.paint(0xcfe9ff, { emissive: 0.5, opacity: 0.5 });
  const field = kit.group(...[-1.9, -0.6, 0.7, 2.0].map((z) => {
    const cone = kit.at(kit.mesh(new THREE.ConeGeometry(0.06, 0.24, 16), lineMat), 3.35, 0.8, z);
    cone.rotation.z = -Math.PI / 2;
    return kit.group(kit.rod([-3.5, 0.8, z], [3.3, 0.8, z], 0.011, lineMat, 8), cone);
  }));
  const wave = (color) => { const o = ripple(kit, 2.5, color); o.rotation.z = Math.PI / 2; return o; };
  const ask = wave(0xd9efff);
  const echo = wave(ZERO);
  const pin = kit.group(kit.rod([0, 0.14, 0], [0, 0.42, 0], 0.03, metal), kit.at(kit.cylinder(0.12, 0.05, metal), 0, 0.42, 0));

  const object = kit.group(deck, A, B, pairs, ...Object.values(dots), ...Object.values(cut), ...Object.values(loops).map((l) => l.o), ...beads, ...splitters, field, ask, echo, pin);
  /** Blue: both wires hold an even count. Orange: both odd. Both at once: the two clouds sit one above the other. */
  const show = (h, w0, w1, k) => h.mats.forEach((m, i) => {
    const w = i ? w1 : w0;
    m.uniforms.k.value = (i ? 1.3 : 1.1) * w ** 0.7 * k;
    h.clouds[i].visible = w * k > 0.01;
    h.clouds[i].position.y = (i ? -0.5 : 0.5) * Math.min(w0, w1) * (h.split || 0);
  });

  const LOOP = [null, null, 'z', 'x', 'zz'];
  const WAYS = [[], [], ['a3', 'a4', 'l3', 'l4'], ['a1', 'a3', 'x13'], ['a3', 'a4', 'b3', 'b4', 's3', 's4']];
  const LIVE = [[], [], ['d3', 'd4', 'dl'], ['d1', 'd3'], ['d3', 'd4', 'e3', 'e4']];
  const LISTEN = [null, null, [0, D + 0.95], [-X, -D], [X, D]];
  const wrap = (x) => ((x % 1) + 1) % 1;

  return {
    object,
    camera: { pos: [0, 4.6, 6.4], look: [0, 0, 0.3] },
    shots: [
      { pos: [-2.6, 3.7, 7.0], look: [0, 0.15, 0.1] },
      { pos: [0, 4.9, 5.6], look: [0, 0, 0.05] },
      { pos: [2.0, 4.4, 7.4], look: [0, 0.55, 0.55] },
      { pos: [-3.7, 4.9, 7.7], look: [-0.2, 0.55, 0.1] },
      { pos: [1.2, 8.0, 10.0], look: [0, 0.2, 1.75] },
    ],
    update({ t, step, p }) {
      const wake = step === 0 ? kit.ramp(p, 0.12, 0.45) : 1;
      const modes = step === 0 ? kit.ramp(p, 0.36, 0.72) : 1;
      const joined = step === 4 ? kit.ramp(p, 0, 0.22) : 0;
      B.visible = joined > 0.01;
      B.position.z = GAP + (1 - joined) * 2.5;

      for (let i = 0; i < PAIRS; i++) { // always two by two
        const wire = i % 4;
        const on = Math.max(0.001, wire < 2 ? wake : joined);
        const x = (wrap(i * 0.618 + t * (wire % 2 ? -0.03 : 0.03)) - 0.5) * (L - 0.5);
        const z = [-D, D, B.position.z - D, B.position.z + D][wire];
        const a = i * 2.4 + t * 0.9;
        for (let k = 0; k < 2; k++) {
          const s = k ? 0.062 : -0.062;
          M.makeScale(on, on, on).setPosition(x + Math.cos(a) * s, Math.sin(a) * s, z);
          pairs.setMatrixAt(i * 2 + k, M);
        }
      }
      pairs.instanceMatrix.needsUpdate = true;

      const told = kit.ramp(p, 0.7, 0.9);
      const w1 = [0, kit.ramp(p, 0.62, 0.86), 0.5 * (1 - told), 0.5 * told, 0.5][step];
      A.split = step > 1 ? 1 : 0;
      B.split = 1;
      const breathe = 1 + 0.06 * Math.sin(t * 1.7);
      show(A, 1 - w1, w1, modes * breathe);
      show(B, 0.5, 0.5, joined * breathe);

      const go = step === 1 ? kit.clamp((p - 0.22) / 0.42) : 0; // a pair splits, one electron to each wire
      splitters.forEach((o, i) => {
        const side = i ? 1 : -1;
        const away = kit.ramp(go, 0.4, 1);
        o.visible = go > 0 && go < 1;
        o.position.set(0, 0.5 * (1 - kit.ramp(go, 0, 0.4)) + 0.05, side * (0.08 + away * (D - 0.08)));
        o.scale.setScalar(kit.ramp(go, 0, 0.15) * (1 - 0.7 * kit.ramp(go, 0.85, 1)) + 0.001);
      });
      field.visible = step === 0;
      lineMat.opacity = 0.55 * kit.ramp(p, 0, 0.2);

      // open the cutters for the chosen loop, then send the electron round it
      const open = step > 1 ? kit.ramp(p, step === 4 ? 0.2 : 0.02, step === 4 ? 0.36 : 0.2) : 0;
      Object.entries(cut).forEach(([k, g]) => {
        g.visible = !/^[bs]/.test(k) || joined > 0.3;
        g.position.y = WAYS[step].includes(k) ? open * 0.42 : 0;
      });
      Object.entries(dots).forEach(([k, o]) => {
        o.visible = k[0] === 'e' ? joined > 0.3 : !(k === 'dl' && step === 4);
        o.material.uniforms.k.value = LIVE[step].includes(k) ? 0.35 + open * 0.45 : 0.28;
      });
      const name = LOOP[step];
      Object.entries(loops).forEach(([k, l]) => { l.o.visible = k === name && open > 0.02; l.m.uniforms.k.value = 0.75 * open; });
      beads.forEach((b, i) => {
        b.visible = Boolean(name) && open > 0.6;
        if (b.visible) { loops[name].c.getPointAt(wrap(p * 2.2 + t * 0.1 - i * 0.013), spot); b.position.copy(spot); }
      });

      // a microwave goes down to the dot; the echo comes back shifted by the answer
      const at = LISTEN[step];
      const sent = at ? kit.ramp(p, 0.34, 0.48) : 0;
      const back = at ? kit.ramp(p, 0.6, 0.78) : 0;
      pin.visible = Boolean(at);
      ask.visible = sent > 0.01;
      echo.visible = back > 0.01;
      if (at) {
        pin.position.set(at[0], 0, at[1]);
        ask.position.set(at[0] - 0.3, 1.7, at[1]);
        echo.position.set(at[0] + 0.3, 1.7, at[1]);
      }
      ask.u.t.value = -(t + p * 4);
      echo.u.t.value = t + p * 4;
      ask.u.on.value = sent;
      echo.u.on.value = back;
      echo.u.gain.value = 0.7;
    },
  };
}
