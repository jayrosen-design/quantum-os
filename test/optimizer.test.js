import test from 'node:test';
import assert from 'node:assert/strict';
import { State, rng } from '../js/quantum/sim.js';
import { PauliSum, eighReal } from '../js/quantum/hamiltonian.js';
import {
  Anneal, BRIDGES, CITIES, COLS, RIVER, congestion, coolOnce, descend, foldPlans, loads, lowestTwo, makeCity,
  makeProblem, repeatsFor99, toQubo, valleys,
} from '../js/os/apps/optimizer/physics.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const row = (corner) => Math.floor(corner / COLS);

test('both routes of a driver join the same two corners and cross the river only on a bridge', () => {
  CITIES.forEach((seed) => makeCity(seed).trips.forEach(({ home, work, routes }) => {
    assert.notDeepEqual(routes[0], routes[1]);
    routes.forEach((path) => {
      assert.equal(path[0], home[1] * COLS + home[0]);
      assert.equal(path[path.length - 1], work[1] * COLS + work[0]);
      path.slice(1).forEach((b, i) => {
        const a = path[i];
        const dx = Math.abs((a % COLS) - (b % COLS));
        const dz = Math.abs(row(a) - row(b));
        assert.equal(dx + dz, 1);
        if (row(a) !== row(b) && Math.min(row(a), row(b)) === RIVER) assert.ok(BRIDGES.includes(a % COLS));
      });
    });
  }));
});

test('QUBO and Ising forms equal the street-by-street count for every plan, and brute force agrees on the best', () => {
  [CITIES[0], 7, 8].forEach((seed) => {
    const p = makeProblem(seed, 10);
    const { constant, linear, quad } = toQubo(p.net);
    let best = 0;
    for (let plan = 0; plan < 1 << 10; plan++) {
      const direct = congestion(p.net, plan);
      let q = constant;
      for (let i = 0; i < 10; i++) {
        if (!((plan >> i) & 1)) continue;
        q += linear[i];
        for (let j = i + 1; j < 10; j++) if ((plan >> j) & 1) q += quad[i][j];
      }
      near(q, direct, 1e-8);
      near(p.scores[plan], direct, 1e-8);
      if (direct < congestion(p.net, best)) best = plan;
    }
    near(p.scores[p.best], congestion(p.net, best), 1e-9);
    assert.equal(loads(p.net, 0).reduce((a, b) => a + b), p.city.trips.reduce((s, t) => s + t.routes[0].length - 1, 0));
  });
});

const ham = ({ n, ising, scale }, s) => { // H(s) written out as Pauli strings
  const word = (...at) => Array.from({ length: n }, (_, q) => (at.includes(q) ? 'Z' : 'I')).join('');
  const terms = [];
  for (let i = 0; i < n; i++) {
    terms.push({ c: -(1 - s), p: word(i).replace('Z', 'X') }, { c: (s * ising.h[i]) / scale, p: word(i) });
    for (let j = i + 1; j < n; j++) terms.push({ c: (s * ising.J[i][j]) / scale, p: word(i, j) });
  }
  return new PauliSum(n, terms);
};

test('the anneal matches independent exact evolution under the same schedule', () => {
  const p = makeProblem(CITIES[0], 5);
  const time = 6;
  const a = new Anneal(p, time, 0.02);
  const s = new State(5);
  for (let q = 0; q < 5; q++) s.h(q);
  while (!a.finished) {
    ham(p, (a.done + 0.5) / a.steps).evolve(s, a.dt);
    a.step();
  }
  near(a.state.fidelity(s), 1, 1e-6);
  near(a.state.norm(), 1, 1e-10);
});

test('the Lanczos levels match full diagonalisation along the schedule', () => {
  const p = makeProblem(CITIES[1], 6);
  [0.05, 0.4, 0.75, 0.95, 1].forEach((s) => {
    const { values } = eighReal(ham(p, s).dense().re, 64);
    const [a, b] = lowestTwo(p, s);
    near(a, values[0], 1e-7);
    near(b, values[1], 1e-7);
  });
});

test('the gap is converged for all twelve qubits', () => {
  const p = makeProblem(CITIES[0]);
  [0.25, 0.4375].forEach((s) => {
    const [[a, b], [c, d]] = [lowestTwo(p, s), lowestTwo(p, s, 140)];
    near(b - a, d - c, 1e-3);
  });
});

test('the gap is 2 at the start and ends at the distance between the two best plans', () => {
  const p = makeProblem(CITIES[0]);
  const early = lowestTwo(p, 1e-6);
  near(early[1] - early[0], 2, 1e-4);
  const late = lowestTwo(p, 1);
  near(late[1] - late[0], p.energy[p.ranking[1]] - p.energy[p.best], 1e-4);
});

test('a slow anneal ends in the best plan, a fast one does not, and the norm holds', () => {
  const p = makeProblem(CITIES[0]);
  const fast = new Anneal(p, 1).step(1e9);
  const slow = new Anneal(p, 250).step(1e9);
  assert.ok(fast.success < 0.05, `fast ${fast.success}`);
  assert.ok(slow.success > 0.9, `slow ${slow.success}`);
  near(slow.state.norm(), 1, 1e-9);
});

test('an instant quench leaves every plan equally likely', () => {
  const p = makeProblem(CITIES[0]);
  const a = new Anneal(p, 1e-6).step(1e9);
  a.state.probabilities().forEach((x) => near(x, 1 / 4096, 1e-6));
});

test('every listed city has one best plan and at least four valleys', () => {
  CITIES.forEach((seed) => {
    const p = makeProblem(seed);
    assert.ok(p.energy[p.ranking[1]] - p.energy[p.best] > 0.1, `city ${seed}`);
    assert.ok(valleys(p).length >= 4);
  });
});

test('simulated annealing: patience finds the best plan, one sweep usually does not', () => {
  const p = makeProblem(CITIES[0]);
  const rate = (sweeps) => { const r = rng(4); let hit = 0; for (let i = 0; i < 300; i++) if (coolOnce(p, sweeps, r) === p.best) hit += 1; return hit / 300; };
  assert.ok(rate(1) < 0.3);
  assert.ok(rate(400) > 0.85);
});

test('every downhill walk ends where no single driver can do better', () => {
  const p = makeProblem(CITIES[0]);
  for (let plan = 0; plan < 4096; plan += 37) {
    const floor = descend(p, plan);
    assert.ok(p.scores[floor] <= p.scores[plan]);
    for (let q = 0; q < 12; q++) assert.ok(p.scores[floor ^ (1 << q)] >= p.scores[floor]);
  }
});

test('the landscape shows every plan once and neighbours differ by one driver', () => {
  [10, 11, 12].forEach((n) => {
    const p = makeProblem(CITIES[0], n);
    const { width, depth, plans } = foldPlans(p);
    assert.equal(new Set(plans).size, 1 << n);
    assert.equal(plans[Math.floor(0.6 * depth) * width + Math.floor(0.42 * width)], p.best);
    const one = (a, b) => { const d = a ^ b; return d !== 0 && (d & (d - 1)) === 0; };
    for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) {
      if (x + 1 < width) assert.ok(one(plans[z * width + x], plans[z * width + x + 1]));
      if (z + 1 < depth) assert.ok(one(plans[z * width + x], plans[(z + 1) * width + x]));
    }
  });
});

test('repeats for 99% confidence', () => {
  near(repeatsFor99(0.5), Math.log(0.01) / Math.log(0.5));
  assert.equal(repeatsFor99(1), 1);
});
