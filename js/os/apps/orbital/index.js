// Electron Cloud: the states of a hydrogen atom, computed exactly and drawn as solid light you can cut open and measure.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { fieldTexture, phaseTexture, toHalf, volume } from '../../../core/field.js';
import { el, damp } from '../../../core/util.js';
import { rng } from '../../../quantum/sim.js';
import {
  BOHR, GRID, TICK, createCloud, electronvolts, energy, lap, petals, planet, reach, wavelength,
} from './physics.js';

const SHOTS = 14000; // measurements shown at once
const LIFE = 2.4; // seconds before a dot is measured afresh
const one = (n, l, m) => [{ n, l, m, re: 1 }];

/** The gallery. pace: seconds for one beat or lap. */
const STATES = [
  {
    id: 'light', label: 'Giving off light', parts: [{ n: 1, l: 0, m: 0, re: 1 }, { n: 2, l: 1, m: 1, re: 1 }], half: 11, pace: 3.4,
    line: 'Halfway between two levels, the cloud swings round the nucleus like a tiny aerial. That is an atom giving off ultraviolet light.',
  },
  {
    id: 'planet', label: 'Like a planet', parts: planet(), half: 640, carrier: 17, pace: 3.4, lap: lap(18),
    line: 'Eleven states added up put the electron in one place, on an orbit. It smears right round by the third lap, then partly gathers again on the sixth.',
  },
  { id: 'flower', label: 'Ten petals', parts: petals(6, 5, 5), line: 'Two electron waves go round in opposite directions and make a standing wave with ten petals.' },
  { id: 'dumbbell', label: 'Ring and lobes', parts: one(3, 2, 0), line: 'The state chemists call 3d z². Blue and amber parts are half a turn of phase apart.' },
  { id: 'cube', label: 'Eight lobes', parts: petals(4, 3, 2), line: 'One of the seven 4f states. Metals with electrons like these make the strongest magnets.' },
  { id: 'onion', label: 'Nested shells', parts: one(5, 1, 0), cut: 150, line: 'Shells inside shells, with gaps where the electron is never found. The cut shows them.' },
  { id: 'current', label: 'A ring current', parts: one(5, 4, 4), spin: 5.5, line: 'The phase runs four times round the ring. The electron flows round for ever, and nothing pushes it.' },
  {
    id: 'leap', label: 'Between shapes', parts: [{ n: 3, l: 2, m: 0, re: 1 }, { n: 4, l: 3, m: 0, re: 1 }], half: 33, pace: 4,
    line: 'A mix of a 3d and a 4f state. The electron surges up and down as it gives off infrared light.',
  },
];
const LETTER = 'spdfgh';
const SCALE = 1.16;

const MARCH = `uniform sampler3D psi;uniform sampler2D phases;uniform float top;uniform float cut;uniform float dim;uniform float fine;
  vec2 wave(vec3 p){return texture(psi,p*.5+.5).rg;}
  vec3 hue(vec2 w){return texture2D(phases,vec2(atan(w.y,w.x)/6.2831853,.5)).rgb;}
  bool gone(vec3 p){return cut>.01&&abs(atan(p.x,-p.y))<cut;}
  vec3 slope(vec3 p){float e=${(2.4 / GRID).toFixed(4)};vec2 x=vec2(e,0.);
    return vec3(length(wave(p+x.xyy))-length(wave(p-x.xyy)),length(wave(p+x.yxy))-length(wave(p-x.yxy)),length(wave(p+x.yyx))-length(wave(p-x.yyx)));}
  vec4 march(vec3 from,vec3 ray,float near,float far,vec2 pixel){
    const int N=96;float h=(far-near)/float(N);
    float t=near+h*fract(52.9829189*fract(dot(pixel,vec2(.06711056,.00583715))));
    vec4 sum=vec4(0.);float last=0.;bool open=gone(from+ray*near);float scale=1./log(max(top,1.5));
    for(int i=0;i<N&&sum.a<.985;i++,t+=h){
      vec3 p=from+ray*t;
      if(gone(p)){open=true;last=0.;continue;}
      vec2 w=wave(p);float a=length(w);vec4 c=vec4(0.);
      if(open){
        open=false;
        if(a>.7){ // the cut face: contour lines, one for each doubling of |psi| squared
          float lo=t-h,hi=t;for(int k=0;k<11;k++){float m=.5*(lo+hi);if(gone(from+ray*m))lo=m;else hi=m;}
          w=wave(from+ray*hi);a=length(w);
          if(a>1.){float v=clamp(log(a)*scale,0.,1.),x=log2(a)*2.;
            float thin=38.5*length(slope(from+ray*hi))/a*hi*fine; // how much x changes across a pixel
            float line=1.-smoothstep(.2*thin,1.1*thin,abs(fract(x-.5)-.5));
            c=vec4(mix(hue(w)*(.34+.5*v),vec3(1.),.75*v*v)*(1.-.4*line),.97);}
        }
      }else if((last-1.)*(a-1.)<0.){ // through the surface
        float lo=t-h,hi=t;for(int k=0;k<5;k++){float m=.5*(lo+hi);if((length(wave(from+ray*m))-1.)*(last-1.)>0.)lo=m;else hi=m;}
        vec3 q=from+ray*hi;vec3 n=normalize(turn*-slope(q)),v=normalize(turn*-ray);
        float edge=pow(1.-abs(dot(n,v)),2.);
        bool front=a>last;
        c=vec4(lit(hue(wave(q)),n,v,front?.9:.25),(front?mix(.5,.95,edge):.22)*smoothstep(0.,.16,abs(dot(n,v))));
      }
      sum+=vec4(c.rgb*c.a,c.a)*(1.-sum.a);
      if(a>1.){float v=clamp(log(a)*scale,0.,1.);float k=1.-exp(-h*(1.2+15.*v*v));
        sum+=vec4(mix(hue(w),vec3(1.),.55*v*v)*(.75+.7*v)*k,k)*(1.-sum.a);}
      last=a;
    }
    return sum*dim;
  }`;

const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
function truth() {
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'These are the exact solutions of the Schrödinger equation for hydrogen, sampled on 64 by 64 by 64 points. The surface always holds 90% of the electron. Each dot is a place drawn with the odds the state gives. For the planet, the 17 turns of phase that its states share are left out of the colours. Left out: the electron’s spin and the small shifts it brings, and the light carrying energy away, which would let the cloud settle after a few nanoseconds. The nucleus is drawn far too big: at this scale it would be thousands of times smaller than a pixel.'),
    el('p', {}, 'The electron is not smeared like jam. Every measurement finds a whole electron in one place, and the cloud is the pattern those places make. In 2013 a team ', link('https://doi.org/10.1103/PhysRevLett.110.213001', 'photographed the rings of hydrogen’s states'), ' by letting electrons escape onto a camera, one atom at a time.'),
    el('p', {}, 'The planet is real as well: ', link('https://doi.org/10.1103/PhysRevLett.64.2007', 'an electron packet that spreads and comes back'), ' was seen in atoms in 1990.'),
    el('p', {}, 'Hydrogen has one electron, so a formula exists. With two or more there is none, and the grid grows out of reach: each extra electron multiplies the number of points by 262,144. On a quantum computer it adds 18 qubits. ', link('https://arxiv.org/abs/2202.05864', 'A 2022 study'), ' worked out how, using up to 36 simulated qubits. Real machines are not yet accurate enough to run it.'),
  );
}

/** Energy levels of hydrogen, with the ones in use picked out. */
function ladder(parts) {
  const used = new Set(parts.map((p) => p.n));
  const top = Math.max(6, ...used);
  const y = (n) => 14 + 118 * (electronvolts(n) / electronvolts(1)) ** 0.55;
  const levels = Array.from({ length: top }, (_, i) => i + 1).filter((n) => n <= 6 || used.has(n));
  const rows = levels.map((n) => `<line x1="52" x2="270" y1="${y(n).toFixed(1)}" y2="${y(n).toFixed(1)}" class="${used.has(n) ? 'on' : ''}"/>${n <= 3 ? `<text x="44" y="${(y(n) + 4).toFixed(1)}" text-anchor="end">n = ${n}</text>` : ''}`);
  const [low, high] = [Math.min(...used), Math.max(...used)];
  if (used.size === 2) rows.push(`<path d="M161,${y(high).toFixed(1)}V${(y(low) - 5).toFixed(1)}" marker-end="url(#ob-tip)"/>`);
  return `<svg viewBox="0 0 280 142" role="img" aria-label="Energy levels, with ${[...used].map((n) => `n = ${n}`).join(' and ')} in use"><defs><marker id="ob-tip" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L8,4L0,8z"/></marker></defs>${rows.join('')}</svg>`;
}

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const power = (x) => { const e = Math.floor(Math.log10(x)); return `${(x / 10 ** e).toFixed(0)} × 10${String(e).split('').map((d) => SUPER[d]).join('')}`; };

export function mount(root, os) {
  const state = { of: STATES[0], own: { n: 4, l: 2, m: 1 }, dots: false, cut: 0, playing: !motion.paused, clock: 0, pace: 0 };
  const rand = rng(77);
  let cloud = createCloud();
  let job = 0;
  let dead = false;

  // ---------------- markup
  const canvas = el('canvas', { 'aria-label': 'The electron cloud of a hydrogen atom. Drag to turn it.' });
  const title = el('h2');
  const line = el('p');
  const scaleBar = el('div.ob-scale', {}, el('i'), el('span'));
  const stage = el('div.app-stage.ob-stage', {}, canvas, el('div.app-over', {}, title, line), scaleBar);
  const button = (text, onclick, more = {}) => el('button.btn', { type: 'button', onclick, ...more }, text);
  const measure = button('', () => { state.dots = !state.dots; label(); setPlaying(true, true); }, { class: 'btn primary ob-go' });
  const play = button('', () => setPlaying(!state.playing, true));
  const picks = STATES.map((s) => button(s.label, () => choose(s), { class: 'btn ob-pick' }));
  const range = (name, min, max, step, value, oninput) => {
    const out = el('output');
    const input = el('input', { type: 'range', min, max, step, value });
    input.addEventListener('input', () => oninput(Number(input.value)));
    return { node: el('label.field', {}, el('span', {}, name), out, input), out, input };
  };
  const cut = range('Cut it open', 0, 270, 5, 0, (v) => { state.cut = v; cut.out.textContent = v ? `${v}°` : 'whole'; setPlaying(state.playing, state.playing); view.invalidate(); });
  const own = {
    n: range('Level, n', 1, 6, 1, 4, (v) => mine('n', v)),
    l: range('Shape, l', 0, 3, 1, 2, (v) => mine('l', v)),
    m: range('Turns round the axis, m', -2, 2, 1, 1, (v) => mine('m', v)),
  };
  const levels = el('div.ob-levels');
  const about = el('p.soft');
  const slow = el('b');
  const slowWords = el('span');
  root.replaceChildren(el('div.app-layout', {}, stage, el(
    'div.app-side', {},
    measure,
    el('section', {}, el('h3', {}, 'State of the electron'), el('div.ob-picks', { role: 'group', 'aria-label': 'States' }, picks)),
    el('section', {}, cut.node, el('div.btn-row', {}, play)),
    el('section', {}, el('h3', {}, 'Its energy'), levels, about, el('div.stats', {}, el('div.stat', {}, slow, slowWords))),
    el('section', {}, el('h3', {}, 'Choose your own state'), own.n.node, own.l.node, own.m.node, el('p.soft', {}, 'There are 91 states up to level 6. The surface shows its phase as colour: blue is 0 and amber is half a turn.')),
    el('section', {}, el('h3', {}, 'As a quantum computer sees it'), el('div.stats', {}, el('div.stat', {}, el('b', {}, '18 qubits'), el('span', {}, `would hold this cloud: ${(GRID ** 3).toLocaleString('en-US')} points in space`)))),
    truth(),
  )));

  // ---------------- scene
  const kit = createKit('dark');
  const view = mountView(canvas, { tone: 'dark', fov: 30, position: [0, 1.5, 5.4], target: [0, 0, 0], fit: 0.98, drag: true, dprCap: 1.25, shift: [0, -0.03] });
  const uniforms = { psi: { value: fieldTexture(2, GRID, GRID, GRID) }, phases: { value: phaseTexture() }, top: { value: 2 }, cut: { value: 0 }, dim: { value: 0 }, fine: { value: 0.001 } };
  const body = new THREE.Group();
  view.root.add(body);
  const solid = volume(uniforms, MARCH, { ball: true });
  solid.rotation.x = -Math.PI / 2; // the atom's axis, z, points up
  const dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { shown: { value: 0 }, cut: uniforms.cut, map: { value: kit.glow(0xffffff).material.map }, size: { value: 1 } },
    vertexShader: 'attribute float age;uniform float size;uniform float shown;uniform float cut;varying float k;varying float far;void main(){vec4 p=modelViewMatrix*vec4(position,1.);far=smoothstep(-1.2,1.2,p.z+5.6);k=shown*smoothstep(0.,.12,age)*(1.-smoothstep(.75,1.,age));if(cut>.01&&abs(atan(position.x,position.z))<cut)k=0.;gl_PointSize=size/-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform sampler2D map;varying float k;varying float far;void main(){float a=texture2D(map,gl_PointCoord).a*k;vec3 c=mix(vec3(.42,.5,.75),vec3(1.,.85,.6),far);gl_FragColor=vec4(c*a*mix(.12,.42,far),a*.25);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  }));
  dots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHOTS * 3), 3));
  dots.geometry.setAttribute('age', new THREE.BufferAttribute(new Float32Array(SHOTS), 1));
  dots.frustumCulled = false;
  const nucleus = kit.group(kit.sphere(0.012, kit.paint(0xfff4e0, { emissive: 3 }), 16), kit.glow(0xffd9a0, 0.16, 0.8));
  nucleus.renderOrder = 2;
  body.add(solid, dots, nucleus);
  body.scale.setScalar(SCALE);

  // ---------------- the state on show
  const scratch = [new Float32Array(GRID ** 3), new Float32Array(GRID ** 3)];
  let edge = 1; // |ψ| on the surface
  function upload(fresh) {
    if (fresh || view.count % 6 === 0) {
      const { level, top } = cloud.surface(0.9);
      edge = fresh ? level : damp(edge, level, 5, 0.1);
      uniforms.top.value = Math.max(1.6, top / edge);
    }
    const f = 1 / edge;
    const { live, re, im } = cloud;
    if (fresh) scratch.forEach((s) => s.fill(0));
    for (let j = 0; j < live.length; j++) { const i = live[j]; scratch[0][i] = re[i] * f; scratch[1][i] = im[i] * f; }
    toHalf(uniforms.psi.value.image.data, ...scratch);
    uniforms.psi.value.needsUpdate = true;
  }
  const beat = (s) => s.lap || (cloud.moving ? (2 * Math.PI) / Math.abs(energy(s.parts[1].n) - energy(s.parts[0].n)) : 0);

  async function show(s) {
    job += 1;
    const now = job;
    const half = s.half || Math.max(...s.parts.map((p) => reach(p.n, p.l)));
    const next = createCloud(); // built out of sight, so the old cloud stays up until this one is ready
    let clock = performance.now();
    for (const step of next.build(s.parts, half, s.carrier)) { // eslint-disable-line no-unused-vars
      if (performance.now() - clock > 12) {
        await new Promise((ok) => { requestAnimationFrame(ok); }); // eslint-disable-line no-await-in-loop
        if (dead || now !== job) return;
        clock = performance.now();
      }
    }
    cloud = next;
    state.clock = 0;
    state.of = s;
    state.pace = beat(s) / (s.pace || 1);
    upload(true);
    uniforms.dim.value = view.t ? 0.25 : 1;
    const age = dots.geometry.attributes.age;
    for (let i = 0; i < SHOTS; i++) age.setX(i, 1 + rand()); // all due for a fresh measurement
    view.invalidate();
    tell(s, half);
  }

  function tell(s, half) {
    levels.innerHTML = ladder(s.parts);
    const [a, b] = [...new Set(s.parts.map((p) => p.n))];
    if (s.id === 'planet') about.textContent = 'Levels 13 to 23 together. The more levels, the sharper the packet.';
    else if (b) about.textContent = `The electron drops from level ${b} to level ${a}. The light has a wavelength of ${wavelength(a, b).toLocaleString('en-US', { maximumFractionDigits: 0 })} nm.`;
    else about.textContent = `${electronvolts(a).toFixed(2)} electronvolts. One energy on its own means nothing moves.`;
    slow.textContent = state.pace ? `${power(1 / (state.pace * TICK * 1e-15))} times` : 'Still';
    slowWords.textContent = state.pace ? 'slower than the real thing' : 'a steady state, for as long as it is left alone';
    const nm = 2 * half * BOHR;
    const round = [0.1, 0.2, 0.5, 1, 2, 5, 10].filter((v) => v < nm / 3.2).pop();
    scaleBar.dataset.part = round / nm;
    scaleBar.lastChild.textContent = `${round} nanometre${round === 1 ? '' : 's'}`;
  }

  function choose(s) {
    title.textContent = s.label;
    line.textContent = s.line;
    picks.forEach((b, i) => b.setAttribute('aria-pressed', String(STATES[i] === s)));
    state.cut = s.cut || 0;
    cut.input.value = state.cut;
    cut.out.textContent = state.cut ? `${state.cut}°` : 'whole';
    show(s);
    os.log(`Electron Cloud: ${s.label.toLowerCase()}, 18 qubits of grid`);
  }
  function mine(key, value) {
    const q = state.own;
    q[key] = value;
    q.l = Math.min(q.l, q.n - 1);
    q.m = Math.max(-q.l, Math.min(q.l, q.m));
    own.l.input.max = q.n - 1;
    own.m.input.min = -q.l;
    own.m.input.max = q.l;
    Object.entries(own).forEach(([k, r]) => { r.input.value = q[k]; });
    paintOwn();
    picks.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    const name = `${q.n}${LETTER[q.l]}`;
    title.textContent = `State ${name}, m = ${q.m}`;
    line.textContent = `${q.n - q.l - 1} gaps between shells, ${q.l - Math.abs(q.m)} across the axis, and a phase that goes round ${Math.abs(q.m)} ${Math.abs(q.m) === 1 ? 'time' : 'times'}.`;
    show({ id: 'own', parts: one(q.n, q.l, q.m), spin: q.m ? 5.5 : 0 });
  }
  function paintOwn() {
    const { n, l, m } = state.own;
    own.n.out.textContent = n;
    own.l.out.textContent = `${l} (${LETTER[l]})`;
    own.m.out.textContent = m;
  }
  function label() { measure.textContent = state.dots ? 'Show the cloud' : `Measure ${SHOTS.toLocaleString('en-US')} atoms`; }
  function setPlaying(on, byVisitor) {
    state.playing = on;
    if (byVisitor) view.essential = on;
    play.textContent = on ? 'Pause' : 'Play';
    view.invalidate();
  }

  // ---------------- every frame
  const axes = new THREE.Vector3();
  function remeasure(dt) {
    const { position, age } = dots.geometry.attributes;
    let pick = null;
    for (let i = 0; i < SHOTS; i++) {
      let a = age.getX(i) + dt / (LIFE * (0.8 + 0.4 * ((i * 0.618) % 1)));
      if (a >= 1) {
        pick = pick || cloud.sampler(rand);
        const [x, y, z] = pick();
        axes.set(x, z, -y);
        position.setXYZ(i, axes.x, axes.y, axes.z);
        a = a > 2 || dt === 0 ? rand() * 0.7 : 0;
      }
      age.setX(i, a);
    }
    position.needsUpdate = true;
    age.needsUpdate = true;
  }
  view.update = ({ dt }) => {
    if (state.playing) {
      state.clock += dt;
      body.rotation.y += dt * (state.of.cut || state.cut ? 0 : 0.11);
    }
    if (state.cut) body.rotation.y = damp(body.rotation.y % (2 * Math.PI), 0, 3, dt || 9); // turn the cut to face the viewer
    view.root.rotation.set(view.spin.x, view.spin.y, 0);
    const spin = state.of.spin ? (-2 * Math.PI * state.clock) / state.of.spin : 0;
    if (state.playing && dt && (cloud.moving || spin)) {
      cloud.at(state.clock * state.pace, spin);
      upload(false);
    }
    uniforms.cut.value = dt ? damp(uniforms.cut.value, (state.cut * Math.PI) / 360, 7, dt) : (state.cut * Math.PI) / 360;
    uniforms.dim.value = dt ? damp(uniforms.dim.value, state.dots ? 0 : 1, 5, dt) : Number(!state.dots);
    solid.visible = uniforms.dim.value > 0.01;
    const shown = dots.material.uniforms.shown;
    shown.value = dt ? damp(shown.value, state.dots ? 1 : 0, 5, dt) : Number(state.dots);
    dots.visible = shown.value > 0.01;
    dots.material.uniforms.size.value = 0.042 * canvas.height;
    uniforms.fine.value = 0.536 / canvas.height; // a pixel seen from one unit away
    if (dots.visible) remeasure(state.playing ? dt : 0);
  };
  const [left, right] = [new THREE.Vector3(), new THREE.Vector3()];
  view.afterDraw = () => { // a bar as long as it says, at the depth of the nucleus
    left.set(0, 0, 0);
    right.set(SCALE, 0, 0);
    const px = view.project(right).x - view.project(left).x;
    scaleBar.firstChild.style.width = `${(2 * px * scaleBar.dataset.part).toFixed(1)}px`;
  };

  const onMotion = (e) => { if (!view.essential) setPlaying(!e.detail); };
  window.addEventListener('motionchange', onMotion);
  label();
  paintOwn();
  setPlaying(state.playing);
  choose(STATES[0]);

  return {
    setActive(on) { view.setActive(on); },
    destroy() {
      dead = true;
      window.removeEventListener('motionchange', onMotion);
      uniforms.psi.value.dispose();
      view.destroy();
    },
  };
}
