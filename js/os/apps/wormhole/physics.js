// Traversable-wormhole teleportation, simulated exactly (protocol: Gao and Jafferis, arXiv:1911.07416).
//
// Two copies (L and R) of n Majorana fermions, normalised {ψi, ψj} = δij. A state of both sides is a d×d matrix M,
// rows for the left and columns for the right, with d = 2^(n/2). Operators act as
//   ψL,j M = γj·M        ψR,j M = Γ·M·γjᵀ        Γ = the left fermion parity, so that the two sides anticommute.
import { rng } from '../../../quantum/sim.js';
import { PauliSum, eigh } from '../../../quantum/hamiltonian.js';

// ---- small dense complex matrices { re, im, d }, row-major ----
const zeros = (d) => ({ re: new Float64Array(d * d), im: new Float64Array(d * d), d });

function mul(a, b) {
  const { d } = a;
  const out = zeros(d);
  for (let i = 0; i < d; i++) {
    for (let k = 0; k < d; k++) {
      const r = a.re[i * d + k];
      const m = a.im[i * d + k];
      if (r === 0 && m === 0) continue;
      for (let j = 0; j < d; j++) {
        const br = b.re[k * d + j];
        const bi = b.im[k * d + j];
        out.re[i * d + j] += r * br - m * bi;
        out.im[i * d + j] += r * bi + m * br;
      }
    }
  }
  return out;
}

function flip(a, conj) {
  const { d } = a;
  const out = zeros(d);
  for (let i = 0; i < d; i++) {
    for (let j = 0; j < d; j++) {
      out.re[i * d + j] = a.re[j * d + i];
      out.im[i * d + j] = conj ? -a.im[j * d + i] : a.im[j * d + i];
    }
  }
  return out;
}
const dagger = (a) => flip(a, true);
const transpose = (a) => flip(a, false);

/** a + (cr + i·ci)·b */
export function add(a, b, cr = 1, ci = 0) {
  const out = zeros(a.d);
  for (let i = 0; i < a.re.length; i++) {
    out.re[i] = a.re[i] + cr * b.re[i] - ci * b.im[i];
    out.im[i] = a.im[i] + cr * b.im[i] + ci * b.re[i];
  }
  return out;
}
export const scale = (a, cr, ci = 0) => add(zeros(a.d), a, cr, ci);

/** ⟨a|b⟩ as [re, im]. */
export function inner(a, b) {
  let r = 0;
  let m = 0;
  for (let i = 0; i < a.re.length; i++) {
    r += a.re[i] * b.re[i] + a.im[i] * b.im[i];
    m += a.re[i] * b.im[i] - a.im[i] * b.re[i];
  }
  return [r, m];
}
export const norm = (a) => Math.sqrt(inner(a, a)[0]);

// ---- the Hamiltonians: sums of c·ψa·ψb·ψc·ψd ----

/**
 * The learned sparse Hamiltonian run on Google's Sycamore chip: Jafferis et al., Nature 612, 51 (2022), equation 3.
 * It was trained to imitate a 10-fermion SYK model and keeps that model's coupling normalisation (norm = 10), which is
 * what reproduces the published curves.
 */
export const LEARNED = {
  id: 'learned',
  n: 7,
  norm: 10,
  terms: [
    { c: -0.36, j: [1, 2, 4, 5] },
    { c: 0.19, j: [1, 3, 4, 7] },
    { c: -0.71, j: [1, 3, 5, 6] },
    { c: 0.22, j: [2, 3, 4, 6] },
    { c: 0.49, j: [2, 3, 5, 7] },
  ],
};

/** A random SYK model: every group of four fermions interacts, with couplings of variance 3!·J²/n³. */
export function randomSYK(seed, n = 10, J = 1.125) {
  const rand = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const sigma = J * Math.sqrt(6 / n ** 3);
  const terms = [];
  for (let a = 1; a <= n; a++) {
    for (let b = a + 1; b <= n; b++) {
      for (let c = b + 1; c <= n; c++) {
        for (let e = c + 1; e <= n; e++) terms.push({ c: sigma * gauss(), j: [a, b, c, e] });
      }
    }
  }
  return { id: `syk-${seed}`, n, norm: n, terms };
}

// Pauli strings with a phase, { x, z, p } = i^p·X^x·Z^z, one bit of x and z per qubit.
const odd = (v) => { let b = v; b ^= b >> 8; b ^= b >> 4; b ^= b >> 2; b ^= b >> 1; return b & 1; };
const pauliMul = (a, b) => ({ x: a.x ^ b.x, z: a.z ^ b.z, p: (a.p + b.p + 2 * odd(a.z & b.x)) % 4 });

/** Jordan–Wigner: X, Y, ZX, ZY, ZZX, … The factor 1/√2 is applied where the fermions act. */
const majorana = (j) => {
  const q = (j - 1) >> 1;
  const string = (1 << q) - 1;
  return j % 2 ? { x: 1 << q, z: string, p: 0 } : { x: 1 << q, z: string | (1 << q), p: 1 };
};

const PHASES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** k·A·M·Bᵀ for Pauli strings A (rows) and B (columns): a signed shuffle of the entries. */
function act(A, B, M, k) {
  const { d } = M;
  const out = zeros(d);
  const [pr, pi] = PHASES[(A.p + B.p) % 4];
  for (let i = 0; i < d; i++) {
    const si = odd(i & A.z) ? -k : k;
    for (let j = 0; j < d; j++) {
      const s = odd(j & B.z) ? -si : si;
      const from = i * d + j;
      const to = (i ^ A.x) * d + (j ^ B.x);
      out.re[to] = s * (pr * M.re[from] - pi * M.im[from]);
      out.im[to] = s * (pr * M.im[from] + pi * M.re[from]);
    }
  }
  return out;
}
const ID = { x: 0, z: 0, p: 0 };
const parity = (d) => ({ x: 0, z: d - 1, p: 0 });

export const psiL = (j, M) => act(majorana(j), ID, M, Math.SQRT1_2);
export const psiR = (j, M) => act(parity(M.d), majorana(j), M, Math.SQRT1_2);
/** i·ψL,j·ψR,j, whose eigenvalues are ±1/2. */
export const bilinear = (j, M) => {
  const A = pauliMul(majorana(j), parity(M.d));
  return act({ ...A, p: (A.p + 1) % 4 }, majorana(j), M, 0.5);
};

/** Hamiltonian of one side as a sum of ordinary Pauli strings on n/2 qubits. */
export function oneSide({ n, terms }) {
  const qubits = Math.ceil(n / 2);
  return new PauliSum(qubits, terms.map(({ c, j }) => {
    const { x, z, p } = j.map(majorana).reduce(pauliMul);
    const letters = Array.from({ length: qubits }, (_, q) => 'IXZY'[((x >> q) & 1) + 2 * ((z >> q) & 1)]).join('');
    const ys = letters.split('Y').length - 1; // each XZ pair is −iY
    return { c: (c * PHASES[(p + 3 * ys) % 4][0]) / 4, p: letters };
  }));
}

/** |I⟩, the state with (ψL,j + iψR,j)|I⟩ = 0 for every j, found by projecting a single basis state onto it. */
function maximallyEntangled(n, d) {
  for (let seed = 0; seed < d; seed++) {
    let M = zeros(d);
    M.re[seed] = 1;
    for (let j = 1; j <= n; j++) M = add(scale(M, 0.5), bilinear(j, M), -1);
    const k = norm(M);
    if (k > 1e-6) return scale(M, 1 / k);
  }
  throw new Error('No entangled state found');
}

/** Everything about a model that does not depend on temperature, coupling or time. */
export function prepare(model) {
  const H = oneSide(model);
  const d = H.dim;
  const { values, vector } = eigh(H.dense());
  const W = zeros(d); // columns are energy eigenstates of one side
  for (let k = 0; k < d; k++) {
    const v = vector(k);
    for (let i = 0; i < d; i++) { W.re[i * d + k] = v.re[i]; W.im[i * d + k] = v.im[i]; }
  }
  return { model, n: model.n, d, H, energies: Float64Array.from(values), W, Wd: dagger(W), identity: maximallyEntangled(model.n, d) };
}

/** W·f(E)·W†, with f(E) = [re, im]. */
function functionOfH(P, f) {
  const { d, W, Wd, energies } = P;
  const left = zeros(d);
  for (let k = 0; k < d; k++) {
    const [r, m] = f(energies[k]);
    for (let i = 0; i < d; i++) {
      left.re[i * d + k] = W.re[i * d + k] * r - W.im[i * d + k] * m;
      left.im[i * d + k] = W.re[i * d + k] * m + W.im[i * d + k] * r;
    }
  }
  return mul(left, Wd);
}
const propagator = (P, t) => functionOfH(P, (e) => [Math.cos(e * t), -Math.sin(e * t)]);

/** exp(−i·HL·tL − i·HR·tR)·M */
export function evolve(P, M, tL, tR) {
  const left = tL ? mul(propagator(P, tL), M) : M;
  return tR ? mul(left, transpose(propagator(P, tR))) : left;
}

/** (HL + s·HR)·M */
export function energy(P, M, s) {
  const h = functionOfH(P, (e) => [e, 0]);
  return add(mul(h, M), mul(M, transpose(h)), s);
}

/** Thermofield double exp(−β(HL + HR)/4)|I⟩, normalised: the entangled state that stands for the wormhole. */
export function thermofield(P, beta) {
  const cool = functionOfH(P, (e) => [Math.exp((-beta * (e - P.energies[0])) / 4), 0]);
  const M = mul(mul(cool, P.identity), transpose(cool));
  return scale(M, 1 / norm(M));
}

/** exp(iμV)·M with V = (1/4N)·Σ iψLψR. The terms commute, so the product is exact. */
export function couple(P, M, mu) {
  const a = mu / (8 * P.model.norm);
  let out = M;
  for (let j = 1; j <= P.n; j++) out = add(scale(out, Math.cos(a)), bilinear(j, out), 0, 2 * Math.sin(a));
  return out;
}

/** (ψ1 ± iψ2)/√2 on one side: the pair of fermions that carries the qubit. */
const carrier = (side, M, sign = 1) => scale(add(side(1, M), side(2, M), 0, sign), Math.SQRT1_2);

/**
 * Swap one half of an entangled pair (reference + message) into the left side at time −t0.
 * Returns the state at time −t0 as four matrices [reference bit][bit left in the message qubit].
 */
export function insert(P, { beta, t0 }) {
  const M = scale(evolve(P, thermofield(P, beta), -t0, -t0), Math.SQRT1_2);
  const down = carrier(psiL, M);
  const up = carrier(psiL, M, -1);
  return [[carrier(psiL, up), down], [up, carrier(psiL, down, -1)]];
}
const each = (parts, f) => parts.map((row) => row.map(f));

/** Let both sides evolve on their own for a time t. */
export function advance(P, parts, t) {
  const U = propagator(P, t);
  const Ut = transpose(U);
  return each(parts, (m) => mul(mul(U, m), Ut));
}
export const coupleAll = (P, parts, mu) => each(parts, (m) => couple(P, m, mu));

/**
 * Swap a fresh qubit T with the carrier pair on one side after a further time t. Returns t → density matrix of
 * (reference, T), 4×4 with index 2·reference + T. The other side is traced out once, so each time is cheap.
 */
export function readout(P, parts, side = 'R') {
  const { d, W, Wd } = P;
  const right = side === 'R';
  const one = zeros(d);
  for (let i = 0; i < d; i++) one.re[i * d + i] = 1;
  const x = carrier((j, M) => act(majorana(j), ID, M, Math.SQRT1_2), one);
  const swapOut = [mul(x, dagger(x)), x]; // T reads 0, T reads 1
  const [A, B] = right ? [transpose(W), transpose(Wd)] : [Wd, W];
  const inEnergy = (m) => mul(mul(A, m), B);
  const K = [0, 1].map((r) => [0, 1].map((s) => [0, 1].map((g) => {
    let sum = zeros(d);
    for (let q = 0; q < 2; q++) {
      const a = parts[r][q];
      const b = dagger(parts[s][q]);
      sum = add(sum, right ? mul(b, g ? act(parity(d), ID, a, 1) : a) : mul(a, b));
    }
    return inEnergy(sum);
  })));
  const O = [0, 1].map((a) => [0, 1].map((b) => {
    const op = right ? transpose(mul(dagger(swapOut[b]), swapOut[a])) : mul(dagger(swapOut[b]), swapOut[a]);
    return transpose(inEnergy(op));
  }));
  const sign = right ? 1 : -1;
  return (t) => {
    const rho = zeros(4);
    const c = Array.from(P.energies, (e) => Math.cos(e * t));
    const s = Array.from(P.energies, (e) => sign * Math.sin(e * t));
    for (let n = 0; n < 16; n++) {
      const [r, a, r2, b] = [(n >> 3) & 1, (n >> 2) & 1, (n >> 1) & 1, n & 1];
      const k = K[r][r2][a ^ b];
      const o = O[a][b];
      for (let i = 0; i < d; i++) {
        for (let j = 0; j < d; j++) { // k(i,j)·exp(±i(Ei − Ej)t)·o(i,j)
          const m = i * d + j;
          const pr = c[i] * c[j] + s[i] * s[j];
          const pi = s[i] * c[j] - c[i] * s[j];
          const wr = k.re[m] * pr - k.im[m] * pi;
          const wi = k.re[m] * pi + k.im[m] * pr;
          rho.re[n] += wr * o.re[m] - wi * o.im[m];
          rho.im[n] += wr * o.im[m] + wi * o.re[m];
        }
      }
    }
    return rho;
  };
}

// Fermion parity leaves only the diagonal and the entries (0,3) and (1,2) of a readout, so its spectrum is closed form.
const block = (a, b, z) => {
  const gap = Math.hypot((a - b) / 2, z);
  return [(a + b) / 2 + gap, (a + b) / 2 - gap];
};
const entropy = (ps) => ps.reduce((s, p) => (p > 1e-14 ? s - p * Math.log2(p) : s), 0);
const size = ({ re, im }, i, j) => Math.hypot(re[i * 4 + j], im[i * 4 + j]);

/** Mutual information between the reference and T, in bits: 2 is perfect teleportation, 0 is nothing at all. */
export function mutualInformation(rho) {
  const [a, b, c, d] = [0, 5, 10, 15].map((k) => rho.re[k]);
  const joint = entropy([...block(a, d, size(rho, 0, 3)), ...block(b, c, size(rho, 1, 2))]);
  return Math.max(0, entropy([a + b, c + d]) + entropy([a + c, b + d]) - joint);
}

/**
 * Fidelity averaged over every possible message, after the best fixed correction.
 * A blind guess scores 1/2 and the best method without entanglement 2/3.
 */
export function averageFidelity(rho) {
  const [a, b, c, d] = [0, 5, 10, 15].map((k) => rho.re[k]);
  return (2 * Math.max((a + d) / 2 + size(rho, 0, 3), (b + c) / 2 + size(rho, 1, 2)) + 1) / 3;
}

/**
 * The whole experiment: a message inserted on the left at −t0, a coupling mu at time 0.
 * Returns left(t) for −t0 ≤ t ≤ 0 and right(t) for t ≥ 0, each { bits, fidelity } if the message is taken out then.
 */
export function experiment(P, { beta, mu, t0 }) {
  const before = insert(P, { beta, t0 });
  const L = readout(P, before, 'L');
  const R = readout(P, coupleAll(P, advance(P, before, t0), mu));
  const summary = (rho) => ({ bits: mutualInformation(rho), fidelity: averageFidelity(rho) });
  return { left: (t) => summary(L(t + t0)), right: (t) => summary(R(t)) };
}
