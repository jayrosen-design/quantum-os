// Scene 3. Two entangled qubits far apart, a CHSH test running between them, and no line joining them.
import { Vector3 } from 'three';
import { damp, ramp } from '../core/util.js';
import { rng } from '../quantum/sim.js';
import { chsh, ChshTally, playPair, settings } from './physics.js';
import { createOrb, ONE, ZERO } from './orb.js';
import { onSlide, openStage, slider } from './stagecraft.js';

const BEAT = 1.7; // seconds between the pairs we draw
const PER_SECOND = 2000; // pairs counted
const MOST = 40000;

export const html = `
<section class="cx cx-pair">
  <canvas role="img" aria-label="Two spheres at opposite edges, each inside a ring with a turning detector bar"></canvas>
  <div class="cx-slot" data-slot="a"></div>
  <div class="words">
    <h2 class="rise">Two qubits can share one state</h2>
    <p>Alone, each has no arrow at all. Read together, their answers match more often than any plan agreed in advance allows. The CHSH test keeps score. No message passes between them, and none can be sent this way.</p>
    <div class="score over"><p>CHSH score</p><b aria-live="off"><i>2</i>.<i>8</i><i>3</i></b><div class="meter"><i></i><span class="cap">2: best prearranged plan</span><span class="top">2.83</span></div></div>
    ${slider('Turn the detectors apart', { min: 0, max: 90, step: 1, value: 45 })}
  </div>
  <div class="cx-slot" data-slot="b"></div>
</section>`;

/** A sphere in a dial. The bar is the detector: its blue end reads 0, its orange end reads 1. */
function station(kit) {
  const { THREE } = kit;
  const orb = createOrb(kit);
  orb.poles(-0.15, -0.15);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.02, 12, 160), kit.mat('steel'));
  const ticks = kit.instances(new THREE.BoxGeometry(0.008, 0.05, 0.012), 'steel', Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    return { p: [Math.sin(a) * 1.14, Math.cos(a) * 1.14, 0], r: [0, 0, -a], s: [1, i % 9 ? 0.6 : 1.5, 1] };
  }));
  const bar = kit.group(
    kit.rod([0, -1.2, 0], [0, 1.2, 0], 0.012, 'steel', 12),
    kit.at(kit.sphere(0.075, kit.paint(ZERO, { roughness: 0.3, emissive: 0.4 }), 24), 0, 1.2, 0),
    kit.at(kit.sphere(0.075, kit.paint(ONE, { roughness: 0.3, emissive: 0.4 }), 24), 0, -1.2, 0),
  );
  const choices = [0, 1].map(() => kit.group(kit.at(kit.sphere(0.036, kit.paint(0xf4f4f2, { emissive: 0.6 }), 16), 0, 1.2, 0)));
  const object = kit.group(orb.object, ring, ticks, bar, ...choices);
  return { object, orb, bar, choices };
}

export function mount(section) {
  const stage = openStage(section, { fov: 12 });
  const { view, kit } = stage;
  const rand = rng(77);
  const sides = [station(kit), station(kit)];
  sides.forEach((s) => view.root.add(s.object));
  const score = section.querySelector('.score');
  const digits = score.querySelectorAll('b i');
  const meter = score.querySelector('.meter');
  const tally = new ChshTally();
  let angle = Math.PI / 4;
  let set = settings(angle);
  let live = 0; // score shown, eased
  let owed = 0;
  let beat = 0.75;
  let pair = playPair(angle, rand);
  const arrow = new Vector3();

  onSlide(section, (deg, user) => {
    angle = (deg * Math.PI) / 180;
    set = settings(angle);
    tally.reset();
    for (let i = 0; i < 6000; i++) tally.add(playPair(angle, rand));
    if (user) stage.wake(4);
    return `${deg}°, theory ${chsh(angle).toFixed(2)}`;
  });
  live = tally.score();

  view.update = ({ dt }) => {
    stage.ambient(dt);
    // place each station over its slot, in the plane the camera faces
    const unit = 5.4 / stage.size.h; // world units per pixel
    const tall = 5.4 / (2 * Math.tan((12 * Math.PI) / 360));
    view.camera.position.set(0, 0, tall);
    for (let i = 0; i < 2; i++) {
      const r = i ? stage.rects.b : stage.rects.a;
      sides[i].object.position.set(r.x * unit, r.y * unit, 0);
      sides[i].object.scale.setScalar((r.w * unit) / 2.9);
      sides[i].object.rotation.set(0.16, i ? -0.42 : 0.42, 0);
    }

    beat += dt / BEAT;
    if (beat >= 1) { beat -= 1; pair = playPair(angle, rand); tally.add(pair); }
    for (let i = 0; i < 2; i++) {
      const s = sides[i];
      const angles = i ? set.b : set.a;
      const pick = i ? pair.j : pair.i;
      const bit = i ? pair.y : pair.x;
      for (let k = 0; k < 2; k++) {
        s.choices[k].rotation.z = -angles[k];
        s.choices[k].children[0].scale.setScalar(k === pick ? 0.6 : 1);
      }
      const want = -angles[pick];
      s.bar.rotation.z = dt ? damp(s.bar.rotation.z, want, 11, dt) : want;
      const len = ramp(beat, 0.36, 0.42) * (1 - ramp(beat, 0.86, 0.98)); // read, hold, gone
      const a = -s.bar.rotation.z + (bit ? Math.PI : 0);
      arrow.set(Math.sin(a) * len, 0, Math.cos(a) * len);
      s.orb.set(arrow);
      s.bar.children[1].scale.setScalar(1 + (bit ? 0 : 0.55 * len));
      s.bar.children[2].scale.setScalar(1 + (bit ? 0.55 * len : 0));
    }

    owed += dt * PER_SECOND;
    for (; owed >= 1; owed -= 1) if (tally.n < MOST) tally.add(playPair(angle, rand));
    live = dt ? damp(live, tally.score(), 6, dt) : tally.score();
    const text = Math.max(0, live).toFixed(2);
    for (let i = 0; i < 3; i++) { // skip the decimal point
      const c = text[i ? i + 1 : 0];
      if (digits[i].textContent !== c) digits[i].textContent = c;
    }
    meter.style.setProperty('--s', Math.max(0, live / 3).toFixed(4));
    score.classList.toggle('over', live > 2.005);
  };
  return stage.destroy;
}
