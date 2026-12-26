// Rotated surface code under independent bit flips with perfect checks ("code capacity" noise), decoded by exact
// minimum-weight perfect matching. No quantum state is needed: a bit flip on a stabiliser code is a bit pattern.
//
// Data qubits sit at (row, col) with index row·d + col. A check sits between qubits at (r, c), r and c from −1 to
// d − 1, touching the qubits (r..r+1, c..c+1) that exist. Z checks notice bit flips, X checks notice phase flips.
import { rng } from '../../../quantum/sim.js';

/**
 * Layout of a distance-d code: { d, n, checks: [{ type, r, c, qubits }], z, x, logicalX, logicalZ }.
 * z and x are the two check lists. Z checks line the left and right edges, so chains of bit flips can end unseen
 * only at the top and bottom, and a logical flip is a chain from top to bottom.
 */
export function makeCode(d) {
  const checks = [];
  for (let r = -1; r < d; r++) {
    for (let c = -1; c < d; c++) {
      const type = (r + c) % 2 === 0 ? 'X' : 'Z';
      const rowEdge = r === -1 || r === d - 1;
      const colEdge = c === -1 || c === d - 1;
      if (rowEdge && colEdge) continue;
      if (rowEdge && type === 'Z') continue;
      if (colEdge && type === 'X') continue;
      const qubits = [];
      [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]].forEach(([a, b]) => {
        if (a >= 0 && a < d && b >= 0 && b < d) qubits.push(a * d + b);
      });
      checks.push({ type, r, c, qubits });
    }
  }
  const z = checks.filter((k) => k.type === 'Z');
  const x = checks.filter((k) => k.type === 'X');
  const zOf = Array.from({ length: d * d }, () => []); // Z checks touching each qubit
  z.forEach((k, i) => k.qubits.forEach((q) => zOf[q].push(i)));
  return {
    d, n: d * d, checks, z, x, zOf,
    logicalX: Array.from({ length: d }, (_, r) => r * d), // a column: flips from top to bottom
    logicalZ: Array.from({ length: d }, (_, c) => c), // a row: the parity a top-to-bottom chain must change
  };
}

/** Which Z checks see an odd number of flips. Returns a list of check indices. */
export function syndrome(code, flips) {
  const lit = [];
  code.z.forEach((k, i) => {
    let p = 0;
    for (const q of k.qubits) p ^= flips[q];
    if (p) lit.push(i);
  });
  return lit;
}

/** 1 when a pattern of flips with no lit checks amounts to a logical bit flip. */
export const logicalParity = (code, flips) => code.logicalZ.reduce((p, q) => p ^ flips[q], 0);

/**
 * Shortest routes on the matching graph, where checks are nodes, qubits are edges, and EDGE is an extra node for the
 * open top and bottom. dist[i][j] counts qubits; via[i][j] is the qubit to cross first on the way from i to j.
 */
export function matchingGraph(code) {
  const m = code.z.length;
  const EDGE = m;
  const links = Array.from({ length: m + 1 }, () => []);
  code.zOf.forEach((ks, q) => {
    const [a, b = EDGE] = ks;
    links[a].push([b, q]);
    links[b].push([a, q]);
  });
  const dist = [];
  const next = []; // next[target][node] = [neighbour, qubit] one step closer to target
  for (let t = 0; t <= m; t++) {
    const D = new Array(m + 1).fill(Infinity);
    const N = new Array(m + 1).fill(null);
    D[t] = 0;
    const queue = [t];
    for (let k = 0; k < queue.length; k++) {
      const u = queue[k];
      if (u === EDGE && t !== EDGE) continue; // a route between two checks never passes through the outside
      links[u].forEach(([v, q]) => {
        if (D[v] !== Infinity) return;
        D[v] = D[u] + 1;
        N[v] = [u, q];
        queue.push(v);
      });
    }
    dist.push(D);
    next.push(N);
  }
  return { EDGE, dist, next };
}

/** Qubits crossed on a shortest route between two nodes. */
export function route(graph, from, to) {
  const out = [];
  for (let u = from; u !== to;) {
    const [v, q] = graph.next[to][u];
    out.push(q);
    u = v;
  }
  return out;
}

/**
 * Minimum-weight perfect matching on a complete graph with an even number of nodes: Edmonds' blossom algorithm in its
 * O(n³) primal–dual form. weight(i, j) must be a non-negative integer. Returns mate[i].
 */
export function minWeightMatching(count, weight) {
  if (count === 0) return [];
  if (count === 2) return [1, 0];
  const n = count;
  const N = 2 * n + 1; // nodes are 1…n, blossoms n+1…
  let top = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) top = Math.max(top, weight(i, j));
  const big = 2 * (top + 1) * n; // turns "lightest perfect" into "heaviest"
  const w = new Float64Array(N * N);
  const eu = new Int32Array(N * N);
  const ev = new Int32Array(N * N);
  for (let u = 1; u < N; u++) for (let v = 1; v < N; v++) { eu[u * N + v] = u; ev[u * N + v] = v; }
  for (let u = 1; u <= n; u++) for (let v = 1; v <= n; v++) if (u !== v) w[u * N + v] = 2 * (big - weight(u - 1, v - 1));
  const lab = new Float64Array(N);
  const match = new Int32Array(N);
  const slack = new Int32Array(N);
  const st = new Int32Array(N);
  const pa = new Int32Array(N);
  const side = new Int8Array(N); // −1 free, 0 outer, 1 inner
  const seen = new Int32Array(N);
  const from = Array.from({ length: N }, () => new Int32Array(n + 1));
  const flower = Array.from({ length: N }, () => []);
  let nx = n;
  let stamp = 0;
  let queue = [];
  const delta = (u, v) => {
    const k = u * N + v;
    return lab[eu[k]] + lab[ev[k]] - w[eu[k] * N + ev[k]];
  };
  const updateSlack = (u, x) => { if (!slack[x] || delta(u, x) < delta(slack[x], x)) slack[x] = u; };
  const setSlack = (x) => {
    slack[x] = 0;
    for (let u = 1; u <= n; u++) if (w[u * N + x] > 0 && st[u] !== x && side[st[u]] === 0) updateSlack(u, x);
  };
  const push = (x) => { if (x <= n) queue.push(x); else flower[x].forEach(push); };
  const setSt = (x, b) => { st[x] = b; if (x > n) flower[x].forEach((y) => setSt(y, b)); };
  const turn = (b, xr) => { // position of xr in blossom b, walking the even way round
    const f = flower[b];
    const p = f.indexOf(xr);
    if (p % 2 === 0) return p;
    flower[b] = [f[0], ...f.slice(1).reverse()];
    return f.length - p;
  };
  const setMatch = (u, v) => {
    const k = u * N + v;
    match[u] = ev[k];
    if (u <= n) return;
    const xr = from[u][eu[k]];
    const pr = turn(u, xr);
    for (let i = 0; i < pr; i++) setMatch(flower[u][i], flower[u][i ^ 1]);
    setMatch(xr, v);
    flower[u] = [...flower[u].slice(pr), ...flower[u].slice(0, pr)];
  };
  const augment = (u0, v0) => {
    let u = u0;
    let v = v0;
    for (;;) {
      const xnv = st[match[u]];
      setMatch(u, v);
      if (!xnv) return;
      setMatch(xnv, st[pa[xnv]]);
      u = st[pa[xnv]];
      v = xnv;
    }
  };
  const lca = (u0, v0) => {
    let u = u0;
    let v = v0;
    stamp += 1;
    while (u || v) {
      if (u) {
        if (seen[u] === stamp) return u;
        seen[u] = stamp;
        u = st[match[u]];
        if (u) u = st[pa[u]];
      }
      [u, v] = [v, u];
    }
    return 0;
  };
  const addBlossom = (u, a, v) => {
    let b = n + 1;
    while (b <= nx && st[b]) b += 1;
    if (b > nx) nx += 1;
    lab[b] = 0;
    side[b] = 0;
    match[b] = match[a];
    const f = [a];
    for (let x = u; x !== a;) {
      const y = st[match[x]];
      f.push(x, y);
      push(y);
      x = st[pa[y]];
    }
    f.splice(1, f.length - 1, ...f.slice(1).reverse());
    for (let x = v; x !== a;) {
      const y = st[match[x]];
      f.push(x, y);
      push(y);
      x = st[pa[y]];
    }
    flower[b] = f;
    setSt(b, b);
    for (let x = 1; x <= nx; x++) { w[b * N + x] = 0; w[x * N + b] = 0; }
    from[b].fill(0);
    f.forEach((xs) => {
      for (let x = 1; x <= nx; x++) {
        if (w[b * N + x] === 0 || delta(xs, x) < delta(b, x)) {
          w[b * N + x] = w[xs * N + x];
          eu[b * N + x] = eu[xs * N + x];
          ev[b * N + x] = ev[xs * N + x];
          w[x * N + b] = w[x * N + xs];
          eu[x * N + b] = eu[x * N + xs];
          ev[x * N + b] = ev[x * N + xs];
        }
      }
      for (let x = 1; x <= n; x++) if (from[xs][x]) from[b][x] = xs;
    });
    setSlack(b);
  };
  const expandBlossom = (b) => {
    flower[b].forEach((x) => setSt(x, x));
    const xr = from[b][eu[b * N + pa[b]]];
    const pr = turn(b, xr);
    const f = flower[b];
    for (let i = 0; i < pr; i += 2) {
      const xs = f[i];
      const xns = f[i + 1];
      pa[xs] = eu[xns * N + xs];
      side[xs] = 1;
      side[xns] = 0;
      slack[xs] = 0;
      setSlack(xns);
      push(xns);
    }
    side[xr] = 1;
    pa[xr] = pa[b];
    for (let i = pr + 1; i < f.length; i++) { side[f[i]] = -1; setSlack(f[i]); }
    st[b] = 0;
  };
  const tight = (u0, v0) => { // edge with zero slack found; true when it completes an augmenting path
    const u = st[u0];
    const v = st[v0];
    if (side[v] === -1) {
      pa[v] = u0;
      side[v] = 1;
      const nu = st[match[v]];
      slack[v] = 0;
      slack[nu] = 0;
      side[nu] = 0;
      push(nu);
    } else if (side[v] === 0) {
      const a = lca(u, v);
      if (!a) { augment(u, v); augment(v, u); return true; }
      addBlossom(u, a, v);
    }
    return false;
  };
  const phase = () => {
    side.fill(-1);
    slack.fill(0);
    queue = [];
    for (let x = 1; x <= nx; x++) if (st[x] === x && !match[x]) { pa[x] = 0; side[x] = 0; push(x); }
    if (!queue.length) return false;
    for (;;) {
      while (queue.length) {
        const u = queue.shift();
        if (side[st[u]] === 1) continue;
        for (let v = 1; v <= n; v++) {
          if (w[u * N + v] > 0 && st[u] !== st[v]) {
            if (delta(u, v) === 0) {
              if (tight(eu[u * N + v], ev[u * N + v])) return true;
            } else updateSlack(u, st[v]);
          }
        }
      }
      let d = Infinity;
      for (let b = n + 1; b <= nx; b++) if (st[b] === b && side[b] === 1) d = Math.min(d, lab[b] / 2);
      for (let x = 1; x <= nx; x++) {
        if (st[x] === x && slack[x]) {
          if (side[x] === -1) d = Math.min(d, delta(slack[x], x));
          else if (side[x] === 0) d = Math.min(d, delta(slack[x], x) / 2);
        }
      }
      for (let u = 1; u <= n; u++) {
        if (side[st[u]] === 0) {
          if (lab[u] <= d) return false;
          lab[u] -= d;
        } else if (side[st[u]] === 1) lab[u] += d;
      }
      for (let b = n + 1; b <= nx; b++) {
        if (st[b] === b) {
          if (side[b] === 0) lab[b] += d * 2;
          else if (side[b] === 1) lab[b] -= d * 2;
        }
      }
      queue = [];
      for (let x = 1; x <= nx; x++) {
        if (st[x] === x && slack[x] && st[slack[x]] !== x && delta(slack[x], x) === 0) {
          if (tight(eu[slack[x] * N + x], ev[slack[x] * N + x])) return true;
        }
      }
      for (let b = n + 1; b <= nx; b++) if (st[b] === b && side[b] === 1 && lab[b] === 0) expandBlossom(b);
    }
  };
  for (let u = 0; u <= n; u++) st[u] = u;
  let wMax = 0;
  for (let u = 1; u <= n; u++) {
    from[u][u] = u;
    for (let v = 1; v <= n; v++) wMax = Math.max(wMax, w[u * N + v]);
  }
  for (let u = 1; u <= n; u++) lab[u] = wMax / 2;
  while (phase());
  return Array.from({ length: n }, (_, i) => match[i + 1] - 1);
}

/**
 * Decode one set of lit checks. Returns { pairs: [{ a, b, qubits }], fix } where b may be graph.EDGE and fix is the
 * list of qubits to flip back. Two checks that are each nearer the edge than each other go to the edge separately.
 */
export function decode(code, graph, lit) {
  const { EDGE, dist } = graph;
  const nodes = lit.length % 2 ? [...lit, EDGE] : lit;
  const joined = (i, j) => {
    const [a, b] = [nodes[i], nodes[j]];
    return a === EDGE || b === EDGE || dist[a][b] <= dist[a][EDGE] + dist[b][EDGE];
  };
  const mate = minWeightMatching(nodes.length, (i, j) => (
    joined(i, j) ? dist[nodes[i]][nodes[j]] : dist[nodes[i]][EDGE] + dist[nodes[j]][EDGE]
  ));
  const pairs = [];
  const add = (a, b) => pairs.push({ a, b, qubits: route(graph, a, b) });
  mate.forEach((j, i) => {
    if (j < i) return;
    const [a, b] = nodes[i] === EDGE ? [nodes[j], EDGE] : [nodes[i], nodes[j]];
    if (joined(i, j)) add(a, b);
    else { add(a, EDGE); add(b, EDGE); }
  });
  const odd = new Set();
  pairs.forEach((p) => p.qubits.forEach((q) => (odd.has(q) ? odd.delete(q) : odd.add(q))));
  return { pairs, fix: [...odd] };
}

/** Strike, check, decode, repair. Returns everything the stage needs, with lost = 1 for a logical flip. */
export function correct(code, graph, flips) {
  const lit = syndrome(code, flips);
  const { pairs, fix } = decode(code, graph, lit);
  const after = Uint8Array.from(flips);
  fix.forEach((q) => { after[q] ^= 1; });
  return { lit, pairs, fix, after, lost: logicalParity(code, after) };
}

export function strike(code, p, rand) {
  return Uint8Array.from({ length: code.n }, () => (rand() < p ? 1 : 0));
}

/**
 * Lowest number of flips that explains a set of lit checks, by dynamic programming over rows (2^d states). It shares
 * no code with the matching decoder, so it can check it.
 */
export function lightestExplanation(code, lit) {
  const { d } = code;
  const want = new Map(code.z.map((k, i) => [`${k.r},${k.c}`, lit.includes(i) ? 1 : 0]));
  const size = 1 << d;
  const ones = Array.from({ length: size }, (_, m) => m.toString(2).split('1').length - 1);
  let best = ones.slice();
  for (let r = 0; r < d - 1; r++) {
    const now = new Array(size).fill(Infinity);
    for (let a = 0; a < size; a++) {
      for (let b = 0; b < size; b++) {
        const both = a ^ b;
        let ok = true;
        for (let c = -1; c < d && ok; c++) {
          const need = want.get(`${r},${c}`);
          if (need === undefined) continue;
          const p = (c >= 0 ? (both >> c) & 1 : 0) ^ (c + 1 < d ? (both >> (c + 1)) & 1 : 0);
          ok = p === need;
        }
        if (ok) now[b] = Math.min(now[b], best[a] + ones[b]);
      }
    }
    best = now;
  }
  return Math.min(...best);
}

/**
 * Live estimate of the logical error rate at every physical rate at once. Shots are taken at a fixed number of flips
 * w, giving the share f_w of w-flip patterns the decoder loses. Then
 *   P(logical error) = Σ_w C(n, w) pʷ (1 − p)ⁿ⁻ʷ f_w.
 * Patterns with at most (d − 1)/2 flips are always repaired (the tests try every one), so they need no shots.
 */
export class Estimator {
  constructor(d, seed = 1) {
    this.code = makeCode(d);
    this.graph = matchingGraph(this.code);
    this.rand = rng(seed * 1000 + d);
    this.n = d * d;
    this.first = (d + 1) / 2;
    this.shots = new Float64Array(this.n + 1);
    this.lost = new Float64Array(this.n + 1);
    this.order = Array.from({ length: this.n }, (_, q) => q);
    this.w = this.first;
    this.total = 0;
    const logs = [0];
    for (let k = 1; k <= this.n; k++) logs.push(logs[k - 1] + Math.log(k));
    this.logChoose = Array.from({ length: this.n + 1 }, (_, w) => logs[this.n] - logs[w] - logs[this.n - w]);
    this.last = Math.min(this.n, Math.ceil(this.n * 0.3 + 4 * Math.sqrt(this.n * 0.21))); // covers p up to 0.3
  }

  shot() {
    const { n, order, rand, w } = this;
    const flips = new Uint8Array(n);
    for (let k = 0; k < w; k++) { // partial shuffle: w distinct qubits
      const j = k + Math.floor(rand() * (n - k));
      [order[k], order[j]] = [order[j], order[k]];
      flips[order[k]] = 1;
    }
    this.lost[w] += correct(this.code, this.graph, flips).lost;
    this.shots[w] += 1;
    this.total += 1;
    this.w = w >= this.last ? this.first : w + 1;
  }

  /** { rate, error }: the estimate at physical rate p and its standard error. */
  rate(p) {
    if (p <= 0) return { rate: 0, error: 0 };
    let rate = 0;
    let varSum = 0;
    for (let w = this.first; w <= this.n; w++) {
      const s = this.shots[Math.min(w, this.last)];
      const f = s ? this.lost[Math.min(w, this.last)] / s : 0;
      const b = Math.exp(this.logChoose[w] + w * Math.log(p) + (this.n - w) * Math.log(1 - p));
      rate += b * f;
      if (s) varSum += (b * b * f * (1 - f)) / s;
    }
    return { rate, error: Math.sqrt(varSum) };
  }
}

/** Physical rate at which two codes do equally well, by bisection between a and b. Null if they do not cross. */
export function crossing(small, large, a = 0.03, b = 0.2) {
  const gap = (p) => large.rate(p).rate - small.rate(p).rate;
  if (!(gap(a) < 0 && gap(b) > 0)) return null;
  let [lo, hi] = [a, b];
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) < 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
