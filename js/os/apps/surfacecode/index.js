// Error Correction: a rotated surface code as a tiled board. Flips strike, checks light up, a matching decoder draws
// the fix, and the stored qubit is saved or lost.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { weather } from '../../../core/surface.js';
import { clamp, damp, el, ramp } from '../../../core/util.js';
import { Estimator, correct, crossing, makeCode, matchingGraph, strike } from './physics.js';

const SIZES = [3, 5, 7];
const SPAN = 5.7; // width of every board, whatever its distance
const HOME = new THREE.Vector3(-1.05, 1.52, -2.9); // the protected qubit
const BARE = new THREE.Vector3(2.1, 1.4, -2.9);
const SHOTS = { 3: 80000, 5: 200000, 7: 240000 };
// Seconds into a round at which each stage begins
const AT = { strike: 0.05, checks: 0.75, match: 1.35, repair: 2.25, verdict: 2.85, end: 4.3, endLost: 5.6 };
const C = {
  qubit: 0xc9cfd8, flipped: 0xf5402c, fixed: 0x27c792, z: 0x46546e, x: 0x20242c, lit: 0xffb52e, up: 0x5b8cff, down: 0xe8663d,
};
const frame = () => new Promise((done) => { requestAnimationFrame(done); });
const percent = (v) => (v >= 0.1995 ? `${(v * 100).toFixed(0)}%` : v >= 0.001 ? `${(v * 100).toFixed(v >= 0.01 ? 1 : 2)}%` : `${(v * 100).toPrecision(2)}%`);

/** Satin material whose glow follows the colour of each instance. A low sheen keeps flat tiles from washing out. */
function glowing(glow, roughness, sheen = 1) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness, specularIntensity: sheen, emissive: 0xffffff, emissiveIntensity: glow,
  });
  m.onBeforeCompile = (s) => {
    weather(s, m);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif');
  };
  return m;
}

/** Position of a data qubit and of a check on a distance-d board, in cells. Rows run from the far edge to the near one. */
const qubitAt = (d, q) => [(q % d) - (d - 1) / 2, Math.floor(q / d) - (d - 1) / 2];
const checkAt = (d, k) => [k.c + 0.5 - (d - 1) / 2, k.r + 0.5 - (d - 1) / 2];

function buildBoard(kit, code) {
  const { d, n, checks } = code;
  const cell = SPAN / (d + 0.8);
  const group = new THREE.Group();
  group.scale.setScalar(cell);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const mix = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const pool = (geo, mat, count, shadow = true) => {
    const m = new THREE.InstancedMesh(geo, mat, count);
    for (let i = 0; i < count; i++) m.setColorAt(i, color.set(0xffffff));
    m.frustumCulled = false;
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const rim = 0.05 / cell;
  group.add(
    kit.at(kit.box(d + 0.75, 0.24, d + 0.75, kit.paint(0x2b303a, { metalness: 0.55, roughness: 0.42 }), 0.08), 0, -0.2, 0),
    kit.at(kit.box(d + 0.75 + rim, 0.07, d + 0.75 + rim, 'goldMatte', 0.03), 0, -0.3, 0),
  );

  const inner = checks.filter((k) => k.qubits.length === 4);
  const outer = checks.filter((k) => k.qubits.length === 2);
  const half = new THREE.ExtrudeGeometry(new THREE.Shape().absarc(0, 0, 0.4, 0, Math.PI), {
    depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 24,
  }).rotateX(-Math.PI / 2).translate(0, -0.07, 0.03);
  const tileMat = glowing(0.55, 0.4, 0.4);
  const tiles = [
    [pool(new RoundedBoxGeometry(0.93, 0.14, 0.93, 2, 0.045), tileMat, inner.length), inner],
    [pool(half, tileMat, outer.length), outer],
  ];
  const zIndex = new Map(code.z.map((k, i) => [k, i]));
  const pins = pool(new THREE.SphereGeometry(0.17, 28, 18), glowing(0.35, 0.22, 0.9), n);
  const collars = kit.instances(new THREE.CylinderGeometry(0.2, 0.22, 0.12, 28), 'steel', Array.from({ length: n }, (_, q) => {
    const [x, z] = qubitAt(d, q);
    return { p: [x, 0.02, z] };
  }));
  group.add(collars);
  const maxLinks = 4 * n;
  const links = pool(new THREE.CylinderGeometry(1, 1, 1, 10), glowing(0.9, 0.45, 0.5), maxLinks, false);
  const halos = Array.from({ length: code.z.length }, () => { const g = kit.glow(C.lit, 1.7, 0); group.add(g); return g; });

  // Threads from every data qubit up to the one qubit they protect together
  const ends = [];
  for (let q = 0; q < n; q++) {
    const [x, z] = qubitAt(d, q);
    ends.push(x, 0.2, z, HOME.x / cell, (HOME.y - 0.55) / cell, HOME.z / cell);
  }
  const threads = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ends, 3)),
    new THREE.LineBasicMaterial({ color: 0xa9c4ff, transparent: true, opacity: 0.13, depthWrite: false }),
  );
  group.add(threads);

  return {
    group,
    code,
    graph: matchingGraph(code),
    threads,
    qubitPoint(q, out) { const [x, z] = qubitAt(d, q); return out.set(x, 0.2, z); },
    /** Lift and colour each check: heat[i] from 0 to 1 for the Z checks. */
    setChecks(heat) {
      tiles.forEach(([mesh, list]) => {
        list.forEach((k, i) => {
          const [x, z] = checkAt(d, k);
          const h = k.type === 'Z' ? heat[zIndex.get(k)] : 0;
          const edge = k.qubits.length === 2;
          // half tiles have their flat side against the board: turn it to the side they stick out of
          const ry = k.r === -1 ? 0 : k.r === d - 1 ? Math.PI : k.c === -1 ? Math.PI / 2 : -Math.PI / 2;
          dummy.position.set(
            edge && k.c === -1 ? x + 0.42 : edge && k.c === d - 1 ? x - 0.42 : x, 0.02 + 0.1 * h,
            edge && k.r === -1 ? z + 0.42 : edge && k.r === d - 1 ? z - 0.42 : z,
          );
          dummy.rotation.set(0, edge ? ry : 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(i, color.set(k.type === 'Z' ? C.z : C.x).lerp(mix.set(C.lit), h));
          if (k.type === 'Z') {
            const g = halos[zIndex.get(k)];
            g.position.set(dummy.position.x, 0.34, dummy.position.z);
            g.material.opacity = 0.5 * h;
            g.visible = h > 0.01;
          }
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      });
    },
    /** red[q] and green[q] from 0 to 1. */
    setQubits(red, green) {
      for (let q = 0; q < n; q++) {
        const [x, z] = qubitAt(d, q);
        dummy.position.set(x, 0.17 + 0.2 * Math.max(red[q], green[q] * 0.6), z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1 + 0.28 * Math.max(red[q], green[q]));
        dummy.updateMatrix();
        pins.setMatrixAt(q, dummy.matrix);
        pins.setColorAt(q, color.set(C.qubit).lerp(mix.set(C.flipped), red[q]).lerp(mix.set(C.fixed), green[q]));
      }
      pins.instanceMatrix.needsUpdate = true;
      pins.instanceColor.needsUpdate = true;
    },
    /** lines: [{ segs: [{ a, b }], grow, size, hex }] where grow 0 → 1 draws each one from its start. */
    setLinks(lines) {
      let i = 0;
      lines.forEach(({ segs, grow, size, hex }) => {
        if (size <= 0.001) return;
        color.set(hex);
        segs.forEach(({ a, b }, s) => {
          const part = clamp(grow * segs.length - s);
          if (part <= 0 || i >= maxLinks) return;
          dir.copy(b).sub(a);
          const len = dir.length();
          dummy.position.copy(a).addScaledVector(dir, part / 2);
          dummy.quaternion.setFromUnitVectors(up, dir.divideScalar(len));
          dummy.scale.set(0.05 * size, len * part, 0.05 * size);
          dummy.updateMatrix();
          links.setMatrixAt(i, dummy.matrix);
          links.setColorAt(i, color);
          i += 1;
        });
      });
      links.count = i;
      links.instanceMatrix.needsUpdate = true;
      links.instanceColor.needsUpdate = true;
    },
  };
}

/** Straight pieces of a route: check → qubit → check … Routes to the open edge run on past the last qubit. */
function routeSegments(board, { a, qubits }) {
  const { code } = board;
  const { d } = code;
  const y = 0.4;
  const node = (i) => { const [x, z] = checkAt(d, code.z[i]); return new THREE.Vector3(x, y, z); };
  const pts = [node(a)];
  let at = a;
  qubits.forEach((q) => {
    const [x, z] = qubitAt(d, q);
    pts.push(new THREE.Vector3(x, y, z));
    const next = code.zOf[q].find((k) => k !== at);
    if (next === undefined) pts.push(new THREE.Vector3(x, y, z + 0.5 * Math.sign(z)));
    else pts.push(node(next));
    at = next;
  });
  return pts.slice(1).map((p, i) => ({ a: pts[i], b: p }));
}

/** The chain of leftover flips that joins the far edge to the near edge after a failed repair. */
function crossingSegments(board, after) {
  const { code } = board;
  const { d, n } = code;
  const from = new Map(); // qubit → previous qubit
  const queue = [];
  for (let q = 0; q < d; q++) if (after[q]) { from.set(q, -1); queue.push(q); }
  let end = -1;
  for (let i = 0; i < queue.length && end < 0; i++) {
    const q = queue[i];
    if (q >= n - d) { end = q; break; }
    code.zOf[q].forEach((k) => code.z[k].qubits.forEach((v) => {
      if (after[v] && !from.has(v)) { from.set(v, q); queue.push(v); }
    }));
  }
  if (end < 0) return [];
  const path = [];
  for (let q = end; q !== -1; q = from.get(q)) path.unshift(q);
  const pts = path.map((q) => { const [x, z] = qubitAt(d, q); return new THREE.Vector3(x, 0.37, z); });
  pts.unshift(pts[0].clone().add(new THREE.Vector3(0, 0, -0.5)));
  pts.push(pts[pts.length - 1].clone().add(new THREE.Vector3(0, 0, 0.5)));
  return pts.slice(1).map((p, i) => ({ a: pts[i], b: p }));
}

/**
 * Logical against physical error rate, both on log axes, one line per board size. charts.js has linear axes only, and
 * the gain below the crossing is invisible on those.
 */
function rateChart(host) {
  const NS = 'http://www.w3.org/2000/svg';
  const H = 262;
  const [pMin, pMax, yMin, yMax] = [0.01, 0.2, 1e-5, 1];
  const SHADES = { 3: '#2f7d6c', 5: '#35b58f', 7: '#a4f0d8' };
  const ps = Array.from({ length: 49 }, (_, i) => pMin * (pMax / pMin) ** (i / 48));
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Share of rounds in which the protected qubit is lost, against the chance that each qubit flips, for 9, 25 and 49 qubits');
  const tip = el('div.chart-tip', { hidden: true });
  host.classList.add('chart');
  const key = (color, text) => el('span', {}, el('i', { style: `background:${color}` }), text);
  host.append(el(
    'div.chart-legend', {}, el('span.y', {}, 'Rounds lost'), ...[3, 5, 7].map((d) => key(SHADES[d], String(d * d))), key('#9aa0ab', 'bare'),
  ), svg, tip);
  const add = (tag, attrs, text) => {
    const o = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => o.setAttribute(k, v));
    if (text) o.textContent = text;
    svg.append(o);
    return o;
  };
  let data = null;
  let curves = [];
  let X = null;
  let Y = null;
  const draw = () => {
    const w = host.clientWidth;
    if (!w || !data) return;
    const [x0, x1, y0, y1] = [50, w - 14, H - 42, 6];
    X = (p) => x0 + ((x1 - x0) * Math.log(p / pMin)) / Math.log(pMax / pMin);
    Y = (v) => y0 - ((y0 - y1) * Math.log(clamp(v, yMin, yMax) / yMin)) / Math.log(yMax / yMin);
    svg.setAttribute('width', w);
    svg.setAttribute('height', H);
    svg.replaceChildren();
    [['100%', 1], ['10%', 0.1], ['1%', 0.01], ['0.1%', 0.001], ['0.01%', 1e-4], ['0.001%', 1e-5]].forEach(([t, v]) => {
      add('line', { x1: x0, x2: x1, y1: Y(v), y2: Y(v), class: v === yMin ? 'axis' : 'grid' });
      add('text', { x: x0 - 6, y: Y(v) + 4, 'text-anchor': 'end' }, t);
    });
    [0.01, 0.02, 0.05, 0.1, 0.2].forEach((p) => add('text', { x: X(p), y: y0 + 16, 'text-anchor': 'middle' }, `${p * 100}%`));
    add('text', { x: (x0 + x1) / 2, y: H - 6, 'text-anchor': 'middle' }, 'Chance that each qubit flips');
    add('path', { d: `M${X(pMin)},${Y(pMin)}L${X(pMax)},${Y(pMax)}`, class: 'line sc-bare' });
    if (data.cross) {
      add('line', { x1: X(data.cross), x2: X(data.cross), y1, y2: y0, class: 'mark' });
      add('text', { x: X(data.cross) + 6, y: y0 - 8 }, percent(data.cross));
    }
    curves = data.estimators.map((e) => ({ d: e.code.d, n: e.n, pts: ps.map((p) => [p, e.rate(p).rate]) }));
    curves.forEach(({ d, pts }) => {
      const drawn = pts.filter(([, v]) => v > yMin);
      if (!drawn.length) return;
      add('path', {
        d: drawn.map(([p, v], i) => `${i ? 'L' : 'M'}${X(p).toFixed(1)},${Y(v).toFixed(1)}`).join(''),
        class: 'line', style: `stroke:${SHADES[d]};stroke-width:${d === data.d ? 3 : 1.75}`,
      });
    });
    const here = data.estimators.find((e) => e.code.d === data.d).rate(data.p).rate;
    if (here > yMin) add('circle', { cx: X(data.p), cy: Y(here), r: 6, class: 'sc-here', style: `fill:${SHADES[data.d]}` });
    const hit = add('rect', { x: x0, y: y1, width: x1 - x0, height: y0 - y1, fill: 'transparent' });
    hit.addEventListener('pointermove', (ev) => {
      const px = ev.clientX - svg.getBoundingClientRect().left;
      const i = clamp(Math.round(((px - x0) / (x1 - x0)) * 48), 0, 48);
      tip.hidden = false;
      tip.innerHTML = `<b>${percent(ps[i])} flips</b>${curves.map(({ n, pts }) => `<br>${n} qubits: ${percent(pts[i][1])} lost`).join('')}`;
      tip.style.left = `${clamp(X(ps[i]) - tip.offsetWidth / 2, 0, w - tip.offsetWidth)}px`;
      tip.style.top = `${svg.offsetTop + y1}px`;
    });
    hit.addEventListener('pointerleave', () => { tip.hidden = true; });
  };
  new ResizeObserver(draw).observe(host);
  return { set(next) { data = next; draw(); } };
}

export function mount(root, os) {
  const opt = { d: 5, p: 0.06, seeAll: true, pace: 1 };
  const tally = { rounds: 0, kept: 0, bare: 0 };
  let mode = motion.paused ? 'paused' : 'auto'; // auto: rounds follow each other; once: stop after this one;
  let round = null; //                             paused: hold; manual: the visitor is placing flips
  let clock = 0;
  let alive = true;
  let active = true;
  let wake = () => {};

  // Interface
  const canvas = el('canvas', { role: 'img', 'aria-label': 'Surface code board. Tap a data qubit, or press Enter, to flip it. Drag to turn the board.' });
  const labels = ['Protected qubit', 'Bare qubit'].map((name) => el('div.sc-tag', {}, el('b', {}, name), el('span')));
  const verdict = el('b.sc-verdict');
  const story = el('p');
  const main = el('button.btn.primary', { type: 'button', onclick: () => pressMain() });
  const side = el('button.btn', { type: 'button', onclick: () => pressSide() });
  const pOut = el('output');
  const pIn = el('input', { type: 'range', min: 1, max: 20, step: 0.5, value: opt.p * 100, 'aria-label': 'Chance that each qubit flips', oninput: () => { opt.p = +pIn.value / 100; settingsChanged(); } });
  const seg = (label, items, current, change) => {
    const box = el('div.seg', { role: 'group', 'aria-label': label });
    items.forEach(([value, text]) => box.append(el('button', {
      type: 'button',
      'aria-pressed': String(value === current),
      onclick: (e) => {
        [...box.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
        change(value);
      },
    }, text)));
    return el('div.sc-choice', {}, el('span', {}, label), box);
  };
  const chartHost = el('div');
  const chartNote = el('p.small.soft', { 'aria-live': 'off' });
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);

  root.replaceChildren(el(
    'div.app-layout', {},
    el(
      'div.app-stage.sc-stage', {},
      el('div.sc-intro', {}, el('h2', {}, 'Many shaky qubits, one steady one'), el('p.soft', {}, 'Flips strike the round qubits. Tiles beside them light up. A decoder works out what to undo.')),
      el('div.sc-scene', {}, canvas, ...labels),
      el('div.sc-story', { 'aria-live': 'polite' }, verdict, story),
    ),
    el(
      'div.app-side', {},
      el('div.btn-row', {}, main, side),
      el('p.small.soft.sc-tip', {}, 'Tap a qubit on the board to flip it yourself.'),
      el('label.field', {}, 'Chance that each qubit flips', pOut, pIn),
      seg('Board size', [[3, '9 qubits'], [5, '25'], [7, '49']], opt.d, (v) => { opt.d = v; showBoard(); settingsChanged(); }),
      seg('Show', [[true, 'Everything'], [false, 'Machine’s view']], true, (v) => { opt.seeAll = v; paint(); view.invalidate(); }),
      seg('Pace', [[1, 'Step by step'], [3.5, 'Fast']], 1, (v) => { opt.pace = v; }),
      el('div', {}, el('h3', {}, 'When does a bigger board help?'), chartHost, chartNote),
      el('p.small.soft', {}, 'Google’s Willow chip passed this test with real noise: each step up in board size cut the error by a factor of 2.14. ', link('https://arxiv.org/abs/2408.13687', 'Read the paper'), '.'),
      el(
        'details.truth', {}, el('summary', {}, 'What’s real here'),
        el('p', {}, 'The board is a rotated surface code with 9, 25 or 49 data qubits. Every round is a fresh random draw, and the decoder is real: Edmonds’ matching algorithm finds the smallest set of flips that explains the lit tiles. It never sees the flips themselves.'),
        el('p', {}, 'The chart is computed live on your device. Shots are grouped by how many qubits flipped, then weighted by how likely that number is, which is why one run covers every error rate.'),
        el('p', {}, 'Simplified: only bit flips strike, each qubit fails independently, and the tiles always report correctly. The dark tiles watch for phase flips, which work the same way. For this simple noise the known limit of matching is 10.3% (', link('https://arxiv.org/abs/quant-ph/0207088', 'Wang, Harrington and Preskill'), '). Small boards cross a little below it.'),
        el('p', {}, 'Real tiles are measured by extra qubits that also fail, and every gate adds errors, so the real limit is much lower. Willow’s largest code used 101 qubits, lost its value in 0.143% of cycles and lasted 2.4 times as long as its best single qubit.'),
        el('p', {}, 'This picture tracks which qubits flipped, and that takes no quantum computer. A real machine does it while the protected qubit holds a superposition, which no ordinary bit can.'),
      ),
    ),
  ));
  const chart = rateChart(chartHost);

  // Scene
  const kit = createKit('dark');
  const view = mountView(canvas, {
    tone: 'dark', fov: 21.8, position: [0, 8.9, 13.2], target: [0, 0.2, -0.3], fit: 1.14, shift: [0, -0.065], drag: true, shadows: true,
  });
  const boards = {};
  let board = null;
  const spheres = [[HOME, 0.55], [BARE, 0.4]].map(([p, s]) => {
    const b = kit.blochSphere({ color: C.up });
    b.object.position.copy(p);
    b.object.scale.setScalar(s);
    b.arrow.scale.set(1.9, 1, 1.9);
    const aura = kit.glow(0x9db8ff, 3.4, 0.22);
    b.object.add(aura);
    view.root.add(b.object);
    const mats = [];
    b.arrow.traverse((o) => { if (o.material) mats.push(o.material); });
    return { ...b, mats, aura, turn: 0, goal: 0, shown: -1, size: s };
  });
  const zero = new THREE.Color(C.up);
  const one = new THREE.Color(C.down);
  const point = new THREE.Vector3();
  let heat = [];
  let red = [];
  let green = [];

  function showBoard() {
    if (!boards[opt.d]) {
      boards[opt.d] = buildBoard(kit, makeCode(opt.d));
      view.root.add(boards[opt.d].group);
    }
    Object.values(boards).forEach((b) => { b.group.visible = false; });
    board = boards[opt.d];
    board.group.visible = true;
    heat = new Float32Array(board.code.z.length);
    red = new Float32Array(board.code.n);
    green = new Float32Array(board.code.n);
  }

  /** Work out everything about a round from its flips. */
  function solve(flips, bare) {
    const r = correct(board.code, board.graph, flips);
    const spread = Array.from(flips, () => Math.random()); // when each flip lands within the strike
    const line = (segs, hex) => ({ segs, hex, grow: 0, size: 0 });
    const paths = r.pairs.map((p) => line(routeSegments(board, p), C.fixed));
    const chain = line(r.lost ? crossingSegments(board, r.after) : [], C.flipped);
    return {
      ...r, flips, bare, spread, count: flips.reduce((a, b) => a + b, 0), left: r.after.reduce((a, b) => a + b, 0),
      paths, chain, lines: [...paths, chain], scored: false,
    };
  }
  function newRound() {
    round = solve(strike(board.code, opt.p, Math.random), Math.random() < opt.p ? 1 : 0);
    clock = 0;
    spheres.forEach((s) => { s.goal = 0; });
  }
  function settingsChanged() {
    Object.assign(tally, { rounds: 0, kept: 0, bare: 0 });
    pOut.textContent = `${+(opt.p * 100).toFixed(1)}%`;
    newRound();
    if (mode === 'manual') setMode('paused');
    if (mode === 'paused') clock = AT.match + 0.75;
    drawChart();
    readout();
    paint();
    view.invalidate();
  }

  /** Draw the round at the current clock. Everything on the board is a function of `round` and `clock`. */
  function paint() {
    const k = clock;
    const { flips, lit, fix, after, spread, paths, chain, lines, lost } = round;
    const manual = mode === 'manual';
    const seen = opt.seeAll ? 1 : 0;
    const checksOn = manual ? 1 : ramp(k, AT.checks, AT.checks + 0.35);
    const repair = manual ? 0 : ramp(k, AT.repair, AT.repair + 0.45);
    const over = manual ? 0 : ramp(k, AT.verdict + 0.7, AT.verdict + 1.3);
    heat.fill(0);
    lit.forEach((i) => { heat[i] = checksOn * (1 - repair); });
    for (let q = 0; q < flips.length; q++) {
      const strikeAt = AT.strike + spread[q] * 0.4;
      const on = manual ? 1 : ramp(k, strikeAt, strikeAt + 0.16);
      const before = flips[q] * on;
      red[q] = seen * (before + (after[q] - before) * repair) * (lost ? 1 : 1 - over);
      green[q] = 0;
    }
    if (!manual) fix.forEach((q) => { green[q] = Math.sin(Math.PI * ramp(k, AT.repair - 0.15, AT.repair + 0.7)); });
    board.setChecks(heat);
    board.setQubits(red, green);
    const grow = manual ? 0 : ramp(k, AT.match, AT.match + 0.75);
    const fade = 1 - ramp(k, AT.verdict, AT.verdict + 0.6);
    paths.forEach((l) => { l.grow = grow; l.size = fade; });
    chain.grow = manual ? 0 : ramp(k, AT.verdict - 0.1, AT.verdict + 0.6);
    chain.size = 1.7 * seen;
    board.setLinks(lines);
    board.threads.material.opacity = 0.13 + 0.1 * Math.sin(Math.PI * ramp(k, AT.repair, AT.verdict + 0.4));
  }

  /** What to say about this moment. Rewrites the text only when it changes. */
  function tell() {
    const { count, lit, fix, left, lost, bare } = round;
    const s = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    let title;
    let text;
    let state = '';
    if (mode === 'manual') {
      title = count ? `${s(count, 'qubit')} flipped by you` : 'Tap a qubit to flip it';
      text = count ? `${s(lit.length, 'tile')} lit. Run the decoder to see whether it can work out what you did.` : 'Try a few in a line, and see how many it takes to fool the decoder.';
    } else if (clock < AT.checks) {
      title = count ? 'Flips strike' : 'A quiet round';
      text = count ? `${s(count, 'qubit')} flipped. The machine cannot look at them directly.` : 'No qubit on the board flipped this time.';
    } else if (clock < AT.match) {
      title = !count ? 'A quiet round' : lit.length === 1 ? '1 tile lights up' : lit.length ? `${lit.length} tiles light up` : 'No tile lights up';
      text = !count ? 'No qubit on the board flipped this time.' : lit.length ? 'A tile lights when an odd number of its qubits have flipped.' : 'These flips cancel out on every tile, so nothing gives them away.';
    } else if (clock < AT.verdict) {
      title = lit.length ? 'The decoder finds the shortest fix' : count ? 'The decoder sees nothing to fix' : 'A quiet round';
      text = lit.length ? `It pairs up lit tiles, or ties them to the near or far edge, and flips ${s(fix.length, 'qubit')} back.` : 'Nothing to undo.';
    } else if (lost) {
      [title, state] = ['Lost', 'lost'];
      text = 'Flips and fix join the far edge to the near edge. No tile can see that, and the stored value has flipped.';
    } else {
      [title, state] = ['Saved', 'saved'];
      text = !count ? 'Nothing happened on the board.' : left ? 'The fix took a different route, but together with the flips it closes a loop or returns to the edge it left. Neither changes anything.' : 'The fix undid every flip.';
      if (bare) text += ' The bare qubit was hit and lost its value.';
    }
    if (verdict.textContent !== title) verdict.textContent = title;
    if (story.textContent !== text) story.textContent = text;
    verdict.dataset.state = state;
  }
  function score() {
    round.scored = true;
    spheres[0].goal = round.lost;
    spheres[1].goal = round.bare;
    if (round.byHand) return; // hand-made patterns are not part of the statistics
    tally.rounds += 1;
    tally.kept += 1 - round.lost;
    tally.bare += 1 - round.bare;
    readout();
  }
  function readout() {
    const of = (k) => (tally.rounds ? `kept ${k.toLocaleString('en-US')} of ${tally.rounds.toLocaleString('en-US')}` : 'no rounds yet');
    labels[0].lastChild.textContent = of(tally.kept);
    labels[1].lastChild.textContent = of(tally.bare);
  }

  view.update = ({ dt }) => {
    view.root.rotation.set(view.spin.x, view.spin.y, 0);
    if (mode === 'auto' || mode === 'once') {
      clock += dt * opt.pace * (round.count || clock > AT.verdict ? 1 : 2.4); // a round with no flips has little to show
      if (clock >= AT.verdict && !round.scored) score();
      const end = round.lost ? AT.endLost : AT.end;
      if (clock >= end) {
        if (mode === 'once') setMode('paused');
        else newRound();
      }
    }
    paint();
    tell();
    spheres.forEach((s) => {
      s.turn = damp(s.turn, s.goal, 5, dt || (motion.paused ? 1 : 0));
      if (Math.abs(s.turn - s.shown) < 1e-4) return;
      s.shown = s.turn;
      const a = Math.PI * s.turn;
      s.set({ x: Math.sin(a), y: 0, z: Math.cos(a) });
      s.mats.forEach((m) => {
        m.color.copy(zero).lerp(one, s.turn);
        if (m.emissive) m.emissive.copy(m.color);
      });
      s.aura.material.color.copy(s.mats[0].color);
    });
  };
  view.afterDraw = () => {
    spheres.forEach((s, i) => {
      point.copy(s.object.position);
      point.y += s.size * 1.16;
      const p = view.project(point.applyMatrix4(view.root.matrixWorld));
      labels[i].style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  };

  // Controls
  function setMode(next) {
    mode = next;
    view.essential = next === 'auto' ? view.essential : next === 'once';
    main.textContent = { auto: 'Pause', once: 'Pause', paused: 'Run rounds', manual: 'Run the decoder' }[next];
    side.textContent = next === 'manual' ? 'Clear' : 'One round';
    main.disabled = false;
    view.invalidate();
  }
  function pressMain() {
    if (mode === 'auto' || mode === 'once') { setMode('paused'); return; }
    if (mode === 'manual') {
      clock = AT.match;
      setMode('once');
      return;
    }
    if (clock >= AT.end - 0.1) newRound();
    setMode('auto');
    view.essential = true;
  }
  function pressSide() {
    if (mode === 'manual') { byHand(new Uint8Array(board.code.n)); return; }
    newRound();
    setMode('once');
  }
  function byHand(flips) {
    round = solve(flips, 0);
    round.byHand = true;
    spheres.forEach((s) => { s.goal = 0; });
    setMode('manual');
  }
  function flip(q) {
    const flips = mode === 'manual' ? Uint8Array.from(round.flips) : new Uint8Array(board.code.n);
    flips[q] ^= 1;
    byHand(flips);
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const box = canvas.getBoundingClientRect();
    let best = [30, -1];
    for (let q = 0; q < board.code.n; q++) {
      const p = view.project(board.qubitPoint(q, point).applyMatrix4(board.group.matrixWorld));
      const far = Math.hypot(p.x - (e.clientX - box.left), p.y - (e.clientY - box.top));
      if (far < best[0]) best = [far, q];
    }
    if (best[1] >= 0) flip(best[1]);
  });
  canvas.addEventListener('keydown', (e) => { // keyboard: Enter flips the next qubit in reading order
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const q = mode === 'manual' ? (flip.next ?? 0) : 0;
    flip.next = (q + 1) % board.code.n;
    flip(q);
  });

  // The error-rate chart, sampled in slices between frames
  const estimators = SIZES.map((d) => new Estimator(d, 1 + Math.floor(Math.random() * 1000)));
  async function sample() {
    let drawn = 0;
    const left = () => estimators.filter((e) => e.total < SHOTS[e.code.d]);
    for (let todo = left(); todo.length; todo = left()) {
      const until = performance.now() + 7;
      for (let i = 0; performance.now() < until; i++) todo[i % todo.length].shot();
      if (performance.now() - drawn > 450) { drawChart(); drawn = performance.now(); }
      await frame();
      while (alive && !active) await new Promise((r) => { wake = r; });
      if (!alive) return;
    }
    drawChart();
  }
  function drawChart() {
    const cross = estimators[2].total > 30000 ? crossing(estimators[1], estimators[2]) : null;
    chart.set({ estimators, d: opt.d, p: opt.p, cross });
    const [r3, r5, r7] = estimators.map((e) => e.rate(opt.p).rate);
    const mine = { 3: r3, 5: r5, 7: r7 }[opt.d];
    const shots = estimators.reduce((a, e) => a + e.total, 0);
    if (!(mine > 0)) { chartNote.textContent = 'Taking samples…'; return; }
    const tellSize = !cross ? 'Still taking samples.' : opt.p < cross * 0.97
      ? `Going from 25 to 49 qubits divides the loss by ${(r5 / r7).toFixed(1)}.`
      : opt.p > cross * 1.03 ? 'Here a bigger board makes things worse.' : 'This is close to the crossing, where size makes no difference.';
    chartNote.textContent = `At ${+(opt.p * 100).toFixed(1)}% this board loses its qubit in ${percent(mine)} of rounds. ${tellSize}${cross ? ` The curves for 25 and 49 qubits cross at ${(cross * 100).toFixed(1)}%.` : ''} ${shots.toLocaleString('en-US')} shots so far.`;
  }

  let resume = motion.paused;
  const onMotion = (e) => {
    if (e.detail) { resume = mode === 'auto'; if (resume) setMode('paused'); view.essential = false; } else if (resume && mode === 'paused') setMode('auto');
  };
  window.addEventListener('motionchange', onMotion);

  showBoard();
  settingsChanged();
  let first = round.flips; // open on a round where something happens; like hand-made ones, it is not counted
  while (first.reduce((a, b) => a + b, 0) < 2) first = strike(board.code, opt.p, Math.random);
  round = Object.assign(solve(first, 0), { byHand: true });
  setMode(mode);
  sample();
  os.log('Error Correction: rotated surface code, bit-flip noise, minimum-weight matching decoder');

  return {
    destroy() {
      alive = false;
      wake();
      window.removeEventListener('motionchange', onMotion);
      view.destroy();
    },
    setActive(on) {
      active = on;
      view.setActive(on);
      if (on) wake();
    },
  };
}
