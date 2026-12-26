// One shared WebGL renderer for the whole site. Every 3D view has its own ordinary <canvas> in the page, so it
// scrolls, clips and stacks like any element; the stage renders each visible view and copies the picture in.
import * as THREE from 'three';
import { clamp } from './util.js';

const GL = document.createElement('canvas');
const views = new Set();
const locked = new URLSearchParams(window.location.search).has('hq'); // dev screenshots: keep full resolution
let renderer = null;
let envs = null;
let frame = 0;
let last = 0;
let quality = 1;
let slow = 0;

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Global motion state. Ambient animation stops when the visitor prefers reduced motion or presses pause. */
export const motion = {
  paused: reducedQuery.matches,
  set(paused) {
    motion.paused = paused;
    document.documentElement.classList.toggle('motion-paused', paused);
    window.dispatchEvent(new CustomEvent('motionchange', { detail: paused }));
    invalidateAll();
  },
};
document.documentElement.classList.toggle('motion-paused', motion.paused);
reducedQuery.addEventListener('change', (e) => motion.set(e.matches));

function studio(tone) {
  const s = new THREE.Scene();
  const light = tone === 'light';
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
    new THREE.MeshBasicMaterial({ color: light ? 0xb9bcc2 : 0x0c0d10, side: THREE.BackSide }),
  );
  s.add(room);
  const panel = (x, y, z, w, h, k, tint = 0xffffff) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  if (light) {
    panel(0, 14, 2, 16, 12, 5);
    panel(-14, 3, 5, 5, 16, 5);
    panel(14, 2, 4, 3, 16, 3.4);
    panel(5, 1, 15, 3, 12, 0.02); // black flags give polished metal its dark edges
    panel(-6, 0, 15, 2, 12, 0.02);
    panel(0, -13, 0, 18, 18, 0.7, 0xf4efe6);
    panel(0, 2, -15, 5, 18, 0.05);
  } else {
    panel(0, 15, 0, 9, 7, 7);
    panel(-13, 4, 5, 2, 15, 9);
    panel(13, 1, 3, 1.4, 16, 6, 0xdfeaff);
    panel(4, 2, -14, 8, 3, 3);
    panel(0, -14, 5, 9, 4, 0.5);
  }
  return s;
}

function init() {
  if (renderer !== null) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: GL, antialias: true, alpha: true, powerPreference: 'high-performance',
    });
  } catch {
    renderer = false;
    document.documentElement.classList.add('no-webgl');
    return renderer;
  }
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setScissorTest(true);
  GL.addEventListener('webglcontextlost', (e) => e.preventDefault());
  GL.addEventListener('webglcontextrestored', () => { envs = null; makeEnvs(); invalidateAll(); });
  makeEnvs();
  return renderer;
}

function makeEnvs() {
  const pm = new THREE.PMREMGenerator(renderer);
  envs = {
    light: pm.fromScene(studio('light'), 0.015).texture,
    dark: pm.fromScene(studio('dark'), 0.01).texture,
  };
  pm.dispose();
  views.forEach((v) => { v.scene.environment = envs[v.tone]; });
}

function resize(v) {
  const r = v.canvas.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const dpr = Math.min(window.devicePixelRatio || 1, v.dprCap) * quality;
  const w = Math.max(1, Math.round(r.width * dpr));
  const h = Math.max(1, Math.round(r.height * dpr));
  v.size.w = r.width;
  v.size.h = r.height;
  if (v.canvas.width !== w || v.canvas.height !== h) {
    v.canvas.width = w;
    v.canvas.height = h;
    v.dirty = true;
  }
  if (GL.width < w || GL.height < h) renderer.setSize(Math.max(GL.width, w), Math.max(GL.height, h), false);
  return true;
}

function draw(v) {
  const { camera, canvas } = v;
  const { w, h } = v.size;
  const aspect = w / h;
  const dir = camera.position.clone().sub(v.target);
  const fit = Math.max(1, v.fit / aspect); // step back on tall screens so the subject still fits
  const home = camera.position.clone();
  camera.position.copy(v.target).addScaledVector(dir, fit);
  camera.lookAt(v.target);
  camera.aspect = aspect;
  camera.setViewOffset(w, h, -v.shift[0] * w, v.shift[1] * h, w, h); // also updates the projection
  camera.updateMatrixWorld();
  renderer.toneMappingExposure = v.exposure;
  renderer.setViewport(0, 0, canvas.width, canvas.height);
  renderer.setScissor(0, 0, canvas.width, canvas.height);
  renderer.setClearColor(0x000000, 0);
  renderer.render(v.scene, camera);
  v.ctx2d.clearRect(0, 0, canvas.width, canvas.height);
  v.ctx2d.drawImage(
    GL, 0, GL.height - canvas.height, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height,
  );
  if (v.afterDraw) v.afterDraw(v);
  camera.position.copy(home);
  v.dirty = false;
}

function tick(now) {
  frame = 0;
  const raw = (now - last) / 1000;
  const dt = clamp(raw, 0, 0.05); // the first frame can be stamped slightly before `last`
  last = now;
  let drew = 0;
  views.forEach((v) => {
    if (!v.visible || !v.active) return;
    if (!resize(v)) return;
    const running = v.essential || !motion.paused;
    if (!running && !v.dirty) return;
    const step = running ? dt : 0;
    v.t += step;
    v.key.shadow.needsUpdate = !running || v.count % 3 === 0; // drawing the shadows costs as much as drawing the model
    v.count += 1;
    if (v.update) v.update({ t: v.t, dt: step, view: v });
    draw(v);
    drew += 1;
  });
  if (!locked && drew && raw < 0.5) { // drop resolution on slow devices instead of dropping frames
    slow = clamp(slow + (raw > 0.03 ? 1 : -0.5), 0, 40);
    if (slow >= 40 && quality > 0.55) { quality -= 0.15; slow = 0; }
  }
  if ([...views].some((v) => v.visible && v.active)) schedule();
}

function schedule() {
  if (!frame && renderer) frame = requestAnimationFrame(tick);
}

function invalidateAll() {
  views.forEach((v) => { v.dirty = true; });
  schedule();
}
window.addEventListener('resize', invalidateAll);

const seen = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    const v = [...views].find((x) => x.canvas === e.target);
    if (!v) return;
    v.visible = e.isIntersecting;
    v.dirty = true;
  });
  last = performance.now();
  schedule();
}, { rootMargin: '80px' });

function addDrag(v) {
  const c = v.canvas;
  c.tabIndex = 0;
  c.style.touchAction = 'pan-y';
  c.style.cursor = 'grab';
  let from = null;
  const turn = (dx, dy) => {
    v.spin.y += dx;
    v.spin.x = clamp(v.spin.x + dy, -0.7, 0.7);
    v.invalidate();
  };
  const on = {
    pointerdown: (e) => { from = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; },
    pointermove: (e) => {
      if (!from) return;
      turn((e.clientX - from[0]) * 0.008, (e.clientY - from[1]) * 0.005);
      from = [e.clientX, e.clientY];
    },
    pointerup: () => { from = null; c.style.cursor = 'grab'; },
    pointercancel: () => { from = null; c.style.cursor = 'grab'; },
    keydown: (e) => {
      const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
      if (!d) return;
      e.preventDefault();
      turn(...d);
    },
  };
  Object.entries(on).forEach(([k, f]) => c.addEventListener(k, f));
}

/**
 * Start a 3D view on a canvas element.
 *
 * Options: tone 'light'|'dark' (picks studio lighting), fov, position, target, fit (the aspect ratio the shot was
 * framed for; narrower canvases step back), shift [x, y] (move the subject by a fraction of the canvas),
 * drag (visitors can turn view.root), essential (keep running when ambient motion is paused: only for something the
 * visitor started), shadows, exposure, dprCap, update({ t, dt, view }).
 *
 * Returns the view: { scene, root, camera, target, size, spin, invalidate(), project(vector3), destroy() }.
 * Put your model in view.root.
 */
export function mountView(canvas, {
  tone = 'dark', fov = 30, position = [0, 0.6, 10], target = [0, 0, 0], fit = 1, shift = [0, 0], drag = false,
  essential = false, shadows = false, exposure = 1, dprCap = 2, update = null,
} = {}) {
  init();
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  if (envs) scene.environment = envs[tone];
  scene.environmentIntensity = tone === 'light' ? 1.05 : 1;
  const key = new THREE.DirectionalLight(0xffffff, tone === 'light' ? 1.5 : 1.1);
  key.position.set(-4, 8, 6);
  if (shadows) {
    key.castShadow = true;
    key.shadow.autoUpdate = false; // tick() asks for them
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 24 });
  }
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 200);
  camera.position.set(...position);

  const v = {
    canvas, scene, root, camera, key, tone, update, fit, shift, exposure, dprCap, essential,
    target: new THREE.Vector3(...target),
    ctx2d: canvas.getContext('2d'),
    size: { w: 0, h: 0 },
    spin: new THREE.Euler(),
    t: 0,
    count: 0,
    visible: false,
    active: true,
    dirty: true,
    invalidate() { v.dirty = true; schedule(); },
    setActive(on) { v.active = on; if (on) v.invalidate(); },
    /** World position → CSS pixels inside the canvas, for HTML labels. Call it from afterDraw. */
    project(p) {
      const q = p.clone().project(camera);
      return { x: (q.x * 0.5 + 0.5) * v.size.w, y: (-q.y * 0.5 + 0.5) * v.size.h, behind: q.z > 1 };
    },
    destroy() {
      views.delete(v);
      seen.unobserve(canvas);
      scene.traverse((o) => {
        if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose(); // its matrices and colours are buffers of their own
        [o.material].flat().forEach((m) => {
          if (!m || m.userData.shared) return;
          Object.values(m).forEach((x) => { if (x && x.isTexture && !x.userData.shared) x.dispose(); });
          m.dispose();
        });
      });
      if (shadows && key.shadow.map) key.shadow.map.dispose();
    },
  };
  if (drag) {
    addDrag(v);
    const inner = v.update;
    v.update = (s) => { root.rotation.set(v.spin.x, v.spin.y, 0); if (inner) inner(s); };
  }
  views.add(v);
  if (renderer) seen.observe(canvas);
  return v;
}
