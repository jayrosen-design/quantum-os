// The opening: a golden refrigerator on white, then one unbroken fall through it, onto the chip and into a qubit.
import * as THREE from 'three';
import { mountView } from '../../core/stage.js';
import { createKit } from '../../core/kit.js';
import { clamp, damp, lerp, ramp } from '../../core/util.js';
import { createStudio } from './studio.js';
import { buildChandelier, PLATES } from './chandelier.js';
import { buildChip } from './chip.js';
import { createStateOrb } from './state-orb.js';
import { STOPS, ORB, airAt, cameraAt, kelvinAt, nightAt, onScale, sayKelvin, saySize, sizeAt } from './stops.js';

const PACE = 1.05; // screens of scrolling per stop
const TICKS = [[300, '300 K'], [100, ''], [10, '10'], [1, '1'], [0.1, '0.1'], [0.01, '0.01']];
const at = (id) => STOPS.findIndex((s) => s.id === id);
const [CHIP_STOP, LAST] = [at('chip'), STOPS.length - 1];

export const html = `
<section class="dive" style="--stops:${STOPS.length - 1};--pace:${PACE}">
  <div class="dive-stage">
    <canvas role="img" aria-label="The golden inside of a dilution refrigerator: six round plates hang one below the other, joined by hundreds of thin metal cables, with a quantum chip at the bottom."></canvas>
    <div class="dive-veil"></div>
    <div class="dive-text">
      <p class="dive-count" aria-hidden="true"><b></b><span></span></p>
      <div class="dive-words">${STOPS.slice(1).map((s) => `<div class="dive-say"><h2><span class="sr">${s.mm ? '' : `${s.kelvin} kelvin. `}</span>${s.title}</h2><p>${s.text}</p></div>`).join('')}</div>
    </div>
    <div class="dive-scale" aria-hidden="true">
      <i></i><b></b>
      ${TICKS.map(([k, t]) => `<span style="left:${(onScale(k) * 100).toFixed(2)}%">${t}</span>`).join('')}
      <span class="space" style="left:${(onScale(2.7) * 100).toFixed(2)}%">Outer space</span>
    </div>
  </div>
  <div class="hero">
    <h1>Inside quantum computers</h1>
    <p>A quantum chip hangs at the bottom of this refrigerator. Scroll to fall in.</p>
  </div>
</section>`;

function starField() {
  const n = 1400;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let seed = 11;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    const y = rand() * 1.7 - 0.85;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * 40, y * 40, Math.sin(a) * r * 40], i * 3);
    const b = 0.12 + rand() ** 5 * 0.88;
    const warm = rand();
    col.set([b * lerp(0.8, 1, warm), b * 0.92, b * lerp(1, 0.85, warm)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.9, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
}

export function mount(section) {
  const stage = section.querySelector('.dive-stage');
  const hero = section.querySelector('.hero');
  const count = section.querySelector('.dive-count');
  const [number, unit] = count.children;
  const says = [...section.querySelectorAll('.dive-say')];
  const scale = section.querySelector('.dive-scale');
  const phone = window.matchMedia('(max-width: 860px) and (orientation: portrait)'); // as in home.css

  const kit = createKit('light');
  const studio = createStudio(PLATES);
  const chandelier = buildChandelier(kit, studio);
  const chip = buildChip(kit, studio);
  chandelier.payload.add(chip.object);
  const orb = createStateOrb();
  orb.object.position.set(...ORB.at);
  orb.object.scale.setScalar(ORB.r);
  const aura = createKit('dark').glow(0x8ea8ff, 1, 0);
  aura.position.set(...ORB.at);
  chip.junction.add(aura, orb.object);
  const stars = starField();

  const view = mountView(section.querySelector('canvas'), { tone: 'light', fov: 28, fit: 0, dprCap: 1.75 });
  view.key.intensity = 0; // the studio shader does all the lighting
  view.scene.add(stars);
  view.root.add(chandelier.object);
  const u = studio.uniforms;
  const cam = { look: [0, 0, 0], far: 1, turn: 0, tilt: 0, haze: 0 };
  const solid = [chandelier.object, ...chip.object.children.filter((o) => o !== chip.junction)];

  const target = () => clamp((-section.getBoundingClientRect().top / stage.offsetHeight) / PACE, 0, LAST);
  let s = target();
  let idle = 0;
  let drawn = 0;

  view.update = ({ t, dt }) => {
    const now = performance.now();
    s = dt && now - drawn < 400 ? damp(s, target(), 7, dt) : target(); // after time off screen, go straight there
    drawn = now;
    if (Math.abs(s - target()) < 1e-4) s = target();
    cameraAt(s, cam);
    const aspect = view.size.w / view.size.h;
    const narrow = 1 - ramp(aspect, 0.75, 1.25);
    const deep = ramp(s, CHIP_STOP - 1, CHIP_STOP);

    // stand back on tall screens, but let the plates run off the sides
    const back = lerp(1, lerp(1.32, 1.75, deep), narrow) * lerp(1, 0.98, narrow * (1 - ramp(s, 0, 0.8)));
    cam.look[1] = lerp(cam.look[1], -1.35, narrow * (1 - ramp(s, 0, 0.9))); // on a phone the chip hangs just above the title
    const far = cam.far * back;
    view.target.set(...cam.look);
    const flat = Math.cos(cam.tilt) * far;
    view.camera.position.set(cam.look[0] + Math.sin(cam.turn) * flat, cam.look[1] + Math.sin(cam.tilt) * far, cam.look[2] + Math.cos(cam.turn) * flat);
    view.camera.near = far * 0.03;
    view.camera.far = 90;
    const open = 1 - ramp(s, 0.1, 0.9);
    view.shift[0] = 0.215 * (1 - narrow);
    view.shift[1] = lerp(0, lerp(0.17, 0.06, open), narrow);

    // it turns slowly by itself at the top; the turn unwinds as the fall begins
    idle = (idle + dt * 0.11) % (Math.PI * 2);
    const own = ((idle + Math.PI) % (Math.PI * 2)) - Math.PI;
    const spin = own * (1 - ramp(s, 0.15, 1.6));
    view.root.rotation.y = spin;
    u.uSpin.value = -spin;
    u.uTurn.value.set(Math.cos(cam.turn), Math.sin(cam.turn));
    const night = nightAt(s);
    u.uNight.value = night;
    u.uSweep.value = Math.sin(s * 2.4) * 0.8;
    u.uAir.value.setRGB(...airAt(s), THREE.LinearSRGBColorSpace); // already in screen colour
    const gone = ramp(s, LAST - 0.72, LAST - 0.3);
    u.uHaze.value.set(far * 1.02, far * 1.9, cam.haze, gone);
    solid.forEach((o) => { if (o !== chandelier.object) o.visible = gone < 0.999; });
    chandelier.object.children.forEach((o) => { if (o !== chandelier.payload) o.visible = s < LAST - 1.5; });
    stars.visible = night > 0.01 && s < CHIP_STOP;
    stars.material.opacity = night * (1 - 0.86 * ramp(s, CHIP_STOP - 3.6, CHIP_STOP - 2.2));

    const pixel = (view.canvas.height / 900) * lerp(1, 0.62, narrow); // so dots keep their size on any screen
    // the pairs swing through the junction, then only the state is left
    const close = ramp(s, LAST - 1.7, LAST - 1.05) * (1 - ramp(s, LAST - 0.6, LAST - 0.2));
    chip.halo.material.opacity = close * 0.55;
    chip.metal.visible = gone < 0.999;
    chip.pairs.visible = close > 0.01;
    chip.pairs.material.uniforms.k.value = close;
    chip.pairs.material.uniforms.t.value = t;
    chip.pairs.material.uniforms.size.value = pixel * 15;
    const lit = ramp(s, LAST - 0.66, LAST - 0.08);
    orb.object.visible = lit > 0.001;
    aura.visible = orb.object.visible;
    orb.uniforms.k.value = lit;
    orb.uniforms.size.value = pixel * 5.6;
    orb.set(Math.PI / 2, 0.7 + t * 0.32);
    aura.scale.setScalar(ORB.r * 5.4);
    aura.material.opacity = 0.2 * lit;
  };

  // Words, numbers and colour follow the page itself, so they work without 3D and with motion paused.
  let shown = '';
  const paint = () => {
    const p = target();
    const air = airAt(p);
    section.style.setProperty('--ground', `rgb(${air.map((v) => Math.round(v * 255)).join(' ')})`);
    section.classList.toggle('dark', air[1] < 0.46);
    hero.style.opacity = 1 - (phone.matches ? ramp(p, 0.06, 0.24) : ramp(p, 0.3, 0.62)); // on a phone the chip drops past the title
    says.forEach((n, i) => {
      const d = p - (i + 1);
      const on = i === says.length - 1 ? ramp(d, -0.4, -0.24) : ramp(d, -0.4, -0.26) * (1 - ramp(d, 0.24, 0.38));
      n.style.opacity = on;
      n.style.transform = `translateY(${(clamp(-d, -0.5, 0.5) * 56).toFixed(1)}px)`;
    });
    const sizing = p > CHIP_STOP - 0.5;
    const [n, un] = sizing ? saySize(sizeAt(p)) : [sayKelvin(kelvinAt(p)), 'K'];
    if (n + un !== shown) { shown = n + un; number.textContent = n; unit.textContent = un; }
    const change = Math.min(1, Math.abs(p - (CHIP_STOP - 0.5)) / 0.16);
    stage.style.setProperty('--veil', ramp(p, 0.4, 0.8).toFixed(3));
    count.style.opacity = ramp(p, 0.55, 0.8) * change * (1 - ramp(p, LAST - 0.55, LAST - 0.35));
    scale.style.opacity = ramp(p, 0.55, 0.8) * (1 - ramp(p, CHIP_STOP - 0.7, CHIP_STOP - 0.45));
    scale.style.setProperty('--at', onScale(kelvinAt(p)).toFixed(4));
  };
  let queued = 0;
  const onScroll = () => {
    view.invalidate();
    if (!queued) queued = requestAnimationFrame(() => { queued = 0; paint(); });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  paint();
  return () => {
    cancelAnimationFrame(queued);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    view.destroy();
  };
}
