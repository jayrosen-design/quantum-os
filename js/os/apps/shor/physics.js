// Shor's algorithm run in full on a small number: order finding on a state vector, then ordinary arithmetic.
import { State } from '../../../quantum/sim.js';

export const gcd = (a, b) => (b ? gcd(b, a % b) : a);

export function powmod(base, exp, mod) {
  let out = 1;
  let b = base % mod;
  for (let e = exp; e > 0; e = Math.floor(e / 2)) {
    if (e % 2) out = (out * b) % mod;
    b = (b * b) % mod;
  }
  return out;
}

/** Smallest r > 0 with a^r = 1 mod N, by plain counting. Only used to check and explain the quantum answer. */
export function order(a, N) {
  let v = a % N;
  let r = 1;
  while (v !== 1) { v = (v * a) % N; r += 1; }
  return r;
}

/** Numbers that share no factor with N, so that a^x mod N repeats. */
export const bases = (N) => Array.from({ length: N - 2 }, (_, i) => i + 2).filter((a) => gcd(a, N) === 1);

/** Qubits: `work` holds a number below N; `count` is twice that, the textbook size that pins the period down. */
export function registers(N) {
  const work = Math.ceil(Math.log2(N));
  return { work, count: 2 * work };
}

/** Inverse quantum Fourier transform on qubits 0 … t−1. Yields after every gate; the value is set when a stage ends. */
export function* inverseQft(state, t) {
  for (let i = 0; i < t >> 1; i++) { state.swap(i, t - 1 - i); yield null; }
  for (let q = 0; q < t; q++) {
    for (let j = 0; j < q; j++) { state.cp(j, q, -Math.PI / 2 ** (q - j)); yield null; }
    state.h(q);
    yield q;
  }
}

/** |x⟩|y⟩ → |x⟩|m·y mod N⟩ wherever bit k of x is 1. A permutation of the basis, so it is a legal quantum gate. */
export function multiplyIf(state, k, m, N, t) {
  const Q = 1 << t;
  const re = state.re.slice();
  const im = state.im.slice();
  for (let y = 0; y < N; y++) {
    const to = ((y * m) % N) * Q;
    for (let x = 0; x < Q; x++) {
      if (!((x >> k) & 1)) continue;
      state.re[to + x] = re[y * Q + x];
      state.im[to + x] = im[y * Q + x];
    }
  }
}

/** Chance of each reading of the counting register, summed over the work register. */
export function readings(state, t) {
  const Q = 1 << t;
  const p = new Float64Array(Q);
  for (let i = 0; i < state.dim; i++) p[i & (Q - 1)] += state.re[i] ** 2 + state.im[i] ** 2;
  return p;
}

/** Add neighbouring readings together so that `bins` columns show the whole register. */
export function gather(p, bins) {
  const out = new Float64Array(bins);
  const size = p.length / bins;
  p.forEach((v, i) => { out[Math.floor(i / size)] += v; });
  return out;
}

/** For the first `steps` values of x, the work-register number entangled with it. */
function partners(state, t, N, steps) {
  const Q = 1 << t;
  return Uint8Array.from({ length: steps }, (_, x) => {
    for (let y = 1; y < N; y++) if (state.re[y * Q + x] ** 2 + state.im[y * Q + x] ** 2 > 1e-12) return y;
    return 0;
  });
}

/**
 * The quantum part. A generator, so that a page can spread the work over several frames. Returns
 * { N, a, t, Q, work, p, rhythm, folds }: p is the exact chance of every reading; rhythm holds the numbers a^x mod N
 * after 0, 1, 2 … controlled multiplications; folds holds the gathered readings before and after each Fourier stage.
 */
export function* orderFinding(N, a, { steps = 96, bins = 128 } = {}) {
  const { work, count: t } = registers(N);
  const state = new State(t + work); // counting register in the low bits, work register above it
  state.reset(1 << t); // work register = 1
  for (let q = 0; q < t; q++) { state.h(q); yield; }
  const rhythm = [partners(state, t, N, steps)];
  for (let k = 0; k < t; k++) {
    multiplyIf(state, k, powmod(a, 2 ** k, N), N, t);
    if (1 << k < steps) rhythm.push(partners(state, t, N, steps));
    yield;
  }
  const folds = [gather(readings(state, t), bins)];
  for (const stage of inverseQft(state, t)) {
    if (stage !== null) folds.push(gather(readings(state, t), bins));
    yield;
  }
  return { N, a, t, work, Q: 1 << t, p: readings(state, t), rhythm, folds };
}

export function finish(generator) {
  let step = generator.next();
  while (!step.done) step = generator.next();
  return step.value;
}

/** Closed form for the same distribution, from geometric sums. */
export function theory(r, Q) {
  return Float64Array.from({ length: Q }, (_, c) => {
    let p = 0;
    for (let s = 0; s < r; s++) {
      const terms = Math.ceil((Q - s) / r);
      const half = (Math.PI * ((r * c) % Q)) / Q;
      p += Math.abs(Math.sin(half)) < 1e-12 ? terms ** 2 : (Math.sin(terms * half) / Math.sin(half)) ** 2;
    }
    return p / Q ** 2;
  });
}

export function sample(p, rand = Math.random) {
  let left = rand();
  for (let i = 0; i < p.length; i++) { left -= p[i]; if (left < 0) return i; }
  return p.length - 1;
}

/** Successive best fractions of num/den: [{ top, bottom }, …]. */
export function convergents(num, den) {
  const out = [];
  let [n, d] = [num, den];
  let [p0, q0, p1, q1] = [0, 1, 1, 0];
  while (d) {
    const w = Math.floor(n / d);
    [p0, q0, p1, q1] = [p1, q1, w * p1 + p0, w * q1 + q0];
    out.push({ top: p1, bottom: q1 });
    [n, d] = [d, n - w * d];
  }
  return out;
}

/** The best fraction for reading/Q whose bottom is below N. Its bottom is the guess for the period. */
export const fraction = (c, Q, N) => convergents(c, Q).filter((f) => f.bottom < N).pop();

/** Two factors from a period, or the reason there are none. */
export function factorsFrom(a, r, N) {
  if (powmod(a, r, N) !== 1) return { ok: false, why: 'not-a-period' };
  if (r % 2) return { ok: false, why: 'odd' };
  const half = powmod(a, r / 2, N);
  if (half === N - 1) return { ok: false, why: 'minus-one', half };
  if (half === 1) return { ok: false, why: 'not-smallest', half };
  return { ok: true, half, p: gcd(half - 1, N), q: gcd(half + 1, N) };
}

/** Everything that follows from one reading c. */
export function interpret(c, { Q, N, a }) {
  const f = fraction(c, Q, N);
  if (c === 0) return { c, f, ok: false, why: 'zero' };
  return { c, f, r: f.bottom, ...factorsFrom(a, f.bottom, N) };
}

/** Exact chance that one run gives the factors. */
export const luck = (run) => run.p.reduce((s, p, c) => s + (p > 1e-9 && interpret(c, run).ok ? p : 0), 0);

// Toy RSA. Letters are numbered A = 1, B = 2 …, so each number needs an alphabet shorter than itself.
export const KEYS = {
  15: { e: 3, words: 'MAGIC' },
  21: { e: 5, words: 'SPIN' },
  33: { e: 3, words: 'QUBITS' },
  35: { e: 5, words: 'QUANTUM' },
};
export const toNumbers = (text) => [...text].map((ch) => ch.charCodeAt(0) - 64);
export const toText = (numbers) => numbers.map((v) => String.fromCharCode(64 + v)).join('');
export const lock = (numbers, e, N) => numbers.map((m) => powmod(m, e, N));

/** The private exponent, which needs the two factors. */
export function privateKey(e, p, q) {
  const phi = (p - 1) * (q - 1);
  for (let d = 1; d < phi; d++) if ((d * e) % phi === 1) return d;
  throw new Error(`${e} has no inverse mod ${phi}`);
}
