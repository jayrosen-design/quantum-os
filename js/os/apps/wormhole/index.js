// Wormhole: teleportation through a pair of entangled, scrambling systems, drawn as an Einstein–Rosen bridge.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { el, clamp, lerp, ramp, damp } from '../../../core/util.js';
import { lineChart } from '../../../core/charts.js';
import { LEARNED, randomSYK, prepare, experiment } from './physics.js';

const PI = Math.PI;
const T0 = 2.8; // the message goes in at time −2.8, as in the 2022 experiment
const T_END = 8;
const CLASSICAL = 2 / 3;
const REST = 0.7; // where the qubit waits on the upper sheet

// ---------------------------------------------------------------- shape of the bridge
// A point on the surface is (l, φ): l runs from 1 at the rim on this side, through 0 at the throat, to −1 on the far side.
const [SPREAD, DEPTH, P_R, P_Y] = [2.75, 1.75, 2.2, 2.4];
const radius = (l, rho) => rho + SPREAD * Math.abs(l) ** P_R;
const height = (l) => Math.sign(l) * DEPTH * (1 - (1 - Math.abs(l)) ** P_Y);
const WIND = 9.73;
const PHI_OUT = 0.85;
const path = (l) => PHI_OUT + WIND * (l + 0.72); // front left at the start, in front at the throat, front right at the end
const surfacePoint = (out, l, phi, rho) => out.set(Math.cos(phi) * radius(l, rho), height(l), Math.sin(phi) * radius(l, rho));
/** Lift a point off the sheet by d: upwards on both sides, so what sits on the sheet is always in view. */
function lift(p, l, phi, d) {
  const s = Math.abs(l);
  const dr = SPREAD * P_R * s ** (P_R - 1);
  const dy = DEPTH * P_Y * (1 - s) ** (P_Y - 1);
  const k = d / Math.hypot(dr, dy);
  p.x -= Math.sign(l) * Math.cos(phi) * dy * k;
  p.z -= Math.sign(l) * Math.sin(phi) * dy * k;
  p.y += dr * k;
}

const SKY = `
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 stars(vec2 p,float seed,float few){vec2 c=floor(p),f=fract(p)-.5;float r=h1(c+seed);
  if(r<few)return vec3(0.);vec2 o=(vec2(h1(c+seed+3.1),h1(c+seed+7.7))-.5)*.7;float d=length(f-o);
  float b=pow(h1(c+seed+5.3),4.)*.92+.08;vec3 t=mix(vec3(1.,.78,.55),vec3(.68,.8,1.),h1(c+seed+9.));
  return t*b*(exp(-d*d*900.)*2.2+exp(-d*d*120.)*.22);}
vec3 gas(vec3 q,float far){float w=fbm(q*1.3+3.*far),n=fbm(q*2.1+w*2.4),k=fbm(q*5.+n);
  vec3 cool=mix(vec3(.012,.022,.055),vec3(.08,.2,.4),smoothstep(.35,.8,n))+vec3(.42,.6,.78)*pow(smoothstep(.45,.95,n*.75+k*.35),2.2);
  vec3 warm=mix(vec3(.05,.018,.02),vec3(.46,.17,.09),smoothstep(.32,.78,n))+vec3(1.,.66,.34)*pow(smoothstep(.42,.92,n*.75+k*.35),2.);
  return mix(cool,warm,far);}
vec3 soft(vec3 c){float m=max(c.r,max(c.g,c.b));return m>.7?c*(.7+.3*(1.-exp((.7-m)/.3)))/m:c;}`;

/** The bridge itself. Triangles are listed back to front, so the see-through surface layers correctly from any side. */
function bridge() {
  const [A, L] = [128, 96];
  const geo = new THREE.BufferGeometry();
  const at = new Float32Array((A + 1) * (L + 1) * 3);
  for (let i = 0; i <= A; i++) {
    for (let j = 0; j <= L; j++) {
      const u = (j / L) * 2 - 1;
      at.set([Math.sign(u) * Math.abs(u) ** 1.25, -PI / 2 + (i / A) * 2 * PI, 0], (i * (L + 1) + j) * 3);
    }
  }
  const order = Array.from({ length: A }, (_, i) => i).sort((a, b) => Math.min(a, A - 1 - a) - Math.min(b, A - 1 - b));
  const index = [];
  order.forEach((i) => {
    for (let j = 0; j < L; j++) {
      const k = i * (L + 1) + j;
      index.push(k, k + 1, k + L + 1, k + 1, k + L + 2, k + L + 1);
    }
  });
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geo.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      rho: { value: 0.05 }, spin: { value: 0 }, time: { value: 0 }, open: { value: 0 }, head: { value: REST }, trail: { value: 0 },
      shock: { value: -1 }, shockTint: { value: new THREE.Color(0x5b8cff) }, pairs: { value: 7 },
    },
    vertexShader: `uniform float rho,shock;varying float l,phi,r;varying vec3 n,v;
      void main(){l=position.x;phi=position.y;float s=abs(l);r=rho+${SPREAD}*pow(s,${P_R});
      r+=.05*exp(-pow((s-shock)*14.,2.))*step(0.,shock);
      float y=sign(l)*${DEPTH}*(1.-pow(1.-s,${P_Y}));vec3 e=vec3(cos(phi),0.,sin(phi));
      vec2 t=normalize(vec2(${DEPTH}*${P_Y}*pow(1.-s,${P_Y - 1})+1e-4,-sign(l)*${SPREAD}*${P_R}*pow(s,${P_R - 1})));
      n=normalize(normalMatrix*(e*t.x+vec3(0.,t.y,0.)));vec4 m=modelViewMatrix*vec4(e*r+vec3(0.,y,0.),1.);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform float rho,spin,time,open,head,trail,shock,pairs;uniform vec3 shockTint;varying float l,phi,r;varying vec3 n,v;${SKY}
      float line(float x,float w){float f=abs(fract(x-.5)-.5)/fwidth(x);return 1.-smoothstep(w-.5,w+.5,f);}
      void main(){float s=abs(l),far=smoothstep(.05,-.05,l),turn=phi+spin+time*.012*(1.-2.*far);
      float ring=rho*1.2+.34;                       // Einstein ring of the mouth: the sheet's own sky, bent round the hole
      vec2 q=(r-ring*ring/r)*vec2(cos(turn),sin(turn));
      float calm=smoothstep(.1,.3,s);
      vec3 col=gas(vec3(q*.55,far*4.),far)*(.55+.45*calm);
      col+=(stars(q*2.6,far*40.,.3)*1.7+stars(q*6.,far*40.+17.,.4))*calm;
      vec3 f=gl_FrontFacing?n:-n;if(dot(f,v)<0.)f=-f;
      float edge=pow(1.-abs(dot(n,v)),2.5),lit=.55+.45*dot(f,normalize(vec3(-.4,.75,.5)));
      vec3 tint=mix(vec3(.62,.76,1.),vec3(1.,.76,.55),far);
      col*=.5+.8*lit;col+=tint*edge*(.16+.3*(1.-calm));
      float mesh=max(line(s*9.,.6),line((phi+spin)*pairs*4./6.2831853,.6)*.75);
      col+=tint*mesh*(.1+.22*(1.-smoothstep(.1,.75,s)));
      col+=tint*line((phi+spin)*pairs/6.2831853,.9)*.3*smoothstep(.66,.5,s);
      col+=mix(vec3(1.,.93,.82),tint,.4)*open*exp(-s*s*34.)*.5;
      float d=(mod(phi-(${PHI_OUT}+${WIND}*(l+.72))+3.14159,6.2831853)-3.14159)*r;
      col+=vec3(1.,.95,.86)*exp(-d*d*900.)*step(head,l)*step(l,.8)*exp(-(l-head)*1.8)*trail*1.5;
      col+=shockTint*exp(-pow((s-shock)*16.,2.))*step(0.,shock)*1.6;
      float a=mix(.7,.93,calm)*(1.-smoothstep(.76,1.,s));
      gl_FragColor=vec4(soft(col),a);\n#include <colorspace_fragment>\n}`,
    transparent: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const o = new THREE.Mesh(geo, material);
  o.frustumCulled = false;
  return o;
}

// ---------------------------------------------------------------- the ride: light rays through an Ellis wormhole
const STEPS = 256;

/**
 * Where every light ray ends up, for a traveller at distance l from a throat of radius b, looking through it.
 * Rays at angle α from the way ahead obey l'' = l·h²/r⁴ and φ' = h/r² with r² = b² + l². One row of the table covers
 * the rays that end on the far side, the other the rays that end on this side; both crowd towards the edge of the hole.
 */
function traceRays(table, l0, b) {
  const r0 = Math.hypot(l0, b);
  const cone = Math.asin(Math.min(1, b / r0));
  const split = l0 >= 0 ? cone : PI - cone;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < STEPS; i++) {
      const x = (i + 0.02) / (STEPS - 0.96);
      const alpha = row ? split + (PI - split) * x ** 3 : split * (1 - (1 - x) ** 3);
      const h = r0 * Math.sin(alpha);
      let l = l0;
      let v = -Math.cos(alpha);
      let phi = 0;
      for (let k = 0; k < 260 && (Math.abs(l) < 40 || l * v < 0); k++) {
        let r2 = b * b + l * l;
        const dt = 0.11 * Math.sqrt(r2);
        v += 0.5 * dt * ((l * h * h) / (r2 * r2));
        phi += (0.5 * dt * h) / r2;
        l += dt * v;
        r2 = b * b + l * l;
        phi += (0.5 * dt * h) / r2;
        v += 0.5 * dt * ((l * h * h) / (r2 * r2));
      }
      table[(row * STEPS + i) * 4] = phi + Math.atan2(h / Math.hypot(l, b), Math.abs(v)); // direction far away
    }
  }
  return split;
}

function ride() {
  const table = new Float32Array(STEPS * 2 * 4);
  const texture = new THREE.DataTexture(table, STEPS, 2, THREE.RGBAFormat, THREE.FloatType);
  const uniforms = {
    table: { value: texture }, split: { value: 1 }, lens: { value: new THREE.Vector2(1, 1) }, look: { value: new THREE.Vector2() },
    time: { value: 0 }, fade: { value: 1 }, shock: { value: 0 }, shockTint: { value: new THREE.Color() },
  };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=vec4(position.xy,.999,1.);}',
    fragmentShader: `uniform sampler2D table;uniform float split,time,fade,shock;uniform vec2 lens,look;uniform vec3 shockTint;varying vec2 p;${SKY}
      float ray(float x,float row){float t=x*(${STEPS}.-.96)-.02;float i=clamp(floor(t),0.,${STEPS - 2}.);
        float a=texelFetch(table,ivec2(int(i),int(row)),0).r,b=texelFetch(table,ivec2(int(i)+1,int(row)),0).r;return mix(a,b,clamp(t-i,0.,1.));}
      mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
      vec3 sky(vec3 d,float far,float fine){vec3 g=gas(d*1.6,far);vec3 a=abs(d);vec2 c=a.x>a.y&&a.x>a.z?d.yz/a.x+sign(d.x)*3.:a.y>a.z?d.xz/a.y+sign(d.y)*7.:d.xy/a.z+sign(d.z)*11.;
        float s=far*40.;return g*1.25+(stars(c*7.,s,.3)*1.5+stars(c*17.,s+17.,.4)*fine+stars(c*34.,s+31.,.5)*.5*fine*fine)*sqrt(fine);}
      void main(){vec3 d=normalize(vec3(p*lens,1.));d.yz=rot(look.x)*d.yz;d.xz=rot(look.y)*d.xz;
        float al=acos(clamp(d.z,-1.,1.));vec2 e=length(d.xy)>1e-5?normalize(d.xy):vec2(1.,0.);
        bool through=al<split;float x=through?1.-pow(max(1.-al/split,0.),1./3.):pow(max((al-split)/(3.1415927-split),0.),1./3.);
        float w=ray(clamp(x,0.,1.),through?0.:1.);
        vec3 o=vec3(e*sin(w),through?cos(w):-cos(w));
        o.xz=rot((through?-1.:1.)*time*.012+(through?1.9:0.))*o.xz;
        float bend=fwidth(w)/max(fwidth(al),1e-5); // how hard the hole squeezes the sky together here
        vec3 col=sky(o,through?1.:0.,clamp(5./max(bend,1e-3),0.,1.));
        float rim=exp(-pow((al-split)*9.,2.));
        col+=mix(vec3(.8,.88,1.),shockTint*1.6,shock)*rim*(.1+.6*shock);
        gl_FragColor=vec4(soft(col)*fade,1.);\n#include <colorspace_fragment>\n}`,
    depthTest: false,
    depthWrite: false,
  }));
  o.frustumCulled = false;
  o.visible = false;
  let last = '';
  return {
    object: o,
    uniforms,
    aim(l, b) {
      const key = `${l.toFixed(3)} ${b.toFixed(3)}`;
      if (key === last) return;
      last = key;
      uniforms.split.value = traceRays(table, l, b);
      texture.needsUpdate = true;
    },
    dispose() { texture.dispose(); },
  };
}

// ---------------------------------------------------------------- the app
const nextFrame = () => new Promise((done) => { requestAnimationFrame(done); });
const button = (label, onclick, extra = {}) => el('button', { type: 'button', onclick, ...extra }, label);
const percent = (x) => `${(100 * x).toFixed(0)}%`;
const betaOf = (k) => 8 * (0.1 / 8) ** k; // temperature slider 0 (cold) … 1 (hot)

export function mount(root, os) {
  const state = { model: 'learned', seed: 13, sign: -1, strength: 12, heat: 0.1582, view: 'outside', time: null, run: null };
  const mu = (s = state.sign) => s * state.strength;
  let P = null;
  let result = null; // everything the scene needs from the last calculation
  let job = 0;
  let dead = false;

  // ---------------- markup
  const canvas = el('canvas', { 'aria-label': 'A wormhole drawn as two sheets joined by a throat. Drag to turn it.' });
  const title = el('h2');
  const lead = el('p');
  const over = el('div.app-over.wh-over', { 'aria-live': 'polite' }, title, lead);
  const near = el('div.wh-label', {}, el('b', {}, 'This side'), el('span'));
  const far = el('div.wh-label', {}, el('b', {}, 'Far side'), el('span'));
  const seg = (items, pressed, pick, name) => {
    const buttons = items.map((it) => button(it.label, () => pick(it)));
    const node = el('div.seg', { role: 'group', 'aria-label': name }, ...buttons);
    const mark = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', pressed(items[i])));
    mark();
    return { node, mark };
  };
  const views = seg([{ id: 'outside', label: 'From outside' }, { id: 'ride', label: 'Ride along' }], (v) => v.id === state.view, (v) => { state.view = v.id; views.mark(); view.invalidate(); }, 'View');
  views.node.classList.add('wh-views');
  const stage = el('div.app-stage.wh-stage', {}, canvas, over, near, far, views.node);

  const range = (name, min, max, step, value, oninput) => {
    const out = el('output');
    const input = el('input', { type: 'range', min, max, step, value, 'aria-label': name });
    input.addEventListener('input', () => oninput(Number(input.value)));
    return { node: el('label.field', {}, el('span', {}, name), out, input), input, out };
  };
  const go = button('Send the qubit', () => start(), { class: 'btn primary wh-go' });
  const signs = seg(
    [{ s: -1, label: 'Negative energy' }, { s: 0, label: 'Off' }, { s: 1, label: 'Positive energy' }],
    (o) => o.s === state.sign, (o) => { state.sign = o.s; signs.mark(); change(); }, 'Sign of the coupling',
  );
  const strength = range('Strength', 2, 24, 1, state.strength, (v) => { state.strength = v; change(); });
  const signNote = el('p.wh-note');
  const heat = range('Temperature', 0, 1, 0.001, state.heat, (v) => { state.heat = v; change(); });
  const models = seg(
    [{ id: 'learned', label: 'Google, 2022' }, { id: 'syk', label: 'Random SYK' }],
    (m) => m.id === state.model, (m) => { if (m.id !== state.model) { state.model = m.id; models.mark(); load(); } }, 'Model',
  );
  const again = button('Draw another', () => { state.seed += 1; load(); }, { class: 'btn' });
  const modelNote = el('p.wh-note');
  const bitsStat = el('b', {}, '–');
  const bitsWords = el('span', {}, 'bits arrive, out of 2');
  const matchStat = el('b', {}, '–');
  const matchWords = el('span', {}, 'average match');
  const verdict = el('p.wh-note');
  const chartHost = el('div');
  const scrub = range('Time', -T0, T_END, 0.05, 3.3, (v) => { stop(); state.time = v; tell(); view.invalidate(); });
  const cite = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  const side = el(
    'div.app-side', {},
    el('div.wh-top', {}, go, el('p.wh-note', {}, 'Two large quantum systems, entangled in just the right way, obey the same equations as the two mouths of a wormhole in a toy model of gravity. This computes a small version exactly.')),
    el('section', {}, el('h3', {}, 'Link the two sides'), signs.node, strength.node, signNote),
    el('section', {}, el('h3', {}, 'What gets through'), el('div.stats', {}, el('div.stat', {}, bitsStat, bitsWords), el('div.stat', {}, matchStat, matchWords)), verdict, chartHost, scrub.node),
    el('section', {}, el('h3', {}, 'The two systems'), models.node, modelNote, again, heat.node, el('p.wh-note', {}, 'Cold systems (large β) tell the two signs apart clearly. Hot ones treat them much more alike. That is plain teleportation by scrambling, with nothing wormhole-like about it.')),
    el(
      'details.truth', {}, el('summary', {}, 'What’s real here'),
      el('p', {}, 'No wormhole in our space is made, here or in any lab. This is a quantum system whose maths matches a wormhole in a toy model of gravity. That match is only good for very many particles, and there are 7 or 10 a side here. The picture is a metaphor: only the width of the throat, the arrow and the numbers come from the simulation.'),
      el('p', {}, 'Computed exactly: two sets of 7 or 10 Majorana fermions in a thermofield double state, a qubit swapped in at time −2.8, a coupling exp(iμV) at time 0, and the mutual information between the qubit’s twin and whatever is swapped out. Ride along traces light through an Ellis wormhole, a textbook shape that is not the one this system corresponds to.'),
      el('p', {}, 'The first model is the five-term Hamiltonian that ', cite('https://doi.org/10.1038/s41586-022-05424-3', 'Jafferis and colleagues ran on Google’s Sycamore chip'), ' with nine qubits in 2022. The settings here reproduce their predicted curves. On the noisy chip the difference between the two signs was only a few thousandths of a bit. The paper received ', cite('https://doi.org/10.1038/s41586-025-08788-4', 'a correction'), ' in April 2025.'),
      el('p', {}, 'How gravitational that was is disputed. In a comment that Nature published in July 2025, ', cite('https://doi.org/10.1038/s41586-025-08939-7', 'Kobrin, Schuster and Yao'), ' (', cite('https://arxiv.org/abs/2302.07897', 'preprint'), ') point out that the five terms all commute, that the model does not settle down to equilibrium as a black hole should, and that it looks wormhole-like only for the particles it was trained on. ', cite('https://arxiv.org/abs/2303.15423', 'The authors replied'), ' that the behaviour at the moment of teleportation still fits. The random model does not have the first of those problems, but it is nearly as small.'),
      el('p', {}, 'The method is ', cite('https://arxiv.org/abs/1911.07416', 'Gao and Jafferis'), '. A real test of gravity needs many more particles than any computer can simulate directly. That is where a large quantum computer would help.'),
    ),
  );
  root.append(el('div.app-layout', {}, stage, side));
  const chart = { max: 0, line: null };
  function plot(series, mark) {
    const max = Math.ceil(Math.max(0.01, ...series.flatMap((c) => c.points.map((p) => p[1]))) / 0.2) * 0.2; // round ticks
    if (max !== chart.max) {
      const host = el('div');
      chartHost.replaceChildren(host);
      chart.max = max;
      chart.line = lineChart(host, { label: 'Signal on the far side against time', min: 0, max, height: 180, xLabel: 'Time after the link', yLabel: 'Signal, bits' });
    }
    chart.line.set(series, { mark });
  }

  // ---------------- calculation, in slices so the picture keeps moving
  async function calculate() {
    job += 1;
    const mine = job;
    const stale = () => dead || mine !== job;
    await nextFrame();
    if (stale()) return;
    const beta = betaOf(state.heat);
    const s = state.sign || -1;
    const curves = {};
    let left = null;
    for (const sign of [s, -s]) {
      const run = experiment(P, { beta, mu: sign * state.strength, t0: T0 });
      const list = [];
      let clock = performance.now();
      for (let i = 0; i <= 100; i++) {
        const t = (i / 100) * T_END;
        list.push({ t, ...run.right(t) });
        if (performance.now() - clock > 10) { await nextFrame(); if (stale()) return; clock = performance.now(); } // eslint-disable-line no-await-in-loop
      }
      curves[sign] = list;
      if (!left) left = Array.from({ length: 29 }, (_, i) => ({ t: -T0 + i * 0.1, ...run.left(-T0 + i * 0.1) }));
      await nextFrame(); // eslint-disable-line no-await-in-loop
      if (stale()) return;
    }
    const zero = curves[s].map(({ t }) => ({ t, bits: 0, fidelity: 0.5 }));
    const right = state.sign ? curves[s] : zero;
    const best = right.reduce((a, b) => (b.bits > a.bits + 1e-9 ? b : a), right[0]);
    result = { left, right, best: state.sign ? best : right[41], minus: curves[-1], plus: curves[1], through: best.fidelity > CLASSICAL };
    show();
  }

  const sample = (list, t) => {
    const k = clamp((t - list[0].t) / (list[1].t - list[0].t), 0, list.length - 1.001);
    const i = Math.floor(k);
    return { bits: lerp(list[i].bits, list[i + 1].bits, k - i), fidelity: lerp(list[i].fidelity, list[i + 1].fidelity, k - i) };
  };

  function load() {
    stop();
    state.time = null;
    result = null;
    P = prepare(state.model === 'learned' ? LEARNED : randomSYK(state.seed));
    again.hidden = state.model === 'learned';
    bead.count(P.n);
    change();
  }
  function change() {
    if (state.run) stop();
    state.time = null;
    const off = !state.sign;
    strength.input.disabled = off;
    strength.out.textContent = off ? 'μ = 0' : `μ = ${mu() < 0 ? '−' : ''}${state.strength}`;
    heat.out.textContent = `β = ${+betaOf(state.heat).toPrecision(2)}`;
    signNote.textContent = [
      'At time 0 the two sides are coupled for an instant. This sign acts like negative energy in the matching gravity picture, and props the throat open.',
      'With no link between the sides, nothing can cross. Entanglement alone carries no messages.',
      'The opposite sign acts like positive energy. The throat pinches and less gets through, clearly so when the systems are cold.',
    ][state.sign + 1];
    modelNote.textContent = state.model === 'learned'
      ? 'Seven particles a side with just five interactions, found by machine learning to imitate a bigger system.'
      : 'Ten particles a side, and every group of four interacts at random. All 210 strengths are drawn afresh each time.';
    calculate();
  }

  function show() {
    const { best, through, minus, plus } = result;
    bitsStat.textContent = best.bits.toFixed(2);
    matchStat.textContent = percent(best.fidelity);
    verdict.textContent = !state.sign ? 'A 50% match is what a blind guess scores.'
      : `Best at time ${best.t.toFixed(1)}. ${through ? 'That beats' : 'That is below'} 67%, the most anyone could manage without entanglement.`;
    const line = (list) => list.map((p) => [p.t, p.bits]);
    const faded = (c, on) => (on ? c : `color-mix(in srgb, ${c} 55%, #1f2125)`);
    plot([
      { name: `Negative, μ = −${state.strength}`, color: faded('var(--c1)', state.sign < 0), points: line(minus) },
      { name: `Positive, μ = ${state.strength}`, color: faded('var(--c2)', state.sign > 0), points: line(plus) },
    ], clamp(now(), 0, T_END));
    tell();
    view.invalidate();
  }

  // ---------------- a run
  const PACE = { fall: 4.4, link: 1.1, rise: 4.6 };
  function start() {
    if (!result) return;
    state.run = { t: 0 };
    state.time = -T0;
    view.essential = true;
    go.textContent = 'Send it again';
    os.log(`Wormhole: μ = ${mu()}, best ${result.best.bits.toFixed(3)} bits at t = ${result.best.t.toFixed(1)}`);
    view.invalidate();
  }
  function stop() {
    state.run = null;
    view.essential = false;
  }
  /** Simulated time now on screen. Before the first run the scene previews the best moment. */
  function now() {
    if (state.time !== null) return state.time;
    return result ? result.best.t : 0;
  }

  let said = '';
  function say(h, p) {
    if (said === h + p) return;
    said = h + p;
    title.textContent = h;
    lead.textContent = p;
  }
  function tell() {
    if (!result) { say('Setting up the two systems', 'Finding every energy level of both sides.'); return; }
    const t = now();
    const { best, through } = result;
    const n = P.n === 7 ? 'seven' : 'ten';
    const at = t < 0 ? sample(result.left, t) : sample(result.right, t);
    if (state.time === null) {
      say('A qubit waits outside a simulated wormhole', state.sign ? 'The stronger the computed signal, the wider the throat. Send it in, or change the link.' : 'With no link the throat is shut. Send the qubit in to see what happens.');
    } else if (t < -0.02) {
      say('It falls in and scrambles', `Its state spreads over all ${n} particles on this side. Less and less of it can be fetched back.`);
    } else if (t < 0.02) {
      say(state.sign < 0 ? 'The link opens the throat' : state.sign > 0 ? 'The link squeezes the throat' : 'No link, no way through', ['For an instant the two sides feel each other. This sign acts like negative energy.', 'The qubit is still spread across this side, out of reach of the other.', 'The same link with the opposite sign acts like positive energy.'][state.sign + 1]);
    } else if (!state.sign) {
      say('Nothing got through', 'Entanglement links the two sides, but on its own it carries no message.');
    } else if (state.run && t < best.t - 0.03) {
      say(through ? 'It gathers itself on the far side' : 'Only a trace leaks across', through ? 'The link lasted an instant. The rest happens by itself, on the other side.' : state.sign > 0 ? 'What builds up over there is weaker, because this sign works against the qubit.' : 'The throat opens, but not far enough at this strength and temperature.');
    } else if (Math.abs(t - best.t) < 0.06) {
      say(through ? 'It came out on the far side' : 'It did not make it', `${best.bits.toFixed(2)} of 2 bits arrived, a ${percent(best.fidelity)} average match. ${through ? 'Faint, but no trick without entanglement does as well.' : 'Someone with no entanglement at all could score 67%.'}`);
    } else say(`Time ${t.toFixed(1)}`, `If you opened the far side now you would find ${at.bits.toFixed(2)} of 2 bits, a ${percent(at.fidelity)} average match.`);
  }

  // ---------------- scene
  const kit = createKit('dark');
  const axis = new THREE.Group();
  axis.rotation.z = -0.1;
  const surface = bridge();
  const u = surface.material.uniforms;
  const lens = ride();
  const qubit = kit.blochSphere({ color: 0xfff0d8 });
  qubit.object.scale.setScalar(0.42);
  const aura = kit.glow(0xffecd0, 1.7, 0.5);
  const heart = kit.glow(0xfff0dc, 1.6, 0);
  const rim = new THREE.Mesh(new THREE.SphereGeometry(0.43, 48, 32), new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 n,v;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: 'varying vec3 n,v;void main(){float e=1.-abs(dot(n,v));float k=pow(e,3.)*.95+.05;gl_FragColor=vec4(1.,.95,.87,k);}',
    transparent: true,
    depthWrite: false,
  }));
  const holder = kit.group(qubit.object, rim, aura);
  const bead = ((max) => { // the particles of each side, sitting round its mouth
    const o = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 20, 12), kit.paint(0xffffff, { metalness: 0.2, roughness: 0.3, emissive: 0.25 }), max * 2);
    const d = new THREE.Object3D();
    const tints = [new THREE.Color(0x9fc0ff), new THREE.Color(0xffb68c)];
    for (let i = 0; i < max * 2; i++) o.setColorAt(i, tints[i % 2]);
    o.frustumCulled = false;
    let n = 7;
    return {
      object: o,
      count(k) { n = k; o.count = 2 * k; u.pairs.value = k; },
      place(rho, spin) {
        for (let i = 0; i < 2 * n; i++) {
          surfacePoint(d.position, i % 2 ? -0.6 : 0.6, (Math.floor(i / 2) / n) * 2 * PI - spin, rho);
          d.updateMatrix();
          o.setMatrixAt(i, d.matrix);
        }
        o.instanceMatrix.needsUpdate = true;
      },
    };
  })(12);
  const sky = ((count) => {
    const r = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(4242);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const y = r() * 2 - 1;
      const a = r() * 2 * PI;
      const k = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * k * 60, y * 60, Math.sin(a) * k * 60], i * 3);
      const b = 0.42 + 0.58 * r() ** 3;
      col.set(y > 0 ? [b * 0.8, b * 0.9, b] : [b, b * 0.84, b * 0.7], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.95, map: kit.glow(0xffffff).material.map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
  })(1400);
  sky.renderOrder = -1;
  const outside = kit.group(sky, axis);
  axis.add(surface, bead.object, holder, heart);
  const home = new THREE.Vector3(0, 4.1, 13.1);
  const eye = home.clone();
  const goal = new THREE.Vector3();
  const seen = { rho: 0.05, l: REST, away: 5.2, fade: 1, arrow: 1, link: 1 };
  const tip = new THREE.Vector3();
  const BLUE = new THREE.Color(0x5b8cff);
  const ORANGE = new THREE.Color(0xff8a50);

  const view = mountView(canvas, {
    position: home.toArray(), target: [0, 0.34, 0], fov: 31, fit: 1, drag: true, dprCap: 1.5,
    update: ({ t, dt }) => {
      const r = state.run;
      let link = -1; // progress of the instant when the two sides are coupled
      if (r && result) {
        r.t += dt;
        const { best } = result;
        const s = r.t;
        const last = state.sign ? best.t : 3.4;
        if (s < PACE.fall) state.time = -T0 * (1 - s / PACE.fall);
        else if (s < PACE.fall + PACE.link) { state.time = 0; link = (s - PACE.fall) / PACE.link; } else state.time = Math.min(last, ((s - PACE.fall - PACE.link) / PACE.rise) * last);
        tell();
        if (state.time === last && s > PACE.fall + PACE.link + PACE.rise + 2.5) { stop(); show(); }
      }
      const time = now();
      scrub.out.textContent = time.toFixed(1);
      if (!r) scrub.input.value = time;

      // numbers from the simulation → picture
      const preview = state.time === null;
      const here = !result ? { bits: 0, fidelity: 0.5 } : time < 0 ? sample(result.left, time) : sample(result.right, time);
      const signal = result && time >= 0 ? here.bits : 0;
      const wide = 0.03 + 0.55 * Math.min(1.35, (signal / 0.25) ** 1.8); // the stronger the signal, the wider the throat
      let l = REST;
      if (!preview && result) {
        const { best, through } = result;
        if (time < 0) l = lerp(0.16, REST, (-time / T0) ** 1.25);
        else {
          const got = time > best.t ? 1 : signal / best.bits; // it moves on only as the signal builds up over there
          l = lerp(0.16, through ? -0.72 : 0.05, state.sign ? ramp(got, 0.3, 1) : 0);
        }
      }
      const jump = !dt;
      seen.rho = jump ? wide : damp(seen.rho, wide, 7, dt);
      seen.l = jump ? l : damp(seen.l, l, 9, dt);
      const length = preview ? 1 : 2 * here.fidelity - 1; // arrow length: how much of the message could be read out now
      seen.arrow = jump ? length : damp(seen.arrow, length, 9, dt);

      const small = view.size.w < 480;
      view.target.y = small ? 0.52 : 0.34;
      const spin = view.spin.y;
      const riding = state.view === 'ride';
      outside.visible = !riding;
      lens.object.visible = riding;
      stage.classList.toggle('riding', riding);
      if (riding) {
        const through = result && result.through && state.sign;
        const away = preview ? 4.6 : time < 0 ? lerp(0.75, 5.2, (-time / T0) ** 1.1) : through ? lerp(0.75, -4.4, ramp(time / result.best.t, 0.1, 0.9)) : lerp(0.75, 0.4, clamp(time / 3));
        seen.away = jump ? away : damp(seen.away, away, 6, dt);
        const shut = !preview && !through && result && time > 0 ? ramp(time / result.best.t, 0.25, 0.95) : 0; // stuck: the way ahead closes and goes dark
        const turn = PI * ramp(-seen.away, 0.9, 4.2); // once out, look back at the mouth
        lens.aim(seen.away, 0.03 + seen.rho * 1.75);
        const { w, h } = view.size;
        const tan = Math.tan((62 * PI) / 360);
        lens.uniforms.lens.value.set(w >= h ? (tan * w) / h : tan, w >= h ? tan : (tan * h) / w);
        lens.uniforms.look.value.set(-view.spin.x, turn - spin);
        lens.uniforms.time.value = t;
        lens.uniforms.fade.value = 1 - 0.85 * shut;
        lens.uniforms.shock.value = link >= 0 ? Math.sin(link * PI) : 0;
        lens.uniforms.shockTint.value.copy(state.sign > 0 ? ORANGE : BLUE);
        return;
      }

      surface.rotation.y = -spin; // the surface is round, so only its pattern needs to turn
      bead.object.rotation.y = -spin;
      holder.rotation.y = -spin;
      u.spin.value = spin + t * 0.02;
      u.rho.value = seen.rho;
      u.time.value = t;
      u.open.value = clamp((seen.rho - 0.05) / 0.6);
      u.head.value = seen.l;
      u.trail.value = preview ? 0 : clamp(0.12 + seen.arrow * 1.6);
      u.shock.value = link >= 0 && state.sign ? 1 - link : -1;
      u.shockTint.value.copy(state.sign > 0 ? ORANGE : BLUE);
      bead.place(seen.rho, u.spin.value);
      const bob = preview ? 0.05 + 0.04 * Math.sin(t * 1.3) : 0;
      surfacePoint(tip, seen.l, path(seen.l), seen.rho);
      const size = clamp(radius(seen.l, seen.rho) / 0.7, 0.48, 1);
      lift(tip, seen.l, path(seen.l), (0.46 * size + 0.03 + bob) * clamp(Math.abs(seen.l) / 0.12));
      holder.position.copy(tip);
      holder.scale.setScalar(size);
      qubit.set({ x: 0.62 * seen.arrow, y: -0.35 * seen.arrow, z: 0.7 * seen.arrow });
      aura.material.opacity = 0.2 + 0.3 * seen.arrow;
      heart.material.opacity = 0.5 * u.open.value;
      heart.scale.setScalar(0.6 + 2.2 * seen.rho);

      goal.copy(home);
      if (r && !motion.paused) { goal.set(0, 4.1 - 1.6 * ramp(-seen.l, -0.5, 0.5), 11.9); }
      eye.lerp(goal, dt ? 1 - Math.exp(-1.2 * dt) : 1);
      view.camera.position.copy(eye);
    },
  });
  view.root.add(outside, lens.object);

  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const put = (node, x, y) => { node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; };
  const mouth = new THREE.Vector3();
  view.afterDraw = () => {
    if (state.view === 'ride') return;
    const time = now();
    [[near, 0.62], [far, -0.62]].forEach(([node, l], i) => {
      const width = radius(0.72, seen.rho);
      mouth.set(width, height(l), 0).applyMatrix4(axis.matrixWorld);
      mouth.x = width * 0.99;
      const p = view.project(mouth);
      put(node, Math.min(p.x, view.size.w - node.offsetWidth - 14), i ? p.y + 26 : Math.max(p.y - 64, over.offsetHeight - 38));
    });
    if (!result) return;
    const at = time < 0 ? sample(result.left, time) : sample(result.right, time);
    const preview = state.time === null;
    write(near.lastChild, preview ? `${P.n} particles` : time < 0 ? `${at.bits.toFixed(2)} bits left here` : 'scrambled');
    write(far.lastChild, preview ? `${P.n} particles` : time < 0 ? '0.00 bits' : `${at.bits.toFixed(2)} bits here`);
  };

  load();
  tell();
  const onMotion = () => view.invalidate();
  window.addEventListener('motionchange', onMotion);

  return {
    destroy() {
      if (dead) return;
      dead = true;
      window.removeEventListener('motionchange', onMotion);
      lens.dispose();
      view.destroy();
    },
    setActive(on) { view.setActive(on); },
  };
}
