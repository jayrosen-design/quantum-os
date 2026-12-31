// Wave Tank physics: one quantum particle in a flat tank, i ∂ψ/∂t = −½∇²ψ + Vψ, on a grid of n × n points.
// Each step is the split-operator method a quantum computer would use: Fourier transform, phases, transform back, phases.
// Lengths are in units of 1/256 of the tank, whatever n is. Mass and ħ are 1.
import { clamp } from '../../../core/util.js';

export const SIZE = 256;
export const WALL = 1.6; // height of a solid wall; the waves here have energies of about 0.2 to 0.4
const STEP = 0.8; // time step

/**
 * Fourier transforms down every column of an n × n grid at once, in place, four points at a time. Frequencies come out
 * in bit-reversed order, which saves a shuffle; `frequency` says which one sits in each row.
 */
export function createFourier(n) {
  const cos = Float32Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * i) / n));
  const sin = Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * i) / n));
  const bits = Math.log2(n);
  const frequency = Int16Array.from({ length: n }, (_, i) => {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    return r < n / 2 ? r : r - n;
  });

  function pairs(re, im) { // the last factor of two, when n is not a power of four
    for (let row = 0; row < n; row += 2) {
      for (let a = row * n; a < (row + 1) * n; a++) {
        const [r, i] = [re[a] - re[a + n], im[a] - im[a + n]];
        re[a] += re[a + n];
        im[a] += im[a + n];
        re[a + n] = r;
        im[a + n] = i;
      }
    }
  }

  function forward(re, im) {
    let len = n;
    for (; len >= 4; len >>= 2) {
      const q = len >> 2;
      const Q = q * n;
      for (let j = 0; j < q; j++) {
        const t = (j * n) / len;
        const [c1, s1, c2, s2, c3, s3] = [cos[t], sin[t], cos[2 * t], sin[2 * t], cos[(3 * t) % n], sin[(3 * t) % n]];
        for (let row = j; row < n; row += len) {
          for (let a = row * n, end = a + n; a < end; a++) {
            const b = a + Q;
            const c = b + Q;
            const d = c + Q;
            const r0 = re[a] + re[c];
            const i0 = im[a] + im[c];
            const r1 = re[a] - re[c];
            const i1 = im[a] - im[c];
            const r2 = re[b] + re[d];
            const i2 = im[b] + im[d];
            const r3 = re[b] - re[d];
            const i3 = im[b] - im[d];
            re[a] = r0 + r2;
            im[a] = i0 + i2;
            re[b] = (r0 - r2) * c2 + (i0 - i2) * s2;
            im[b] = (i0 - i2) * c2 - (r0 - r2) * s2;
            re[c] = (r1 + i3) * c1 + (i1 - r3) * s1;
            im[c] = (i1 - r3) * c1 - (r1 + i3) * s1;
            re[d] = (r1 - i3) * c3 + (i1 + r3) * s3;
            im[d] = (i1 + r3) * c3 - (r1 - i3) * s3;
          }
        }
      }
    }
    if (len === 2) pairs(re, im);
  }

  /** Undoes forward, apart from a factor n. */
  function inverse(re, im) {
    let len = 4;
    if (bits % 2) { pairs(re, im); len = 8; }
    for (; len <= n; len <<= 2) {
      const q = len >> 2;
      const Q = q * n;
      for (let j = 0; j < q; j++) {
        const t = (j * n) / len;
        const [c1, s1, c2, s2, c3, s3] = [cos[t], sin[t], cos[2 * t], sin[2 * t], cos[(3 * t) % n], sin[(3 * t) % n]];
        for (let row = j; row < n; row += len) {
          for (let a = row * n, end = a + n; a < end; a++) {
            const b = a + Q;
            const c = b + Q;
            const d = c + Q;
            const br = re[b] * c2 - im[b] * s2;
            const bi = im[b] * c2 + re[b] * s2;
            const cr = re[c] * c1 - im[c] * s1;
            const ci = im[c] * c1 + re[c] * s1;
            const dr = re[d] * c3 - im[d] * s3;
            const di = im[d] * c3 + re[d] * s3;
            const r0 = re[a] + br;
            const i0 = im[a] + bi;
            const r1 = re[a] - br;
            const i1 = im[a] - bi;
            const r2 = cr + dr;
            const i2 = ci + di;
            const r3 = cr - dr;
            const i3 = ci - di;
            re[a] = r0 + r2;
            im[a] = i0 + i2;
            re[c] = r0 - r2;
            im[c] = i0 - i2;
            re[b] = r1 - i3;
            im[b] = i1 + r3;
            re[d] = r1 + i3;
            im[d] = i1 - r3;
          }
        }
      }
    }
  }
  return { forward, inverse, frequency };
}

/** Swap rows and columns, in small tiles so that memory stays close by. */
function flip(v, n) {
  for (let tj = 0; tj < n; tj += 16) {
    for (let ti = tj; ti < n; ti += 16) {
      for (let j = tj; j < tj + 16; j++) {
        for (let i = ti === tj ? j + 1 : ti; i < ti + 16; i++) {
          const x = v[j * n + i];
          v[j * n + i] = v[i * n + j];
          v[i * n + j] = x;
        }
      }
    }
  }
}

/** How much of a grid point a shape covers, 0 to 1. Shapes: { box: [x, y, w, h] } from its centre, or { post: [x, y, r] }. */
function cover({ post, box }, x, y, dx) {
  if (post) return clamp(0.5 + (post[2] - Math.hypot(x - post[0], y - post[1])) / dx);
  return clamp(0.5 + (box[2] / 2 - Math.abs(x - box[0])) / dx) * clamp(0.5 + (box[3] / 2 - Math.abs(y - box[1])) / dx);
}

const SCREEN = 20; // depth of the absorbing band that stands for a detector

export function createTank(n = SIZE) {
  const dx = SIZE / n;
  const total = n * n;
  const re = new Float32Array(total);
  const im = new Float32Array(total);
  const height = new Float32Array(total);
  const vr = new Float32Array(total).fill(1);
  const vi = new Float32Array(total);
  const keep = new Float32Array(total).fill(1);
  const { forward, inverse, frequency } = createFourier(n);
  const kr = new Float32Array(n);
  const ki = new Float32Array(n);
  frequency.forEach((f, i) => {
    const k = (2 * Math.PI * f) / SIZE;
    kr[i] = Math.cos(0.5 * k * k * STEP) / n;
    ki[i] = -Math.sin(0.5 * k * k * STEP) / n;
  });
  function raise(k, v) {
    height[k] = v;
    vr[k] = Math.cos(v * STEP);
    vi[k] = -Math.sin(v * STEP);
  }
  const tank = {
    n, dx, re, im, height, time: 0,
    hits: new Float64Array(n), // chance collected so far by each row of the right-hand screen
    lost: 0, // chance absorbed by the other edges

    /** Set the walls. smooth(x, y) adds a gentle landscape. open: edges soak up the wave instead of letting it wrap round. */
    build({ shapes = [], smooth = null, open = true }) {
      for (let k = 0; k < total; k++) {
        const x = ((k % n) + 0.5) * dx;
        const y = (((k / n) | 0) + 0.5) * dx;
        const depth = Math.max(0, 1 - Math.min(x, SIZE - x, y, SIZE - y) / SCREEN);
        keep[k] = open ? Math.exp(-0.16 * STEP * depth * depth) : 1;
        raise(k, smooth ? smooth(x, y) : 0);
      }
      shapes.forEach(tank.add);
    },

    /** Put one more wall in. Where walls overlap, the higher one counts. */
    add(shape) {
      const [cx, cy, w, h] = shape.box || [shape.post[0], shape.post[1], 2 * shape.post[2], 2 * shape.post[2]];
      const index = (v) => Math.round(clamp(v / dx, 0, n));
      for (let j = index(cy - h / 2 - dx); j < index(cy + h / 2 + dx); j++) {
        for (let i = index(cx - w / 2 - dx); i < index(cx + w / 2 + dx); i++) {
          const v = cover(shape, (i + 0.5) * dx, (j + 0.5) * dx, dx) * (shape.v ?? WALL);
          if (v > height[j * n + i]) raise(j * n + i, v);
        }
      }
    },

    clear() {
      re.fill(0);
      im.fill(0);
      tank.hits.fill(0);
      tank.lost = 0;
      tank.time = 0;
    },

    /** Set the wave to shape(x, y) → [re, im], scaled so the chances add up to 1. */
    launch(shape) {
      tank.clear();
      for (let k = 0; k < total; k++) [re[k], im[k]] = shape(((k % n) + 0.5) * dx, (Math.floor(k / n) + 0.5) * dx);
      tank.rescale();
    },

    norm() {
      let sum = 0;
      for (let k = 0; k < total; k++) sum += re[k] * re[k] + im[k] * im[k];
      return sum;
    },

    rescale() {
      const f = 1 / Math.sqrt(tank.norm());
      for (let k = 0; k < total; k++) { re[k] *= f; im[k] *= f; }
    },

    step() {
      for (let axis = 0; axis < 2; axis++) { // the motion along y, then along x
        forward(re, im);
        for (let i = 0; i < n; i++) {
          const c = kr[i];
          const s = ki[i];
          for (let a = i * n; a < (i + 1) * n; a++) {
            const r = re[a];
            re[a] = r * c - im[a] * s;
            im[a] = r * s + im[a] * c;
          }
        }
        inverse(re, im);
        flip(re, n);
        flip(im, n);
      }
      for (let k = 0; k < total; k++) {
        const r = re[k] * vr[k] - im[k] * vi[k];
        const m = re[k] * vi[k] + im[k] * vr[k];
        re[k] = r * keep[k];
        im[k] = m * keep[k];
        if (keep[k] < 1) {
          const gone = (r * r + m * m) * (1 - keep[k] * keep[k]);
          if (k % n > n - 1 - SCREEN / dx) tank.hits[(k / n) | 0] += gone; else tank.lost += gone;
        }
      }
      tank.time += STEP;
    },

    /** Chance of being found where test(x, y) holds. */
    chance(test) {
      let sum = 0;
      for (let k = 0; k < total; k++) if (test(((k % n) + 0.5) * dx, (((k / n) | 0) + 0.5) * dx)) sum += re[k] * re[k] + im[k] * im[k];
      return sum;
    },

    /** Look for the particle with a blurry detector: pick a place with the right odds, then keep only the wave near it. */
    look(rand, blur = 5) {
      let left = rand() * tank.norm();
      let k = 0;
      while (k < total - 1 && left > 0) { left -= re[k] * re[k] + im[k] * im[k]; k += left > 0 ? 1 : 0; }
      const x = ((k % n) + 0.5) * dx;
      const y = (((k / n) | 0) + 0.5) * dx;
      for (let i = 0; i < total; i++) {
        const u = ((i % n) + 0.5) * dx - x;
        const w = (((i / n) | 0) + 0.5) * dx - y;
        const f = Math.exp(-(u * u + w * w) / (4 * blur * blur));
        re[i] *= f;
        im[i] *= f;
      }
      tank.rescale();
      return { x, y };
    },
  };
  return tank;
}

// ---------------------------------------------------------------- waves to launch

/** A packet centred on (x, y), moving with momentum (p, q), sx by sy wide. */
export const packet = ({ x, y, p = 0, q = 0, sx, sy = sx }) => (u, v) => {
  const a = Math.exp(-((u - x) ** 2) / (4 * sx * sx) - ((v - y) ** 2) / (4 * sy * sy));
  const f = p * (u - x) + q * (v - y);
  return [a * Math.cos(f), a * Math.sin(f)];
};

/** Bessel function J₀, by its integral. */
export function bessel0(x) {
  let sum = 0;
  for (let i = 0; i < 32; i++) sum += Math.cos(x * Math.sin(((i + 0.5) * Math.PI) / 32));
  return sum / 32;
}

/** A ring that leaves (x, y) in every direction at once with speed p. */
export const ring = ({ x, y, p, s }) => (u, v) => {
  const r = Math.hypot(u - x, v - y);
  return [r > 7 * s ? 0 : bessel0(p * r) * Math.exp(-(r * r) / (4 * s * s)), 0];
};

// ---------------------------------------------------------------- the tanks
const wallBox = (x, y, w, h, v) => ({ box: [x, y, w, h], v });
const post = (x, y, r, v) => ({ post: [x, y, r], v });
const FULL = 2 * SIZE; // long enough to run out of the tank

export function slits({ gap = 40, width = 8 } = {}) {
  const [mid, x, thick] = [SIZE / 2, 96, 6];
  const [a, b] = [gap / 2 - width / 2, gap / 2 + width / 2];
  return [
    wallBox(x, mid, thick, 2 * a), wallBox(x, mid - b - FULL / 2, thick, FULL), wallBox(x, mid + b + FULL / 2, thick, FULL),
  ];
}

export function crystal({ pitch = 21, r = 4.2 } = {}) {
  const list = [];
  const dy = pitch * Math.sqrt(3) / 2;
  for (let j = -6; j <= 6; j++) {
    for (let i = 0; i < 5; i++) {
      const y = SIZE / 2 + j * pitch;
      const shift = i % 2 ? pitch / 2 : 0;
      if (y + shift > 14 && y + shift < SIZE - 14) list.push(post(98 + i * dy, y + shift, r));
    }
  }
  return list;
}

/** Posts round an ellipse with half-axes a and b, like the ring of atoms in the quantum mirage experiment. */
export const CORRAL = { a: 106, b: 82, posts: 60 };
export const focus = Math.sqrt(CORRAL.a ** 2 - CORRAL.b ** 2);
export function corral({ a, b, posts } = CORRAL) {
  const points = [];
  const fine = 4000;
  let along = 0;
  const lengths = Array.from({ length: fine }, (_, i) => {
    const t = (i / fine) * 2 * Math.PI;
    const from = along;
    along += Math.hypot(a * Math.sin(t), b * Math.cos(t)) * ((2 * Math.PI) / fine);
    return from;
  });
  for (let i = 0; i < posts; i++) { // evenly spaced along the edge
    const t = (lengths.findIndex((l) => l >= (i / posts) * along) / fine) * 2 * Math.PI;
    points.push(post(SIZE / 2 + a * Math.cos(t), SIZE / 2 + b * Math.sin(t), 4.6));
  }
  return points;
}

/** A stadium: straight sides with half-circle ends. A ball bouncing in one is chaotic. */
export function stadium({ half = 44, r = 68, posts = 74 } = {}) {
  const around = 4 * half + 2 * Math.PI * r;
  return Array.from({ length: posts }, (_, i) => {
    let s = (i / posts) * around;
    const mid = SIZE / 2;
    if (s < 2 * half) return post(mid - half + s, mid - r, 4.6);
    s -= 2 * half;
    if (s < Math.PI * r) return post(mid + half + r * Math.sin(s / r), mid - r * Math.cos(s / r), 4.6);
    s -= Math.PI * r;
    if (s < 2 * half) return post(mid + half - s, mid + r, 4.6);
    s -= 2 * half;
    return post(mid - half - r * Math.sin(s / r), mid + r * Math.cos(s / r), 4.6);
  });
}

/** A gentle random landscape, like the one electrons cross in a real chip. Returns smooth(x, y). */
export function landscape(rand, { bumps = 260, size = 9, height = 0.05 } = {}) {
  const list = Array.from({ length: bumps }, () => [44 + rand() * 200, rand() * SIZE, rand() < 0.5 ? -height : height]);
  return (x, y) => {
    let v = 0;
    for (let i = 0; i < bumps; i++) {
      const d = ((x - list[i][0]) ** 2 + (y - list[i][1]) ** 2) / (2 * size * size);
      if (d < 9) v += list[i][2] * Math.exp(-d);
    }
    return v;
  };
}

/** Textbook chance of passing a wall of height v and width w at momentum k. */
export function passChance(k, v, w) {
  const e = 0.5 * k * k;
  const q = Math.sqrt(2 * Math.abs(v - e));
  const s = e < v ? Math.sinh(q * w) : Math.sin(q * w);
  return 1 / (1 + (v * v * s * s) / (4 * e * Math.abs(v - e)));
}

/** Pick places on the screen with the odds the wave left behind. Returns a function giving heights from 0 to SIZE. */
export function screenPicker(hits, rand) {
  const sums = [];
  hits.reduce((a, h, i) => { sums[i] = a + h; return sums[i]; }, 0);
  const total = sums[sums.length - 1];
  return () => {
    const t = rand() * total;
    let [lo, hi] = [0, sums.length - 1];
    while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] > t) hi = m; else lo = m + 1; }
    return ((lo + rand()) * SIZE) / hits.length;
  };
}
