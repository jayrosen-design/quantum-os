// Everything the seven concept scenes calculate. No DOM and no three.js, so test/concepts.test.js can check it.
import { State } from '../quantum/sim.js';

const TAU = Math.PI * 2;

/* 1 and 2: one qubit and its odds */

/** A qubit tilted theta away from |0⟩ and turned phi around the axis. */
export const prepare = (theta, phi = 0) => new State(1).u(0, theta, phi, 0);

export function odds(theta, phi = 0) {
  const s = prepare(theta, phi);
  const p1 = s.prob1(0);
  return { p0: 1 - p1, p1, arrow: s.bloch(0) };
}

/** Prepare the qubit again and read it once: 0 or 1. */
export const readOnce = (theta, rand = Math.random) => prepare(theta).measure(0, rand);

/* 3: entanglement and the CHSH test */

const bell = () => new State(2).h(0).cx(0, 1);

/** Detector angles when neighbouring settings are `d` apart: Alice 0 and 2d, Bob d and 3d. */
export const settings = (d) => ({ a: [0, 2 * d], b: [d, 3 * d] });

/** Average of (result A × result B), counting 0 as +1 and 1 as −1. */
export const correlation = (a, b) => bell().ry(0, -a).ry(1, -b).expPauli('ZZ');

const SIGN = [[1, -1], [1, 1]]; // S = E(a,b) − E(a,b′) + E(a′,b) + E(a′,b′)
const pairs = (f) => [0, 1].reduce((s, i) => s + [0, 1].reduce((r, j) => r + SIGN[i][j] * f(i, j), 0), 0);

/** The CHSH score. Nothing prearranged can pass 2; quantum mechanics stops at 2√2. */
export function chsh(d) {
  const { a, b } = settings(d);
  return pairs((i, j) => correlation(a[i], b[j]));
}

/** One entangled pair, read by two detectors that each pick a setting at random. */
export function playPair(d, rand = Math.random) {
  const { a, b } = settings(d);
  const i = rand() < 0.5 ? 0 : 1;
  const j = rand() < 0.5 ? 0 : 1;
  const s = bell().ry(0, -a[i]).ry(1, -b[j]);
  return { i, j, x: s.measure(0, rand), y: s.measure(1, rand) };
}

/** Running CHSH score from pairs played so far. */
export class ChshTally {
  constructor() { this.reset(); }

  reset() {
    this.n = 0;
    this.sum = [[0, 0], [0, 0]];
    this.count = [[0, 0], [0, 0]];
  }

  add({ i, j, x, y }) {
    this.n += 1;
    this.count[i][j] += 1;
    this.sum[i][j] += x === y ? 1 : -1;
  }

  score() { return pairs((i, j) => (this.count[i][j] ? this.sum[i][j] / this.count[i][j] : 0)); }
}

/* 4: interference between eight paths */

export const PATHS = 8;

/**
 * Three qubits hold eight paths at once. Path x picks up phase x·phi, then an inverse quantum Fourier transform
 * brings the paths together. Returns the probability of each of the eight answers.
 */
export function answerOdds(phi) {
  return new State(3).h(0).h(1).h(2)
    .diagonal((x) => x * phi)
    .swap(0, 2)
    .h(0).cp(0, 1, -Math.PI / 2).h(1).cp(0, 2, -Math.PI / 4).cp(1, 2, -Math.PI / 2).h(2)
    .probabilities();
}

/** Angle between one path's arrow and the next, for answer k. Zero means every path arrives in step. */
export const slip = (phi, k) => phi - (TAU * k) / PATHS;

/** Eight arrows of length 1/8 laid tip to tail: [x, y] of the end point. Its length squared is the probability. */
export function chainEnd(phi, k) {
  const d = slip(phi, k);
  let x = 0;
  let y = 0;
  for (let j = 0; j < PATHS; j++) {
    x += Math.sin(j * d) / PATHS;
    y += Math.cos(j * d) / PATHS;
  }
  return [x, y];
}

/**
 * The wave tank: eight sources on one arc, eight answers on another, each arc centred on the middle of the other.
 * That shape makes the waves perform the same sum as the circuit. Sources sit near z = 0, answers near z = R.
 */
export const TANK = (() => {
  const R = 10;
  const wave = R / 14;
  const gap = 0.7 * wave;
  const middle = (PATHS - 1) / 2;
  const across = Array.from({ length: PATHS }, (_, i) => i - middle);
  return {
    R,
    k: TAU / wave,
    sources: across.map((j) => { const b = (j * gap) / R; return [R * Math.sin(b), R - R * Math.cos(b)]; }),
    answers: across.map((k) => { const s = (k * wave) / (PATHS * gap); return [R * s, R * Math.sqrt(1 - s * s)]; }),
    /** Head start of source j for a phase step of phi between paths. */
    start: (phi, j) => (j - middle) * (phi - (TAU * middle) / PATHS),
  };
})();

/** Wave intensity at answer k, scaled so that eight waves in step give 1. */
export function tankOdds(phi, k) {
  const [ax, az] = TANK.answers[k];
  let re = 0;
  let im = 0;
  TANK.sources.forEach(([x, z], j) => {
    const a = TANK.k * Math.hypot(ax - x, az - z) + TANK.start(phi, j);
    re += Math.cos(a) / PATHS;
    im += Math.sin(a) / PATHS;
  });
  return re * re + im * im;
}

/* 5: the size of the space */

/** Bytes to store 2ⁿ complex numbers in double precision. */
export const bytesFor = (n) => 16 * 2 ** n;

const UNITS = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB'];
export function formatBytes(b) {
  let u = 0;
  let v = b;
  while (v >= 1000 && u < UNITS.length - 1) { v /= 1000; u += 1; }
  return `${u === 0 || v >= 100 ? Math.round(v) : +v.toPrecision(2)} ${UNITS[u]}`;
}

/** Read n qubits that are each an equal mix of 0 and 1. Returns the bits, last qubit first. */
export function readRegister(n, rand = Math.random) {
  let out = '';
  for (let q = 0; q < n; q++) out = new State(1).h(0).measure(0, rand) + out;
  return out;
}

/* 6: decoherence */

/**
 * Three published machines, times in seconds. `step` is the time from one two-qubit gate to the next; for atoms that
 * includes moving them together. `rest` is where the arrow settles on the axis: chips relax to |0⟩, while stored
 * ions and atoms drift to an even mix.
 */
export const MEMORIES = [
  { id: 'chip', t1: 68e-6, t2: 89e-6, step: 42e-9, rest: 1 },
  { id: 'ion', t1: 10, t2: 1, step: 600e-6, rest: 0 },
  { id: 'atom', t1: 4, t2: 1.49, step: 300.4e-6, rest: 0 },
];

/** An arrow that began flat on the equator, after time t: r along its first direction, z along the axis. */
export const fade = (t, { t1, t2, rest }) => ({ r: Math.exp(-t / t2), z: rest * (1 - Math.exp(-t / t1)) });

/** Dephasing time on its own, from 1/T2 = 1/(2·T1) + 1/Tφ. */
export const tPhi = ({ t1, t2 }) => 1 / (1 / t2 - 1 / (2 * t1));

/**
 * The same decay seen as many identical runs. Each run's arrow turns by a random-walk angle; `z` is a standard normal
 * number. Averaged over runs this gives exactly fade().
 */
export const runArrow = (t, m, z) => ({
  angle: z * Math.sqrt((2 * t) / tPhi(m)),
  r: Math.exp(-t / (2 * m.t1)),
  z: m.rest * (1 - Math.exp(-t / m.t1)),
});

/** Evenly spread samples of the normal distribution, by inverting its error function numerically. */
export function normals(n) {
  const cdf = (x) => { // Zelen and Severo, good to 1e-7
    const k = 1 / (1 + 0.2316419 * Math.abs(x));
    const p = 0.3989422804 * Math.exp((-x * x) / 2)
      * k * (0.31938153 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429))));
    return x > 0 ? 1 - p : p;
  };
  return Array.from({ length: n }, (_, i) => {
    let [lo, hi] = [-6, 6];
    for (let s = 0; s < 40; s++) {
      const mid = (lo + hi) / 2;
      if (cdf(mid) < (i + 0.5) / n) lo = mid; else hi = mid;
    }
    return lo;
  });
}

export function formatTime(s) {
  const [k, u] = [[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']].find(([x]) => s >= x * 0.9995) || [1e-9, 'ns'];
  const v = s / k;
  return [v >= 100 ? String(Math.round(v)) : String(+v.toPrecision(2)), u];
}

/* 7: a surface-code patch */

/**
 * Rotated surface code of odd distance d, tracking bit flips. Data qubits sit at (row, col) with index row·d + col.
 * Checks sit between them. Bit flips show up on the Z checks; the X checks are listed so they can be drawn.
 * Bit flips are followed exactly, because every operation here is a Clifford one.
 */
export class Patch {
  constructor(d) {
    this.d = d;
    this.n = d * d;
    this.z = [];
    this.x = [];
    for (let r = -1; r < d; r++) {
      for (let c = -1; c < d; c++) {
        const q = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]]
          .filter(([a, b]) => a >= 0 && b >= 0 && a < d && b < d).map(([a, b]) => a * d + b);
        const isZ = (r + c + 2) % 2 === 0;
        const onSide = c === -1 || c === d - 1;
        const onEnd = r === -1 || r === d - 1;
        if (q.length < 2 || (q.length === 2 && (isZ ? onEnd : onSide))) continue;
        (isZ ? this.z : this.x).push({ row: r + 0.5, col: c + 0.5, q });
      }
    }
    // Decoding graph: checks joined by the data qubits they share; a qubit on one check leads off the edge.
    this.links = this.z.map(() => []);
    for (let q = 0; q < this.n; q++) {
      const on = this.z.flatMap((k, i) => (k.q.includes(q) ? [i] : []));
      this.links[on[0]].push([on.length > 1 ? on[1] : -1, q]);
      if (on.length > 1) this.links[on[1]].push([on[0], q]);
    }
    this.routes = this.z.map((_, i) => this.reach(i));
  }

  /** Shortest list of data qubits from check `from` to every other check, and to the edge (key −1). */
  reach(from) {
    const path = new Map([[from, []]]);
    const queue = [from];
    while (queue.length) {
      const i = queue.shift();
      this.links[i].forEach(([j, q]) => {
        if (path.has(j)) return;
        path.set(j, [...path.get(i), q]);
        if (j !== -1) queue.push(j);
      });
    }
    return path;
  }

  /** Indices of the Z checks that see an odd number of flips. flips is a Uint8Array over data qubits. */
  alarms(flips) {
    return this.z.flatMap((k, i) => (k.q.reduce((s, q) => s ^ flips[q], 0) ? [i] : []));
  }

  /** Fewest flips that would explain the alarms, as chains [{ from, to, qubits }]. */
  decode(alarms) {
    const memo = new Map([[0, { cost: 0, chain: null, rest: 0 }]]);
    const solve = (mask) => {
      if (memo.has(mask)) return memo.get(mask);
      const i = 31 - Math.clz32(mask);
      const left = mask ^ (1 << i);
      const route = this.routes[alarms[i]];
      let best = { cost: Infinity };
      const consider = (to, rest) => {
        const qubits = route.get(to);
        const cost = qubits.length + solve(rest).cost;
        if (cost < best.cost) best = { cost, chain: { from: alarms[i], to, qubits }, rest };
      };
      consider(-1, left);
      for (let j = 0; j < i; j++) if ((left >> j) & 1) consider(alarms[j], left ^ (1 << j));
      memo.set(mask, best);
      return best;
    };
    const chains = [];
    for (let s = solve((1 << alarms.length) - 1); s.chain; s = solve(s.rest)) chains.push(s.chain);
    return chains;
  }

  /** Did the protected qubit flip? True when what is left over crosses the patch from top to bottom. */
  flipped(flips) {
    let odd = 0;
    for (let c = 0; c < this.d; c++) odd ^= flips[c];
    return odd === 1;
  }

  /** One round of noise and repair. Each data qubit flips with probability p. */
  round(p, rand = Math.random) {
    const flips = new Uint8Array(this.n);
    for (let q = 0; q < this.n; q++) if (rand() < p) flips[q] = 1;
    return this.repair(flips);
  }

  repair(flips) {
    const alarms = this.alarms(flips);
    const chains = this.decode(alarms);
    const after = flips.slice();
    chains.forEach((c) => c.qubits.forEach((q) => { after[q] ^= 1; }));
    return { flips, alarms, chains, after, failed: this.flipped(after) };
  }
}
