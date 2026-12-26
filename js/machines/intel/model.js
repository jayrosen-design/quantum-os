// Tunnel Falls in three scenes. Wafer layout, gate array, layer order and magnet follow the figures of
// arXiv:2410.16583 and Neyens et al., Nature 629, 80 (2024). The circuit boards are illustrative.
import * as THREE from 'three';
import { mergeGeometries } from 'three';
import {
  haze, mist, outline, plated, plates, rect, ripple, round, slab, slabGeo,
} from '../microsoft/model.js';
import { loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('intel-white');
const TAU = Math.PI * 2;
const ZERO = 0x5b8cff;
const ONE = 0xe8663d;
const R = 2; // 300 mm wafer: one unit is 75 mm
const DIE = [0.347, 0.44]; // 26 × 33 mm exposure field
const DIES = [];
const EDGE = []; // fields that run off the rim, printed but never whole
for (let i = -6; i <= 6; i++) {
  for (let k = -5; k <= 5; k++) {
    const j = i % 2 ? -k : k; // up one column and down the next, the way a wafer is stepped
    const far = Math.hypot((Math.abs(i) + 0.5) * DIE[0], (Math.abs(j) + 0.5) * DIE[1]);
    (far < R * 0.985 ? DIES : EDGE).push([i * DIE[0], j * DIE[1]]);
  }
}
const GATES = 25;
const PITCH = 0.17;
const gateX = (i) => (i - 12) * PITCH; // odd i are plungers, which sit over the dots
const COBALT = 0x7f7799;

/** Floor plan of the test chip: rows of device blocks, with process monitors in one corner. */
function drawDie(g, x, y, w, h) {
  g.fillStyle = '#5e7383';
  g.fillRect(x, y, w, h);
  const cw = w / 2;
  const chh = h / 4;
  for (let a = 0; a < 2; a++) {
    for (let b = 0; b < 4; b++) {
      const [bx, by] = [x + a * cw + cw * 0.05, y + b * chh + chh * 0.08];
      const odd = a === 0 && b === 3;
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 2; j++) {
          g.fillStyle = odd ? ['#c7b06f', '#7c9f92', '#8fa7bd'][(i * 2 + j) % 3] : ['#8fb0bf', '#a3bfc9', '#88a5ba'][(a + b + i) % 3];
          const [sw, sh] = odd ? [cw * 0.09, chh * 0.32] : [cw * 0.14, chh * 0.36];
          g.fillRect(bx + (i * cw * 0.9) / 5, by + (j * chh * 0.86) / 2, sw, sh);
          if (!odd) { g.fillStyle = '#4c6272'; g.fillRect(bx + (i * cw * 0.9) / 5 + sw * 0.32, by + (j * chh * 0.86) / 2 + sh * 0.32, sw * 0.36, sh * 0.36); }
        }
      }
    }
  }
  g.strokeStyle = '#31424f';
  g.lineWidth = Math.max(1, w * 0.014);
  g.strokeRect(x, y, w, h);
}

const SPECTRUM = `vec3 rainbow(float l){float x=clamp((l-.4)/.3,0.,1.);
  vec3 a=vec3(3.545853,2.92923,2.41593)*(x-vec3(.695491,.4923,.27699));vec3 b=vec3(3.903076,3.21183,3.96587)*(x-vec3(.117489,.86755,.66078));
  vec3 y=clamp(1.-a*a-vec3(.02312639,.15225084,.52607955),0.,1.)+clamp(1.-b*b-vec3(.84897130,.88445281,.73949448),0.,1.);
  return y*step(.4,l)*step(l,.7);}`;
/** The rainbow a patterned wafer throws: real grating maths, for lines running both ways across the chip. */
function shimmer(strength) {
  return new THREE.ShaderMaterial({
    uniforms: { k: { value: strength } },
    vertexShader: 'varying vec3 w;varying vec3 tx;varying vec3 ty;varying vec3 n;varying vec2 q;void main(){q=position.xy;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;tx=normalize(mat3(modelMatrix)*vec3(1.,0.,0.));ty=normalize(mat3(modelMatrix)*vec3(0.,1.,0.));n=normalize(mat3(modelMatrix)*vec3(0.,0.,1.));gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform float k;varying vec3 w;varying vec3 tx;varying vec3 ty;varying vec3 n;varying vec2 q;${SPECTRUM}
      vec3 grate(vec3 l,vec3 v,vec3 a,vec3 b,float d){vec3 h=l+v;float along=abs(dot(h,a))*d;float across=dot(h,b);vec3 c=vec3(0.);
        for(int m=1;m<7;m++){c+=rainbow(along/float(m))/(.6+.4*float(m));}return c*exp(-across*across*9.);}
      void main(){vec3 v=normalize(cameraPosition-w);vec3 c=vec3(0.);
        vec3 l0=normalize(vec3(-4.,8.,6.));vec3 l1=normalize(vec3(9.,2.,7.));vec3 l2=normalize(vec3(-8.,-1.,8.));
        c+=grate(l0,v,tx,ty,2.1)+grate(l0,v,ty,tx,1.7)+.7*grate(l1,v,tx,ty,2.3)+.7*grate(l1,v,ty,tx,1.9)+.6*grate(l2,v,ty,tx,2.6)+.6*grate(l2,v,tx,ty,1.5);
        vec2 f=abs(fract(vec2(q.x/${DIE[0]}+.5,q.y/${DIE[1]}+.5))-.5);float street=smoothstep(.5,.485,max(f.x,f.y));
        gl_FragColor=vec4(c*k*street*step(0.,dot(n,v)),1.);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Patterned 300 mm wafer facing +z. gaps: die centres to leave out. */
function buildWafer(kit, { shine = 0.42 } = {}) {
  const art = kit.texture(2048, 2048, (g, w) => {
    const u = w / (2 * R);
    g.fillStyle = '#6d818f';
    g.fillRect(0, 0, w, w);
    [...EDGE, ...DIES].forEach(([x, y]) => drawDie(g, w / 2 + (x - DIE[0] / 2) * u, w / 2 - (y + DIE[1] / 2) * u, DIE[0] * u, DIE[1] * u));
  });
  const shape = new THREE.CircleGeometry(R - 0.012, 160);
  const face = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map: art, metalness: 0.78, roughness: 0.2 }));
  const glint = new THREE.Mesh(shape, shimmer(shine));
  glint.renderOrder = 2;
  const g = kit.group(
    slab(kit, round(R, 0, 0, 160), 0.036, kit.paint(0xa9b5bf, { metalness: 0.95, roughness: 0.16 }), { bevel: 0.014 }),
    kit.at(face, 0, 0, 0.026), kit.at(glint, 0, 0, 0.034),
  );
  face.receiveShadow = true;
  return g;
}

/** One die, big enough to look at: 1 unit wide. */
function buildDie(kit, w = 0.62) {
  const h = w * 1.0;
  const art = kit.texture(620, 620, (g, W, H) => {
    const base = g.createLinearGradient(0, 0, W, H);
    ['#7d98a8', '#5f7889', '#86a3b0', '#4d6576'].forEach((c, i) => base.addColorStop(i / 3, c));
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#e3c88f';
    for (let i = 0; i < 26; i++) { // bond pads round the rim
      const p = 34 + i * 21.4;
      [[p, 12], [p, H - 26], [12, p], [W - 26, p]].forEach(([x, y]) => g.fillRect(x, y, 14, 14));
    }
    g.strokeStyle = '#d8dfe6';
    g.lineWidth = 2.4;
    for (let i = 0; i < 26; i++) { // stepped wiring that narrows to the array in the middle
      const f = i - 12.5;
      const p = 41 + i * 21.4;
      [-1, 1].forEach((s) => {
        const reach = 70 + (12.5 - Math.abs(f)) * 9;
        g.beginPath();
        g.moveTo(p, H / 2 + s * (H / 2 - 26));
        g.lineTo(p, H / 2 + s * (H / 2 - reach));
        g.lineTo(W / 2 + f * 6, H / 2 + s * (34 + Math.abs(f) * 3));
        g.lineTo(W / 2 + f * 6, H / 2 + s * 8);
        g.stroke();
        g.beginPath();
        g.moveTo(W / 2 + s * (W / 2 - 26), p);
        g.lineTo(W / 2 + s * (W / 2 - reach), p);
        g.lineTo(W / 2 + s * (112 - Math.abs(f) * 2), H / 2 + f * 5);
        g.stroke();
      });
    }
    g.fillStyle = '#5a5272';
    [-1, 1].forEach((s) => { g.beginPath(); g.moveTo(W / 2 - 84, H / 2 + s * 10); g.lineTo(W / 2 + 84, H / 2 + s * 10); g.lineTo(W / 2 + 52, H / 2 + s * 44); g.lineTo(W / 2 - 52, H / 2 + s * 44); g.fill(); });
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.985, h * 0.985), new THREE.MeshStandardMaterial({ map: art, metalness: 0.6, roughness: 0.22 }));
  return kit.group(slab(kit, rect(w, h, 0.01), 0.05, 'silicon', { bevel: 0.006 }), kit.at(top, 0, 0, 0.032));
}

/** Circuit board carrying the qubit chip and its control chip, facing +z. bonds: how far the wire bonds have been drawn. */
function buildBoard(kit) {
  const W = 1.9;
  const H = 1.3;
  const art = kit.texture(1140, 780, (g, w, h) => {
    g.fillStyle = '#0c3f4a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2f7f88';
    g.lineWidth = 3;
    for (let i = 0; i < 30; i++) {
      const x = 90 + i * 33;
      const to = 180 + i * 26.5;
      [[60, 210], [h - 60, h - 210]].forEach(([y0, y1]) => { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, (y0 * 2 + y1) / 3); g.lineTo(to, y1); g.stroke(); });
    }
    g.fillStyle = '#e8d19c';
    for (let i = 0; i < 30; i++) [44, h - 60].forEach((y) => g.fillRect(83 + i * 33, y, 14, 16));
    g.fillStyle = '#0c3f4a'; // a clear patch for the logo
    g.fillRect(684, 66, 316, 84);
    stamp(g, LOGO, 752, 70, 190);
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.985, H * 0.98), new THREE.MeshStandardMaterial({ map: art, metalness: 0.25, roughness: 0.42 }));
  const gold = plated(kit, 2);
  const qubits = kit.at(buildDie(kit, 0.6), -0.42, 0, 0.075);
  const pando = kit.at(kit.group(
    slab(kit, rect(0.44, 0.44, 0.01), 0.05, 'silicon', { bevel: 0.006 }),
    plates(kit, Array.from({ length: 25 }, (_, i) => [(i % 5 - 2) * 0.075, (Math.floor(i / 5) - 2) * 0.075, 0.058, i % 2 ? 0.05 : 0.03]), 0.012, 'steel', { z: 0.028, r: 0.004, bevel: 0.003 }),
  ), 0.42, 0, 0.075);
  const arcs = [];
  const arc = (a, b, lift) => arcs.push([a, [a[0] * 0.7 + b[0] * 0.3, a[1] * 0.7 + b[1] * 0.3, a[2] + lift], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75, a[2] + lift * 0.5], b]);
  for (let i = 0; i < 18; i++) {
    const f = (i + 0.5) / 18 - 0.5;
    [-1, 1].forEach((s) => {
      arc([-0.42 + f * 0.54, s * 0.285, 0.1], [-0.42 + f * 0.7, s * 0.42, 0.03], 0.07);
      if (i % 2) arc([0.42 + f * 0.4, s * 0.2, 0.1], [0.42 + f * 0.56, s * 0.38, 0.03], 0.07);
    });
    if (i % 2) { arc([-0.135, f * 0.4, 0.1], [0.21, f * 0.36, 0.1], 0.06); arc([-0.705, f * 0.5, 0.1], [-0.83, f * 0.6, 0.03], 0.06); }
  }
  const wires = kit.cables(arcs, 0.0036, 'gold', { seg: 10, sides: 5 });
  const board = kit.group(
    slab(kit, rect(W, H, 0.06), 0.05, kit.paint(0x0b3a44, { roughness: 0.4, metalness: 0.2 }), { bevel: 0.012 }),
    kit.at(face, 0, 0, 0.032),
    slab(kit, rect(0.84, 0.92, 0.04, -0.42, 0), 0.02, gold, { bevel: 0.006, z: 0.03 }),
    slab(kit, rect(0.62, 0.8, 0.04, 0.45, 0), 0.02, gold, { bevel: 0.006, z: 0.03 }),
  );
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, y]) => board.add(kit.at(slab(kit, round(0.045, 0, 0, 24), 0.03, gold, { holes: [round(0.02, 0, 0, 16)], bevel: 0.006 }), x * 0.88, y * 0.58, 0.03)));
  return { all: kit.group(board, qubits, pando, wires), board, qubits, pando, wires };
}

/** The gate array as a block of chip, y up. back holds the qubit gates, front the sensors; the cut runs along the dots. */
const LAYERS = [ // y from, y to, colour, metalness: buffer, silicon well, barrier, oxide
  [-1.25, -0.34, 0x6f8391, 0.45], [-0.34, -0.21, 0xbfeaf2, 0.2], [-0.21, 0.13, 0x8b9faa, 0.4], [0.13, 0.2, 0xe9eef0, 0.05],
];
function strata(kit, z0, z1, w = 4.9) {
  return kit.group(...LAYERS.map(([a, b, color, metalness]) => kit.at(kit.box(w, b - a - 0.004, z1 - z0, kit.paint(color, { metalness, roughness: 0.32 }), 0.012), 0, (a + b) / 2, (z0 + z1) / 2)));
}
/** Upright finger of metal: outline drawn in x–y, pushed back along z. */
const finger = (x, w, h, z0, z1) => slabGeo(outline([[x + w * 0.4, 0.2], [x + w / 2, 0.2 + h], [x - w / 2, 0.2 + h], [x - w * 0.4, 0.2]], 0.012, 3), z1 - z0, { bevel: 0.01, steps: 2, z: (z0 + z1) / 2 });

/** Everything behind the cut: layers, qubit gates and one electron under every plunger. w: width of the block. */
function buildRow(kit, w = 4.9, gates = GATES) {
  const mid = (GATES - gates) / 2;
  const fingers = [[], []];
  for (let i = mid; i < mid + gates; i++) fingers[i % 2].push(finger(gateX(i), PITCH * 0.6, 0.52, -1.55, -0.004));
  const cloud = mist(kit, 0x0079a8, 1, { hug: 0.8 });
  const core = kit.paint(0xffffff, { emissive: 0.7 });
  core.transparent = true; // drawn over the cloud around it
  const ball = new THREE.SphereGeometry(1, 24, 16);
  const wells = new THREE.Group();
  for (let i = mid; i < mid + gates; i++) {
    if (i % 2) {
      const e = kit.at(haze(kit, ball, cloud), gateX(i), -0.275, 0.012);
      e.scale.set(0.125, 0.085, 0.08);
      const heart = kit.at(kit.sphere(0.026, core, 20), gateX(i), -0.275, 0.03);
      heart.renderOrder = 3;
      wells.add(e, heart);
    }
  }
  const reach = (gates * PITCH) / 2;
  const line = Array.from({ length: 193 }, (_, i) => { const x = reach * (i / 96 - 1); return [x, -0.62 + 0.1 * Math.cos((x / PITCH) * Math.PI), 0.012]; });
  wells.add(kit.tube(line, 0.012, kit.paint(0x5fd0ee, { emissive: 0.5 }), { seg: gates * 16, sides: 6 }));
  const [barrier, plunger] = fingers.map((g) => mergeGeometries(g));
  const object = kit.group(
    strata(kit, -1.7, 0, w),
    kit.mesh(barrier, kit.paint(0x5d8296, { metalness: 0.85, roughness: 0.28 })),
    kit.mesh(plunger, kit.paint(0xf0cd88, { metalness: 0.85, roughness: 0.26 })),
    kit.at(kit.box(w - 0.2, 0.05, 0.9, kit.paint(0xc4ccd3, { metalness: 0.9, roughness: 0.25 }), 0.01), 0, 0.225, -1.15),
    wells,
  );
  return { object, wells };
}
/** The sensor side, in front of the cut. */
function buildSensors(kit) {
  const bar = finger(0, 4.75, 0.42, 0.17, 0.3);
  const islands = [];
  const guards = [];
  for (let k = 0; k < 4; k++) {
    const x = (k - 1.5) * 1.14;
    islands.push(finger(x, 0.5, 0.52, 0.48, 0.86), finger(x, 0.2, 0.52, 0.86, 1.55));
    [-1, 1].forEach((s) => guards.push(finger(x + s * 0.34, 0.1, 0.52, 0.48, 1.55), finger(x + s * 0.49, 0.1, 0.5, 0.62, 1.55)));
  }
  return kit.group(
    strata(kit, 0.002, 1.7),
    kit.mesh(bar, kit.paint(0xc4ccd3, { metalness: 0.9, roughness: 0.25 })),
    kit.mesh(mergeGeometries(islands), kit.paint(0xf0cd88, { metalness: 0.85, roughness: 0.26 })),
    kit.mesh(mergeGeometries(guards), kit.paint(0x5d8296, { metalness: 0.85, roughness: 0.28 })),
  );
}

/** Cobalt magnet in two halves with a gap over the dots, plus the field that arches across. */
function buildMagnet(kit) {
  const step = [[-1.95, 0.16], [-1.95, 0.34], [-1.55, 0.34], [-1.55, 0.6], [-1.12, 0.6], [-1.12, 0.88], [-0.62, 0.88], [-0.62, 1.2], [0.62, 1.2], [0.62, 0.88], [1.12, 0.88], [1.12, 0.6], [1.55, 0.6], [1.55, 0.34], [1.95, 0.34], [1.95, 0.16]];
  const half = (s) => {
    const shape = new THREE.Shape(step.map(([x, z]) => new THREE.Vector2(x, -s * z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 });
    return kit.mesh(g.rotateX(-Math.PI / 2), kit.paint(COBALT, { metalness: 0.88, roughness: 0.3 }));
  };
  const arcs = [];
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.34;
    const lean = 1 + 0.09 * i; // the pull grows along the row, so every dot feels a slightly different field
    arcs.push([[x, 0.05, -0.3], [x, -0.28 * lean, -0.18], [x, -0.52 * lean, 0], [x, -0.28 * lean, 0.18], [x, 0.05, 0.3]]);
  }
  const lines = kit.cables(arcs, 0.011, kit.paint(0x00799e, { emissive: 0.35 }), { seg: 24, sides: 6 });
  lines.castShadow = false;
  return { all: kit.group(half(1), half(-1), lines), lines };
}

/** Two cold plates: Horse Ridge II at 4 K above, Tunnel Falls with Pando Tree far below. */
function buildCold(kit) {
  const gold = plated(kit, 4.4);
  const plate = (r) => { const o = slab(kit, round(r, 0, 0, 120), 0.09, gold, { bevel: 0.025, holes: Array.from({ length: 6 }, (_, i) => round(0.08, Math.cos((i / 6) * TAU + 0.3) * r * 0.84, Math.sin((i / 6) * TAU + 0.3) * r * 0.84, 20)) }); o.rotation.x = -Math.PI / 2; return o; };
  const ridge = kit.group(
    slab(kit, rect(1.5, 1.1, 0.05), 0.05, 'pcb', { bevel: 0.01 }),
    slab(kit, rect(0.72, 0.72, 0.03), 0.07, kit.paint(0x1d2226, { roughness: 0.35, metalness: 0.3 }), { bevel: 0.012, z: 0.06 }),
    kit.at(slab(kit, rect(0.36, 0.36, 0.015), 0.03, 'silicon', { bevel: 0.008 }), 0, 0, 0.11),
    kit.instances(new THREE.BoxGeometry(1, 1, 1), 'aluminium', Array.from({ length: 40 }, (_, i) => ({ p: [((i % 10) - 4.5) * 0.13, (i < 20 ? 1 : -1) * (0.42 + (Math.floor(i / 10) % 2) * 0.06), 0.035], s: [0.05, 0.028, 0.02] }))),
  );
  ridge.rotation.x = -Math.PI / 2;
  const low = buildBoard(kit).all;
  low.rotation.x = -Math.PI / 2;
  low.scale.setScalar(0.98);
  const cables = kit.cables(Array.from({ length: 5 }, (_, i) => {
    const x = (i - 2) * 0.13;
    return [[x, 1.27, 0.5], [x, 1.3, 0.85], [x * 1.5, 0.75, 1.5], [x * 1.5, -0.4, 1.52], [x + 0.45, -1.02, 0.95], [x + 0.45, -1.1, 0.58]];
  }), 0.022, 'copper', { seg: 60, sides: 8 });
  const rods = [0.4, 0.4 + TAU / 3, 0.4 + (2 * TAU) / 3].map((a) => kit.rod([Math.cos(a) * 1.42, -1.2, Math.sin(a) * 1.42], [Math.cos(a) * 1.42, 1.14, Math.sin(a) * 1.42], 0.045, 'steel'));
  return kit.group(kit.at(plate(1.7), 0, 1.15, 0), kit.at(ridge, 0, 1.235, 0), kit.at(plate(1.62), 0, -1.22, 0), kit.at(low, 0, -1.14, 0), cables, ...rods);
}

export function buildMachine(kit) {
  const wafer = buildWafer(kit);
  const { all: chip } = buildBoard(kit);
  chip.position.set(1.32, -0.62, 1.25);
  chip.rotation.set(-0.18, -0.12, 0.02);
  const { object: array } = buildRow(kit);
  const front = buildSensors(kit);
  const { object: cut, wells } = buildRow(kit, 2.1, 11); // a few dots on their own, for the close-up
  cut.position.z = 0.9;
  const { all: magnet } = buildMagnet(kit);
  magnet.position.y = 0.95;
  const cold = buildCold(kit);
  const big = ['wafer', 'chip'];
  const small = ['array', 'sensors', 'magnet', 'dots'];
  return {
    object: kit.group(wafer, chip, array, front, cut, magnet, cold),
    parts: {
      wafer: { object: wafer, anchor: [-1.21, 0.88, 0.03] },
      chip: { object: chip, anchor: [-0.42, 0.1, 0.1] },
      array: { object: array, anchor: [gateX(5), 0.72, -0.3] },
      sensors: { object: front, explode: [0, -0.55, 1.9] },
      dots: { object: cut, anchor: [gateX(13), -0.275, 0.09] },
      magnet: { object: magnet, explode: [0, 0.75, 0], anchor: [1.1, 0.24, 0.7] },
      cold: { object: cold, anchor: [0.2, 1.42, 0] },
    },
    shots: {
      hero: { pos: [-3.68, 0.93, 12.6], look: [-0.35, -0.3, 0.2], hide: [...small, 'cold'] },
      wafer: { pos: [-3.5, 1.4, 5.5], look: [-0.5, 0.25, 0], hide: [...small, 'cold', 'chip'] },
      chip: { pos: [0.26, 0.27, 5.3], look: [1.22, -0.62, 1.25], hide: [...small, 'cold', 'wafer'] },
      array: { pos: [-5.0, 6.6, 8.4], look: [-0.1, -0.15, 0], explode: 0, hide: [...big, 'cold', 'magnet', 'dots'] },
      dots: { pos: [-2.75, 1.35, 5.5], look: [-0.1, -0.15, 0.5], hide: [...big, 'cold', 'magnet', 'sensors', 'array'] },
      magnet: { pos: [-4.5, 4.6, 8.6], look: [-0.12, 0.35, -0.2], hide: [...big, 'cold', 'sensors', 'dots'] },
      cold: { pos: [-2.6, 3.6, 7.6], look: [0, 0.05, 0], hide: [...big, ...small] },
    },
    update({ t }) {
      wells.children.forEach((e, i) => { if (i < 10 && i % 2 === 0) e.scale.x = 0.125 + 0.008 * Math.sin(t * 1.3 + i); });
    },
  };
}

export function buildProcess(kit) {
  const { ramp, lerp, clamp } = kit;

  // 1: discs of crystal, cut like a cake so the layers show
  const wedge = (r, h, color, metalness, cut) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.absarc(0, 0, r, cut, TAU - 0.12, false);
    s.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 90 });
    return kit.mesh(g.rotateX(-Math.PI / 2), kit.paint(color, { metalness, roughness: 0.24 }));
  };
  const cake = [[2, 0.16, 0x77858f, 0.85, 0.0], [1.99, 0.36, 0xa9b9c2, 0.7, 0.18], [1.985, 0.09, 0x4fc3da, 0.45, 0.36], [1.98, 0.2, 0xb9c8d0, 0.7, 0.54]];
  let y = -0.5;
  const discs = cake.map(([r, h, c, m, cut], i) => { const o = kit.at(wedge(r, h, c, m, i ? 0.95 + cut : 0.0001), 0, y, 0); y += h + 0.026; o.userData.y = o.position.y; return o; });
  discs[0].geometry.dispose();
  discs[0].geometry = kit.cylinder(2, 0.16, 'silicon', { seg: 160 }).geometry.translate(0, 0.08, 0);
  const grown = kit.group(...discs);
  grown.rotation.y = -1.35;

  // 2: extreme ultraviolet light, bounced down a chain of mirrors on to the turning wafer
  const wafer = buildWafer(kit, { shine: 0.3 });
  const lit = kit.instances(new THREE.PlaneGeometry(DIE[0] * 0.97, DIE[1] * 0.97), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.4, transparent: true, opacity: 0.9 }), DIES.map(([dx, dy]) => ({ p: [dx, dy, 0.042], c: 0xc9b2ff })));
  lit.castShadow = false;
  lit.frustumCulled = false;
  wafer.add(lit);
  const stage = kit.group(wafer);
  stage.rotation.x = -Math.PI / 2;
  const dish = (r) => kit.lathe([[0, 0], [r * 0.6, 0.03], [r, 0.09], [r, 0.02], [r * 0.9, -0.12], [0, -0.14]], kit.paint(0xdfe5ea, { metalness: 1, roughness: 0.12 }), 64);
  const path = [[-2.7, 2.45, -0.4], [-1.15, 3.1, 0], [-0.1, 1.62, 0], [1.15, 2.85, 0], [0, 0.05, 0]];
  const mirrors = [1, 2, 3].map((i) => {
    const m = kit.at(dish(0.42), ...path[i]);
    const [a, b, c] = [path[i - 1], path[i], path[i + 1]].map((q) => new THREE.Vector3(...q));
    const n = a.sub(b).normalize().add(c.sub(b).normalize()).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    m.position.addScaledVector(n, -0.02);
    return m;
  });
  const euv = path.slice(1).map((q, i) => kit.beam(path[i], q, { color: 0x7a3cff, r: 0.075, k: 0.8 }));
  const optics = kit.group(...mirrors, ...euv);

  // 3: soft lines swapped for metal
  const SH = 0.52;
  const old = [];
  const metal = [[], []];
  for (let i = 0; i < GATES; i++) { old.push(finger(gateX(i), PITCH * 0.6, SH, -1.3, 1.3)); metal[i % 2].push(finger(gateX(i), PITCH * 0.6, SH, -1.3, 1.3)); }
  const soft = kit.mesh(mergeGeometries(old), kit.paint(0xe9dfcf, { roughness: 0.7 }));
  const inlay = [kit.mesh(mergeGeometries(metal[0]), kit.paint(0x5d8296, { metalness: 0.85, roughness: 0.28 })), kit.mesh(mergeGeometries(metal[1]), kit.paint(0xf0cd88, { metalness: 0.85, roughness: 0.26 }))];
  const base = strata(kit, -1.45, 1.45);
  const pad = kit.group(kit.cylinder(1.15, 0.16, 'rubber'), kit.at(kit.cylinder(1.05, 0.12, 'steelBrushed'), 0, 0.14, 0), kit.at(kit.cylinder(0.2, 0.8, 'steel'), 0, 0.55, 0));
  const slurry = kit.instances(new THREE.SphereGeometry(0.03, 8, 6), 'steel', Array.from({ length: 60 }, () => ({ p: [0, 0, 0] })));
  slurry.frustumCulled = false;
  const micro = kit.group(base, soft, ...inlay);

  // 4: contacts and cobalt
  const lead = [];
  const route = (x0, z0, x1, z1) => lead.push(new THREE.BoxGeometry(0.055, 0.06, Math.hypot(x1 - x0, z1 - z0) + 0.04).rotateY(Math.atan2(x1 - x0, z1 - z0)).translate((x0 + x1) / 2, 0.9, (z0 + z1) / 2));
  const post = [];
  for (let i = 0; i < GATES; i++) {
    const s = i % 2 ? 1 : -1;
    const [x0, z0, x1] = [gateX(i), s * 1.18, gateX(i) * 1.32];
    post.push(new THREE.CylinderGeometry(0.034, 0.028, 0.2, 12).translate(x0, 0.79, z0));
    route(x0, z0, x0, s * 1.42);
    route(x0, s * 1.42, x1, s * 1.95);
    lead.push(new THREE.BoxGeometry(0.17, 0.06, 0.26).translate(x1, 0.9, s * 2.06));
  }
  const wiring = kit.mesh(mergeGeometries([...lead, ...post]), kit.paint(0xe9a57e, { metalness: 0.9, roughness: 0.25 }));
  const { all: magnet, lines } = buildMagnet(kit);
  magnet.scale.set(1, 1, 0.92);

  // 5: the cold prober
  const chuck = kit.group(kit.at(kit.cylinder(2.25, 0.3, kit.paint(0xf1d29a, { metalness: 0.9, roughness: 0.24 })), 0, -0.2, 0), kit.at(kit.cylinder(2.4, 0.12, 'steelBrushed'), 0, -0.42, 0));
  const test = buildWafer(kit, { shine: 0.3 });
  const good = kit.instances(new THREE.PlaneGeometry(DIE[0] * 0.86, DIE[1] * 0.86), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, transparent: true, opacity: 0.88 }), DIES.map(([dx, dy], i) => ({ p: [dx, dy, 0.042], c: i === 17 || i === 46 ? 0xb4bac0 : 0x15a08e })));
  good.castShadow = false;
  good.frustumCulled = false;
  test.add(good);
  test.rotation.x = -Math.PI / 2;
  const tips = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return [[Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5], [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.32], [Math.cos(a) * 0.1, 0.0, Math.sin(a) * 0.13]]; });
  const card = kit.group(
    kit.cables(tips, 0.009, 'steel', { seg: 10, sides: 6 }),
    (() => { const o = slab(kit, round(0.95, 0, 0, 72), 0.07, 'pcb', { holes: [round(0.46, 0, 0, 48)], bevel: 0.012 }); o.rotation.x = -Math.PI / 2; o.position.y = 0.54; return o; })(),
    (() => { const o = slab(kit, round(0.56, 0, 0, 64), 0.1, plated(kit, 1.4), { holes: [round(0.45, 0, 0, 48)], bevel: 0.015 }); o.rotation.x = -Math.PI / 2; o.position.y = 0.6; return o; })(),
    kit.instances(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 16), 'gold', Array.from({ length: 16 }, (_, i) => ({ p: [Math.cos((i / 16) * TAU) * 0.78, 0.65, Math.sin((i / 16) * TAU) * 0.78] }))),
  );
  const prober = kit.group(chuck, test, card);

  // 6: one die becomes a chip
  const cutWafer = kit.instances(new THREE.BoxGeometry(DIE[0] * 0.95, DIE[1] * 0.95, 0.03), kit.paint(0x7c95a4, { metalness: 0.8, roughness: 0.22 }), DIES.map(([dx, dy]) => ({ p: [dx, dy, 0] })));
  cutWafer.frustumCulled = false;
  const sheet = kit.group(cutWafer);
  sheet.rotation.x = -Math.PI / 2;
  const b = buildBoard(kit);
  b.all.rotation.x = -Math.PI / 2;
  b.all.scale.setScalar(1.75);
  b.all.position.y = -0.1;

  const M = new THREE.Matrix4();
  const hide = (mesh, i) => { M.makeScale(0.0001, 0.0001, 0.0001); mesh.setMatrixAt(i, M); };
  return {
    object: kit.group(grown, stage, optics, micro, pad, slurry, wiring, magnet, prober, sheet, b.all),
    camera: { pos: [-3, 3.6, 6.4], look: [0, 0.1, 0] },
    shots: [
      { pos: [-3.0, 3.3, 7.0], look: [0, 0.1, 0] },
      { pos: [-2.6, 3.4, 9.6], look: [0, 1.35, 0] },
      { pos: [-3.6, 3.7, 6.2], look: [0, 0.05, 0] },
      { pos: [-3.4, 5.4, 6.2], look: [0, 0.3, 0] },
      { pos: [-2.4, 4.0, 6.8], look: [0, 0.1, 0] },
      { pos: [-1.6, 4.2, 4.6], look: [0, 0, 0] },
    ],
    update({ t, step, p }) {
      grown.visible = step === 0;
      if (grown.visible) discs.forEach((d, i) => { const k = i ? ramp(p, i * 0.24 - 0.2, i * 0.24 + 0.08) : 1; d.position.y = d.userData.y + (1 - k) ** 2 * 3; d.visible = k > 0.001; });

      stage.visible = step === 1;
      optics.visible = step === 1;
      if (step === 1) {
        const done = 1 + p * DIES.length * 0.62;
        const at = Math.floor(done) - 1;
        const go = ramp(done - at - 1, 0.6, 1);
        stage.position.set(-lerp(DIES[at][0], DIES[at + 1][0], go), 0, lerp(DIES[at][1], DIES[at + 1][1], go)); // the wafer steps under a fixed beam
        DIES.forEach(([dx, dy], i) => { if (i < done) { M.makeTranslation(dx, dy, 0.042); lit.setMatrixAt(i, M); } else hide(lit, i); });
        lit.instanceMatrix.needsUpdate = true;
        euv.forEach((beam, i) => beam.intensity((0.75 + 0.06 * Math.sin(t * 5 + i)) * ramp(p, 0, 0.05)));
      }

      const tiny = step === 2 || step === 3;
      micro.visible = tiny;
      pad.visible = step === 2 && p > 0.5;
      slurry.visible = step === 2 && p > 0.3 && p < 0.72;
      if (tiny) {
        const melt = step === 2 ? ramp(p, 0.08, 0.32) : 1;
        const fill = step === 2 ? ramp(p, 0.36, 0.62) : 1;
        soft.visible = melt < 0.99;
        soft.scale.y = 1 - melt * 0.98;
        soft.position.y = 0.2 * melt * 0.98;
        inlay.forEach((m) => { m.visible = fill > 0.01; m.scale.y = Math.max(0.01, fill); m.position.y = 0.2 * (1 - fill); });
        const sweep = clamp((p - 0.6) / 0.38);
        pad.position.set(Math.sin(sweep * Math.PI * 2 - Math.PI / 2) * 1.1 + lerp(-2.4, 2.9, ramp(sweep, 0, 1)), 0.81 + (1 - ramp(p, 0.5, 0.62)) * 2, 0);
        pad.rotation.y = t * 3 + p * 14;
        if (slurry.visible) {
          for (let i = 0; i < 60; i++) {
            const f = (((t * 0.6 + p * 3 + i * 0.618) % 1) + 1) % 1;
            M.makeTranslation(((i * 0.7549) % 1 - 0.5) * 4, 0.75 + (1 - f) * 1.7, ((i * 0.5698) % 1 - 0.5) * 2.5);
            slurry.setMatrixAt(i, M);
          }
          slurry.instanceMatrix.needsUpdate = true;
        }
      }

      wiring.visible = step === 3;
      magnet.visible = step === 3 && p > 0.38;
      wiring.position.y = (1 - ramp(p, 0.02, 0.36)) ** 2 * 2.6;
      magnet.position.y = 1.02 + (1 - ramp(p, 0.4, 0.78)) ** 2 * 2.4;
      lines.visible = p > 0.8;

      prober.visible = step === 4;
      if (step === 4) {
        const n = p * DIES.length * 0.72;
        const i = Math.floor(n);
        const j = i + 1;
        const f = n - i;
        const go = ramp(f, 0.55, 1);
        card.position.set(lerp(DIES[i][0], DIES[j][0], go), 0.05 + Math.sin(go * Math.PI) * 0.12, -lerp(DIES[i][1], DIES[j][1], go));
        DIES.forEach(([dx, dy], k) => { if (k <= n - 0.3) { M.makeTranslation(dx, dy, 0.042); good.setMatrixAt(k, M); } else hide(good, k); });
        good.instanceMatrix.needsUpdate = true;
      }

      sheet.visible = step === 5 && p < 0.62;
      b.all.visible = step === 5;
      if (step === 5) {
        const apart = ramp(p, 0, 0.3);
        const away = ramp(p, 0.28, 0.58);
        const pick = DIES.findIndex(([dx, dy]) => dx === 0 && dy === 0);
        DIES.forEach(([dx, dy], i) => {
          if (i === pick) { hide(cutWafer, i); return; }
          M.makeTranslation(dx * (1 + apart * 0.22 + away * 1.6), dy * (1 + apart * 0.22 + away * 1.6), away * 0.6);
          const k = Math.max(0.0001, 1 - away);
          M.scale(new THREE.Vector3(k, k, k));
          cutWafer.setMatrixAt(i, M);
        });
        cutWafer.instanceMatrix.needsUpdate = true;
        sheet.position.y = 0.5;
        const down = ramp(p, 0.42, 0.68);
        b.board.position.z = (1 - ramp(p, 0.3, 0.56)) ** 2 * -2.2;
        b.board.visible = p > 0.3;
        b.pando.visible = p > 0.5;
        b.pando.position.z = 0.075 + (1 - ramp(p, 0.5, 0.74)) ** 2 * 1.4;
        b.qubits.position.set(lerp(0, -0.42, down), 0, lerp(0.36, 0.075, down));
        b.qubits.scale.setScalar(lerp(0.33, 1, ramp(p, 0.25, 0.6)));
        b.wires.visible = p > 0.76;
        const w = b.wires.geometry;
        w.setDrawRange(0, Math.floor((w.index.count * ramp(p, 0.76, 0.97)) / 3) * 3);
      }
    },
  };
}

/** An electron: a soft cloud with its spin as an arrow. A second, opposite arrow appears when the spin is entangled. */
function electron(kit) {
  const cloud = haze(kit, new THREE.SphereGeometry(1, 40, 24), mist(kit, 0x7fdcf2, 0.5, { hug: 1.4 }));
  const [blue, orange] = [new THREE.Color(ZERO), new THREE.Color(ONE)];
  const arrows = [0, 1].map(() => {
    const skin = kit.paint(ZERO, { emissive: 0.55, roughness: 0.3 });
    skin.transparent = true; // drawn after the clouds, so they never wash it out
    const shaft = kit.mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 20), skin);
    const tip = kit.mesh(new THREE.ConeGeometry(0.13, 0.28, 28), skin);
    const halo = kit.glow(ZERO, 0.8, 0.5);
    [shaft, tip].forEach((o) => { o.renderOrder = 5; o.castShadow = false; });
    return Object.assign(kit.group(shaft, tip, halo), { skin, shaft, tip, halo });
  });
  const g = kit.group(cloud, ...arrows);
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  /** theta from up, phi round the field, both 0 for a spin with one direction and 1 for an equal share of two. */
  g.spin = (theta, phi, both = 0) => arrows.forEach((a, i) => {
    dir.set(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)).multiplyScalar(i ? -1 : 1);
    a.quaternion.setFromUnitVectors(up, dir);
    a.visible = !i || both > 0.02;
    const back = i ? 0 : 0.42 * (1 - both); // one arrow runs right through, two meet in the middle
    const len = i ? 0.5 * both : 0.5;
    a.shaft.scale.y = Math.max(0.01, len + back);
    a.shaft.position.y = (len - back) / 2;
    a.tip.position.y = len + 0.08;
    a.tip.scale.setScalar(i ? both + 0.001 : 1);
    a.halo.position.y = len;
    a.skin.color.copy(blue).lerp(orange, (1 - dir.y) / 2);
    a.skin.emissive.copy(a.skin.color);
    a.halo.material.color.copy(a.skin.color);
  });
  g.shape = (sx, sy, sz) => cloud.scale.set(sx, sy, sz);
  return g;
}

export function buildCore(kit) {
  const { ramp, lerp, clamp } = kit;
  const XS = [-2.1, -1.1, 0, 1.1, 2.1]; // barrier, plunger, barrier, plunger, barrier
  const WIDE = [0.42, 0.62, 0.42, 0.62, 0.42];
  const V = [0, 0, 0, 0, 0];
  const height = (x) => XS.reduce((sum, c, i) => sum + V[i] * Math.exp(-(((x - c) / WIDE[i]) ** 2)), 0);

  // the landscape the gates shape, drawn as a glowing sheet with contour lines
  const land = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.9, 220, 60).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { v: { value: V }, xs: { value: XS }, ws: { value: WIDE } },
    vertexShader: `uniform float v[5];uniform float xs[5];uniform float ws[5];varying float h;varying vec2 q;varying vec3 e;varying vec3 vp;
      void main(){float wall=smoothstep(.45,1.35,abs(position.z));float y=0.;for(int i=0;i<5;i++){float d=(position.x-xs[i])/ws[i];y+=v[i]*exp(-d*d);}
      y=mix(y,.62,wall);h=y;q=position.xz;vec4 p=modelViewMatrix*vec4(position.x,y,position.z,1.);vp=p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying float h;varying vec2 q;varying vec3 vp;void main(){vec3 n=normalize(cross(dFdx(vp),dFdy(vp)));float rim=pow(1.-abs(dot(n,normalize(vp))),1.6);
      float f=h*9.;float w=fwidth(f)*1.1+.0001;float line=1.-smoothstep(0.,w,abs(fract(f-.5)-.5));
      vec3 deep=vec3(.02,.32,.42);vec3 high=vec3(.36,.78,.86);vec3 c=mix(deep,high,clamp(h*.75+.55,0.,1.));
      float edge=smoothstep(3.6,2.7,abs(q.x))*smoothstep(1.45,1.1,abs(q.y));gl_FragColor=vec4(c*(.42+.55*rim)+line*vec3(.3,.62,.68)*.55,(.55+.35*rim+.3*line)*edge);
      #include <colorspace_fragment>
    }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  }));
  land.frustumCulled = false;
  land.renderOrder = 1;

  const gates = XS.map((x, i) => {
    const m = kit.paint(i % 2 ? 0xf3cf8c : 0x86a9bb, { metalness: 0.7, roughness: 0.3, emissive: 0.05 });
    const o = kit.at(kit.box(i % 2 ? 0.5 : 0.26, 0.34, 1.9, m, 0.05), x, 1.7, -0.55);
    o.castShadow = false;
    return Object.assign(o, { m });
  });
  // cobalt either side of the row, and the centre gate that carries the microwave
  const bar = kit.at(kit.box(5.4, 0.13, 0.13, kit.paint(0xd4dbe2, { metalness: 0.8, roughness: 0.3, emissive: 0.05 }), 0.05), 0, 1.62, 0.78);
  const cobalt = kit.paint(COBALT, { metalness: 0.75, roughness: 0.34, emissive: 0.12 });
  const magnet = kit.group(kit.at(kit.box(4.6, 0.36, 0.8, cobalt, 0.05), 0, 2.5, -1.15), kit.at(kit.box(4.6, 0.36, 0.8, cobalt, 0.05), 0, 2.5, 1.15));
  const arcMat = kit.paint(0x8fdcff, { emissive: 0.5, opacity: 0.4 });
  const arcs = kit.cables([-1.65, -1.1, -0.55, 0, 0.55, 1.1, 1.65].map((x) => [[x, 2.4, -0.75], [x, 1.2, -0.7], [x, 0.25, 0], [x, 1.2, 0.7], [x, 2.4, 0.75]]), 0.011, arcMat, { seg: 40, sides: 6 });
  arcs.castShadow = false;
  const drive = kit.at(ripple(kit, 5.4, 0xbfeaff), 0, 1.62, 0.95);

  const spins = [electron(kit), electron(kit)];
  const lead = kit.instances(new THREE.SphereGeometry(0.05, 12, 8), kit.paint(0x9fe6f5, { emissive: 0.5 }), Array.from({ length: 26 }, () => ({ p: [0, 0, 0] })));
  lead.frustumCulled = false;

  // the sensor: a trickle of electrons through a nearby island, whose flow changes when a charge nearby moves
  const FLOW = 34;
  const flow = kit.instances(new THREE.SphereGeometry(0.045, 12, 8), kit.paint(0xffd98f, { emissive: 0.8 }), Array.from({ length: FLOW }, () => ({ p: [0, 0, 0] })));
  flow.frustumCulled = false;
  const SZ = -2.05;
  const channel = kit.group(...[-1, 1].map((s) => kit.at(haze(kit, new THREE.CapsuleGeometry(0.2, 1.7, 8, 24).rotateZ(Math.PI / 2), mist(kit, 0xffc56b, 0.26)), s * 1.72, 0.55, SZ)));
  const island = kit.at(haze(kit, new THREE.SphereGeometry(0.44, 32, 20), mist(kit, 0xffc56b, 0.5)), 0, 0.55, SZ);
  const bond = haze(kit, new THREE.CapsuleGeometry(0.26, 1.5, 12, 32).rotateZ(Math.PI / 2), mist(kit, 0x8f6bff, 0, { hug: 1.3 }));
  const M = new THREE.Matrix4();
  const wrap = (x) => ((x % 1) + 1) % 1;

  return {
    object: kit.group(land, ...gates, bar, magnet, arcs, drive, ...spins, lead, flow, channel, island, bond),
    camera: { pos: [-1.6, 3.2, 7.4], look: [0, 0.7, 0] },
    shots: [
      { pos: [-2.4, 3.0, 7.2], look: [0, 0.6, -0.2] },
      { pos: [-4.6, 2.5, 6.6], look: [-0.2, 1.1, 0] },
      { pos: [0.9, 2.7, 6.6], look: [0, 0.75, 0] },
      { pos: [2.2, 3.5, 7.4], look: [0, 0.55, -0.45] },
    ],
    update({ t, step, p }) {
      const [WALL, WELL] = [0.75, -0.62];
      const swap = step === 2 ? ramp(p, 0.12, 0.35) * (1 - ramp(p, 0.72, 0.9)) : 0;
      // readout is shown twice: first a pair that may share a dot, then a pair that may not
      const half = step === 3 ? (p < 0.5 ? 0 : 1) : 0;
      const q = step === 3 ? (p < 0.5 ? p * 2 : p * 2 - 1) : 0;
      const tilt = step === 3 ? ramp(q, 0.15, 0.4) * (1 - ramp(q, 0.86, 1)) : 0;

      const caught = step === 0 ? [ramp(p, 0.3, 0.46), ramp(p, 0.62, 0.86)] : [1, 1];
      V[0] = step === 0 ? lerp(WALL, 0.05, ramp(p, 0.18, 0.28)) + (WALL - 0.05) * ramp(p, 0.84, 0.94) : WALL;
      V[1] = step === 0 ? lerp(0.15, WELL, ramp(p, 0.05, 0.25)) : lerp(WELL, WELL * 0.55, tilt);
      V[2] = (step === 0 ? lerp(WALL, 0.05, ramp(p, 0.5, 0.6)) + (WALL - 0.05) * ramp(p, 0.8, 0.92) : WALL) * (1 - 0.86 * swap) * (1 - 0.72 * tilt);
      V[3] = step === 0 ? lerp(0.15, WELL, ramp(p, 0.48, 0.6)) : lerp(WELL, WELL * 1.55, tilt);
      V[4] = WALL;
      gates.forEach((g, i) => { g.m.emissiveIntensity = 0.05 + 0.5 * clamp((WALL - V[i]) / 1.6) * (i % 2 ? 1 : 0.8); });

      // where each electron sits, and which way its spin points
      const drivex = step === 1 ? ramp(p, 0.12, 0.2) * (1 - ramp(p, 0.82, 0.9)) : 0;
      const shake = drivex * 0.13 * Math.sin(t * 7 + p * 40);
      const hop = half === 0 ? ramp(q, 0.4, 0.62) * (1 - ramp(q, 0.84, 0.98)) : 0;
      const pos = [lerp(-3.4, XS[1], caught[0]), lerp(-3.4, XS[3], caught[1])];
      if (step === 0) pos[1] = p < 0.6 ? -3.4 : pos[1];
      pos[0] += swap * 0.42 + hop * (XS[3] - XS[1] - 0.42);
      pos[1] += -swap * 0.42 + hop * 0.2;
      const near = half === 1 && step === 3 ? tilt * 0.22 * (0.7 + 0.3 * Math.sin(t * 5)) : 0; // leans on the barrier but may not cross
      pos[0] += near;
      spins.forEach((e, i) => {
        e.visible = caught[i] > 0.01;
        e.position.set(pos[i], height(pos[i]) + 0.42, i ? 0 : shake);
        const stretch = 1 + swap * 0.5;
        const fit = hop > 0.5 ? 0.86 : 1;
        e.shape(0.5 * stretch * fit, 0.4 * fit, 0.46 * fit);
      });
      const turn = step === 1 ? ramp(p, 0.16, 0.86) : 0;
      const tied = step === 2 ? ramp(p, 0.34, 0.68) : 0;
      if (step === 0) { spins[0].spin(0.0, 0); spins[1].spin(0.0, 0); }
      if (step === 1) { spins[0].spin(Math.PI * turn, t * 1.6 + p * 14); spins[1].spin(0.0, 0); }
      if (step === 2) { spins[0].spin(0, 0, tied); spins[1].spin(Math.PI, 0, tied); }
      if (step === 3) { spins[0].spin(0, 0); spins[1].spin(half === 0 ? Math.PI : 0, 0); }
      bond.visible = tied > 0.01;
      bond.position.set(0, spins[0].position.y, 0);
      bond.material.uniforms.k.value = 0.42 * tied;
      bond.scale.set(1.1, 1 + 0.15 * Math.sin(t * 2), 1);

      magnet.visible = step === 1;
      arcs.visible = step === 1;
      arcMat.opacity = 0.42;
      drive.visible = drivex > 0.01;
      drive.u.on.value = drivex;
      drive.u.t.value = t + p * 5;
      drive.u.gain.value = 1.4;

      lead.visible = step === 0;
      if (lead.visible) {
        for (let i = 0; i < 26; i++) {
          M.makeTranslation(-3.55 + ((i * 0.618) % 1) * 0.95 + 0.04 * Math.sin(t * 2 + i), 0.12 + ((i * 0.357) % 1) * 0.3, (((i * 0.755) % 1) - 0.5) * 1.3 + 0.04 * Math.cos(t * 1.7 + i * 2));
          lead.setMatrixAt(i, M);
        }
        lead.instanceMatrix.needsUpdate = true;
      }

      // current through the sensor: it steps every time a charge arrives or moves next door
      const sensed = step === 0 || step === 3;
      flow.visible = sensed;
      channel.visible = sensed;
      island.visible = sensed;
      if (sensed) {
        const level = step === 0 ? 1 - 0.38 * ramp(p, 0.42, 0.46) - 0.4 * ramp(p, 0.82, 0.86) : 0.25 + 0.75 * hop;
        for (let i = 0; i < FLOW; i++) {
          const f = wrap(i * 0.618 + t * 0.22);
          const on = clamp(level * FLOW - ((i * 7) % FLOW));
          M.makeScale(on + 0.0001, on + 0.0001, on + 0.0001).setPosition((f - 0.5) * 5.4, 0.55 + 0.05 * Math.sin(i * 3 + t * 3), SZ + 0.06 * Math.sin(i * 5));
          flow.setMatrixAt(i, M);
        }
        flow.instanceMatrix.needsUpdate = true;
        island.material.uniforms.k.value = 0.25 + 0.55 * level;
      }
    },
  };
}
