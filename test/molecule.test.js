import test from 'node:test';
import assert from 'node:assert/strict';
import { State, rng } from '../js/quantum/sim.js';
import { PauliSum } from '../js/quantum/hamiltonian.js';
import {
  BOHR, CHEMICAL_ACCURACY, Cloud, MOLECULES, Surface, Vqe, boys, densityAt, densityGaussians, densityMatrix, exactGround, excitation,
  hartreeFock, integrals, ladder, makeAtoms, qubitHamiltonian, shotNoise, solve,
} from '../js/os/apps/molecule/physics.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('Boys function matches numerical integration on both sides of the switch to the asymptotic form', () => {
  [0, 1e-9, 0.3, 4, 20, 33.9, 34.1, 90].forEach((t) => {
    const n = 20000;
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.exp(-t * ((i + 0.5) / n) ** 2) / n;
    near(boys(t), s, 1e-8);
  });
});

test('one hydrogen atom in STO-3G has the textbook energy of −0.466582 hartree', () => {
  const { S, h } = integrals(makeAtoms(['H'], [[0, 0, 0]]));
  near(S[0], 1, 1e-7);
  near(h[0], -0.466582, 1e-5);
});

test('H2 at 0.7414 Å: Hartree-Fock −1.1167, full CI −1.1373', () => {
  const p = solve('h2', 0.7414);
  near(p.hf.energy, -1.1167, 5e-5);
  near(p.exact.energy, -1.1373, 5e-5);
});

test('H2 full CI from the qubits equals the two-by-two matrix written directly in integrals', () => {
  const p = solve('h2', 1.3);
  const { n, h, eri, repulsion } = p.ints;
  const { C } = p.hf;
  const mo = (a, b) => { let s = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += C[i * n + a] * h[i * n + j] * C[j * n + b]; return s; };
  const two = (a, b, c, d) => {
    let s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) for (let l = 0; l < n; l++) {
      s += C[i * n + a] * C[j * n + b] * C[k * n + c] * C[l * n + d] * eri[((i * n + j) * n + k) * n + l];
    }
    return s;
  };
  const E0 = 2 * mo(0, 0) + two(0, 0, 0, 0);
  const E1 = 2 * mo(1, 1) + two(1, 1, 1, 1);
  const K = two(0, 1, 0, 1);
  near(p.exact.energy, repulsion + (E0 + E1) / 2 - Math.sqrt(((E1 - E0) / 2) ** 2 + K * K), 1e-9);
  near(p.hf.energy, repulsion + E0, 1e-9);
});

test('HeH+ at 1.4632 bohr gives the published orbital energy −1.597448 (arXiv:2401.00019, exponents of Szabo and Ostlund)', () => {
  const atoms = makeAtoms(['He', 'H'], [[0, 0, 0], [1.4632 * BOHR, 0, 0]]);
  const k = (2.0925 / 1.24) ** 2;
  atoms[0].a = makeAtoms(['H'], [[0, 0, 0]])[0].a.map((a) => a * k);
  atoms[0].c = makeAtoms(['H'], [[0, 0, 0]])[0].c.map((c) => c * k ** 0.75);
  const hf = hartreeFock(integrals(atoms), 2);
  near(hf.levels[0], -1.597448, 2e-5);
  near(Math.abs(hf.C[0]), 0.801918, 2e-5);
  near(Math.abs(hf.C[2]), 0.3368, 2e-5);
});

test('HeH+ has its STO-3G minimum near 92 pm, as in the 2014 photonic experiment (92.3 ± 0.1 pm)', () => {
  const e = (d) => solve('hehp', d).exact.energy;
  assert.ok(e(0.918) < e(0.9) && e(0.918) < e(0.94));
});

test('H3+ at 0.986 Å matches the published full CI energy −1.27443766', () => {
  near(solve('h3p', 0.986).exact.energy, -1.27443765658, 2e-6);
});

test('pulled apart, H2 becomes two free hydrogen atoms and Hartree-Fock misses it badly', () => {
  const p = solve('h2', 8);
  near(p.exact.energy, 2 * -0.466582, 1e-5);
  assert.ok(p.hf.energy - p.exact.energy > 0.2);
});

test('ladder operators obey the fermion rules on every state', () => {
  const act = (terms, s) => { // apply Σ c·P with complex coefficients
    const out = new State(4);
    out.re.fill(0);
    terms.forEach(({ x, z, re, im }) => {
      for (let i = 0; i < 16; i++) {
        const ones = [...((i & z) >>> 0).toString(2)].filter((b) => b === '1').length;
        const ys = [...((x & z) >>> 0).toString(2)].filter((b) => b === '1').length;
        const [c, d] = [[1, 0], [0, 1], [-1, 0], [0, -1]][(ys + 2 * ones) % 4];
        const [r, m] = [re * c - im * d, re * d + im * c];
        out.re[i ^ x] += r * s.re[i] - m * s.im[i];
        out.im[i ^ x] += r * s.im[i] + m * s.re[i];
      }
    });
    return out;
  };
  const rand = rng(3);
  const s = new State(4);
  for (let i = 0; i < 16; i++) { s.re[i] = rand() - 0.5; s.im[i] = rand() - 0.5; }
  for (let p = 0; p < 4; p++) {
    for (let q = 0; q < 4; q++) {
      const a = act(ladder(p), act(ladder(q, true), s));
      const b = act(ladder(q, true), act(ladder(p), s));
      const c = act(ladder(p), act(ladder(q), s));
      const d = act(ladder(q), act(ladder(p), s));
      for (let i = 0; i < 16; i++) {
        near(a.re[i] + b.re[i], p === q ? s.re[i] : 0, 1e-12);
        near(c.re[i] + d.re[i], 0, 1e-12);
      }
    }
  }
});

test('the double lift is the same rotation as eight Pauli exponentials on a quantum computer', () => {
  const angle = 0.37;
  const rand = rng(9);
  const s = new State(4);
  for (let i = 0; i < 16; i++) s.re[i] = rand() - 0.5;
  s.normalize();
  const t = s.clone();
  excitation([0, 2], [1, 3], 4).forEach(([a, b, sign]) => {
    const [x, y] = [s.re[a], s.re[b]];
    s.re[a] = Math.cos(angle) * x - Math.sin(angle) * sign * y;
    s.re[b] = Math.cos(angle) * y + Math.sin(angle) * sign * x;
  });
  // i(τ − τ†) expanded in Pauli strings; each has an odd number of Y.
  const words = ['X', 'Y'].flatMap((a) => ['X', 'Y'].flatMap((b) => ['X', 'Y'].flatMap((c) => ['X', 'Y'].map((d) => a + b + c + d))))
    .filter((w) => (w.split('Y').length - 1) % 2);
  assert.equal(words.length, 8);
  const G = words.map((p) => {
    // coefficient = Tr(P·i(τ − τ†))/16 with τ|a⟩ = sign|b⟩
    const P = new PauliSum(4, [{ c: 1, p }]).dense();
    let c = 0;
    excitation([0, 2], [1, 3], 4).forEach(([a, b, sign]) => { c -= (sign * (P.im[a * 16 + b] - P.im[b * 16 + a])) / 16; });
    return { c, p };
  });
  G.forEach((term) => near(Math.abs(term.c), 1 / 8));
  new PauliSum(4, G).evolve(t, angle);
  near(s.fidelity(t), 1, 1e-10);
});

test('the circuit energy is never below exact, and reaches chemical accuracy for the two-electron molecules', () => {
  [['h2', 0.5], ['h2', 0.74], ['h2', 2.4], ['hehp', 0.92], ['hehp', 1.8], ['h3p', 0.98], ['h3p', 2.2], ['h4', 0.9]].forEach(([id, d]) => {
    const p = solve(id, d);
    const v = new Vqe(p).converge();
    assert.ok(v.energy >= p.exact.energy - 1e-10, `${id} at ${d}`);
    assert.ok(v.energy - p.exact.energy < CHEMICAL_ACCURACY, `${id} at ${d}: ${v.energy - p.exact.energy}`);
    assert.ok(v.energy < p.hf.energy + 1e-9);
  });
});

test('from random angles the loop only ever goes down and two-electron molecules always end at the same energy', () => {
  Object.keys(MOLECULES).forEach((id) => {
    const p = solve(id, MOLECULES[id].start);
    const best = new Vqe(p).converge().energy;
    [1, 2, 3].forEach((seed) => {
      const rand = rng(seed);
      const v = new Vqe(p, Float64Array.from({ length: p.ansatz.angles }, () => (rand() - 0.5) * 1.6));
      let last = v.energy;
      for (let i = 0; i < 120 && !v.settled; i++) {
        const e = v.step(0.25);
        assert.ok(e <= last + 1e-12);
        last = e;
      }
      if (id === 'h4') assert.ok(last < p.hf.energy && last >= p.exact.energy - 1e-10); // several dips: a known VQE problem
      else near(last, best, 1e-5);
    });
  });
});

test('slopes from the backward pass match finite differences', () => {
  const p = solve('h4', 1.2);
  const rand = rng(5);
  const theta = Float64Array.from({ length: p.ansatz.angles }, () => rand() - 0.5);
  const v = new Vqe(p, theta);
  const { grad } = v.evaluate(theta);
  theta.forEach((_, k) => {
    const [a, b] = [theta.slice(), theta.slice()];
    a[k] += 1e-4;
    b[k] -= 1e-4;
    near((v.evaluate(a).energy - v.evaluate(b).energy) / 2e-4, grad[k], 1e-6);
  });
});

test('the density integrates to the number of electrons, on a grid and from its Gaussians', () => {
  [['h2', 0.74], ['h2', 2], ['hehp', 0.92], ['h3p', 0.98], ['h4', 0.9]].forEach(([id, d]) => {
    const p = solve(id, d);
    const D = densityMatrix(p, new Vqe(p).converge().state);
    let grid = 0;
    const h = 0.25;
    for (let x = -8; x <= 8; x += h) for (let y = -6; y <= 6; y += h) for (let z = -5; z <= 5; z += h) grid += densityAt(p.atoms, D, x, y, z) * h ** 3;
    near(grid, p.electrons, 0.02);
    const sum = densityGaussians(p.atoms, D).reduce((s, [, , , a, w]) => s + w * (Math.PI / a) ** 1.5, 0);
    near(sum, p.electrons, 1e-6);
    const at = [0.3, 0.2, -0.4];
    near(densityGaussians(p.atoms, D).reduce((s, [x, y, z, a, w]) => s + w * Math.exp(-a * ((x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2)), 0), densityAt(p.atoms, D, ...at), 1e-10);
  });
});

test('when HeH+ breaks, both electrons stay with the helium', () => {
  const p = solve('hehp', 3);
  const D = densityMatrix(p, p.exact.state);
  assert.ok(D[0] > 1.98 && D[3] < 0.02);
});

test('shot noise matches the spread of simulated readings', () => {
  const p = solve('h2', 0.74);
  const { state } = new Vqe(p).converge();
  const shots = 200;
  const rand = rng(12);
  const words = p.ham.terms.map((t) => [0, 1, 2, 3].map((q) => 'IXZY'[((t.flip >> q) & 1) + 2 * ((t.sign >> q) & 1)]).join(''));
  const chance = words.map((w) => (1 + state.expPauli(w)) / 2);
  const readings = Array.from({ length: 400 }, () => p.ham.terms.reduce((e, t, k) => {
    if (words[k] === 'IIII') return e + t.c;
    let up = 0;
    for (let i = 0; i < shots; i++) if (rand() < chance[k]) up += 1;
    return e + t.c * ((2 * up) / shots - 1);
  }, 0));
  const mean = readings.reduce((a, b) => a + b, 0) / readings.length;
  const spread = Math.sqrt(readings.reduce((a, b) => a + (b - mean) ** 2, 0) / readings.length);
  assert.ok(Math.abs(spread / shotNoise(p.ham, state, shots) - 1) < 0.15);
  near(mean, p.exact.energy, 3e-3);
});

test('the qubit Hamiltonian does not depend on which orbitals describe the molecule', () => {
  const p = solve('h3p', 1.1);
  const c = Math.cos(0.4);
  const s = Math.sin(0.4);
  const C = p.hf.C.slice();
  for (let i = 0; i < 3; i++) {
    C[i * 3] = c * p.hf.C[i * 3] - s * p.hf.C[i * 3 + 2];
    C[i * 3 + 2] = s * p.hf.C[i * 3] + c * p.hf.C[i * 3 + 2];
  }
  near(exactGround(qubitHamiltonian(p.ints, C), 3, 2).energy, p.exact.energy, 1e-9);
});

/** Connected pieces of a triangle mesh, after checking that it is closed. */
const pieces = (surface) => {
  const parent = Array.from({ length: surface.vertices }, (_, i) => i);
  const find = (i) => { let r = i; while (parent[r] !== r) r = parent[r]; parent[i] = r; return r; };
  const edges = new Map();
  for (let t = 0; t < surface.indices; t += 3) {
    const [a, b, c] = surface.index.slice(t, t + 3);
    [[a, b], [b, c], [c, a]].forEach(([p, q]) => { parent[find(p)] = find(q); edges.set(`${p},${q}`, true); });
  }
  edges.forEach((_, k) => { const [p, q] = k.split(','); assert.ok(edges.has(`${q},${p}`), 'surface has a hole'); });
  return new Set(parent.map((_, i) => find(i))).size;
};

test('the surface lies on the chosen density, faces outward, and splits in two as the bond breaks', () => {
  const surface = new Surface();
  [[0.74, 1], [3, 2]].forEach(([d, count]) => {
    const p = solve('h2', d);
    const D = densityMatrix(p, p.exact.state);
    surface.build(p.atoms, D, 0.03);
    assert.equal(pieces(surface), count);
    for (let i = 0; i < surface.vertices; i += 7) {
      const [x, y, z] = surface.positions.slice(i * 3, i * 3 + 3);
      const [u, v, w] = surface.normals.slice(i * 3, i * 3 + 3);
      near(densityAt(p.atoms, D, x, y, z), 0.03, 1e-3);
      assert.ok(densityAt(p.atoms, D, x + 0.05 * u, y + 0.05 * v, z + 0.05 * w) < 0.03);
    }
    const [a, b, c] = surface.index;
    const at = (i) => [0, 1, 2].map((k) => surface.positions[i * 3 + k]);
    const [A, B, C] = [at(a), at(b), at(c)];
    const [e, f] = [B.map((q, k) => q - A[k]), C.map((q, k) => q - A[k])];
    const cross = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    assert.ok(cross.reduce((s, q, k) => s + q * surface.normals[a * 3 + k], 0) > 0, 'triangles wind outward');
  });
});

test('the point cloud settles into the density, and follows it when the bond changes', () => {
  const cloud = new Cloud(6000, rng(2));
  ['0.92', '3'].forEach((d) => {
    const p = solve('hehp', Number(d));
    const D = densityMatrix(p, p.exact.state);
    cloud.aim(p.atoms, D);
    for (let k = 0; k < 150; k++) cloud.stir(0.4, 0.15);
    // compare the mean distance from helium along the axis with a grid integral
    let [sum, mean] = [0, 0];
    const h = 0.2;
    for (let x = -6; x <= 6; x += h) for (let y = -4; y <= 4; y += h) for (let z = -4; z <= 4; z += h) {
      const n = densityAt(p.atoms, D, x, y, z);
      sum += n;
      mean += n * Math.abs(x - p.atoms[0].p[0]);
    }
    let seen = 0;
    for (let i = 0; i < 6000; i++) seen += Math.abs(cloud.points[i * 3] - p.atoms[0].p[0]) / 6000;
    near(seen, mean / sum, 0.03);
  });
});
