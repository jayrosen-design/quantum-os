// Shared by the seven scenes: a view whose camera follows an HTML placeholder, so CSS decides where the 3D sits.
import { Raycaster, Vector2, Vector3 } from 'three';
import { mountView, motion } from '../core/stage.js';
import { createKit } from '../core/kit.js';

/**
 * Opens a view on the section's canvas. Elements with data-slot="name" are placeholders: frame() points the camera so
 * that a subject at the origin, w by h units, fills one of them. No lens distortion, wherever the slot is.
 */
export function openStage(section, { fov = 22, ...options } = {}) {
  const canvas = section.querySelector('canvas');
  const view = mountView(canvas, { tone: 'dark', fov, fit: 0, ...options });
  const slots = Object.fromEntries([...section.querySelectorAll('[data-slot]')].map((s) => [s.dataset.slot, s]));
  const rects = Object.fromEntries(Object.keys(slots).map((k) => [k, { x: 0, y: 0, w: 1, h: 1 }]));
  const size = { w: 1, h: 1 };
  const dir = new Vector3();
  let awake = 0;

  const measure = () => {
    const c = canvas.getBoundingClientRect();
    size.w = c.width || 1;
    size.h = c.height || 1;
    Object.entries(slots).forEach(([k, s]) => {
      const r = s.getBoundingClientRect();
      Object.assign(rects[k], { // centre relative to the canvas centre, y upward, in CSS pixels
        x: r.left + r.width / 2 - c.left - c.width / 2, y: c.top + c.height / 2 - r.top - r.height / 2, w: r.width || 1, h: r.height || 1,
      });
    });
    view.invalidate();
  };
  const watch = new ResizeObserver(measure);
  watch.observe(section);
  Object.values(slots).forEach((s) => watch.observe(s));
  measure();

  const rest = (e) => { if (e.detail) { awake = 0; view.essential = false; } };
  window.addEventListener('motionchange', rest);

  return {
    view,
    kit: createKit('dark'),
    rects,
    size,
    /** Aim the camera along `from` (a direction) so that w × h units fill the slot. */
    frame(slot, w, h, from = [0, 0, 1]) {
      const r = rects[slot];
      const tall = Math.max((h * size.h) / r.h, (w * size.h) / r.w); // world height the whole canvas must show
      const away = tall / (2 * Math.tan((fov * Math.PI) / 360));
      view.target.set(0, 0, 0);
      view.camera.position.copy(dir.set(...from).normalize().multiplyScalar(away));
      view.shift[0] = r.x / size.w;
      view.shift[1] = r.y / size.h;
      return tall / size.h; // world units per pixel at the subject
    },
    /** Something the visitor started: keep running for a while even when ambient motion is off. */
    wake(seconds) { awake = Math.max(awake, seconds); view.essential = true; view.invalidate(); },
    /** Call once per frame. Returns the time step for ambient motion, which is zero when motion is paused. */
    ambient(dt) {
      if (awake > 0) {
        awake -= dt;
        if (awake <= 0) view.essential = false;
      }
      return motion.paused ? 0 : dt;
    },
    destroy() {
      watch.disconnect();
      window.removeEventListener('motionchange', rest);
      view.destroy();
    },
  };
}

const ray = new Raycaster();
const spot = new Vector2();
/** Ray through a pointer event, in the space of `object`: { origin, direction }. */
export function pointerRay(view, event, object) {
  const r = view.canvas.getBoundingClientRect();
  spot.set(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2);
  ray.setFromCamera(spot, view.camera);
  const origin = object.worldToLocal(ray.ray.origin.clone());
  const direction = object.worldToLocal(ray.ray.origin.clone().add(ray.ray.direction)).sub(origin).normalize();
  return { origin, direction };
}

const at = new Vector3();
/** Pin an HTML element to a point on a 3D object. Call from view.afterDraw. */
export function pin(view, node, object, x, y, z) {
  object.localToWorld(at.set(x, y, z));
  const p = view.project(at);
  node.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  return p;
}

/** Markup for the one slider a scene has. */
export const slider = (label, { min, max, step, value }) => `<div class="cx-range" style="--at:${(value - min) / (max - min)}"><span>${label}</span><output></output><input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${value}"></div>`;

/** Wire that slider: calls onValue(number) now and on every change, and shows whatever text it returns. */
export function onSlide(section, onValue) {
  const input = section.querySelector('.cx-range input');
  const out = section.querySelector('.cx-range output');
  const run = (user) => {
    const v = Number(input.value);
    input.closest('.cx-range').style.setProperty('--at', (v - input.min) / (input.max - input.min));
    const text = onValue(v, user);
    out.textContent = text;
    input.setAttribute('aria-valuetext', text);
  };
  input.addEventListener('input', () => run(true));
  run(false);
  return (v) => { input.value = v; run(false); };
}

export const percent = (p) => `${Math.round(p * 100)}%`;
