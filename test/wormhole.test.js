import test from 'node:test';
import assert from 'node:assert/strict';
import { eigh } from '../js/quantum/hamiltonian.js';
import { rng } from '../js/quantum/sim.js';
import {
  LEARNED, randomSYK, prepare, psiL, psiR, bilinear, oneSide, evolve, energy, thermofield, couple, insert, advance,
  coupleAll, readout, mutualInformation, averageFidelity, experiment, add, scale, inner, norm,
} from '../js/os/apps/wormhole/physics.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const learned = prepare(LEARNED);
const syk = prepare(randomSYK(13));
const models = [learned, syk, prepare(randomSYK(4, 8))];

const randomState = (d, seed) => {
  const r = rng(seed);
  const m = { re: Float64Array.from({ length: d * d }, () => r() - 0.5), im: Float64Array.from({ length: d * d }, () => r() - 0.5), d };
  return scale(m, 1 / norm(m));
};
const best = (f, a, b, step = 0.05) => {
  let top = { t: a, v: -Infinity };
  for (let t = a; t <= b + 1e-9; t += step) if (f(t) > top.v) top = { t, v: f(t) };
  return top;
};

test('all 20 Majorana fermions anticommute, within a side and across the two sides', () => {
  const M = randomState(32, 1);
  const ops = [];
  for (let j = 1; j <= 10; j++) ops.push((m) => psiL(j, m), (m) => psiR(j, m));
  ops.forEach((f, a) => ops.forEach((g, b) => {
    const anti = add(f(g(M)), g(f(M)));
    near(norm(add(anti, M, a === b ? -1 : 0)), 0, 1e-12); // {ψa, ψb} = δab
  }));
  near(norm(add(bilinear(3, M), psiL(3, psiR(3, M)), 0, -1)), 0, 1e-12);
});

test('the Hamiltonian is the stated sum of four-fermion terms, on both sides', () => {
  models.forEach((P) => {
    const M = randomState(P.d, 2);
    const byHand = (side) => P.model.terms.reduce((sum, { c, j }) => add(sum, j.reduceRight((m, k) => side(k, m), M), c), scale(M, 0));
    const [plus, minus] = [energy(P, M, 1), energy(P, M, -1)];
    near(norm(add(scale(add(plus, minus), 0.5), byHand(psiL), -1)), 0, 1e-9);
    near(norm(add(scale(add(plus, minus, -1), 0.5), byHand(psiR), -1)), 0, 1e-9);
  });
});

test('the five published terms all commute, so the learned model has at most 32 sums of ± couplings as energies', () => {
  const size = LEARNED.terms.map((t) => Math.abs(t.c) / 4);
  const sums = Array.from({ length: 32 }, (_, k) => size.reduce((s, c, i) => s + ((k >> i) & 1 ? c : -c), 0));
  learned.energies.forEach((e) => assert.ok(sums.some((s) => Math.abs(s - e) < 1e-9), `${e} is not a sum of ± couplings`));
  assert.equal(oneSide(LEARNED).terms.length, 5);
});

test('the thermofield double is normalised, annihilated by H_L − H_R, and its fermions are paired', () => {
  models.forEach((P) => {
    for (let j = 1; j <= P.n; j++) near(norm(add(psiL(j, P.identity), psiR(j, P.identity), 0, 1)), 0, 1e-9); // (ψL + iψR)|I⟩ = 0
    [0, 1, 4, 10].forEach((beta) => {
      const tfd = thermofield(P, beta);
      near(norm(tfd), 1);
      near(norm(energy(P, tfd, -1)), 0, 1e-8);
    });
  });
});

test('each half of the thermofield double is an ordinary thermal state', () => {
  const beta = 4;
  const tfd = thermofield(syk, beta);
  const E = inner(tfd, scale(energy(syk, tfd, 1), 0.5))[0];
  const w = Array.from(syk.energies, (e) => Math.exp(-beta * e));
  near(E, syk.energies.reduce((s, e, k) => s + e * w[k], 0) / w.reduce((a, b) => a + b), 1e-9);
});

test('time evolution and the coupling are unitary and reversible', () => {
  models.forEach((P) => {
    const M = randomState(P.d, 3);
    near(norm(evolve(P, M, 2.3, 1.1)), 1);
    near(norm(couple(P, M, -12)), 1);
    near(norm(add(evolve(P, evolve(P, M, 2.3, 1.1), -2.3, -1.1), M, -1)), 0, 1e-8);
    near(norm(add(couple(P, couple(P, M, -12), 12), M, -1)), 0, 1e-8);
    const parts = coupleAll(P, advance(P, insert(P, { beta: 4, t0: 2.8 }), 2.8), -12);
    near(parts.flat().reduce((s, m) => s + norm(m) ** 2, 0), 1);
  });
});

test('readouts are proper density matrices of the shape parity allows, and the closed-form entropy agrees with a full diagonalisation', () => {
  const parts = coupleAll(syk, advance(syk, insert(syk, { beta: 4, t0: 2.8 }), 2.8), -12);
  const entropy = (values) => values.reduce((s, p) => (p > 1e-14 ? s - p * Math.log2(p) : s), 0);
  ['L', 'R'].forEach((side) => {
    const rho = readout(syk, parts, side)(3.1);
    near(rho.re[0] + rho.re[5] + rho.re[10] + rho.re[15], 1);
    [1, 2, 7, 11].forEach((k) => near(Math.hypot(rho.re[k], rho.im[k]), 0));
    const { values } = eigh(rho);
    assert.ok(values[0] > -1e-9);
    const reference = [rho.re[0] + rho.re[5], rho.re[10] + rho.re[15]];
    const taken = [rho.re[0] + rho.re[10], rho.re[5] + rho.re[15]];
    near(reference[0], 0.5); // nobody touched the reference
    near(mutualInformation(rho), entropy(reference) + entropy(taken) - entropy(values), 1e-8);
  });
});

test('taken straight back out of the left side, the message is perfect', () => {
  models.forEach((P) => {
    const { left } = experiment(P, { beta: 4, mu: -12, t0: 2.8 });
    near(left(-2.8).bits, 2, 1e-8);
    near(left(-2.8).fidelity, 1, 1e-8);
    assert.ok(left(0).bits < 0.6, 'the message should scramble away before the coupling');
  });
});

test('with no coupling nothing arrives, at any time or temperature', () => {
  models.forEach((P) => [0.1, 4].forEach((beta) => {
    const { right } = experiment(P, { beta, mu: 0, t0: 2.8 });
    [0, 1, 2.8, 5, 9].forEach((t) => {
      near(right(t).bits, 0, 1e-9);
      near(right(t).fidelity, 0.5, 1e-9);
    });
  }));
});

test('the negative-energy sign carries clearly more than the positive one, for every model tried', () => {
  [learned, ...[1, 2, 3, 4, 5].map((s) => prepare(randomSYK(s)))].forEach((P) => {
    const [minus, plus] = [-12, 12].map((mu) => experiment(P, { beta: 4, mu, t0: 2.8 }).right);
    const [a, b] = [minus, plus].map((f) => best((t) => f(t).bits, 0, 8, 0.1).v);
    assert.ok(a > 1.4 * b, `${a} against ${b}`);
  });
});

test('learned model, β = 4, μ = ±12: reproduces the published curves', () => {
  // Read off by eye: figure 2b of Kobrin, Schuster and Yao (arXiv:2302.07897) and figure 3a of Jafferis et al.
  const same = (t) => experiment(learned, { beta: 4, mu: -12, t0: t }).right(t).bits; // injection and exit times equal
  near(same(0), 0.128, 0.004);
  const peak = best(same, 0, 5, 0.1);
  near(peak.v, 0.24, 0.01);
  near(peak.t, 2.8, 0.2);
  const difference = (beta) => {
    const [a, b] = [-12, 12].map((mu) => experiment(learned, { beta, mu, t0: 2.8 }).right);
    return best((t) => a(t).bits - b(t).bits, 0, 10, 0.1);
  };
  near(difference(4).v, 0.177, 0.01);
  near(difference(4).t, 3.9, 0.3);
  near(difference(0.1).v, 0.064, 0.01); // hot: the asymmetry fades
});

test('the published setting only just beats the classical limit of 2/3, and the wrong sign does not', () => {
  const [minus, plus] = [-12, 12].map((mu) => experiment(learned, { beta: 4, mu, t0: 2.8 }).right);
  const a = best((t) => minus(t).fidelity, 0, 8).v;
  const b = best((t) => plus(t).fidelity, 0, 4).v;
  assert.ok(a > 2 / 3 && a < 0.7, `${a}`);
  assert.ok(b < 0.6, `${b}`);
  const perfect = { re: [0.5, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0.5], im: new Array(16).fill(0) };
  near(averageFidelity(perfect), 1);
  near(mutualInformation(perfect), 2);
});
