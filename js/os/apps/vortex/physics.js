// A superfluid in a box that wraps round, from the Gross–Pitaevskii equation: i ∂ψ/∂t = −½∇²ψ + (|ψ|² − 1)ψ.
// Lengths are in healing lengths, the width of a whirlpool's empty core. Far from any whirlpool |ψ|² = 1 and sound moves
// at speed 1. Each step does the spreading term and the crowding term in turn. Both keep the mass exactly, or nearly so,
// which is why the energy stays put for as long as anyone cares to watch.
export const GRID = 64;
export const CELL = 0.75; // healing lengths between grid points
export const STEP = 0.14;
export const EMPTY = 0.3; // density that marks the edge of a whirlpool's core

/** Take the staircase out of a loop of points: a few rounds of averaging with the neighbours, then every other point. */
function smooth(loop, box) {
  const n = loop.length;
  const slip = loop[0].map((v, k) => box * Math.round((loop[n - 1][k] - v) / box)); // for a thread that leaves the box and comes back
  let now = loop;
  for (let pass = 0; pass < 5; pass++) {
    now = now.map((p, i) => p.map((v, k) => ( // eslint-disable-line no-loop-func
      0.5 * v + 0.25 * (i ? now[i - 1][k] : now[n - 1][k] - slip[k]) + 0.25 * (i < n - 1 ? now[i + 1][k] : now[0][k] + slip[k])
    )));
  }
  const out = now.filter((_, i) => i % 2 === 0);
  out.through = slip.some((v) => v !== 0);
  out.length3 = now.reduce((s, p, i) => {
    const q = now[(i + 1) % n];
    return s + Math.hypot(...p.map((v, k) => q[k] + (i === n - 1 ? slip[k] : 0) - v));
  }, 0);
  return out;
}

export function createFluid(n = GRID, dx = CELL) {
  const total = n ** 3;
  const plane = n * n;
  const re = new Float32Array(total).fill(1);
  const im = new Float32Array(total);
  const kin = 0.5 / (dx * dx);

  /** out += dt · (−½∇²)f */
  function spread(out, f, dt) {
    const k = -kin * dt;
    for (let z = 0; z < n; z++) {
      const up = (z + 1 === n ? 1 - n : 1) * plane;
      const down = (z === 0 ? n - 1 : -1) * plane;
      for (let y = 0; y < n; y++) {
        const front = (y + 1 === n ? 1 - n : 1) * n;
        const back = (y === 0 ? n - 1 : -1) * n;
        const row = z * plane + y * n;
        let before = f[row + n - 1];
        let here = f[row];
        for (let i = row; i < row + n; i++) {
          const after = i + 1 === row + n ? f[row] : f[i + 1];
          out[i] += k * (before + after + f[i + front] + f[i + back] + f[i + up] + f[i + down] - 6 * here);
          before = here;
          here = after;
        }
      }
    }
  }
  /** Turn each value by the angle dt · (|ψ|² − 1), without changing its size. */
  function crowd(dt) {
    for (let i = 0; i < total; i++) {
      const r = re[i];
      const m = im[i];
      const a = 0.5 * dt * (r * r + m * m - 1);
      const s = 1 / (1 + a * a);
      const c = (1 - a * a) * s;
      const d = 2 * a * s;
      re[i] = c * r + d * m;
      im[i] = c * m - d * r;
    }
  }

  const fluid = {
    n, dx, re, im, time: 0,
    step() {
      spread(re, im, STEP);
      crowd(STEP / 2);
      spread(im, re, -STEP);
      crowd(STEP / 2);
      fluid.time += STEP;
    },

    /** Let the density settle round freshly made whirlpools: the same equation in imaginary time. */
    * settle(steps = 24, dt = 0.09) {
      const old = [new Float32Array(total), new Float32Array(total)];
      for (let s = 0; s < steps; s++) {
        [re, im].forEach((v, k) => { old[k].set(v); spread(v, old[k], -dt); });
        for (let i = 0; i < total; i++) {
          const f = 1 / (1 + dt * (re[i] * re[i] + im[i] * im[i] - 1));
          re[i] *= f;
          im[i] *= f;
        }
        yield;
      }
    },

    /**
     * Multiply the fluid by a pattern(x, y, z) → [re, im], with x, y, z measured from the middle of the box. This is a
     * generator that yields after every layer, so the page can carry on; the fluid changes only at the end.
     */
    * imprint(pattern) {
      const [a, b] = [new Float32Array(total), new Float32Array(total)];
      for (let z = 0, i = 0; z < n; z++) {
        for (let y = 0; y < n; y++) {
          for (let x = 0; x < n; x++, i++) [a[i], b[i]] = pattern((x + 0.5 - n / 2) * dx, (y + 0.5 - n / 2) * dx, (z + 0.5 - n / 2) * dx);
        }
        yield;
      }
      for (let i = 0; i < total; i++) {
        const r = re[i];
        re[i] = r * a[i] - im[i] * b[i];
        im[i] = r * b[i] + im[i] * a[i];
      }
    },

    clear() { re.fill(1); im.fill(0); fluid.time = 0; },
    density: (i) => re[i] * re[i] + im[i] * im[i],

    /** Total mass and energy for each grid point. The equation keeps both fixed. */
    totals() {
      let [mass, energy] = [0, 0];
      for (let i = 0; i < total; i++) {
        const x = i % n;
        const y = ((i / n) | 0) % n;
        const z = (i / plane) | 0;
        const near = [i - x + ((x + 1) % n), i + (y + 1 === n ? 1 - n : 1) * n, i + (z + 1 === n ? 1 - n : 1) * plane];
        const d = fluid.density(i);
        mass += d;
        energy += 0.5 * (d - 1) ** 2;
        near.forEach((j) => { energy += kin * ((re[j] - re[i]) ** 2 + (im[j] - im[i]) ** 2); });
      }
      return { mass: mass / total, energy: energy / total };
    },

    /**
     * Follow every whirlpool thread round its loop. A thread runs through a grid square when the phase turns once
     * round the square's edge. Returns loops of points, in healing lengths, unwrapped so that each loop is in one piece.
     */
    threads() {
      const faces = []; // [middle x, y, z] of each pierced square
      const cubes = new Map(); // grid cube → the pierced squares on its sides
      const turn = (a, b) => { // +1 or −1 when the phase passes zero on the way from a to b
        const up = im[b] > 0;
        if ((im[a] > 0) === up) return 0;
        const side = re[a] * im[b] - im[a] * re[b];
        return up ? Number(side > 0) : -Number(side < 0);
      };
      const join = (cube, face) => { if (cubes.has(cube)) cubes.get(cube).push(face); else cubes.set(cube, [face]); };
      const width = [1, n, plane];
      const step = (i, v, axis) => i + (v + 1 === n ? 1 - n : 1) * width[axis]; // the next grid point along an axis
      for (let i = 0; i < total; i++) {
        if (re[i] * re[i] + im[i] * im[i] > 0.8) continue;
        const p = [i % n, ((i / n) | 0) % n, (i / plane) | 0];
        for (let axis = 0; axis < 3; axis++) {
          const one = (axis + 1) % 3;
          const two = (axis + 2) % 3;
          const j = step(i, p[one], one);
          const side = step(i, p[two], two);
          const corner = step(j, p[two], two);
          if (!(turn(i, j) + turn(j, corner) + turn(corner, side) + turn(side, i))) continue;
          const middle = p.slice();
          middle[one] += 0.5;
          middle[two] += 0.5;
          middle.cubes = [i, i + (p[axis] === 0 ? n - 1 : -1) * width[axis]];
          faces.push(middle);
          middle.cubes.forEach((c) => join(c, faces.length - 1));
        }
      }
      const used = new Uint8Array(faces.length);
      const loops = [];
      faces.forEach((first, f0) => {
        if (used[f0]) return;
        const loop = [];
        let f = f0;
        let [, cube] = first.cubes;
        let spot = first;
        while (f !== undefined && !used[f]) {
          used[f] = 1;
          spot = faces[f].map((v, k) => v - n * Math.round((v - spot[k]) / n)); // eslint-disable-line no-loop-func
          loop.push(spot);
          f = cubes.get(cube).find((g) => !used[g]); // eslint-disable-line no-loop-func
          if (f !== undefined) cube = faces[f].cubes[0] === cube ? faces[f].cubes[1] : faces[f].cubes[0];
        }
        if (loop.length > 11) loops.push(smooth(loop.map((q) => q.map((v) => (v + 0.5 - n / 2) * dx)), n * dx));
      });
      return loops;
    },
  };
  return fluid;
}

// ---------------------------------------------------------------- whirlpools to start with
/**
 * Two complex numbers u and v that wrap all of space round a small sphere in four dimensions. u is zero on a circle of
 * radius `size`, v on the line through its middle, so a mix of their powers is zero along a knot. Everything flattens out
 * to u = 1, v = 0 at distance `reach`, so the pattern fits inside a box.
 */
function wrap(x, y, z, size, reach) {
  const r = Math.hypot(x, y, z) / reach;
  if (r >= 0.999) return [1, 0, 0, 0];
  const s = 1 / (size * (1 - r ** 6));
  const [a, b, c] = [x * s, y * s, z * s];
  const d = a * a + b * b + c * c;
  return [(d - 1) / (d + 1), (2 * c) / (d + 1), (2 * a) / (d + 1), (2 * b) / (d + 1)];
}
const times = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
const raise = (z, p) => { let out = [1, 0]; for (let i = 0; i < p; i++) out = times(out, z); return out; };
/** Keep the direction of a number and give it size 1, except close to zero. */
const even = ([a, b]) => { const s = 1 / Math.sqrt(a * a + b * b + 0.004); return [a * s, b * s]; };

/** Knots and links that lie on a doughnut: (2, 3) is the trefoil, (2, 5) has five lobes, (2, 2) is a pair of linked rings. */
export const knot = (p, q, size, reach) => (x, y, z) => {
  const [a, b, c, d] = wrap(x, y, z, size, reach);
  const [u, v] = [raise([a, b], p), raise([c, d], q)];
  return even([u[0] - v[0], u[1] - v[1]]);
};

/** A single ring at `at`, moving along `along`, a unit vector. */
export function ring({ at = [0, 0, 0], along = [0, 0, 1], size, reach, box = GRID * CELL }) {
  const helper = Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const e1 = cross(helper, along);
  const len = Math.hypot(...e1);
  const e2 = cross(along, e1);
  return (x, y, z) => {
    const d = [x - at[0], y - at[1], z - at[2]].map((v) => v - box * Math.round(v / box)); // the nearest copy
    const dot = (e) => d[0] * e[0] + d[1] * e[1] + d[2] * e[2];
    const [a, b] = wrap(dot(e1) / len, dot(e2) / len, dot(along), size, reach);
    return even([a, b]);
  };
}

/** Speed of a thin ring of this radius, from theory (Roberts and Grant, 1971). */
export const ringSpeed = (radius) => (Math.log(8 * Math.SQRT2 * radius) - 0.615) / (2 * radius);

// ---------------------------------------------------------------- is it still a knot?
/** Every place where one part of the loops passes over another, seen from above a slightly tilted table. */
function crossings(loops) {
  const [cx, sx, cy, sy] = [Math.cos(0.41), Math.sin(0.41), Math.cos(0.27), Math.sin(0.27)];
  const flat = loops.map((loop) => loop.map(([x, y, z]) => [x * cy + z * sy, y * cx - (z * cy - x * sy) * sx, y * sx + (z * cy - x * sy) * cx]));
  const sides = flat.flatMap((loop, l) => loop.map((p, i) => ({ l, i, p, q: loop[(i + 1) % loop.length], n: loop.length })));
  const list = [];
  sides.forEach((a, m) => {
    for (let k = m + 1; k < sides.length; k++) {
      const b = sides[k];
      const gap = Math.abs(a.i - b.i);
      if (a.l === b.l && (gap < 2 || gap === a.n - 1)) continue;
      const [rx, ry, qx, qy] = [a.q[0] - a.p[0], a.q[1] - a.p[1], b.q[0] - b.p[0], b.q[1] - b.p[1]];
      const d = rx * qy - ry * qx;
      if (Math.abs(d) < 1e-12) continue;
      const [ex, ey] = [b.p[0] - a.p[0], b.p[1] - a.p[1]];
      const [t, u] = [(ex * qy - ey * qx) / d, (ex * ry - ey * rx) / d];
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
      const above = a.p[2] + t * (a.q[2] - a.p[2]) > b.p[2] + u * (b.q[2] - b.p[2]);
      const [first, second] = [{ l: a.l, s: a.i + t }, { l: b.l, s: b.i + u }];
      list.push({ over: above ? first : second, under: above ? second : first, sign: (d > 0) === above ? 1 : -1 });
    }
  });
  return list;
}

/** Half the signed crossings between two loops: 0 if they can be pulled apart without touching, for simple shapes. */
export const linking = (a, b) => crossings([a, b]).reduce((s, c) => s + (c.over.l !== c.under.l ? c.sign : 0), 0) / 2;

/** The determinant of a knot, from how its arcs meet: 1 for a plain ring, 3 for a trefoil, 5 for the five-lobed knot. */
export function determinant(loop) {
  const list = crossings([loop]);
  if (list.length < 3) return 1;
  const cuts = list.map((c) => c.under.s).sort((a, b) => a - b); // an arc runs from one dip under to the next
  const arc = (s) => { const k = cuts.findIndex((c) => c >= s); return k < 0 ? 0 : k; };
  const n = list.length;
  const rows = list.map(({ over, under }) => {
    const row = new Array(n).fill(0);
    row[arc(over.s)] += 2;
    const k = cuts.indexOf(under.s);
    row[k] -= 1;
    row[(k + 1) % n] -= 1;
    return row.slice(0, n - 1);
  }).slice(0, n - 1);
  let det = 1;
  for (let c = 0; c < n - 1; c++) {
    let best = c;
    for (let r = c; r < n - 1; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[best][c])) best = r;
    if (Math.abs(rows[best][c]) < 1e-9) return 0;
    [rows[c], rows[best]] = [rows[best], rows[c]];
    det *= rows[c][c];
    for (let r = c + 1; r < n - 1; r++) {
      const f = rows[r][c] / rows[c][c];
      for (let k = c; k < n - 1; k++) rows[r][k] -= f * rows[c][k];
    }
  }
  return Math.round(Math.abs(det));
}

/** A tangle: smooth random waves added up, then set to size 1, so that threads run wherever the sum passes zero. */
export function tangle(rand, waves = 14, box = GRID * CELL) {
  const w = Array.from({ length: waves }, () => {
    const k = [0, 0, 0].map(() => (Math.floor(rand() * 5) - 2) * ((2 * Math.PI) / box));
    return [...k, 2 * Math.PI * rand()];
  });
  return (x, y, z) => {
    let [a, b] = [0, 0];
    for (let i = 0; i < waves; i++) {
      const p = w[i][0] * x + w[i][1] * y + w[i][2] * z + w[i][3];
      a += Math.cos(p);
      b += Math.sin(p);
    }
    return even([a, b]);
  };
}
