// A discrete time crystal, simulated exactly: a ring of qubits under the periodic circuit of Mi et al., Nature 601,
// 531 (2022), eq. (1). One period is
//   U = exp(−(i/2) Σ h_j Z_j) · exp(−(i/4) Σ φ_j Z_j Z_{j+1}) · exp(−(i/2) π g Σ X_j),   g = 1 − error.
// The kick acts first. The paper used an open chain of 20 qubits; here the chain is closed into a ring.
import { State, rng } from '../../../quantum/sim.js';

export const FIELD_SPREAD = Math.PI / 2;

/**
 * Couplings and fields of one sample. strength 1 is the paper's range, φ in [−1.5π, −0.5π]. Without disorder every
 * coupling takes the middle of that range and every field is the same.
 */
export function makeSample({ n, strength = 1, disorder = true, seed = 1 }) {
  const rand = rng(seed);
  const phi = [];
  const h = [];
  for (let j = 0; j < n; j++) {
    const a = rand() - 0.5;
    const b = 2 * rand() - 1;
    phi.push(-Math.PI * strength * (1 + (disorder ? a : 0)));
    h.push(FIELD_SPREAD * (disorder ? b : 0.3));
  }
  return { n, phi, h };
}

/** A random bit pattern with both values present. */
export function randomPattern(n, rand = Math.random) {
  const full = 2 ** n - 1;
  return 1 + Math.floor(rand() * (full - 1));
}

const phaseTable = ({ n, phi, h }) => {
  const dim = 1 << n;
  const c = new Float64Array(dim);
  const s = new Float64Array(dim);
  for (let i = 0; i < dim; i++) {
    let a = 0;
    for (let j = 0; j < n; j++) {
      const zj = 1 - 2 * ((i >> j) & 1);
      const zk = 1 - 2 * ((i >> ((j + 1) % n)) & 1);
      a -= (h[j] / 2) * zj + (phi[j] / 4) * zj * zk;
    }
    c[i] = Math.cos(a);
    s[i] = Math.sin(a);
  }
  return { c, s };
};

/** A ring of spins under the drive. step() runs one full period: kick, then couplings and fields. */
export class Ring {
  constructor(sample, { error = 0.05, pattern = 0 } = {}) {
    this.sample = sample;
    this.n = sample.n;
    this.error = error;
    this.phases = phaseTable(sample);
    this.restart(pattern);
  }

  restart(pattern) {
    this.state = new State(this.n).reset(pattern);
    this.pattern = pattern;
    this.t = 0;
    return this;
  }

  step() {
    const { state, n } = this;
    const { re, im, dim } = state;
    const half = (Math.PI * (1 - this.error)) / 2;
    const c = Math.cos(half);
    const s = Math.sin(half);
    for (let q = 0; q < n; q++) { // exp(−i·half·X), written out because this is the hot loop
      const bit = 1 << q;
      for (let base = 0; base < dim; base += bit << 1) {
        for (let i = base; i < base + bit; i++) {
          const j = i + bit;
          const ar = re[i];
          const ai = im[i];
          const br = re[j];
          const bi = im[j];
          re[i] = c * ar + s * bi;
          im[i] = c * ai - s * br;
          re[j] = c * br + s * ai;
          im[j] = c * bi - s * ar;
        }
      }
    }
    const p = this.phases;
    for (let i = 0; i < dim; i++) {
      const r = re[i];
      re[i] = r * p.c[i] - im[i] * p.s[i];
      im[i] = r * p.s[i] + im[i] * p.c[i];
    }
    this.t += 1;
    return this;
  }

  /** Flip one spin, whatever state it is in. */
  flip(q) {
    this.state.x(q);
    return this;
  }

  /** ⟨Z⟩ of every spin: +1 is |0⟩, −1 is |1⟩. */
  zs(out = new Float64Array(this.n)) {
    const { re, im, dim } = this.state;
    out.fill(0);
    for (let i = 0; i < dim; i++) {
      const p = re[i] * re[i] + im[i] * im[i];
      for (let q = 0; q < this.n; q++) out[q] += (i >> q) & 1 ? -p : p;
    }
    return out;
  }

  /** Bloch vector of every spin as a flat array x0, y0, z0, x1, … */
  blochs(out = new Float64Array(3 * this.n)) {
    const { re, im, dim } = this.state;
    out.fill(0);
    for (let q = 0; q < this.n; q++) {
      const bit = 1 << q;
      let x = 0;
      let y = 0;
      let z = 0;
      for (let base = 0; base < dim; base += bit << 1) {
        for (let i = base; i < base + bit; i++) {
          const j = i + bit;
          x += re[i] * re[j] + im[i] * im[j];
          y += re[i] * im[j] - im[i] * re[j];
          z += re[i] * re[i] + im[i] * im[i] - re[j] * re[j] - im[j] * im[j];
        }
      }
      out[3 * q] = 2 * x;
      out[3 * q + 1] = 2 * y;
      out[3 * q + 2] = z;
    }
    return out;
  }
}

/** Overlap of the current pattern with the starting one: 1 is identical, −1 is fully flipped, 0 is forgotten. */
export function autocorrelation(z, pattern) {
  let a = 0;
  for (let q = 0; q < z.length; q++) a += (pattern >> q) & 1 ? -z[q] : z[q];
  return a / z.length;
}

/** A(0), A(1), … A(periods) for one sample. */
export function correlatorSeries(sample, { error, pattern = 0, periods = 60 }) {
  const ring = new Ring(sample, { error, pattern });
  const z = ring.zs();
  const out = [autocorrelation(z, pattern)];
  for (let t = 0; t < periods; t++) out.push(autocorrelation(ring.step().zs(z), pattern));
  return out;
}

/**
 * ⟨Z(t)⟩ of a spin with no neighbours, starting in |0⟩: a fixed rotation repeated t times. Without a field this is
 * cos(π(1 − error)t).
 */
export function uncoupledZ(t, error, h = 0) {
  const a = (Math.PI * (1 - error)) / 2;
  const cosHalf = Math.cos(h / 2) * Math.cos(a);
  const sinHalf2 = 1 - cosHalf ** 2;
  const nz2 = sinHalf2 < 1e-15 ? 1 : (Math.sin(h / 2) * Math.cos(a)) ** 2 / sinHalf2;
  return nz2 + (1 - nz2) * Math.cos(2 * Math.acos(cosHalf) * t);
}

/**
 * Size of each frequency in a series, for frequencies from `from` to `to` in units of the drive frequency.
 * A signal that alternates ±1 for ever has height 1 at exactly one half. A Hann window keeps the skirts low.
 */
export function spectrum(series, { from = 0, to = 1, points = 201 } = {}) {
  const T = series.length;
  const win = series.map((_, t) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (t + 0.5)) / T));
  const total = win.reduce((a, b) => a + b, 0);
  const height = (f) => {
    let r = 0;
    let m = 0;
    for (let t = 0; t < T; t++) {
      r += series[t] * win[t] * Math.cos(2 * Math.PI * f * t);
      m -= series[t] * win[t] * Math.sin(2 * Math.PI * f * t);
    }
    return Math.hypot(r, m) / total;
  };
  return Array.from({ length: points }, (_, k) => {
    const f = from + ((to - from) * k) / Math.max(1, points - 1);
    return [f, height(f)];
  });
}

/** Height of the spectrum at exactly half the drive frequency. */
export const lockedPeak = (series) => spectrum(series, { from: 0.5, points: 1 })[0][1];
