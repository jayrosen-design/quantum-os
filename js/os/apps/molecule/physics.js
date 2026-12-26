// Quantum chemistry from first principles for molecules made of hydrogen and helium. No DOM, no three.js.
// Geometry → STO-3G integrals → Hartree-Fock orbitals → second-quantised Hamiltonian → qubits (Jordan-Wigner) →
// a unitary coupled-cluster circuit tuned by energy, and exact diagonalisation. Energies are in hartree.
import { State } from '../../../quantum/sim.js';
import { PauliSum, eighReal } from '../../../quantum/hamiltonian.js';

export const BOHR = 0.529177210903; // ångström
export const CHEMICAL_ACCURACY = 1.5936e-3; // 1 kcal/mol
const POINTS = 3; // Gaussians per orbital

// STO-3G from the Basis Set Exchange: three Gaussians per 1s orbital.
const COEFFICIENTS = [0.1543289673, 0.5353281423, 0.4446345422];
const ELEMENTS = {
  H: { charge: 1, exponents: [3.425250914, 0.6239137298, 0.168855404] },
  He: { charge: 2, exponents: [6.362421394, 1.158922999, 0.3136497915] },
};

const chain = (count, gap) => Array.from({ length: count }, (_, i) => [(i - (count - 1) / 2) * gap, 0, 0]);
const triangle = (side) => [90, 210, 330].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return [(side / Math.sqrt(3)) * Math.cos(a), (side / Math.sqrt(3)) * Math.sin(a), 0];
});

/** Distances are in ångström. `singles` is false where symmetry forbids one-electron moves. */
export const MOLECULES = {
  h2: { elements: ['H', 'H'], electrons: 2, place: (d) => chain(2, d), range: [0.4, 3], start: 0.74, singles: false },
  hehp: { elements: ['He', 'H'], electrons: 2, place: (d) => chain(2, d), range: [0.5, 3], start: 0.92, singles: true },
  h3p: { elements: ['H', 'H', 'H'], electrons: 2, place: triangle, range: [0.55, 3], start: 0.98, singles: true },
  h4: { elements: ['H', 'H', 'H', 'H'], electrons: 4, place: (d) => chain(4, d), range: [0.55, 2.5], start: 0.9, singles: true },
};

/** Boys function F0(t) = ∫₀¹ exp(−t u²) du. */
export function boys(t) {
  if (t > 34) return 0.5 * Math.sqrt(Math.PI / t); // erfc(√34) is below 1e-16
  let term = 1;
  let sum = 1;
  for (let k = 1; k < 200 && term > sum * 1e-17; k++) {
    term *= (2 * t) / (2 * k + 1);
    sum += term;
  }
  return Math.exp(-t) * sum;
}

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** One 1s orbital per atom, as normalised Gaussians: [{ p, charge, a: exponents, c: weights }], in bohr. */
export function makeAtoms(elements, positionsAngstrom) {
  return elements.map((name, i) => {
    const { charge, exponents } = ELEMENTS[name];
    const c = exponents.map((a, k) => COEFFICIENTS[k] * ((2 * a) / Math.PI) ** 0.75);
    return { name, charge, a: exponents, c, p: positionsAngstrom[i].map((x) => x / BOHR) };
  });
}

/** Every product of two Gaussians is a single Gaussian; list them for each pair of orbitals. */
function pairProducts(A, B) {
  const r2 = dist2(A.p, B.p);
  const out = [];
  for (let i = 0; i < POINTS; i++) {
    for (let j = 0; j < POINTS; j++) {
      const p = A.a[i] + B.a[j];
      const m = (A.a[i] * B.a[j]) / p;
      out.push({
        p, m, r2, k: A.c[i] * B.c[j] * Math.exp(-m * r2), at: A.p.map((x, d) => (A.a[i] * x + B.a[j] * B.p[d]) / p),
      });
    }
  }
  return out;
}

/** Overlap S, one-electron core matrix h (kinetic plus attraction) and two-electron integrals (ij|kl). */
export function integrals(atoms) {
  const n = atoms.length;
  const S = new Float64Array(n * n);
  const T = new Float64Array(n * n);
  const V = new Float64Array(n * n);
  const eri = new Float64Array(n ** 4);
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      const g = pairProducts(atoms[i], atoms[j]);
      let [s, t, v] = [0, 0, 0];
      g.forEach(({ p, m, r2, k, at }) => {
        const o = k * (Math.PI / p) ** 1.5;
        s += o;
        t += o * m * (3 - 2 * m * r2);
        atoms.forEach((C) => { v -= ((2 * Math.PI) / p) * C.charge * k * boys(p * dist2(at, C.p)); });
      });
      S[i * n + j] = S[j * n + i] = s;
      T[i * n + j] = T[j * n + i] = t;
      V[i * n + j] = V[j * n + i] = v;
      pairs.push({ i, j, g });
    }
  }
  pairs.forEach((x, a) => {
    for (let b = 0; b <= a; b++) {
      const y = pairs[b];
      let sum = 0;
      x.g.forEach((u) => y.g.forEach((w) => {
        const q = u.p + w.p;
        sum += ((2 * Math.PI ** 2.5) / (u.p * w.p * Math.sqrt(q))) * u.k * w.k * boys(((u.p * w.p) / q) * dist2(u.at, w.at));
      }));
      [[x.i, x.j], [x.j, x.i]].forEach(([i, j]) => [[y.i, y.j], [y.j, y.i]].forEach(([k, l]) => {
        eri[((i * n + j) * n + k) * n + l] = sum;
        eri[((k * n + l) * n + i) * n + j] = sum;
      }));
    }
  });
  let repulsion = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) repulsion += (atoms[i].charge * atoms[j].charge) / Math.sqrt(dist2(atoms[i].p, atoms[j].p));
  }
  return { n, S, T, V, h: T.map((x, i) => x + V[i]), eri, repulsion };
}

const matmul = (A, B, n) => {
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) out[i * n + j] += A[i * n + k] * B[k * n + j];
  return out;
};
const transpose = (A, n) => A.map((_, i) => A[(i % n) * n + Math.floor(i / n)]);
/** Eigenvectors as columns in ascending order. */
const eigen = (A, n) => {
  const { values, v, order } = eighReal(A, n);
  return { values, C: v.map((_, i) => v[Math.floor(i / n) * n + order[i % n]]) };
};

/** Restricted Hartree-Fock: every pair of electrons shares one orbital. Columns of C are the orbitals. */
export function hartreeFock({ n, S, h, eri, repulsion }, electrons) {
  const s = eigen(S, n);
  const root = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) root[i * n + j] += (s.C[i * n + k] * s.C[j * n + k]) / Math.sqrt(s.values[k]);
  const solve = (F) => {
    const e = eigen(matmul(matmul(root, F, n), root, n), n);
    return { values: e.values, C: matmul(root, e.C, n) };
  };
  const occupied = electrons / 2;
  const densityOf = (C) => {
    const P = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < occupied; k++) P[i * n + j] += 2 * C[i * n + k] * C[j * n + k];
    return P;
  };
  let orbitals = solve(h);
  let P = densityOf(orbitals.C);
  let F = h;
  for (let round = 0; round < 400; round++) {
    F = Float64Array.from(h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) for (let l = 0; l < n; l++) {
      F[i * n + j] += P[k * n + l] * (eri[((i * n + j) * n + k) * n + l] - 0.5 * eri[((i * n + k) * n + j) * n + l]);
    }
    orbitals = solve(F);
    const next = densityOf(orbitals.C);
    const change = Math.max(...next.map((x, i) => Math.abs(x - P[i])));
    P = P.map((x, i) => x + (round < 3 ? 1 : 0.6) * (next[i] - x));
    if (change < 1e-11) break;
  }
  // Fix each orbital's arbitrary sign so results vary smoothly with distance.
  for (let k = 0; k < n; k++) {
    let lead = 0;
    while (Math.abs(orbitals.C[lead * n + k]) < 1e-6) lead += 1;
    if (orbitals.C[lead * n + k] < 0) for (let i = 0; i < n; i++) orbitals.C[i * n + k] *= -1;
  }
  let energy = repulsion;
  for (let i = 0; i < n * n; i++) energy += 0.5 * P[i] * (h[i] + F[i]);
  return { energy, C: orbitals.C, levels: orbitals.values, P };
}

// Pauli strings as bit masks: (x, z) stands for the string with X where x is set, Z where z is set and Y where both are.
const pop = (v) => { let c = 0; for (let b = v; b; b &= b - 1) c += 1; return c; };
const TURN = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function multiply(A, B) {
  const out = new Map();
  A.forEach((a) => B.forEach((b) => {
    const x = a.x ^ b.x;
    const z = a.z ^ b.z;
    const [c, s] = TURN[(pop(a.x & a.z) + pop(b.x & b.z) - pop(x & z) + 2 * pop(a.z & b.x) + 8) & 3];
    const re = a.re * b.re - a.im * b.im;
    const im = a.re * b.im + a.im * b.re;
    const key = (x << 10) | z;
    const t = out.get(key) || { x, z, re: 0, im: 0 };
    t.re += re * c - im * s;
    t.im += re * s + im * c;
    out.set(key, t);
  }));
  return [...out.values()].filter((t) => Math.abs(t.re) + Math.abs(t.im) > 1e-12);
}

/** Jordan-Wigner: remove (or add) one electron in spin-orbital q, with a Z on every earlier qubit. */
export function ladder(q, add = false) {
  const tail = (1 << q) - 1;
  return [
    { x: 1 << q, z: tail, re: 0.5, im: 0 },
    { x: 1 << q, z: tail | (1 << q), re: 0, im: add ? -0.5 : 0.5 },
  ];
}

const pauliText = ({ x, z }, qubits) => Array.from({ length: qubits }, (_, q) => 'IXZY'[((x >> q) & 1) | (((z >> q) & 1) << 1)]).join('');

// Products of spin-summed hops E_pq = a†p↑ aq↑ + a†p↓ aq↓ depend only on the number of orbitals, so keep them.
const hopCache = {};
function hops(n) {
  if (hopCache[n]) return hopCache[n];
  const E = [];
  for (let p = 0; p < n; p++) {
    for (let q = 0; q < n; q++) {
      E.push([0, n].flatMap((spin) => multiply(ladder(p + spin, true), ladder(q + spin))));
    }
  }
  hopCache[n] = { E, EE: E.map((a) => E.map((b) => multiply(a, b))) };
  return hopCache[n];
}

/** Qubit Hamiltonian. Qubits 0…n−1 hold spin-up orbitals and n…2n−1 spin-down, lowest energy first. */
export function qubitHamiltonian({ n, h, eri, repulsion }, C) {
  const mo = matmul(matmul(transpose(C, n), h, n), C, n);
  // (pq|rs) in the orbital basis, one index at a time.
  let g = eri;
  for (let pass = 0; pass < 4; pass++) {
    const next = new Float64Array(n ** 4);
    for (let a = 0; a < n ** 4; a++) {
      const i = Math.floor(a / n ** 3);
      const rest = a % n ** 3;
      for (let p = 0; p < n; p++) next[rest * n + p] += C[i * n + p] * g[a]; // rotates the index order each pass
    }
    g = next;
  }
  const { E, EE } = hops(n);
  const sum = new Map([[0, { x: 0, z: 0, c: repulsion }]]);
  const add = (terms, k) => terms.forEach(({ x, z, re }) => {
    const key = (x << 10) | z;
    const t = sum.get(key) || { x, z, c: 0 };
    t.c += k * re;
    sum.set(key, t);
  });
  for (let p = 0; p < n; p++) {
    for (let q = 0; q < n; q++) {
      let one = mo[p * n + q];
      for (let r = 0; r < n; r++) one -= 0.5 * g[((p * n + r) * n + r) * n + q];
      add(E[p * n + q], one);
      for (let rs = 0; rs < n * n; rs++) add(EE[p * n + q][rs], 0.5 * g[(p * n + q) * n * n + rs]);
    }
  }
  const terms = [...sum.values()].filter((t) => Math.abs(t.c) > 1e-10).map((t) => ({ c: t.c, p: pauliText(t, 2 * n) }));
  return new PauliSum(2 * n, terms);
}

/** Exact ground state: diagonalise the qubit Hamiltonian among states with the right number of electrons. */
export function exactGround(ham, n, electrons) {
  const low = (1 << n) - 1;
  const half = electrons / 2;
  const basis = [];
  for (let i = 0; i < ham.dim; i++) if (pop(i & low) === half && pop(i >> n) === half) basis.push(i);
  const d = basis.length;
  const m = new Float64Array(d * d);
  const zero = new Float64Array(ham.dim);
  const v = new Float64Array(ham.dim);
  const r = new Float64Array(ham.dim);
  const im = new Float64Array(ham.dim);
  basis.forEach((b, j) => {
    v.fill(0);
    v[b] = 1;
    ham.apply(v, zero, r, im);
    basis.forEach((a, i) => { m[i * d + j] = r[a]; });
  });
  const { values, C } = eigen(m, d);
  const state = new State(ham.n);
  state.re.fill(0);
  basis.forEach((b, i) => { state.re[b] = C[i * d]; });
  return { energy: values[0], state };
}

/**
 * Rotation exp(θ(τ − τ†)), where τ lifts electrons from orbitals `from` to orbitals `to`. It mixes pairs of basis
 * states, so store the pairs and their Jordan-Wigner signs.
 */
export function excitation(from, to, qubits) {
  const pairs = [];
  const moves = [...from.map((q) => [q, 0]), ...[...to].reverse().map((q) => [q, 1])];
  for (let i = 0; i < 1 << qubits; i++) {
    let s = i;
    let sign = 1;
    const allowed = moves.every(([q, bit]) => {
      if (((s >> q) & 1) === bit) return false;
      if (pop(s & ((1 << q) - 1)) & 1) sign = -sign;
      s ^= 1 << q;
      return true;
    });
    if (allowed) pairs.push([i, s, sign]);
  }
  return pairs;
}

/** Unitary coupled cluster with single and double lifts. Spin partners share one angle. Returns gates { k, pairs }. */
export function buildAnsatz(n, electrons, singles) {
  const occupied = electrons / 2;
  const gates = [];
  let k = 0;
  const add = (list) => {
    list.forEach(([from, to]) => gates.push({ k, from, to, pairs: excitation(from, to, 2 * n) }));
    k += 1;
  };
  for (let i = 0; i < occupied; i++) {
    for (let j = 0; j <= i; j++) {
      for (let a = occupied; a < n; a++) {
        for (let b = occupied; b < n; b++) {
          if (i === j && b > a) continue;
          const mirror = i === j && a === b ? [] : [[[j, n + i], [b, n + a]]];
          add([[[i, n + j], [a, n + b]], ...mirror]);
          if (i !== j && b < a) add([[[i, j], [a, b]], [[n + i, n + j], [n + a, n + b]]]);
        }
      }
    }
  }
  if (singles) {
    for (let i = 0; i < occupied; i++) for (let a = occupied; a < n; a++) add([[[i], [a]], [[n + i], [n + a]]]);
  }
  return { gates, angles: k };
}

function rotate(v, pairs, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let i = 0; i < pairs.length; i++) {
    const [a, b, sign] = pairs[i];
    const x = v[a];
    const y = v[b];
    v[a] = c * x - s * sign * y;
    v[b] = c * y + s * sign * x;
  }
}

const cache = {};
/** Everything about one molecule at one distance (ångström). */
export function solve(id, distance) {
  const { elements, electrons, place, singles } = MOLECULES[id];
  const n = elements.length;
  const atoms = makeAtoms(elements, place(distance));
  const ints = integrals(atoms);
  const hf = hartreeFock(ints, electrons);
  const ham = qubitHamiltonian(ints, hf.C);
  const exact = exactGround(ham, n, electrons);
  cache[id] = cache[id] || buildAnsatz(n, electrons, singles);
  return {
    id, distance, n, electrons, atoms, ints, hf, ham, exact, ansatz: cache[id], reference: ((1 << (electrons / 2)) - 1) * (1 + (1 << n)),
  };
}

/** The variational loop: a circuit with adjustable angles, and an optimiser that lowers the energy it measures. */
export class Vqe {
  constructor(problem, theta = null) {
    this.problem = problem;
    this.state = new State(problem.ham.n);
    this.start(theta || new Float64Array(problem.ansatz.angles));
  }

  start(theta) {
    this.theta = Float64Array.from(theta);
    this.B = null;
    this.iterations = 0;
    this.stuck = false;
    Object.assign(this, this.evaluate(this.theta));
    this.prepare();
    return this;
  }

  /** Run the circuit on |reference⟩ and leave the result in this.state. */
  prepare(theta = this.theta) {
    const { ansatz, reference } = this.problem;
    this.state.reset(reference);
    ansatz.gates.forEach((g) => rotate(this.state.re, g.pairs, theta[g.k]));
    return this.state;
  }

  /** Energy and its slope with respect to every angle, by running the circuit forwards and then backwards. */
  evaluate(theta) {
    const { ansatz: { gates, angles }, ham } = this.problem;
    const psi = this.prepare(theta).re.slice();
    const w = new Float64Array(ham.dim);
    ham.apply(psi, new Float64Array(ham.dim), w, new Float64Array(ham.dim));
    let energy = 0;
    for (let i = 0; i < ham.dim; i++) energy += psi[i] * w[i];
    const grad = new Float64Array(angles);
    for (let g = gates.length - 1; g >= 0; g--) {
      const { k, pairs } = gates[g];
      for (let i = 0; i < pairs.length; i++) {
        const [a, b, sign] = pairs[i];
        grad[k] += 2 * sign * (w[b] * psi[a] - w[a] * psi[b]);
      }
      rotate(psi, pairs, -theta[k]);
      rotate(w, pairs, -theta[k]);
    }
    return { energy, grad };
  }

  get slope() { return Math.hypot(...this.grad); }

  /** One pass of the loop (BFGS with a cautious step length). Returns the new energy. */
  step(longest = 0.6) {
    const d = this.theta.length;
    const { grad } = this;
    if (!this.B) {
      this.B = new Float64Array(d * d);
      for (let i = 0; i < d; i++) this.B[i * d + i] = 0.5;
    }
    let move = grad.map((_, i) => { let s = 0; for (let j = 0; j < d; j++) s -= this.B[i * d + j] * grad[j]; return s; });
    let down = move.reduce((s, x, i) => s + x * grad[i], 0);
    if (down >= 0) { move = grad.map((x) => -0.5 * x); down = -0.5 * this.slope ** 2; this.B = null; }
    const size = Math.hypot(...move);
    let k = Math.min(1, longest / (size || 1));
    let next = null;
    for (let tries = 0; tries < 24; tries++, k /= 2) {
      const theta = this.theta.map((x, i) => x + k * move[i]);
      const trial = this.evaluate(theta);
      if (trial.energy <= this.energy + 1e-4 * k * down) { next = { theta, ...trial }; break; }
    }
    this.iterations += 1;
    if (!next) { this.stuck = true; this.prepare(); return this.energy; }
    if (this.B) {
      const s = next.theta.map((x, i) => x - this.theta[i]);
      const y = next.grad.map((x, i) => x - grad[i]);
      const sy = s.reduce((t, x, i) => t + x * y[i], 0);
      if (sy > 1e-14) {
        const By = y.map((_, i) => { let t = 0; for (let j = 0; j < d; j++) t += this.B[i * d + j] * y[j]; return t; });
        const yBy = y.reduce((t, x, i) => t + x * By[i], 0);
        for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) {
          this.B[i * d + j] += ((sy + yBy) * s[i] * s[j]) / sy ** 2 - (By[i] * s[j] + s[i] * By[j]) / sy;
        }
      }
    }
    Object.assign(this, next);
    this.prepare();
    return this.energy;
  }

  get settled() { return this.stuck || this.slope < 1e-6; }

  converge(most = 200) {
    for (let i = 0; i < most && !this.settled; i++) this.step();
    return this;
  }
}

/** Electron density matrix in the atomic-orbital basis, read from a qubit state. */
export function densityMatrix({ n, hf: { C } }, state) {
  const D = new Float64Array(n * n);
  for (let p = 0; p < n; p++) {
    for (let q = 0; q < n; q++) {
      [0, n].forEach((spin) => {
        const [from, to] = [q + spin, p + spin];
        for (let i = 0; i < state.dim; i++) {
          if (!((i >> from) & 1)) continue;
          const mid = i ^ (1 << from);
          if ((mid >> to) & 1) continue;
          const flips = pop(i & ((1 << from) - 1)) + pop(mid & ((1 << to) - 1));
          const j = mid | (1 << to);
          D[p * n + q] += (flips & 1 ? -1 : 1) * (state.re[i] * state.re[j] + state.im[i] * state.im[j]);
        }
      });
    }
  }
  return matmul(matmul(C, D, n), transpose(C, n), n);
}

/** Electrons per cubic bohr at a point given in bohr. */
export function densityAt(atoms, P, x, y, z) {
  const n = atoms.length;
  const f = atoms.map(({ p, a, c }) => {
    const r2 = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2;
    return c[0] * Math.exp(-a[0] * r2) + c[1] * Math.exp(-a[1] * r2) + c[2] * Math.exp(-a[2] * r2);
  });
  let sum = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) sum += P[i * n + j] * f[i] * f[j];
  return sum;
}

/** The density as a sum of plain Gaussians [x, y, z, exponent, weight]: exact, and cheap to integrate along a line. */
export function densityGaussians(atoms, P) {
  const n = atoms.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      pairProducts(atoms[i], atoms[j]).forEach(({ p, k, at }) => out.push([...at, p, (i === j ? 1 : 2) * P[i * n + j] * k]));
    }
  }
  return out;
}

/** Expected spread of one energy reading when each Pauli term is measured `shots` times on a perfect machine. */
export function shotNoise({ terms, dim }, { re }, shots) {
  const variance = terms.reduce((sum, { c, flip, sign, ny }) => {
    let e = 0; // the state and the Hamiltonian are real, so only strings with an even number of Y appear
    for (let i = 0; i < dim; i++) e += (pop(i & sign) & 1 ? -1 : 1) * re[i] * re[i ^ flip];
    if (ny === 2) e = -e;
    return sum + c * c * (1 - e * e);
  }, 0);
  return Math.sqrt(variance / shots);
}

/** Density and its gradient at a point, written into out = [n, dx, dy, dz]. */
function densityGradient(atoms, P, x, y, z, out) {
  const n = atoms.length;
  const { f, g } = densityGradient;
  for (let i = 0; i < n; i++) {
    const { p, a, c } = atoms[i];
    const r2 = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2;
    f[i] = 0;
    g[i] = 0;
    for (let k = 0; k < POINTS; k++) {
      const e = c[k] * Math.exp(-a[k] * r2);
      f[i] += e;
      g[i] -= 2 * a[k] * e;
    }
  }
  out.fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += P[i * n + j] * f[j];
    const { p } = atoms[i];
    out[0] += s * f[i];
    out[1] += 2 * s * g[i] * (x - p[0]);
    out[2] += 2 * s * g[i] * (y - p[1]);
    out[3] += 2 * s * g[i] * (z - p[2]);
  }
}
densityGradient.f = new Float64Array(4);
densityGradient.g = new Float64Array(4);

/**
 * Surface where the density equals `level`, as triangles. Coarse surface nets find the shape, then every vertex slides
 * along the gradient onto the true surface, so the result is smooth. Arrays are reused between calls.
 */
export class Surface {
  constructor({ step = 0.24, reach = 3.2, most = 24000 } = {}) {
    Object.assign(this, { step, reach, most });
    this.positions = new Float32Array(most * 3);
    this.normals = new Float32Array(most * 3);
    this.index = new Uint32Array(most * 6);
    this.vertices = 0;
    this.indices = 0;
  }

  build(atoms, P, level) {
    const { step, reach, positions, normals, index, most } = this;
    const lo = [0, 1, 2].map((d) => Math.min(...atoms.map((a) => a.p[d])) - reach);
    const size = [0, 1, 2].map((d) => Math.ceil((Math.max(...atoms.map((a) => a.p[d])) + reach - lo[d]) / step) + 1);
    const [nx, ny, nz] = size;
    const total = nx * ny * nz;
    if (!this.grid || this.grid.length < total) {
      this.grid = new Float32Array(total);
      this.cell = new Int32Array(total);
    }
    const { grid, cell } = this;
    // A Gaussian factors into x, y and z parts, which makes filling the grid cheap.
    const line = (atom, d) => atom.a.map((a) => Float64Array.from({ length: size[d] }, (_, i) => Math.exp(-a * (lo[d] + i * step - atom.p[d]) ** 2)));
    const parts = atoms.map((atom) => ({ c: atom.c, x: line(atom, 0), y: line(atom, 1), z: line(atom, 2) }));
    const n = atoms.length;
    const f = new Float64Array(n);
    for (let k = 0, at = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        const yz = parts.map(({ c, y, z }) => c.map((w, m) => w * y[m][j] * z[m][k]));
        for (let i = 0; i < nx; i++, at++) {
          let sum = 0;
          for (let a = 0; a < n; a++) f[a] = yz[a][0] * parts[a].x[0][i] + yz[a][1] * parts[a].x[1][i] + yz[a][2] * parts[a].x[2][i];
          for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) sum += P[a * n + b] * f[a] * f[b];
          grid[at] = sum - level;
        }
      }
    }
    const jump = [1, nx, nx * ny];
    let v = 0;
    const out = new Float64Array(4);
    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const at = i + j * nx + k * nx * ny;
          let mask = 0;
          for (let q = 0; q < 8; q++) if (grid[at + (q & 1) + ((q >> 1) & 1) * nx + (q >> 2) * nx * ny] > 0) mask |= 1 << q;
          cell[at] = -1;
          if (mask === 0 || mask === 255 || v >= most) continue;
          let [x, y, z, hits] = [0, 0, 0, 0];
          for (let q = 0; q < 8; q++) {
            for (let d = 0; d < 3; d++) {
              const r = q | (1 << d);
              if (r === q || ((mask >> q) & 1) === ((mask >> r) & 1)) continue;
              const a = grid[at + (q & 1) + ((q >> 1) & 1) * nx + (q >> 2) * nx * ny];
              const b = grid[at + (r & 1) + ((r >> 1) & 1) * nx + (r >> 2) * nx * ny];
              const t = a / (a - b);
              x += (q & 1) + (d === 0 ? t : 0);
              y += ((q >> 1) & 1) + (d === 1 ? t : 0);
              z += (q >> 2) + (d === 2 ? t : 0);
              hits += 1;
            }
          }
          x = lo[0] + (i + x / hits) * step;
          y = lo[1] + (j + y / hits) * step;
          z = lo[2] + (k + z / hits) * step;
          for (let pass = 0; pass < 3; pass++) {
            densityGradient(atoms, P, x, y, z, out);
            const g2 = out[1] ** 2 + out[2] ** 2 + out[3] ** 2;
            if (pass === 2 || g2 < 1e-9) break;
            const move = Math.max(-0.5 * step, Math.min(0.5 * step, (level - out[0]) / Math.sqrt(g2))) / Math.sqrt(g2);
            x += move * out[1];
            y += move * out[2];
            z += move * out[3];
          }
          const len = Math.hypot(out[1], out[2], out[3]) || 1;
          positions.set([x, y, z], v * 3);
          normals.set([-out[1] / len, -out[2] / len, -out[3] / len], v * 3);
          cell[at] = v;
          v += 1;
        }
      }
    }
    let m = 0;
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const at = i + j * nx + k * nx * ny;
          const inside = grid[at] > 0;
          for (let d = 0; d < 3; d++) {
            if ((grid[at + jump[d]] > 0) === inside) continue;
            const [u, w] = [jump[(d + 1) % 3], jump[(d + 2) % 3]];
            const q = [cell[at], cell[at - u], cell[at - u - w], cell[at - w]];
            if (q.includes(-1) || m + 6 > index.length) continue;
            const [a, b, c, e] = inside ? q : [q[3], q[2], q[1], q[0]];
            index.set([a, b, c, a, c, e], m);
            m += 6;
          }
        }
      }
    }
    this.vertices = v;
    this.indices = m;
    return this;
  }
}

/**
 * Points spread in proportion to the electron density. Each point wanders by small random steps and accepts them by the
 * Metropolis rule, so the crowd always settles into the density it is given.
 */
export class Cloud {
  constructor(count, rand) {
    this.count = count;
    this.rand = rand;
    this.points = new Float32Array(count * 3);
    this.density = new Float64Array(count);
    this.owner = new Uint8Array(count);
    this.atoms = null;
    this.out = new Float64Array(4);
  }

  normal() { return Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(2 * Math.PI * this.rand()); }

  /** Give the cloud a new density. Points travel with the nucleus they are closest to. */
  aim(atoms, P) {
    const { points, count, out } = this;
    const fresh = !this.atoms || this.atoms.length !== atoms.length;
    for (let i = 0; i < count; i++) {
      if (fresh) {
        const { p } = atoms[i % atoms.length];
        for (let d = 0; d < 3; d++) points[i * 3 + d] = p[d] + 0.7 * this.normal();
      } else {
        const [a, b] = [this.atoms[this.owner[i]].p, atoms[this.owner[i]].p];
        for (let d = 0; d < 3; d++) points[i * 3 + d] += b[d] - a[d];
      }
    }
    this.atoms = atoms;
    this.P = P;
    for (let i = 0; i < count; i++) {
      densityGradient(atoms, P, points[i * 3], points[i * 3 + 1], points[i * 3 + 2], out);
      [this.density[i]] = out;
    }
    if (fresh) for (let k = 0; k < 40; k++) this.stir(0.5, 0.2);
    this.claim();
  }

  claim() {
    const { points, atoms, count } = this;
    for (let i = 0; i < count; i++) {
      let near = Infinity;
      atoms.forEach(({ p }, a) => {
        const r = (points[i * 3] - p[0]) ** 2 + (points[i * 3 + 1] - p[1]) ** 2 + (points[i * 3 + 2] - p[2]) ** 2;
        if (r < near) { near = r; this.owner[i] = a; }
      });
    }
  }

  /** Move every point by a small step; a fraction `far` try hopping from one atom to another. */
  stir(size = 0.06, far = 0.02) {
    const { points, density, atoms, P, out, rand, count } = this;
    const any = () => atoms[Math.floor(rand() * atoms.length)].p;
    const still = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const hop = rand() < far;
      const [a, b] = hop ? [any(), any()] : [still, still];
      const s = hop ? 0.4 : size;
      const x = points[i * 3] + b[0] - a[0] + s * this.normal();
      const y = points[i * 3 + 1] + b[1] - a[1] + s * this.normal();
      const z = points[i * 3 + 2] + b[2] - a[2] + s * this.normal();
      densityGradient(atoms, P, x, y, z, out);
      if (rand() * density[i] < out[0]) {
        points[i * 3] = x;
        points[i * 3 + 1] = y;
        points[i * 3 + 2] = z;
        [density[i]] = out;
      }
    }
  }
}
