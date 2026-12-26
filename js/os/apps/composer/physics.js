// Circuit Studio: the circuit model, its editing rules, exact evolution (including part-way through a gate), what
// each qubit and pair of qubits looks like, and the starting circuits. No DOM and no three.js here.
//
// A circuit is { n, cols }. cols is a list of steps; each step is a list of operations { id, g, q, p } that touch
// different wires. The order of q is controls first, target last, as in GATES.
import { GATES, State, rng } from '../../../quantum/sim.js';
import { eigh } from '../../../quantum/hamiltonian.js';

export const MAX_QUBITS = 10;
export const MAX_OPS = 400;

/** Everything that can sit on a wire: the simulator's gates plus the two operations that are not reversible. */
export const OPS = {
  ...GATES,
  measure: { q: 1, p: [], label: 'M', about: 'Reads the qubit now: it becomes a definite 0 or 1' },
  reset: { q: 1, p: [], label: '|0⟩', about: 'Forces the qubit back to |0⟩' },
};
/** What each wire of a multi-qubit gate does, in the order of q. */
export const ROLES = {
  cx: ['Control', 'Target'],
  ccx: ['Control', 'Control', 'Target'],
};
/** Phase that a fixed diagonal gate adds to |1⟩. */
export const PHASE_OF = { z: Math.PI, s: Math.PI / 2, sdg: -Math.PI / 2, t: Math.PI / 4, tdg: -Math.PI / 4, cz: Math.PI };

let nextId = 1;
export const op = (g, q, p = []) => {
  nextId += 1;
  return { id: nextId, g, q, p };
};

// ---------------------------------------------------------------- Editing. Every function returns new steps.

const clash = (a, b) => Math.min(...a.q) <= Math.max(...b.q) && Math.min(...b.q) <= Math.max(...a.q);
const compact = (cols) => cols.filter((c) => c.length);

/** Pack an ordered list of operations into as few steps as possible without reordering any wire. */
export function toColumns(ops) {
  const cols = [];
  ops.forEach((o) => {
    let c = cols.length;
    while (c > 0 && !cols[c - 1].some((x) => clash(x, o))) c -= 1;
    if (c === cols.length) cols.push([]);
    cols[c].push(o);
  });
  return cols;
}

const place = (cols, c, o) => {
  if (c >= cols.length) return [...cols, [o]];
  if (cols[c].some((x) => clash(x, o))) return [...cols.slice(0, c), [o], ...cols.slice(c)];
  return cols.map((col, i) => (i === c ? [...col, o] : col));
};
const without = (cols, id) => cols.map((col) => col.filter((x) => x.id !== id));

/** Add an operation at step c. If the wires are busy there, everything from c on moves one step later. */
export const insertOp = (cols, c, o) => compact(place(cols, c, o));
export const removeOp = (cols, id) => compact(without(cols, id));
export const moveOp = (cols, c, o) => compact(place(without(cols, o.id), c, o));
export const setAngle = (cols, id, p) => cols.map((col) => col.map((x) => (x.id === id ? { ...x, p } : x)));
/** Keep only what fits on the first n wires. */
export const fitTo = (cols, n) => compact(cols.map((col) => col.filter((x) => x.q.every((q) => q < n))));

export function findOp(cols, id) {
  for (let c = 0; c < cols.length; c++) {
    const o = cols[c].find((x) => x.id === id);
    if (o) return { op: o, c };
  }
  return null;
}
/** The operation whose span covers wire q at step c, if any. */
export const opAt = (cols, c, q) => (cols[c] || []).find((x) => q >= Math.min(...x.q) && q <= Math.max(...x.q)) || null;

/** Wires for a gate dropped on wire q, controls first. */
export function wiresFrom(g, q, n) {
  const k = OPS[g].q;
  const dir = q <= n - k ? 1 : -1; // near the last wire the gate points upwards
  return Array.from({ length: k }, (_, i) => q + dir * i);
}

// ---------------------------------------------------------------- Exact evolution

const INVOLUTIONS = new Set(['h', 'x', 'y', 'z', 'cx', 'cz', 'swap', 'ccx']);

/** ψ ← ½(1 + e^{iπf})·ψ + ½(1 − e^{iπf})·Gψ, which is G to the power f whenever G² = 1. */
function mixPower(state, o, f) {
  const done = state.clone();
  done[o.g](...o.q);
  const c = Math.cos(Math.PI * f);
  const s = Math.sin(Math.PI * f);
  const [ar, ai, br, bi] = [(1 + c) / 2, s / 2, (1 - c) / 2, -s / 2];
  const { re, im } = state;
  for (let i = 0; i < state.dim; i++) {
    const [r, m] = [re[i], im[i]];
    re[i] = ar * r - ai * m + br * done.re[i] - bi * done.im[i];
    im[i] = ar * m + ai * r + br * done.im[i] + bi * done.re[i];
  }
}

/**
 * Apply the fraction f of one operation: f = 1 is the whole gate and f = ½ is its square root, so a gate can be
 * watched as it happens. Measurement and reset cannot be split, so they happen at the halfway mark.
 */
export function applyPart(state, o, f, rand = Math.random) {
  if (f <= 0) return state;
  const { g, q, p } = o;
  if (g === 'measure' || g === 'reset') {
    if (f >= 0.5) { if (g === 'measure') state.measure(q[0], rand); else state.resetQubit(q[0], rand); }
  } else if (f >= 1) state[g](...q, ...p);
  else if (INVOLUTIONS.has(g)) mixPower(state, o, f);
  else if (PHASE_OF[g]) state.p(q[0], PHASE_OF[g] * f);
  else if (g === 'sx') state.h(q[0]).p(q[0], (Math.PI / 2) * f).h(q[0]);
  else state[g](...q, ...p.map((a) => a * f)); // rotations: the same axis, a smaller angle
  return state;
}

/**
 * The state after every step of one run. Measurements are random; `seed` picks the run, and the same seed always
 * gives the same results. at(pos) accepts fractions: at(2.5) is halfway through the third step.
 */
export function timeline({ n, cols }, seed = 1) {
  const dice = (c, k) => rng(seed * 7919 + c * 131 + k * 17);
  const states = [new State(n)];
  cols.forEach((col, c) => {
    const s = states[c].clone();
    col.forEach((o, k) => applyPart(s, o, 1, dice(c, k)));
    states.push(s);
  });
  return {
    states,
    at(pos) {
      const c = Math.min(cols.length, Math.floor(pos));
      const f = pos - c;
      if (c >= cols.length || f < 1e-9) return states[c];
      const s = states[c].clone();
      cols[c].forEach((o, k) => applyPart(s, o, f, dice(c, k)));
      return s;
    },
  };
}

/** Does the circuit measure or reset a qubit before the end? */
export const isRandom = (cols) => cols.some((col) => col.some((o) => o.g === 'measure' || o.g === 'reset'));

/**
 * Exact probability of every final readout, over all the ways the measurements inside the circuit can come out.
 * Each measurement can double the number of branches. Past `cap` branches it returns null and the caller samples.
 */
export function distribution({ n, cols }, cap = 256) {
  let branches = [{ w: 1, s: new State(n) }];
  for (const o of cols.flat()) {
    if (o.g !== 'measure' && o.g !== 'reset') branches.forEach((b) => b.s[o.g](...o.q, ...o.p));
    else {
      const next = [];
      branches.forEach(({ w, s }) => {
        const p1 = s.prob1(o.q[0]);
        [[0, 1 - p1], [1, p1]].forEach(([bit, p]) => {
          if (p < 1e-12) return;
          const t = s.clone();
          t.measure(o.q[0], () => (bit ? 0 : 1)); // a roll of 0 always reads 1, a roll of 1 always reads 0
          if (o.g === 'reset' && bit) t.x(o.q[0]);
          next.push({ w: w * p, s: t });
        });
      });
      if (next.length > cap) return null;
      branches = next;
    }
  }
  const out = new Float64Array(1 << n);
  branches.forEach(({ w, s }) => s.probabilities().forEach((p, i) => { out[i] += w * p; }));
  return out;
}

// ---------------------------------------------------------------- What the 3D stage shows

const plog = (p) => (p > 1e-12 ? -p * Math.log2(p) : 0);

/** Entropy in bits of a density matrix { re, im, d }. */
export const entropy = (rho) => eigh(rho).values.reduce((s, x) => s + plog(x), 0);

/** Bloch vector of every qubit. */
export const blochs = (state) => Array.from({ length: state.n }, (_, q) => state.bloch(q));

/** Entropy in bits of one qubit from the length of its Bloch vector. */
export function qubitEntropy({ x, y, z }) {
  const r = Math.min(1, Math.hypot(x, y, z));
  return plog((1 + r) / 2) + plog((1 - r) / 2);
}

/**
 * Mutual information I(a:b) = S(a) + S(b) − S(ab) in bits for each pair, in the order (0,1), (0,2), … (1,2), …
 * 0 means the two qubits know nothing about each other; 2 is a perfect Bell pair.
 */
export function links(state, bloch = blochs(state)) {
  const s1 = bloch.map(qubitEntropy);
  const out = [];
  for (let a = 0; a < state.n; a++) {
    for (let b = a + 1; b < state.n; b++) {
      let v = 0;
      if (s1[a] > 1e-9 && s1[b] > 1e-9) v = Math.max(0, s1[a] + s1[b] - (state.n === 2 ? 0 : entropy(state.reduced([a, b]))));
      out.push({ a, b, v });
    }
  }
  return out;
}

/** The k most likely outcomes, most likely first. Ties keep counting order. */
export function top(p, k) {
  return Array.from(p, (v, i) => ({ i, p: v })).filter((x) => x.p > 1e-9)
    .sort((x, y) => (Math.abs(y.p - x.p) > 1e-12 ? y.p - x.p : x.i - y.i)).slice(0, k);
}

// ---------------------------------------------------------------- Starting circuits

/** A brickwork of random one-qubit turns and entangling gates. */
export function randomOps(n, layers, seed) {
  const r = rng(seed);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const ops = [];
  for (let l = 0; l < layers; l++) {
    for (let q = 0; q < n; q++) {
      const g = pick(['h', 'sx', 't', 'rx', 'ry', 'rz']);
      ops.push(op(g, [q], g[0] === 'r' ? [(Math.PI / 8) * (1 + Math.floor(r() * 7))] : []));
    }
    for (let q = l % 2; q + 1 < n; q += 2) ops.push(op(pick(['cx', 'cz', 'cx']), r() < 0.5 ? [q, q + 1] : [q + 1, q]));
  }
  return ops;
}

/** Quantum Fourier transform on n wires, ending with the wires in their usual order. */
export function qftOps(n) {
  const ops = [];
  for (let t = n - 1; t >= 0; t--) {
    ops.push(op('h', [t]));
    for (let c = t - 1; c >= 0; c--) ops.push(op('cp', [c, t], [Math.PI / 2 ** (t - c)]));
  }
  for (let q = 0; q < Math.floor(n / 2); q++) ops.push(op('swap', [q, n - 1 - q]));
  return ops;
}

const all = (g, qs) => qs.map((q) => op(g, [q]));
const ccz = () => [op('h', [2]), op('ccx', [0, 1, 2]), op('h', [2])];

/** Message sent by the teleportation circuit: Ry(θ) then Rz(φ) on |0⟩. */
export const MESSAGE = { theta: Math.PI / 3, phi: Math.PI / 4 };
export const SECRET = 0b1011;

export const PRESETS = [
  {
    id: 'bell', name: 'Bell pair', n: 2,
    about: 'Two qubits that share one answer. Each alone is a coin toss, yet they always agree.',
    build: () => [op('h', [0]), op('cx', [0, 1])],
  },
  {
    id: 'ghz', name: 'GHZ state', n: 5,
    about: 'Five qubits in one shared state. Read them and you get all zeros or all ones, never a mix.',
    build: () => [op('h', [0]), ...[0, 1, 2, 3].map((q) => op('cx', [q, q + 1]))],
  },
  {
    id: 'superposition', name: 'Superposition', n: 3,
    about: 'One gate on each of three qubits makes all eight outcomes equally likely. Nothing is linked yet.',
    build: () => all('h', [0, 1, 2]),
  },
  {
    id: 'interference', name: 'Interference', n: 1, select: 1,
    about: 'Split, turn, recombine. Change the angle and the odds swing from always 0 to always 1.',
    build: () => [op('h', [0]), op('p', [0], [Math.PI / 3]), op('h', [0])],
  },
  {
    id: 'teleport', name: 'Teleportation', n: 3,
    about: 'The state prepared on q0 ends up on q2, and q0 loses its copy. The last two gates stand in for the two messages.',
    build: () => [
      op('ry', [0], [MESSAGE.theta]), op('rz', [0], [MESSAGE.phi]), op('h', [1]), op('cx', [1, 2]),
      op('cx', [0, 1]), op('h', [0]), op('cx', [1, 2]), op('cz', [0, 2]),
    ],
  },
  {
    id: 'qft', name: 'Fourier transform', n: 4,
    about: 'Turns the number 5 into a wave. Every outcome is equally likely, and the 5 hides in the colours.',
    build: () => [op('x', [0]), op('x', [2]), ...qftOps(4)],
  },
  {
    id: 'grover', name: 'Grover search', n: 3,
    about: 'Finds 101 among eight choices. Each round makes the marked answer more likely.',
    build: () => {
      const oracle = () => [op('x', [1]), ...ccz(), op('x', [1])];
      const mirror = () => [...all('h', [0, 1, 2]), ...all('x', [0, 1, 2]), ...ccz(), ...all('x', [0, 1, 2]), ...all('h', [0, 1, 2])];
      return [...all('h', [0, 1, 2]), ...oracle(), ...mirror(), ...oracle(), ...mirror()];
    },
  },
  {
    id: 'bv', name: 'Bernstein–Vazirani', n: 5,
    about: 'One question reveals a hidden number: the last four digits, 1011. Ordinary code would need four questions.',
    build: () => [
      op('x', [4]), ...all('h', [0, 1, 2, 3, 4]),
      ...[0, 1, 2, 3].filter((q) => (SECRET >> q) & 1).map((q) => op('cx', [q, 4])),
      ...all('h', [0, 1, 2, 3, 4]),
    ],
  },
  {
    id: 'random', name: 'Random circuit', n: 6,
    about: 'Six qubits scrambled by random gates. Watch links form between qubits that never met.',
    build: (seed = 11) => randomOps(6, 3, seed),
  },
];

/** A starting circuit ready to edit. Unknown ids return null. */
export function preset(id, seed) {
  const found = PRESETS.find((x) => x.id === id);
  if (!found) return null;
  const { build, ...rest } = found;
  return { ...rest, cols: toColumns(build(seed)) };
}
