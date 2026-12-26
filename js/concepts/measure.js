// Scene 2. The same qubit, prepared and read again and again. Reading 0 sends a bead down the upper tube, 1 down the lower.
import { Color, Object3D, SphereGeometry } from 'three';
import { clamp, damp, lerp, ramp } from '../core/util.js';
import { rng } from '../quantum/sim.js';
import { odds, readOnce } from './physics.js';
import { createOrb, glassTube, ONE, ZERO } from './orb.js';
import { openStage, percent, pin } from './stagecraft.js';

const THETA = 2 * Math.acos(Math.sqrt(0.8)); // 80% chance of reading 0
const PHI = 0.35;
const FULL = 300;
const PITCH = 0.166;
const LONG = 6.5; // tube length; 7 beads per layer, so about 39 layers
const FALL = 1; // seconds from the sphere to a bead's place
const RING = Array.from({ length: 7 }, (_, i) => (i ? [Math.cos((i * Math.PI) / 3) * 0.166, Math.sin((i * Math.PI) / 3) * 0.166] : [0, 0]));
const along = (slot) => (Math.floor(slot / 7) + 0.55) * PITCH;

export const html = `
<section class="cx cx-measure">
  <canvas role="img" aria-label="An arrow in a sphere. Two long glass tubes lead away from its top and bottom and fill with a bead for every answer"></canvas>
  <div class="cx-slot" data-slot="set"></div>
  <p class="tally zero"><b>0%</b><span></span></p>
  <p class="tally one"><b>0%</b><span></span></p>
  <p class="expected">Expected</p>
  <div class="words">
    <h2 class="rise">Reading it forces an answer</h2>
    <p>Look, and the arrow snaps to 0 or 1. The tilt is gone. Nobody can say which way one run will go, only the odds. Prepare the same qubit again and again, and the answers settle on 80 to 20.</p>
    <div class="cx-actions"><button type="button" class="button once">Measure</button><button type="button" class="button quiet many">Measure 100 more</button></div>
  </div>
</section>`;

export function mount(section) {
  const stage = openStage(section, { fov: 26 });
  const { view, kit } = stage;
  const rand = rng(20);
  const predicted = odds(THETA).p0;
  const start = odds(THETA, PHI).arrow;

  const orb = createOrb(kit, { fine: true, engraved: false });
  const tubes = [1, -1].map((y, k) => {
    const g = kit.at(new kit.THREE.Group(), 1.5, y, 0);
    const collar = (x) => { const t = kit.torus(0.292, 0.024, 'steel', 64); t.rotation.set(0, Math.PI / 2, 0); t.position.x = x; return t; };
    const mark = collar(0);
    mark.scale.setScalar(1.09);
    mark.material = kit.paint(0xffffff, { emissive: 0.55, roughness: 0.4 });
    g.add(glassTube(0.285, LONG), collar(0), collar(LONG), mark, kit.rod([-1.5, 0, 0], [0.2, 0, 0], 0.008, 'steel', 8));
    return { g, mark, count: 0, shown: 0, p: k ? 1 - predicted : predicted };
  });
  const beads = kit.instances(
    new SphereGeometry(0.081, 18, 12), kit.paint(0xffffff, { roughness: 0.26, emissive: 0 }), Array.from({ length: FULL }, () => ({ p: [0, 0, 0], s: 0, c: 0xffffff })),
  );
  beads.frustumCulled = false;
  const set = kit.group(orb.object, tubes[0].g, tubes[1].g, beads);
  set.position.x = -3.4;
  view.root.add(set);

  const runs = []; // { bit, slot, at }
  const colours = [new Color(ZERO), new Color(ONE)];
  const [once, many] = section.querySelectorAll('button');
  const labels = section.querySelectorAll('.tally');
  const expected = section.querySelector('.expected');
  const o = new Object3D();
  let clock = 0;
  let queue = 0; // when the next run may start
  let snap = -9; // when the arrow last snapped
  let bit = 0;
  let settled = 0; // beads before this one no longer move

  const put = (i, run) => {
    const f = clamp((clock - run.at) / FALL);
    const e = 1 - (1 - f) ** 3;
    const [y, z] = RING[run.slot % 7];
    const spread = ramp(e, 0.05, 0.35);
    o.position.set(lerp(0, 1.5 + along(run.slot), e), (run.bit ? -1 : 1) + y * spread, z * spread);
    o.scale.setScalar(clock < run.at ? 0 : ramp(f, 0, 0.08));
    o.updateMatrix();
    beads.setMatrixAt(i, o.matrix);
    return f >= 1;
  };
  const add = (at) => {
    const b = readOnce(THETA, rand);
    beads.setColorAt(runs.length, colours[b]);
    beads.instanceColor.needsUpdate = true;
    runs.push({ bit: b, slot: tubes[b].count, at });
    tubes[b].count += 1;
  };
  const empty = () => {
    runs.length = 0;
    settled = 0;
    tubes.forEach((v) => { v.count = 0; });
  };
  const label = () => {
    const full = runs.length >= FULL;
    once.disabled = full;
    many.textContent = full ? 'Empty the tubes' : 'Measure 100 more';
  };
  for (let i = 0; i < 40; i++) add(-9); // open with a few answers already in

  view.update = ({ dt }) => {
    stage.ambient(dt);
    clock += dt;
    if (stage.rects.set.w > 700) stage.frame('set', 9.7, 2.6, [-0.42, 0.2, 1]);
    else stage.frame('set', 5.9, 4.2, [-1.6, 0.42, 1]);
    set.position.x = stage.rects.set.w > 700 ? -3.4 : -3.1;

    // the arrow snaps to the answer, holds, then swings back as the next copy is prepared
    const since = clock - snap;
    const k = since < 0.6 ? ramp(since, 0, 0.09) : 1 - ramp(since, 0.6, 1.1);
    const tilt = lerp(THETA, bit ? Math.PI : 0, k);
    start.x = Math.sin(tilt) * Math.cos(PHI);
    start.y = Math.sin(tilt) * Math.sin(PHI);
    start.z = Math.cos(tilt);
    orb.set(start);
    orb.poles(lerp(predicted, bit ? 0 : 1.7, k), lerp(1 - predicted, bit ? 1.7 : 0, k));

    let still = true;
    for (let i = settled; i < runs.length; i++) {
      const run = runs[i];
      if (put(i, run) && still) settled = i + 1; else still = false;
      if (run.at <= clock && run.at > snap + 0.5) { snap = run.at; bit = run.bit; }
    }
    beads.instanceMatrix.needsUpdate = true;
    beads.count = runs.length;

    tubes[0].shown = 0;
    tubes[1].shown = 0;
    runs.forEach((r) => { if (clock - r.at >= FALL * 0.6) tubes[r.bit].shown += 1; });
    const n = tubes[0].shown + tubes[1].shown;
    tubes.forEach((v, i) => {
      const want = ((n * v.p) / 7) * PITCH;
      v.mark.position.x = dt ? damp(v.mark.position.x, want, 9, dt) : want;
      const text = `${v.shown} read ${i}`;
      if (labels[i].lastChild.textContent !== text) labels[i].lastChild.textContent = text;
      const share = n ? percent(v.shown / n) : '0%';
      if (labels[i].firstChild.textContent !== share) labels[i].firstChild.textContent = share;
    });
  };
  view.afterDraw = () => {
    tubes.forEach((v, i) => pin(view, labels[i], v.g, LONG, 0, 0));
    pin(view, expected, tubes[0].mark, 0, 0, 0);
  };

  const go = (count) => {
    if (runs.length >= FULL) empty();
    else {
      queue = Math.max(clock + 0.02, queue);
      for (let i = 0; i < count && runs.length < FULL; i++) { add(queue); queue += count > 1 ? 0.03 : 0.1; }
      stage.wake(queue - clock + FALL + 1.2);
    }
    stage.wake(1);
    label();
  };
  once.addEventListener('click', () => go(1));
  many.addEventListener('click', () => go(100));
  return stage.destroy;
}
