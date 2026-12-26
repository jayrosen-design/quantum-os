// State-vector quantum simulator. Qubit 0 is the least significant bit (Qiskit order):
// basis index i has qubit q in state (i >> q) & 1, and bitstrings print q[n-1]…q[0].

const S = Math.SQRT1_2;

/** Seedable RNG (mulberry32). Returns a function giving uniform numbers in [0, 1). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 2×2 matrices are flat arrays: [m00re, m00im, m01re, m01im, m10re, m10im, m11re, m11im]
export const M = {
  x: [0, 0, 1, 0, 1, 0, 0, 0],
  y: [0, 0, 0, -1, 0, 1, 0, 0],
  z: [1, 0, 0, 0, 0, 0, -1, 0],
  h: [S, 0, S, 0, S, 0, -S, 0],
  s: [1, 0, 0, 0, 0, 0, 0, 1],
  sdg: [1, 0, 0, 0, 0, 0, 0, -1],
  t: [1, 0, 0, 0, 0, 0, S, S],
  tdg: [1, 0, 0, 0, 0, 0, S, -S],
  sx: [0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5],
  rx: (a) => [Math.cos(a / 2), 0, 0, -Math.sin(a / 2), 0, -Math.sin(a / 2), Math.cos(a / 2), 0],
  ry: (a) => [Math.cos(a / 2), 0, -Math.sin(a / 2), 0, Math.sin(a / 2), 0, Math.cos(a / 2), 0],
  rz: (a) => [Math.cos(a / 2), -Math.sin(a / 2), 0, 0, 0, 0, Math.cos(a / 2), Math.sin(a / 2)],
  p: (a) => [1, 0, 0, 0, 0, 0, Math.cos(a), Math.sin(a)],
  u: (th, ph, la) => {
    const c = Math.cos(th / 2);
    const s = Math.sin(th / 2);
    return [
      c, 0, -s * Math.cos(la), -s * Math.sin(la),
      s * Math.cos(ph), s * Math.sin(ph), c * Math.cos(ph + la), c * Math.sin(ph + la),
    ];
  },
};

export class State {
  constructor(n) {
    if (n < 1 || n > 20) throw new RangeError(`State supports 1–20 qubits, got ${n}`);
    this.n = n;
    this.dim = 1 << n;
    this.re = new Float64Array(this.dim);
    this.im = new Float64Array(this.dim);
    this.re[0] = 1;
  }

  clone() {
    const s = new State(this.n);
    s.re.set(this.re);
    s.im.set(this.im);
    return s;
  }

  reset(index = 0) {
    this.re.fill(0);
    this.im.fill(0);
    this.re[index] = 1;
    return this;
  }

  /** Apply a 2×2 matrix to qubit `q`, optionally only where every bit in `controlMask` is 1. */
  apply1(q, m, controlMask = 0) {
    const { re, im, dim } = this;
    const step = 1 << q;
    for (let base = 0; base < dim; base += step << 1) {
      for (let i = base; i < base + step; i++) {
        if ((i & controlMask) !== controlMask) continue;
        const j = i + step;
        const ar = re[i];
        const ai = im[i];
        const br = re[j];
        const bi = im[j];
        re[i] = m[0] * ar - m[1] * ai + m[2] * br - m[3] * bi;
        im[i] = m[0] * ai + m[1] * ar + m[2] * bi + m[3] * br;
        re[j] = m[4] * ar - m[5] * ai + m[6] * br - m[7] * bi;
        im[j] = m[4] * ai + m[5] * ar + m[6] * bi + m[7] * br;
      }
    }
    return this;
  }

  controlled(controls, target, m) {
    return this.apply1(target, m, controls.reduce((mask, c) => mask | (1 << c), 0));
  }

  /** Multiply each amplitude i by exp(i·phase(i)). */
  diagonal(phase) {
    for (let i = 0; i < this.dim; i++) {
      const a = phase(i);
      if (a === 0) continue;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const r = this.re[i];
      this.re[i] = r * c - this.im[i] * s;
      this.im[i] = r * s + this.im[i] * c;
    }
    return this;
  }

  x(q) { return this.apply1(q, M.x); }
  y(q) { return this.apply1(q, M.y); }
  z(q) { return this.apply1(q, M.z); }
  h(q) { return this.apply1(q, M.h); }
  s(q) { return this.apply1(q, M.s); }
  sdg(q) { return this.apply1(q, M.sdg); }
  t(q) { return this.apply1(q, M.t); }
  tdg(q) { return this.apply1(q, M.tdg); }
  sx(q) { return this.apply1(q, M.sx); }
  rx(q, a) { return this.apply1(q, M.rx(a)); }
  ry(q, a) { return this.apply1(q, M.ry(a)); }
  rz(q, a) { return this.apply1(q, M.rz(a)); }
  p(q, a) { return this.apply1(q, M.p(a)); }
  u(q, th, ph, la) { return this.apply1(q, M.u(th, ph, la)); }
  cx(c, t) { return this.controlled([c], t, M.x); }
  cy(c, t) { return this.controlled([c], t, M.y); }
  cz(c, t) { return this.controlled([c], t, M.z); }
  ch(c, t) { return this.controlled([c], t, M.h); }
  cp(c, t, a) { return this.controlled([c], t, M.p(a)); }
  crx(c, t, a) { return this.controlled([c], t, M.rx(a)); }
  cry(c, t, a) { return this.controlled([c], t, M.ry(a)); }
  crz(c, t, a) { return this.controlled([c], t, M.rz(a)); }
  ccx(a, b, t) { return this.controlled([a, b], t, M.x); }
  ccz(a, b, t) { return this.controlled([a, b], t, M.z); }
  swap(a, b) { return this.cx(a, b).cx(b, a).cx(a, b); }
  cswap(c, a, b) { return this.cx(b, a).ccx(c, a, b).cx(b, a); }

  /** exp(−i·a/2·Z⊗Z) */
  rzz(a, b, ang) {
    return this.diagonal((i) => ((((i >> a) ^ (i >> b)) & 1) ? ang / 2 : -ang / 2));
  }

  rxx(a, b, ang) { return this.h(a).h(b).rzz(a, b, ang).h(a).h(b); }
  ryy(a, b, ang) {
    const q = Math.PI / 2;
    return this.rx(a, q).rx(b, q).rzz(a, b, ang).rx(a, -q).rx(b, -q);
  }

  norm() {
    let s = 0;
    for (let i = 0; i < this.dim; i++) s += this.re[i] ** 2 + this.im[i] ** 2;
    return s;
  }

  normalize() {
    const k = 1 / Math.sqrt(this.norm());
    for (let i = 0; i < this.dim; i++) {
      this.re[i] *= k;
      this.im[i] *= k;
    }
    return this;
  }

  probabilities() {
    const p = new Float64Array(this.dim);
    for (let i = 0; i < this.dim; i++) p[i] = this.re[i] ** 2 + this.im[i] ** 2;
    return p;
  }

  /** Probability that qubit q reads 1. */
  prob1(q) {
    let s = 0;
    for (let i = 0; i < this.dim; i++) if ((i >> q) & 1) s += this.re[i] ** 2 + this.im[i] ** 2;
    return s;
  }

  expZ(q) { return 1 - 2 * this.prob1(q); }

  /** Projectively measure qubit q: collapses the state and returns 0 or 1. */
  measure(q, rand = Math.random) {
    const p1 = this.prob1(q);
    const bit = rand() < p1 ? 1 : 0;
    const k = 1 / Math.sqrt(bit ? p1 : 1 - p1);
    for (let i = 0; i < this.dim; i++) {
      const keep = ((i >> q) & 1) === bit ? k : 0;
      this.re[i] *= keep;
      this.im[i] *= keep;
    }
    return bit;
  }

  resetQubit(q, rand = Math.random) {
    if (this.measure(q, rand)) this.x(q);
    return this;
  }

  /** Sample `shots` readouts without collapsing. Returns Map(basisIndex → count). */
  sample(shots, rand = Math.random) {
    const p = this.probabilities();
    const cdf = new Float64Array(this.dim);
    let acc = 0;
    for (let i = 0; i < this.dim; i++) cdf[i] = (acc += p[i]);
    const counts = new Map();
    for (let s = 0; s < shots; s++) {
      const r = rand() * acc;
      let lo = 0;
      let hi = this.dim - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cdf[mid] > r) hi = mid; else lo = mid + 1;
      }
      counts.set(lo, (counts.get(lo) || 0) + 1);
    }
    return counts;
  }

  /** ⟨this|other⟩ as [re, im]. */
  inner(other) {
    let r = 0;
    let m = 0;
    for (let i = 0; i < this.dim; i++) {
      r += this.re[i] * other.re[i] + this.im[i] * other.im[i];
      m += this.re[i] * other.im[i] - this.im[i] * other.re[i];
    }
    return [r, m];
  }

  fidelity(other) {
    const [r, m] = this.inner(other);
    return r * r + m * m;
  }

  /** Reduced density matrix of the listed qubits: { re, im, d } row-major, qubits[0] = low bit. */
  reduced(qubits) {
    const k = qubits.length;
    const d = 1 << k;
    const rest = [];
    for (let q = 0; q < this.n; q++) if (!qubits.includes(q)) rest.push(q);
    const spread = (v, qs) => qs.reduce((acc, q, b) => acc | (((v >> b) & 1) << q), 0);
    const sub = Array.from({ length: d }, (_, v) => spread(v, qubits));
    const re = new Float64Array(d * d);
    const im = new Float64Array(d * d);
    for (let e = 0; e < 1 << rest.length; e++) {
      const env = spread(e, rest);
      for (let a = 0; a < d; a++) {
        const i = env | sub[a];
        for (let b = 0; b < d; b++) {
          const j = env | sub[b];
          re[a * d + b] += this.re[i] * this.re[j] + this.im[i] * this.im[j];
          im[a * d + b] += this.im[i] * this.re[j] - this.re[i] * this.im[j];
        }
      }
    }
    return { re, im, d };
  }

  /** Bloch vector of one qubit; its length is below 1 when the qubit is entangled. */
  bloch(q) {
    const { re, im } = this.reduced([q]);
    return { x: 2 * re[1], y: -2 * im[1], z: re[0] - re[3] };
  }

  /** Purity Tr(ρ²) of a subsystem. */
  purity(qubits) {
    const { re, im } = this.reduced(qubits);
    let s = 0;
    for (let i = 0; i < re.length; i++) s += re[i] ** 2 + im[i] ** 2;
    return s;
  }

  /** Expectation of a Pauli string. pauli[k] acts on qubit k, e.g. 'ZZI' = Z on q0, Z on q1. */
  expPauli(pauli) {
    const t = this.clone();
    applyPauli(t, pauli);
    return this.inner(t)[0];
  }
}

export function applyPauli(state, pauli) {
  [...pauli].forEach((c, q) => {
    if (c !== 'I') state.apply1(q, M[c.toLowerCase()]);
  });
  return state;
}

/** 'q[n-1]…q[0]' bitstring for a basis index. */
export const bits = (i, n) => i.toString(2).padStart(n, '0');

// name → { q: qubit count, p: parameter names, label, about }. Order of q is controls first, target last.
export const GATES = {
  h: { q: 1, p: [], label: 'H', about: 'Hadamard: turns a definite bit into an equal superposition' },
  x: { q: 1, p: [], label: 'X', about: 'Bit flip: swaps |0⟩ and |1⟩' },
  y: { q: 1, p: [], label: 'Y', about: 'Bit and phase flip together' },
  z: { q: 1, p: [], label: 'Z', about: 'Phase flip: negates |1⟩' },
  s: { q: 1, p: [], label: 'S', about: 'Quarter turn about Z' },
  sdg: { q: 1, p: [], label: 'S†', about: 'Inverse of S' },
  t: { q: 1, p: [], label: 'T', about: 'Eighth turn about Z: the non-Clifford ingredient' },
  tdg: { q: 1, p: [], label: 'T†', about: 'Inverse of T' },
  sx: { q: 1, p: [], label: '√X', about: 'Half of a bit flip: a native gate on many chips' },
  rx: { q: 1, p: ['θ'], label: 'Rx', about: 'Rotation about the X axis' },
  ry: { q: 1, p: ['θ'], label: 'Ry', about: 'Rotation about the Y axis' },
  rz: { q: 1, p: ['θ'], label: 'Rz', about: 'Rotation about the Z axis' },
  p: { q: 1, p: ['φ'], label: 'P', about: 'Adds phase φ to |1⟩' },
  cx: { q: 2, p: [], label: 'CX', about: 'Flips the target when the control is 1: makes entanglement' },
  cz: { q: 2, p: [], label: 'CZ', about: 'Negates |11⟩: the native entangler on many machines' },
  cp: { q: 2, p: ['φ'], label: 'CP', about: 'Adds phase φ to |11⟩' },
  swap: { q: 2, p: [], label: 'SWAP', about: 'Exchanges two qubits' },
  rzz: { q: 2, p: ['θ'], label: 'ZZ', about: 'Ising interaction between two qubits' },
  rxx: { q: 2, p: ['θ'], label: 'XX', about: 'Mølmer–Sørensen style entangler used by trapped ions' },
  ccx: { q: 3, p: [], label: 'CCX', about: 'Toffoli: flips the target when both controls are 1' },
};

const randomPauli = (state, q, rand) => state.apply1(q, [M.x, M.y, M.z][Math.floor(rand() * 3)]);

/**
 * Run a circuit once.
 * circuit = { n, ops: [{ g, q: [...], p: [...] }] }; g may also be 'measure', 'reset' or 'barrier'.
 * noise = { p1, p2, readout }: depolarising probability per gate and readout flip probability.
 * Returns { state, bits } where bits[q] is the measured value of each measured qubit.
 */
export function run(circuit, { noise = null, rand = Math.random, onOp = null } = {}) {
  const state = new State(circuit.n);
  const out = {};
  circuit.ops.forEach((op, i) => {
    if (op.g === 'measure') {
      let b = state.measure(op.q[0], rand);
      if (noise && rand() < (noise.readout || 0)) b ^= 1;
      out[op.q[0]] = b;
    } else if (op.g === 'reset') {
      state.resetQubit(op.q[0], rand);
    } else if (op.g !== 'barrier') {
      state[op.g](...op.q, ...(op.p || []));
      if (noise) {
        const p = op.q.length === 1 ? noise.p1 : noise.p2;
        op.q.forEach((q) => { if (rand() < p) randomPauli(state, q, rand); });
      }
    }
    if (onOp) onOp(state, op, i);
  });
  return { state, bits: out };
}

/**
 * Sample a circuit. Every qubit is read at the end. Without noise or mid-circuit measurement the state is
 * computed once; otherwise up to `trajectories` independent noisy runs share the shots.
 * Returns Map(basisIndex → count).
 */
export function sampleCircuit(circuit, { shots = 1024, noise = null, rand = Math.random, trajectories = 200 } = {}) {
  const stochastic = noise || circuit.ops.some((o) => o.g === 'measure' || o.g === 'reset');
  if (!stochastic) return run(circuit, { rand }).state.sample(shots, rand);
  const runs = Math.min(shots, trajectories);
  const counts = new Map();
  for (let r = 0; r < runs; r++) {
    const share = Math.floor(shots / runs) + (r < shots % runs ? 1 : 0);
    run(circuit, { noise, rand }).state.sample(share, rand).forEach((c, idx) => {
      for (let k = 0; k < c; k++) {
        let v = idx;
        if (noise && noise.readout) {
          for (let q = 0; q < circuit.n; q++) if (rand() < noise.readout) v ^= 1 << q;
        }
        counts.set(v, (counts.get(v) || 0) + 1);
      }
    });
  }
  return counts;
}
