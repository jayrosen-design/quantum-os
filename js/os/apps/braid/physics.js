// Computing with Fibonacci anyons. Four of them are made as two pairs. Moving them round each other multiplies their
// shared state by a matrix that depends only on how their paths are braided. A braid is a list of letters: 1, 2 or 3 for
// the pair of places that swap, positive when the one going right passes in front, negative when it passes behind.
export const GOLDEN = (1 + Math.sqrt(5)) / 2;
const wave = (turns) => [Math.cos(2 * Math.PI * turns), Math.sin(2 * Math.PI * turns)];
const times = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
const plus = ([a, b], [c, d]) => [a + c, b + d];
/** Product of two 2 by 2 complex matrices, each stored as [a, b, c, d]. */
export const product = (m, k) => [0, 1, 2, 3].map((i) => {
  const [r, c] = [i >> 1, i & 1];
  return plus(times(m[2 * r], k[c]), times(m[2 * r + 1], k[2 + c]));
});
const dagger = (m) => [m[0], m[2], m[1], m[3]].map(([a, b]) => [a, -b]);

/** Phases for swapping two anyons, when they would fuse to nothing and when they would fuse to one anyon. */
const SWAP = [wave(-2 / 5), [0, 0], [0, 0], wave(3 / 10)];
/** How the state looks when the middle pair is the one that fuses first. */
export const RECOUPLE = [[1 / GOLDEN, 0], [GOLDEN ** -0.5, 0], [GOLDEN ** -0.5, 0], [-1 / GOLDEN, 0]];
const MIDDLE = product(product(RECOUPLE, SWAP), RECOUPLE);
export const LETTERS = { 1: SWAP, 2: MIDDLE, 3: SWAP, '-1': dagger(SWAP), '-2': dagger(MIDDLE), '-3': dagger(SWAP) };

/** The matrix of a whole braid. Basis: both pairs fuse to nothing, or each pair fuses to one anyon. */
export const matrix = (word) => word.reduce((m, w) => product(LETTERS[w], m), [[1, 0], [0, 0], [0, 0], [1, 0]]);
/** Chance that both pairs vanish when they are brought back together. */
export const vanish = (word) => { const [a, b] = matrix(word)[0]; return a * a + b * b; };
/** Size of the Jones polynomial at the fifth root of unity for the knot the paths tie, read off from that chance. */
export const jones = (word) => Math.sqrt(vanish(word)) * GOLDEN;

// ---------------------------------------------------------------- the paths in space
/** Which loop each strand belongs to at the start: the strands are joined 1–2 and 3–4 at both ends. */
export function loops(word) {
  let order = [0, 1, 2, 3]; // order[place] = strand
  word.forEach((w) => { const i = Math.abs(w) - 1; order = order.map((s, k) => (k === i ? order[i + 1] : k === i + 1 ? order[i] : s)); });
  const parent = [0, 1, 2, 3];
  const top = (k) => (parent[k] === k ? k : top(parent[k]));
  [[0, 1], [2, 3], [order[0], order[1]], [order[2], order[3]]].forEach(([a, b]) => { parent[top(a)] = top(b); });
  const names = [...new Set([0, 1, 2, 3].map(top))];
  return { of: [0, 1, 2, 3].map((k) => names.indexOf(top(k))), count: names.length, order };
}

/**
 * Where strand k is at time u (0 to 1): [x, z], with x across (places at −1.5, −0.5, 0.5, 1.5) and z towards you.
 * Returns a function, so the braid is followed once.
 */
export function paths(word) {
  const orders = [[0, 1, 2, 3]];
  word.forEach((w) => {
    const o = orders[orders.length - 1].slice();
    const i = Math.abs(w) - 1;
    [o[i], o[i + 1]] = [o[i + 1], o[i]];
    orders.push(o);
  });
  const places = [0, 1, 2, 3].map((k) => orders.map((o) => o.indexOf(k)));
  const n = Math.max(1, word.length);
  return (k, u, out) => {
    const at = Math.min(0.999999, Math.max(0, u)) * n;
    const i = Math.floor(at);
    const f = at - i;
    const a = places[k][i];
    const b = places[k][Math.min(i + 1, orders.length - 1)];
    const s = f * f * (3 - 2 * f);
    out[0] = a + (b - a) * s - 1.5;
    out[1] = a === b ? 0 : Math.sin(Math.PI * f) ** 2 * 0.36 * Math.sign(b - a) * Math.sign(word[i]);
    return out;
  };
}

/** Bend the space the strands sit in, by an amount that dies away at both ends. No strand can pass through another. */
export function shake(p, k, u, t, strength) {
  if (!strength) return p;
  const e = Math.sin(Math.PI * u) ** 2 * strength;
  const turn = e * (1.9 * Math.sin(1.1 * t + 4.2 * u) + 1.2 * Math.sin(0.63 * t - 7 * u));
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const x = p[0] + e * 0.12 * Math.sin(2.3 * t + 9 * u + 2.1 * k); // small enough that two strands never meet
  const z = p[1] + e * 0.12 * Math.cos(1.9 * t + 8 * u + 1.7 * k);
  p[0] = c * x + s * z + e * 0.5 * Math.sin(0.8 * t + 5 * u);
  p[1] = c * z - s * x;
  return p;
}

/** Read the braid back from the paths themselves: note each time two strands swap places, and which is in front. */
export function read(place, samples = 900) {
  const at = (u) => [0, 1, 2, 3].map((k) => place(k, u, [0, 0]).slice());
  const word = [];
  let before = at(0);
  let order = [0, 1, 2, 3].sort((a, b) => before[a][0] - before[b][0]);
  for (let i = 1; i <= samples; i++) {
    const now = at(i / samples);
    for (let done = false; !done;) {
      done = true;
      for (let j = 0; j < 3; j++) {
        const [a, b] = [order[j], order[j + 1]];
        if (now[a][0] <= now[b][0]) continue;
        word.push((now[a][1] + before[a][1] > now[b][1] + before[b][1] ? 1 : -1) * (j + 1));
        order = order.map((s, k) => (k === j ? b : k === j + 1 ? a : s));
        done = false;
      }
    }
    before = now;
  }
  return word;
}

/** Braids to start from. */
export const BRAIDS = {
  trefoil: [2, 2, 2],
  hopf: [2, 2],
  eight: [2, 2, -1, 2],
  five: [2, 2, 2, 2, 2],
};
