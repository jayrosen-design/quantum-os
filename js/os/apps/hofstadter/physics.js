// Electrons on a square grid of atoms in a magnetic field: the energies they can have, and the gaps between them.
// φ is the magnetic flux through one square, counted in quanta of flux. When φ = p/q the allowed energies fall into q
// bands (Harper 1955, Hofstadter 1976). Energies are in units of the strength of a hop between neighbouring atoms.

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** Every fraction from 0 to 1 whose denominator is at most `most`, in order. */
export function fractions(most) {
  const out = [];
  for (let q = 1; q <= most; q++) for (let p = 0; p <= q; p++) if (gcd(p, q) === 1) out.push({ p, q, flux: p / q });
  return out.sort((a, b) => a.flux - b.flux);
}

/** Eigenvalues of a small symmetric matrix (rows of numbers, overwritten), in order: reduce to three diagonals, then QL. */
function eigenvalues(a) {
  const n = a.length;
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  for (let i = n - 1; i > 0; i--) {
    let h = 0;
    for (let k = 0; k < i; k++) h += a[i][k] * a[i][k];
    if (i < 2 || h - a[i][i - 1] ** 2 < 1e-300) { e[i] = a[i][i - 1]; continue; }
    const f = a[i][i - 1];
    const g = f >= 0 ? -Math.sqrt(h) : Math.sqrt(h);
    e[i] = g;
    h -= f * g;
    a[i][i - 1] = f - g;
    let sum = 0;
    for (let j = 0; j < i; j++) {
      let s = 0;
      for (let k = 0; k <= j; k++) s += a[j][k] * a[i][k];
      for (let k = j + 1; k < i; k++) s += a[k][j] * a[i][k];
      e[j] = s / h;
      sum += e[j] * a[i][j];
    }
    const hh = sum / (h + h);
    for (let j = 0; j < i; j++) {
      const v = a[i][j];
      e[j] -= hh * v;
      for (let k = 0; k <= j; k++) a[j][k] -= v * e[k] + e[j] * a[i][k];
    }
  }
  for (let i = 0; i < n; i++) d[i] = a[i][i];
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  for (let l = 0; l < n; l++) {
    for (let tries = 0; tries < 60; tries++) {
      let m = l;
      while (m < n - 1 && Math.abs(e[m]) > 1e-15 * (Math.abs(d[m]) + Math.abs(d[m + 1]) + 1e-3)) m++;
      if (m === l) break;
      let g = (d[l + 1] - d[l]) / (2 * e[l]);
      let r = Math.hypot(g, 1);
      g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
      let [s, c, p] = [1, 1, 0];
      for (let i = m - 1; i >= l; i--) {
        const f = s * e[i];
        const b = c * e[i];
        r = Math.hypot(f, g);
        e[i + 1] = r;
        if (r === 0) { d[i + 1] -= p; e[m] = 0; break; }
        s = f / r;
        c = g / r;
        g = d[i + 1] - p;
        r = (d[i] - g) * s + 2 * c * b;
        p = s * r;
        d[i + 1] = g + p;
        g = c * r - b;
      }
      if (r === 0) continue;
      d[l] -= p;
      e[l] = g;
      e[m] = 0;
    }
  }
  return d.sort();
}

/**
 * The q bands at flux p/q, as [lowest, highest] energies. The band edges all sit at two special momenta (Chambers 1965),
 * so two small matrices give every edge exactly.
 */
export function bands(p, q) {
  if (q === 1) return [[-4, 4]];
  const at = (sign) => {
    const shift = sign > 0 ? 0 : Math.PI / q;
    const rows = Array.from({ length: q }, () => new Float64Array(q));
    for (let j = 0; j < q; j++) {
      rows[j][j] = 2 * Math.cos((2 * Math.PI * p * j) / q + shift);
      const next = (j + 1) % q;
      const hop = next === 0 ? sign : 1;
      rows[j][next] += hop;
      rows[next][j] += hop;
    }
    return eigenvalues(rows);
  };
  const [one, two] = [at(1), at(-1)];
  return Array.from(one, (v, i) => [Math.min(v, two[i]), Math.max(v, two[i])]);
}

/**
 * The whole number that belongs to the gap above r filled bands: the t in r = t·p + s·q with t as small as it can be.
 * It is the Hall conductance in units of e²/h (Thouless, Kohmoto, Nightingale and den Nijs, 1982).
 */
export function label(r, p, q) {
  for (let t = 0; t <= q / 2; t++) {
    for (const v of [t, -t]) if ((((r - v * p) % q) + q) % q === 0) return { t: v, s: Math.round((r - v * p) / q) };
  }
  return null;
}

const known = new Map(); // bands worked out so far, so that adding detail costs only the new fluxes
/**
 * The butterfly up to a largest denominator. Yields as it goes; returns { columns, gaps }.
 * columns: for each flux, its bands. gaps: for each (t, s), the runs of neighbouring fluxes where that gap is open.
 */
export function* butterfly(most, narrowest = 0.004) {
  const columns = fractions(most);
  for (const c of columns.filter((f) => f.p * 2 <= f.q)) {
    const key = `${c.p}/${c.q}`;
    if (!known.has(key)) { known.set(key, bands(c.p, c.q)); yield; }
    c.bands = known.get(key);
  }
  columns.forEach((c, i) => { if (!c.bands) c.bands = columns[columns.length - 1 - i].bands; }); // the same at φ and 1 − φ
  const open = new Map();
  columns.forEach((c, i) => {
    for (let r = 1; r < c.q; r++) {
      const [lo, hi] = [c.bands[r - 1][1], c.bands[r][0]];
      if (hi - lo < narrowest) continue;
      const { t, s } = label(r, c.p, c.q);
      const key = `${t},${s}`;
      if (!open.has(key)) open.set(key, { t, s, runs: [] });
      const { runs } = open.get(key);
      const last = runs[runs.length - 1];
      const spot = { i, flux: c.flux, lo, hi };
      if (last && last[last.length - 1].i === i - 1) last.push(spot);
      else runs.push([spot]);
    }
  });
  const gaps = [...open.values()].map((g) => ({ ...g, runs: g.runs.filter((run) => run.length > 1) })).filter((g) => g.runs.length && Math.abs(g.t) <= most / 2);
  return { columns, gaps };
}
