import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFluid, determinant, knot, linking, ring, ringSpeed,
} from '../js/os/apps/vortex/physics.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

const all = (steps) => { while (!steps.next().done); };
const make = (pattern, settle = 14) => { const f = createFluid(56); all(f.imprint(pattern)); all(f.settle(settle)); return f; };
const middle = (loop) => [0, 1, 2].map((k) => loop.reduce((s, p) => s + p[k], 0) / loop.length);

test('a ring moves by itself at the speed theory gives, and keeps its mass and energy', () => {
  const fluid = make(ring({ size: 9, reach: 20.5, box: 42 }), 40);
  const start = fluid.threads();
  const before = fluid.totals();
  assert.equal(start.length, 1);
  const radius = start[0].length3 / (2 * Math.PI); // it shrinks a little while it settles
  near(radius, 9, 0.8, 'radius of the ring');
  for (let i = 0; i < 240; i++) fluid.step();
  const after = fluid.totals();
  const moved = Math.abs(middle(fluid.threads()[0])[2] - middle(start[0])[2]);
  near(moved / fluid.time, ringSpeed(radius), 0.05 * ringSpeed(radius), 'speed of the ring');
  near(after.mass, before.mass, 1e-3, 'mass');
  near(after.energy / before.energy, 1, 0.01, 'energy');
});

test('each knot starts as the knot it claims to be', () => {
  const linked = make(knot(2, 2, 9, 20.5)).threads();
  assert.equal(linked.length, 2);
  assert.equal(Math.abs(linking(...linked)), 1, 'two rings, linked once');
  const trefoil = make(knot(2, 3, 9, 20.5)).threads();
  assert.equal(trefoil.length, 1);
  assert.equal(determinant(trefoil[0]), 3, 'a trefoil');
  const five = make(knot(2, 5, 10.5, 20.5)).threads();
  assert.equal(five.length, 1);
  assert.equal(determinant(five[0]), 5, 'the five-lobed knot');
  const three = make(knot(3, 3, 9.5, 20.5)).threads();
  assert.equal(three.length, 3);
  assert.ok(Math.abs(linking(three[0], three[1])) === 1 && Math.abs(linking(three[1], three[2])) === 1);
  assert.equal(determinant(make(ring({ size: 9, reach: 20.5, box: 42 })).threads()[0]), 1, 'a plain ring');
});

test('a trefoil comes undone, as the 2016 study found for every knot it tried', () => {
  const fluid = make(knot(2, 3, 8, 20.5));
  let undone = null;
  while (fluid.time < 110 && !undone) {
    for (let i = 0; i < 30; i++) fluid.step();
    const loops = fluid.threads();
    if (loops.length === 2 && loops.every((l) => determinant(l) === 1)) undone = fluid.time;
  }
  assert.ok(undone && undone > 10, `came undone at time ${undone}`);
});

test('sound in the still fluid moves at speed 1', () => {
  const fluid = createFluid(56);
  const k = (2 * Math.PI) / (56 * fluid.dx);
  all(fluid.imprint((x) => [1 + 0.01 * Math.cos(k * x), 0]));
  const at = () => fluid.re.slice(0, 56).reduce((s, v, i) => s + (v * v + fluid.im[i] ** 2 - 1) * Math.cos(k * (i + 0.5 - 28) * fluid.dx), 0);
  const first = at();
  const omega = k * Math.sqrt(1 + (k * k) / 4); // Bogoliubov's formula
  const half = Math.round(Math.PI / omega / 0.14);
  for (let i = 0; i < half; i++) fluid.step();
  near(at() / first, -1, 0.02, 'half a beat later the ripple is upside down');
});
