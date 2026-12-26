import test from 'node:test';
import assert from 'node:assert/strict';
import { State, rng } from '../js/quantum/sim.js';
import {
  begin, correct, runOnce, exact, averageFidelity, repeat, direction, angles, delay, formatDelay, DISTANCES, CLASSICAL_LIMIT,
} from '../js/os/apps/teleport/physics.js';

const near = (a, b, eps = 1e-10) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const sameVector = (a, b, eps) => ['x', 'y', 'z'].forEach((k) => near(a[k], b[k], eps));
const PI = Math.PI;
// ±x, ±y, ±z: averaging a fidelity over these six states gives its average over every state
const SIX = [[0, 0], [PI, 0], [PI / 2, 0], [PI / 2, PI], [PI / 2, PI / 2], [PI / 2, 1.5 * PI]].map(([theta, phi]) => ({ theta, phi }));
const MESSAGES = [...SIX, { theta: 0.7, phi: 1.9 }, { theta: 2.4, phi: 5.1 }];

test('with a perfect link every outcome is equally likely and every one ends in the right state', () => {
  MESSAGES.forEach((m) => exact(m, 1).outcomes.forEach((o) => {
    near(o.p, 0.25); // the bits say nothing about the message
    near(o.fixed, 1);
    sameVector(o.after, direction(m));
  }));
});

test('individual runs of the state vector agree', () => {
  const r = rng(5);
  const seen = new Set();
  for (let k = 0; k < 200; k++) {
    const out = runOnce(MESSAGES[k % MESSAGES.length], 1, r);
    near(out.fixed, 1);
    seen.add(out.bits.join(''));
  }
  assert.equal(seen.size, 4);
});

test('until the bits arrive Bob holds nothing useful: his state does not depend on the message', () => {
  MESSAGES.forEach((m) => [1, 0.8, 0.4].forEach((F) => {
    const e = exact(m, F);
    sameVector(e.blind, { x: 0, y: 0, z: 0 });
    near(e.blindFidelity, 0.5);
  }));
  // Alice's measurement changes nothing Bob can see: his reduced state is the same before and after
  const s = begin(MESSAGES[6]);
  const [before, after] = [s.bloch(2), s.clone().cx(0, 1).h(0).bloch(2)];
  sameVector(before, after);
});

test('no copy is left: after the measurement the message qubit is a plain bit, whatever it held', () => {
  const r = rng(8);
  MESSAGES.forEach((m) => {
    const s = begin(m).cx(0, 1).h(0);
    const bit = s.measure(0, r);
    s.measure(1, r);
    sameVector(s.bloch(0), { x: 0, y: 0, z: bit ? -1 : 1 });
  });
});

test('a noisy link gives (2F + 1)/3 for every message, and F = 1/2 is exactly the classical limit', () => {
  [1, 0.93, 0.75, 0.5, 0.25].forEach((F) => MESSAGES.forEach((m) => near(exact(m, F).fidelity, averageFidelity(F))));
  near(averageFidelity(0.5), CLASSICAL_LIMIT);
  near(averageFidelity(0.25), 0.5);
});

test('the pair really has the stated fidelity', () => {
  const bell = new State(3).h(1).cx(1, 2);
  [0, 1, 2, 3].forEach((error) => near(begin({ theta: 0, phi: 0 }, error).fidelity(bell), error ? 0 : 1));
});

test('measuring and preparing a fresh qubit, without entanglement, averages 2/3', () => {
  const score = SIX.reduce((s, m) => {
    const p1 = new State(1).u(0, m.theta, m.phi, 0).prob1(0);
    return s + p1 ** 2 + (1 - p1) ** 2;
  }, 0) / 6;
  near(score, CLASSICAL_LIMIT);
});

test('repeated runs converge on the exact fidelity', () => {
  const m = { theta: 1.1, phi: 0.6 };
  near(repeat(m, 0.85, 20000, { rand: rng(2) }) / 20000, averageFidelity(0.85), 0.012);
  near(repeat(m, 0.85, 20000, { rand: rng(3), useBits: false }) / 20000, 0.5, 0.012);
  assert.equal(repeat(m, 1, 500, { rand: rng(4) }), 500);
});

test('correct uses X for the first bit and Z for the second', () => {
  const s = new State(3).x(2);
  near(correct(s, [1, 0]).prob1(2), 0);
  near(correct(new State(3).h(2), [0, 1]).bloch(2).x, -1);
});

test('angles and directions are inverse, and delays are light travel times', () => {
  MESSAGES.forEach((m) => sameVector(direction(angles(direction(m))), direction(m)));
  near(delay(299792.458), 1);
  const text = Object.fromEntries(DISTANCES.map((d) => [d.id, formatDelay(delay(d.km))]));
  assert.deepEqual(text, { lab: '33.4 nanoseconds', city: '100 microseconds', orbit: '4.67 milliseconds', mars: '12.5 minutes' });
});
