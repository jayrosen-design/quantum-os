import test from 'node:test';
import assert from 'node:assert/strict';
import { State, rng } from '../js/quantum/sim.js';
import {
  Ring, autocorrelation, correlatorSeries, lockedPeak, makeSample, randomPattern, spectrum, uncoupledZ,
} from '../js/os/apps/timecrystal/physics.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const top = (spec) => spec.reduce((b, p) => (p[1] > b[1] ? p : b));

test('one period equals the same circuit built from standard gates', () => {
  const n = 5;
  const sample = makeSample({ n, strength: 0.8, seed: 3 });
  const ring = new Ring(sample, { error: 0.13, pattern: 0b01101 });
  const s = new State(n).reset(0b01101);
  for (let t = 0; t < 4; t++) {
    ring.step();
    for (let q = 0; q < n; q++) s.rx(q, Math.PI * 0.87);
    for (let q = 0; q < n; q++) s.rzz(q, (q + 1) % n, sample.phi[q] / 2).rz(q, sample.h[q]);
  }
  near(s.fidelity(ring.state), 1);
  const z = ring.zs();
  const b = ring.blochs();
  for (let q = 0; q < n; q++) {
    const ref = s.bloch(q);
    near(z[q], ref.z);
    near(b[3 * q], ref.x);
    near(b[3 * q + 1], ref.y);
    near(b[3 * q + 2], ref.z);
  }
});

test('a perfect kick doubles the period exactly, for any pattern, couplings and fields', () => {
  [[10, 1, true], [10, 0.4, false], [11, 0, true]].forEach(([n, strength, disorder]) => {
    const pattern = randomPattern(n, rng(n));
    const a = correlatorSeries(makeSample({ n, strength, disorder, seed: 5 }), { error: 0, pattern, periods: 41 });
    a.forEach((v, t) => near(v, t % 2 ? -1 : 1));
  });
});

test('without couplings or fields the signal is cos(π(1 − error)t)', () => {
  const sample = { n: 6, phi: Array(6).fill(0), h: Array(6).fill(0) };
  correlatorSeries(sample, { error: 0.07, pattern: 0b010011, periods: 60 }).forEach((v, t) => {
    near(v, Math.cos(Math.PI * 0.93 * t));
    near(uncoupledZ(t, 0.07), Math.cos(Math.PI * 0.93 * t));
  });
});

test('without couplings but with fields every spin follows its own closed formula', () => {
  const sample = makeSample({ n: 7, strength: 0, seed: 8 });
  const ring = new Ring(sample, { error: 0.11 });
  for (let t = 1; t <= 50; t++) ring.step().zs().forEach((z, q) => near(z, uncoupledZ(t, 0.11, sample.h[q])));
});

test('the norm stays 1 over hundreds of periods and through a flipped spin', () => {
  const ring = new Ring(makeSample({ n: 12, seed: 2 }), { error: 0.21 });
  for (let t = 0; t < 200; t++) ring.step();
  ring.flip(3);
  for (let t = 0; t < 50; t++) ring.step();
  near(ring.state.norm(), 1, 1e-10);
});

test('flipping one spin moves the correlator by its share and the beat goes on', () => {
  const n = 10;
  const ring = new Ring(makeSample({ n, seed: 4 }), { error: 0 });
  ring.step().step().flip(6);
  near(autocorrelation(ring.zs(), 0), 1 - 2 / n);
  near(autocorrelation(ring.step().zs(), 0), -(1 - 2 / n));
});

test('with couplings a small error leaves the peak at one half; without them it splits', () => {
  const error = 0.03;
  const peak = (strength, seed) => {
    const sample = makeSample({ n: 10, strength, seed });
    return correlatorSeries(sample, { error, pattern: randomPattern(10, rng(seed)), periods: 199 });
  };
  for (let seed = 1; seed <= 4; seed++) {
    const locked = spectrum(peak(1, seed), { points: 401 });
    near(top(locked)[0], 0.5, 1e-12);
    assert.ok(lockedPeak(peak(1, seed)) > 0.5, `seed ${seed}: ${lockedPeak(peak(1, seed))}`);
    assert.ok(lockedPeak(peak(0, seed)) < 0.05);
  }
  const free = Array.from({ length: 200 }, (_, t) => uncoupledZ(t, error));
  near(Math.abs(top(spectrum(free, { points: 401 }))[0] - 0.5), error / 2, 2.6e-3);
});

test('a large error melts it, and so does removing disorder for a random pattern', () => {
  const late = (opt) => {
    let sum = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const { error, ...rest } = opt;
      const pattern = randomPattern(10, rng(seed + 50));
      sum += lockedPeak(correlatorSeries(makeSample({ n: 10, seed, ...rest }), { error, pattern, periods: 199 }).slice(100));
    }
    return sum / 5;
  };
  assert.ok(late({ error: 0.04 }) > 0.7);
  assert.ok(late({ error: 0.3 }) < 0.05);
  assert.ok(late({ error: 0.04, disorder: false }) < 0.1);
});
