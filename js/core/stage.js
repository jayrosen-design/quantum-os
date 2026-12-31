// One shared WebGL renderer for the whole site. Every 3D view has its own ordinary <canvas> in the page, so it
// scrolls, clips and stacks like any element; the stage renders each visible view and copies the picture in.
import * as THREE from 'three';
import { clamp } from './util.js';
import { addDust } from './air.js';
import { mirror } from './floor.js';
import { createLens } from './lens.js';
import { skies, skyPicture, skyScene } from './sky.js';
import { detail, makeSurfaces } from './surface.js';

const GL = document.createElement('canvas');
const views = new Set();
const locked = new URLSearchParams(window.location.search).has('hq'); // dev screenshots: keep full resolution
let renderer = null;
let envs = null;
let lens = null;
let level = window.matchMedia('(pointer: coarse)').matches ? 1 : 2; // how much the camera does: see lens.js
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

// Scenes are lit for a picture with no upper limit: the toe of the tone curve is set here, the highlights in lens.js.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  /vec3 CustomToneMapping\( vec3 color \) \{[^}]*\}/,
  `vec3 CustomToneMapping(vec3 color){color*=toneMappingExposure;float x=min(color.r,min(color.g,color.b));return color-(x<.08?x-6.25*x*x:.04);}`,
);

// Soft shadows that are sharp where things touch and blur with distance, as they do under a real softbox. First find
// how far away the thing casting the shadow is, then average over an area that fits. shadowRadius carries two numbers:
// the width of the lamp after the point, and the quality level before it.
const SOFT_SHADOW = `
  float getShadow(sampler2D shadowMap,vec2 shadowMapSize,float shadowIntensity,float shadowBias,float shadowRadius,vec4 shadowCoord){
    vec3 c=shadowCoord.xyz/shadowCoord.w;c.z+=shadowBias;
    vec3 dx=dFdx(c),dy=dFdy(c);float area=dx.x*dy.y-dx.y*dy.x;
    vec2 lean=abs(area)<1e-12?vec2(0.):clamp(vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)/area,-1.5,1.5);
    if(c.x<=0.||c.x>=1.||c.y<=0.||c.y>=1.||c.z>1.)return 1.;
    float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,texel=1./shadowMapSize.x;
    float level=floor(shadowRadius),lamp=fract(shadowRadius),r=texel*2.,lit=0.,sure=1.;int count=5;
    if(level>.5){
      float wide=clamp(lamp*.12,texel*2.,.05),sum=0.,hits=0.;int looks=level>1.5?12:7;
      for(int i=0;i<looks;i++){
        float a=float(i)*2.3999632+turn;vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(looks))*wide;
        float d=textureLod(shadowMap,c.xy+o,0.).r;if(d<c.z+dot(lean,o)-.0006){sum+=d;hits+=1.;}
      }
      if(hits<.5)return 1.;
      r=clamp((c.z-sum/hits)*lamp,texel*1.3,.036);count=level>1.5?26:12;sure=smoothstep(0.,.3,hits/float(looks)); // few hits: the very edge
    }
    for(int i=0;i<count;i++){
      float a=float(i)*2.3999632+turn;vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(count))*r;
      lit+=step(c.z+dot(lean,o),textureLod(shadowMap,c.xy+o,0.).r);
    }
    return mix(1.,lit/float(count),shadowIntensity*sure);
  }`;
{
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const from = chunk.lastIndexOf('float getShadow( sampler2D shadowMap');
  const to = chunk.indexOf('#endif\n\t#if NUM_SUN_LIGHT_SHADOWS', from);
  THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, from)}${SOFT_SHADOW}\n\t${chunk.slice(to)}`;
}

function init() {
  if (renderer !== null) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: GL, antialias: false, alpha: true, powerPreference: 'high-performance',
    });
  } catch {
    renderer = false;
    document.documentElement.classList.add('no-webgl');
    return renderer;
  }
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap; // softened by our own getShadow above
  renderer.setScissorTest(true);
  GL.addEventListener('webglcontextlost', (e) => e.preventDefault());
  GL.addEventListener('webglcontextrestored', () => { envs = null; makeEnvs(); invalidateAll(); });
  lens = createLens(renderer);
  makeEnvs();
  return renderer;
}

function makeEnvs() {
  const pm = new THREE.PMREMGenerator(renderer);
  envs = {
    light: pm.fromScene(skyScene('light'), 0.008, 0.1, 100, { size: 512 }).texture,
    dark: pm.fromScene(skyScene('dark'), 0.006, 0.1, 100, { size: 512 }).texture,
  };
  ['light', 'dark'].forEach((tone) => { skies[tone].value = skyPicture(renderer, tone); });
  makeSurfaces(renderer);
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

function draw(v, real) {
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
  mirror.on = level > 1;
  detail.value = Math.min(level, 1);
  v.key.shadow.radius = level + LAMP;
  renderer.setClearColor(0x000000, 0);
  lens.develop(v, lens.shoot(v, canvas.width, canvas.height), canvas.width, canvas.height, level, real);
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
    draw(v, running ? raw : Infinity); // a still picture must not keep the motion blur of the jump that led to it
    drew += 1;
  });
  if (!locked && drew) { // on slow devices drop effects, then resolution, instead of frames
    slow = clamp(slow + (raw > 0.06 ? 3 : raw > 0.03 ? 1 : -0.5), 0, 40);
    if (slow >= 40 && (level > 0 || quality > 0.55)) { if (level > 0) level -= 1; else quality -= 0.15; slow = 0; }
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

const LAMP = 0.4; // width of the key light: blur per unit of depth, both as fractions of the shadow camera
const LOOKS = {
  dark: { ao: 0.9, reach: 1, glare: 0.38, knee: 1.05, shafts: 0, dust: 0, blur: 1, grade: 1 },
  light: { ao: 0.8, reach: 1, glare: 0.22, knee: 1.3, shafts: 0, dust: 0, blur: 1, grade: 1 },
};

/**
 * Start a 3D view on a canvas element.
 *
 * Options: tone 'light'|'dark' (picks studio lighting), fov, position, target, fit (the aspect ratio the shot was
 * framed for; narrower canvases step back), shift [x, y] (move the subject by a fraction of the canvas),
 * drag (visitors can turn view.root), essential (keep running when ambient motion is paused: only for something the
 * visitor started), shadows (true, or the size of the shadow map), exposure, dprCap, look, update({ t, dt, view }).
 * look sets the camera: ao, reach (how far ambient occlusion looks), glare, knee (how bright light must be to glare),
 * shafts (light in the air) and dust (both need shadows), blur (motion blur), grade. Each is a strength; 0 turns it off.
 *
 * Returns the view: { scene, root, camera, target, size, spin, invalidate(), project(vector3), destroy() }.
 * Put your model in view.root.
 */
export function mountView(canvas, {
  tone = 'dark', fov = 30, position = [0, 0.6, 10], target = [0, 0, 0], fit = 1, shift = [0, 0], drag = false,
  essential = false, shadows = false, exposure = 1, dprCap = 2, look = {}, update = null,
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
    key.shadow.mapSize.setScalar(shadows === true ? 1024 : shadows);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 24 });
  }
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 200);
  camera.position.set(...position);

  const v = {
    canvas, scene, root, camera, key, tone, update, fit, shift, exposure, dprCap, essential,
    look: { ...LOOKS[tone], ...look },
    memory: { last: new THREE.Matrix4(), fresh: false, w: 0, h: 0 }, // for motion blur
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
  if (shadows && v.look.dust) addDust(v);
  views.add(v);
  if (renderer) seen.observe(canvas);
  return v;
}
