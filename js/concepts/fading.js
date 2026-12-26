// Scene 6. The same arrow kept in three real machines, on one clock that runs from nanoseconds to minutes.
import { BoxGeometry, Object3D, Vector3 } from 'three';
import { clamp, damp } from '../core/util.js';
import { MEMORIES, fade, formatTime, normals, runArrow } from './physics.js';
import { createOrb } from './orb.js';
import { onSlide, openStage, percent, slider } from './stagecraft.js';

const RUNS = 44; // thin arrows drawn per sphere, one per imagined run
const [FROM, TO] = [-8, 2]; // powers of ten, in seconds
const SWEEP = 17; // seconds for the clock to run through them once

const LANES = {
  chip: ['Superconducting chip', 'Google Willow. Forgets in about <b>89 µs</b>. One gate takes 42 ns.'],
  ion: ['Trapped ion', 'IonQ Aria, retired in 2026, by IonQ’s figures. Forgets in about <b>1 s</b>. One gate takes 600 µs.'],
  atom: ['Neutral atom', 'Harvard’s atom array. Forgets in about <b>1.5 s</b>. A gate and the move before it take 300 µs.'],
};

export const html = `
<section class="cx cx-fade">
  <canvas role="img" aria-label="Three spheres. In each, a flat arrow blurs into a fan and shrinks as time passes, at very different speeds"></canvas>
  <h2 class="rise">The world keeps looking</h2>
  <div class="cx-copy"><p>Stray heat, fields and light nudge a qubit, and every nudge blurs its arrow. Chips forget in microseconds. Ions and atoms hold on for seconds, but their gates are slower. All three fit roughly 1,700 to 5,000 gates before the arrow is lost.</p></div>
  <ol class="lanes">${MEMORIES.map((m) => `<li><div class="cx-slot" data-slot="${m.id}"></div><div><h3>${LANES[m.id][0]}</h3><p class="gates"></p><p>${LANES[m.id][1]}</p></div></li>`).join('')}</ol>
  ${slider('Time since the arrow was set', { min: 0, max: 1000, step: 1, value: 300 }).replace('</div>', '<span class="marks"><span>10 ns</span><span>1 µs</span><span>100 µs</span><span>10 ms</span><span>1 s</span><span>100 s</span></span></div>')}
</section>`;

export function mount(section) {
  const stage = openStage(section, { fov: 14 });
  const { view, kit } = stage;
  const spread = normals(RUNS);
  const o = new Object3D();
  const up = new Vector3(0, 1, 0);
  const dir = new Vector3();
  const captions = [...section.querySelectorAll('.gates')];

  const lanes = MEMORIES.map((m, i) => {
    const orb = createOrb(kit);
    const fan = kit.instances(
      new BoxGeometry(0.008, 1, 0.008).translate(0, 0.5, 0),
      kit.paint(0xc3d2f2, { emissive: 0.35, opacity: 0.55 }), Array.from({ length: RUNS }, () => ({ p: [0, 0, 0] })),
    );
    fan.frustumCulled = false;
    fan.material.depthWrite = false;
    orb.object.add(fan);
    orb.poles(-0.1, -0.1);
    view.root.add(orb.object);
    return { m, orb, fan, caption: captions[i], text: '' };
  });

  let power = -5; // log10 of the time shown
  let want = -5;
  let auto = true;
  let hold = 0;
  let painted = null;
  const setSlider = onSlide(section, (v, user) => {
    want = FROM + ((TO - FROM) * v) / 1000;
    if (user) { auto = false; stage.wake(1.2); }
    return formatTime(10 ** want).join(' ');
  });
  power = want;

  const draw = (t) => lanes.forEach((lane) => {
    const { m, orb, fan } = lane;
    const now = fade(t, m);
    orb.set({ x: now.r, y: 0, z: now.z });
    for (let i = 0; i < RUNS; i++) {
      const a = runArrow(t, m, spread[i]);
      dir.set(Math.cos(a.angle) * a.r, a.z, -Math.sin(a.angle) * a.r);
      const len = dir.length();
      o.quaternion.setFromUnitVectors(up, dir.normalize());
      o.scale.set(1, Math.max(0.001, len * 0.985), 1);
      o.updateMatrix();
      fan.setMatrixAt(i, o.matrix);
    }
    fan.instanceMatrix.needsUpdate = true;
    const gates = Math.floor(Math.min(t, m.t2) / m.step);
    const text = t < m.t2
      ? `${gates.toLocaleString('en-US')} gate${gates === 1 ? '' : 's'} so far, ${percent(now.r)} of the arrow left`
      : `Forgotten after ${(Math.round(gates / 100) * 100).toLocaleString('en-US')} gates`;
    if (text !== lane.text) { lane.text = text; lane.caption.textContent = text; }
  });

  view.update = ({ dt }) => {
    const step = stage.ambient(dt);
    if (auto && step) { // run the clock, rest at the end, start again
      if (want >= TO) { hold += step; if (hold > 2.4) { hold = 0; want = FROM; power = FROM; } } else want = Math.min(TO, want + ((TO - FROM) * step) / SWEEP);
      setSlider(((want - FROM) / (TO - FROM)) * 1000);
    }
    power = dt && !auto ? damp(power, want, 10, dt) : want;
    if (power !== painted) { painted = power; draw(10 ** power); }

    const unit = 4 / stage.size.h;
    view.camera.position.set(0, 1.1, 4 / (2 * Math.tan((14 * Math.PI) / 360)));
    lanes.forEach((lane, i) => {
      const r = stage.rects[lane.m.id];
      const s = (Math.min(r.w, r.h, 460) * unit) / 2.1;
      lane.orb.object.position.set(r.x * unit, r.y * unit, 0);
      lane.orb.object.scale.setScalar(s);
      lane.orb.object.rotation.set(0.22, -0.55 + clamp(i - 1, -1, 1) * 0.1, 0);
    });
  };
  return stage.destroy;
}
