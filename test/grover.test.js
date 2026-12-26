import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../js/quantum/sim.js';
import {
  Search, bestRounds, chanceAfter, mean, oneByOneAverage, oneByOneChance, shuffled,
} from '../js/os/apps/grover/physics.js';

const close = (a, b, eps = 1e-10) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

test('success probability follows sin²((2k+1)θ) for every size, well past the best point', () => {
  for (let n = 3; n <= 10; n++) {
    const s = new Search(n, [2 ** n - 3]);
    close(s.chance(), 1 / 2 ** n);
    for (let k = 1; k <= 2 * bestRounds(n) + 3; k++) close(s.round().chance(), chanceAfter(k, n));
    close(s.state.norm(), 1);
  }
});

test('several marked items follow the same law and share the chance equally', () => {
  [[4, [1, 6]], [6, [0, 9, 33, 63]], [8, [5, 200]], [3, [2, 7]]].forEach(([n, marked]) => {
    const s = new Search(n, marked);
    for (let k = 1; k <= 12; k++) {
      close(s.round().chance(), chanceAfter(k, n, marked.length));
      marked.forEach((i) => close(s.state.re[i], s.state.re[marked[0]]));
    }
  });
});

test('known exact values', () => {
  close(chanceAfter(1, 2), 1); // one in four: a single check is certain
  close(chanceAfter(1, 4, 4), 1);
  close(chanceAfter(2, 3), 121 / 128); // the 94.5% of three-qubit Grover
  close(chanceAfter(1, 3), 25 / 32);
});

test('best number of rounds beats its neighbours and the published values', () => {
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10].map((n) => bestRounds(n)), [2, 3, 4, 6, 8, 12, 17, 25]);
  for (let n = 3; n <= 10; n++) {
    [1, 2].forEach((m) => {
      const k = bestRounds(n, m);
      const p = chanceAfter(k, n, m);
      assert.ok(p >= chanceAfter(k + 1, n, m) - 1e-12);
      if (k > 0) assert.ok(p >= chanceAfter(k - 1, n, m) - 1e-12);
    });
  }
  // Quadratic: four times the items, about twice the checks.
  assert.ok(Math.abs(bestRounds(10) / bestRounds(8) - 2) < 0.1);
});

test('the oracle flips only the marked sign and the gate-built mirror is exactly 2·mean − a', () => {
  const s = new Search(6, [41, 12]);
  s.round();
  const before = s.amplitudes();
  const flipped = s.oracle().amplitudes();
  before.forEach((a, i) => close(flipped[i], i === 41 || i === 12 ? -a : a));
  const m = mean(flipped);
  s.diffuse().amplitudes().forEach((a, i) => close(a, 2 * m - flipped[i]));
  s.state.im.forEach((x) => close(x, 0));
});

test('looking samples the state and collapses it', () => {
  const rand = rng(7);
  let hits = 0;
  for (let i = 0; i < 400; i++) {
    const s = new Search(5, [19]);
    s.round();
    const item = s.look(rand);
    close(s.state.re[item], 1);
    if (item === 19) hits += 1;
  }
  assert.ok(Math.abs(hits / 400 - chanceAfter(1, 5)) < 0.08, `${hits / 400} vs ${chanceAfter(1, 5)}`);
});

test('one-by-one search: exact chance and average', () => {
  close(oneByOneChance(25, 10), 25 / 1024);
  close(oneByOneChance(8, 3), 1);
  close(oneByOneChance(1, 4, 4), 4 / 16);
  const [n, m] = [5, 2];
  let average = 0;
  for (let k = 0; k < 2 ** n; k++) average += 1 - oneByOneChance(k, n, m);
  close(average, oneByOneAverage(n, m));
  const order = shuffled(256, rng(3));
  assert.equal(new Set(order).size, 256);
});
