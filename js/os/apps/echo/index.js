// Quantum Echo: change one qubit out of thousands and see everything the change goes on to touch.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { volume } from '../../../core/field.js';
import { lineChart } from '../../../core/charts.js';
import { el, clamp, damp } from '../../../core/util.js';
import { rng } from '../../../quantum/sim.js';
import { circuit, spread } from './physics.js';

const N = 95; // qubits along each side of the chip
const STEPS = 47;
const LAYERS = STEPS + 1;
const RATE = 6.5; // steps shown per second
const MIDDLE = ((N * N) - 1) / 2;
const SIZE = 1.5;

// Marching from cell to cell, and testing each full cell for a ball. The top layer is step 0.
const MARCH = `uniform sampler3D hits;uniform float now;uniform float cut;uniform float first;uniform float fine;
  const ivec3 SIZE=ivec3(${N},${LAYERS},${N});
  float at(ivec3 c){return all(greaterThanEqual(c,ivec3(0)))&&all(lessThan(c,SIZE))?texelFetch(hits,c,0).r*255.:0.;}
  vec4 march(vec3 from,vec3 ray,float near,float far,vec2 pixel){
    vec3 size=vec3(SIZE);vec3 o=(from*.5+.5)*size,d=ray*.5*size;float len=length(d);
    vec3 p=o+d*(near+1e-4);ivec3 c=ivec3(floor(p));ivec3 go=ivec3(sign(d));
    vec3 each=abs(1./d),next=(vec3(c)+step(0.,d)-o)/d;
    int last=int(floor(now));vec4 sum=vec4(0.);
    for(int i=0;i<${2 * N + LAYERS + 4};i++){
      if(any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,SIZE))||sum.a>.985)break;
      int layer=SIZE.y-1-c.y;
      if(layer<=last&&float(layer)>=first&&float(c.z)<cut){
        float v=at(c);
        float r=v>.5?(layer==last?.18+.3*fract(now):.47):layer==last?.11:0.;
        if(r>0.){
          vec3 m=vec3(c)+.5-o;float t=dot(m,d)/(len*len);vec3 w=d*t-m;float miss=length(w);
          float px=t*len*fine,cover=clamp((r-miss)/px+.5,0.,1.);
          if(cover>0.&&t>0.){
            float h=sqrt(max(r*r-miss*miss,0.));vec3 n=(w-d/len*h)/r;
            vec3 tint=v<.5?vec3(.33,.32,.31):v<1.5?vec3(.9,.1,.045):v<2.5?vec3(1.,.55,.0):vec3(.0,.27,.33);
            ivec3 s=ivec3(sign(n));float shade=1.;
            if(v>.5&&layer<=last)shade-=.2*(step(.5,at(c+ivec3(s.x,0,0)))+step(.5,at(c+ivec3(0,s.y,0)))+step(.5,at(c+ivec3(0,0,s.z))));
            vec3 k=v<.5?tint*.8:lit(tint*(.5+.5*shade),normalize(turn*(n*2./size)),normalize(turn*-ray),.3*shade)*(.5+.5*shade)+tint*.2;
            float a=cover*(v<.5?.5:1.);
            sum+=vec4(k*a,a)*(1.-sum.a);
          }
        }
      }
      if(next.x<next.y&&next.x<next.z){next.x+=each.x;c.x+=go.x;}
      else if(next.y<next.z){next.y+=each.y;c.y+=go.y;}
      else{next.z+=each.z;c.z+=go.z;}
    }
    return sum;
  }`;

const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
function truth() {
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'Every ball is worked out, not drawn by hand. The circuit puts one gate on each qubit, then a CZ gate between every pair of neighbours, 47 times over. The colours say what the change has turned into on that qubit: red for a bit flip (X), teal for a phase flip (Z), gold for both (Y). A full simulation of nine qubits gives the same patterns, whatever state the qubits start in.'),
    el('p', {}, 'Written out in full, the state of 9,025 qubits would need a list whose length has 2,717 digits. This works on an ordinary computer only because every gate here belongs to a small set, the Clifford gates. They turn one simple change into another, so two bits for each qubit are enough.'),
    el('p', {}, 'With other gates, each change becomes a mixture of many patterns at once, and that shortcut is gone. That is the kind of circuit Google ran: ', link('https://doi.org/10.1126/science.abg5029', 'spreading damage on 53 qubits in 2021'), ', then ', link('https://doi.org/10.1038/s41586-025-09526-6', 'echoes on a 103-qubit chip in 2025'), ', where the patterns interfere with each other. Google says the second is out of reach of the best supercomputers.'),
    el('p', {}, 'Real qubits also pick up damage nobody asked for. Here there is only the one you put in.'),
  );
}

export function mount(root, os) {
  const state = { share: 0, seed: 4, pokes: [MIDDLE], now: motion.paused ? STEPS : 0, playing: !motion.paused, cut: 0, flat: false, lay: 0 };
  let result = null;
  const rand = rng(12);

  // ---------------- markup
  const canvas = el('canvas', { 'aria-label': 'A stack of layers, one for each step in time. Balls mark the qubits that a single change has touched. Drag to turn it.' });
  const title = el('h2');
  const line = el('p');
  const now = el('p.qe-now', { role: 'status' });
  const button = (text, onclick, more = {}) => el('button.btn', { type: 'button', onclick, ...more }, text);
  const poke = button('Change another qubit', () => { state.pokes = [...state.pokes.slice(-4), Math.floor(N * (0.2 + 0.6 * rand())) * N + Math.floor(N * (0.2 + 0.6 * rand()))]; work(); again(); }, { class: 'btn primary qe-go' });
  const play = button('', () => (state.now >= STEPS ? again() : setPlaying(!state.playing, true)));
  const range = (name, min, max, step, value, oninput) => {
    const out = el('output');
    const input = el('input', { type: 'range', min, max, step, value });
    input.addEventListener('input', () => { oninput(Number(input.value)); view.invalidate(); });
    return { node: el('label.field', {}, el('span', {}, name), out, input), out, input };
  };
  const odd = range('Odd gates mixed in', 0, 100, 1, 0, (v) => { state.share = (v / 100) ** 3; if (state.now < 12) state.now = STEPS; work(); });
  const time = range('Step', 0, STEPS, 1, 0, (v) => { state.now = v; setPlaying(false); });
  const cut = range('Cut away the front', 0, 100, 1, 0, (v) => { state.cut = v; cut.out.textContent = v ? `${v}%` : 'off'; });
  const seg = (name, options, pick) => {
    const all = options.map((o) => el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => pick(o) }, o));
    return { node: el('div.seg', { role: 'group', 'aria-label': name }, all), mark: (o) => all.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === o))) };
  };
  const PRESETS = { Same: 0, 'A few odd': 20, Random: 100 };
  const presets = seg('Gates', Object.keys(PRESETS), (o) => { odd.input.value = PRESETS[o]; odd.input.dispatchEvent(new Event('input')); });
  const views = seg('What to show', ['Every step', 'One step'], (o) => { state.flat = o === 'One step'; views.mark(o); view.essential = true; view.invalidate(); });
  const chartHost = el('div');
  root.replaceChildren(el('div.app-layout', {}, el('div.app-stage.qe-stage', {}, canvas, el('div.app-over', {}, title, line), now), el(
    'div.app-side', {},
    poke,
    el('section', {}, odd.node, presets.node),
    el('section', {}, views.node, time.node, cut.node, el('div.btn-row', {}, play, button('Start again', () => { state.pokes = [MIDDLE]; work(); again(); }))),
    el('section', {}, el('h3', {}, 'Qubits touched at each step'), chartHost),
    truth(),
  )));
  const chart = lineChart(chartHost, { label: 'Number of qubits touched at each step', min: 0, height: 170, xLabel: 'Step' });

  // ---------------- scene
  const view = mountView(canvas, { tone: 'light', fov: 24, position: [0, 3.3, 8.2], target: [0, -0.06, 0], fit: 0.98, drag: true, dprCap: 1.5, shift: [0, -0.05] });
  const data = new Uint8Array(N * N * LAYERS);
  const texture = new THREE.Data3DTexture(data, N, LAYERS, N);
  Object.assign(texture, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, unpackAlignment: 1 });
  const uniforms = { hits: { value: texture }, now: { value: 0 }, cut: { value: N }, first: { value: 0 }, fine: { value: 0.001 } };
  const body = new THREE.Group();
  const block = volume(uniforms, MARCH, { tone: 'light' });
  block.scale.set(SIZE, (SIZE * LAYERS) / N, SIZE);
  body.add(block);
  body.rotation.y = 0.62;
  view.root.add(body);

  // ---------------- the damage
  function work() {
    result = spread(N, STEPS, circuit(N, STEPS, state.share, rng(state.seed)), state.pokes);
    result.layers.forEach((layer, t) => {
      const y = LAYERS - 1 - t;
      for (let r = 0; r < N; r++) data.set(layer.subarray(r * N, r * N + N), (r * LAYERS + y) * N);
    });
    texture.needsUpdate = true;
    presets.mark(Object.keys(PRESETS).find((k) => PRESETS[k] === Number(odd.input.value)));
    odd.out.textContent = state.share ? `${Number((100 * state.share).toPrecision(2))}%` : 'none';
    title.textContent = state.share === 0 ? 'One change makes a fractal' : state.share < 0.15 ? 'Order breaks down' : 'Chaos';
    const start = 'One qubit out of 9,025 is changed at the top. Each layer down is one step later. ';
    line.textContent = start + (state.share === 0 ? 'Every qubit gets the same gates, so the damage is a fractal.'
      : state.share < 0.15 ? 'A few odd gates are enough to spoil the pattern.' : 'With gates picked at random, no pattern is left. Undoing it means undoing every step.');
    tell();
    view.invalidate();
  }
  let told = -1;
  function tell() {
    const t = Math.floor(state.now);
    told = t;
    time.input.value = t;
    time.out.textContent = t;
    name();
    now.textContent = `Step ${t}: ${result.touched[t].toLocaleString('en-US')} of ${(N * N).toLocaleString('en-US')} qubits touched`;
    chart.set([{ name: 'Qubits touched', points: result.touched.map((v, i) => [i, v]) }], { mark: t });
  }
  const name = () => { play.textContent = state.now >= STEPS ? 'Play again' : state.playing ? 'Pause' : 'Play'; };
  function again() { state.now = 0; setPlaying(true, true); }
  function setPlaying(on, byVisitor) {
    state.playing = on;
    if (byVisitor) view.essential = on;
    name();
    view.invalidate();
  }

  view.update = ({ dt }) => {
    if (state.playing && dt) {
      state.now = Math.min(STEPS, state.now + dt * RATE);
      body.rotation.y += dt * 0.1;
    }
    if (Math.floor(state.now) !== told) tell();
    state.lay = dt ? damp(state.lay, Number(state.flat), 4, dt) : Number(state.flat); // lay one step flat, facing the viewer
    view.root.rotation.set(view.spin.x + 0.62 * state.lay, view.spin.y, 0);
    body.position.y = state.lay * SIZE * 2 * ((state.now + 0.5) / N - LAYERS / N / 2);
    uniforms.first.value = state.lay > 0.5 ? Math.floor(state.now) : 0;
    uniforms.now.value = state.now >= STEPS || !state.playing ? Math.floor(state.now) + 0.97 : state.now;
    const goal = N * (1 - state.cut / 100) + 0.01;
    uniforms.cut.value = dt ? damp(uniforms.cut.value, goal, 9, dt) : goal;
    if (state.cut && dt) body.rotation.y = damp(body.rotation.y % (2 * Math.PI), clamp(body.rotation.y % (2 * Math.PI), -0.4, 0.4), 3, dt); // keep the cut face in view
    uniforms.fine.value = (2 * Math.tan((12 * Math.PI) / 180)) / canvas.height;
  };

  const onMotion = (e) => { if (!view.essential) setPlaying(!e.detail); };
  window.addEventListener('motionchange', onMotion);
  cut.out.textContent = 'off';
  views.mark('Every step');
  setPlaying(state.playing);
  work();
  os.log('Quantum Echo: 9,025 qubits, 47 steps, two bits each');

  return {
    setActive(on) { view.setActive(on); },
    destroy() {
      window.removeEventListener('motionchange', onMotion);
      texture.dispose();
      view.destroy();
    },
  };
}
