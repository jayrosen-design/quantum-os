// Pauli-sum Hamiltonians: exact time evolution and exact spectra for small systems.
import { State } from './sim.js';

/**
 * terms: [{ c: number, p: 'XIZ…' }] with p[k] acting on qubit k. Coefficients are real, so H is Hermitian.
 */
export class PauliSum {
  constructor(n, terms) {
    this.n = n;
    this.dim = 1 << n;
    this.terms = terms.map(({ c, p }) => {
      if (p.length !== n) throw new Error(`Pauli string ${p} needs length ${n}`);
      let flip = 0;
      let sign = 0;
      let ny = 0;
      [...p].forEach((ch, q) => {
        if (ch === 'X' || ch === 'Y') flip |= 1 << q;
        if (ch === 'Z' || ch === 'Y') sign |= 1 << q;
        if (ch === 'Y') ny += 1;
      });
      return { c, flip, sign, ny: ny % 4 };
    });
  }

  /** out = H·v for raw arrays. */
  apply(vr, vi, outR, outI) {
    outR.fill(0);
    outI.fill(0);
    for (const { c, flip, sign, ny } of this.terms) {
      for (let i = 0; i < this.dim; i++) {
        // P|i⟩ = i^ny · (−1)^{popcount(i & sign)} |i ^ flip⟩
        let b = i & sign;
        b ^= b >> 16; b ^= b >> 8; b ^= b >> 4; b ^= b >> 2; b ^= b >> 1;
        const s = b & 1 ? -c : c;
        const j = i ^ flip;
        const r = vr[i] * s;
        const m = vi[i] * s;
        if (ny === 0) { outR[j] += r; outI[j] += m; }
        else if (ny === 1) { outR[j] -= m; outI[j] += r; }
        else if (ny === 2) { outR[j] -= r; outI[j] -= m; }
        else { outR[j] += m; outI[j] -= r; }
      }
    }
  }

  expectation(state) {
    const r = new Float64Array(this.dim);
    const m = new Float64Array(this.dim);
    this.apply(state.re, state.im, r, m);
    let e = 0;
    for (let i = 0; i < this.dim; i++) e += state.re[i] * r[i] + state.im[i] * m[i];
    return e;
  }

  /** state ← exp(−iHt)·state by a Taylor series on short sub-steps (accurate to about 1e-12). */
  evolve(state, t) {
    const bound = this.terms.reduce((s, x) => s + Math.abs(x.c), 0);
    const steps = Math.max(1, Math.ceil(Math.abs(t) * bound));
    const dt = t / steps;
    let ar = new Float64Array(this.dim);
    let ai = new Float64Array(this.dim);
    let br = new Float64Array(this.dim);
    let bi = new Float64Array(this.dim);
    for (let s = 0; s < steps; s++) {
      ar.set(state.re);
      ai.set(state.im);
      for (let k = 1; k <= 18; k++) {
        this.apply(ar, ai, br, bi);
        const f = dt / k;
        for (let i = 0; i < this.dim; i++) { // term_k = (−i·dt/k)·H·term_{k−1}
          const r = br[i];
          br[i] = bi[i] * f;
          bi[i] = -r * f;
          state.re[i] += br[i];
          state.im[i] += bi[i];
        }
        [ar, br] = [br, ar];
        [ai, bi] = [bi, ai];
      }
    }
    return state;
  }

  /** Dense matrix { re, im, d }, row-major. */
  dense() {
    const d = this.dim;
    const re = new Float64Array(d * d);
    const im = new Float64Array(d * d);
    const v = new Float64Array(d);
    const z = new Float64Array(d);
    const r = new Float64Array(d);
    const m = new Float64Array(d);
    for (let j = 0; j < d; j++) {
      v.fill(0);
      v[j] = 1;
      this.apply(v, z, r, m);
      for (let i = 0; i < d; i++) { re[i * d + j] = r[i]; im[i * d + j] = m[i]; }
    }
    return { re, im, d };
  }

  /** Exact eigenvalues (ascending) and eigenstates. Practical up to about 7 qubits. */
  eig() { return eigh(this.dense()); }

  groundState() {
    const { values, vector } = this.eig();
    const s = new State(this.n);
    const g = vector(0);
    s.re.set(g.re);
    s.im.set(g.im);
    return { energy: values[0], state: s };
  }
}

/** Jacobi eigensolver for a real symmetric matrix (row-major, order d). */
export function eighReal(a0, d) {
  const a = Float64Array.from(a0);
  const v = new Float64Array(d * d);
  for (let i = 0; i < d; i++) v[i * d + i] = 1;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < d; p++) for (let q = p + 1; q < d; q++) off += a[p * d + q] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < d; p++) {
      for (let q = p + 1; q < d; q++) {
        const apq = a[p * d + q];
        if (Math.abs(apq) < 1e-15) continue;
        const th = (a[q * d + q] - a[p * d + p]) / (2 * apq);
        const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < d; k++) {
          const x = a[k * d + p];
          const y = a[k * d + q];
          a[k * d + p] = c * x - s * y;
          a[k * d + q] = s * x + c * y;
        }
        for (let k = 0; k < d; k++) {
          const x = a[p * d + k];
          const y = a[q * d + k];
          a[p * d + k] = c * x - s * y;
          a[q * d + k] = s * x + c * y;
          const vx = v[k * d + p];
          const vy = v[k * d + q];
          v[k * d + p] = c * vx - s * vy;
          v[k * d + q] = s * vx + c * vy;
        }
      }
    }
  }
  const order = Array.from({ length: d }, (_, i) => i).sort((i, j) => a[i * d + i] - a[j * d + j]);
  return { values: order.map((i) => a[i * d + i]), v, order };
}

/**
 * Eigen-decomposition of a Hermitian matrix { re, im, d }.
 * Real matrices are solved directly; complex ones through the 2d×2d real embedding [[A, −B], [B, A]].
 */
export function eigh({ re, im, d }) {
  if (!im.some((x) => Math.abs(x) > 1e-14)) {
    const { values, v, order } = eighReal(re, d);
    return {
      values,
      vector: (k) => ({
        re: Float64Array.from({ length: d }, (_, i) => v[i * d + order[k]]),
        im: new Float64Array(d),
      }),
    };
  }
  const D = 2 * d;
  const big = new Float64Array(D * D);
  for (let i = 0; i < d; i++) {
    for (let j = 0; j < d; j++) {
      big[i * D + j] = re[i * d + j];
      big[(i + d) * D + j + d] = re[i * d + j];
      big[i * D + j + d] = -im[i * d + j];
      big[(i + d) * D + j] = im[i * d + j];
    }
  }
  const { values, v, order } = eighReal(big, D);
  // Every eigenvalue appears twice; keep an orthonormal set by complex Gram–Schmidt.
  const kept = [];
  const vals = [];
  for (let k = 0; k < D && kept.length < d; k++) {
    const r = Float64Array.from({ length: d }, (_, i) => v[i * D + order[k]]);
    const m = Float64Array.from({ length: d }, (_, i) => v[(i + d) * D + order[k]]);
    for (const w of kept) {
      let pr = 0;
      let pi = 0;
      for (let i = 0; i < d; i++) {
        pr += w.re[i] * r[i] + w.im[i] * m[i];
        pi += w.re[i] * m[i] - w.im[i] * r[i];
      }
      for (let i = 0; i < d; i++) {
        r[i] -= pr * w.re[i] - pi * w.im[i];
        m[i] -= pr * w.im[i] + pi * w.re[i];
      }
    }
    const nrm = Math.hypot(...r, ...m);
    if (nrm > 1e-6) {
      for (let i = 0; i < d; i++) { r[i] /= nrm; m[i] /= nrm; }
      kept.push({ re: r, im: m });
      vals.push(values[k]);
    }
  }
  return { values: vals, vector: (k) => kept[k] };
}
