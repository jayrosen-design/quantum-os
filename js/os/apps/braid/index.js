// Knot Computer: a quantum computer that stores its answer in how paths are knotted, so that shaking them can't spoil it.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { barChart } from '../../../core/charts.js';
import { el, clamp, damp } from '../../../core/util.js';
import {
  BRAIDS, jones, loops, paths, read, shake, vanish,
} from './physics.js';

const RINGS = 260;
const ROUND = 16;
const TUBE = 0.17;
const LONGEST = 14;
const COLORS = [0xd3263a, 0x0c7f8c];

const STARTS = [
  { id: 'trefoil', label: 'Trefoil knot', word: BRAIDS.trefoil, line: 'Three swaps of the middle two tie a trefoil knot.' },
  { id: 'hopf', label: 'Linked rings', word: BRAIDS.hopf, line: 'Two swaps leave two rings, each threaded through the other.' },
  { id: 'eight', label: 'Figure eight', word: BRAIDS.eight, line: 'Four swaps, one of them the other way round, tie a figure-eight knot.' },
  { id: 'five', label: 'Five-lobed knot', word: BRAIDS.five, line: 'Five swaps, and the pairs almost never vanish.' },
  { id: 'plain', label: 'Two plain rings', word: [], line: 'No swaps. The pairs always vanish, just as they came.' },
  { id: 'not', label: 'A NOT gate', word: [1, 1, 1, 2, -1, 2, -1, 2, 2], line: 'Call “both vanish” 0 and “left over” 1. This braid turns 0 into 1 more than 99% of the time.' },
];
const PLACES = ['Left', 'Middle', 'Right'];

const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
function truth() {
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'The particles are Fibonacci anyons. They can live only in flat materials, and when two of them meet they either vanish or leave one behind. Each swap multiplies the state by an exact matrix, and the chances come from the finished matrix. While the strands shake, the crossings are read again from their positions and the answer is worked out afresh. It doesn’t change, because the strands never pass through each other.'),
    el('p', {}, 'The chance of vanishing also gives a number that mathematicians use to tell knots apart, the Jones polynomial, at one particular point. The tests check it against the published formulas for four knots and links.'),
    el('p', {}, 'We found no machine that computes with natural Fibonacci anyons. Teams have built the state that would hold them out of ordinary qubits and braided them there: ', link('https://doi.org/10.1038/s41567-024-02529-6', 'on a superconducting chip in 2024'), ' and ', link('https://arxiv.org/abs/2406.12820', 'at IBM in 2025'), '. Quantinuum tied ', link('https://doi.org/10.1038/s41586-023-06934-4', 'Borromean rings with another kind of anyon'), ' on 27 trapped-ion qubits.'),
    el('p', {}, 'Simplified: the strands bend space only a little, and nothing here can create a stray pair of anyons. In a real device, heat can, and that would be an error.'),
  );
}

export function mount(root, os) {
  const state = { word: [], front: true, grown: motion.paused ? 1 : 0, shaking: 0, wanted: 0, clock: 0, playing: !motion.paused, seen: 0, fresh: true };
  let place = paths([]);

  // ---------------- markup
  const canvas = el('canvas', { 'aria-label': 'Four strands braided together, joined in pairs at both ends. Drag to turn them.' });
  const title = el('h2');
  const line = el('p');
  const now = el('p.kc-now');
  const button = (text, onclick, more = {}) => el('button.btn', { type: 'button', onclick, ...more }, text);
  const shaker = button('', () => { state.wanted = state.wanted ? 0 : 1; state.grown = 1; setPlaying(true, true); label(); }, { class: 'btn primary kc-go' });
  const picks = STARTS.map((s) => button(s.label, () => start(s, true), { class: 'btn kc-pick' }));
  const swaps = PLACES.map((name, i) => button(name, () => edit([...state.word, (state.front ? 1 : -1) * (i + 1)])));
  const sides = ['In front', 'Behind'].map((name, i) => el('button', { type: 'button', onclick: () => { state.front = !i; label(); } }, name));
  const undo = button('Undo', () => edit(state.word.slice(0, -1)));
  const force = button('Push one through another', () => {
    const at = state.word.map((w, i) => i).filter((i) => Math.abs(state.word[i]) === 2);
    const i = at[Math.floor(at.length / 2)];
    edit(state.word.map((w, k) => (k === i ? -w : w)), 'One strand was forced through another. That is the only way to change the answer.', 1);
  });
  const chance = el('b');
  const number = el('b');
  const bars = el('div');
  root.replaceChildren(el('div.app-layout', {}, el('div.app-stage.kc-stage', {}, canvas, el('div.app-over', {}, title, line), now), el(
    'div.app-side', {},
    shaker,
    el('section', {}, el('h3', {}, 'When the pairs meet again'), bars, el('div.stats', {}, el('div.stat', {}, chance, el('span', {}, 'chance that both pairs vanish')), el('div.stat', {}, number, el('span', {}, 'size of the Jones polynomial')))),
    el('section', {}, el('h3', {}, 'Start with'), el('div.kc-picks', { role: 'group', 'aria-label': 'Braids' }, picks)),
    el('section', {}, el('h3', {}, 'Swap two neighbours'), el('div.seg', { role: 'group', 'aria-label': 'Which way round' }, sides), el('div.kc-swaps', {}, swaps), el('div.btn-row', {}, undo, force, button('Run it again', () => { state.grown = 0; state.wanted = 0; setPlaying(true, true); label(); }))),
    truth(),
  )));
  const chart = barChart(bars, { label: 'Chances when the two pairs meet again', max: 1, height: 130 });

  // ---------------- scene
  const kit = createKit('light');
  const view = mountView(canvas, { tone: 'light', fov: 26, position: [0.9, 2.5, 10.8], target: [0, 0, 0], fit: 1, drag: true, shadows: true, shift: [0, -0.05] });
  const body = new THREE.Group();
  view.root.add(body);
  const paints = COLORS.map((c) => kit.paint(c, { roughness: 0.22 }));
  const index = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < ROUND; j++) {
      const [a, b] = [i * ROUND + j, i * ROUND + ((j + 1) % ROUND)];
      index.push(a, b, a + ROUND, b, b + ROUND, a + ROUND);
    }
  }
  const strands = [0, 1, 2, 3].map(() => {
    const g = new THREE.BufferGeometry();
    ['position', 'normal'].forEach((n) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array((RINGS + 1) * ROUND * 3), 3)));
    g.setIndex(index);
    const m = kit.mesh(g, paints[0]);
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  });
  const arc = new THREE.TorusGeometry(0.5, TUBE, ROUND, 40, Math.PI);
  const caps = [0, 1, 2, 3].map((i) => {
    const m = kit.mesh(arc, paints[0]);
    m.position.x = i % 2 ? 1 : -1;
    if (i < 2) m.rotation.z = Math.PI; // the first two are at the bottom
    m.castShadow = true;
    return m;
  });
  const heads = [0, 1, 2, 3].map(() => kit.mesh(new THREE.SphereGeometry(0.27, 32, 20), paints[0]));
  const sheet = kit.box(4.6, 0.03, 2, kit.paint(0xffffff, { roughness: 0.2, opacity: 0.5 }), 0.015);
  sheet.material.depthWrite = false;
  const shadow = kit.floorShadow(2.6, 0.22);
  body.add(...strands, ...caps, ...heads, sheet, shadow);

  const tall = () => Math.max(3, state.word.length) * clamp(3.6 / state.word.length, 0.46, 0.66); // long braids are packed closer
  const [p, before, after] = [[0, 0], [0, 0], [0, 0]];
  const at = (k, u, out) => shake(place(k, u, out), k, u, state.clock, state.shaking);
  const cosines = Array.from({ length: ROUND }, (_, j) => [Math.cos((2 * Math.PI * j) / ROUND), Math.sin((2 * Math.PI * j) / ROUND)]);
  /** Lay each tube along its path. The path always climbs, so “across” is a safe direction to start each ring from. */
  function bend() {
    const h = tall();
    const du = 1 / RINGS;
    strands.forEach((m, k) => {
      const pos = m.geometry.attributes.position.array;
      const nor = m.geometry.attributes.normal.array;
      for (let i = 0, v = 0; i <= RINGS; i++) {
        const u = i * du;
        at(k, u, p);
        at(k, Math.max(0, u - du), before);
        at(k, Math.min(1, u + du), after);
        const ends = i === 0 || i === RINGS ? 1 : 2;
        let [tx, ty, tz] = [after[0] - before[0], h * ends * du, after[1] - before[1]];
        if (ends === 1) [tx, ty, tz] = [0, 1, 0]; // meets the bend at the end squarely
        const t = Math.hypot(tx, ty, tz);
        tx /= t; ty /= t; tz /= t;
        const n = Math.sqrt(1 - tx * tx) || 1; // first direction: across, less its part along the path
        const [ax, ay, az] = [n, (-tx * ty) / n, (-tx * tz) / n];
        const [bx, by, bz] = [ty * az - tz * ay, tz * ax - tx * az, tx * ay - ty * ax];
        for (let j = 0; j < ROUND; j++, v += 3) {
          const [c, s] = cosines[j];
          nor[v] = c * ax + s * bx; nor[v + 1] = c * ay + s * by; nor[v + 2] = c * az + s * bz;
          pos[v] = p[0] + TUBE * nor[v]; pos[v + 1] = (u - 0.5) * h + TUBE * nor[v + 1]; pos[v + 2] = p[1] + TUBE * nor[v + 2];
        }
      }
      m.geometry.attributes.position.needsUpdate = true;
      m.geometry.attributes.normal.needsUpdate = true;
    });
  }

  // ---------------- the braid
  function edit(word, note, grown = 1) {
    if (word.length > LONGEST) { os.notify(`That is as long as this braid can get: ${LONGEST} swaps.`); return; }
    state.word = word;
    state.grown = grown;
    place = paths(word);
    const known = STARTS.find((s) => s.word.join() === word.join());
    const { of, count, order } = loops(word);
    title.textContent = known ? known.label : `${count === 1 ? 'One loop' : 'Two loops'}, ${word.length} ${word.length === 1 ? 'swap' : 'swaps'}`;
    line.textContent = note || `${known ? known.line : 'Four particles are made in two pairs, moved round each other, and brought back together.'} Time runs upwards.`;
    picks.forEach((b, i) => b.setAttribute('aria-pressed', String(STARTS[i] === known)));
    strands.forEach((m, k) => { m.material = paints[of[k]]; heads[k].material = paints[of[k]]; });
    caps.forEach((m, i) => { m.material = paints[of[i < 2 ? 2 * i : order[2 * (i - 2)]]]; });
    const h = tall();
    caps.forEach((m, i) => { m.position.y = (i < 2 ? -h : h) / 2; });
    shadow.position.y = -h / 2 - 0.85;
    state.fit = Math.min(1, 3.75 / (h + 1.5));
    undo.disabled = !word.length;
    force.disabled = !word.some((w) => Math.abs(w) === 2);
    state.fresh = true;
    answer(word);
    view.invalidate();
  }
  function start(s, byVisitor) {
    state.wanted = 0;
    edit(s.word, '', 0);
    setPlaying(state.playing || byVisitor, byVisitor);
    if (!state.playing) state.grown = 1;
    label();
    os.log(`Knot Computer: ${s.label.toLowerCase()}, braid ${s.word.join(' ') || 'empty'}`);
  }
  /** Work out the chances from a braid: the one that was asked for, or the one read back from the moving strands. */
  function answer(word) {
    const v = vanish(word);
    const text = v > 0.9995 ? '100%' : `${(100 * v).toFixed(1)}%`;
    if (chance.textContent !== text) {
      chance.textContent = text;
      number.textContent = jones(word).toFixed(3);
      chart.set([{ label: 'Both vanish', value: v }, { label: 'Left over', value: 1 - v }]);
    }
  }
  function label() {
    shaker.textContent = state.wanted ? 'Hold them still' : 'Shake the strands';
    sides.forEach((b, i) => b.setAttribute('aria-pressed', String(state.front === !i)));
  }
  function setPlaying(on, byVisitor) {
    state.playing = on;
    if (byVisitor) view.essential = on;
    view.invalidate();
  }

  view.update = ({ dt }) => {
    if (state.playing && dt) {
      state.clock += dt;
      state.grown = Math.min(1, state.grown + dt / (1.4 + 0.42 * state.word.length));
      body.rotation.y = 0.35 * Math.sin(state.clock * 0.35);
    }
    state.shaking = dt ? damp(state.shaking, state.wanted, 2.2, dt) : state.wanted;
    if (state.shaking < 0.002) state.shaking = 0;
    if (state.fresh || state.shaking || state.was) bend();
    state.was = state.shaking > 0;
    state.fresh = false;
    if (state.clock - state.seen > 0.35 || state.clock < state.seen) {
      state.seen = state.clock;
      const word = state.shaking ? read(at, 500) : state.word;
      answer(word);
      const more = word.length - state.word.length;
      now.textContent = state.grown < 1 ? 'Moving the particles round each other'
        : state.shaking ? `${word.length} crossings right now, ${more ? `${more} of them undone by others` : 'all of them needed'}. Same answer.` : `${word.length} crossings`;
    }
    const done = state.grown >= 1;
    const u = state.grown;
    strands.forEach((m, k) => {
      m.geometry.setDrawRange(0, Math.ceil(u * RINGS) * ROUND * 6);
      at(k, u, p);
      heads[k].position.set(p[0], (u - 0.5) * tall(), p[1]);
      heads[k].visible = !done;
    });
    caps[2].visible = done;
    caps[3].visible = done;
    sheet.visible = !done;
    sheet.position.y = (u - 0.5) * tall();
    const fit = dt ? damp(body.scale.x, state.fit, 6, dt) : state.fit;
    body.scale.setScalar(clamp(fit, 0.1, 1));
    view.root.rotation.set(view.spin.x, view.spin.y, 0);
  };

  const onMotion = (e) => { if (!view.essential) { setPlaying(!e.detail); if (e.detail) state.grown = 1; } };
  window.addEventListener('motionchange', onMotion);
  start(STARTS[0]);
  body.scale.setScalar(state.fit);

  return {
    setActive(on) { view.setActive(on); },
    destroy() {
      window.removeEventListener('motionchange', onMotion);
      view.destroy();
    },
  };
}
