// Time Crystal: two rings of spins get the same imperfect kick. The linked one keeps its beat, the unlinked one drifts.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { lineChart } from '../../../core/charts.js';
import { weather } from '../../../core/surface.js';
import { clamp, el, ramp } from '../../../core/util.js';
import {
  Ring, autocorrelation, correlatorSeries, lockedPeak, makeSample, randomPattern, spectrum, uncoupledZ,
} from './physics.js';

const LAYERS = 18; // kicks shown in each tower
const DY = 0.178;
const RADIUS = 1.26;
const MAX_N = 14;
const BEAT = 1.05; // seconds per kick
const MEMORY = 256; // kicks kept for the charts
const WINDOW = 56; // kicks in the strip charts, and already played when the app opens
const SIDES = [
  { x: -1.86, name: 'Linked', color: 'var(--c3)' },
  { x: 1.86, name: 'Not linked', color: 'var(--c4)' },
];
const frame = () => new Promise((done) => { requestAnimationFrame(done); });

const ZERO = new THREE.Color(0x5b8cff);
const ONE = new THREE.Color(0xe8663d);
const DIM = new THREE.Color(0x33363d);
const spinColor = (out, z) => out.copy(DIM).lerp(z > 0 ? ZERO : ONE, clamp(Math.abs(z)) ** 0.8);

/** Material whose glow follows the colour of each instance. */
function glowing(kit, glow, roughness) {
  const m = kit.paint(0xffffff, { roughness, metalness: 0.05 });
  m.emissive = new THREE.Color(0xffffff);
  m.emissiveIntensity = glow;
  m.onBeforeCompile = (s) => {
    weather(s, m);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif',
    );
  };
  return m;
}

/** One crown of spins with the history of its last kicks hanging below it. */
function buildTower(kit, linked) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const make = (geo, mat, count) => {
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.setColorAt(0, color);
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const tiles = make(new RoundedBoxGeometry(1, 0.15, 0.13, 2, 0.05), glowing(kit, 0.34, 0.24), MAX_N * LAYERS);
  const orbs = make(new THREE.SphereGeometry(0.14, 28, 18), glowing(kit, 0.75, 0.25), MAX_N);
  const shafts = make(new THREE.CylinderGeometry(0.024, 0.024, 1, 10).translate(0, 0.5, 0), glowing(kit, 0.9, 0.4), MAX_N);
  const tips = make(new THREE.ConeGeometry(0.075, 0.18, 18).translate(0, 0.02, 0), glowing(kit, 0.9, 0.4), MAX_N);
  const rail = kit.torus(RADIUS, 0.012, 'steel');
  rail.castShadow = false;
  group.add(rail);
  const bondMat = kit.paint(0xf3e3c0, { emissive: 0.25, roughness: 0.3 });
  const bonds = make(new THREE.CylinderGeometry(1, 1, 1, 12), bondMat, MAX_N);
  bonds.visible = linked;
  const pulse = kit.torus(RADIUS, 0.022, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
  pulse.castShadow = false;
  group.add(pulse);
  const spark = kit.glow(0xffffff, 0.9, 0);
  group.add(spark);
  const spots = Array.from({ length: MAX_N }, () => new THREE.Vector3());
  let n = 0;

  return {
    group,
    spots,
    resize(count, phi) {
      n = count;
      [tiles, orbs, shafts, tips, bonds].forEach((m) => { m.count = m === tiles ? n * LAYERS : n; });
      for (let q = 0; q < n; q++) {
        const a = (q / n) * Math.PI * 2;
        spots[q].set(Math.cos(a) * RADIUS, 0, Math.sin(a) * RADIUS);
      }
      for (let q = 0; q < n; q++) { // a bond is as thick as its coupling is strong
        const a = spots[q];
        const b = spots[(q + 1) % n];
        dir.copy(b).sub(a);
        dummy.position.copy(a).add(b).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(up, dir.clone().normalize());
        const r = 0.05 * (Math.abs(phi[q]) / (1.5 * Math.PI));
        dummy.scale.set(Math.max(1e-4, r), dir.length(), Math.max(1e-4, r));
        dummy.updateMatrix();
        bonds.setMatrixAt(q, dummy.matrix);
        bonds.setColorAt(q, color.set(0xffffff));
      }
      bonds.instanceMatrix.needsUpdate = true;
      bonds.instanceColor.needsUpdate = true;
    },
    /** history: newest last, each a Float array of ⟨Z⟩. slide 0 → 1 as the newest layer leaves the crown. */
    paintLayers(history) {
      for (let k = 0; k < LAYERS; k++) {
        const z = history[history.length - 1 - k];
        const age = 1 - 0.62 * (k / LAYERS);
        for (let q = 0; q < n; q++) tiles.setColorAt(k * n + q, spinColor(color, z ? z[q] : 0).multiplyScalar(age));
      }
      tiles.instanceColor.needsUpdate = true;
    },
    placeLayers(history, slide) {
      const width = ((2 * Math.PI * RADIUS) / n) * 0.9;
      for (let k = 0; k < LAYERS; k++) {
        const z = history[history.length - 1 - k];
        const depth = k + slide;
        const size = z ? ramp(depth, 0, 0.9) * (1 - ramp(depth, LAYERS - 5, LAYERS)) : 0;
        for (let q = 0; q < n; q++) {
          const a = (q / n) * Math.PI * 2;
          const s = Math.max(1e-4, size * (0.72 + 0.28 * (z ? Math.abs(z[q]) : 0)));
          dummy.position.set(spots[q].x, -0.2 - depth * DY, spots[q].z);
          dummy.rotation.set(0, Math.PI / 2 - a, 0);
          dummy.scale.set(width * s, s, s);
          dummy.updateMatrix();
          tiles.setMatrixAt(k * n + q, dummy.matrix);
        }
      }
      tiles.instanceMatrix.needsUpdate = true;
    },
    /** Bloch vectors as x, y, z triples. x points out of the ring, so a kick swings every arrow along the ring. */
    placeSpins(b) {
      for (let q = 0; q < n; q++) {
        const [x, y, z] = [b[3 * q], b[3 * q + 1], b[3 * q + 2]];
        const a = (q / n) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const len = Math.hypot(x, y, z);
        dir.set(x * c - y * s, z, x * s + y * c);
        dir.divideScalar(Math.max(1e-6, len));
        spinColor(color, z);
        dummy.rotation.set(0, 0, 0);
        dummy.position.copy(spots[q]);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        orbs.setMatrixAt(q, dummy.matrix);
        orbs.setColorAt(q, color);
        const reach = 0.12 + 0.36 * len;
        dummy.quaternion.setFromUnitVectors(up, dir);
        dummy.scale.set(1, reach, 1);
        dummy.updateMatrix();
        shafts.setMatrixAt(q, dummy.matrix);
        shafts.setColorAt(q, color);
        dummy.position.addScaledVector(dir, reach);
        dummy.scale.setScalar(0.35 + 0.65 * len);
        dummy.updateMatrix();
        tips.setMatrixAt(q, dummy.matrix);
        tips.setColorAt(q, color);
      }
      [orbs, shafts, tips].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    },
    kick(k) { // k runs 0 → 1 while the pulse sweeps down through the crown
      pulse.position.y = 0.7 - 1.05 * k;
      pulse.scale.setScalar(1.13);
      pulse.material.opacity = Math.sin(Math.PI * clamp(k)) * 0.85;
      pulse.visible = k > 0 && k < 1;
    },
    link(k) { bondMat.emissiveIntensity = 0.22 + 1.1 * k; },
    spark(q, k) {
      if (q >= 0) spark.position.copy(spots[q]);
      spark.material.opacity = k * 0.9;
      spark.visible = k > 0.01;
    },
  };
}

export function mount(root, os) {
  const opt = { n: 12, error: 0.06, strength: 1, disorder: true, seed: 12, pattern: 0 };
  const run = { rings: [], history: [[], []], corr: [[], []], before: [], after: [], t: 0 };
  let playing = !motion.paused;
  let active = true;
  let alive = true;
  let u = 0; // progress through the current kick, 0 → 1
  let flash = 0;
  let flashSpin = 0;
  let busy = true;
  let hintUntil = 0; // keep the message about a nudge on screen for a few kicks

  // Interface
  const canvas = el('canvas', { 'aria-label': 'Two rings of spins receiving the same kicks. Drag to turn, tap a spin to flip it.', role: 'img' });
  const strips = SIDES.map(() => el('div'));
  const count = el('span.tc-count');
  const playBtn = el('button.btn', { type: 'button', onclick: () => setPlaying(!playing, true) });
  const skipBtn = el('button.btn', { type: 'button', onclick: () => skip(100) }, 'Skip 100 kicks');
  const verdict = el('p.tc-verdict', { 'aria-live': 'polite' });
  const hint = el('p.soft.small');
  const spectrumHost = el('div');
  const meltHost = el('div');

  const range = (label, max, value, note, change) => {
    const out = el('output', {}, `${value}%`);
    const help = el('span.soft.small');
    const input = el('input', {
      type: 'range', min: 0, max, value, step: 1, 'aria-label': label,
      oninput: () => { out.textContent = `${input.value}%`; help.textContent = note(+input.value); change(+input.value / 100); },
    });
    help.textContent = note(value);
    return el('label.field', {}, label, out, input, help);
  };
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
    return el('div.tc-choice', {}, el('span', {}, label), box);
  };

  root.replaceChildren(el(
    'div.app-layout', {},
    el(
      'div.app-stage.tc-stage', {},
      el('div.tc-intro', {}, el('h2', {}, 'Kicked every beat, it answers every second beat'), el('p.soft', {}, 'Both rings get the same slightly wrong flip, over and over. Each layer in a tower is one kick. Linked spins keep the pattern. Unlinked spins drift.')),
      el('div.tc-scene', {}, canvas),
      el('div.tc-strips', {}, ...SIDES.map(({ name, color }, k) => el(
        'div', {}, el('p.tc-name', {}, el('i', { style: `background:${color}` }), el('b', {}, name), 'match with the start'), strips[k],
      ))),
      el('div.tc-transport', {}, playBtn, skipBtn, el('p.tc-key', {}, el('i.zero'), '0', el('i.one'), '1', el('i.none'), 'neither'), count),
    ),
    el(
      'div.app-side', {},
      el(
        'div.btn-row', {},
        el('button.btn.primary', { type: 'button', onclick: () => nudge(Math.floor(Math.random() * opt.n)) }, 'Nudge a spin'),
        el('button.btn', { type: 'button', onclick: () => { opt.pattern = randomPattern(opt.n); rebuild(); } }, 'Random start'),
      ),
      el('div', {}, verdict, hint),
      range('Kick error', 30, 6, (v) => (v ? `Each kick turns a spin by ${+(180 - 1.8 * v).toFixed(1)}° instead of 180°.` : 'Each kick is a perfect half turn.'), (v) => { opt.error = v; rebuild(); }),
      range('Link strength', 100, 100, (v) => (v ? '100% is the range Google used.' : 'No links: both rings are now the same.'), (v) => { opt.strength = v; rebuild(true); }),
      seg('Links', [[true, 'Random'], [false, 'Identical']], true, (v) => { opt.disorder = v; rebuild(true); }),
      seg('Spins in each ring', [[10, '10'], [12, '12'], [14, '14']], 12, (v) => { opt.n = v; opt.pattern %= 2 ** v; rebuild(true); }),
      el('div', {}, el('h3', {}, 'The rhythm of each ring'), spectrumHost),
      el('div', {}, el('h3', {}, 'How much error melts it'), meltHost),
      truth(),
    ),
  ));

  const stripCharts = strips.map((host, k) => lineChart(host, {
    label: `Match with the starting pattern after each kick, ${SIDES[k].name.toLowerCase()} ring`, min: -1, max: 1, height: 112,
  }));
  const spectrumChart = lineChart(spectrumHost, { label: 'Frequency content of each ring', min: 0, max: 1, height: 168, xLabel: 'Frequency ÷ kick frequency' });
  const meltChart = lineChart(meltHost, { label: 'Height of the half-frequency peak against kick error', min: 0, max: 1, height: 168, xLabel: 'Kick error (%)', yLabel: 'Peak at one half' });

  // Scene
  const kit = createKit('dark');
  const view = mountView(canvas, {
    tone: 'dark', fov: 22.7, position: [0, 4.5, 11], target: [0, -0.92, 0], fit: 1.5, drag: true,
  });
  const towers = SIDES.map(({ x }, k) => {
    const t = buildTower(kit, k === 0);
    t.group.position.set(x, 0.55, 0);
    view.root.add(t.group);
    return t;
  });
  const shown = new Float64Array(3 * MAX_N);
  const point = new THREE.Vector3();

  view.update = ({ dt }) => {
    view.root.rotation.set(view.spin.x, view.spin.y, 0);
    if (busy || !run.after.length) return;
    if (playing) {
      u += dt / BEAT;
      if (u >= 1) { u -= 1; advance(); refresh(); }
    }
    flash = Math.max(0, flash - dt * 1.4);
    const turn = ramp(u, 0.06, 0.5);
    const mix = ramp(u, 0.5, 0.74);
    const angle = Math.PI * (1 - opt.error) * turn;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    towers.forEach((tower, k) => {
      const [a, b] = [run.before[k], run.after[k]];
      for (let q = 0; q < opt.n; q++) { // the kick is an exact rotation about x
        const [x, y, z] = [a[3 * q], a[3 * q + 1], a[3 * q + 2]];
        shown[3 * q] = x + (b[3 * q] - x) * mix;
        const ky = y * c - z * s;
        const kz = y * s + z * c;
        shown[3 * q + 1] = ky + (b[3 * q + 1] - ky) * mix;
        shown[3 * q + 2] = kz + (b[3 * q + 2] - kz) * mix;
      }
      tower.group.rotation.y = view.t * 0.09;
      tower.placeSpins(shown);
      tower.placeLayers(run.past[k], ramp(u, 0.02, 0.6));
      tower.kick(ramp(u, 0, 0.56));
      tower.link(Math.sin(Math.PI * clamp((u - 0.45) / 0.4)));
      tower.spark(flashSpin, flash);
    });
  };

  // Tap a spin to flip it. A drag turns the view instead.
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const box = canvas.getBoundingClientRect();
    let best = [34, -1];
    towers.forEach((tower) => {
      for (let q = 0; q < opt.n; q++) {
        const p = view.project(point.copy(tower.spots[q]).applyMatrix4(tower.group.matrixWorld));
        const d = Math.hypot(p.x - (e.clientX - box.left), p.y - (e.clientY - box.top));
        if (d < best[0]) best = [d, q];
      }
    });
    if (best[1] >= 0) nudge(best[1]);
  });

  // Running the experiment
  function record(k) {
    const ring = run.rings[k];
    const z = Float32Array.from(ring.zs());
    run.history[k].push(z);
    run.corr[k].push(autocorrelation(z, opt.pattern));
    if (run.history[k].length > MEMORY) { run.history[k].shift(); run.corr[k].shift(); }
  }
  function advance() {
    run.rings.forEach((ring, k) => { ring.step(); record(k); });
    run.t += 1;
    settle();
  }
  /** Keep the state before and after the latest kick, for the animation in between. */
  function settle() {
    run.before = run.after.length && run.after[0].length === 3 * opt.n ? run.after : null;
    run.after = run.rings.map((r) => r.blochs());
    if (!run.before) run.before = run.after;
    run.past = run.history.map((h) => h.slice(-LAYERS - 1, -1));
    towers.forEach((tower, k) => tower.paintLayers(run.past[k]));
  }
  function nudge(q) {
    if (busy) return;
    run.rings.forEach((ring, k) => {
      ring.flip(q);
      [run.before[k], run.after[k]].forEach((b) => { b[3 * q + 1] *= -1; b[3 * q + 2] *= -1; });
      const h = run.history[k];
      h[h.length - 1] = Float32Array.from(ring.zs());
      run.corr[k][run.corr[k].length - 1] = autocorrelation(h[h.length - 1], opt.pattern);
    });
    flash = 1;
    flashSpin = q;
    refresh();
    hint.textContent = `Spin ${q + 1} was flipped in both rings. ${run.peak > 0.6 ? 'In the linked ring it keeps its new place in the pattern and the beat goes on.' : 'The beat is too weak here to hold the change, so it soon fades.'}`;
    hintUntil = run.t + 4;
    view.invalidate();
  }

  let job = 0;
  let queued = false;
  /** Work through `kicks` in small slices so the page stays responsive. */
  async function chunked(kicks, each, slice = 18) {
    let start = performance.now();
    for (let i = 0; i < kicks; i++) {
      each();
      if (performance.now() - start > slice) {
        await frame();
        if (!alive) return false;
        start = performance.now();
      }
    }
    return alive;
  }
  /** Start again from the same pattern with the current settings and play the first kicks at once. */
  async function rebuild(remelt = false) {
    if (remelt) job += 1;
    if (queued) return;
    queued = true;
    await frame(); // several input events in one frame need one rebuild
    queued = false;
    if (rebuild.working) { rebuild.again = true; return; }
    rebuild.working = true;
    do {
      rebuild.again = false;
      const kicks = WINDOW;
      const { n, strength, disorder, seed, error, pattern } = opt;
      const linked = makeSample({ n, strength, disorder, seed });
      const free = { ...linked, phi: linked.phi.map(() => 0) };
      const next = {
        rings: [linked, free].map((s) => new Ring(s, { error, pattern })), history: [[], []], corr: [[], []],
      };
      const zs = new Float64Array(n);
      const note = () => next.rings.forEach((ring, k) => {
        const z = Float32Array.from(ring.zs(zs));
        next.history[k].push(z);
        next.corr[k].push(autocorrelation(z, pattern));
      });
      note();
      let prev = [];
      const done = await chunked(kicks, () => {
        if (next.rings[0].t === kicks - 1) prev = next.rings.map((r) => r.blochs());
        next.rings.forEach((r) => r.step());
        note();
      }, run.t ? 18 : 40); // nothing is on screen yet the first time, so hurry
      if (!done) return;
      Object.assign(run, next, { t: kicks, after: prev });
      hintUntil = 0;
      towers.forEach((tower, k) => tower.resize(n, next.rings[k].sample.phi));
      settle();
      busy = false;
      refresh();
      view.invalidate();
    } while (rebuild.again);
    rebuild.working = false;
    if (melted !== job) melt();
  }
  async function skip(kicks) {
    if (busy || rebuild.working) return;
    busy = true;
    skipBtn.disabled = true;
    const rings = run.rings;
    const ok = await chunked(kicks, () => {
      if (rings !== run.rings) return;
      if (rings[0].t === run.t + kicks - 1) run.after = rings.map((r) => r.blochs());
      rings.forEach((ring, k) => { ring.step(); record(k); });
    });
    if (!ok) return;
    if (rings === run.rings) { run.t += kicks; settle(); }
    busy = false;
    skipBtn.disabled = false;
    refresh();
    view.invalidate();
  }

  // The melting curve: the locked peak against kick error, averaged over random samples
  let melted = -1;
  async function melt() {
    melted = job;
    const mine = job;
    const n = 9;
    const { strength, disorder } = opt;
    const errors = Array.from({ length: 17 }, (_, i) => i * 0.02);
    const linkedSum = errors.map(() => 0);
    const freeSum = errors.map(() => 0);
    const periods = 119;
    let slice = performance.now();
    for (let sample = 1; sample <= 6; sample++) {
      const chosen = makeSample({ n, strength, disorder, seed: 40 + sample });
      const pattern = randomPattern(n, () => (sample * 0.147) % 1);
      for (let i = 0; i < errors.length; i++) {
        linkedSum[i] += lockedPeak(correlatorSeries(chosen, { error: errors[i], pattern, periods }).slice(40));
        const free = Array.from({ length: periods + 1 }, (_, t) => chosen.h.reduce((a, h) => a + uncoupledZ(t, errors[i], h), 0) / n);
        freeSum[i] += lockedPeak(free.slice(40));
        if (performance.now() - slice > 8) {
          await frame();
          while (alive && !active) await new Promise((r) => { wake = r; });
          if (!alive || mine !== job) return;
          slice = performance.now();
        }
      }
      meltCurves = [linkedSum, freeSum].map((sums) => sums.map((v, i) => [errors[i] * 100, v / sample]));
      drawMelt();
    }
  }
  let wake = () => {};
  let meltCurves = null;
  function drawMelt() {
    if (!meltCurves) return;
    meltChart.set(SIDES.map(({ name, color }, k) => ({ name, color, points: meltCurves[k] })), { mark: opt.error * 100 });
  }

  // Readouts
  function refresh() {
    const { t } = run;
    count.textContent = `Kick ${t.toLocaleString('en-US')}`;
    const peaks = run.corr.map((c) => lockedPeak(c.slice(-64)));
    run.corr.forEach((c, k) => {
      const shownKicks = c.slice(-WINDOW - 1);
      const first = t - shownKicks.length + 1;
      stripCharts[k].set([{ name: SIDES[k].name, color: SIDES[k].color, points: shownKicks.map((v, i) => [first + i, v]) }]);
    });
    spectrumChart.set(SIDES.map(({ name, color }, k) => ({
      name, color, points: spectrum(run.corr[k].slice(-128), { from: 0.3, to: 0.7, points: 121 }),
    })), { mark: 0.5 });
    drawMelt();
    const linked = opt.strength || !opt.error ? peaks[0] : 0; // unlinked spins can look locked for a while, but nothing holds them
    run.peak = linked;
    verdict.textContent = linked > 0.45 ? 'Locked to every second kick' : linked > 0.15 ? 'Softening' : 'Melted';
    verdict.dataset.state = linked > 0.45 ? 'locked' : linked > 0.15 ? 'soft' : 'melted';
    if (run.t >= hintUntil) hint.textContent = advice(linked);
  }
  function advice(peak) {
    if (opt.error === 0) return 'The kick is perfect, so both rings repeat for a dull reason. Add some error to see which one can cope.';
    if (opt.strength === 0) return 'Without links there is nothing to correct the kicks, so both rings drift the same way.';
    if (peak > 0.45) return `Every kick falls ${+(1.8 * opt.error * 100).toFixed(1)}° short, yet the linked ring still returns to its pattern every second kick.`;
    if (!opt.disorder) return 'Identical links let the pattern spread around the ring until it is forgotten. Random links pin it in place.';
    if (peak > 0.15) return 'The beat is still there but fading. The links can only absorb so much error.';
    return 'The links can no longer absorb the error. The ring has forgotten how it started.';
  }
  function setPlaying(on, byVisitor = false) {
    playing = on;
    if (byVisitor) view.essential = on;
    playBtn.textContent = on ? 'Pause' : 'Play';
    view.invalidate();
  }
  let resume = motion.paused; // whether to start again when the site's own pause is lifted
  const onMotion = (e) => {
    if (e.detail) resume = playing;
    if (e.detail || resume) setPlaying(!e.detail);
    if (e.detail) view.essential = false;
  };
  window.addEventListener('motionchange', onMotion);

  setPlaying(playing);
  rebuild(true);
  os.log('Time Crystal: exact state-vector run of 12 linked and 12 unlinked spins');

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

function truth() {
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'Every colour, arrow and chart comes from an exact simulation of the qubits, up to 16,384 complex numbers per ring. The circuit is the one Google ran on a superconducting processor: a kick, then random links, then random fields. The second ring is the same circuit with the links removed.'),
    el('p', {}, 'A time crystal is not a perpetual motion machine. Pulses from outside keep driving it, it takes in no net energy from them, and it cannot do work for free. What is unusual is the rhythm: many linked spins repeat every second kick and hold to that even when the kicks are wrong. ', link('https://spectrum.ieee.org/qa-creating-time-crystals-using-quantum-computers', 'Two of the researchers explain'), '.'),
    el('p', {}, 'Google’s experiment used an open chain of 20 qubits and saw the beat last for over 100 kicks. Its data put the melting point between 12% and 17% kick error. ', link('https://arxiv.org/abs/2107.13571', 'Mi et al., Nature 601, 531 (2022)'), '. A small ring like this one melts gradually, not at a sharp point. Strictly, a time crystal is a phase of very many spins. In a small ring the beat also fades by itself, over thousands of kicks.'),
    el('p', {}, 'Simplified: our qubits have no noise, the chain is closed into a ring, and the random fields span half the range Google used. To keep up, the melting chart always uses rings of 9 spins and averages six samples. Arrows show averages over many runs. One real run gives only a single string of 0s and 1s.'),
    el('p', {}, 'Every added qubit doubles this simulation. At 30 qubits it would fill 17 gigabytes of memory. Holding 50 took ', link('https://arxiv.org/abs/2511.03359', 'one of the world’s largest supercomputers'), ', with the numbers squeezed into a compressed form. A quantum processor just runs the same circuit on more qubits, which is how such phases can be studied at sizes that exact simulation cannot reach.'),
  );
}
