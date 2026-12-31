// Superfluid: a tank of fluid with no friction, where whirlpools are threads that can be knotted.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { fieldTexture, phaseTexture, toHalf, volume } from '../../../core/field.js';
import { lineChart } from '../../../core/charts.js';
import { el, clamp, damp } from '../../../core/util.js';
import { rng } from '../../../quantum/sim.js';
import {
  CELL, GRID, STEP, createFluid, determinant, knot, linking, ring, tangle,
} from './physics.js';

const HALF = (GRID * CELL) / 2;
const REACH = HALF - 0.5;
const PACE = 9; // units of the fluid's own time for each second watched
const LOOK = 2; // how often to follow the threads, in the fluid's time

/** What the tank can start with. The fluid is multiplied by each pattern in turn. */
const SCENES = [
  { id: 'trefoil', label: 'Trefoil knot', line: 'A whirlpool tied in a knot, in a fluid with no friction. Watch what it does.', make: () => [knot(2, 3, 10.5, REACH)] },
  { id: 'links', label: 'Linked rings', line: 'Two whirlpool rings threaded through each other, like links in a chain.', make: () => [knot(2, 2, 10.5, REACH)] },
  { id: 'five', label: 'Five-lobed knot', line: 'A longer knot has further to go before it comes undone.', make: () => [knot(2, 5, 11, REACH)] },
  {
    id: 'leap', label: 'Leapfrog', line: 'The ring behind shrinks, speeds up and slips through the one in front. Then they swap.',
    make: () => [ring({ at: [0, 0, -15], size: 10.5, reach: REACH }), ring({ at: [0, 0, -8], size: 10.5, reach: REACH })],
  },
  {
    id: 'crash', label: 'Head-on crash', line: 'Two rings meet, spread out wide, then cut and rejoin into new ones.',
    make: () => [ring({ at: [1.5, 0, -13], size: 9, reach: REACH }), ring({ at: [-1.5, 0, 13], along: [0, 0, -1], size: 9, reach: REACH })],
  },
  { id: 'tangle', label: 'Tangle', line: 'Fluid stirred at random. The threads cross, cut and rejoin until few are left.', make: (rand) => [tangle(rand)], settle: 12 },
];
const KNOTS = { 1: 'One loop, no knot in it', 3: 'One trefoil knot', 5: 'One five-lobed knot' };

const MARCH = `uniform sampler3D psi;uniform sampler2D phases;uniform float slice;
  vec2 wave(vec3 p){return texture(psi,p*.5+.5).rg;}
  vec3 hue(vec2 w){return texture2D(phases,vec2(atan(w.y,w.x)/6.2831853,.5)).rgb;}
  float full(vec3 p){vec2 w=wave(p);return dot(w,w);}
  const float EDGE=.36;
  float solid(vec3 p){return smoothstep(EDGE+.3,EDGE-.1,full(p));}
  vec3 out_(vec3 p){float e=.026;vec2 x=vec2(e,0.);
    return vec3(full(p+x.xyy)-full(p-x.xyy),full(p+x.yxy)-full(p-x.yxy),full(p+x.yyx)-full(p-x.yyx));}
  vec4 march(vec3 from,vec3 ray,float near,float far,vec2 pixel){
    float base=.024,t=near,grain=fract(52.9829189*fract(dot(pixel,vec2(.06711056,.00583715))));
    float at=(slice-from.y)/ray.y;bool cut=abs(slice)<1.&&at>near&&at<far;
    vec4 sum=vec4(0.);float last=1.,back=t;
    for(int i=0;i<150&&t<far&&sum.a<.985;i++){
      if(cut&&t>at){ // the slice, coloured by phase, dark where the fluid is thin
        cut=false;vec2 w=wave(from+ray*at);float d=dot(w,w);
        float edge=smoothstep(1.,.985,max(abs(from.x+ray.x*at),abs(from.z+ray.z*at)));
        sum+=vec4(hue(w)*(.04+.8*d),1.)*.93*edge*(1.-sum.a);
      }
      vec3 p=from+ray*t;vec2 w=wave(p);float d=dot(w,w);
      if(d<EDGE&&(last>=EDGE)){
        float lo=back,hi=t;for(int k=0;k<5;k++){float m=.5*(lo+hi);if(full(from+ray*m)<EDGE)hi=m;else lo=m;}
        vec3 q=from+ray*hi;bool wall=i==0;
        vec3 n=wall?-ray:out_(q);
        float deep=clamp((hi-near)/(2.2),0.,1.);
        vec3 c=lit(hue(wave(q)),normalize(turn*n),normalize(turn*-ray),wall?0.:.85);
        if(!wall){ // other threads block some of the light: a soft shadow towards the lamp, and shade in the corners
          vec3 up=normalize(n),lamp=normalize(vec3(-.45,.8,.55)*turn);float open=1.,clear=1.;
          for(int k=1;k<=4;k++)open-=.3*solid(q+up*.05*float(k))/float(k);
          for(int k=1;k<=9;k++)clear=min(clear,1.-solid(q+up*.03+lamp*(.05*float(k)+.03*grain))*(1.-.07*float(k)));
          c*=open*mix(.42,1.,clear);
        }
        c*=mix(1.12,.5,deep);
        sum+=vec4(c,1.)*(1.-sum.a);break;
      }
      float gap=d-1.;
      float h=clamp((1.-abs(gap)*2.4)*.05,base*.6,.05); // short steps near a thread, long ones in still fluid
      float thin=max(-gap-.05,0.),thick=max(gap-.02,0.);
      float k=1.-exp(-h*(2.2*thin*thin+3.*thick));
      sum+=vec4(mix(hue(w)*.8,vec3(.62,.86,.92),step(0.,gap)),1.)*k*(1.-sum.a);
      last=d;back=t;t+=i==0?h*grain:h; // the first step differs from pixel to pixel, which hides the layers
    }
    return sum;
  }`;

const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
function truth() {
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'This solves the Gross–Pitaevskii equation, which describes a cloud of ultracold atoms that all share one quantum state, on 64 by 64 by 64 points. The total energy stays the same to within 1%. The threads are where the fluid is less than 36% full. The colour on them is the state’s phase: once round a thread, it goes through every colour exactly once. It can’t go round one and a half times, which is why a whirlpool can’t fade away. It can only shrink to nothing or meet another.'),
    el('p', {}, 'Simplified: the tank has no walls, so what leaves one side comes back on the other. The knots are tied by hand at the start. The knot’s name comes from following each thread and counting how it crosses itself.'),
    el('p', {}, 'In 2016 a team ', link('https://doi.org/10.1038/nphys3679', 'ran this equation for 1,458 different knots and links'), '. Every one untied itself, most along the same few paths.'),
    el('p', {}, 'A quantum computer would not run this equation as it stands, because it is an average over a huge number of atoms. It could follow the atoms themselves, which ordinary computers can’t. A related idea turns flowing fluid into a quantum wave: in 2024 a team ', link('https://doi.org/10.1038/s42005-024-01845-w', 'followed a fading vortex with ten qubits'), ' on a superconducting chip.'),
  );
}

/** What the threads are doing, in words. */
function describe(loops) {
  if (!loops.length) return 'No whirlpools left';
  const long = loops.reduce((s, l) => s + l.length3, 0) > 600;
  if (loops.length === 1 && !long) return loops[0].through ? 'One thread, right across the tank' : KNOTS[determinant(loops[0])] || 'One knot';
  if (loops.length === 2 && !long && !loops.some((l) => l.through)) {
    const tied = loops.map(determinant).find((d) => d > 1);
    if (tied) return `${KNOTS[tied]} and a ring`;
    return linking(...loops) ? 'Two rings, linked' : 'Two rings, not linked';
  }
  return `${loops.length} ${long ? 'threads' : 'rings'}`;
}

export function mount(root, os) {
  const state = { of: SCENES[0], playing: !motion.paused, owed: 0, looked: -1, slice: 0, speed: 1, cost: 5, ready: false };
  const rand = rng(41);
  const fluid = createFluid();
  let job = 0;
  let dead = false;
  let length = []; // [time, total length]

  // ---------------- markup
  const canvas = el('canvas', { 'aria-label': 'A tank of superfluid with whirlpool threads in it. Drag to turn it.' });
  const title = el('h2');
  const line = el('p');
  const now = el('p.vx-now', { role: 'status' });
  const button = (text, onclick, more = {}) => el('button.btn', { type: 'button', onclick, ...more }, text);
  const throwIn = button('Throw in a ring', () => shoot(), { class: 'btn primary vx-go' });
  const play = button('', () => setPlaying(!state.playing, true));
  const picks = SCENES.map((s) => button(s.label, () => choose(s, true), { class: 'btn vx-pick' }));
  const range = (name, min, max, step, value, words, oninput) => {
    const out = el('output', {}, words(value));
    const input = el('input', { type: 'range', min, max, step, value });
    input.addEventListener('input', () => { out.textContent = words(Number(input.value)); oninput(Number(input.value)); view.invalidate(); });
    return el('label.field', {}, el('span', {}, name), out, input);
  };
  const slice = range('Slice through the fluid', 0, 100, 1, 0, (v) => (v ? `${v}% up` : 'off'), (v) => { state.slice = v; });
  const speed = range('Speed', 0.2, 2, 0.2, 1, (v) => `${v.toFixed(1)} times`, (v) => { state.speed = v; });
  const chartHost = el('div');
  root.replaceChildren(el('div.app-layout', {}, el('div.app-stage.vx-stage', {}, canvas, el('div.app-over', {}, title, line), now), el(
    'div.app-side', {},
    throwIn,
    el('section', {}, el('h3', {}, 'Start with'), el('div.vx-picks', { role: 'group', 'aria-label': 'Starting shapes' }, picks)),
    el('section', {}, slice, speed, el('div.btn-row', {}, play, button('Start again', () => choose(state.of, true)))),
    el('section', {}, el('h3', {}, 'Total length of the threads'), chartHost, el('p.soft', {}, 'Measured in core widths. When threads cut and rejoin, a pulse of sound carries some of their energy away.')),
    truth(),
  )));
  const chart = lineChart(chartHost, { label: 'Total length of the whirlpool threads over time', min: 0, height: 160, xLabel: 'Time' });

  // ---------------- scene
  const view = mountView(canvas, { tone: 'dark', fov: 30, position: [0, 2.1, 6.6], target: [0, 0, 0], fit: 1, drag: true, dprCap: 1.25, shift: [0, -0.03] });
  const texture = fieldTexture(2, GRID, GRID, GRID);
  ['wrapS', 'wrapT', 'wrapR'].forEach((k) => { texture[k] = THREE.RepeatWrapping; });
  const uniforms = { psi: { value: texture }, phases: { value: phaseTexture() }, slice: { value: 9 } };
  const body = new THREE.Group();
  body.rotation.y = 0.3;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 2, 2)), new THREE.LineBasicMaterial({ color: 0xb8c9d6, transparent: true, opacity: 0.22 }));
  body.add(volume(uniforms, MARCH), edges);
  view.root.add(body);
  const upload = () => { toHalf(texture.image.data, fluid.re, fluid.im); texture.needsUpdate = true; };
  fluid.clear();
  upload(); // still fluid, until the first threads are tied

  // ---------------- the fluid
  /** Run a long job in short slices so the page keeps moving. Returns false if another job took over. */
  async function run(steps, mine) {
    let clock = performance.now();
    while (!steps.next().done) {
      if (performance.now() - clock > 12) {
        await new Promise((ok) => { requestAnimationFrame(ok); }); // eslint-disable-line no-await-in-loop
        if (dead || mine !== job) return false;
        clock = performance.now();
      }
    }
    return true;
  }
  async function choose(s, byVisitor) {
    job += 1;
    const mine = job;
    state.ready = false;
    state.of = s;
    title.textContent = s.label;
    line.textContent = s.line;
    now.textContent = 'Preparing the fluid';
    picks.forEach((b, i) => b.setAttribute('aria-pressed', String(SCENES[i] === s)));
    fluid.clear();
    for (const pattern of s.make(rand)) {
      if (!await run(fluid.imprint(pattern), mine)) return; // eslint-disable-line no-await-in-loop
    }
    if (!await run(fluid.settle(s.settle || 16), mine)) return;
    length = [];
    state.looked = -1;
    state.owed = 0;
    state.ready = true;
    look();
    upload();
    view.invalidate();
    if (byVisitor) setPlaying(true, true);
    os.log(`Superfluid: ${s.label.toLowerCase()}, ${(GRID ** 3).toLocaleString('en-US')} points`);
  }
  async function shoot() {
    if (!state.ready) return;
    throwIn.disabled = true;
    const turn = 2 * Math.PI * rand();
    const at = [HALF * 0.72 * Math.cos(turn), HALF * (0.5 * rand() - 0.25), HALF * 0.72 * Math.sin(turn)];
    const far = Math.hypot(...at);
    await run(fluid.imprint(ring({ at, along: at.map((v) => -v / far), size: 6.5, reach: REACH })), job);
    if (dead) return;
    throwIn.disabled = false;
    setPlaying(true, true);
  }
  function look() {
    const loops = fluid.threads();
    const total = loops.reduce((s, l) => s + l.length3, 0);
    state.looked = fluid.time;
    const words = describe(loops);
    if (now.textContent !== words) now.textContent = words;
    length.push([Number(fluid.time.toFixed(1)), Math.round(total)]);
    if (length.length > 240) length = length.filter((_, i) => i % 2 === 0);
    chart.set([{ name: 'Length', points: length }]);
  }
  function setPlaying(on, byVisitor) {
    state.playing = on;
    if (byVisitor) view.essential = on;
    play.textContent = on ? 'Pause' : 'Play';
    view.invalidate();
  }

  view.update = ({ dt }) => {
    view.root.rotation.set(view.spin.x, view.spin.y, 0);
    const goal = state.slice ? state.slice / 50 - 1 : 9;
    const u = uniforms.slice;
    u.value = goal > 1 || u.value > 1 || !dt ? clamp(goal, -0.995, 9) : damp(u.value, goal, 9, dt);
    if (!state.playing || !state.ready || !dt) return;
    body.rotation.y += dt * 0.09;
    state.owed += dt * PACE * state.speed;
    const most = clamp(Math.floor(14 / state.cost), 1, 3); // steps that fit in a frame on this device
    const clock = performance.now();
    let taken = 0;
    while (state.owed >= STEP && taken < most) { fluid.step(); state.owed -= STEP; taken += 1; }
    if (!taken) return;
    state.owed = Math.min(state.owed, STEP);
    state.cost = damp(state.cost, (performance.now() - clock) / taken, 2, 0.1);
    if (fluid.time - state.looked > LOOK) look(); else upload();
  };

  const onMotion = (e) => { if (!view.essential) setPlaying(!e.detail); };
  window.addEventListener('motionchange', onMotion);
  setPlaying(state.playing);
  choose(SCENES[0]);

  return {
    setActive(on) { view.setActive(on); },
    destroy() {
      dead = true;
      window.removeEventListener('motionchange', onMotion);
      texture.dispose();
      view.destroy();
    },
  };
}
