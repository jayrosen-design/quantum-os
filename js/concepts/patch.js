// Scene 7. A distance-5 surface-code patch. Knock its qubits over and the checks between them find and undo the damage.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, InstancedMesh, LineBasicMaterial, LineSegments, MeshBasicMaterial,
  Object3D, SphereGeometry, Vector3,
} from 'three';
import { damp, ramp } from '../core/util.js';
import { rng } from '../quantum/sim.js';
import { Patch } from './physics.js';
import { createOrb, ONE, shellMaterial } from './orb.js';
import { openStage, pointerRay } from './stagecraft.js';

const D = 5;
const SEE = 0.75; // seconds after a hit: the checks light up
const FIX = 1.6; // the repair starts
const DONE = 2.5;
const NOISE = 0.02;
const ROUNDS = 20000;

export const html = `
<section class="cx cx-patch">
  <canvas role="img" aria-label="Twenty-five small spheres on a chequered patch, with threads rising to one large sphere. Tap a small sphere to flip it"></canvas>
  <div class="cx-slot" data-slot="set"></div>
  <div class="cx-copy">
    <h2 class="rise">Many weak qubits make one strong one</h2>
    <p>One qubit alone slips. Spread its state over 25, and checks between neighbours notice what changed without reading the state itself. In 2024 Google’s 101-qubit patch outlived its best single qubit by 2.4 times.</p>
    <div class="cx-actions"><button type="button" class="button">Hit it with noise</button><a class="button quiet" href="#os-surfacecode">Open Error Correction</a></div>
    <p class="outcome" role="status">Or tap any small sphere to flip it.</p>
    <dl class="versus"><dt>flips of one qubit alone</dt><dd>0</dd><dt>flips of this patch</dt><dd>0</dd></dl>
    <p></p>
  </div>
</section>`;

export function mount(section) {
  const stage = openStage(section, { fov: 20 });
  const { view, kit } = stage;
  const rand = rng(31);
  const patch = new Patch(D);
  const place = (row, col) => [col - (D - 1) / 2, 0, row - (D - 1) / 2];
  const homes = Array.from({ length: patch.n }, (_, q) => place(Math.floor(q / D), q % D));
  const world = new Object3D();
  view.root.add(world);

  // checks: plates between the qubits, half plates along the edges
  const spot = (k) => {
    const [x, , z] = place(k.row, k.col);
    const out = (v) => (Math.abs(v) > (D - 1) / 2 ? Math.sign(v) * ((D - 1) / 2 + 0.31) : v);
    return { x: out(x), z: out(z), w: out(x) === x ? 0.8 : 0.42, d: out(z) === z ? 0.8 : 0.42 };
  };
  const plates = (list, m, y, h, geo = kit.box(1, 1, 1, m, 0.05).geometry) => kit.instances(geo, m, list.map((k) => { const s = spot(k); return { p: [s.x, y, s.z], s: [s.w, h, s.d], c: 0xffffff }; }));
  const soft = kit.texture(128, 128, (g) => { // a lit plate, brightest in the middle
    const r = g.createRadialGradient(64, 64, 6, 64, 64, 92);
    r.addColorStop(0, '#fff');
    r.addColorStop(1, '#5a5a5a');
    g.fillStyle = r;
    g.beginPath();
    g.roundRect(3, 3, 122, 122, 8);
    g.fill();
  });
  const lamps = plates(patch.z, new MeshBasicMaterial({ map: soft, transparent: true, blending: AdditiveBlending, depthWrite: false }), -0.268, 1, new kit.THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  world.add(plates(patch.z, 'siliconMatte', -0.32, 0.1), plates(patch.x, 'darkMetal', -0.34, 0.06), lamps);

  // qubits: a glass bead with an arrow in it
  const shells = new InstancedMesh(new SphereGeometry(0.3, 32, 20), shellMaterial(), patch.n);
  shells.material.uniforms.k.value = 0.85;
  shells.renderOrder = 3;
  const dart = kit.mergeGeometries([
    kit.lathe([[0, -0.24], [0.024, -0.24], [0.02, 0.07], [0, 0.07]], 'steel', 16).geometry,
    kit.lathe([[0, 0.055], [0.068, 0.055], [0, 0.25]], 'steel', 20).geometry,
  ]);
  const darts = kit.instances(dart, kit.paint(0xffffff, { metalness: 0.2, roughness: 0.34 }), homes.map((p) => ({ p, c: 0xffffff })));
  const o = new Object3D();
  homes.forEach((p, q) => { o.position.set(...p); o.updateMatrix(); shells.setMatrixAt(q, o.matrix); });
  world.add(darts, shells);

  // the protected qubit, carried by all of them
  const lift = 2.62;
  const orb = createOrb(kit, { fine: true, engraved: false });
  orb.object.position.y = lift;
  orb.object.scale.setScalar(1.22);
  orb.poles(0.5, 0.02);
  const ends = new Float32Array(patch.n * 6);
  const fades = new Float32Array(patch.n * 6);
  homes.forEach(([x, , z], q) => { // threads end on the underside of the large sphere
    const k = 1.22 / Math.hypot(x, z, lift);
    ends.set([x, 0.3, z, x * k * 0.999, lift - lift * k, z * k * 0.999], q * 6);
    fades.set([0.3, 0.36, 0.5, 0.05, 0.06, 0.09], q * 6);
  });
  const threads = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  threads.geometry.setAttribute('position', new BufferAttribute(ends, 3));
  threads.geometry.setAttribute('color', new BufferAttribute(fades, 3));
  world.add(orb.object, threads);

  const outcome = section.querySelector('.outcome');
  const flips = new Uint8Array(patch.n); // what is wrong now
  const lean = new Float32Array(patch.n); // how far each arrow has turned, 0 to 1
  const lit = new Float32Array(patch.z.length);
  const white = new Color(0xe9eefb);
  const orange = new Color(ONE);
  const amber = new Color(0xffb04a);
  const colour = new Color();
  let clock = DONE + 1; // seconds since the last hit
  let plan = null; // what the decoder will do
  let logical = 0;
  let turned = 0;
  let idle = 0;
  let held = 0;

  const settle = () => { // carry out the repair
    if (!plan) return;
    if (plan.failed) {
      flips.set(plan.after);
      logical = 1;
      outcome.textContent = 'Too many at once. The repair joined up the wrong way and the strong qubit flipped.';
    } else {
      held += 1;
      flips.fill(0); // any flips left form closed loops, which are the same stored state as none
      outcome.textContent = `Repaired. The strong qubit held${held > 1 ? `, ${held} rounds in a row` : ''}.`;
    }
    plan = null;
  };
  const strike = (list) => {
    if (clock >= FIX) settle();
    if (logical) { logical = 0; held = 0; flips.fill(0); }
    list.forEach((q) => { flips[q] ^= 1; });
    plan = patch.repair(flips);
    clock = 0;
    const n = flips.reduce((s, f) => s + f, 0);
    outcome.textContent = n ? `${n} of 25 flipped. ${plan.alarms.length} ${plan.alarms.length === 1 ? 'check disagrees' : 'checks disagree'}.` : 'All 25 are back in place.';
  };
  const noise = (p) => {
    const hit = homes.flatMap((_, q) => (rand() < p ? [q] : []));
    return hit.length ? hit : [Math.floor(rand() * patch.n)];
  };
  strike([6, 17]); // open in the middle of a repair
  clock = SEE + 0.35;
  flips.forEach((f, q) => { lean[q] = f; });

  section.querySelector('button').addEventListener('click', () => { idle = -4; strike(noise(0.1)); stage.wake(6); });
  const { canvas } = view;
  const near = new Vector3();
  const aim = (e) => {
    const { origin, direction } = pointerRay(view, e, world);
    let best = -1;
    let depth = Infinity;
    homes.forEach(([x, y, z], q) => {
      near.set(x, y, z).sub(origin);
      const along = near.dot(direction);
      if (near.addScaledVector(direction, -along).length() < 0.38 && along < depth) { best = q; depth = along; }
    });
    return best;
  };
  canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = aim(e) < 0 ? '' : 'pointer'; });
  canvas.addEventListener('click', (e) => {
    const q = aim(e);
    if (q < 0) return;
    idle = -4;
    strike([q]);
    stage.wake(6);
  });

  const step = 1 / 0.12;
  let t = 0;
  view.update = ({ dt }) => {
    const calm = stage.ambient(dt);
    t += calm;
    clock += dt;
    idle += calm;
    if (clock > FIX && plan) settle();
    if (idle > 5.2 && clock > DONE + (logical ? 1.6 : 0)) { idle = 0; strike(noise(0.05)); }
    if (logical && clock > DONE + 3) { logical = 0; held = 0; flips.fill(0); }

    for (let q = 0; q < patch.n; q++) {
      lean[q] = dt ? damp(lean[q], flips[q], step, dt) : flips[q];
      o.position.fromArray(homes[q]);
      o.rotation.set(0, 0, lean[q] * Math.PI);
      o.updateMatrix();
      darts.setMatrixAt(q, o.matrix);
      darts.setColorAt(q, colour.copy(white).lerp(orange, ramp(lean[q], 0.3, 0.8)));
    }
    darts.instanceMatrix.needsUpdate = true;
    darts.instanceColor.needsUpdate = true;
    for (let i = 0; i < lit.length; i++) {
      const on = plan && clock > SEE && plan.alarms.includes(i) ? 1 : 0;
      lit[i] = dt ? damp(lit[i], on, on ? 9 : 5, dt) : on;
      lamps.setColorAt(i, colour.copy(amber).multiplyScalar(lit[i] * 0.85));
    }
    lamps.instanceColor.needsUpdate = true;

    turned = dt ? damp(turned, logical, 5, dt) : logical;
    near.set(Math.sin(turned * Math.PI), 0, Math.cos(turned * Math.PI));
    orb.set(near);
    orb.poles(0.5 * (1 - turned), 0.5 * turned);
    world.rotation.y = 0.5 + 0.16 * Math.sin(t * 0.17);
    world.position.y = -1.3;
    stage.frame('set', 6.2, 5.7, [0, 0.5, 1]);
  };

  // The tally: the same noise on one bare qubit and on the patch, worked through in small batches.
  const [alone, together] = section.querySelectorAll('.versus dd');
  const caption = section.querySelector('.versus + p');
  let [n, a, b, timer] = [0, 0, 0, 0];
  const dice = rng(3);
  const batch = () => {
    for (let i = 0; i < 500; i++) { a += dice() < NOISE ? 1 : 0; b += patch.round(NOISE, dice).failed ? 1 : 0; }
    n += 500;
    alone.textContent = a;
    together.textContent = b;
    caption.textContent = `In ${n.toLocaleString('en-US')} rounds simulated here, with a 2% chance of a flip per qubit each round.`;
    if (n < ROUNDS) timer = setTimeout(batch, 40);
  };
  batch();
  return () => { clearTimeout(timer); stage.destroy(); };
}
