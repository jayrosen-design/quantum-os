import test from 'node:test';
import assert from 'node:assert/strict';
import { State, applyPauli, rng } from '../js/quantum/sim.js';
import {
  odds, readOnce, correlation, chsh, playPair, ChshTally, answerOdds, chainEnd, PATHS, bytesFor, formatBytes,
  readRegister, MEMORIES, fade, tPhi, runArrow, normals, formatTime, Patch, tankOdds,
} from '../js/concepts/physics.js';

const near = (a, b, eps = 1e-10) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const deg = (x) => (x * Math.PI) / 180;

test('odds follow the Born rule and the arrow has length one', () => {
  for (let th = 0; th <= 180; th += 15) {
    const { p0, p1, arrow } = odds(deg(th), 1.1);
    near(p0, Math.cos(deg(th) / 2) ** 2);
    near(p0 + p1, 1);
    near(Math.hypot(arrow.x, arrow.y, arrow.z), 1);
    near(arrow.z, p0 - p1);
    near(Math.atan2(arrow.y, arrow.x) * Math.sin(deg(th)), 1.1 * Math.sin(deg(th)), 1e-7);
  }
});

test('repeated readings approach the predicted odds', () => {
  const r = rng(5);
  const th = 2 * Math.acos(Math.sqrt(0.8));
  let zeros = 0;
  for (let i = 0; i < 20000; i++) zeros += 1 - readOnce(th, r);
  near(zeros / 20000, 0.8, 0.009); // about three standard deviations
});

test('CHSH: exact values', () => {
  near(correlation(0.3, 1.2), Math.cos(0.9));
  near(chsh(0), 2);
  near(chsh(deg(45)), 2 * Math.SQRT2);
  near(chsh(deg(30)), 3 * Math.cos(deg(30)));
  near(chsh(deg(90)), 0);
  for (let d = 0; d <= 90; d += 1) assert.ok(chsh(deg(d)) <= 2 * Math.SQRT2 + 1e-12);
});

test('CHSH: no prearranged plan passes 2', () => {
  for (let plan = 0; plan < 16; plan++) {
    const v = [0, 1, 2, 3].map((k) => ((plan >> k) & 1 ? -1 : 1));
    assert.equal(Math.abs(v[0] * v[2] - v[0] * v[3] + v[1] * v[2] + v[1] * v[3]), 2);
  }
});

test('CHSH: sampled pairs beat 2, match the exact score, and send no signal', () => {
  const r = rng(11);
  const t = new ChshTally();
  const ones = [[0, 0], [0, 0]]; // what A sees, split by B's setting
  const seen = [[0, 0], [0, 0]];
  for (let k = 0; k < 24000; k++) {
    const p = playPair(deg(45), r);
    t.add(p);
    seen[p.i][p.j] += 1;
    ones[p.i][p.j] += p.x;
  }
  near(t.score(), 2 * Math.SQRT2, 0.06);
  assert.ok(t.score() > 2.6);
  [0, 1].forEach((i) => [0, 1].forEach((j) => near(ones[i][j] / seen[i][j], 0.5, 0.025)));
});

test('interference: the circuit, the path sum and the arrow chains agree', () => {
  for (let a = 0; a < 360; a += 13) {
    const p = answerOdds(deg(a));
    near(p.reduce((x, y) => x + y), 1);
    for (let k = 0; k < PATHS; k++) near(p[k], Math.hypot(...chainEnd(deg(a), k)) ** 2);
  }
  for (let k = 0; k < PATHS; k++) near(answerOdds((Math.PI * 2 * k) / PATHS)[k], 1);
});

test('interference: the wave tank lands where the circuit says, within a few percent', () => {
  let worst = 0;
  for (let a = 0; a <= 315; a += 5) {
    const p = answerOdds(deg(a));
    for (let k = 0; k < PATHS; k++) worst = Math.max(worst, Math.abs(p[k] - tankOdds(deg(a), k)));
  }
  assert.ok(worst < 0.05, `off by ${worst}`);
});

test('memory needed doubles with each qubit', () => {
  assert.equal(formatBytes(bytesFor(1)), '32 bytes');
  assert.equal(formatBytes(bytesFor(18)), '4.2 MB');
  assert.equal(formatBytes(bytesFor(30)), '17 GB');
  assert.equal(formatBytes(bytesFor(50)), '18 PB');
  const elCapitan = 5898240 * 2 ** 30; // bytes, from LLNL's table
  assert.ok(bytesFor(48) < elCapitan && bytesFor(49) > elCapitan);
  assert.match(readRegister(12, rng(2)), /^[01]{12}$/);
});

test('decay curves: 1/e at T2, relaxation at T1, and T2 never above twice T1', () => {
  MEMORIES.forEach((m) => {
    near(fade(0, m).r, 1);
    near(fade(m.t2, m).r, Math.exp(-1));
    near(fade(m.t1, m).z, m.rest * (1 - Math.exp(-1)));
    assert.ok(m.t2 <= 2 * m.t1 && tPhi(m) > 0);
    for (let t = m.t2 / 8; t < m.t2 * 8; t *= 1.7) {
      const f = fade(t, m);
      assert.ok(Math.hypot(f.r, f.z) <= 1 + 1e-12, 'arrow stays inside the sphere');
    }
  });
});

test('decay curves: averaging many noisy runs of the simulator gives the same curve', () => {
  const r = rng(8);
  const m = MEMORIES[0];
  const [t, steps, runs] = [m.t2 * 0.8, 40, 6000];
  const sigma = Math.sqrt((2 * t) / tPhi(m) / steps);
  const jump = 1 - Math.exp(-t / m.t1 / steps); // chance per step that |1⟩ falls to |0⟩
  const sum = { x: 0, z: 0 };
  for (let k = 0; k < runs; k++) {
    const s = new State(1).h(0);
    for (let i = 0; i < steps; i++) {
      s.rz(0, sigma * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()));
      if (r() < s.prob1(0) * jump) s.reset(0);
      else { s.re[1] *= Math.sqrt(1 - jump); s.im[1] *= Math.sqrt(1 - jump); s.normalize(); }
    }
    const b = s.bloch(0);
    sum.x += b.x / runs;
    sum.z += b.z / runs;
  }
  near(sum.x, fade(t, m).r, 0.035);
  near(sum.z, fade(t, m).z, 0.035);
});

test('the fan of arrows drawn on screen averages to the decay curve', () => {
  const list = normals(4001);
  MEMORIES.forEach((m) => {
    const t = m.t2 * 0.7;
    const mean = list.reduce((s, z) => { const a = runArrow(t, m, z); return s + a.r * Math.cos(a.angle); }, 0) / list.length;
    near(mean, fade(t, m).r, 1e-3);
  });
  assert.deepEqual(formatTime(89e-6), ['89', 'µs']);
  assert.deepEqual(formatTime(1.49), ['1.5', 's']);
});

test('surface code: the right number of checks, and every small error is repaired', () => {
  [3, 5, 7].forEach((d) => {
    const p = new Patch(d);
    assert.equal(p.z.length + p.x.length, d * d - 1);
    assert.equal(p.z.length, p.x.length);
  });
  const p5 = new Patch(5);
  for (let a = 0; a < 25; a++) {
    for (let b = a; b < 25; b++) {
      const f = new Uint8Array(25);
      f[a] = 1;
      f[b] = 1;
      const out = p5.repair(f);
      assert.equal(p5.alarms(out.after).length, 0);
      assert.equal(out.failed, false, `qubits ${a} and ${b}`);
    }
  }
  const column = new Uint8Array(25);
  for (let r = 0; r < 5; r++) column[r * 5 + 2] = 1;
  assert.equal(p5.repair(column).failed, true); // a full crossing cannot be seen
});

test('surface code: tracking flips matches a full quantum simulation of nine qubits', () => {
  const p = new Patch(3);
  const string = (qs, c) => Array.from({ length: 9 }, (_, q) => (qs.includes(q) ? c : 'I')).join('');
  const zero = new State(9);
  p.x.forEach((k) => { // project onto the +1 side of every X check: the protected |0⟩
    const other = applyPauli(zero.clone(), string(k.q, 'X'));
    for (let i = 0; i < zero.dim; i++) { zero.re[i] += other.re[i]; zero.im[i] += other.im[i]; }
    zero.normalize();
  });
  for (let e = 0; e < 512; e += 5) {
    const flips = Uint8Array.from({ length: 9 }, (_, q) => (e >> q) & 1);
    const s = applyPauli(zero.clone(), string([...flips.keys()].filter((q) => flips[q]), 'X'));
    const out = p.repair(flips);
    p.z.forEach((k, i) => near(s.expPauli(string(k.q, 'Z')), out.alarms.includes(i) ? -1 : 1));
    out.chains.forEach((c) => c.qubits.forEach((q) => s.x(q)));
    near(s.expPauli(string([0, 1, 2], 'Z')), out.failed ? -1 : 1);
  }
});

test('surface code: at 5% noise, bigger patches fail less often', () => {
  const r = rng(21);
  const rate = (d, n) => { const p = new Patch(d); let f = 0; for (let i = 0; i < n; i++) f += p.round(0.05, r).failed; return f / n; };
  const [d3, d5] = [rate(3, 8000), rate(5, 8000)];
  assert.ok(d3 < 0.05 && d5 < d3 * 0.8, `${d3} then ${d5}`);
});

test('surface code: the sampled failure rate matches an exact count of failing patterns', () => {
  const p = new Patch(5);
  const count = (left, from, f) => {
    if (!left) return p.repair(f).failed ? 1 : 0;
    let s = 0;
    for (let q = from; q <= 25 - left; q++) { f[q] = 1; s += count(left - 1, q + 1, f); f[q] = 0; }
    return s;
  };
  const exact = [3, 4, 5].reduce((s, w) => s + count(w, 0, new Uint8Array(25)) * 0.02 ** w * 0.98 ** (25 - w), 0);
  const r = rng(3);
  const n = 40000;
  let failed = 0;
  for (let i = 0; i < n; i++) failed += p.round(0.02, r).failed ? 1 : 0;
  near(failed / n, exact, 3.5 * Math.sqrt(exact / n));
  assert.ok(exact < 0.02 / 9, 'about ten times better than one bare qubit');
});

test('surface code: flips left by a good repair are products of X checks, so the state is unchanged', () => {
  const p = new Patch(3);
  const same = new Set(); // every product of X checks, as a bit mask
  for (let m = 0; m < 1 << p.x.length; m++) {
    same.add(p.x.reduce((s, k, i) => ((m >> i) & 1 ? k.q.reduce((t, q) => t ^ (1 << q), s) : s), 0));
  }
  let loops = 0;
  for (let m = 0; m < 512; m++) {
    const { after, failed } = p.repair(Uint8Array.from({ length: 9 }, (_, q) => (m >> q) & 1));
    const left = after.reduce((s, f, q) => s | (f << q), 0);
    assert.equal(same.has(left), !failed);
    loops += !failed && left ? 1 : 0;
  }
  assert.ok(loops > 0, 'some good repairs do leave a loop');
});
