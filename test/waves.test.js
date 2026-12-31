import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../js/quantum/sim.js';
import {
  bessel0, corral, createFourier, createTank, focus, packet, passChance, ring, screenPicker, slits, SIZE,
} from '../js/os/apps/waves/physics.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

/** Mean and spread of the wave along x or y. */
function shape(tank, axis) {
  let [m0, m1, m2] = [0, 0, 0];
  for (let k = 0; k < tank.re.length; k++) {
    const p = tank.re[k] ** 2 + tank.im[k] ** 2;
    const x = ((axis === 'x' ? k % tank.n : Math.floor(k / tank.n)) + 0.5) * tank.dx;
    m0 += p; m1 += p * x; m2 += p * x * x;
  }
  return { mean: m1 / m0, spread: Math.sqrt(m2 / m0 - (m1 / m0) ** 2) };
}

test('the fast Fourier transform agrees with the sum that defines it', () => {
  for (const n of [16, 32]) {
    const { forward, inverse, frequency } = createFourier(n);
    const rand = rng(3);
    const re = Float32Array.from({ length: n * n }, () => rand() - 0.5);
    const im = Float32Array.from({ length: n * n }, () => rand() - 0.5);
    const [a, b] = [re.slice(), im.slice()];
    forward(re, im);
    for (const col of [0, 5]) {
      for (let i = 0; i < n; i++) {
        let [sr, si] = [0, 0];
        for (let x = 0; x < n; x++) {
          const t = (-2 * Math.PI * frequency[i] * x) / n;
          sr += a[x * n + col] * Math.cos(t) - b[x * n + col] * Math.sin(t);
          si += a[x * n + col] * Math.sin(t) + b[x * n + col] * Math.cos(t);
        }
        near(re[i * n + col], sr, 1e-5, 'real part');
        near(im[i * n + col], si, 1e-5, 'imaginary part');
      }
    }
    inverse(re, im);
    for (let k = 0; k < n * n; k += 7) near(re[k] / n, a[k], 1e-6, 'and back');
  }
});

test('a free packet moves at its momentum and spreads as the textbook says', () => {
  const tank = createTank(128);
  tank.build({ open: false });
  tank.launch(packet({ x: 70, y: 128, p: 0.5, sx: 8, sy: 11 }));
  for (let i = 0; i < 200; i++) tank.step();
  const t = tank.time;
  const x = shape(tank, 'x');
  const y = shape(tank, 'y');
  near(x.mean, 70 + 0.5 * t, 0.1, 'centre');
  near(x.spread, 8 * Math.sqrt(1 + (t / (2 * 8 * 8)) ** 2), 0.05, 'spread along x');
  near(y.spread, 11 * Math.sqrt(1 + (t / (2 * 11 * 11)) ** 2), 0.05, 'spread along y');
  near(tank.norm(), 1, 1e-4, 'total chance');
});

test('a packet in a bowl comes back unchanged after one swing', () => {
  const tank = createTank(128);
  const w = 0.02;
  tank.build({ open: false, smooth: (x, y) => 0.5 * w * w * ((x - 128) ** 2 + (y - 128) ** 2) });
  tank.launch(packet({ x: 90, y: 128, sx: Math.sqrt(1 / (2 * w)) }));
  const [re, im] = [tank.re.slice(), tank.im.slice()];
  for (let i = 0; i < Math.round((2 * Math.PI) / w / 0.8); i++) tank.step();
  let [sr, si] = [0, 0];
  for (let k = 0; k < re.length; k++) { sr += re[k] * tank.re[k] + im[k] * tank.im[k]; si += re[k] * tank.im[k] - im[k] * tank.re[k]; }
  near(sr * sr + si * si, 1, 2e-3, 'overlap with the start');
});

test('the chance of tunnelling matches the textbook formula', () => {
  const tank = createTank();
  const [k, s, v, w] = [0.6, 18, 0.24, 5];
  tank.build({ shapes: [{ box: [128, 128, w, 4 * SIZE], v }], open: false });
  tank.launch(packet({ x: 66, y: 128, p: k, sx: s, sy: 40 }));
  for (let i = 0; i < 260; i++) tank.step();
  const passed = tank.chance((x) => x > 128 && x < 250) + tank.chance((x) => x < 10 || x >= 250);
  let [sum, all] = [0, 0]; // average the formula over the packet's spread of momenta
  for (let i = -60; i <= 60; i++) {
    const p = k + (i / 60) * (3 / s);
    const g = Math.exp(-2 * s * s * (p - k) ** 2);
    all += g;
    sum += g * passChance(p, v, w);
  }
  near(passed, sum / all, 0.012, 'chance of passing');
});

test('two slits leave stripes with the spacing the wavelength asks for', () => {
  const tank = createTank();
  const [k, gap] = [0.8, 40];
  tank.build({ shapes: slits({ gap }) });
  tank.launch(packet({ x: 50, y: 128, p: k, sx: 14, sy: 34 }));
  for (let i = 0; i < 520; i++) tank.step();
  near(tank.norm() + tank.lost + tank.hits.reduce((a, b) => a + b, 0), 1, 1e-3, 'chance is all accounted for');
  const at = (y) => tank.hits.slice(Math.round(y) - 2, Math.round(y) + 3).reduce((a, b) => a + b, 0);
  const far = 256 - 14 - 96; // from the slits to the screen
  const wave = (2 * Math.PI) / k;
  const dark = far * Math.tan(Math.asin(wave / (2 * gap)));
  const bright = far * Math.tan(Math.asin(wave / gap));
  const rows = Array.from({ length: 34 }, (_, i) => 4 + i); // look for the stripes between 4 and 37 rows from the middle
  const lowest = rows.reduce((m, y) => (at(128 + y) < at(128 + m) ? y : m), rows[0]);
  const highest = rows.filter((y) => y > lowest).reduce((m, y) => (at(128 + y) > at(128 + m) ? y : m), lowest);
  near(lowest, dark, 2, 'first dark stripe');
  near(highest, bright, 3, 'next bright stripe');
  assert.ok(at(128) > 2.5 * at(128 + lowest), 'the stripes are clear');
  near(at(128 + 20), at(127 - 20), 0.005 * at(128), 'both sides alike'); // row r mirrors row 255 − r
});

test('a ring from one focus of the corral gathers at the other', () => {
  const tank = createTank();
  tank.build({ shapes: corral(), open: false });
  tank.launch(ring({ x: 128 - focus, y: 128, p: 0.8, s: 9 }));
  const nearFocus = (side) => tank.chance((x, y) => Math.hypot(x - 128 - side * focus, y - 128) < 9);
  let best = 0;
  let same = 0;
  const arrive = (2 * 106) / 0.8;
  while (tank.time < arrive * 1.15) {
    tank.step();
    if (tank.time > arrive * 0.85) { best = Math.max(best, nearFocus(1)); same = Math.max(same, nearFocus(-1)); }
  }
  const even = (Math.PI * 81) / (Math.PI * 106 * 82);
  assert.ok(best > 12 * even, `only ${best} at the far focus, ${even} would be an even spread`);
  assert.ok(best > 6 * same, 'and little of it where it started');
});

test('looking picks places with the right odds and leaves a small, whole wave', () => {
  const rand = rng(8);
  let left = 0;
  for (let i = 0; i < 120; i++) {
    const tank = createTank(32);
    tank.build({ open: false });
    tank.launch((x, y) => {
      const a = packet({ x: 64, y: 128, sx: 12 })(x, y)[0];
      const b = packet({ x: 192, y: 128, sx: 12 })(x, y)[0];
      return [Math.sqrt(0.75) * a + Math.sqrt(0.25) * b, 0];
    });
    if (tank.look(rand).x < 128) left += 1;
    near(tank.norm(), 1, 1e-5, 'total chance');
  }
  near(left / 120, 0.75, 0.12, 'share found on the left');
});

test('dots on the screen follow the chances collected there', () => {
  const pick = screenPicker(Float64Array.from([0, 1, 0, 3]), rng(4));
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 4000; i++) counts[Math.floor((pick() / SIZE) * 4)] += 1;
  assert.equal(counts[0] + counts[2], 0);
  near(counts[3] / 4000, 0.75, 0.03, 'share on the last strip');
  near(bessel0(2.404825557695773), 0, 1e-9, 'first zero of J0');
});
