import test from 'node:test';
import assert from 'node:assert/strict';
import { State, rng } from '../js/quantum/sim.js';
import {
  Estimator, correct, crossing, decode, lightestExplanation, logicalParity, makeCode, matchingGraph, minWeightMatching,
  strike, syndrome,
} from '../js/os/apps/surfacecode/physics.js';

const overlap = (a, b) => a.filter((q) => b.includes(q)).length;
const flipsOf = (code, qs) => { const f = new Uint8Array(code.n); qs.forEach((q) => { f[q] ^= 1; }); return f; };
const setup = (d) => { const code = makeCode(d); return { code, graph: matchingGraph(code) }; };

test('the code has d² data qubits and d² − 1 checks that all commute', () => {
  [3, 5, 7, 9].forEach((d) => {
    const { z, x, checks, n } = makeCode(d);
    assert.equal(checks.length, d * d - 1);
    assert.equal(z.length, x.length);
    assert.equal(n, d * d);
    z.forEach((a) => x.forEach((b) => assert.equal(overlap(a.qubits, b.qubits) % 2, 0)));
  });
});

test('the logical operators commute with every check and anticommute with each other', () => {
  [3, 5, 7].forEach((d) => {
    const { z, x, logicalX, logicalZ } = makeCode(d);
    z.forEach((k) => assert.equal(overlap(k.qubits, logicalX) % 2, 0));
    x.forEach((k) => assert.equal(overlap(k.qubits, logicalZ) % 2, 0));
    assert.equal(overlap(logicalX, logicalZ) % 2, 1);
  });
});

test('at distance 3 the bit-pattern bookkeeping agrees with a full state-vector simulation', () => {
  const { code, graph } = setup(3);
  const xs = (s, qs) => { qs.forEach((q) => s.x(q)); return s; };
  const encoded = new State(9);
  code.x.forEach((k) => { // project onto +1 of each X check: |ψ⟩ → (1 + S)|ψ⟩ / √2
    const t = xs(encoded.clone(), k.qubits);
    for (let i = 0; i < 512; i++) encoded.re[i] = (encoded.re[i] + t.re[i]) * Math.SQRT1_2;
  });
  assert.ok(Math.abs(encoded.norm() - 1) < 1e-12);
  const zz = (s, qs) => s.expPauli(Array.from({ length: 9 }, (_, q) => (qs.includes(q) ? 'Z' : 'I')).join(''));
  for (let e = 0; e < 512; e += 7) {
    const qs = Array.from({ length: 9 }, (_, q) => q).filter((q) => (e >> q) & 1);
    const hit = xs(encoded.clone(), qs);
    const r = correct(code, graph, flipsOf(code, qs));
    code.z.forEach((k, i) => assert.ok(Math.abs(zz(hit, k.qubits) - (r.lit.includes(i) ? -1 : 1)) < 1e-9));
    const fixed = xs(hit, r.fix);
    assert.ok(Math.abs(zz(fixed, code.logicalZ) - (r.lost ? -1 : 1)) < 1e-9);
    assert.ok(Math.abs(fixed.fidelity(encoded) - (r.lost ? 0 : 1)) < 1e-9);
  }
});

test('the matching algorithm finds the true minimum on random graphs', () => {
  const rand = rng(11);
  const best = (n, w) => {
    const memo = new Map([[0, 0]]);
    const f = (left) => {
      if (memo.has(left)) return memo.get(left);
      const i = 31 - Math.clz32(left & -left);
      let b = Infinity;
      for (let j = i + 1; j < n; j++) if ((left >> j) & 1) b = Math.min(b, w[i][j] + f(left & ~(1 << i) & ~(1 << j)));
      memo.set(left, b);
      return b;
    };
    return f(2 ** n - 1);
  };
  for (let k = 0; k < 1500; k++) {
    const n = 2 * (1 + Math.floor(rand() * 6));
    const w = Array.from({ length: n }, () => Array(n).fill(0));
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { w[i][j] = Math.floor(rand() * [3, 10, 1000][k % 3]); w[j][i] = w[i][j]; }
    const mate = minWeightMatching(n, (i, j) => w[i][j]);
    mate.forEach((j, i) => { assert.notEqual(i, j); assert.equal(mate[j], i); });
    assert.equal(mate.reduce((s, j, i) => s + w[i][j], 0) / 2, best(n, w));
  }
});

test('every fix explains the lit checks and is as light as an independent exact search allows', () => {
  [[3, 200, 0.2], [5, 150, 0.15], [7, 25, 0.12]].forEach(([d, shots, p]) => {
    const { code, graph } = setup(d);
    const rand = rng(d);
    for (let s = 0; s < shots; s++) {
      const lit = syndrome(code, strike(code, p, rand));
      const { fix, pairs } = decode(code, graph, lit);
      assert.deepEqual(syndrome(code, flipsOf(code, fix)), lit);
      assert.equal(fix.length, lightestExplanation(code, lit));
      const ends = pairs.flatMap(({ a, b }) => [a, b]).filter((k) => k !== graph.EDGE).sort((a, b) => a - b);
      assert.deepEqual(ends, lit);
    }
  });
});

test('every pattern of up to (d − 1)/2 flips is repaired', () => {
  [3, 5, 7].forEach((d) => {
    const { code, graph } = setup(d);
    let tried = 0;
    const visit = (qs, from) => {
      if (qs.length) {
        assert.equal(correct(code, graph, flipsOf(code, qs)).lost, 0, `d = ${d}, flips on ${qs}`);
        tried += 1;
      }
      if (qs.length < (d - 1) / 2) for (let q = from; q < code.n; q++) visit([...qs, q], q + 1);
    };
    visit([], 0);
    assert.equal(tried, { 3: 9, 5: 25 + 300, 7: 49 + 1176 + 18424 }[d]);
  });
});

test('a full column of flips lights nothing and is a logical error', () => {
  [3, 5, 7].forEach((d) => {
    const { code } = setup(d);
    const f = flipsOf(code, code.logicalX);
    assert.deepEqual(syndrome(code, f), []);
    assert.equal(logicalParity(code, f), 1);
  });
});

test('the estimator agrees with exact enumeration at distance 3 and with plain sampling at distance 5', () => {
  const { code, graph } = setup(3);
  const exact = (p) => {
    let s = 0;
    for (let e = 0; e < 512; e++) {
      const f = Uint8Array.from({ length: 9 }, (_, q) => (e >> q) & 1);
      const w = f.reduce((a, b) => a + b, 0);
      s += correct(code, graph, f).lost * p ** w * (1 - p) ** (9 - w);
    }
    return s;
  };
  const e3 = new Estimator(3, 2);
  for (let i = 0; i < 60000; i++) e3.shot();
  [0.01, 0.05, 0.1, 0.2].forEach((p) => {
    const { rate, error } = e3.rate(p);
    assert.ok(Math.abs(rate - exact(p)) < 4 * error, `${rate} ± ${error} vs ${exact(p)}`);
  });
  const five = setup(5);
  const e5 = new Estimator(5, 2);
  for (let i = 0; i < 40000; i++) e5.shot();
  const rand = rng(77);
  let lost = 0;
  for (let i = 0; i < 40000; i++) lost += correct(five.code, five.graph, strike(five.code, 0.08, rand)).lost;
  const { rate, error } = e5.rate(0.08);
  assert.ok(Math.abs(rate - lost / 40000) < 4 * Math.hypot(error, Math.sqrt((rate * (1 - rate)) / 40000)));
});

test('the curves cross close to the 10.3% matching threshold and spread apart below it', () => {
  // Wang, Harrington and Preskill, quant-ph/0207088: 0.1031 for an infinite code. Small codes cross a little lower,
  // and the crossing climbs towards that value as they grow.
  const [e3, e5, e7] = [[3, 150000], [5, 150000], [7, 120000]].map(([d, shots]) => {
    const e = new Estimator(d, 1);
    for (let i = 0; i < shots; i++) e.shot();
    return e;
  });
  const at35 = crossing(e3, e5);
  const at57 = crossing(e5, e7);
  assert.ok(at35 > 0.088 && at35 < 0.1, `3 and 5 cross at ${at35}`);
  assert.ok(at57 > 0.091 && at57 < 0.107, `5 and 7 cross at ${at57}`);
  const [r3, r5, r7] = [e3, e5, e7].map((e) => e.rate(0.01).rate);
  assert.ok(r3 / r5 > 5 && r5 / r7 > 4, 'each step up in distance divides the error by about six at 1%');
  assert.ok(e7.rate(0.15).rate > e5.rate(0.15).rate && e5.rate(0.15).rate > e3.rate(0.15).rate);
});
