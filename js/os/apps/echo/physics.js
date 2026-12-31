// How one changed qubit spoils its neighbours. The circuit has a gate on every qubit, then a CZ gate between every pair
// of neighbours on a square grid, again and again. All its gates are Clifford gates: they turn any pattern of X, Y and Z
// flips into another such pattern. So the damage needs only two bits for each qubit, x and z: 00 none, 10 X, 11 Y, 01 Z.

/** The six kinds of one-qubit Clifford gate, as [a, b, c, d]: x becomes ax + bz and z becomes cx + dz, both mod 2. */
export const GATES = [
  { name: 'h', does: [0, 1, 1, 0] },
  { name: 'i', does: [1, 0, 0, 1] },
  { name: 's', does: [1, 0, 1, 1] },
  { name: 'sx', does: [1, 1, 0, 1] },
  { name: 's h', does: [1, 1, 1, 0] }, // S first, then H
  { name: 'h s', does: [0, 1, 1, 1] },
];

/**
 * Which gate each qubit gets at each step: 0 (the same H everywhere), except for a share of places picked at random.
 * The same dice are used for every share, so a larger share only adds odd gates.
 */
export function circuit(n, steps, share, rand) {
  const gates = new Uint8Array(steps * n * n);
  for (let i = 0; i < gates.length; i++) {
    const odd = rand() < share;
    const kind = Math.floor(rand() * GATES.length);
    if (odd) gates[i] = kind;
  }
  return gates;
}

/** One step of the circuit applied to the damage, in place. x and z hold 0 or 1 for each qubit, row by row. */
export function step(x, z, gates, at, n) {
  for (let i = 0; i < n * n; i++) {
    const [a, b, c, d] = GATES[gates[at + i]].does;
    const old = x[i];
    x[i] = (a & old) ^ (b & z[i]);
    z[i] = (c & old) ^ (d & z[i]);
  }
  pairs(x, z, n);
}
/** The same step undone. */
export function unstep(x, z, gates, at, n) {
  pairs(x, z, n);
  for (let i = 0; i < n * n; i++) {
    const [a, b, c, d] = GATES[gates[at + i]].does; // its determinant is 1, so the inverse swaps a and d
    const old = x[i];
    x[i] = (d & old) ^ (b & z[i]);
    z[i] = (c & old) ^ (a & z[i]);
  }
}
/** CZ between all neighbours: an X on one qubit puts a Z on each qubit next to it. */
function pairs(x, z, n) {
  for (let i = 0, r = 0; r < n; r++) {
    for (let c = 0; c < n; c++, i++) {
      z[i] ^= (c > 0 ? x[i - 1] : 0) ^ (c + 1 < n ? x[i + 1] : 0) ^ (r > 0 ? x[i - n] : 0) ^ (r + 1 < n ? x[i + n] : 0);
    }
  }
}

/** The damage at every step, from X flips on the qubits in `pokes`. layers[t][i] is 0 none, 1 X, 2 Y, 3 Z. */
export function spread(n, steps, gates, pokes) {
  const x = new Uint8Array(n * n);
  const z = new Uint8Array(n * n);
  pokes.forEach((i) => { x[i] ^= 1; });
  const layers = [];
  const touched = [];
  for (let t = 0; t <= steps; t++) {
    if (t) step(x, z, gates, (t - 1) * n * n, n);
    const layer = new Uint8Array(n * n);
    let count = 0;
    for (let i = 0; i < layer.length; i++) {
      layer[i] = [0, 3, 1, 2][2 * x[i] + z[i]];
      if (layer[i]) count += 1;
    }
    layers.push(layer);
    touched.push(count);
  }
  return { layers, touched };
}
