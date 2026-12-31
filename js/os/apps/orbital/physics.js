// Hydrogen's electron states, exact, sampled on a grid of 64 × 64 × 64 points: the state 18 qubits could hold.
// Lengths are in Bohr radii (0.0529 nm) and times in atomic units (0.0242 fs), so state n has energy −1/2n².
export const GRID = 64;
export const BOHR = 0.0529177; // nm
export const TICK = 0.02418884; // fs
const RYDBERG = 13.598287; // eV, for hydrogen itself

export const energy = (n) => -0.5 / (n * n);
export const electronvolts = (n) => -RYDBERG / (n * n);
/** Wavelength in nm of the light that bridges two levels. */
export const wavelength = (a, b) => 1239.84198 / Math.abs(electronvolts(a) - electronvolts(b));

const factorial = (n) => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };

/** Radial part R(r), scaled so that ∫ R² r² dr = 1. */
export function radial(n, l) {
  const k = n - l - 1;
  const a = 2 * l + 1;
  let log = 1.5 * Math.log(2 / n) - 0.5 * Math.log(2 * n); // √((2/n)³ (n−l−1)! / 2n (n+l)!), by logs so it can't overflow
  for (let i = k + 1; i <= n + l; i++) log -= 0.5 * Math.log(i);
  return (r) => {
    const x = (2 * r) / n;
    let [now, before] = [1, 0]; // Laguerre polynomial by recurrence
    for (let i = 0; i < k; i++) [now, before] = [((2 * i + 1 + a - x) * now - (i + a) * before) / (i + 1), now];
    return now * (l && x === 0 ? 0 : Math.exp(log - x / 2 + l * Math.log(x || 1)));
  };
}

/** Polar part Θ(cos θ), scaled so that Θ·e^(imφ) has size 1 over the sphere. */
export function polar(l, m) {
  const a = Math.abs(m);
  const scale = Math.sqrt(((2 * l + 1) * factorial(l - a)) / (4 * Math.PI * factorial(l + a))) * (m < 0 && a % 2 ? -1 : 1);
  return (c) => {
    let p = 1;
    const s = Math.sqrt(Math.max(0, 1 - c * c));
    for (let i = 1; i <= a; i++) p *= -(2 * i - 1) * s;
    let before = 0;
    for (let i = a + 1; i <= l; i++) [p, before] = [(c * (2 * i - 1) * p - (i + a - 1) * before) / (i - a), p];
    return scale * p;
  };
}

/** How far out a picture of state n, l has to reach: a little past where a classical electron would turn back. */
export const reach = (n, l) => 1.06 * (n * n + n * Math.sqrt(n * n - l * (l + 1))) + 2.2 * n;

const FINE = 2048;
const table = (f, a, b) => Float64Array.from({ length: FINE + 2 }, (_, i) => f(a + ((b - a) * i) / FINE));
const read = (t, x) => { const i = Math.min(FINE, Math.max(0, x)) | 0; return t[i] + (t[i + 1] - t[i]) * (x - i); };

/**
 * An electron in a mix of states. parts: [{ n, l, m, re, im }]. half: distance from the nucleus to each face of the box.
 * carrier: turns of phase round the axis to leave out, for states whose phase turns too fast for the grid to show.
 * build() is a generator that yields now and then, so the page can carry on drawing.
 */
export function createCloud(size = GRID) {
  const total = size ** 3;
  const re = new Float32Array(total);
  const im = new Float32Array(total);
  const cloud = { size, re, im, half: 1, live: new Uint32Array(0), waves: [], parts: [], moving: false };

  cloud.build = function* build(parts, half, carrier = 0) {
    const scale = 1 / Math.sqrt(parts.reduce((s, p) => s + p.re ** 2 + (p.im || 0) ** 2, 0));
    const step = (2 * half) / size;
    const at = Float64Array.from({ length: size }, (_, i) => (i + 0.5) * step - half);
    const loud = new Float32Array(total);
    const waves = [];
    for (const { n, l, m, re: pr, im: pi = 0 } of parts) {
      const rad = table(radial(n, l), 0, half * 1.001);
      const pol = table(polar(l, m), -1, 1);
      const wave = { e: energy(n), re: new Float32Array(total), im: new Float32Array(total) };
      const turns = m - carrier;
      const a = Math.abs(turns);
      for (let kz = 0, i = 0; kz < size; kz++) {
        for (let ky = 0; ky < size; ky++) {
          for (let kx = 0; kx < size; kx++, i++) {
            const [x, y, z] = [at[kx], at[ky], at[kz]];
            const flat = x * x + y * y;
            const r = Math.sqrt(flat + z * z);
            if (r > half) continue;
            const f = scale * read(rad, (r / half / 1.001) * FINE) * read(pol, (z / r + 1) * 0.5 * FINE);
            let [c, s] = [1, 0]; // e^(imφ), by repeated multiplication
            const rho = Math.sqrt(flat) || 1;
            const [ux, uy] = [x / rho, (turns < 0 ? -y : y) / rho];
            for (let j = 0; j < a; j++) { const t = c * ux - s * uy; s = c * uy + s * ux; c = t; }
            wave.re[i] = f * (c * pr - s * pi);
            wave.im[i] = f * (s * pr + c * pi);
            loud[i] += Math.abs(f) * (Math.abs(pr) + Math.abs(pi));
          }
        }
        if (kz % 8 === 7) yield;
      }
      waves.push(wave);
    }
    const most = loud.reduce((x, y) => Math.max(x, y), 0);
    const live = [];
    for (let i = 0; i < total; i++) if (loud[i] > 1e-4 * most) live.push(i);
    re.fill(0);
    im.fill(0);
    const mean = parts.reduce((s, p) => s + energy(p.n) * (p.re ** 2 + (p.im || 0) ** 2), 0) * scale * scale;
    Object.assign(cloud, { half, waves, parts, live: Uint32Array.from(live), moving: new Set(parts.map((p) => p.n)).size > 1, mean, cell: step ** 3 });
    cloud.at(0);
  };

  /** The state at time t. A shared turn of phase can't be seen, so the turn of the mean energy is left out. */
  cloud.at = (t, spin = 0) => {
    const { live, waves } = cloud;
    waves.forEach((w, k) => {
      const c = Math.cos((w.e - cloud.mean) * t + spin);
      const s = -Math.sin((w.e - cloud.mean) * t + spin);
      const [a, b] = [w.re, w.im];
      if (k === 0) {
        for (let j = 0; j < live.length; j++) { const i = live[j]; re[i] = a[i] * c - b[i] * s; im[i] = a[i] * s + b[i] * c; }
      } else {
        for (let j = 0; j < live.length; j++) { const i = live[j]; re[i] += a[i] * c - b[i] * s; im[i] += a[i] * s + b[i] * c; }
      }
    });
  };

  cloud.density = (i) => re[i] * re[i] + im[i] * im[i];

  /** The value of |ψ| whose surface holds this share of the electron, and the largest |ψ|. */
  cloud.surface = (share = 0.9) => {
    const { live, density } = cloud;
    let top = 0;
    let sum = 0;
    for (let j = 0; j < live.length; j++) { const d = density(live[j]); sum += d; if (d > top) top = d; }
    const bins = new Float64Array(512); // by powers of two, 16 bins each, from the densest down
    for (let j = 0; j < live.length; j++) { const d = density(live[j]); if (d > 0) bins[Math.min(511, (-16 * Math.log2(d / top)) | 0)] += d; }
    let got = 0;
    let b = 0;
    while (b < 511 && got < share * sum) { got += bins[b]; b += 1; }
    return { level: Math.sqrt(top * 2 ** (-b / 16)), top: Math.sqrt(top) };
  };

  /** Mean position. */
  cloud.centre = () => {
    const step = (2 * cloud.half) / size;
    const out = [0, 0, 0, 0];
    for (let j = 0; j < cloud.live.length; j++) {
      const i = cloud.live[j];
      const d = cloud.density(i) * cloud.cell;
      out[0] += d * (((i % size) + 0.5) * step - cloud.half);
      out[1] += d * (((((i / size) | 0) % size) + 0.5) * step - cloud.half);
      out[2] += d * ((((i / size / size) | 0) + 0.5) * step - cloud.half);
      out[3] += d;
    }
    return out; // x, y, z and the total chance
  };

  /** Returns a function that measures where the electron is, once for each call, as [x, y, z] from −1 to 1. */
  cloud.sampler = (rand) => {
    const { live } = cloud;
    const sums = cloud.sums && cloud.sums.length === live.length ? cloud.sums : new Float64Array(live.length);
    cloud.sums = sums;
    let sum = 0;
    for (let j = 0; j < live.length; j++) { sum += cloud.density(live[j]); sums[j] = sum; }
    return () => {
      const t = rand() * sum;
      let [lo, hi] = [0, live.length - 1];
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sums[mid] > t) hi = mid; else lo = mid + 1; }
      const i = live[lo];
      return [i % size, ((i / size) | 0) % size, (i / size / size) | 0].map((k) => (2 * (k + rand())) / size - 1);
    };
  };
  return cloud;
}

// ---------------------------------------------------------------- states worth seeing
const R = Math.SQRT1_2;
/** The real-valued pair of ±m states, with 2|m| lobes round the middle. */
export const petals = (n, l, m) => [{ n, l, m, re: (m % 2 ? -1 : 1) * R }, { n, l, m: -m, re: R }];

/** An electron that starts in one place on its orbit: many ring states, n around `middle`, all in step. */
export function planet(middle = 18, spread = 1.3) {
  return Array.from({ length: 11 }, (_, i) => middle - 5 + i).map((n) => ({
    n, l: n - 1, m: n - 1, re: Math.exp(-((n - middle) ** 2) / (4 * spread * spread)) * ((n - 1) % 2 ? -1 : 1),
  }));
}
/** Time for one lap of the orbit at level n, as Kepler would have it. */
export const lap = (n) => 2 * Math.PI * n ** 3;
