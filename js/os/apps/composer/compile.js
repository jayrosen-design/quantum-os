// Circuit Studio: everything between a drawn circuit and a machine. Coupling maps, SWAP routing, translation to a
// machine's own gates, timing, noise, and reading and writing circuits as code.
import { M, rng } from '../../../quantum/sim.js';
import { MAX_OPS, MAX_QUBITS, OPS, op } from './physics.js';

const PI = Math.PI;

// ---------------------------------------------------------------- Coupling maps

const line = (length) => ({
  nodes: Array.from({ length }, (_, i) => [i, 0]),
  edges: Array.from({ length: length - 1 }, (_, i) => [i, i + 1]),
});

function grid(qubits) {
  const w = Math.min(7, Math.ceil(Math.sqrt(qubits)));
  const nodes = Array.from({ length: Math.min(qubits, w * 6) }, (_, i) => [i % w, Math.floor(i / w)]);
  const edges = nodes.flatMap((_, i) => [...(i % w ? [[i - 1, i]] : []), ...(i >= w ? [[i - w, i]] : [])]);
  return { nodes, edges };
}

/** Long rows joined by single bridge qubits at every fourth site, as on IBM's Heron chips. */
function heavyHex(rows = 4, width = 9) {
  const site = (r, c) => r * width + c;
  const nodes = Array.from({ length: rows * width }, (_, i) => [i % width, Math.floor(i / width) * 2]);
  const edges = nodes.flatMap(([c], i) => (c ? [[i - 1, i]] : []));
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = r % 2 ? 2 : 0; c < width; c += 4) {
      nodes.push([c, r * 2 + 1]);
      edges.push([site(r, c), nodes.length - 1], [nodes.length - 1, site(r + 1, c)]);
    }
  }
  return { nodes, edges };
}

/** Zephyr Z(m, t), D-Wave's lattice of long crossing loops, built by the rules in its dwave_networkx library. */
function zephyr(m = 2, t = 4) {
  const range = (k) => Array.from({ length: k }, (_, i) => i);
  const id = (u, w, k, j, z) => (((u * (2 * m + 1) + w) * t + k) * 2 + j) * m + z;
  const nodes = [];
  const edges = new Map();
  const join = (a, b) => edges.set(a < b ? `${a},${b}` : `${b},${a}`, [a, b]);
  range(2).forEach((u) => range(2 * m + 1).forEach((w) => range(t).forEach((k) => {
    range(2).forEach((j) => range(m).forEach((z) => {
      const [along, across] = [4 * z + 2 * j + 2, 2 * w + k * 0.42];
      nodes.push(u ? [along, across] : [across, along]);
      if (z + 1 < m) join(id(u, w, k, j, z), id(u, w, k, j, z + 1));
      if (j === 0) join(id(u, w, k, 0, z), id(u, w, k, 1, z));
      if (j === 0 && z > 0) join(id(u, w, k, 0, z), id(u, w, k, 1, z - 1));
    }));
  })));
  range(m).forEach((w) => range(m).forEach((z) => range(t).forEach((h) => range(t).forEach((k) => {
    range(16).forEach((v) => { // four independent choices, one per binary digit of v
      const [i, j, a, b] = [v & 1, (v >> 1) & 1, (v >> 2) & 1, v >> 3];
      join(id(0, 2 * w + 1 + a * (2 * i - 1), k, j, z), id(1, 2 * z + 1 + b * (2 * j - 1), h, i, w));
    });
  }))));
  return { nodes, edges: [...edges.values()] };
}

/** Which qubits touch which, with a place to draw each one. Large machines are represented by a patch. */
export function coupling(topology, qubits, n) {
  const patch = {
    linear: () => line(Math.min(qubits, 14)), square: () => grid(qubits), 'heavy-hex': () => heavyHex(), zephyr: () => zephyr(),
  }[topology];
  if (patch) return { ...patch(), complete: false };
  const nodes = Array.from({ length: Math.min(qubits, n) }, (_, i) => { // every pair can meet
    const a = (i / n) * 2 * PI - PI / 2;
    return [Math.cos(a), Math.sin(a)];
  });
  return { nodes, edges: nodes.flatMap((_, i) => nodes.slice(0, i).map((__, j) => [j, i])), complete: true };
}

/** A connected, well-joined group of n sites, as indices into the map's nodes. */
function growRegion(near, n, rand) {
  const region = [Math.floor(rand() * near.length)];
  while (region.length < n) {
    const score = new Map();
    region.forEach((v) => near[v].forEach((w) => { if (!region.includes(w)) score.set(w, (score.get(w) || 0) + 1); }));
    let best = null;
    let high = -1;
    score.forEach((s, w) => { const k = s + rand() * 1.4; if (k > high) { high = k; best = w; } });
    if (best === null) return null;
    region.push(best);
  }
  return region;
}

/** Hop count between every pair inside a region. */
function distances(region, near) {
  const at = new Map(region.map((v, i) => [v, i]));
  return region.map((start) => {
    const d = new Array(region.length).fill(Infinity);
    d[at.get(start)] = 0;
    const queue = [start];
    for (let k = 0; k < queue.length; k++) {
      near[queue[k]].forEach((w) => {
        if (!at.has(w) || d[at.get(w)] < Infinity) return;
        d[at.get(w)] = d[at.get(queue[k])] + 1;
        queue.push(w);
      });
    }
    return d;
  });
}

// ---------------------------------------------------------------- Routing

/**
 * Insert SWAPs so that every two-qubit gate acts on neighbours. The search follows SABRE (Li, Ding and Xie, 2018):
 * of the swaps next to a waiting gate, take the one that brings the waiting gates and the next few closest together.
 * layout[logical] = site. Returns the new operations on sites, the final layout and the number of SWAPs.
 */
export function route(ops, n, dist, layout, rand) {
  const where = [...layout];
  const who = [];
  where.forEach((s, l) => { who[s] = l; });
  const lanes = Array.from({ length: n }, () => []);
  ops.forEach((o, i) => o.q.forEach((q) => lanes[q].push(i)));
  const next = new Array(n).fill(0);
  const done = new Uint8Array(ops.length);
  const out = [];
  let swaps = 0;
  let stuck = 0;
  let first = 0;
  const gap = (o) => dist[where[o.q[0]]][where[o.q[1]]];
  const swap = (a, b) => { // two neighbouring sites
    const [x, y] = [who[a], who[b]];
    who[a] = y; who[b] = x;
    where[x] = b; where[y] = a;
  };
  for (;;) {
    let moved = true;
    while (moved) {
      moved = false;
      for (let q = 0; q < n; q++) {
        const i = lanes[q][next[q]];
        if (i === undefined) continue;
        const o = ops[i];
        if (!o.q.every((x) => lanes[x][next[x]] === i) || (o.q.length === 2 && gap(o) > 1)) continue;
        out.push({ ...o, q: o.q.map((x) => where[x]) });
        o.q.forEach((x) => { next[x] += 1; });
        done[i] = 1;
        moved = true;
        stuck = 0;
      }
    }
    while (first < ops.length && done[first]) first += 1;
    if (first === ops.length) return { ops: out, layout: where, swaps };
    const front = [];
    const later = [];
    for (let i = first; i < ops.length && later.length < 16; i++) {
      if (done[i] || ops[i].q.length < 2) continue;
      (ops[i].q.every((x) => lanes[x][next[x]] === i) ? front : later).push(ops[i]);
    }
    let best = null;
    if (stuck > 2 * n) { // the heuristic is circling: walk the first gate straight in
      const [a, b] = front[0].q.map((x) => where[x]);
      best = [a, dist[a].findIndex((d, s) => d === 1 && dist[s][b] === dist[a][b] - 1)];
    } else {
      let low = Infinity;
      new Set(front.flatMap((o) => o.q.map((x) => where[x]))).forEach((a) => dist[a].forEach((d, b) => {
        if (d !== 1) return;
        swap(a, b);
        const cost = front.reduce((s, o) => s + gap(o), 0) / front.length
          + (later.length ? (0.5 * later.reduce((s, o) => s + gap(o), 0)) / later.length : 0) + rand() * 1e-3;
        swap(a, b);
        if (cost < low) { low = cost; best = [a, b]; }
      }));
    }
    swap(...best);
    out.push({ g: 'swap', q: best, p: [], added: true });
    swaps += 1;
    stuck += 1;
  }
}

// ---------------------------------------------------------------- Translation to native gates

const mul = (a, b) => { // 2×2 complex product a·b in the flat layout of M
  const out = new Array(8);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      let [re, im] = [0, 0];
      for (let k = 0; k < 2; k++) {
        const [i, j] = [4 * r + 2 * k, 4 * k + 2 * c];
        re += a[i] * b[j] - a[i + 1] * b[j + 1];
        im += a[i] * b[j + 1] + a[i + 1] * b[j];
      }
      out[4 * r + 2 * c] = re;
      out[4 * r + 2 * c + 1] = im;
    }
  }
  return out;
};
const isDiagonal = (m) => Math.hypot(m[2], m[3]) < 1e-9;

/** Angles (θ, φ, λ) of U(θ, φ, λ), equal to the matrix up to an overall phase. */
export function toAngles(m) {
  const theta = 2 * Math.atan2(Math.hypot(m[4], m[5]), Math.hypot(m[0], m[1]));
  const arg = (k, sign = 1) => Math.atan2(sign * m[k + 1], sign * m[k]);
  if (Math.hypot(m[0], m[1]) < 1e-9) return [theta, arg(4) - arg(2, -1), 0];
  if (Math.hypot(m[4], m[5]) < 1e-9) return [0, 0, arg(6) - arg(0)];
  return [theta, arg(4) - arg(0), arg(2, -1) - arg(0)];
}

/** Three-qubit gates become the standard six CX version. */
const expand = (ops) => ops.flatMap((o) => {
  if (o.g !== 'ccx') return [o];
  const [a, b, t] = o.q;
  const s = (g, ...q) => ({ g, q, p: [] });
  return [
    s('h', t), s('cx', b, t), s('tdg', t), s('cx', a, t), s('t', t), s('cx', b, t), s('tdg', t), s('cx', a, t),
    s('t', b), s('t', t), s('h', t), s('cx', a, b), s('t', a), s('tdg', b), s('cx', a, b),
  ];
});

/**
 * Rewrite a circuit with one two-qubit gate, 'cz' or 'rzz', plus general one-qubit turns. Neighbouring one-qubit
 * gates merge into one pulse. Turns about Z cost nothing: they slide through the entangler, which is diagonal, and
 * those left at the end cannot change a readout, so they are dropped.
 */
export function lower(ops, n, entangler) {
  const out = [];
  const pending = new Array(n).fill(null);
  const one = (q, m) => { pending[q] = pending[q] ? mul(m, pending[q]) : m; };
  const flush = (q) => {
    if (!pending[q] || isDiagonal(pending[q])) return;
    out.push({ g: 'u', q: [q], p: toAngles(pending[q]) });
    pending[q] = null;
  };
  const push = (g, a, b, p) => { flush(a); flush(b); out.push({ g, q: [a, b], p }); };
  const cx = (a, b) => { one(b, M.h); push('cz', a, b, []); one(b, M.h); };
  const phase = (a, b, phi) => { // controlled phase: exp(iφ) on |11⟩
    const f = phi - 2 * PI * Math.round(phi / (2 * PI));
    if (Math.abs(f) < 1e-9) return;
    if (entangler === 'cz' && PI - Math.abs(f) < 1e-9) { push('cz', a, b, []); return; }
    one(a, M.rz(f / 2));
    one(b, M.rz(f / 2));
    if (entangler === 'cz') { cx(a, b); one(b, M.rz(-f / 2)); cx(a, b); } else push('rzz', a, b, [-f / 2]);
  };
  const zz = (a, b, ang) => { one(a, M.rz(ang)); one(b, M.rz(ang)); phase(a, b, -2 * ang); };
  const flip = (c, t) => { one(t, M.h); phase(c, t, PI); one(t, M.h); };
  const keep = (g, a) => out.push({ g, q: [a], p: [] });
  const rules = {
    cx: ([a, b]) => flip(a, b),
    cz: ([a, b]) => phase(a, b, PI),
    cp: ([a, b], [ang]) => phase(a, b, ang),
    rzz: ([a, b], [ang]) => zz(a, b, ang),
    rxx: ([a, b], [ang]) => { one(a, M.h); one(b, M.h); zz(a, b, ang); one(a, M.h); one(b, M.h); },
    swap: ([a, b]) => { flip(a, b); flip(b, a); flip(a, b); },
    measure: ([a]) => { flush(a); keep('measure', a); },
    reset: ([a]) => { pending[a] = null; keep('reset', a); },
  };
  ops.forEach(({ g, q, p }) => {
    if (rules[g]) rules[g](q, p);
    else one(q[0], typeof M[g] === 'function' ? M[g](...p) : M[g]);
  });
  for (let q = 0; q < n; q++) flush(q);
  return out;
}

const PAIR = new Set(['cz', 'rzz']);
export const countPairs = (ops) => ops.reduce((s, o) => s + (PAIR.has(o.g) ? 1 : 0), 0);

/** Time in ns until the last gate ends when every gate starts as soon as its qubits are free. Readout is extra. */
export function schedule(ops, n, { gate1ns, gate2ns }) {
  const free = new Array(n).fill(0);
  ops.forEach((o) => {
    const end = Math.max(...o.q.map((q) => free[q])) + (PAIR.has(o.g) ? gate2ns : o.g === 'u' ? gate1ns : 0);
    o.q.forEach((q) => { free[q] = end; });
  });
  return Math.max(...free);
}

/**
 * Fit a circuit onto a machine. Tries several patches of the chip and starting positions and keeps the version with
 * the fewest two-qubit gates. Returns null when the machine has too few qubits.
 */
export function compile({ n, cols }, backend, { trials = 24, seed = 5 } = {}) {
  if (n > backend.qubits) return null;
  const entangler = backend.family === 'ion' ? 'rzz' : 'cz';
  const map = coupling(backend.topology, backend.qubits, n);
  const ops = expand(cols.flat());
  const identity = Array.from({ length: n }, (_, i) => i);
  const direct = lower(ops, n, entangler);
  let best = { ops: direct, region: identity, initial: identity, final: identity, swaps: 0 };
  if (!map.complete) {
    const near = map.nodes.map(() => []);
    map.edges.forEach(([a, b]) => { near[a].push(b); near[b].push(a); });
    const rand = rng(seed);
    const pairs = ops.filter((o) => o.q.length === 2);
    const back = [...pairs].reverse();
    best = null;
    for (let k = 0; k < trials && !(best && best.swaps === 0); k++) {
      const region = growRegion(near, n, rand);
      const dist = distances(region, near);
      let layout = identity.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      for (let pass = 0; pass < 2; pass++) { // run it forwards and backwards to settle on a good starting layout
        layout = route(pairs, n, dist, layout, rand).layout;
        layout = route(back, n, dist, layout, rand).layout;
      }
      const r = route(ops, n, dist, layout, rand);
      if (!best || r.swaps < best.swaps) best = { ops: r.ops, region, initial: layout, final: r.layout, swaps: r.swaps };
    }
    best.ops = lower(best.ops, n, entangler);
  }
  const pairs = countPairs(best.ops);
  const singles = best.ops.filter((o) => o.g === 'u').length;
  return {
    ...best,
    n,
    map,
    entangler,
    pairs,
    singles,
    pairsBefore: countPairs(direct),
    duration: schedule(best.ops, n, backend),
    clean: (1 - 1.5 * backend.p1) ** singles * (1 - 1.25 * backend.p2) ** pairs * (1 - backend.readout) ** n,
  };
}

/** Undo the final layout: turn a readout of the sites into the readout of the circuit's own qubits. */
export const unroute = (index, final) => final.reduce((s, site, q) => s | (((index >> site) & 1) << q), 0);

// ---------------------------------------------------------------- Angles as text

const nice = (x) => { // x = k/m with a small denominator?
  for (const m of [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 64, 128, 256, 512]) {
    const k = Math.round(x * m);
    if (Math.abs(x * m - k) < 1e-10 * m && Math.abs(k) < 1000) return [k, m];
  }
  return null;
};

/** 'pi/4', '-3*pi/8' or a full-precision decimal. */
export function angleCode(a, pi = 'pi') {
  const f = nice(a / PI);
  if (!f) return String(a);
  const [k, m] = f;
  if (!k) return '0';
  return `${k === 1 ? '' : k === -1 ? '-' : `${k}*`}${pi}${m === 1 ? '' : `/${m}`}`;
}
/** 'π/4', '−3π/8' or two decimals, for labels. */
export function angleText(a) {
  const f = nice(a / PI);
  if (!f || f[1] > 32) return a.toFixed(2).replace('-', '−');
  return angleCode(a, 'π').replace('*', '').replace('-', '−');
}

/** Work out '3*pi/4', '-π/2', '0.5', '2*(1+pi)'. Throws on anything else. */
export function parseAngle(text) {
  const tokens = text.replace(/π/g, 'pi').replace(/−/g, '-').match(/\d*\.?\d+(?:[eE][+-]?\d+)?|\d+\.|[A-Za-zτ]\w*|\*\*|[-+*/()]|\S/g) || [];
  let i = 0;
  const fail = () => { throw new Error(`“${text.trim()}” is not an angle this reader understands`); };
  const atom = () => {
    const t = tokens[i];
    i += 1;
    if (t === '-') return -atom();
    if (t === '+') return atom();
    if (t === '(') {
      const v = sum();
      if (tokens[i] !== ')') fail();
      i += 1;
      return v;
    }
    if (t === 'pi') return PI;
    if (t === 'tau') return 2 * PI;
    if (t !== undefined && /^[\d.]/.test(t)) return Number(t);
    return fail();
  };
  const product = () => {
    let v = atom();
    for (;;) {
      if (tokens[i] === '*') { i += 1; v *= atom(); } else if (tokens[i] === '/') { i += 1; v /= atom(); } else if (tokens[i] === 'pi') v *= atom(); else return v; // “3π” means 3 times π
    }
  };
  function sum() {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '-') { i += 1; v += tokens[i - 1] === '+' ? product() : -product(); }
    return v;
  }
  const v = sum();
  if (i !== tokens.length || !Number.isFinite(v)) fail();
  return v;
}

// ---------------------------------------------------------------- Gates from other places

const u = (th, ph, la, q) => [[la, 'rz'], [th, 'ry'], [ph, 'rz']].filter(([a]) => Math.abs(a) > 1e-12).map(([a, g]) => op(g, [q], [a]));
const ALIAS = { CX: 'cx', cnot: 'cx', cphase: 'cp', cu1: 'cp', phase: 'p', u1: 'p', U: 'u', u3: 'u', toffoli: 'ccx' };
const RECIPES = { // gates outside the palette, built from ones inside it (equal up to an overall phase)
  id: () => [],
  barrier: () => [],
  u: ([q], [th, ph, la]) => u(th, ph, la, q),
  u2: ([q], [ph, la]) => u(PI / 2, ph, la, q),
  cy: ([c, t]) => [op('sdg', [t]), op('cx', [c, t]), op('s', [t])],
  ch: ([c, t]) => [op('ry', [t], [-PI / 4]), op('cz', [c, t]), op('ry', [t], [PI / 4])],
  crz: ([c, t], [a]) => [op('rz', [t], [a / 2]), op('cx', [c, t]), op('rz', [t], [-a / 2]), op('cx', [c, t])],
  cry: ([c, t], [a]) => [op('ry', [t], [a / 2]), op('cx', [c, t]), op('ry', [t], [-a / 2]), op('cx', [c, t])],
  crx: ([c, t], [a]) => [op('h', [t]), ...RECIPES.crz([c, t], [a]), op('h', [t])],
  ccz: ([a, b, t]) => [op('h', [t]), op('ccx', [a, b, t]), op('h', [t])],
  cswap: ([c, a, b]) => [op('cx', [b, a]), op('ccx', [c, a, b]), op('cx', [b, a])],
  ryy: ([a, b], [ang]) => [
    op('rx', [a], [PI / 2]), op('rx', [b], [PI / 2]), op('rzz', [a, b], [ang]), op('rx', [a], [-PI / 2]), op('rx', [b], [-PI / 2]),
  ],
};
const SHAPE = { u: [1, 3], u2: [1, 2], id: [1, 0], cy: [2, 0], ch: [2, 0], crz: [2, 1], cry: [2, 1], crx: [2, 1], ccz: [3, 0], cswap: [3, 0], ryy: [2, 1] };

/** One operation from outside → the same thing in this app's gates. Throws if it cannot be drawn here. */
export function adopt({ g, q, p = [] }, n) {
  const name = ALIAS[g] || g;
  if (name === 'barrier') return [];
  const shape = Object.hasOwn(OPS, name) ? [OPS[name].q, OPS[name].p.length] : Object.hasOwn(SHAPE, name) && SHAPE[name];
  if (!shape) throw new Error(`The gate “${g}” is not available here`);
  if (q.length !== shape[0]) throw new Error(`“${g}” needs ${shape[0]} qubit${shape[0] > 1 ? 's' : ''}, not ${q.length}`);
  if (p.length !== shape[1] || p.some((a) => !Number.isFinite(a))) throw new Error(`“${g}” needs ${shape[1] || 'no'} angle${shape[1] === 1 ? '' : 's'}`);
  if (q.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) throw new Error(`“${g}” uses a qubit that does not exist`);
  if (new Set(q).size !== q.length) throw new Error(`“${g}” uses the same qubit twice`);
  return Object.hasOwn(OPS, name) ? [op(name, [...q], [...p])] : RECIPES[name](q, p);
}

/** Drop measurements at the very end when every qubit has one: the studio reads all qubits at the end anyway. */
export function dropFinalReadout(ops, n) {
  const last = new Map();
  ops.forEach((o) => o.q.forEach((q) => last.set(q, o)));
  const ends = [...last.values()].filter((o) => o.g === 'measure');
  return ends.length === n ? ops.filter((o) => !ends.includes(o)) : ops;
}

// ---------------------------------------------------------------- OpenQASM

const DEFINE = { // not in stdgates.inc, so the file carries its own definition
  rzz: 'gate rzz(theta) a, b { cx a, b; rz(theta) b; cx a, b; }',
  rxx: 'gate rxx(theta) a, b { h a; h b; cx a, b; rz(theta) b; cx a, b; h a; h b; }',
};
const args = (p, pi) => p.map((a) => angleCode(a, pi)).join(', ');

export function toQasm({ n, cols }) {
  const ops = cols.flat();
  const mid = ops.filter((o) => o.g === 'measure').length;
  let k = 0;
  const lines = ops.map((o) => {
    if (o.g === 'measure') { k += 1; return `mid[${k - 1}] = measure q[${o.q[0]}];`; }
    return `${o.g}${o.p.length ? `(${args(o.p, 'pi')})` : ''} ${o.q.map((q) => `q[${q}]`).join(', ')};`;
  });
  return [
    'OPENQASM 3.0;', 'include "stdgates.inc";', ...Object.keys(DEFINE).filter((g) => ops.some((o) => o.g === g)).map((g) => DEFINE[g]),
    '', `qubit[${n}] q;`, `bit[${n}] c;`, ...(mid ? [`bit[${mid}] mid;`] : []), '', ...lines, 'c = measure q;', '',
  ].join('\n');
}

/** Read a basic subset of OpenQASM 2 or 3. Returns { n, ops }. Errors name the line. */
export function parseQasm(text) {
  const src = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '');
  const regs = new Map();
  const ops = [];
  let n = 0;
  let line = 1;
  const wires = (ref) => {
    const m = /^([A-Za-z_]\w*)\s*(?:\[\s*(\d+)\s*\])?$/.exec(ref.trim());
    const reg = m && regs.get(m[1]);
    if (!reg) throw new Error(`“${ref.trim()}” is not a qubit declared above`);
    if (m[2] === undefined) return { all: Array.from({ length: reg.size }, (_, i) => reg.start + i), single: reg.single };
    if (Number(m[2]) >= reg.size) throw new Error(`${m[1]}[${m[2]}] is past the end of ${m[1]}`);
    return { all: [reg.start + Number(m[2])], single: true };
  };
  const declare = (name, size, single = false) => {
    regs.set(name, { start: n, size, single });
    n += size;
    if (n > MAX_QUBITS) throw new Error(`This circuit has more than ${MAX_QUBITS} qubits`);
    if (!size) throw new Error('A register needs at least one qubit');
  };
  const apply = (g, p, refs) => { // a whole register means “once for each of its qubits”
    const groups = refs.map(wires);
    const wide = Math.max(...groups.map((x) => (x.single ? 1 : x.all.length)));
    if (groups.some((x) => !x.single && x.all.length !== wide)) throw new Error('These registers have different sizes');
    for (let i = 0; i < wide; i++) ops.push(...adopt({ g, q: groups.map((x) => (x.single ? x.all[0] : x.all[i])), p }, n));
    if (ops.length > MAX_OPS) throw new Error(`This circuit has more than ${MAX_OPS} gates`);
  };
  const read = (s) => {
    let m;
    if (/^(OPENQASM|include|bit|creg)\b/.test(s) && !/measure/.test(s)) return;
    if ((m = /^qubit\s*(?:\[\s*(\d+)\s*\])?\s*([A-Za-z_]\w*)$/.exec(s))) { declare(m[2], m[1] === undefined ? 1 : Number(m[1]), m[1] === undefined); return; }
    if ((m = /^qreg\s+([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]$/.exec(s))) { declare(m[1], Number(m[2])); return; }
    if ((m = /^(?:(?:bit\s*(?:\[\s*\d+\s*\])?\s*)?[A-Za-z_]\w*(?:\s*\[\s*\d+\s*\])?\s*=\s*)?measure\s+([^-=]+?)(?:\s*->.*)?$/.exec(s))) { apply('measure', [], [m[1]]); return; }
    if (/^barrier\b/.test(s)) return;
    m = /^([A-Za-z_]\w*)\s*(?:\((.*)\))?\s*([A-Za-z_][\w\s[\],]*)$/.exec(s);
    if (!m || /^(if|for|while|def|let|const|input|output|box|delay|gphase|ctrl|negctrl|inv|pow|opaque|int|uint|float|angle|bool|return)$/.test(m[1])) {
      throw new Error(`“${s.length > 40 ? `${s.slice(0, 40)}…` : s}” is outside the part of OpenQASM read here`);
    }
    apply(m[1], m[2] ? m[2].split(',').map(parseAngle) : [], m[3].split(','));
  };
  try {
    let i = 0;
    while (i < src.length) {
      const skip = /^\s*/.exec(src.slice(i))[0];
      line += skip.split('\n').length - 1;
      i += skip.length;
      if (i >= src.length) break;
      const gate = /^gate\s+([A-Za-z_]\w*)[^{;]*\{[^}]*\}/.exec(src.slice(i));
      let end = src.indexOf(';', i);
      if (gate) { // definitions of gates this app already knows can be skipped
        if (!Object.hasOwn(OPS, gate[1]) && !Object.hasOwn(SHAPE, gate[1])) throw new Error(`Custom gates such as “${gate[1]}” are not read here`);
        end = i + gate[0].length - 1;
      } else {
        if (end < 0) throw new Error('A line is missing its semicolon');
        read(src.slice(i, end).trim().replace(/\s+/g, ' '));
      }
      line += src.slice(i, end + 1).split('\n').length - 1;
      i = end + 1;
    }
    if (!n) throw new Error('No qubits are declared');
  } catch (err) {
    throw new Error(`Line ${line}: ${err.message}`);
  }
  return { n, ops: dropFinalReadout(ops, n) };
}

// ---------------------------------------------------------------- Python

export function toQiskit({ n, cols }) {
  const ops = cols.flat();
  const mids = ops.filter((o) => o.g === 'measure').length;
  let k = 0;
  const lines = ops.map((o) => {
    if (o.g === 'measure') { k += 1; return `qc.measure(${o.q[0]}, mid[${k - 1}])`; }
    return `qc.${o.g}(${[...o.p.map((a) => angleCode(a)), ...o.q].join(', ')})`;
  });
  const local = !ops.some((o) => o.g === 'measure' || o.g === 'reset'); // StatevectorSampler allows neither
  return [
    ...(ops.some((o) => o.p.length) ? ['from math import pi'] : []),
    `from qiskit import ${mids ? 'ClassicalRegister, QuantumCircuit, QuantumRegister' : 'QuantumCircuit'}`,
    local ? 'from qiskit.primitives import StatevectorSampler' : 'from qiskit_aer.primitives import SamplerV2',
    '',
    ...(mids ? [`mid = ClassicalRegister(${mids}, "mid")`, `qc = QuantumCircuit(QuantumRegister(${n}, "q"), mid)`] : [`qc = QuantumCircuit(${n})`]),
    ...lines, 'qc.measure_all()', '',
    `job = ${local ? 'StatevectorSampler' : 'SamplerV2'}().run([qc], shots=1024)`,
    'print(job.result()[0].data.meas.get_counts())', '',
  ].join('\n');
}

const CIRQ = {
  h: 'H', x: 'X', y: 'Y', z: 'Z', s: 'S', sdg: 'S**-1', t: 'T', tdg: 'T**-1', sx: 'X**0.5', cx: 'CNOT', cz: 'CZ', swap: 'SWAP', ccx: 'CCNOT',
};
export function toCirq({ n, cols }) {
  const ops = cols.flat();
  let k = 0;
  const gate = ({ g, p }) => {
    if (CIRQ[g]) return /\*/.test(CIRQ[g]) ? `(cirq.${CIRQ[g]})` : `cirq.${CIRQ[g]}`;
    const a = angleCode(p[0] || 0);
    if (g === 'p') return `cirq.ZPowGate(exponent=(${a}) / pi)`;
    if (g === 'cp') return `cirq.CZPowGate(exponent=(${a}) / pi)`;
    if (g === 'rzz') return `cirq.ZZPowGate(exponent=(${a}) / pi, global_shift=-0.5)`;
    if (g === 'rxx') return `cirq.ms((${a}) / 2)`;
    if (g === 'reset') return 'cirq.reset';
    return `cirq.${g}(${a})`;
  };
  const lines = ops.map((o) => {
    if (o.g === 'measure') { k += 1; return `    cirq.measure(q[${o.q[0]}], key="mid${k - 1}"),`; }
    return `    ${gate(o)}(${o.q.map((q) => `q[${q}]`).join(', ')}),`;
  });
  return [
    ...(ops.some((o) => o.p.length) ? ['from math import pi'] : []), 'import cirq', '', `q = cirq.LineQubit.range(${n})`, 'circuit = cirq.Circuit(', ...lines,
    '    cirq.measure(*reversed(q), key="c"),', ')', '', '# q0 is the last digit, as in Qiskit', 'result = cirq.Simulator().run(circuit, repetitions=1024)',
    'for value, count in sorted(result.histogram(key="c").items()):', `    print(f"{value:0${n}b}", count)`, '',
  ].join('\n');
}
