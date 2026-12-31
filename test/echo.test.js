import test from 'node:test';
import assert from 'node:assert/strict';
import { State, rng } from '../js/quantum/sim.js';
import { GATES, circuit, spread, step, unstep } from '../js/os/apps/echo/physics.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

test('the damage pattern matches a full simulation of nine qubits, amplitude by amplitude', () => {
  const [n, steps] = [3, 5];
  const rand = rng(5);
  const run = (state, gates, t) => {
    for (let i = 0; i < 9; i++) GATES[gates[t * 9 + i]].name.split(' ').forEach((g) => { if (g !== 'i') state[g](i); });
    for (let i = 0; i < 9; i++) { if (i % 3 < 2) state.cz(i, i + 1); if (i < 6) state.cz(i, i + 3); }
  };
  for (const share of [0, 0.3, 1]) {
    const gates = circuit(n, steps, share, rand);
    const { layers } = spread(n, steps, gates, [4]);
    const clean = new State(9);
    for (let i = 0; i < 9; i++) clean.u(i, 3 * rand(), 6 * rand(), 6 * rand()); // any starting state will do
    const poked = clean.clone().x(4);
    for (let t = 0; t < steps; t++) {
      run(clean, gates, t);
      run(poked, gates, t);
      const undone = poked.clone();
      layers[t + 1].forEach((p, i) => { if (p) undone[['', 'x', 'y', 'z'][p]](i); });
      near(undone.fidelity(clean), 1, 1e-9, `share ${share}, step ${t + 1}`);
    }
  }
});

test('run backwards, the echo is perfect: every bit of damage goes back to the one poke', () => {
  const [n, steps] = [31, 40];
  const gates = circuit(n, steps, 0.5, rng(2));
  const x = new Uint8Array(n * n);
  const z = new Uint8Array(n * n);
  x[480] = 1;
  for (let t = 0; t < steps; t++) step(x, z, gates, t * n * n, n);
  assert.ok(x.reduce((a, b) => a + b, 0) > 100, 'it spread');
  for (let t = steps - 1; t >= 0; t--) unstep(x, z, gates, t * n * n, n);
  assert.deepEqual([...x].flatMap((v, i) => (v ? [i] : [])), [480]);
  assert.ok(z.every((v) => v === 0));
});

test('damage never outruns one qubit per step, and with the same gates everywhere it goes exactly that fast', () => {
  const n = 61;
  const far = (layer) => layer.reduce((m, p, i) => (p ? Math.max(m, Math.abs((i % n) - 30) + Math.abs(Math.floor(i / n) - 30)) : m), 0);
  const same = spread(n, 28, circuit(n, 28, 0, rng(1)), [30 * n + 30]);
  same.layers.forEach((l, t) => assert.equal(far(l), t ? t - 1 : 0)); // the first step only turns X into Z
  spread(n, 28, circuit(n, 28, 1, rng(1)), [30 * n + 30]).layers.forEach((l, t) => assert.ok(far(l) <= t));
});

test('the same gates everywhere make a fractal: twice the height holds a fixed multiple, less than 8, of the damage', () => {
  const n = 135;
  const { touched } = spread(n, 65, circuit(n, 65, 0, rng(1)), [67 * n + 67]);
  const sum = (t) => touched.slice(0, t + 1).reduce((a, b) => a + b, 0);
  const growth = [8, 16, 32].map((t) => Math.log2(sum(2 * t) / sum(t)));
  growth.forEach((d) => near(d, growth[2], 0.12, `dimension, from ${growth.map((g) => g.toFixed(3))}`));
  assert.ok(growth[2] < 2.9 && growth[2] > 2, `${growth[2]}`);
});

test('random gates leave X, Y, Z and no damage equally likely deep inside the cone', () => {
  const n = 61;
  const { layers } = spread(n, 28, circuit(n, 28, 1, rng(9)), [30 * n + 30]);
  const count = [0, 0, 0, 0];
  for (let t = 24; t <= 28; t++) for (let r = 24; r < 37; r++) for (let c = 24; c < 37; c++) count[layers[t][r * n + c]] += 1;
  count.forEach((c) => near(c / 845, 0.25, 0.05, 'share'));
});

test('two pokes add up: where both damage a qubit the same way, it is spared', () => {
  const n = 21;
  const gates = circuit(n, 9, 0.4, rng(3));
  const run = (pokes) => spread(n, 9, gates, pokes).layers[9];
  const [a, b, both] = [run([200]), run([204]), run([200, 204])];
  const bits = [0, 2, 3, 1];
  both.forEach((v, i) => assert.equal(bits[v], bits[a[i]] ^ bits[b[i]]));
});
