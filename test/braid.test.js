import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../js/quantum/sim.js';
import {
  BRAIDS, GOLDEN, LETTERS, RECOUPLE, jones, loops, matrix, paths, product, read, shake, vanish,
} from '../js/os/apps/braid/physics.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const same = (m, k, what, tol = 1e-9) => m.forEach((v, i) => { near(v[0], k[i][0], tol, what); near(v[1], k[i][1], tol, what); });

test('changing the order of fusing twice gets back to the start, and every swap undoes its opposite', () => {
  const one = matrix([]);
  same(product(RECOUPLE, RECOUPLE), one, 'F squared');
  [1, 2, 3].forEach((i) => same(product(LETTERS[i], LETTERS[-i]), one, `swap ${i}`));
});

test('braids that can be slid into each other give the same matrix', () => {
  same(matrix([1, 2, 1]), matrix([2, 1, 2]), 'Yang–Baxter');
  same(matrix([2, 3, 2]), matrix([3, 2, 3]), 'Yang–Baxter');
  same(matrix([1, 3]), matrix([3, 1]), 'swaps far apart');
  const m = matrix([1, 2]);
  const other = matrix([2, 1]);
  assert.ok(m.some((v, i) => Math.hypot(v[0] - other[i][0], v[1] - other[i][1]) > 0.1), 'but order matters otherwise');
});

test('the chance of vanishing gives the Jones polynomial of the knot, from its published formula', () => {
  const V = (powers) => { // Σ c tᵖ at t = e^{2πi/5}
    const [r, i] = powers.reduce(([a, b], [c, p]) => [a + c * Math.cos((2 * Math.PI * p) / 5), b + c * Math.sin((2 * Math.PI * p) / 5)], [0, 0]);
    return Math.hypot(r, i);
  };
  near(jones(BRAIDS.trefoil), V([[1, 1], [1, 3], [-1, 4]]), 1e-9, 'trefoil');
  near(jones(BRAIDS.hopf), V([[1, 0.5], [1, 2.5]]), 1e-9, 'two linked rings');
  near(jones(BRAIDS.eight), V([[1, 2], [-1, 1], [1, 0], [-1, -1], [1, -2]]), 1e-9, 'figure eight');
  near(jones(BRAIDS.five), V([[1, 2], [1, 4], [-1, 5], [1, 6], [-1, 7]]), 1e-9, 'five-lobed knot');
  near(jones([2]), 1, 1e-9, 'one twist leaves a plain ring');
  near(jones([]), GOLDEN, 1e-9, 'two separate rings');
  [1, -3, 3, -1, 1].reduce((w, g) => { near(vanish([...w, g]), vanish(w), 1e-9, 'twisting a pair on its own changes nothing'); return [...w, g]; }, BRAIDS.trefoil);
});

test('the paths tie the number of loops they should', () => {
  const count = (w) => loops(w).count;
  assert.deepEqual([count([]), count([2]), count(BRAIDS.hopf), count(BRAIDS.trefoil), count(BRAIDS.eight), count(BRAIDS.five)], [2, 1, 2, 1, 1, 1]);
});

test('shaking the strands changes the crossings but never the answer', () => {
  const rand = rng(8);
  let extra = 0;
  for (let trial = 0; trial < 12; trial++) {
    const word = Array.from({ length: 1 + Math.floor(rand() * 9) }, () => (rand() < 0.5 ? 1 : -1) * (1 + Math.floor(rand() * 3)));
    const place = paths(word);
    assert.deepEqual(read(place).sort(), word.slice().sort(), 'at rest, the same crossings are read back');
    for (let t = 0; t < 40; t += 7.3) {
      const seen = read((k, u, out) => shake(place(k, u, out), k, u, t, 1));
      same(matrix(seen), matrix(word), `word ${word}, time ${t}`, 1e-9);
      extra += seen.length - word.length;
    }
  }
  assert.ok(extra > 100, `${extra} extra crossings came and went`);
});

test('shaken strands always keep a clear distance from each other', () => {
  const place = paths(BRAIDS.eight);
  let least = 9;
  for (let t = 0; t < 60; t += 0.9) {
    for (let u = 0; u <= 1; u += 0.01) {
      const p = [0, 1, 2, 3].map((k) => shake(place(k, u, [0, 0]), k, u, t, 1).slice());
      for (let a = 0; a < 4; a++) for (let b = 0; b < a; b++) least = Math.min(least, Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]));
    }
  }
  assert.ok(least > 0.4, `closest approach ${least}`);
});
