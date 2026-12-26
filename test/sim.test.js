import test from 'node:test';
import assert from 'node:assert/strict';
import { State, M, rng, run, sampleCircuit, GATES } from '../js/quantum/sim.js';
import { PauliSum, eigh } from '../js/quantum/hamiltonian.js';

const near = (a, b, eps = 1e-10) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const randomState = (n, seed) => {
  const r = rng(seed);
  const s = new State(n);
  for (let k = 0; k < 3 * n; k++) {
    s.u(k % n, r() * 3, r() * 6, r() * 6);
    if (n > 1) s.cx(k % n, (k + 1) % n);
  }
  return s;
};

test('Bell state has the right amplitudes, zero Bloch vectors and purity one half', () => {
  const s = new State(2).h(0).cx(0, 1);
  near(s.re[0], Math.SQRT1_2);
  near(s.re[3], Math.SQRT1_2);
  near(s.re[1], 0);
  const b = s.bloch(0);
  near(Math.hypot(b.x, b.y, b.z), 0);
  near(s.purity([0]), 0.5);
  near(s.expPauli('ZZ'), 1);
  near(s.expPauli('XX'), 1);
  near(s.expPauli('YY'), -1);
});

test('Bloch vectors point the conventional way', () => {
  near(new State(1).h(0).bloch(0).x, 1);
  near(new State(1).h(0).s(0).bloch(0).y, 1);
  near(new State(1).bloch(0).z, 1);
  near(new State(1).x(0).bloch(0).z, -1);
});

test('every gate in GATES preserves the norm and exists on State', () => {
  Object.entries(GATES).forEach(([g, { q, p }]) => {
    const s = randomState(3, 7);
    s[g](...[0, 1, 2].slice(0, q), ...p.map(() => 0.731));
    near(s.norm(), 1);
  });
});

test('gate identities', () => {
  const same = (f, g) => near(f(randomState(3, 5)).fidelity(g(randomState(3, 5))), 1);
  same((s) => s.sx(1).sx(1), (s) => s.x(1));
  same((s) => s.h(1).z(1).h(1), (s) => s.x(1));
  same((s) => s.h(2).cz(0, 2).h(2), (s) => s.cx(0, 2));
  same((s) => s.t(0).t(0), (s) => s.s(0));
  same((s) => s.u(1, 0.4, 0, 0), (s) => s.ry(1, 0.4));
  same((s) => s.swap(0, 2).swap(0, 2), (s) => s);
  const a = randomState(3, 5).rzz(0, 1, 0.9);
  const b = randomState(3, 5).cx(0, 1).rz(1, 0.9).cx(0, 1);
  near(a.inner(b)[0], 1); // phase-exact, not only up to a global phase
});

test('rxx, ryy, rzz agree with exact Pauli evolution', () => {
  [['rxx', 'XXI'], ['ryy', 'YYI'], ['rzz', 'ZZI']].forEach(([g, p]) => {
    const a = randomState(3, 9);
    const b = a.clone();
    a[g](0, 1, 0.77);
    new PauliSum(3, [{ c: 1, p }]).evolve(b, 0.77 / 2);
    near(a.inner(b)[0], 1, 1e-9);
  });
});

test('measurement statistics follow the Born rule and collapse the state', () => {
  const r = rng(3);
  let ones = 0;
  for (let k = 0; k < 20000; k++) {
    const s = new State(1).ry(0, 2 * Math.asin(Math.sqrt(0.3)));
    const b = s.measure(0, r);
    near(s.prob1(0), b);
    ones += b;
  }
  near(ones / 20000, 0.3, 0.012);
});

test('teleportation moves an arbitrary state exactly', () => {
  for (let seed = 1; seed < 20; seed++) {
    const r = rng(seed);
    const [a, b, c] = [r() * 3, r() * 6, r() * 6];
    const s = new State(3).u(0, a, b, c).h(1).cx(1, 2).cx(0, 1).h(0);
    if (s.measure(1, r)) s.x(2);
    if (s.measure(0, r)) s.z(2);
    const want = new State(1).u(0, a, b, c).bloch(0);
    const got = s.bloch(2);
    near(want.x, got.x);
    near(want.y, got.y);
    near(want.z, got.z);
  }
});

test('noise lowers Bell correlations; noiseless sampling does not', () => {
  const bell = { n: 2, ops: [{ g: 'h', q: [0] }, { g: 'cx', q: [0, 1] }] };
  const odd = (c) => (c.get(1) || 0) + (c.get(2) || 0);
  assert.equal(odd(sampleCircuit(bell, { shots: 2000, rand: rng(1) })), 0);
  const noisy = sampleCircuit(bell, { shots: 2000, rand: rng(1), noise: { p1: 0.01, p2: 0.05, readout: 0.02 } });
  assert.ok(odd(noisy) > 50 && odd(noisy) < 400);
  assert.equal([...noisy.values()].reduce((x, y) => x + y), 2000);
});

test('evolution is unitary, conserves energy and matches the exact spectrum', () => {
  const H = new PauliSum(3, [
    { c: 0.7, p: 'XYZ' }, { c: -0.4, p: 'ZZI' }, { c: 0.3, p: 'IYX' }, { c: 0.5, p: 'XII' },
  ]);
  const { values, vector } = H.eig();
  near(values.reduce((x, y) => x + y), 0, 1e-8); // traceless
  const s = new State(3);
  s.re.set(vector(2).re);
  s.im.set(vector(2).im);
  near(s.norm(), 1);
  near(H.expectation(s), values[2], 1e-8);
  const before = s.clone();
  H.evolve(s, 1.9);
  const [re, im] = before.inner(s);
  near(re, Math.cos(values[2] * 1.9), 1e-8);
  near(im, -Math.sin(values[2] * 1.9), 1e-8);
  const g = randomState(3, 4);
  const e0 = H.expectation(g);
  near(H.expectation(H.evolve(g, 2.5)), e0, 1e-8);
  near(g.norm(), 1, 1e-9);
});

test('ground state of the transverse-field Ising pair is exact', () => {
  const H = new PauliSum(2, [{ c: -1, p: 'ZZ' }, { c: -1, p: 'XI' }, { c: -1, p: 'IX' }]);
  near(H.groundState().energy, -Math.sqrt(5), 1e-9);
  near(eigh({ re: [0, 0, 0, 0], im: [0, -1, 1, 0], d: 2 }).values[0], -1, 1e-9); // Pauli Y
});

test('run reports mid-circuit measurement', () => {
  const { bits } = run({ n: 2, ops: [{ g: 'x', q: [1] }, { g: 'measure', q: [1] }] }, { rand: rng(1) });
  assert.deepEqual(bits, { 1: 1 });
  assert.equal(M.x.length, 8);
});
