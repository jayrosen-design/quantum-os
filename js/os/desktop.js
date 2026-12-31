// The desktop of Bloch OS: the live wallpaper and the window manager. The shell (shell.js) supplies the apps.
import * as THREE from 'three';
import { motion, mountView } from '../core/stage.js';
import { clamp, damp, el } from '../core/util.js';
import { store } from './apps/monitor/system.js';
import { GLYPH, icon } from './icons.js';

/** Small screens get the phone layout: apps fill the screen. css/os.css uses the same query. */
const small = window.matchMedia('(max-width: 759.98px), (max-height: 479.98px)');
export const phone = () => small.matches;

/* Wallpaper: raked sand around two stones. The furrows are ψ = Σ cos(k·r − φ)/√(1 + r/a), the sum of two circular
   waves, evaluated at every pixel; where the waves cancel, the sand lies flat. */
const SAND = `
uniform vec2 res; uniform vec4 stones; uniform float phase; uniform float day;
const float K = 150.0;
const vec3 SUN = vec3(-0.565, 0.602, 0.565);
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float layers(vec2 p) { float s = 0.0, k = 0.5; for (int i = 0; i < 5; i++) { s += k * soft(p); p = p * 2.13 + 7.7; k *= 0.52; } return s; }
vec3 ripple(vec2 p, vec2 s) {
  vec2 d = p - s; float r = length(d) + 1e-4; float a = 1.0 / sqrt(1.0 + r * 2.6); float f = K * r - phase;
  return a * vec3(cos(f), -sin(f) * d / r);
}
float height(vec2 p) { return ripple(p, stones.xy).x + ripple(p, stones.zw).x; }
float rock(vec2 p, vec2 s, float size) {
  vec2 d = p - s; float th = atan(d.y, d.x);
  return length(d * vec2(1.0, 1.16)) / (size * (1.0 + 0.07 * sin(th * 2.0 + size * 90.0) + 0.045 * sin(th * 3.0 + 1.3)));
}
/** Sand under a stone: its shadow, sharp where it starts and soft at the far end, and the dark crease where they touch. */
float shelter(vec2 p, vec2 s, float size) {
  float dark = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = float(i) / 8.0, wide = 0.05 + 0.42 * k;
    float q = rock(p + SUN.xy * size * 1.25 * k, s, size) / sqrt(1.02 - 0.72 * k * k);
    dark = max(dark, smoothstep(1.0 + wide, 1.0 - wide, q) * (1.0 - 0.35 * k));
  }
  return (1.0 - 0.74 * dark) * (1.0 - 0.55 * smoothstep(1.5, 0.96, rock(p, s, size)));
}
vec3 basalt(vec3 ground, vec2 p, vec2 s, float size) {
  float q = rock(p, s, size);
  if (q > 1.0) return ground;
  vec2 d = (p - s) / size, u = d * 2.4 + size * 60.0;
  float e = 0.03, rough = layers(u), pits = smoothstep(0.62, 0.8, soft(u * 9.0));
  vec2 bump = vec2(layers(u + vec2(e, 0.0)) - rough, layers(u + vec2(0.0, e)) - rough) / e;
  vec3 n = normalize(vec3(d * 1.05 - bump * 0.16, sqrt(max(0.02, 1.0 - min(q * q, 1.0))) * 1.25));
  float key = max(0.0, dot(n, SUN)), up = 0.5 + 0.5 * n.z;
  float shine = pow(max(0.0, dot(n, normalize(SUN + vec3(0.0, 0.0, 1.0)))), 26.0) * (0.25 + 0.75 * rough);
  vec3 skin = mix(vec3(0.150, 0.138, 0.130), vec3(0.330, 0.300, 0.270), rough) * (1.0 - 0.45 * pits);
  vec3 stone = skin * (0.42 * up + 1.75 * key * key) + vec3(0.42, 0.36, 0.29) * shine;
  stone += vec3(0.20, 0.155, 0.110) * smoothstep(0.55, 1.0, q) * (1.0 - up) * 1.4; // light thrown up by the sand
  return mix(ground, stone, smoothstep(1.0, 0.975, q));
}
void main() {
  vec2 p = gl_FragCoord.xy / res.y;
  vec2 c = vec2(0.5 * res.x / res.y, 0.5);
  vec3 h = ripple(p, stones.xy) + ripple(p, stones.zw);
  // Every grain of sand leans its own way and has its own colour.
  vec2 fine = floor(p * 620.0), coarse = floor(p * 330.0 + 0.5);
  vec2 lean = vec2(hash(fine), hash(fine + 9.1)) + vec2(hash(coarse + 3.3), hash(coarse + 5.7)) - 1.0;
  float drift = layers(p * 5.0) - 0.48;
  vec3 n = normalize(vec3(-h.yz * 0.8 + lean * 0.14 + drift * 0.35, 1.0));
  float lit = dot(n, SUN);
  // Ridges shade the furrows behind them.
  float ridge = 0.0;
  for (int i = 1; i <= 5; i++) { float s = 0.0042 * float(i); ridge = max(ridge, height(p + SUN.xy * s) - h.x - s * 105.0); }
  float shade = 1.0 - 0.30 * smoothstep(0.0, 1.1, ridge);
  float hollow = 0.90 + 0.10 * smoothstep(-1.6, 0.6, h.x); // less sky reaches the bottom of a furrow
  float pool = 1.0 - smoothstep(0.1, 1.25, length((p - c - vec2(-0.32, 0.26)) * vec2(0.78, 1.0)));
  vec3 low = vec3(0.150, 0.124, 0.104);
  vec3 mid = vec3(0.475, 0.395, 0.312);
  vec3 top = vec3(0.900, 0.775, 0.610);
  float k = clamp(lit * 0.66 * shade * hollow + 0.105, 0.0, 1.0);
  vec3 col = k < 0.5 ? mix(low, mid, k * 2.0) : mix(mid, top, k * 2.0 - 1.0);
  float kind = hash(fine + 21.0);
  col *= kind > 0.93 ? vec3(0.80, 0.77, 0.77) : kind < 0.08 ? vec3(1.09, 1.08, 1.06) : vec3(1.0); // dark minerals, pale quartz
  float glint = step(0.9985, hash(fine + 40.0)) * pow(0.5 + 0.5 * sin(phase * 1.3 + hash(fine) * 60.0), 6.0);
  float size = res.x < res.y * 0.8 ? 0.62 : 1.0;
  float open = shelter(p, stones.xy, 0.058 * size) * shelter(p, stones.zw, 0.041 * size);
  col = (col + vec3(1.0, 0.90, 0.74) * glint * 0.85 * lit) * mix(0.34, 1.0, pool) * open;
  col = basalt(col, p, stones.xy, 0.058 * size);
  col = basalt(col, p, stones.zw, 0.041 * size);
  gl_FragColor = vec4(col * day, 1.0);
}`;

/** Live wallpaper on a canvas. rest(true) lets it glide to a stop, which frees the graphics card for an app. */
export function mountWallpaper(canvas) {
  const uniforms = {
    res: { value: new THREE.Vector2(1, 1) }, stones: { value: new THREE.Vector4() }, phase: { value: 0 }, day: { value: 1 },
  };
  let resting = false;
  let speed = 1;
  let time = 40;
  const place = (view) => {
    uniforms.res.value.set(canvas.width, canvas.height);
    const wide = canvas.width / canvas.height;
    const a = time * 0.021;
    const tall = wide < 0.8;
    uniforms.stones.value.set(
      wide * (tall ? 0.3 : 0.135) + 0.03 * Math.cos(a), (tall ? 0.34 : 0.3) + 0.035 * Math.sin(a * 1.3),
      wide * (tall ? 0.74 : 0.885) + 0.03 * Math.sin(a * 0.9), (tall ? 0.72 : 0.7) + 0.04 * Math.cos(a * 1.1),
    );
    uniforms.phase.value = time * 0.32;
    if (resting && speed < 0.02) view.setActive(false);
  };
  const view = mountView(canvas, {
    dprCap: 1.5, look: { ao: 0, blur: 0 },
    update: ({ dt }) => {
      speed = damp(speed, resting ? 0 : 1, 2.2, dt);
      time += dt * speed;
    },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SAND, depthTest: false, depthWrite: false,
  }));
  quad.frustumCulled = false;
  quad.onBeforeRender = () => place(view);
  view.scene.add(quad);
  const wake = () => view.setActive(true);
  window.addEventListener('resize', wake);
  window.addEventListener('motionchange', wake);
  return {
    rest(on) { resting = on; if (!on) wake(); },
    destroy() {
      window.removeEventListener('resize', wake);
      window.removeEventListener('motionchange', wake);
      view.destroy();
    },
  };
}

const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const MIN_W = 380;
const MIN_H = 300;
const GAP = 10;

/**
 * Window manager. layer is the positioned element that holds the windows. hooks:
 *   dock() → height kept free at the bottom; focus(id | null); list() after windows open, close or hide;
 *   covered(on) when a window fills the screen; target(id) → element a minimised window shrinks into.
 */
export function createWindows(layer, hooks) {
  const wins = new Map();
  const saved = store.read().windows || {};
  let depth = 10;
  let active = null;
  let opened = 0;
  let menu = null;
  const ghost = el('div.os-ghost', { hidden: true });
  layer.append(ghost);

  const area = () => ({ w: layer.clientWidth, h: layer.clientHeight, work: layer.clientHeight - hooks.dock() });
  const still = () => motion.paused || !layer.animate;

  function rectOf(w) {
    const a = area();
    const half = Math.floor((a.w - GAP * 3) / 2);
    if (phone() || w.mode === 'max') return { x: 0, y: 0, w: a.w, h: a.h };
    if (w.mode === 'left') return { x: GAP, y: GAP, w: half, h: a.work - GAP * 2 };
    if (w.mode === 'right') return { x: a.w - GAP - half, y: GAP, w: half, h: a.work - GAP * 2 };
    const r = w.rect;
    const width = clamp(r.w, Math.min(MIN_W, a.w), a.w - GAP * 2);
    const height = clamp(r.h, Math.min(MIN_H, a.h), a.h - GAP * 2);
    return { x: clamp(r.x, 90 - width, a.w - 90), y: clamp(r.y, 0, a.h - 48), w: width, h: height }; // part of the title bar always stays in reach
  }

  /** Pull a window fully onto the desktop when it was placed for a bigger one. */
  function tuck(w) {
    if (phone()) return;
    const a = area();
    const r = rectOf({ ...w, mode: 'normal' });
    w.rect.x = clamp(w.rect.x, GAP, Math.max(GAP, a.w - r.w - GAP));
    w.rect.y = clamp(w.rect.y, 0, Math.max(GAP, a.h - r.h - GAP));
  }

  function paint(w) {
    const r = rectOf(w);
    w.el.style.width = `${r.w}px`;
    w.el.style.height = `${r.h}px`;
    w.el.style.translate = `${r.x}px ${r.y}px`;
    w.el.dataset.mode = phone() ? 'phone' : w.mode;
    const full = w.mode === 'max' || w.mode === 'left' || w.mode === 'right';
    w.maxButton.innerHTML = full ? GLYPH.restore : GLYPH.max;
    w.maxButton.setAttribute('aria-label', full ? 'Restore size' : 'Maximise');
    w.maxButton.title = w.maxButton.getAttribute('aria-label');
  }

  /** Show the change of shape as one quick move, without laying the app out again on every frame. */
  function glide(w, from) {
    if (still()) return;
    const to = w.el.getBoundingClientRect();
    if (!to.width || !from.width) return;
    w.el.animate([
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
      { transform: 'none' },
    ], { duration: 230, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  function keep(w) {
    saved[w.id] = { ...w.rect, mode: w.mode };
    store.write({ windows: saved });
  }

  const stack = () => [...wins.values()].filter((w) => !w.min).sort((a, b) => b.z - a.z);

  /** Work out what can be seen, and pause every app that can't. */
  function sync() {
    const order = stack();
    const cover = order.findIndex((w) => phone() || w.mode === 'max');
    wins.forEach((w) => {
      const place = order.indexOf(w);
      const seen = place >= 0 && (cover < 0 || place <= cover);
      if (w.el.hidden !== !seen && !w.leaving) w.el.hidden = !seen;
      if (w.live && w.running !== seen) {
        w.running = seen;
        if (w.live.setActive) w.live.setActive(seen);
      }
    });
    hooks.covered(!phone() && order.length > 0 && order[0].mode === 'max');
    hooks.list();
  }

  function mark(w) {
    active = w;
    wins.forEach((x) => x.el.classList.toggle('front', x === w));
    hooks.focus(w ? w.id : null);
  }

  function focus(id, { take = true } = {}) {
    const w = wins.get(id);
    if (!w) return;
    if (w.min) {
      w.min = false;
      w.el.hidden = false;
      paint(w);
      const icon = hooks.target(id);
      if (icon) glide(w, icon.getBoundingClientRect());
    }
    if (active !== w || w.z !== depth) {
      depth += 1;
      w.z = depth;
      w.el.style.zIndex = depth;
      mark(w);
    }
    sync();
    if (take && !w.el.contains(document.activeElement)) w.el.focus({ preventScroll: true });
  }

  /** After a window goes away, the one beneath comes forward; with none left, focus goes to the dock. */
  function fallBack(id) {
    const [next] = stack();
    if (next) { focus(next.id); return; }
    mark(null);
    sync();
    const icon = hooks.target(id);
    if (icon) icon.focus({ preventScroll: true });
  }

  function minimise(id) {
    const w = wins.get(id);
    if (!w || w.min) return;
    w.min = true;
    const icon = hooks.target(id);
    const done = () => { w.leaving = false; w.el.hidden = w.min; w.el.inert = false; };
    if (still() || !icon) done();
    else {
      const from = w.el.getBoundingClientRect();
      const to = icon.getBoundingClientRect();
      w.leaving = true;
      w.el.inert = true;
      w.el.animate([
        { transform: 'none', opacity: 1 },
        { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`, opacity: 0.1 },
      ], { duration: 240, easing: 'cubic-bezier(.4,0,.7,.2)' }).finished.then(done, done);
    }
    fallBack(id);
  }

  /** Put every window away and show the desktop, or the home screen on a phone. */
  function home() {
    stack().forEach((w) => { w.min = true; w.el.hidden = true; });
    mark(null);
    sync();
  }

  function close(id) {
    const w = wins.get(id);
    if (!w) return;
    wins.delete(id);
    if (w.live && w.live.destroy) w.live.destroy();
    w.closed = true;
    if (still()) w.el.remove();
    else {
      w.el.inert = true;
      w.el.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 130, easing: 'ease-in' }).finished.then(() => w.el.remove(), () => w.el.remove());
    }
    fallBack(id);
  }

  function setMode(id, mode) {
    const w = wins.get(id);
    if (!w || phone() || w.mode === mode) return;
    const from = w.el.getBoundingClientRect();
    w.mode = mode;
    paint(w);
    glide(w, from);
    keep(w);
    sync();
  }
  const toggleMax = (id) => setMode(id, wins.get(id).mode === 'normal' ? 'max' : 'normal');

  /** Follow one pointer from press to release. */
  function track(target, e, move, end) {
    target.setPointerCapture(e.pointerId);
    const stop = (ev) => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', stop);
      target.removeEventListener('pointercancel', stop);
      layer.classList.remove('busy');
      end(ev);
    };
    layer.classList.add('busy');
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', stop);
    target.addEventListener('pointercancel', stop);
  }

  function snapAt(e) {
    const box = layer.getBoundingClientRect();
    const edge = e.pointerType === 'touch' ? 26 : 10;
    if (e.clientX - box.left < edge) return 'left';
    if (box.right - e.clientX < edge) return 'right';
    if (e.clientY - box.top < 4) return 'max';
    return null;
  }

  function startMove(w, e) {
    if (e.button !== 0 || e.target.closest('button') || phone()) return;
    const a = [e.clientX, e.clientY];
    let origin = rectOf(w);
    let moved = false;
    let snap = null;
    track(w.bar, e, (ev) => {
      const [dx, dy] = [ev.clientX - a[0], ev.clientY - a[1]];
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved && w.mode !== 'normal') { // pulled out of its snapped place: back to its own size, under the pointer
        const box = layer.getBoundingClientRect();
        const width = Math.min(w.rect.w, area().w - GAP * 2);
        const share = clamp((a[0] - box.left - origin.x) / origin.w, 0.12, 0.88);
        w.mode = 'normal';
        origin = { x: a[0] - box.left - width * share, y: origin.y, w: w.rect.w, h: w.rect.h };
        sync();
      }
      moved = true;
      w.rect = { ...w.rect, w: origin.w, h: origin.h, x: origin.x + dx, y: Math.max(0, origin.y + dy) };
      paint(w);
      snap = snapAt(ev);
      ghost.hidden = !snap;
      if (snap) {
        const r = rectOf({ mode: snap });
        const inset = snap === 'max' ? GAP : 0;
        ghost.style.cssText = `width:${r.w - inset * 2}px;height:${r.h - inset * 2}px;translate:${r.x + inset}px ${r.y + inset}px;z-index:${w.z}`;
      }
    }, (ev) => {
      ghost.hidden = true;
      if (!moved) return;
      const r = rectOf(w);
      w.rect = { ...w.rect, x: r.x, y: r.y };
      if (snap && ev.type === 'pointerup') { w.rect = { ...w.rect, x: clamp(r.x, GAP, area().w - r.w - GAP), y: Math.max(GAP, r.y) }; setMode(w.id, snap); }
      keep(w);
      sync();
    });
  }

  const stretch = (o, dir, dx, dy) => {
    const r = { ...o };
    const a = area();
    if (dir.includes('e')) r.w = clamp(o.w + dx, MIN_W, a.w - GAP * 2);
    if (dir.includes('s')) r.h = clamp(o.h + dy, MIN_H, a.h - GAP * 2);
    if (dir.includes('w')) { r.w = clamp(o.w - dx, MIN_W, a.w - GAP * 2); r.x = o.x + o.w - r.w; }
    if (dir.includes('n')) { r.h = clamp(o.h - dy, MIN_H, o.y + o.h); r.y = o.y + o.h - r.h; }
    return r;
  };

  function startResize(w, dir, handle, e) {
    if (e.button !== 0 || phone()) return;
    e.preventDefault();
    const a = [e.clientX, e.clientY];
    const origin = rectOf(w);
    w.mode = 'normal';
    track(handle, e, (ev) => { w.rect = stretch(origin, dir, ev.clientX - a[0], ev.clientY - a[1]); paint(w); }, () => { w.rect = rectOf(w); paint(w); keep(w); sync(); });
  }

  /** Move or resize with the arrow keys until Enter or Escape. */
  function byKeys(w, kind) {
    const before = { rect: { ...w.rect }, mode: w.mode };
    w.rect = rectOf(w);
    w.mode = 'normal';
    paint(w);
    w.el.focus();
    w.el.classList.add('keyed');
    hooks.say(`${kind === 'move' ? 'Move' : 'Resize'} with the arrow keys. Enter keeps it, Escape undoes it.`);
    const onKey = (e) => {
      const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
      if (d) {
        w.rect = kind === 'move' ? { ...w.rect, x: w.rect.x + d[0], y: w.rect.y + d[1] } : stretch(w.rect, 'se', ...d);
        w.rect = { ...w.rect, ...rectOf(w) };
        paint(w);
      } else if (e.key === 'Escape') { Object.assign(w, before); paint(w); }
      if (d || e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); }
      if (!d) stop();
    };
    const stop = () => {
      w.el.removeEventListener('keydown', onKey, true);
      w.el.removeEventListener('focusout', stop);
      w.el.classList.remove('keyed');
      keep(w);
      sync();
    };
    w.el.addEventListener('keydown', onKey, true);
    w.el.addEventListener('focusout', stop);
  }

  function closeMenu(back = false) {
    if (!menu) return;
    const { node, button, off } = menu;
    menu = null;
    off();
    node.remove();
    button.setAttribute('aria-expanded', 'false');
    if (back) button.focus();
  }

  function openMenu(w, button) {
    const was = menu && menu.button === button;
    closeMenu();
    if (was) return;
    const items = phone() ? [['Go to the home screen', home], ['Close', () => close(w.id)]] : [
      ['Left half', () => setMode(w.id, 'left')], ['Right half', () => setMode(w.id, 'right')],
      [w.mode === 'normal' ? 'Maximise' : 'Restore size', () => toggleMax(w.id)],
      ['Move with the keyboard', () => byKeys(w, 'move')], ['Resize with the keyboard', () => byKeys(w, 'resize')],
      ['Minimise', () => minimise(w.id)], ['Close', () => close(w.id)],
    ];
    const node = el('div.os-menu', { role: 'menu', 'aria-label': `${w.app.name} window` }, items.map(([label, act]) => el('button', {
      type: 'button', role: 'menuitem', tabindex: -1, onclick: () => { closeMenu(true); act(); },
    }, label)));
    const buttons = [...node.children];
    node.addEventListener('keydown', (e) => {
      const i = buttons.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: buttons.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); buttons[(to + buttons.length) % buttons.length].focus(); }
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    });
    const outside = (e) => { if (!node.contains(e.target) && !button.contains(e.target)) closeMenu(); };
    document.addEventListener('pointerdown', outside, true);
    menu = { node, button, off: () => document.removeEventListener('pointerdown', outside, true) };
    button.setAttribute('aria-expanded', 'true');
    w.el.append(node);
    buttons[0].focus();
  }

  function firstRect(app) {
    const a = area();
    const w = Math.min(app.w, a.w - GAP * 4);
    const h = Math.min(app.h, a.work - GAP * 2);
    const step = (opened % 6) * 30;
    opened += 1;
    return { x: clamp((a.w - w) / 2 + step, GAP, a.w - w - GAP), y: clamp((a.work - h) / 2 + step, GAP, Math.max(GAP, a.work - h - GAP)), w, h };
  }

  /** Create a window for an app and return it. fill(body) is called by the shell to load the app into it. */
  function open(app) {
    const title = `win-${app.id}`;
    const tool = (name, label, act) => el(`button.${name}`, { type: 'button', 'aria-label': label, title: label, onclick: act, html: GLYPH[name] });
    const menuButton = el('button.os-win-icon', {
      type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `${app.name} window menu`, html: icon(app.id), onclick: () => openMenu(w, menuButton),
    });
    const maxButton = tool('max', 'Maximise', () => toggleMax(app.id));
    const bar = el(
      'header.os-win-bar', {}, menuButton, el('h2', { id: title }, app.name),
      el('div.os-win-tools', {}, tool('min', 'Minimise', () => minimise(app.id)), maxButton, tool('close', 'Close', () => close(app.id))),
    );
    const body = el('div.os-win-body');
    const node = el('section.os-win', { role: 'dialog', 'aria-labelledby': title, tabindex: -1 }, bar, body);
    const w = {
      id: app.id, app, el: node, bar, body, maxButton, mode: 'normal', rect: null, min: false, z: 0, live: null, running: true, closed: false,
    };
    const old = saved[app.id];
    if (old && Number.isFinite(old.x + old.y + old.w + old.h)) {
      w.rect = { x: old.x, y: old.y, w: old.w, h: old.h };
      w.mode = ['max', 'left', 'right'].includes(old.mode) ? old.mode : 'normal';
    } else w.rect = firstRect(app);
    HANDLES.forEach((dir) => {
      const handle = el(`i.os-grip.${dir}`, { 'aria-hidden': 'true' });
      handle.addEventListener('pointerdown', (e) => startResize(w, dir, handle, e));
      node.append(handle);
    });
    bar.addEventListener('pointerdown', (e) => startMove(w, e));
    bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button') && !phone()) toggleMax(app.id); });
    node.addEventListener('pointerdown', () => focus(app.id, { take: false }), true);
    node.addEventListener('focusin', () => { if (!w.closed && !w.min && active !== w) focus(app.id, { take: false }); });
    wins.set(app.id, w);
    layer.append(node);
    tuck(w);
    paint(w);
    if (!still()) node.animate([{ opacity: 0, transform: 'translateY(14px) scale(.965)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    focus(app.id);
    return w;
  }

  const onResize = () => { closeMenu(); wins.forEach((w) => { tuck(w); paint(w); }); sync(); };
  window.addEventListener('resize', onResize);

  return {
    open, focus, close, minimise, home, setMode, wins,
    get active() { return active; },
    top: () => stack()[0] || null,
    /** Bring the lowest visible window to the front, so repeating it walks through all of them. */
    next() { const all = stack(); if (all.length) focus(all[all.length - 1].id); },
    destroy() {
      window.removeEventListener('resize', onResize);
      closeMenu();
      wins.forEach((w) => { w.closed = true; if (w.live && w.live.destroy) w.live.destroy(); });
      wins.clear();
    },
  };
}
