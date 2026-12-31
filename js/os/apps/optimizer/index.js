// Optimizer: twelve drivers, two routes each. Anneal twelve qubits and watch the rush hour sort itself out.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { barChart, lineChart } from '../../../core/charts.js';
import { weather } from '../../../core/surface.js';
import { clamp, damp, el, lerp, ramp } from '../../../core/util.js';
import { rng } from '../../../quantum/sim.js';
import {
  Anneal, BRIDGES, CITIES, COLS, ROWS, allScores, coolOnce, foldPlans, lowestTwo, makeProblem, repeatsFor99,
} from './physics.js';

const SHOW_SECONDS = 6; // how long an anneal plays, however long it is in the simulation
const COPIES = 0.7; // cars drawn per street of a route, so one trip reads as a flow
const BEADS = 500; // each bead stands for 0.2% of the probability
const LAYER = 40; // beads in one layer of a stack
const GAP_POINTS = 33;
const SWEEPS = 20;
const TOP = 1.05; // spacing between streets
const ROW_Z = [-3, -1.95, -0.9, 0.9, 1.95, 3];
const X = (corner) => ((corner % COLS) - (COLS - 1) / 2) * TOP;
const Z = (corner) => ROW_Z[Math.floor(corner / COLS)];

const LOAD = [[0, 0x2b2f36], [1, 0x2c6f66], [2, 0x3f9b83], [3, 0x8aab62], [4, 0xd1a955], [5, 0xdb7d42], [7, 0xe2463b]]
  .map(([at, c]) => ({ at, c: new THREE.Color(c) }));
/** Colour of a street carrying `cars` cars. */
function loadColor(out, cars) {
  const n = Math.min(cars, 7);
  const i = Math.max(1, LOAD.findIndex((s) => s.at >= n));
  const [a, b] = [LOAD[i - 1], LOAD[i]];
  return out.copy(a.c).lerp(b.c, (n - a.at) / (b.at - a.at));
}

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const percent = (p) => (p > 0.9995 ? '100%' : p < 0.001 ? '<0.1%' : `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`);
const ordinal = (n) => `${n.toLocaleString('en-US')}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

/** Office blocks with a scatter of lit windows, worked out from position so no texture is needed. */
function officeMaterial(kit) {
  const m = kit.paint(0xdfe1df, { roughness: 0.62 });
  m.onBeforeCompile = (s) => {
    weather(s, m);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (instanceMatrix * vec4(position, 1.)).xyz; vFace = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (abs(vFace.y) < .5 && vAt.y > .1) {
          vec2 q = vec2(abs(vFace.x) > .5 ? vAt.z : vAt.x, vAt.y) * vec2(13., 10.);
          vec2 cell = floor(q);
          vec2 f = abs(fract(q) - .5);
          vec2 soft = fwidth(q);
          float pane = smoothstep(.42 + soft.x, .42 - soft.x, f.x) * smoothstep(.27 + soft.y, .27 - soft.y, f.y);
          float lit = step(.74, fract(sin(dot(cell, vec2(41.3, 289.1))) * 4375.5));
          diffuseColor.rgb *= 1. - .34 * pane;
          totalEmissiveRadiance += pane * lit * vec3(1., .74, .44) * .55;
        }`);
  };
  return m;
}

/** The fixed parts: two banks, the river, bridges, offices to the north, houses to the south, trees. */
function buildGround(kit) {
  const rand = rng(77);
  const g = new THREE.Group();
  const width = TOP * (COLS - 1) + 0.9;
  const bank = kit.paint(0x5b6067, { roughness: 0.8 });
  [-1, 1].forEach((s) => g.add(kit.at(kit.box(width, 0.3, 2.78, bank, 0.05), 0, -0.15, s * 2.02)));
  g.add(kit.at(kit.box(width - 0.06, 0.2, 1.6, kit.paint(0x2c5c6b, { roughness: 0.14, metalness: 0.4 }), 0.02), 0, -0.24, 0));
  const deck = kit.paint(0xb9bcbe, { roughness: 0.7 });
  const arches = [];
  BRIDGES.forEach((c) => {
    g.add(kit.at(kit.box(0.42, 0.09, 1.42, deck, 0.02), X(c), -0.05, 0));
    [-0.21, 0.21].forEach((dx) => arches.push([-0.68, -0.34, 0, 0.34, 0.68].map((z) => [X(c) + dx, 0.24 * (1 - (z / 0.68) ** 2), z])));
  });
  g.add(kit.cables(arches, 0.016, 'white', { seg: 16 }));

  const offices = [];
  const houses = [];
  const roofs = [];
  const trees = [];
  const tree = (x, z) => trees.push({ p: [x, 0.08 + 0.03 * rand(), z], s: [0.07 + 0.03 * rand(), 0.1 + 0.05 * rand(), 0.07 + 0.03 * rand()], r: [0, rand() * 3, 0], c: rand() > 0.5 ? 0x5d7a63 : 0x6d8a68 });
  for (let c = 0; c < COLS - 1; c++) {
    [0, 1, 3, 4].forEach((row) => {
      const cx = X(c) + TOP / 2;
      const cz = (ROW_Z[row] + ROW_Z[row + 1]) / 2;
      const north = row < 3;
      if (rand() < 0.13) { // a park
        for (let k = 0; k < 11; k++) tree(cx + (rand() - 0.5) * 0.62, cz + (rand() - 0.5) * 0.62);
        return;
      }
      if (north) {
        const tall = Math.exp(-((c - 3.2) ** 2) / 5);
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([i, k]) => {
          const h = 0.16 + rand() * 0.3 + tall * rand() * (row === 0 ? 1.05 : 0.6);
          const w = 0.24 + rand() * 0.07;
          offices.push({ p: [cx + i * 0.17, h / 2, cz + k * 0.17], s: [w, h, w] });
          if (h > 0.62) offices.push({ p: [cx + i * 0.17, h + 0.06, cz + k * 0.17], s: [w * 0.55, 0.12, w * 0.55] });
        });
      } else {
        for (let i = -1; i <= 1; i++) {
          [-1, 1].forEach((k) => {
            if (rand() < 0.14) { tree(cx + i * 0.23, cz + k * 0.2); return; }
            const [w, d, h] = [0.15 + rand() * 0.03, 0.17 + rand() * 0.04, 0.1 + rand() * 0.05];
            const p = [cx + i * 0.23, 0, cz + k * 0.19];
            houses.push({ p: [p[0], h / 2, p[2]], s: [w, h, d] });
            roofs.push({ p: [p[0], h, p[2]], s: [w * 1.1, 0.075, d * 1.06], c: rand() > 0.55 ? 0xb9715a : 0x8d6a5c });
          });
          tree(cx + i * 0.23 + 0.11, cz);
        }
      }
    });
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const roof = new THREE.CylinderGeometry(0.577, 0.577, 1, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 0.29, 0).scale(1, 1 / 0.866, 1);
  const plain = kit.paint(0xffffff, { roughness: 0.75 });
  g.add(
    kit.instances(unit, officeMaterial(kit), offices),
    kit.instances(unit, kit.paint(0xe9e6df, { roughness: 0.75 }), houses),
    kit.instances(roof, plain, roofs),
    kit.instances(new THREE.IcosahedronGeometry(1, 1), plain, trees),
  );

  const strips = [];
  for (let z = 0; z < ROWS; z++) strips.push({ p: [0, 0.004, ROW_Z[z]], s: [TOP * (COLS - 1) + 0.3, 1, 0.3] });
  for (let c = 0; c < COLS; c++) [-1, 1].forEach((s) => strips.push({ p: [X(c), 0.004, s * 1.95], s: [0.3, 1, 2.4] }));
  BRIDGES.forEach((c) => strips.push({ p: [X(c), 0.004, 0], s: [0.3, 1, 1.9] }));
  const asphalt = kit.instances(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), kit.paint(0x25282d, { roughness: 0.85 }), strips);
  asphalt.castShadow = false;
  g.add(asphalt);
  return g;
}

/** Streets that light up with their load, and cars that crawl where it is busy. */
function buildTraffic(kit) {
  const group = new THREE.Group();
  const color = new THREE.Color();
  const dummy = new THREE.Object3D();
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const soft = kit.texture(4, 64, (g, w, h) => {
    const r = g.createLinearGradient(0, 0, 0, h);
    [[0, 0], [0.3, 0.2], [0.5, 0.75], [0.7, 0.2], [1, 0]].forEach(([k, a]) => r.addColorStop(k, `rgba(255,255,255,${a})`));
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });
  const layer = (material, count, order) => {
    const m = new THREE.InstancedMesh(flat, material, count);
    m.setColorAt(0, color);
    m.frustumCulled = false;
    m.renderOrder = order;
    group.add(m);
    return m;
  };
  const ribbon = layer(new THREE.MeshBasicMaterial(), 90, 0);
  const halo = layer(new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 90, 1);
  const guide = [0x5b8cff, 0xe8663d].map((c) => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), kit.paint(c, { emissive: 1.1 }), 20);
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    return m;
  });

  const body = kit.mergeGeometries([
    new THREE.BoxGeometry(0.21, 0.05, 0.1).translate(0, 0.04, 0),
    new THREE.BoxGeometry(0.11, 0.04, 0.084).translate(-0.014, 0.083, 0),
  ]);
  const cars = new THREE.InstancedMesh(body, kit.paint(0xffffff, { roughness: 0.35, emissive: 0.32 }), 24 * 12);
  cars.castShadow = true;
  cars.frustumCulled = false;
  group.add(cars);

  let net = null;
  let ends = [];
  let fleet = [];
  const lay = (m, i, [ax, az], [bx, bz], w, y, side = 0) => {
    const [dx, dz] = [bx - ax, bz - az];
    const len = Math.hypot(dx, dz);
    dummy.position.set((ax + bx) / 2 - (dz / len) * side, y, (az + bz) / 2 + (dx / len) * side);
    dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
    dummy.scale.set(len + w, 1, w);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
  };
  const point = (route, u) => { // position along a route, u in streets
    const k = clamp(u, 0, route.points.length - 1.0001);
    const i = Math.floor(k);
    return [lerp(route.points[i][0], route.points[i + 1][0], k - i), lerp(route.points[i][1], route.points[i + 1][1], k - i)];
  };

  return {
    group,
    load(problem) {
      net = problem.net;
      const spot = (c) => [X(c), Z(c)];
      ends = net.streets.map(({ a, b }) => [spot(a), spot(b)]);
      ends.forEach(([a, b], i) => lay(halo, i, a, b, 0.6, 0.016));
      [ribbon, halo].forEach((m) => { m.count = net.streets.length; m.instanceMatrix.needsUpdate = true; });
      const rand = rng(5);
      fleet = [];
      problem.city.trips.forEach(({ routes }, driver) => routes.forEach((path, choice) => {
        const route = { driver, choice, points: path.map(spot), streets: net.use[driver][choice] };
        const count = Math.min(12, Math.max(3, Math.round(route.streets.length * COPIES)));
        for (let k = 0; k < count; k++) fleet.push({ route, u: ((k + rand() * 0.5) / count) * route.streets.length, tint: 0.82 + 0.18 * rand() });
      }));
      cars.count = fleet.length;
    },
    /** Show one driver's two routes, or none with −1. */
    point(problem, driver) {
      guide.forEach((m, choice) => {
        const path = driver < 0 ? [] : problem.city.trips[driver].routes[choice].map((c) => [X(c), Z(c)]);
        m.count = Math.max(0, path.length - 1);
        for (let i = 0; i < m.count; i++) {
          lay(m, i, path[i], path[i + 1], 0.05, 0.13, choice ? 0.055 : -0.055);
          dummy.scale.y = 0.03;
          dummy.updateMatrix();
          m.setMatrixAt(i, dummy.matrix);
        }
        m.instanceMatrix.needsUpdate = true;
      });
    },
    /** chance[i] = probability that driver i takes the second route; loads = expected cars per street. */
    update(dt, chance, loads) {
      loads.forEach((cars_, i) => {
        lay(ribbon, i, ends[i][0], ends[i][1], 0.05 + 0.024 * Math.min(cars_, 8), 0.012 + 0.0004 * cars_);
        ribbon.setColorAt(i, loadColor(color, cars_));
        halo.setColorAt(i, color.multiplyScalar(0.05 * Math.max(0, Math.min(cars_, 7) - 1)));
      });
      ribbon.instanceMatrix.needsUpdate = true;
      ribbon.instanceColor.needsUpdate = true;
      halo.instanceColor.needsUpdate = true;
      fleet.forEach((car, i) => {
        const { route } = car;
        const length = route.streets.length;
        const here = loads[route.streets[clamp(Math.floor(car.u), 0, length - 1)]];
        car.u += dt * (1.9 / (0.55 + 0.42 * here));
        if (car.u >= length) car.u -= length;
        const p = point(route, car.u - 0.1);
        const q = point(route, car.u + 0.1);
        const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
        const len = Math.hypot(dx, dz) || 1;
        const share = route.choice ? chance[route.driver] : 1 - chance[route.driver];
        const size = Math.min(1, share * 1.5) ** 0.6 * ramp(car.u, 0, 0.35) * ramp(length - car.u, 0, 0.35);
        dummy.position.set((p[0] + q[0]) / 2 - (dz / len) * 0.065, 0.014, (p[1] + q[1]) / 2 + (dx / len) * 0.065);
        dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
        dummy.scale.setScalar(Math.max(0.001, size));
        dummy.updateMatrix();
        cars.setMatrixAt(i, dummy.matrix);
        cars.setColorAt(i, color.setScalar(car.tint * lerp(0.45, 1, ramp(share, 0.3, 1))));
      });
      cars.instanceMatrix.needsUpdate = true;
      cars.instanceColor.needsUpdate = true;
    },
  };
}

/** All 4,096 plans as terrain. Height is congestion; beads of probability gather in the valleys. */
function buildLandscape(kit) {
  const group = new THREE.Group();
  const size = 64;
  const [w, d] = [8.8, 6.6];
  const geo = new THREE.PlaneGeometry(w, d, size - 1, size - 1).rotateX(-Math.PI / 2);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(size * size * 3), 3));
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.1 }));
  land.receiveShadow = true;
  const shine = geo.clone();
  const glow = new THREE.Mesh(shine, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.y = 0.012;
  const beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.042, 1), kit.paint(0xd8ecff, { roughness: 0.2, emissive: 0.75 }), BEADS);
  beads.frustumCulled = false;
  beads.castShadow = true;
  const here = kit.group(kit.rod([0, 0, 0], [0, 0.7, 0], 0.014, 'white'), kit.at(kit.sphere(0.055, kit.paint(0xf4f5f2, { emissive: 0.6 }), 20), 0, 0.72, 0));
  const flag = kit.group(kit.rod([0, 0, 0], [0, 0.95, 0], 0.014, 'white'), kit.at(kit.sphere(0.055, kit.paint(0x35b58f, { emissive: 0.7 }), 20), 0, 0.98, 0));
  group.add(land, glow, beads, flag, here);

  const low = new THREE.Color(0x123247);
  const high = new THREE.Color(0x9aa5ae);
  const c = new THREE.Color();
  const dummy = new THREE.Object3D();
  const cellOf = new Int32Array(BEADS).fill(-1);
  const at = Array.from({ length: BEADS }, () => new THREE.Vector3());
  const goal = Array.from({ length: BEADS }, () => new THREE.Vector3());
  let fold = null;
  let height = null;
  let order = null;
  const ground = (x, z) => { // terrain height anywhere, so beads can travel over ridges
    const i = clamp((x / w + 0.5) * (size - 1), 0, size - 1.001);
    const k = clamp((z / d + 0.5) * (size - 1), 0, size - 1.001);
    const [a, b] = [Math.floor(i), Math.floor(k)];
    const row = (j) => lerp(height[j * size + a], height[j * size + a + 1], i - a);
    return lerp(row(b), row(b + 1), k - b);
  };
  const spot = (cell, out) => out.set((((cell % size) / (size - 1)) - 0.5) * w, height[cell], ((Math.floor(cell / size) / (size - 1)) - 0.5) * d);

  return {
    group,
    load(problem) {
      fold = foldPlans(problem);
      const [min, max] = [problem.scores[problem.best], problem.scores[problem.ranking[problem.ranking.length - 1]]];
      height = Float32Array.from(fold.plans, (plan) => 2 * ((problem.scores[plan] - min) / (max - min)) ** 0.9);
      [geo, shine].forEach((g) => {
        height.forEach((h, i) => g.attributes.position.setY(i, h));
        g.attributes.position.needsUpdate = true;
        g.computeVertexNormals();
      });
      height.forEach((h, i) => { c.copy(low).lerp(high, ramp(h, 0, 1.7)); geo.attributes.color.setXYZ(i, c.r, c.g, c.b); });
      geo.attributes.color.needsUpdate = true;
      const rand = rng(31); // a fixed shuffle spreads the beads evenly when every plan is equally likely
      order = Array.from({ length: size * size }, (_, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
      cellOf.fill(-1);
      spot(fold.plans.indexOf(problem.best), flag.position);
    },
    /** Move the white pin to the plan now on the streets. */
    pin(plan) { spot(fold.plans.indexOf(plan), here.position); },
    /** Share the beads out in proportion to probability, moving as few as possible and each to the nearest free place. */
    share(p, jump) {
      const want = new Int16Array(size * size);
      let sum = 0.5;
      let given = 0;
      order.forEach((cell) => {
        sum += p[fold.plans[cell]] * BEADS;
        const n = Math.min(BEADS, Math.floor(sum)) - given;
        want[cell] = n;
        given += n;
      });
      const spare = [];
      cellOf.forEach((cell, i) => { if (cell >= 0 && want[cell] > 0) want[cell] -= 1; else spare.push(i); });
      const open = [];
      want.forEach((n, cell) => { for (let k = 0; k < n; k++) open.push(cell); });
      spare.forEach((i) => {
        let best = 0;
        let near = Infinity;
        if (cellOf[i] >= 0) {
          open.forEach((cell, k) => {
            const far = ((cell % size) - (cellOf[i] % size)) ** 2 + ((cell - cellOf[i]) / size) ** 2;
            if (far < near) { near = far; best = k; }
          });
        }
        if (open.length) { [cellOf[i]] = open.splice(best, 1); }
      });
      const stack = new Map();
      cellOf.forEach((cell, i) => { // beads in one place stack into a tapering tower, so its height shows the odds
        const k = stack.get(cell) || 0;
        stack.set(cell, k + 1);
        spot(Math.max(0, cell), goal[i]);
        const layer = Math.floor(k / LAYER);
        const r = 0.034 * Math.sqrt(k % LAYER) * (1 - layer * 0.045);
        const a = k * 2.39996;
        goal[i].x += r * Math.cos(a);
        goal[i].z += r * Math.sin(a);
        goal[i].y += 0.035 + 0.066 * layer;
        if (jump) at[i].copy(goal[i]);
      });
      const top = Math.max(...p);
      for (let i = 0; i < size * size; i++) {
        const k = Math.sqrt(p[fold.plans[i]] / top) * ramp(top * 4096, 1.2, 12) * 0.8;
        shine.attributes.color.setXYZ(i, 0.36 * k, 0.55 * k, k);
      }
      shine.attributes.color.needsUpdate = true;
    },
    update(dt) {
      at.forEach((p, i) => {
        p.lerp(goal[i], 1 - Math.exp(-6 * dt));
        const away = Math.hypot(goal[i].x - p.x, goal[i].z - p.z);
        p.y = lerp(goal[i].y, Math.max(p.y, ground(p.x, p.z) + 0.035), ramp(away, 0.02, 0.25)); // roll over ridges
        dummy.position.copy(p);
        dummy.updateMatrix();
        beads.setMatrixAt(i, dummy.matrix);
      });
      beads.instanceMatrix.needsUpdate = true;
    },
  };
}

function truth() {
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'Computed exactly, in this page: the joint state of 12 qubits, 4,096 numbers, evolves by the Schrödinger equation while a mixing field fades out and the congestion scores fade in. The gap, the chances and the final reading all come from the same equation. In one unit of anneal time, the strongest term in the score turns a phase by one radian.'),
    el('p', {}, 'Simplified: the city is invented and the score, cars squared times a weight for each street, is a stand-in for real travel time. Cars repeat their trip so you can see a flow. Real annealers are warm and noisy, and often need several linked qubits for each driver. The landscape folds twelve choices onto a flat sheet: neighbouring points differ by one driver.'),
    el('p', {}, 'It echoes a ', link('https://www.frontiersin.org/journals/ict/articles/10.3389/fict.2017.00029/full', '2017 study by Volkswagen and D-Wave'), ' that spread 418 Beijing taxis over three candidate routes each, using a D-Wave 2X together with ordinary software. In 2019 a ', link('https://arxiv.org/abs/2006.14162', 'pilot in Lisbon'), ' used a D-Wave processor to route buses live.'),
    el('p', {}, 'Does it beat ordinary computers? Not clearly. A careful ', link('https://arxiv.org/abs/1401.2910', '2014 test'), ' of a D-Wave machine on random puzzles found no evidence of a speed-up overall, and unclear results on some subsets. A ', link('https://arxiv.org/abs/2401.07184', '2025 paper'), ' reports better scaling on one family of magnetic puzzles, and a ', link('https://arxiv.org/abs/2510.06337', '2026 paper'), ' disputes it. We found no test that shows a clear practical advantage over the best ordinary methods on problems like this one.'),
  );
}

export function mount(root, os) {
  const kit = createKit('dark');
  const traffic = buildTraffic(kit);
  const landscape = buildLandscape(kit);
  const city = new THREE.Group();
  city.add(buildGround(kit), traffic.group);
  const world = new THREE.Group();
  world.add(city, landscape.group);

  let which = 0;
  let problem = null;
  let anneal = null;
  let phase = 'rest'; // or 'running'
  let ended = false; // true once an anneal of this city has been read out
  let plan = 0;
  let carry = 0; // fraction of a simulation step left over from the last frame
  let mode = 'city';
  let blend = 0; // 0 city, 1 landscape
  let run = 0;
  let settling = 0;
  let alive = true;
  let active = true;
  let touched = false;
  let tick = 0;
  let checking = 0; // milliseconds your device took to score every plan
  const chance = new Float64Array(12).fill(0.5); // what the picture shows, easing towards the state
  let goalChance = new Float64Array(12).fill(0.5);
  let loads = new Float64Array(0);
  let gaps = [];
  const rand = rng(Math.floor(performance.now() * 1000));

  // Stage
  const canvas = el('canvas', { 'aria-label': 'A small city. Streets are coloured by how many cars use them. Drag to turn it.' });
  const title = el('h2', {}, 'Untangle the rush hour');
  const caption = el('p.soft', { 'aria-live': 'polite' });
  const cityKey = el('div.op-key', {}, el('span', {}, 'Cars on a street'), el('i', { 'aria-hidden': 'true' }), el('span', {}, '0 to 7 or more'));
  const landKey = el('div.op-key', {}, el('span', {}, 'Height is congestion, beads are probability. Green pin: best plan. White pin: plan in use.'));
  const stage = el('div.app-stage.op-stage', {}, canvas, el('div.app-over', {}, title, caption), cityKey, landKey);

  // One chip per driver: a qubit filled blue for the first route and orange for the second
  const chips = Array.from({ length: 12 }, (_, i) => {
    const fill = el('i');
    const b = el('button', { type: 'button', onclick: () => flip(i) }, el('span', { 'aria-hidden': 'true' }, fill), String(i + 1));
    const show = () => { traffic.point(problem, i); view.invalidate(); };
    const hide = () => { traffic.point(problem, -1); view.invalidate(); };
    b.addEventListener('pointerenter', show);
    b.addEventListener('focus', show);
    b.addEventListener('pointerleave', hide);
    b.addEventListener('blur', hide);
    return { b, fill };
  });
  const chipNote = el('p.small.soft');
  const gapHost = el('div');
  const gapChart = lineChart(gapHost, { label: 'Energy gap between the best plan and the next one during the anneal', min: 0, height: 118, yLabel: 'Energy gap to the next state' });
  const strip = el(
    'div.op-strip', {},
    el('div.op-chips', { role: 'group', 'aria-label': 'Drivers. Point at one to see both routes.' }, chips.map((c) => c.b)),
    chipNote,
    gapHost,
    el('div.op-ends.small.soft', {}, el('span', {}, 'Start: fully quantum'), el('span', {}, 'End: only congestion counts')),
  );

  // Controls
  const seg = el('div.seg', { role: 'group', 'aria-label': 'View' }, [['city', 'City'], ['land', 'All 4,096 plans']].map(([k, name]) => el('button', { type: 'button', 'data-view': k, onclick: () => look(k) }, name)));
  const time = el('input', { type: 'range', min: 0, max: 2.6, step: 0.02, value: 2.1, id: 'op-time' });
  const timeOut = el('output', { for: 'op-time' });
  const timeNote = el('span.small.soft');
  const go = el('button.btn.primary', { type: 'button', onclick: () => start() }, 'Anneal');
  const fresh = el('button.btn', { type: 'button', onclick: () => { which = (which + 1) % CITIES.length; loadCity(); } }, 'New city');
  const stat = (label) => { const b = el('b', {}, '–'); const s = el('span', {}, label); return { node: el('div.stat', {}, b, s), b, s }; };
  const score = stat('Congestion score');
  const best = stat('Best possible');
  const luck = stat('Chance of reading the best plan');
  const narrow = stat('Smallest gap');
  const landHost = el('div');
  const landChart = barChart(landHost, { label: 'Chance of each plan, best first', unit: '%', max: 100, color: 'var(--c1)', height: 140, xLabel: 'Plans in order, best first' });
  const cells = Array.from({ length: 3 }, () => el('b'));
  const [quantumRow, coolRow, checkRow] = cells;
  const coolNote = el('p.small.soft');
  const side = el(
    'div.app-side', {},
    seg,
    el('div.field', {}, el('label', { for: 'op-time' }, 'Anneal time'), timeOut, time, timeNote),
    el('div.btn-row', {}, go, fresh),
    el('div.stats', {}, score.node, best.node, luck.node, narrow.node),
    el('div.op-block', {}, el('h3', {}, 'Where the anneal lands'), landHost),
    el(
      'div.op-block', {}, el('h3', {}, 'Against ordinary methods'),
      el('div.op-rows', {}, el('div', {}, 'This anneal', quantumRow), el('div', {}, 'Simulated annealing', coolRow), el('div', {}, 'Checking every plan', checkRow)),
      coolNote,
    ),
    truth(),
  );
  root.append(el('div.app-layout', {}, el('div.op-main', {}, stage, strip), side));

  const view = mountView(canvas, {
    tone: 'dark', fov: 28, position: [0, 10.6, 12.4], target: [0, 0.55, 0], fit: 1.66, drag: true, shadows: true, exposure: 1.1, dprCap: 1.75,
    update: ({ t, dt }) => {
      world.rotation.y = -0.2 + 0.1 * Math.sin(t * 0.13);
      if (phase === 'running') advance(dt);
      for (let i = 0; i < 12; i++) chance[i] = dt ? damp(chance[i], goalChance[i], phase === 'rest' ? 3 : 9, dt) : goalChance[i];
      blend = dt ? damp(blend, mode === 'land' ? 1 : 0, 6, dt) : Number(mode === 'land');
      city.visible = blend < 0.98;
      landscape.group.visible = blend > 0.02;
      city.position.y = -6 * blend * blend;
      city.scale.setScalar(lerp(1, 0.86, blend));
      landscape.group.scale.set(0.9, 0.9 * Math.max(0.001, blend), 0.9);
      landscape.group.position.y = lerp(-1.4, -0.35, blend);
      landscape.group.rotation.x = 0.2;
      if (city.visible) {
        spreadLoads();
        traffic.update(dt, chance, loads);
      }
      if (landscape.group.visible) landscape.update(dt || 1);
    },
  });
  Object.assign(view.key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  view.key.shadow.camera.updateProjectionMatrix();
  view.key.intensity = 2.1;
  view.key.color.set(0xfff0dc);
  view.root.add(world);

  const annealTime = () => 10 ** Number(time.value);

  function spreadLoads() {
    loads.fill(0);
    problem.net.use.forEach((routes, i) => routes.forEach((streets, choice) => {
      const share = choice ? chance[i] : 1 - chance[i];
      streets.forEach((e) => { loads[e] += share; });
    }));
  }

  function showChips() {
    chips.forEach(({ b, fill }, i) => {
      const p = goalChance[i];
      fill.style.height = `${(p * 100).toFixed(1)}%`;
      const said = p < 0.02 ? 'first route' : p > 0.98 ? 'second route' : `${Math.round(p * 100)}% on the second route`;
      b.setAttribute('aria-label', `Driver ${i + 1}: ${said}`);
      b.setAttribute('aria-disabled', String(phase === 'running'));
    });
  }

  /** Show the plan on the streets, or averages over the quantum state while an anneal runs. */
  function showState() {
    const { scores } = problem;
    if (phase === 'rest') {
      goalChance = Float64Array.from({ length: 12 }, (_, i) => (plan >> i) & 1);
      score.b.textContent = scores[plan].toFixed(1);
      score.s.textContent = 'Congestion score now';
    } else {
      const p = anneal.state.probabilities();
      goalChance = Float64Array.from({ length: 12 }, (_, i) => anneal.state.prob1(i));
      score.b.textContent = p.reduce((s, x, i) => s + x * scores[i], 0).toFixed(1);
      score.s.textContent = 'Average congestion score';
    }
    luck.b.textContent = anneal ? percent(anneal.success) : '–';
    showChips();
  }

  function showLanding() {
    const p = anneal.state.probabilities();
    const top = problem.ranking.slice(0, 8);
    const rest = 1 - top.reduce((s, i) => s + p[i], 0);
    landChart.set([
      ...top.map((i, k) => ({ label: String(k + 1), value: p[i] * 100, color: k ? 'var(--c1)' : 'var(--c3)', note: `Congestion score ${problem.scores[i].toFixed(1)}` })),
      { label: 'Rest', value: rest * 100, color: '#6d727c', note: 'All other plans together' },
    ]);
    const odds = anneal.success;
    const tries = Math.ceil(repeatsFor99(odds));
    quantumRow.textContent = `${percent(odds)} per try`;
    coolNote.textContent = `${tries < 1e4 ? `At this length you would repeat the anneal about ${tries.toLocaleString('en-US')} ${tries === 1 ? 'time' : 'times'} to be 99% sure of the best plan. ` : ''}The simulated annealing here is an ordinary program that tries random switches while it cools, ${SWEEPS} rounds per try. Checking every plan always works at this size and is over before you blink. It stops working as drivers are added: each one doubles the number of plans. Annealing, quantum or simulated, trades certainty for reach.`;
  }

  function showGap() {
    if (gaps.length < 2) return;
    const low = gaps.reduce((b, p) => (p[1] < b[1] ? p : b));
    gapChart.set([{ name: 'Gap', color: 'var(--c1)', points: gaps }], { mark: anneal ? anneal.s : 0 });
    narrow.b.textContent = low[1].toFixed(2);
    narrow.s.textContent = `Smallest gap, ${Math.round(low[0] * 100)}% of the way through`;
  }

  function showTime() {
    const T = annealTime();
    timeOut.textContent = T < 10 ? T.toFixed(1) : Math.round(T);
    timeNote.textContent = T < 6 ? 'Rushed: the state has no time to follow, so it lands almost anywhere.'
      : T < 60 ? 'Quick: it often gets stuck in a second-best valley.'
        : 'Patient: the state can follow the lowest valley most of the way down.';
  }

  function say(text) { if (caption.textContent !== text) caption.textContent = text; }

  const invite = 'Every driver has one route now. Press a driver to switch them and see if you can do better.';

  function start() {
    if (phase === 'running') { // stop: put the last plan back
      anneal = null;
      rest();
      return;
    }
    phase = 'running';
    anneal = new Anneal(problem, annealTime());
    carry = 0;
    view.essential = true;
    go.textContent = 'Stop';
    say('First, every driver takes both routes at once. Then the mixing fades, congestion starts to count, and drivers commit.');
    chipNote.textContent = 'One qubit per driver. Blue is the first route, orange the second. Point at a driver to see both.';
    showState();
    landscape.share(anneal.state.probabilities());
    view.invalidate();
  }

  /** Settle on the current plan, and let the picture ease into it before ambient motion may pause again. */
  function rest() {
    phase = 'rest';
    go.textContent = ended ? 'Anneal again' : 'Anneal';
    chipNote.textContent = invite;
    landscape.pin(plan);
    showState();
    showGap();
    view.essential = true;
    view.invalidate();
    settling += 1;
    const mine = settling;
    wait(2600).then(() => { if (alive && mine === settling && phase === 'rest') view.essential = false; });
  }

  function advance(dt) {
    carry += (dt * anneal.steps) / SHOW_SECONDS;
    const until = performance.now() + 12;
    while (carry >= 1 && !anneal.finished && performance.now() < until) { anneal.step(1); carry -= 1; }
    carry = Math.min(carry, 30);
    tick += 1;
    if (tick % 3 === 0 || anneal.finished) {
      showState();
      showGap();
      if (mode === 'land' || anneal.finished) landscape.share(anneal.state.probabilities());
      if (tick % 9 === 0 || anneal.finished) showLanding();
    }
    if (anneal.finished) readOut();
  }

  /** Measure all twelve qubits: one plan comes out, with the probability the anneal gave it. */
  function readOut() {
    [[plan]] = anneal.state.sample(1, rand);
    ended = true;
    const place = problem.ranking.indexOf(plan) + 1;
    say(place === 1
      ? 'Read out: the best of all 4,096 plans. No other choice of routes scores lower.'
      : `Read out: the ${ordinal(place)} best of 4,096 plans. ${anneal.success < 0.6 ? 'The anneal was too fast for this city and slipped out of the lowest valley.' : 'An unlucky reading. The best plan was the likeliest, not the only one possible.'}`);
    rest();
    os.log(`Optimizer: anneal of length ${timeOut.textContent} read plan ${place} of 4,096`);
  }

  function flip(i) {
    if (phase === 'running') return;
    plan ^= 1 << i;
    const place = problem.ranking.indexOf(plan) + 1;
    say(place === 1 ? 'That is the best of all 4,096 plans.' : `Your plan is the ${ordinal(place)} best of 4,096.`);
    rest();
  }

  function look(next) {
    mode = next;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === mode));
    title.textContent = mode === 'land' ? 'Every plan at once' : 'Untangle the rush hour';
    cityKey.hidden = mode === 'land';
    landKey.hidden = mode !== 'land';
        view.invalidate();
  }

  /** Track the gap along the schedule: rough outline first, then the detail, a point or two per frame. */
  async function traceGap(mine) {
    gaps = [];
    const seen = new Set();
    for (let stride = GAP_POINTS - 1; stride >= 1; stride /= 2) {
      for (let i = 0; i < GAP_POINTS; i += stride) {
        if (seen.has(i)) continue;
        seen.add(i);
        const s = i / (GAP_POINTS - 1);
        const [a, b] = lowestTwo(problem, Math.max(1e-6, s));
        gaps.push([s, b - a]);
        gaps.sort((p, q) => p[0] - q[0]);
        if (phase !== 'running') showGap();
        await wait(20);
        while (!active && alive) await wait(300);
        if (!alive || mine !== run) return;
      }
    }
  }

  function coolMany() {
    const r = rng(9);
    let hits = 0;
    for (let k = 0; k < 400; k++) if (coolOnce(problem, SWEEPS, r) === problem.best) hits += 1;
    coolRow.textContent = `${percent(hits / 400)} per try`;
  }

  function loadCity() {
    run += 1;
    problem = makeProblem(CITIES[which]);
    const before = performance.now();
    allScores(problem.ising);
    checking = performance.now() - before;
    checkRow.textContent = `100%, in ${checking < 1 ? 'under 1' : Math.round(checking)} ms`;
    loads = new Float64Array(problem.net.streets.length);
    traffic.load(problem);
    landscape.load(problem);
    best.b.textContent = problem.scores[problem.best].toFixed(1);
    gaps = [];
    anneal = null;
    ended = false;
    plan = problem.ranking[problem.ranking.length - 1];
    say('Twelve drivers, two possible routes each. This is the worst of the 4,096 plans: too many cars on too few streets.');
    const only = new Float64Array(4096);
    only[plan] = 1;
    landscape.share(only, true);
    landChart.set([]);
    quantumRow.textContent = '–';
    coolNote.textContent = '';
    rest();
    coolMany();
    traceGap(run);
  }

  time.addEventListener('input', showTime);
  ['pointerdown', 'keydown'].forEach((k) => root.addEventListener(k, () => { touched = true; }, true));

  loadCity();
  look('city');
  showTime();
  if (!motion.paused) wait(2600).then(() => { if (alive && active && !touched) start(); });

  return {
    setActive(on) { active = on; view.setActive(on); },
    destroy() {
      alive = false;
      run += 1;
      view.destroy();
    },
  };
}
