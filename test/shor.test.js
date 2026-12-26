import test from 'node:test';
import assert from 'node:assert/strict';
import { State, rng } from '../js/quantum/sim.js';
import {
  KEYS, bases, convergents, factorsFrom, finish, fraction, gather, interpret, inverseQft, lock, luck, multiplyIf, order,
  orderFinding, powmod, privateKey, registers, sample, theory, toNumbers, toText,
} from '../js/os/apps/shor/physics.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const qft = (s, t) => { for (const _ of inverseQft(s, t)); return s; };

test('inverse QFT equals the discrete Fourier transform and is unitary', () => {
  const t = 5;
  const Q = 1 << t;
  const columns = [];
  for (let x = 0; x < Q; x++) {
    const s = qft(new State(t).reset(x), t);
    for (let c = 0; c < Q; c++) {
      close(s.re[c], Math.cos((-2 * Math.PI * x * c) / Q) / Math.sqrt(Q));
      close(s.im[c], Math.sin((-2 * Math.PI * x * c) / Q) / Math.sqrt(Q));
    }
    columns.push(s);
  }
  columns.forEach((a, i) => columns.forEach((b, j) => {
    const [re, im] = a.inner(b);
    close(re, i === j ? 1 : 0);
    close(im, 0);
  }));
});

test('modular multiplication is a permutation: it keeps every length and can be undone', () => {
  const t = 2;
  const s = new State(t + 4);
  const rand = rng(5);
  for (let i = 0; i < s.dim; i++) { s.re[i] = rand() - 0.5; s.im[i] = rand() - 0.5; }
  s.normalize();
  const before = s.clone();
  multiplyIf(s, 1, 7, 15, t);
  close(s.norm(), 1);
  assert.ok(s.fidelity(before) < 0.9);
  multiplyIf(s, 1, 13, 15, t); // 7 · 13 = 91 = 1 mod 15
  close(s.fidelity(before), 1);
});

test('the rhythm read from the state is a^x mod N', () => {
  const run = finish(orderFinding(21, 2));
  run.rhythm.at(-1).forEach((v, x) => assert.equal(v, powmod(2, x, 21)));
  assert.deepEqual([...run.rhythm[2].slice(0, 6)], [1, 2, 4, 8, 1, 2]); // after two multiplications: a^(x mod 4)
  run.folds.forEach((f) => close(f.reduce((s, v) => s + v, 0), 1));
  run.folds[0].forEach((v) => close(v, 1 / 128));
});

test('measured distribution matches theory for every N', () => {
  [[15, 7], [15, 14], [21, 2], [21, 4], [33, 5], [35, 2]].forEach(([N, a]) => {
    const run = finish(orderFinding(N, a));
    const { count } = registers(N);
    assert.equal(run.Q, 2 ** count);
    assert.ok(run.Q >= N ** 2);
    const exact = theory(order(a, N), run.Q);
    run.p.forEach((p, c) => close(p, exact[c]));
    close(exact.reduce((s, p) => s + p, 0), 1);
  });
});

test('for N = 15, a = 7 only 0, 64, 128 and 192 of 256 can be read, one quarter each', () => {
  const { p } = finish(orderFinding(15, 7));
  p.forEach((v, c) => close(v, c % 64 === 0 ? 0.25 : 0));
});

test('samples follow the distribution', () => {
  const run = finish(orderFinding(21, 2));
  const rand = rng(11);
  const counts = new Float64Array(run.Q);
  for (let i = 0; i < 6000; i++) counts[sample(run.p, rand)] += 1 / 6000;
  gather(counts, 128).forEach((v, i) => close(v, gather(run.p, 128)[i], 0.03));
});

test('continued fractions', () => {
  assert.deepEqual(convergents(415, 93).map((f) => `${f.top}/${f.bottom}`), ['4/1', '9/2', '58/13', '415/93']);
  assert.deepEqual(fraction(171, 1024, 21), { top: 1, bottom: 6 });
  assert.deepEqual(fraction(853, 1024, 21), { top: 5, bottom: 6 });
  assert.deepEqual(fraction(512, 1024, 21), { top: 1, bottom: 2 });
  assert.deepEqual(fraction(0, 1024, 21), { top: 0, bottom: 1 });
  // Any reading within half a step of s/r gives back s/r, for every period that can occur.
  [15, 21, 33, 35].forEach((N) => {
    const Q = 2 ** registers(N).count;
    new Set(bases(N).map((a) => order(a, N))).forEach((r) => {
      for (let s = 1; s < r; s++) {
        const f = fraction(Math.round((s * Q) / r), Q, N);
        close(f.top / f.bottom, s / r, 1e-12);
      }
    });
  });
});

test('each N is factored from sampled runs, and the exact success chance is what the samples show', () => {
  [[15, 7, 3, 5], [21, 2, 3, 7], [33, 5, 3, 11], [35, 2, 5, 7]].forEach(([N, a, small, big]) => {
    const run = finish(orderFinding(N, a));
    const rand = rng(N);
    let wins = 0;
    for (let i = 0; i < 2000; i++) {
      const out = interpret(sample(run.p, rand), run);
      if (!out.ok) continue;
      wins += 1;
      assert.deepEqual([out.p, out.q].sort((x, y) => x - y), [small, big]);
      assert.equal(out.r, order(a, N));
    }
    close(wins / 2000, luck(run), 0.04);
    assert.ok(luck(run) > 0.25);
  });
});

test('why runs and bases fail', () => {
  assert.equal(interpret(0, { Q: 1024, N: 21, a: 2 }).why, 'zero');
  assert.equal(interpret(512, { Q: 1024, N: 21, a: 2 }).why, 'not-a-period'); // 1/2 hides 3/6
  assert.equal(factorsFrom(4, 3, 21).why, 'odd');
  assert.equal(factorsFrom(5, 6, 21).why, 'minus-one');
  [15, 21, 33, 35].forEach((N) => bases(N).forEach((a) => {
    const f = factorsFrom(a, order(a, N), N);
    if (f.ok) assert.equal(f.p * f.q, N);
    else assert.ok(['odd', 'minus-one'].includes(f.why));
  }));
});

test('the toy keys lock and unlock every message', () => {
  [[15, 3, 5], [21, 3, 7], [33, 3, 11], [35, 5, 7]].forEach(([N, p, q]) => {
    const { e, words } = KEYS[N];
    const plain = toNumbers(words);
    assert.ok(plain.every((m) => m > 0 && m < N));
    const locked = lock(plain, e, N);
    assert.notDeepEqual(locked, plain);
    assert.equal(toText(lock(locked, privateKey(e, p, q), N)), words);
  });
});
