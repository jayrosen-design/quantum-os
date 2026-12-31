import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../js/quantum/sim.js';
import {
  createCloud, energy, lap, petals, planet, polar, radial, reach, wavelength,
} from '../js/os/apps/orbital/physics.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const integrate = (f, a, b, n = 20000) => {
  const h = (b - a) / n;
  let s = 0;
  for (let i = 0; i < n; i++) s += f(a + (i + 0.5) * h);
  return s * h;
};
const build = (parts, half, size, carrier) => { const c = createCloud(size); [...c.build(parts, half, carrier)]; return c; };

test('radial parts match the textbook sizes, for every state up to n = 6 and for n = 18', () => {
  for (const [n, l] of [1, 2, 3, 4, 5, 6].flatMap((k) => Array.from({ length: k }, (_, i) => [k, i])).concat([[18, 17]])) {
    const f = radial(n, l);
    const end = 6 * n * n + 40;
    near(integrate((r) => (f(r) * r) ** 2, 0, end), 1, 1e-4, `size of ${n},${l}`);
    near(integrate((r) => (f(r) * r) ** 2 * r, 0, end), (3 * n * n - l * (l + 1)) / 2, 0.01, `mean distance of ${n},${l}`);
    near(integrate((r) => f(r) ** 2 * r, 0, end), 1 / (n * n), 1e-4, `mean of 1/r for ${n},${l}`);
  }
  near(radial(1, 0)(1), 2 * Math.exp(-1), 1e-12, '1s at one Bohr radius');
});

test('states with the same l but different n do not overlap', () => {
  const [a, b, c] = [radial(1, 0), radial(2, 0), radial(3, 0)];
  near(integrate((r) => a(r) * b(r) * r * r, 0, 120), 0, 1e-6, '1s and 2s');
  near(integrate((r) => b(r) * c(r) * r * r, 0, 160), 0, 1e-6, '2s and 3s');
});

test('polar parts are normalised and add up to a perfect sphere', () => {
  for (const l of [0, 1, 2, 3, 5]) {
    const all = Array.from({ length: 2 * l + 1 }, (_, i) => polar(l, i - l));
    all.forEach((f) => near(2 * Math.PI * integrate((c) => f(c) ** 2, -1, 1), 1, 1e-4, `l = ${l}`));
    [-0.8, 0, 0.33].forEach((c) => near(all.reduce((s, f) => s + f(c) ** 2, 0), (2 * l + 1) / (4 * Math.PI), 1e-12, `sum over m, l = ${l}`));
  }
});

test('a mix of 1s and 2p sloshes by the known amount, at the known pace', () => {
  const cloud = build([{ n: 1, l: 0, m: 0, re: 1 }, { n: 2, l: 1, m: 0, re: 1 }], 13);
  const beat = (2 * Math.PI) / (energy(2) - energy(1));
  const swing = (128 * Math.SQRT2) / 243; // ⟨1s|z|2p⟩
  [[0, 1], [0.25, 0], [0.5, -1], [1, 1]].forEach(([k, want]) => {
    cloud.at(k * beat);
    const [x, , z, all] = cloud.centre();
    near(all, 1, 0.01, 'total chance');
    near(z, want * swing, 0.012, `height after ${k} of a beat`);
    near(x, 0, 1e-6, 'sideways');
  });
  near(wavelength(1, 2), 121.57, 0.01, 'light it gives off, nm');
  near(wavelength(2, 3), 656.5, 0.2, 'red line of hydrogen, nm');
});

test('petal states are real, have the right number of lobes and stand still', () => {
  const cloud = build(petals(4, 3, 3), reach(4, 3));
  assert.equal(cloud.moving, false);
  const largest = (v) => v.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  assert.ok(largest(cloud.im) < 1e-6 * largest(cloud.re));
  const { size } = cloud;
  const ring = Array.from({ length: 360 }, (_, i) => {
    const t = (i * Math.PI) / 180;
    const k = (v) => Math.floor(((v * 14) / cloud.half + 1) * 0.5 * size);
    return Math.sign(cloud.re[(size / 2) * size * size + k(Math.sin(t)) * size + k(Math.cos(t))]);
  });
  assert.equal(ring.filter((s, i) => s !== ring[(i + 1) % 360]).length, 6);
});

test('the planet state goes round once a lap, smears out and partly comes back', () => {
  const cloud = build(planet(18), 640, 48, 17);
  const where = (t) => { cloud.at(t); const [x, y] = cloud.centre(); return { r: Math.hypot(x, y), a: Math.atan2(y, x) }; };
  const T = lap(18);
  const start = where(0);
  assert.ok(start.r > 280, `starts in one place, ${start.r} Bohr radii out`);
  const quarter = where(T / 4);
  near(Math.cos(quarter.a - start.a - Math.PI / 2), 1, 0.03, 'a quarter of the way round after a quarter lap');
  const far = [3, 3.2, 3.4, 3.6].map((k) => where(k * T).r); // spread round the ring
  assert.ok(Math.max(...far) < 0.2 * start.r, `smears out: ${far}`);
  const back = Array.from({ length: 40 }, (_, i) => where((5.5 + i * 0.025) * T).r);
  assert.ok(Math.max(...back) > 0.55 * start.r, `partly gathers again near its 6th lap: ${Math.max(...back)}`);
});

test('the surface holds the share asked for, and measurements follow the cloud', () => {
  const cloud = build([{ n: 2, l: 1, m: 0, re: 1 }], 18);
  const { level, top } = cloud.surface(0.9);
  let inside = 0;
  for (let i = 0; i < cloud.re.length; i++) if (cloud.density(i) >= level * level) inside += cloud.density(i) * cloud.cell;
  near(inside, 0.9, 0.02, 'share inside');
  assert.ok(top > level);
  const pick = cloud.sampler(rng(5));
  let [zz, xx] = [0, 0];
  const n = 20000;
  for (let i = 0; i < n; i++) { const [x, , z] = pick(); zz += (z * cloud.half) ** 2 / n; xx += (x * cloud.half) ** 2 / n; }
  near(zz / 18, 1, 0.05, '⟨z²⟩ = 18 for 2p'); // ⟨r²⟩ = 30, three fifths of it along z
  near(xx / 6, 1, 0.05, '⟨x²⟩ = 6 for 2p');
});
