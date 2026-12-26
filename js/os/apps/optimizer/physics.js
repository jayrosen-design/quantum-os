// Traffic as a quantum annealing problem. No DOM, no three.js.
// A toy city gives each driver two routes. The score to minimise is the sum over streets of weight × (cars on it)²,
// the same shape as the 2017 Volkswagen and D-Wave study. One qubit per driver: |0⟩ takes the first route, |1⟩ the
// second. The state vector then follows H(s) = −(1−s)·ΣX + s·H_problem exactly as the schedule s runs from 0 to 1.
import { State, rng } from '../../../quantum/sim.js';

export const COLS = 8;
export const ROWS = 6; // streets running left to right; the river flows between rows 2 and 3
export const RIVER = 2;
export const BRIDGES = [1, 3, 5, 6];
/** Cities picked by brute force so that one plan is strictly best and several others are tempting dead ends. */
export const CITIES = [183, 11, 84, 127, 265, 290, 270, 48, 133, 10, 294, 8];

const node = (x, z) => z * COLS + x;
/** Streets are undirected; the smaller corner comes first. */
export const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Corners visited when walking through the listed [x, z] turning points. */
function walk(turns) {
  const path = [node(...turns[0])];
  for (let i = 1; i < turns.length; i++) {
    let [x, z] = turns[i - 1];
    const [tx, tz] = turns[i];
    while (x !== tx || z !== tz) {
      x += Math.sign(tx - x);
      z += Math.sign(tz - z);
      path.push(node(x, z));
    }
  }
  return path;
}

/** A city with `drivers` trips over the river, each with two candidate routes over different bridges. */
export function makeCity(seed, drivers = 12) {
  const rand = rng(seed * 7919 + 13);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const weight = {};
  const street = (a, b, w) => { weight[edgeKey(a, b)] = w; };
  for (let z = 0; z < ROWS; z++) {
    for (let x = 0; x < COLS; x++) {
      if (x + 1 < COLS) street(node(x, z), node(x + 1, z), 0.8 + 0.4 * rand());
      if (z + 1 < ROWS && (z !== RIVER || BRIDGES.includes(x))) {
        street(node(x, z), node(x, z + 1), z === RIVER ? 1.3 + 0.5 * rand() : 0.8 + 0.4 * rand());
      }
    }
  }
  const spot = (taken, rows) => { // a corner nobody else starts or ends at
    for (;;) {
      const at = [Math.floor(rand() * COLS), pick(rows)];
      if (!taken.has(node(...at))) { taken.add(node(...at)); return at; }
    }
  };
  const homes = new Set();
  const offices = new Set();
  const between = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const trips = Array.from({ length: drivers }, () => {
    const home = spot(homes, [ROWS - 1, ROWS - 1, ROWS - 2]);
    const work = spot(offices, [0, 0, 1]);
    const detour = (bridge) => Math.abs(home[0] - bridge) + Math.abs(work[0] - bridge);
    const short = [...BRIDGES].sort((a, b) => detour(a) - detour(b)).slice(0, 3);
    const first = pick(short);
    const rest = short.filter((b) => b !== first).sort((a, b) => Math.abs(detour(a) - detour(first)) - Math.abs(detour(b) - detour(first)));
    const over = (bridge) => {
      const south = between(RIVER + 1, home[1]);
      const north = between(work[1], RIVER);
      return walk([home, [home[0], south], [bridge, south], [bridge, north], [work[0], north], work]);
    };
    return { home, work, routes: [over(first), over(rest[0])] };
  });
  return { seed, drivers, weight, trips };
}

/** Which streets each route uses: { streets: [{ key, a, b, w }], use: [driver][route] → street indexes }. */
export function streetsOf(city) {
  const index = {};
  const streets = [];
  const use = city.trips.map(({ routes }) => routes.map((path) => path.slice(1).map((b, i) => {
    const key = edgeKey(path[i], b);
    if (index[key] === undefined) {
      index[key] = streets.length;
      const [p, q] = key.split('-').map(Number);
      streets.push({ key, a: p, b: q, w: city.weight[key] });
    }
    return index[key];
  })));
  return { streets, use };
}

/** Cars on each street for one plan. Bit i of `plan` is driver i's choice. */
export function loads({ streets, use }, plan) {
  const count = new Float64Array(streets.length);
  use.forEach((routes, i) => routes[(plan >> i) & 1].forEach((e) => { count[e] += 1; }));
  return count;
}

export const congestion = (net, plan) => loads(net, plan).reduce((s, c, e) => s + net.streets[e].w * c * c, 0);

/** Score = constant + Σ linear[i]·x_i + Σ_{i<j} quad[i][j]·x_i·x_j with x_i ∈ {0, 1}. */
export function toQubo({ streets, use }) {
  const n = use.length;
  const linear = new Float64Array(n);
  const quad = Array.from({ length: n }, () => new Float64Array(n));
  let constant = 0;
  streets.forEach(({ w }, e) => {
    const base = use.reduce((s, [r0]) => s + (r0.includes(e) ? 1 : 0), 0);
    const change = use.map(([r0, r1]) => (r1.includes(e) ? 1 : 0) - (r0.includes(e) ? 1 : 0));
    constant += w * base * base;
    change.forEach((d, i) => {
      linear[i] += w * (2 * base * d + d * d);
      for (let j = i + 1; j < n; j++) quad[i][j] += 2 * w * d * change[j];
    });
  });
  return { n, constant, linear, quad };
}

/** The same score with spins σ = ±1 (x = (1 − σ)/2): offset + Σ h_i σ_i + Σ_{i<j} J_ij σ_i σ_j. */
export function toIsing({ n, constant, linear, quad }) {
  const h = new Float64Array(n);
  const J = quad.map((row) => row.map((q) => q / 4));
  let offset = constant;
  for (let i = 0; i < n; i++) {
    offset += linear[i] / 2;
    h[i] -= linear[i] / 2;
    for (let j = i + 1; j < n; j++) {
      offset += quad[i][j] / 4;
      h[i] -= quad[i][j] / 4;
      h[j] -= quad[i][j] / 4;
    }
  }
  return { n, offset, h, J };
}

/** Ising score of every one of the 2ⁿ plans. */
export function allScores({ n, offset, h, J }) {
  const out = new Float64Array(1 << n);
  for (let plan = 0; plan < out.length; plan++) {
    let e = offset;
    for (let i = 0; i < n; i++) {
      const si = 1 - 2 * ((plan >> i) & 1);
      e += h[i] * si;
      for (let j = i + 1; j < n; j++) e += J[i][j] * si * (1 - 2 * ((plan >> j) & 1));
    }
    out[plan] = e;
  }
  return out;
}

/** Build everything the app needs for one city. Energies fed to the qubits are scaled so the largest term is 1. */
export function makeProblem(seed, drivers = 12) {
  const city = makeCity(seed, drivers);
  const net = streetsOf(city);
  const ising = toIsing(toQubo(net));
  const scores = allScores(ising);
  const scale = Math.max(...ising.h.map(Math.abs), ...ising.J.flatMap((row) => [...row].map(Math.abs)));
  const energy = scores.map((e) => (e - ising.offset) / scale);
  const ranking = Array.from(scores.keys()).sort((a, b) => scores[a] - scores[b]);
  return { city, net, n: drivers, ising, scores, scale, energy, ranking, best: ranking[0] };
}

const mixStep = (state, angle) => { // exp(+i·angle·X) on every qubit
  const { re, im, dim, n } = state;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let q = 0; q < n; q++) {
    const step = 1 << q;
    for (let base = 0; base < dim; base += step << 1) {
      for (let i = base; i < base + step; i++) {
        const j = i + step;
        const ar = re[i];
        const ai = im[i];
        const br = re[j];
        const bi = im[j];
        re[i] = c * ar - s * bi;
        im[i] = c * ai + s * br;
        re[j] = c * br - s * ai;
        im[j] = c * bi + s * ar;
      }
    }
  }
};

/** Transverse-field anneal of total duration `time` (units of ħ over the largest problem term), in small steps. */
export class Anneal {
  constructor(problem, time, dt = 0.1) {
    this.problem = problem;
    this.steps = Math.max(40, Math.ceil(time / dt));
    this.dt = time / this.steps;
    this.done = 0;
    this.state = new State(problem.n);
    this.state.re.fill(1 / Math.sqrt(this.state.dim)); // every plan at once: the ground state of −ΣX
  }

  get s() { return this.done / this.steps; }

  get finished() { return this.done >= this.steps; }

  /** Second-order split step at the midpoint of the interval. */
  step(count = 1) {
    const { state, dt, problem: { energy } } = this;
    const { re, im, dim } = state;
    for (let k = 0; k < count && !this.finished; k++) {
      const s = (this.done + 0.5) / this.steps;
      mixStep(state, ((1 - s) * dt) / 2);
      const f = -s * dt;
      for (let i = 0; i < dim; i++) {
        const c = Math.cos(f * energy[i]);
        const d = Math.sin(f * energy[i]);
        const r = re[i];
        re[i] = r * c - im[i] * d;
        im[i] = r * d + im[i] * c;
      }
      mixStep(state, ((1 - s) * dt) / 2);
      this.done += 1;
    }
    return this;
  }

  get success() { const { best } = this.problem; return this.state.re[best] ** 2 + this.state.im[best] ** 2; }
}

/** out = H(s)·v for a real vector. */
function applyH({ n, energy }, s, v, out) {
  const g = 1 - s;
  for (let i = 0; i < v.length; i++) {
    let x = s * energy[i] * v[i];
    for (let q = 0; q < n; q++) x -= g * v[i ^ (1 << q)];
    out[i] = x;
  }
}

/** Number of eigenvalues of a symmetric tridiagonal matrix below x (Sturm sequence). */
function below(a, b, x) {
  let count = 0;
  let d = 1;
  for (let i = 0; i < a.length; i++) {
    d = a[i] - x - (i ? (b[i - 1] * b[i - 1]) / d : 0);
    if (Math.abs(d) < 1e-300) d = -1e-300;
    if (d < 0) count += 1;
  }
  return count;
}
function kth(a, b, k) {
  let lo = Math.min(...a.map((x, i) => x - Math.abs(b[i - 1] || 0) - Math.abs(b[i] || 0)));
  let hi = Math.max(...a.map((x, i) => x + Math.abs(b[i - 1] || 0) + Math.abs(b[i] || 0)));
  for (let i = 0; i < 80 && hi - lo > 1e-13; i++) {
    const mid = (lo + hi) / 2;
    if (below(a, b, mid) > k) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

/** Lowest two energy levels of H(s), by the Lanczos method with full re-orthogonalisation. */
export function lowestTwo(problem, s, size = 96) {
  const dim = problem.energy.length;
  const rand = rng(17);
  const basis = [];
  let v = Float64Array.from({ length: dim }, () => 0.5 + rand());
  const size0 = Math.sqrt(v.reduce((t, x) => t + x * x, 0));
  v = v.map((x) => x / size0);
  const a = [];
  const b = [];
  const w = new Float64Array(dim);
  for (let k = 0; k < Math.min(size, dim); k++) {
    basis.push(v);
    applyH(problem, s, v, w);
    let dot = 0;
    for (let i = 0; i < dim; i++) dot += w[i] * v[i];
    a.push(dot);
    basis.forEach((u) => {
      let o = 0;
      for (let i = 0; i < dim; i++) o += w[i] * u[i];
      for (let i = 0; i < dim; i++) w[i] -= o * u[i];
    });
    let norm = 0;
    for (let i = 0; i < dim; i++) norm += w[i] * w[i];
    norm = Math.sqrt(norm);
    if (norm < 1e-10 || k === Math.min(size, dim) - 1) break;
    b.push(norm);
    v = w.map((x) => x / norm);
  }
  b.length = a.length - 1;
  return [kth(a, b, 0), kth(a, b, 1)];
}

/**
 * Ordinary simulated annealing: flip one driver at a time, accept worse plans with probability exp(−Δ/T), and cool.
 * One sweep offers every driver one flip. Returns the final plan and how many flips were scored.
 */
export function coolOnce({ n, energy }, sweeps, rand, hot = 3, cold = 0.1) {
  let plan = Math.floor(rand() * (1 << n));
  for (let k = 0; k < sweeps; k++) {
    const T = hot * (cold / hot) ** (sweeps > 1 ? k / (sweeps - 1) : 1);
    for (let q = 0; q < n; q++) {
      const next = plan ^ (1 << q);
      const rise = energy[next] - energy[plan];
      if (rise <= 0 || rand() < Math.exp(-rise / T)) plan = next;
    }
  }
  return plan;
}

/** Walk outward from a plan by single flips that lower the score, to the bottom of its valley. */
export function descend({ n, scores }, plan) {
  let at = plan;
  for (;;) {
    let next = at;
    for (let q = 0; q < n; q++) if (scores[at ^ (1 << q)] < scores[next]) next = at ^ (1 << q);
    if (next === at) return at;
    at = next;
  }
}

/** Plans that no single driver can improve on: the floors of the valleys. */
export const valleys = (p) => p.ranking.filter((plan) => descend(p, plan) === plan);

/** Repeats needed to see the best plan at least once with 99% confidence. */
export const repeatsFor99 = (chance) => (chance >= 0.99 ? 1 : Math.log(0.01) / Math.log(1 - chance));

/**
 * Fold the 2ⁿ plans onto a grid where every neighbour is one driver changing route (Gray code on each axis). The code
 * runs in a loop, so the sheet can be rolled to bring the best plan to the fraction `focus` of its width and depth.
 */
export function foldPlans({ n, ising: { J }, best }, focus = [0.42, 0.6]) {
  // Put strongly linked drivers on the same axis, so each axis reads as a chain of related choices.
  const link = (i, j) => Math.abs(J[Math.min(i, j)][Math.max(i, j)]);
  const order = [0];
  while (order.length < n) {
    const last = order[order.length - 1];
    const rest = Array.from({ length: n }, (_, i) => i).filter((i) => !order.includes(i));
    order.push(rest.reduce((b, i) => (link(last, i) > link(last, b) ? i : b), rest[0]));
  }
  const nx = Math.ceil(n / 2);
  const width = 1 << nx;
  const depth = 1 << (n - nx);
  const gray = (k) => k ^ (k >> 1);
  const spread = (v, from) => { let out = 0; for (let b = 0; v >> b; b++) if ((v >> b) & 1) out |= 1 << order[from + b]; return out; };
  const plans = new Uint16Array(width * depth);
  const fill = (dx, dz) => {
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) plans[z * width + x] = spread(gray((x + dx) % width), 0) | spread(gray((z + dz) % depth), nx);
    }
  };
  fill(0, 0);
  const at = plans.indexOf(best);
  fill((at % width) + width - Math.floor(focus[0] * width), Math.floor(at / width) + depth - Math.floor(focus[1] * depth));
  return { width, depth, plans };
}
