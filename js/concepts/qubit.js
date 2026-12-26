// Scene 1. One qubit, close up. The visitor turns its arrow and the odds follow.
import { Vector3 } from 'three';
import { clamp } from '../core/util.js';
import { odds } from './physics.js';
import { createOrb } from './orb.js';
import { openStage, percent, pin, pointerRay } from './stagecraft.js';

export const html = `
<section class="cx cx-qubit">
  <canvas role="img" aria-label="A glass sphere with a steel arrow inside. Straight up means 0, straight down means 1."></canvas>
  <div class="cx-copy">
    <h2 class="rise">A qubit holds a direction, not just a 0 or a 1</h2>
    <p>Think of an arrow that can point anywhere in a sphere. Straight up is 0. Straight down is 1. Everything between is a mix, and the tilt sets the odds of what you will read.</p>
  </div>
  <div class="cx-slot" data-slot="orb">
    <p class="odd zero"><span>Reads 0</span><b>50%</b></p>
    <p class="odd one"><span>Reads 1</span><b>50%</b></p>
  </div>
  <button type="button" class="tip" role="slider" aria-label="Arrow. Up and down keys tilt it, left and right turn it" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span>Drag the arrow</span></button>
</section>`;

export function mount(section) {
  const stage = openStage(section, { fov: 20 });
  const { view, kit } = stage;
  const orb = createOrb(kit, { fine: true });
  view.root.add(orb.object);
  const shadow = kit.rod([0, 0, 0], [1, 0, 0], 0.0035, kit.paint(0xaab4c8, { roughness: 0.7, emissive: 0.2 }), 6); // tip to axis
  view.root.add(shadow);

  const handle = section.querySelector('.tip');
  const [zero, one] = section.querySelectorAll('.odd b');
  let theta = 0.95;
  let phi = 0.5;
  let held = false; // the visitor has taken over
  let t = 0;
  let last = null;
  const a = new Vector3();
  const X = new Vector3(1, 0, 0);

  const show = () => {
    const now = odds(theta, phi);
    orb.set(now.arrow);
    orb.poles(now.p0, now.p1);
    const [x, y, z] = [now.arrow.x, now.arrow.z, -now.arrow.y];
    const r = Math.hypot(x, z);
    shadow.visible = r > 0.02;
    shadow.scale.y = Math.max(r, 0.001);
    shadow.position.set(x / 2, y, z / 2);
    if (r > 0.02) shadow.quaternion.setFromUnitVectors(kit.THREE.Object3D.DEFAULT_UP, a.set(x / r, 0, z / r));
    const text = percent(now.p0);
    if (text !== last) {
      last = text;
      zero.textContent = text;
      one.textContent = `${100 - parseInt(text, 10)}%`;
      handle.setAttribute('aria-valuenow', 100 - parseInt(text, 10));
      handle.setAttribute('aria-valuetext', `${text} chance of 0, ${one.textContent} chance of 1`);
    }
  };

  view.update = ({ dt }) => {
    const step = stage.ambient(dt);
    t += step;
    if (!held) {
      theta = 1.02 + 0.5 * Math.sin(t * 0.33 - 0.15);
      phi = 0.5 + t * 0.16;
    }
    view.root.rotation.y = 0.22 * Math.sin(t * 0.21);
    stage.frame('orb', 2.16, 2.16, [0, 0.3, 1]);
    show();
  };
  view.afterDraw = () => {
    const p = pin(view, handle, view.root, orb.tip.x, orb.tip.y, orb.tip.z);
    handle.classList.toggle('flip', p.x > view.size.w - 190);
  };

  const take = () => { held = true; handle.classList.add('used'); stage.wake(0.6); };
  let side = 0;
  const follow = (e) => {
    const { origin: o, direction: d } = pointerRay(view, e, view.root);
    const mid = -o.dot(d);
    const gap = 1 - (o.lengthSq() - mid * mid);
    a.copy(o).addScaledVector(d, mid + (gap > 0 ? side * Math.sqrt(gap) : 0)).normalize();
    theta = Math.acos(clamp(a.y, -1, 1));
    if (Math.hypot(a.x, a.z) > 1e-3) phi = Math.atan2(-a.z, a.x);
    take();
  };
  handle.addEventListener('pointerdown', (e) => {
    handle.setPointerCapture(e.pointerId);
    const { origin, direction } = pointerRay(view, e, view.root);
    side = X.copy(orb.tip).sub(origin).dot(direction) + origin.dot(direction) > 0 ? 1 : -1; // far or near half
    follow(e);
  });
  handle.addEventListener('pointermove', (e) => { if (handle.hasPointerCapture(e.pointerId)) follow(e); });
  handle.addEventListener('keydown', (e) => {
    const d = { ArrowUp: [-5, 0], ArrowDown: [5, 0], ArrowLeft: [0, -5], ArrowRight: [0, 5], Home: [-180, 0], End: [180, 0] }[e.key];
    if (!d) return;
    e.preventDefault();
    theta = clamp(theta + (d[0] * Math.PI) / 180, 0, Math.PI);
    phi += (d[1] * Math.PI) / 180;
    take();
  });
  return stage.destroy;
}
