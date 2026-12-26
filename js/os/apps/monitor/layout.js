// Where the qubits of an emulated processor sit and which ones can talk directly. Pure geometry, no DOM.
// layoutFor(topology, n) → { nodes: [{ x, z, along?, len? }], edges: [[a, b]], drawn, pitch }, centred on the origin and
// fitted to about 7.4 by 5.4 units. The patterns are the published ones; which edge qubits are left out is our choice.
const W = 7.4;
const D = 5.4;

function fit(nodes, edges, extra = {}) {
  const xs = nodes.map((n) => n.x);
  const zs = nodes.map((n) => n.z);
  const lo = (a) => a.reduce((m, v) => Math.min(m, v), Infinity);
  const hi = (a) => a.reduce((m, v) => Math.max(m, v), -Infinity);
  const [x0, x1, z0, z1] = [lo(xs), hi(xs), lo(zs), hi(zs)];
  const pitch = Math.min(1.25, W / Math.max(1e-6, x1 - x0), D / Math.max(1e-6, z1 - z0));
  nodes.forEach((n) => {
    n.x = (n.x - (x0 + x1) / 2) * pitch;
    n.z = (n.z - (z0 + z1) / 2) * pitch;
    if (n.len) n.len *= pitch;
  });
  return { nodes, edges, drawn: true, pitch, ...extra };
}

/** Grid cells for n qubits: an exact rectangle when there is a sensible one, otherwise one with its corners trimmed. */
function grid(n, wide = 1.25) {
  const cells = (cols, rows) => Array.from({ length: cols * rows }, (_, i) => ({ x: i % cols, z: Math.floor(i / cols) }));
  for (let rows = Math.floor(Math.sqrt(n)); rows >= 1 && n / rows / rows <= 1.7; rows--) if (n % rows === 0) return cells(n / rows, rows);
  const cols = Math.ceil(Math.sqrt(n * wide));
  const rows = Math.ceil(n / cols);
  const far = (c) => Math.hypot(c.x - (cols - 1) / 2, c.z - (rows - 1) / 2);
  return cells(cols, rows).sort((a, b) => far(a) - far(b)).slice(0, n).sort((a, b) => a.z - b.z || a.x - b.x);
}

function neighbours(cells) {
  const at = new Map(cells.map((c, i) => [`${c.x},${c.z}`, i]));
  return cells.flatMap((c, i) => [[1, 0], [0, 1]].map(([dx, dz]) => [i, at.get(`${c.x + dx},${c.z + dz}`)]).filter(([, j]) => j !== undefined));
}

function heavyHex(n) {
  const cols = n > 90 ? 16 : Math.max(8, Math.ceil(Math.sqrt(n * 1.7) / 4) * 4);
  const cells = [];
  for (let row = 0; cells.length < n; row++) {
    for (let x = 0; x < cols; x++) cells.push({ x, z: row * 2 });
    for (let x = row % 2 ? 1 : 3; x < cols; x += 4) cells.push({ x, z: row * 2 + 1 }); // bridges between two rows
  }
  cells.length = n;
  return cells;
}

/** Zephyr: every qubit is a long loop crossing 16 others, plus two in line and two beside it. */
function zephyr(n) {
  let m = 1;
  while (16 * m * (2 * m + 1) < n) m += 1;
  const all = [];
  for (let u = 0; u < 2; u++) for (let w = 0; w <= 2 * m; w++) for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) for (let z = 0; z < m; z++) all.push([u, w, k, j, z]);
  // Some loops on a real chip don't work. Ours are missing here and there, spread by a prime stride.
  const gone = new Set(Array.from({ length: all.length - n }, (_, i) => (i * 7919 + 1711) % all.length));
  const kept = all.filter((_, i) => !gone.has(i));
  const index = new Map(kept.map((q, i) => [q.join(), i]));
  const edges = [];
  const link = (a, b) => { const j = index.get(b.join()); if (j !== undefined) edges.push([index.get(a.join()), j]); };
  kept.forEach(([u, w, k, j, z]) => {
    link([u, w, k, j, z], [u, w, k, j, z + 1]);
    if (j === 0) { link([u, w, k, 0, z], [u, w, k, 1, z]); link([u, w, k, 0, z], [u, w, k, 1, z - 1]); }
    if (u) return;
    [2 * z + j, 2 * z + j + 1].forEach((w2) => { // rows this column loop crosses
      for (let j2 = 0; j2 < 2; j2++) {
        const z2 = [0, 1].map((e) => (w - j2 - e) / 2).find((v) => Number.isInteger(v));
        if (z2 >= 0 && z2 < m) for (let k2 = 0; k2 < 4; k2++) link([u, w, k, j, z], [1, w2, k2, j2, z2]);
      }
    });
  });
  const nodes = kept.map(([u, w, k, j, z]) => {
    const across = w + (2 * k + j + 0.5) / 8;
    const middle = 2 * z + j + 1;
    return u ? { x: middle, z: across, along: 'x', len: 1.86 } : { x: across, z: middle, along: 'z', len: 1.86 };
  });
  return fit(nodes, edges, { drawn: false });
}

export function layoutFor(topology, n) {
  if (topology === 'zephyr') return zephyr(n);
  if (topology === 'all-to-all') {
    const r = Math.max(2, n / 12);
    const nodes = Array.from({ length: n }, (_, i) => ({ x: Math.cos((i / n) * Math.PI * 2) * r * 1.35, z: Math.sin((i / n) * Math.PI * 2) * r }));
    const edges = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) edges.push([a, b]);
    return fit(nodes, edges);
  }
  if (topology === 'linear') {
    return fit(Array.from({ length: n }, (_, i) => ({ x: i, z: 0 })), Array.from({ length: n - 1 }, (_, i) => [i, i + 1]));
  }
  if (topology === 'heavy-hex') {
    const cells = heavyHex(n);
    return fit(cells, neighbours(cells));
  }
  const cells = grid(n);
  // Atoms in tweezers have no fixed wiring: neighbours here only guide which ones a job picks.
  return fit(cells, neighbours(cells), { drawn: topology !== 'reconfigurable' });
}

export function adjacency({ nodes, edges }) {
  const adj = nodes.map(() => []);
  edges.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
  return adj;
}

/** A path of `count` directly linked qubits near the middle of the processor, for a job to run on. */
export function chain(layout, count, adj = adjacency(layout)) {
  const { nodes } = layout;
  const want = Math.min(count, nodes.length);
  const middle = (i) => Math.hypot(nodes[i].x, nodes[i].z);
  const order = nodes.map((_, i) => i).sort((a, b) => middle(a) - middle(b));
  for (const start of order.slice(0, 40)) {
    const path = [start];
    const used = new Set(path);
    let tries = 0;
    const walk = () => {
      if (path.length === want) return true;
      tries += 1;
      if (tries > 3000) return false;
      const here = path[path.length - 1];
      const open = [...new Set(adj[here])].filter((q) => !used.has(q)).sort((a, b) => middle(a) - middle(b)).slice(0, 4);
      return open.some((q) => {
        path.push(q);
        used.add(q);
        if (walk()) return true;
        path.pop();
        used.delete(q);
        return false;
      });
    };
    if (walk()) return path;
  }
  return order.slice(0, want);
}
