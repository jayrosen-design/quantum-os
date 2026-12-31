// Wave Tank: a quantum particle as a wave on a 256 × 256 grid, the state 16 qubits could hold, with walls to run into.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { fieldTexture, toHalf } from '../../../core/field.js';
import { el, clamp, damp, lerp, phaseHex } from '../../../core/util.js';
import { lineChart } from '../../../core/charts.js';
import { rng } from '../../../quantum/sim.js';
import {
  corral, createTank, crystal, focus, landscape, packet, ring, screenPicker, slits, stadium, SIZE,
} from './physics.js';

const W = 4.6; // width of the tank in the scene
const PACE = 78; // steps of the simulation in a second
const RIPPLE = 0.085; // height of the tallest crest
const HILL = 0.62; // height of the likeliest place, when showing odds
const BUMP = 1.5; // height of a landscape bump, exaggerated so it shows
const MOST = 3000; // dots kept on the screen
const MID = SIZE / 2;
const place = (v) => (v / SIZE - 0.5) * W;

const beam = (p, more = {}) => packet({ x: 48, y: MID, p, sx: 13, sy: 34, ...more });

/** Every tank: what it says, its walls, its wave, and the one thing you can change about it. */
const SCENES = [
  {
    id: 'slits', label: 'Two gaps', p: 0.55, screen: true,
    line: 'One particle goes through both gaps at once. The two halves of its wave overlap and leave stripes.',
    knob: { name: 'Distance between the gaps', min: 30, max: 90, step: 4, value: 54, say: (v, p) => `${((v * p) / (2 * Math.PI)).toFixed(1)} waves` },
    make: (v) => ({ shapes: slits({ gap: v, width: 12 }) }),
  },
  {
    id: 'tunnel', label: 'Thin wall', p: 0.6, fastest: 0.7, screen: true, clear: true,
    line: 'This wall is higher than the particle has the energy to climb. Part of the wave leaks through anyway.',
    knob: { name: 'Thickness of the wall', min: 2, max: 12, step: 1, value: 5, say: (v, p) => `${((v * p) / (2 * Math.PI)).toFixed(2)} waves` },
    make: (v) => ({ shapes: [{ box: [116, MID, v, 2 * SIZE], v: 0.25 }] }),
  },
  {
    id: 'crystal', label: 'Crystal', p: 0.6, screen: true,
    line: 'Rows of atoms split the wave into a few clean beams. This is how the shapes of crystals are found.',
    knob: { name: 'Distance between atoms', min: 18, max: 34, step: 1, value: 25, say: (v, p) => `${((v * p) / (2 * Math.PI)).toFixed(1)} waves` },
    make: (v) => ({ shapes: crystal({ pitch: v }) }),
  },
  {
    id: 'rough', label: 'Rough ground', p: 0.6, screen: true,
    line: 'Gentle bumps, far too low to stop it, still gather the wave into branches like a river delta.',
    knob: { name: 'Height of each bump', min: 0.01, max: 0.06, step: 0.01, value: 0.04, say: (v, p) => `${Math.round((200 * v) / (p * p))}% of its energy` },
    make: (v, seed) => ({ smooth: landscape(rng(seed), { height: v }) }),
    wave: (p) => beam(p, { sx: 15, sy: 46 }),
  },
  {
    id: 'corral', label: 'Mirage', p: 0.65, laps: 5.2,
    line: 'A ring of atoms in the shape of an ellipse. What leaves one focus gathers again at the other.',
    knob: { name: 'Where it starts', min: 0, max: 1, step: 0.05, value: 1, say: (v) => (v > 0.98 ? 'at a focus' : v < 0.02 ? 'in the middle' : 'off the focus') },
    make: () => ({ shapes: corral(), open: false }),
    wave: (p, v) => ring({ x: MID - focus * v, y: MID, p, s: 9 }),
  },
  {
    id: 'stadium', label: 'Chaos', p: 0.65, laps: 9,
    line: 'A ball in a room this shape bounces in a way nobody can predict. Its wave fills the room with fine speckle.',
    knob: { name: 'Direction', min: 0, max: 90, step: 1, value: 27, say: (v) => `${v}°` },
    make: () => ({ shapes: stadium(), open: false }),
    wave: (p, v) => packet({ x: MID - 20, y: MID + 8, p: p * Math.cos((v * Math.PI) / 180), q: p * Math.sin((v * Math.PI) / 180), sx: 11 }),
  },
];

/** A small plan of a tank for its button. */
function plan({ shapes = [], smooth }) {
  const marks = shapes.map(({ box, post, v }) => (post
    ? `<circle cx="${post[0]}" cy="${post[1]}" r="${post[2] * 1.5}"/>`
    : `<rect x="${box[0] - Math.max(5, box[2] / 2)}" y="${box[1] - box[3] / 2}" width="${Math.max(10, box[2])}" height="${box[3]}"${v ? ' opacity=".5"' : ''}/>`));
  if (smooth) {
    for (let y = 16; y < SIZE; y += 20) for (let x = 60; x < SIZE; x += 20) marks.push(`<circle cx="${x}" cy="${y}" r="${clamp(4 + 60 * smooth(x, y), 1, 10).toFixed(1)}"/>`);
  }
  return `<svg viewBox="0 0 256 256" aria-hidden="true">${marks.join('')}</svg>`;
}

// ---------------------------------------------------------------- the surface
const LEVEL = `uniform sampler2D wave;uniform sampler2D ground;uniform float odds;varying vec2 cell;
  float level(vec2 u){vec2 w=texture2D(wave,u).rg;
    return mix(${RIPPLE.toFixed(3)}*w.x,${HILL.toFixed(2)}*dot(w,w),odds)+${BUMP.toFixed(2)}*texture2D(ground,u).r;}`;
const SURFACE = {
  vertex: 'vec3 transformed=position;cell=uv;transformed.y+=level(uv);',
  fragmentHead: `${LEVEL}uniform vec3 crest;uniform vec3 trough;uniform float fine;uniform mat3 normalMatrix;
    float rule(vec2 u,float k){vec2 g=abs(fract(u*k-.5)-.5)/fwidth(u*k);return 1.-min(min(g.x,g.y),1.);}`,
  normal: `float e=1./fine;float run=e*${(2 * W).toFixed(2)};
    normal=normalize(normalMatrix*normalize(vec3((level(cell-vec2(e,0.))-level(cell+vec2(e,0.)))/run,1.,(level(cell-vec2(0.,e))-level(cell+vec2(0.,e)))/run)));`,
  color: `vec2 w=texture2D(wave,cell).rg;float amp=length(w);
    float up=smoothstep(0.,.55,w.x),down=smoothstep(0.,.55,-w.x);
    vec3 ripples=crest*up+trough*down;
    float chance=1.-exp(-3.2*amp*amp);
    vec3 heat=mix(crest*.55,vec3(1.,.95,.86),chance*chance)*chance;
    vec3 tint=mix(ripples,heat,odds);
    float bright=mix(max(up,down),chance,odds);
    vec3 rest=vec3(.007,.011,.02)+vec3(.022,.032,.052)*rule(cell,16.)*(1.-smoothstep(.0,.15,amp));
    diffuseColor.rgb=mix(rest,tint,bright);`,
  glow: 'totalEmissiveRadiance+=tint*mix(.42*bright*bright,.55*chance,odds);',
};

function surface(n) {
  const uniforms = {
    wave: { value: null }, ground: { value: null }, fine: { value: n }, odds: { value: 0 },
    crest: { value: new THREE.Color(phaseHex(0, 0.68)) }, trough: { value: new THREE.Color(phaseHex(Math.PI, 0.72)) },
  };
  const material = new THREE.MeshStandardMaterial({ roughness: 0.27, metalness: 0.05, envMapIntensity: 0.75 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${LEVEL}`)
      .replace('#include <begin_vertex>', SURFACE.vertex);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SURFACE.fragmentHead}`)
      .replace('#include <color_fragment>', SURFACE.color)
      .replace('#include <normal_fragment_maps>', SURFACE.normal)
      .replace('#include <emissivemap_fragment>', SURFACE.glow);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, W, 255, 255).rotateX(-Math.PI / 2), material);
  const uv = mesh.geometry.attributes.uv; // the grid counts from the back, a plane from the front
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
const nextFrame = () => new Promise((done) => { requestAnimationFrame(done); });

function truth() {
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'The wave is computed exactly, up to the size of the grid: the Schrödinger equation for one particle in two dimensions, solved on 256 by 256 points, or 128 by 128 on slower devices. Dots are drawn with the odds the wave gives. Ripples show the real part of the wave and Odds its size squared, both scaled up as the wave thins out. The dots are spread up and down the screen only so you can see them. After a look, the wave restarts as a small round patch where the particle was found, as it would with a slightly blurry detector.'),
    el('p', {}, 'Each step here is a Fourier transform, a turn of the phases, and a transform back. That is ', link('https://arxiv.org/abs/0709.1704', 'the recipe a quantum computer would follow'), '. It would need 16 qubits for the 65,536 points, and its Fourier transform takes under a hundred gates.'),
    el('p', {}, 'For one particle an ordinary computer copes well. Every extra particle needs its own set of qubits, and multiplies the size of the ordinary calculation by 65,536. Reading the answer is the catch: each run of a quantum computer gives one dot, not the whole picture.'),
    el('p', {}, 'The mirage is a real one. In 2000 a team at IBM set cobalt atoms in an ellipse on copper, put one more at a focus, and ', link('https://doi.org/10.1038/35000508', 'saw its ghost at the other'), '. The branches are real too: they were ', link('https://doi.org/10.1038/35065553', 'photographed in electrons crossing a chip'), ' in 2001.'),
  );
}

// ---------------------------------------------------------------- the app
export function mount(root, os) {
  const small = window.matchMedia('(max-width: 620px)').matches || (navigator.hardwareConcurrency || 8) <= 2;
  const state = {
    scene: SCENES[0], knob: SCENES[0].knob.value, p: SCENES[0].p, seed: 7, drawn: [], drawing: false, playing: !motion.paused, dots: 0, queue: 0, odds: 0,
  };
  const rand = rng(20260);
  let tank = createTank(small ? 128 : 256);
  let pick = null; // draws places on the screen, once the odds are known
  let dead = false;
  let job = 0;

  // ---------------- markup
  const canvas = el('canvas', { 'aria-label': 'A wave moving across a tank. Drag to turn the tank.' });
  const title = el('h2');
  const line = el('p');
  const note = el('p.wv-found', { 'aria-live': 'polite' });
  const stage = el('div.app-stage.wv-stage', {}, canvas, el('div.app-over', {}, title, line), note);
  const button = (text, onclick, more = {}) => el('button.btn', { type: 'button', onclick, ...more }, text);
  const play = button('', () => setPlaying(!state.playing, true));
  const draw = button('Draw walls', () => setDrawing(!state.drawing), { 'aria-pressed': 'false' });
  const scenes = SCENES.map((s) => el('button', {
    type: 'button', onclick: () => choose(s), html: `${plan(s.make(s.knob.value, state.seed))}<span>${s.label}</span>`,
  }));
  const range = (min, max, step, oninput) => {
    const name = el('span');
    const out = el('output');
    const input = el('input', { type: 'range', min, max, step });
    input.addEventListener('input', () => oninput(Number(input.value)));
    return { node: el('label.field', {}, name, out, input), name, out, input };
  };
  const knob = range(0, 1, 1, (v) => { state.knob = v; rebuild(); });
  const speed = range(0.4, 0.9, 0.05, (v) => { state.p = v; rebuild(); });
  speed.name.textContent = 'Speed';
  const big = el('b');
  const bigWords = el('span');
  const landed = el('b');
  const landedWords = el('span');
  const fire = button('Send 1,000 more', () => { state.queue = Math.min(state.queue + 1000, MOST - state.dots); });
  const chartHost = el('div');
  const results = el('section', {}, el('h3'), el('div.stats', {}, el('div.stat', {}, big, bigWords), el('div.stat', {}, landed, landedWords)), chartHost, fire);
  const sights = [['Ripples', 0], ['Odds', 1]].map(([text, odds]) => el('button', { type: 'button', onclick: () => { state.odds = odds; sights.forEach((b, i) => b.setAttribute('aria-pressed', String(i === odds))); view.invalidate(); }, 'aria-pressed': String(odds === 0) }, text));
  const sight = el('div.seg', { role: 'group', 'aria-label': 'What the height shows' }, sights);
  const qubits = el('b');
  const points = el('span');
  root.replaceChildren(el('div.app-layout', {}, stage, el(
    'div.app-side', {},
    button('Look for the particle', look, { class: 'btn primary wv-look' }),
    el('div.btn-row', {}, button('Start again', () => relaunch()), play, draw),
    el('section', {}, el('h3', {}, 'What’s in its way'), el('div.wv-scenes', { role: 'group', 'aria-label': 'Tanks' }, scenes), knob.node, speed.node),
    results,
    el('section', {}, el('h3', {}, 'As a quantum computer sees it'), el('div.stats', {}, el('div.stat', {}, qubits, points)), sight, el('p.soft', {}, 'The particle is most likely to be found where the ripples are tallest. Blue crests and amber troughs are half a turn of phase apart.')),
    truth(),
  )));
  const chart = lineChart(chartHost, { label: 'Where particles land along the screen', min: 0, height: 170, xLabel: 'Place along the screen', yLabel: 'Share landing there, %' });

  // ---------------- scene
  const kit = createKit('dark');
  const view = mountView(canvas, { tone: 'dark', fov: 32, position: [-7.9, 5.4, 4.3], target: [0.1, 0.12, 0.02], fit: 1.04, drag: true, shadows: true, shift: [0, -0.02] });
  view.essential = false;
  const world = new THREE.Group();
  view.root.add(world);
  const water = surface(tank.n);
  const rim = [[0, -W / 2 - 0.05, W + 0.2, 0.1], [0, W / 2 + 0.05, W + 0.2, 0.1], [-W / 2 - 0.05, 0, 0.1, W], [W / 2 + 0.05, 0, 0.1, W]]
    .map(([x, z, w, d]) => kit.at(kit.box(w, 0.2, d, 'darkMetal', 0.03), x, -0.02, z));
  const walls = new THREE.Group();
  const mine = new THREE.Group();
  world.add(water.mesh, kit.at(kit.box(W + 0.2, 0.08, W + 0.2, 'black', 0.03), 0, -0.13, 0), ...rim, walls, mine);

  const plateGlass = kit.box(0.05, 1.15, W, kit.paint(0x8fa6c8, { roughness: 0.15, opacity: 0.16 }), 0.02);
  plateGlass.castShadow = false;
  const dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    map: kit.glow(0xffffff).material.map, color: new THREE.Color(0xffd08a).multiplyScalar(2.2), size: 0.115, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  dots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 3), 3));
  dots.frustumCulled = false;
  const screen = kit.group(kit.at(plateGlass, W / 2 + 0.02, 0.62, 0), kit.at(kit.box(0.09, 0.05, W + 0.06, 'black', 0.02), W / 2 + 0.02, 1.2, 0), dots);
  world.add(screen);
  const flash = kit.glow(0xfff1d6, 0.9, 0);
  const spot = kit.sphere(0.055, kit.paint(0xfff1d6, { emissive: 2.4 }), 24);
  const stem = kit.rod([0, 0, 0], [0, 0.9, 0], 0.006, kit.paint(0xfff1d6, { emissive: 1.2 }), 8);
  const pin = kit.group(kit.at(spot, 0, 0.92, 0), stem, kit.at(flash, 0, 0.92, 0));
  pin.visible = false;
  world.add(pin);

  const postShape = new THREE.LatheGeometry([[0, 0.5], [0.45, 0.47], [0.8, 0.36], [0.97, 0.18], [1, 0], [1, -0.6]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 24);
  postShape.userData.shared = true;
  const postMetal = kit.paint(0xd9a066, { metalness: 1, roughness: 0.26 });
  const ownMetal = kit.paint(0xe9edf2, { metalness: 0.2, roughness: 0.3 });
  const wallPaint = kit.paint(0xe8e6e0, { roughness: 0.42 });
  const thinPaint = kit.paint(0xb9d4ff, { roughness: 0.08, opacity: 0.3 });
  [postMetal, ownMetal, wallPaint, thinPaint].forEach((m) => { m.userData.shared = true; }); // kept while walls come and go
  const posts = (shapes, metal) => {
    const o = kit.instances(postShape, metal, shapes.map(({ post }) => ({ p: [place(post[0]), 0, place(post[1])], s: [(post[2] / SIZE) * W, 0.34, (post[2] / SIZE) * W] })));
    o.castShadow = true;
    return o;
  };
  const empty = (group) => { group.children.forEach((o) => { if (o.isInstancedMesh) o.dispose(); else o.geometry.dispose(); }); group.clear(); };
  function buildWalls({ shapes = [] }) {
    empty(walls);
    const round = shapes.filter((s) => s.post);
    if (round.length) walls.add(posts(round, postMetal));
    shapes.filter((s) => s.box).forEach(({ box }) => {
      const [from, to] = [box[1] - box[3] / 2, box[1] + box[3] / 2].map((y) => place(clamp(y, 0, SIZE)));
      const clear = state.scene.clear;
      const o = kit.box((box[2] / SIZE) * W, clear ? 0.62 : 0.46, to - from, clear ? thinPaint : wallPaint, 0.012);
      o.castShadow = !clear;
      walls.add(kit.at(o, place(box[0]), clear ? 0.3 : 0.2, (from + to) / 2));
    });
  }
  function showDrawn() {
    empty(mine);
    if (state.drawn.length) mine.add(posts(state.drawn, ownMetal));
  }

  // ---------------- textures
  let peak = 1; // wave height that is drawn at full height
  let first = 1;
  function fitTextures() {
    const { n } = tank;
    [water.uniforms.wave, water.uniforms.ground].forEach((u) => { if (u.value) u.value.dispose(); });
    water.uniforms.wave.value = fieldTexture(2, n, n);
    water.uniforms.ground.value = fieldTexture(1, n, n);
    water.uniforms.fine.value = n;
    tank.a = new Float32Array(n * n);
    tank.b = new Float32Array(n * n);
  }
  function showWave(dt) {
    const { re, im, a, b } = tank;
    let most = 0;
    for (let k = 0; k < re.length; k++) { const s = re[k] * re[k] + im[k] * im[k]; if (s > most) most = s; }
    most = Math.sqrt(most);
    if (!dt) { peak = most; first = most; }
    peak = Math.max(damp(peak, most, most > peak ? 9 : 2.2, dt), 0.13 * first);
    const f = 1 / peak;
    for (let k = 0; k < re.length; k++) { a[k] = re[k] * f; b[k] = im[k] * f; }
    const t = water.uniforms.wave.value;
    toHalf(t.image.data, a, b);
    t.needsUpdate = true;
  }
  function showGround(smooth) {
    const t = water.uniforms.ground.value;
    toHalf(t.image.data, smooth ? tank.height.map((v) => (v < 0.3 ? v : 0)) : tank.a.fill(0));
    t.needsUpdate = true;
  }

  // ---------------- running a tank
  const wave = () => (state.scene.wave ? state.scene.wave(state.p, state.knob) : beam(state.p));
  const setup = () => {
    const made = state.scene.make(state.knob, state.seed);
    return { ...made, shapes: [...(made.shapes || []), ...state.drawn] };
  };
  const plot = () => {
    if (!pick) return;
    const bins = 64;
    const series = [{ name: 'What the wave predicts', points: pick.odds.map((v, i) => [((i + 0.5) * SIZE) / bins, v]) }];
    if (state.dots > 50) series.push({ name: 'Dots so far', points: pick.count.map((c, i) => [((i + 0.5) * SIZE) / bins, (100 * c) / state.dots]) });
    chart.set(series);
  };

  /** Run a quick, coarser copy of the tank to the end, to know the odds before the wave you watch gets there. */
  async function scout(made) {
    job += 1;
    const mineNow = job;
    pick = null;
    big.textContent = '–';
    landed.textContent = '0';
    if (!state.scene.screen) return;
    const quick = createTank(128);
    quick.build(made);
    quick.launch(wave());
    let clock = performance.now();
    while (quick.norm() > 0.012 && quick.time < 900) {
      for (let i = 0; i < 4; i++) quick.step();
      if (performance.now() - clock > 8) {
        await nextFrame(); // eslint-disable-line no-await-in-loop
        if (dead || mineNow !== job) return;
        clock = performance.now();
      }
    }
    const total = quick.hits.reduce((a, b) => a + b, 0);
    pick = screenPicker(quick.hits, rand);
    pick.through = total;
    pick.odds = Array.from({ length: 64 }, (_, i) => (100 * (quick.hits[2 * i] + quick.hits[2 * i + 1])) / total);
    pick.count = new Array(64).fill(0);
    big.textContent = `${(100 * total).toFixed(total < 0.1 ? 1 : 0)}%`;
    if (state.queue === 0) state.queue = 1200;
    plot();
  }

  function relaunch(quiet) {
    tank.launch(wave());
    showWave(0);
    if (!quiet) { note.textContent = ''; pin.visible = false; }
    view.invalidate();
  }
  function rebuild() {
    const made = setup();
    tank.build(made);
    buildWalls({ shapes: state.scene.make(state.knob, state.seed).shapes });
    showDrawn();
    showGround(made.smooth);
    state.dots = 0;
    state.queue = 0;
    dots.geometry.setDrawRange(0, 0);
    knob.out.textContent = state.scene.knob.say(state.knob, state.p);
    speed.out.textContent = `waves ${(2 * Math.PI / state.p).toFixed(0)} points long`;
    relaunch();
    scout(made);
  }
  function choose(scene) {
    Object.assign(state, { scene, knob: scene.knob.value, p: scene.p, drawn: [] });
    scenes.forEach((b, i) => b.setAttribute('aria-pressed', String(SCENES[i] === scene)));
    title.textContent = scene.label;
    line.textContent = scene.line;
    knob.name.textContent = scene.knob.name;
    ['min', 'max', 'step'].forEach((k) => { knob.input[k] = scene.knob[k]; });
    knob.input.value = scene.knob.value;
    speed.input.max = scene.fastest || 0.9;
    speed.input.value = scene.p;
    screen.visible = Boolean(scene.screen);
    results.hidden = !scene.screen;
    results.firstChild.textContent = 'On the far screen';
    bigWords.textContent = 'of particles reach it';
    landedWords.textContent = 'have landed so far';
    rebuild();
    os.log(`Wave Tank: ${scene.label.toLowerCase()}, ${2 * Math.log2(tank.n)} qubits of grid`);
  }
  function setPlaying(on, byVisitor) {
    state.playing = on;
    if (byVisitor) view.essential = on;
    play.textContent = on ? 'Pause' : 'Play';
    view.invalidate();
  }
  function look() {
    const { x, y } = tank.look(rand);
    pin.position.set(place(x), 0, place(y));
    pin.visible = true;
    pin.userData.age = 0;
    note.textContent = 'Found. One look gives one place, and the rest of the wave is gone.';
    showWave(0);
    setPlaying(true, true);
  }

  // ---------------- drawing walls
  const ray = new THREE.Raycaster();
  const floor = new THREE.Plane();
  const hit = new THREE.Vector3();
  function pointOn(e) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), view.camera);
    floor.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0).applyQuaternion(world.getWorldQuaternion(new THREE.Quaternion())), world.getWorldPosition(new THREE.Vector3()));
    if (!ray.ray.intersectPlane(floor, hit)) return null;
    world.worldToLocal(hit);
    const [x, y] = [(hit.x / W + 0.5) * SIZE, (hit.z / W + 0.5) * SIZE];
    return x > 4 && x < SIZE - 4 && y > 4 && y < SIZE - 4 ? [x, y] : null;
  }
  let last = null;
  function dab(e) {
    const p = pointOn(e);
    if (!p) return;
    const from = last || p;
    const far = Math.hypot(p[0] - from[0], p[1] - from[1]);
    if (last && far < 7) return;
    const steps = Math.max(1, Math.round(far / 8));
    for (let i = 1; i <= steps && state.drawn.length < 220; i++) {
      const shape = { post: [lerp(from[0], p[0], i / steps), lerp(from[1], p[1], i / steps), 5] };
      state.drawn.push(shape);
      tank.add(shape);
    }
    last = p;
    showDrawn();
    view.invalidate();
  }
  const guard = (f) => (e) => { if (state.drawing) { e.stopImmediatePropagation(); f(e); } };
  canvas.addEventListener('pointerdown', guard((e) => { canvas.setPointerCapture(e.pointerId); last = null; state.stroke = true; dab(e); }), true);
  canvas.addEventListener('pointermove', guard((e) => { if (state.stroke) dab(e); }), true);
  const lift = guard(() => { if (state.stroke) { state.stroke = false; state.dots = 0; dots.geometry.setDrawRange(0, 0); scout(setup()); } });
  canvas.addEventListener('pointerup', lift, true);
  canvas.addEventListener('pointercancel', lift, true);
  function setDrawing(on) {
    state.drawing = on;
    draw.setAttribute('aria-pressed', String(on));
    draw.textContent = on ? 'Done drawing' : 'Draw walls';
    canvas.style.touchAction = on ? 'none' : 'pan-y';
    canvas.style.cursor = on ? 'crosshair' : 'grab';
    note.textContent = on ? 'Drag across the tank to build a wall. Choose the tank again to clear it.' : '';
  }

  // ---------------- every frame
  function addDots(howMany) {
    const at = dots.geometry.attributes.position;
    for (let i = 0; i < howMany && state.dots < MOST; i++) {
      const y = pick();
      at.setXYZ(state.dots, W / 2 - 0.02, 0.1 + 1.04 * rand(), place(y));
      pick.count[Math.min(63, Math.floor((y / SIZE) * 64))] += 1;
      state.dots += 1;
    }
    at.needsUpdate = true;
    dots.geometry.setDrawRange(0, state.dots);
  }
  let credit = 0;
  let cost = 0;
  let sinceChart = 0;
  let rest = 0;
  const finished = () => (state.scene.screen ? tank.norm() < 0.03 || tank.time > 900 : tank.time > (state.scene.laps * SIZE) / state.p);
  view.update = ({ dt }) => {
    view.root.rotation.set(view.spin.x, view.spin.y, 0);
    water.uniforms.odds.value = dt ? damp(water.uniforms.odds.value, state.odds, 5, dt) : state.odds;
    if (pin.visible) {
      pin.userData.age += dt;
      flash.material.opacity = 0.9 * Math.exp(-pin.userData.age * 1.6);
      if (pin.userData.age > 5 && !state.drawing) { pin.visible = false; note.textContent = ''; }
    }
    if (pick && state.queue > 0) {
      const k = Math.min(state.queue, Math.max(1, Math.round(420 * dt)));
      addDots(k);
      state.queue -= k;
    }
    sinceChart += dt;
    if (sinceChart > 0.4) {
      sinceChart = 0;
      landed.textContent = state.dots.toLocaleString('en-US');
      fire.disabled = !pick || state.dots + state.queue >= MOST;
      plot();
    }
    if (!state.playing || !dt) return;
    if (rest > 0) { rest -= dt; if (rest <= 0) relaunch(true); return; }
    credit = Math.min(2, credit + dt * PACE);
    const start = performance.now();
    while (credit >= 1) { tank.step(); credit -= 1; }
    cost = lerp(cost, performance.now() - start, 0.05);
    showWave(dt);
    if (cost > 15 && tank.n === 256) coarser();
    if (tank.time % 16 < 1 && finished()) rest = 0.9;
  };
  /** Slow device: carry on with a quarter of the points. */
  function coarser() {
    tank = createTank(128);
    cost = 0;
    fitTextures();
    describe();
    rebuild();
  }
  function describe() {
    qubits.textContent = `${2 * Math.log2(tank.n)} qubits`;
    points.textContent = `would hold this wave: one number for each of its ${(tank.n * tank.n).toLocaleString('en-US')} points`;
  }

  const onMotion = (e) => { if (!view.essential) setPlaying(!e.detail); };
  window.addEventListener('motionchange', onMotion);
  fitTextures();
  describe();
  setPlaying(state.playing);
  choose(state.scene);
  if (motion.paused) for (let i = 0; i < 95; i++) tank.step(); // something to look at when nothing moves
  showWave(0);

  return {
    setActive(on) { view.setActive(on); },
    destroy() {
      dead = true;
      window.removeEventListener('motionchange', onMotion);
      water.uniforms.wave.value.dispose();
      water.uniforms.ground.value.dispose();
      [postShape, postMetal, ownMetal, wallPaint, thinPaint].forEach((o) => o.dispose());
      view.destroy();
    },
  };
}
