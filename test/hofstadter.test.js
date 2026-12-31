import test from 'node:test';
import assert from 'node:assert/strict';
import { bands, butterfly, fractions, label } from '../js/os/apps/hofstadter/physics.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const run = (steps) => { let s = steps.next(); while (!s.done) s = steps.next(); return s.value; };

test('bands at one half and one third match the formulas', () => {
  const half = bands(1, 2).flat();
  [-2 * Math.SQRT2, 0, 0, 2 * Math.SQRT2].forEach((v, i) => near(half[i], v, 1e-9, 'flux 1/2'));
  const r = Math.sqrt(3);
  [-1 - r, -2, 1 - r, r - 1, 2, 1 + r].forEach((v, i) => near(bands(1, 3).flat()[i], v, 1e-9, 'flux 1/3')); // roots of E³ − 6E = ±4
});

test('band edges solve the characteristic equation at larger denominators', () => {
  const [p, q] = [7, 19];
  const trace = (E, shift) => { // of the product of transfer matrices
    let m = [1, 0, 0, 1];
    for (let j = 0; j < q; j++) {
      const v = E - 2 * Math.cos((2 * Math.PI * p * j) / q + shift);
      m = [v * m[0] - m[2], v * m[1] - m[3], m[0], m[1]];
    }
    return m[0] + m[3];
  };
  bands(p, q).flat().forEach((E) => {
    const miss = Math.min(Math.abs(trace(E, 0) - 2), Math.abs(trace(E, Math.PI / q) + 2));
    near(miss, 0, 1e-5, `edge at ${E}`);
  });
});

test('the bands together shrink as 9.33 / q, as Thouless found', () => {
  const limit = (32 * 0.915965594) / Math.PI; // Catalan’s constant
  const total = (p, q) => q * bands(p, q).reduce((s, [a, b]) => s + b - a, 0);
  near(total(34, 89), limit, 0.01, '34/89'); // ratios of neighbouring Fibonacci numbers get there fast
  assert.ok(total(1, 21) < total(1, 41) && total(1, 41) < total(1, 81) && total(1, 81) < limit, '1/q creeps up from below');
});

test('gap labels are the known ones, and each filled share lies on a straight line in the flux', () => {
  assert.deepEqual(label(1, 1, 3), { t: 1, s: 0 });
  assert.deepEqual(label(2, 1, 3), { t: -1, s: 1 });
  assert.deepEqual(label(1, 2, 5), { t: -2, s: 1 });
  assert.deepEqual(label(2, 2, 5), { t: 1, s: 0 });
  const { columns, gaps } = run(butterfly(30));
  gaps.forEach((g) => g.runs.flat().forEach(({ i }) => {
    const { q, flux } = columns[i];
    near((((g.t * flux + g.s) * q) % 1 + 1.5) % 1, 0.5, 1e-9, 'a whole number of filled bands');
  }));
});

test('panes with the same label join up smoothly from one flux to the next', () => {
  const { gaps } = run(butterfly(30));
  let checked = 0;
  gaps.filter((g) => Math.abs(g.t) <= 4).forEach((g) => g.runs.forEach((spots) => spots.slice(1).forEach((b, k) => {
    const a = spots[k];
    const most = 9 * Math.sqrt(b.flux - a.flux); // energies can move no faster than this between two fluxes
    assert.ok(Math.abs(a.lo - b.lo) < most && Math.abs(a.hi - b.hi) < most && a.lo < b.hi && b.lo < a.hi, `t=${g.t} between ${a.flux} and ${b.flux}`);
    checked += 1;
  })));
  assert.ok(checked > 600, `${checked} joins checked`);
});

test('the picture is symmetric and lists every fraction once', () => {
  assert.equal(fractions(5).map((f) => `${f.p}/${f.q}`).join(' '), '0/1 1/5 1/4 1/3 2/5 1/2 3/5 2/3 3/4 4/5 1/1');
  const b = bands(3, 11);
  b.forEach(([lo], r) => near(lo, -b[10 - r][1], 1e-9, 'up and down'));
  bands(8, 11).forEach(([lo], r) => near(lo, b[r][0], 1e-9, 'left and right'));
});
