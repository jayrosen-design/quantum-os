// Quantum Search: a field of lights, one per item. Height is amplitude; below the plane means a flipped sign.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { lineChart } from '../../../core/charts.js';
import {
  clamp, damp, el, lerp, phaseHex, ramp,
} from '../../../core/util.js';
import { bits } from '../../../quantum/sim.js';
import {
  Search, bestRounds, chanceAfter, mean, oneByOneAverage, oneByOneChance, shuffled,
} from './physics.js';

const MAX = 1024;
const SPAN = 11; // width of the field, in scene units
const TALL = 4.7; // height of a certain answer
const num = (x) => Math.round(x).toLocaleString('en-US');
const percent = (p) => (p > 0.9995 && p < 1 ? '>99.9%' : `${(p * 100).toFixed(1)}%`);

/** Rows and columns of the field, and where each item stands. */
function layout(n) {
  const cols = 2 ** Math.ceil(n / 2);
  const rows = 2 ** Math.floor(n / 2);
  const pitch = Math.min(1.7, SPAN / cols);
  return {
    cols, rows, pitch, width: Math.min(0.56, pitch * 0.52),
    x: (i) => ((i % cols) - (cols - 1) / 2) * pitch,
    z: (i) => (Math.floor(i / cols) - (rows - 1) / 2) * pitch,
  };
}

/** The 3D field. set(heights, phases…) writes it; nothing is allocated after this function returns. */
function buildField(kit) {
  const object = new THREE.Group();
  const shaft = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const shade = new Float32Array(shaft.attributes.position.count * 3);
  for (let i = 0; i < shade.length; i += 3) shade.fill(shaft.attributes.position.getY(i / 3) > 0.5 ? 0.85 : 0.04, i, i + 3);
  shaft.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const blank = Array.from({ length: MAX }, () => ({ p: [0, 0, 0], c: 0xffffff }));
  const bodies = kit.instances(shaft, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.3 }), blank);
  const caps = kit.instances(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), blank);
  [bodies, caps].forEach((m) => {
    m.castShadow = false;
    m.receiveShadow = false;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  });

  const zero = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    color: 0x9fb4dd, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide,
  }));
  const average = new THREE.Mesh(zero.geometry, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  }));
  const rim = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => new THREE.Vector3(x, 0, z))),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }),
  );
  average.add(rim);
  object.add(bodies, caps, zero, average);

  const spots = Array.from({ length: 4 }, () => {
    const beam = kit.beam([0, 0, 0], [0, 1, 0], { r: 0.05 });
    const glow = kit.glow(0xffffff, 1, 0);
    [beam, glow].forEach((o) => { // drawn through the crowd, in its true colour, so a flipped item is never lost
      o.material.depthTest = false;
      o.material.blending = THREE.NormalBlending;
    });
    object.add(beam, glow);
    return { beam, glow };
  });

  const wheel = Array.from({ length: 33 }, (_, i) => new THREE.Color(phaseHex((i / 32) * Math.PI, 0.72)));
  const white = new THREE.Color(0xffffff);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let grid = layout(10);

  return {
    object,
    bodies,
    average,
    get grid() { return grid; },
    resize(n) {
      grid = layout(n);
      const [w, d] = [grid.cols * grid.pitch + 0.3, grid.rows * grid.pitch + 0.3];
      zero.scale.set(w, 1, d);
      average.scale.set(w + 0.5, 1, d + 0.5);
      bodies.count = 2 ** n;
      caps.count = 2 ** n;
    },
    /** values: signed heights before scaling; turn(i): phase from 0 to π for the colour; light(i): 0 to 1. */
    write(values, scale, turn, light) {
      const w = grid.width;
      const lid = Math.min(0.07, w * 0.35);
      for (let i = 0; i < values.length; i++) {
        const h = values[i] * scale;
        const tall = Math.max(0.004, Math.abs(h));
        const sign = h < 0 ? -1 : 1;
        const [x, z] = [grid.x(i), grid.z(i)];
        m.makeScale(w, tall, w);
        if (sign < 0) { m.elements[5] = -tall; m.elements[10] = -w; } // half turn about x: hangs below the plane
        m.setPosition(x, 0, z);
        bodies.setMatrixAt(i, m);
        m.makeScale(w * 1.02, lid, w * 1.02).setPosition(x, h + sign * lid * 0.5, z);
        caps.setMatrixAt(i, m);
        const bright = light(i, tall);
        c.copy(wheel[Math.round(clamp(turn(i) / Math.PI) * 32)]).multiplyScalar(bright);
        bodies.setColorAt(i, c);
        c.multiplyScalar(1.25).lerp(white, 0.3 * bright);
        caps.setColorAt(i, c);
      }
      [bodies, caps].forEach((o) => { o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; });
    },
    /** Light pins that keep the marked items findable in a crowd. */
    mark(items, values, scale, turn) {
      spots.forEach(({ beam, glow }, k) => {
        const on = k < items.length;
        beam.visible = on;
        glow.visible = on;
        if (!on) return;
        const i = items[k];
        const h = values[i] * scale;
        const up = h < 0 ? -1 : 1;
        const color = wheel[Math.round(clamp(turn(i) / Math.PI) * 32)];
        beam.set([grid.x(i), 0, grid.z(i)], [grid.x(i), h + up * 0.7, grid.z(i)]);
        beam.scale.x = clamp(grid.width * 0.62, 0.09, 0.24);
        beam.scale.z = beam.scale.x;
        beam.material.uniforms.c.value.copy(color);
        beam.material.blending = up > 0 ? THREE.AdditiveBlending : THREE.NormalBlending;
        beam.intensity(up > 0 ? 0.7 : 0.85);
        glow.position.set(grid.x(i), h, grid.z(i));
        glow.material.color.copy(color);
        glow.material.opacity = 0.85;
        glow.scale.setScalar(1.1 + Math.abs(h) * 0.4);
      });
    },
    setAverage(y, opacity) {
      average.position.y = y;
      average.visible = opacity > 0.01;
      average.material.opacity = opacity * 0.16;
      rim.material.opacity = opacity * 0.85;
    },
  };
}

export function mount(root, os) {
  let n = 10;
  let many = 1;
  let marked = [677];
  let search = new Search(n, marked);
  let shown = search.amplitudes(); // what the field displays right now
  let move = null; // { kind, from, to, about, t, time }
  let playing = false;
  let goal = 0;
  let found = null; // item read by the last look
  let trail = [];
  let route = [];
  let opened = 0;
  let clock = 0;
  let chase = false; // the one-by-one search keeps going after the quantum one stops
  let dirty = true;
  let scale = 1;
  let plane = 0; // how visible the average is

  // ---- page ----
  const canvas = el('canvas', { role: 'img', 'aria-label': 'A field of lights, one for each item. Drag to turn it, or click a light to hide the item there.' });
  const caption = el('p');
  const tag = el('div.pin', { hidden: true });
  const averageTag = el('div.pin.average', { hidden: true }, 'average');
  const mini = el('canvas', { 'aria-hidden': 'true' });
  const rival = el('p');
  const main = el('button.btn.primary', { type: 'button', onclick: () => press() });
  const one = el('button.btn', { type: 'button', onclick: () => step() }, 'One check');
  const look = el('button.btn', { type: 'button', onclick: () => measure() }, 'Look now');
  const again = el('button.btn', { type: 'button', onclick: () => reset() }, 'Start over');
  const stat = (label) => { const b = el('b'); return { b, node: el('div.stat', {}, b, el('span', {}, label)) }; };
  const chance = stat('chance a look finds it');
  const checks = stat('checks used');
  const chartHost = el('div');
  const sizeOut = el('output');
  const size = el('input', { type: 'range', min: 3, max: 10, step: 1, value: n, 'aria-label': 'Number of qubits', oninput: () => setup(Number(size.value)) });
  const spotOut = el('output.mono');
  const spot = el('input', { type: 'range', min: 0, max: 2 ** n - 1, step: 1, value: marked[0], 'aria-label': 'Hidden item', oninput: () => hide(Number(spot.value)) });
  const manyButtons = [1, 2, 4].map((k) => el('button', { type: 'button', onclick: () => { many = k; hide(marked[0]); } }, String(k)));
  const speed = el('p.hint');
  const result = el('p.hint', { role: 'status' });

  root.append(el(
    'div.app-layout', {},
    el(
      'div.app-stage', {}, canvas, averageTag, tag,
      el('div.app-over', {}, el('h2', {}, 'Find one light in the field'), caption),
      el('div.rival', {}, mini, rival),
    ),
    el(
      'div.app-side', {}, main, el('div.btn-row', {}, one, look, again), result,
      el('div.stats', {}, chance.node, checks.node), chartHost,
      el(
        'div.fields', {},
        el('label.field', {}, 'Items to search', sizeOut, size),
        el('label.field', {}, 'Hidden at', spotOut, spot),
        el('p.hint', {}, 'You can also click any light to hide the item there.'),
        el('div.field', {}, 'How many are hidden', el('span'), el('div.seg', { role: 'group', 'aria-label': 'How many items are hidden' }, manyButtons)),
      ),
      speed,
      el('details.truth', {
        html: `<summary>What’s real here</summary>
        <ul>
        <li><b>Exact:</b> every height comes from a full simulation of up to 10 qubits, run gate by gate. The dashed line is the formula sin²((2k+1)θ), and the solid line is what the simulated qubits did.</li>
        <li><b>Simplified:</b> the glide between two steps is drawn, not computed. The view zooms out as the target grows, so compare heights within one picture, not between pictures. There is no noise. You can see all the amplitudes; on a real machine nobody can. You only get to look once, and looking gives one item.</li>
        <li><b>“One check”</b> means one use of the rule that recognises the hidden item. Counting checks is the fair comparison. A real machine also needs each check to be fast and nearly error free.</li>
        <li><b>The speed-up is quadratic.</b> <a href="https://arxiv.org/abs/quant-ph/9605043" target="_blank" rel="noopener">Lov Grover found it in 1996</a>, and <a href="https://arxiv.org/abs/quant-ph/9701001" target="_blank" rel="noopener">no quantum method can beat that square root</a> when all you can do is check items. A 2023 study argues that <a href="https://arxiv.org/abs/2307.00523" target="_blank" rel="noopener">a quadratic gain alone is too small</a> to be practical.</li>
        <li><b>In the lab:</b> a trapped-ion computer ran the <a href="https://arxiv.org/abs/1703.10535" target="_blank" rel="noopener">complete search on 3 qubits, 8 items, in 2017</a>. IBM chips later beat one-by-one odds with <a href="https://arxiv.org/abs/2211.04543" target="_blank" rel="noopener">up to 5 qubits, 32 items</a>. In 2026 a team reported <a href="https://arxiv.org/abs/2604.23228" target="_blank" rel="noopener">picking out one item in 64 on an IBM Heron chip</a>. Bigger searches need error correction, because noise washes out the peak you see here.</li>
        </ul>`,
      }),
    ),
  ));
  const chart = lineChart(chartHost, {
    label: 'Chance of finding the hidden item against checks used', min: 0, max: 100, unit: '%', height: 168, xLabel: 'Checks used',
  });

  // ---- scene ----
  const kit = createKit('dark');
  const field = buildField(kit);
  const view = mountView(canvas, {
    tone: 'dark', fov: 28, position: [0, 6.6, 19], target: [0, 1.0, 0], fit: 1.42, drag: true, update: tick,
  });
  view.scene.fog = new THREE.Fog(0x12141a, 22, 40);
  view.root.add(field.object);
  view.spin.y = -0.5;
  const at = new THREE.Vector3();

  const best = () => bestRounds(n, many);
  const items = () => 2 ** n;

  function place(node, x, y, z, dx, dy) {
    const p = view.project(view.root.localToWorld(at.set(x, y, z)));
    const { w, h } = view.size;
    const left = clamp(p.x + dx, 8, w - node.offsetWidth - 8);
    const top = clamp(p.y + dy, 8, h - node.offsetHeight - 8);
    node.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }

  view.afterDraw = () => {
    const i = found ?? marked[0];
    tag.hidden = false;
    // A sign flip leaves the chance alone, so the label holds still while the light swings through zero.
    const p = (move && move.kind === 'flip' ? move.from[i] : shown[i]) ** 2;
    tag.textContent = found === null ? `item ${num(i)}: ${percent(p)}` : `item ${num(i)}`;
    const h = shown[i] * scale;
    place(tag, field.grid.x(i), h, field.grid.z(i), 14, h < 0 ? 4 : -26);
    averageTag.hidden = plane < 0.3;
    if (!averageTag.hidden) place(averageTag, -field.average.scale.x / 2, field.average.position.y, field.average.scale.z / 2, 6, -22);
  };

  // ---- words and numbers ----
  function say(text) { caption.textContent = text; }

  function explain() {
    const k = search.rounds;
    const b = best();
    const target = many > 1 ? 'hidden items' : 'hidden item';
    if (found !== null) {
      const right = marked.includes(found);
      say(right
        ? `The field collapsed onto item ${num(found)}, and that is ${many > 1 ? 'one of the hidden ones' : 'the hidden one'}.`
        : `The field collapsed onto item ${num(found)}. That is not it. The odds were ${percent(chanceAfter(k, n, many))}, so a miss was ${k < b ? 'likely this early' : 'always possible'}.`);
    } else if (move && move.kind === 'flip') {
      say(`Check: the rule says yes to the ${target}, so ${many > 1 ? 'their signs flip and they hang' : 'its sign flips and it hangs'} below the plane.`);
    } else if (move && move.kind === 'mirror') {
      say(`Mirror every light about the average. The flipped ${many > 1 ? 'ones swing' : 'one swings'} ${k > b ? 'back down' : 'up'}, and the rest ${k > b ? 'come back' : 'sink a little'}.`);
    } else if (k === 0) {
      say(`Each light is one item. The computer starts with all ${num(items())} equally likely and no idea which one you hid.`);
    } else if (k === b) {
      say(`Stop here. After ${k} ${k === 1 ? 'check' : 'checks'} a look finds it ${percent(search.chance()).replace('>', 'over ')} of the time. More checks make it worse.`);
    } else if (k > b) {
      say('Too far. Each extra check now turns the state past the answer, so the light falls again.');
    } else {
      say(`${k} of ${b} checks done. The flips and mirrors keep adding height to the ${target}.`);
    }
  }

  function numbers() {
    const k = search.rounds;
    chance.b.textContent = percent(found === null ? search.chance() : chanceAfter(k, n, many));
    checks.b.textContent = `${k}`;
    const last = 4 * Math.ceil(Math.max(2 * best() + 2, k) / 4); // whole numbers at every tick
    const upTo = (f) => Array.from({ length: last + 1 }, (_, i) => [i, f(i) * 100]);
    chart.set([
      { name: 'Quantum so far', color: 'var(--c1)', points: trail.map((p, i) => [i, p * 100]) },
      { name: 'By formula', color: 'var(--c1)', dash: true, points: upTo((i) => chanceAfter(i, n, many)) },
      { name: 'One by one', color: 'var(--c2)', points: upTo((i) => oneByOneChance(Math.min(i, items()), n, many)) },
    ], { mark: k });
    main.textContent = playing ? 'Pause' : found !== null ? 'Hide it again and search'
      : k === best() ? 'Look at the answer' : k > best() ? 'Start over' : k ? 'Keep searching' : 'Start the search';
    look.disabled = found !== null;
    one.disabled = found !== null;
    explain();
  }

  function settings() {
    sizeOut.textContent = `${num(items())} (${n} qubits)`;
    spotOut.textContent = `|${bits(marked[0], n)}⟩`;
    spot.max = items() - 1;
    spot.value = marked[0];
    manyButtons.forEach((b, i) => {
      b.setAttribute('aria-pressed', [1, 2, 4][i] === many);
      b.disabled = [1, 2, 4][i] * 4 > items();
    });
    const slow = oneByOneAverage(n, many);
    speed.textContent = `Opening items one by one takes ${num(slow)} checks on average. The quantum search needs ${best()}. That is a square-root saving: four times as many items cost only twice as many quantum checks.`;
  }

  // ---- one-by-one search ----
  const ink = mini.getContext('2d');
  function drawRival() {
    const { cols, rows } = field.grid;
    const cell = 2 * Math.min(12, Math.floor((root.clientWidth < 760 ? 72 : 100) / cols)); // two canvas pixels per CSS pixel
    const [w, h] = [cols * cell, rows * cell];
    if (mini.width !== w || mini.height !== h) { mini.width = w; mini.height = h; mini.style.width = `${w / 2}px`; }
    ink.clearRect(0, 0, w, h);
    const box = (i, color) => { ink.fillStyle = color; ink.fillRect((i % cols) * cell, Math.floor(i / cols) * cell, cell - 2, cell - 2); };
    for (let i = 0; i < items(); i++) box(i, '#3a3f49');
    for (let k = 0; k < opened; k++) box(route[k], '#b9bfcb');
    const hit = opened > 0 && marked.includes(route[opened - 1]);
    if (opened) box(route[opened - 1], hit ? '#35b58f' : '#ffffff');
    rival.replaceChildren(
      el('b', {}, `${num(opened)} of ${num(items())}`),
      hit ? 'One by one: found it at last' : opened ? 'opened one by one, not found yet' : 'One by one: waiting to start',
    );
    return hit;
  }
  function openOne() {
    if (opened >= items() || marked.includes(route[opened - 1])) { chase = false; return; }
    opened += 1;
  }

  // ---- actions ----
  function wake(byVisitor) {
    if (byVisitor) view.essential = true;
    view.invalidate();
  }

  function begin(kind) {
    const from = shown;
    let to;
    let about = 0;
    if (kind === 'flip') {
      to = search.oracle().amplitudes();
      openOne();
      drawRival();
    } else if (kind === 'mirror') {
      about = mean(from);
      to = search.diffuse().amplitudes();
    }
    const k = search.rounds;
    const time = k <= 1 ? 1.5 : k === 2 ? 0.9 : 0.36;
    move = { kind, from, to, about, t: 0, time, rest: k <= 1 ? 0.7 : k === 2 ? 0.3 : 0.05 };
    shown = Float64Array.from(from);
    explain();
  }

  function land() {
    const { kind, to } = move;
    shown = to;
    move = null;
    dirty = true;
    if (kind === 'flip') { begin('mirror'); return; }
    if (kind === 'mirror') {
      trail.push(search.chance());
      if (playing && search.rounds < goal) { numbers(); begin('flip'); return; }
      if (playing || search.rounds === best()) chase = true;
      playing = false;
      if (search.rounds === best()) os.log(`Quantum search: ${search.rounds} checks, ${percent(search.chance())} chance`);
    }
    numbers();
  }

  function settle() { // finish whatever is moving, at once
    playing = false;
    while (move) {
      if (move.kind === 'flip') { shown = move.to; begin('mirror'); } else land();
    }
  }

  function play(byVisitor = true) {
    if (found !== null || search.rounds >= best()) reset();
    playing = true;
    goal = best();
    if (!move) begin('flip');
    numbers();
    wake(byVisitor);
  }

  function step() {
    settle();
    goal = search.rounds + 1;
    begin('flip');
    numbers();
    wake(true);
  }

  function measure() {
    settle();
    const from = shown;
    found = search.look();
    move = { kind: 'look', from, to: search.amplitudes(), about: 0, t: 0, time: 0.9, rest: 0 };
    shown = Float64Array.from(from);
    const right = marked.includes(found);
    result.textContent = right ? `Found. One ordinary check of item ${num(found)} confirms it.` : `Item ${num(found)} is wrong. Looking destroyed the pattern, so the search has to start again.`;
    chase = true;
    numbers();
    wake(true);
  }

  function reset() {
    move = null;
    playing = false;
    found = null;
    chase = false;
    opened = 0;
    route = shuffled(items());
    search = new Search(n, marked);
    shown = search.amplitudes();
    trail = [search.chance()];
    result.textContent = '';
    dirty = true;
    settings();
    drawRival();
    numbers();
    view.invalidate();
  }

  function hide(i) {
    const first = clamp(i, 0, items() - 1);
    const gap = Math.floor(items() * 0.381) | 1; // spread the others over the field, never in one column
    marked = Array.from({ length: many }, (_, k) => (first + k * gap) % items());
    reset();
  }

  function setup(size2) {
    const share = marked[0] / items();
    n = size2;
    while (many * 4 > items()) many /= 2;
    field.resize(n);
    view.camera.position.set(0, 6.6, 19).multiplyScalar(n < 5 ? 0.8 : 1); // step in for a small field
    hide(Math.floor(share * items()));
  }

  function press() {
    if (playing) { playing = false; goal = search.rounds; numbers(); return; }
    if (found !== null) { hide(Math.floor(Math.random() * items())); play(); return; }
    if (search.rounds === best() && !move) { measure(); return; }
    if (search.rounds > best()) { reset(); return; }
    play();
  }

  // ---- frame loop ----
  const turn = (i) => {
    if (move && move.kind === 'flip' && marked.includes(i)) {
      const u = Math.PI * ramp(move.t / move.time, 0, 1);
      return move.from[i] < 0 ? Math.PI - u : u;
    }
    return shown[i] < 0 ? Math.PI : 0;
  };

  let focus = 0; // dims the crowd while the hidden item is being flipped
  const light = (i, tall) => {
    const own = found === null ? marked.includes(i) : i === found;
    return own ? 1 : (0.24 + 0.56 * Math.sqrt(clamp((tall / TALL) * 2.4))) * (1 - 0.55 * focus);
  };
  function tick({ dt }) {
    if (!motion.paused) view.spin.y += dt * 0.035;
    if (move) {
      move.t += dt;
      const { kind, from, to, about } = move;
      const swing = Math.cos(Math.PI * ramp(move.t / move.time, 0, 1)); // 1 → −1
      for (let i = 0; i < shown.length; i++) {
        shown[i] = kind === 'mirror' ? about + (from[i] - about) * swing : lerp(to[i], from[i], (swing + 1) / 2);
      }
      dirty = true;
      plane = kind === 'mirror' ? 1 : plane;
      if (kind !== 'look') field.setAverage((kind === 'mirror' ? about : mean(shown)) * scale, plane);
      if (move.t >= move.time + move.rest) land();
    }
    if (!move || move.kind === 'look') { plane = damp(plane, 0, 3, dt); field.setAverage(field.average.position.y, plane); }
    if (chase) {
      clock += dt * clamp(items() / 9, 4, 90);
      while (clock > 1 && chase) { clock -= 1; openOne(); }
      if (drawRival()) chase = false;
    }
    const aim = move && move.kind === 'flip' ? 1 : 0;
    if (Math.abs(focus - aim) > 0.005) { focus = damp(focus, aim, 6, dt); dirty = true; }
    if (dirty) paint();
    const gaze = 0.9 + 0.95 * clamp((Math.max(...marked.map((i) => shown[i] * scale), 0) - 1) / 3.5);
    view.target.y = damp(view.target.y, gaze, 2.5, dt);
    if (!move && !chase && plane < 0.02 && focus < 0.02 && Math.abs(view.target.y - gaze) < 0.02) view.essential = false;
  }

  function paint() {
    let top = 0;
    for (let i = 0; i < shown.length; i++) top = Math.max(top, Math.abs(shown[i]));
    const even = 1 / Math.sqrt(items());
    const base = 0.42 + 0.34 * field.grid.pitch;
    scale = (base + (TALL - base) * clamp((top - even) / (1 - even)) ** 0.8) / top;
    field.write(shown, scale, turn, light);
    field.mark(found === null ? marked : [found], shown, scale, turn);
    dirty = Boolean(move);
  }

  // ---- click a light to hide the item there ----
  const ray = new THREE.Raycaster();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), view.camera);
    field.bodies.boundingSphere = null;
    const [hit] = ray.intersectObject(field.bodies);
    if (hit) hide(hit.instanceId);
  });

  setup(n);
  if (!motion.paused) play(false);

  return {
    destroy() { view.destroy(); root.replaceChildren(); },
    setActive(on) { view.setActive(on); },
  };
}
