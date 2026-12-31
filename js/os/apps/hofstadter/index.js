// Fractal Butterfly: the energies of electrons on a grid of atoms in a magnetic field, as a solid you can walk round.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { STUDIO } from '../../../core/field.js';
import { skies } from '../../../core/sky.js';
import { el, clamp, damp } from '../../../core/util.js';
import { butterfly } from './physics.js';

const WIDE = 3; // flux 0 to 1
const TALL = 0.4; // for one unit of energy
const DEEP = 3; // share of states filled, 0 to 1
const THICK = 0.007;
const FULL = 44; // the largest denominator shown unless the visitor asks for more
const place = (flux, energy, filled, out = new THREE.Vector3()) => out.set((flux - 0.5) * WIDE, energy * TALL, (filled - 0.5) * DEEP);

/** One colour for each whole number: cool for positive, warm for negative. */
function tint(t) {
  const k = Math.min(Math.abs(t), 9) - 1;
  const hue = t > 0 ? [214, 186, 163, 140, 104, 78, 200, 176, 150][k] : [14, 36, 49, 346, 322, 24, 42, 335, 10][k];
  return new THREE.Color().setHSL(hue / 360, t > 0 ? 0.68 : 0.82, 0.5 + 0.02 * k, THREE.SRGBColorSpace);
}
const signed = (t) => (t > 0 ? `+${t}` : `−${-t}`);

const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
function truth() {
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'The energies are exact for one electron hopping on an endless square grid, at every flux p/q up to the detail you choose. A real field can also sit between those fractions, and a finer comb would fill in more of the picture for ever. Panes thinner than a two-thousandth of the full height are left out. Real electrons also push on each other, which this leaves out.'),
    el('p', {}, 'The whole number on each pane comes from sharing out the filled bands (', link('https://doi.org/10.1063/1.1412464', 'the same colouring by Hall conductance'), ' was published in 2001). It sets how much current flows sideways when the electrons fill every state below that gap, and it can’t change a little: it is a whole number or nothing.'),
    el('p', {}, 'In 2017 a team ', link('https://doi.org/10.1126/science.aao1401', 'saw the butterfly on a quantum computer chip'), ', with one particle of light hopping along nine superconducting qubits.'),
    el('p', {}, 'One electron is easy for an ordinary computer. Many electrons that push on each other in the same field are not: they can form states where the whole numbers turn into fractions. That is where a quantum computer would earn its keep.'),
  );
}

export function mount(root, os) {
  const state = { above: false, turn: 0, detail: 0, wanted: motion.paused ? FULL : 6, growing: !motion.paused, flux: null, at: 0.4, over: null, playing: !motion.paused, clock: 0 };
  let picture = null;
  let job = 0;
  let dead = false;

  // ---------------- markup
  const canvas = el('canvas', { 'aria-label': 'The Hofstadter butterfly in three dimensions. Drag to turn it, and point at a pane to read its number.' });
  const title = el('h2', {}, 'Every energy an electron can have');
  const line = el('p');
  const tags = ['Magnetic field', 'Energy', 'Share of states filled'].map((t) => el('span.hb-tag', { 'aria-hidden': 'true' }, t));
  const tip = el('div.hb-tip', { hidden: true });
  const turn = el('button.btn.primary.hb-go', { type: 'button', onclick: () => { state.above = !state.above; view.essential = true; view.spin.x = 0; view.spin.y = 0; words(); view.invalidate(); } });
  const range = (name, min, max, step, value, oninput) => {
    const out = el('output');
    const input = el('input', { type: 'range', min, max, step, value });
    input.addEventListener('input', () => { oninput(Number(input.value)); view.invalidate(); });
    return { node: el('label.field', {}, el('span', {}, name), out, input), out, input };
  };
  const field = range('Magnetic field', 0, 1000, 1, 400, (v) => { state.at = v / 1000; pickFlux(); });
  const detail = range('Detail: largest denominator', 3, 60, 1, FULL, (v) => { state.growing = false; state.wanted = v; build(); });
  const fluxNow = el('b');
  const fluxWords = el('span');
  const key = el('div.hb-key', { role: 'group', 'aria-label': 'Show the panes with one number' }, [-4, -3, -2, -1, 1, 2, 3, 4].map((t) => {
    const b = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => pin(state.pinned === t ? null : t) }, signed(t));
    b.style.setProperty('--c', `#${tint(t).getHexString()}`);
    return b;
  }));
  root.replaceChildren(el('div.app-layout', {}, el('div.app-stage.hb-stage', {}, canvas, el('div.app-over', {}, title, line), tags, tip), el(
    'div.app-side', {},
    turn,
    el('section', {}, field.node, el('div.stats', {}, el('div.stat', {}, fluxNow, fluxWords))),
    el('section', {}, detail.node, el('p.soft', {}, 'More detail adds more panes in the gaps between the ones you see. It never stops.')),
    el('section', {}, el('h3', {}, 'A whole number on every pane'), key, el('p.soft', {}, 'It counts the one-way lanes of current that run round the edge of the material. The sign says which way round.')),
    truth(),
  )));

  // ---------------- scene
  const kit = createKit('dark');
  const view = mountView(canvas, { tone: 'dark', fov: 9, position: [0, 0, 25], target: [0, 0, 0], fit: 1.06, drag: true, shift: [0, -0.05] });
  const body = new THREE.Group();
  view.root.add(body);
  const uniforms = { chosen: { value: new THREE.Vector2(0, 0) }, dim: { value: 0 }, skyMap: skies.dark };
  const glass = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'attribute vec3 color;attribute vec2 name;attribute float edge;varying vec3 c;varying vec2 id;varying float e;varying vec3 n;varying vec3 v;void main(){c=color;id=name;e=edge;n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-p.xyz);gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform vec2 chosen;uniform float dim;varying vec3 c;varying vec2 id;varying float e;varying vec3 n;varying vec3 v;${STUDIO}
      void main(){
        float rim=pow(abs(e*2.-1.),6.);
        bool mine=abs(id.x-chosen.x)<.5&&(chosen.y>90.||abs(id.y-chosen.y)<.5);
        vec3 k=lit(c*(.7+.5*rim),normalize(n),normalize(v),.2)+c*(.24+.3*rim);
        if(dim>0.)k=mix(k,mine?k*1.25+c*.25:k*.16+vec3(.004),dim);
        gl_FragColor=vec4(k,1.);
        #include <colorspace_fragment>
      }`,
  });
  const panes = new THREE.Mesh(new THREE.BufferGeometry(), glass);
  const threads = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xdfe8f5, transparent: true, opacity: 0.2, depthWrite: false }));
  panes.frustumCulled = false;
  threads.frustumCulled = false;
  const stair = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), kit.paint(0xffffff, { emissive: 1.1 }), 130);
  stair.frustumCulled = false;
  body.add(panes, threads, stair);

  // ---------------- geometry
  /** Each gap becomes a flat slab in the plane where filled share = t × flux + s. */
  function shape({ columns, gaps }) {
    const quads = gaps.reduce((s, g) => s + g.runs.reduce((a, r) => a + r.length - 1, 0), 0);
    const [position, normal, color] = [0, 1, 2].map(() => new Float32Array(quads * 4 * 4 * 3));
    const name = new Float32Array(quads * 4 * 4 * 2);
    const edge = new Float32Array(quads * 4 * 4);
    const index = new Uint32Array(quads * 4 * 6);
    let [v, k] = [0, 0];
    const put = (x, y, z, n, c, g, e) => {
      position.set([x, y, z], v * 3);
      normal.set(n, v * 3);
      color.set([c.r, c.g, c.b], v * 3);
      name.set([g.t, g.s], v * 2);
      edge[v] = e;
      v += 1;
    };
    gaps.forEach((g) => {
      const c = tint(g.t);
      const slope = (g.t * DEEP) / WIDE;
      const size = Math.hypot(slope, 1);
      const out = [-slope / size, 0, 1 / size];
      g.runs.forEach((run) => run.slice(1).forEach((b, i) => {
        const a = run[i];
        const [xa, xb] = [a, b].map((p) => (p.flux - 0.5) * WIDE);
        const [za, zb] = [a, b].map((p) => (g.t * p.flux + g.s - 0.5) * DEEP);
        const [dx, dz] = [out[0] * THICK, out[2] * THICK];
        const sides = [
          [[xa + dx, a.lo, za + dz, 0], [xb + dx, b.lo, zb + dz, 0], [xb + dx, b.hi, zb + dz, 1], [xa + dx, a.hi, za + dz, 1], out],
          [[xb - dx, b.lo, zb - dz, 0], [xa - dx, a.lo, za - dz, 0], [xa - dx, a.hi, za - dz, 1], [xb - dx, b.hi, zb - dz, 1], out.map((n) => -n)],
          [[xa + dx, a.hi, za + dz, 1], [xb + dx, b.hi, zb + dz, 1], [xb - dx, b.hi, zb - dz, 1], [xa - dx, a.hi, za - dz, 1], [0, 1, 0]],
          [[xa - dx, a.lo, za - dz, 1], [xb - dx, b.lo, zb - dz, 1], [xb + dx, b.lo, zb + dz, 1], [xa + dx, a.lo, za + dz, 1], [0, -1, 0]],
        ];
        sides.forEach((s) => {
          index.set([v, v + 1, v + 2, v, v + 2, v + 3], k);
          k += 6;
          for (let j = 0; j < 4; j++) put(s[j][0], s[j][1] * TALL, s[j][2], s[4], c, g, s[j][3]);
        });
      }));
    });
    const geometry = new THREE.BufferGeometry();
    Object.entries({ position: [position, 3], normal: [normal, 3], color: [color, 3], name: [name, 2], edge: [edge, 1] }).forEach(([n, [a, size]]) => geometry.setAttribute(n, new THREE.BufferAttribute(a, size)));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    panes.geometry.dispose();
    panes.geometry = geometry;

    const lines = [];
    const p = new THREE.Vector3();
    columns.forEach((c) => c.bands.forEach(([lo, hi], r) => {
      lines.push(...place(c.flux, lo, r / c.q, p), ...place(c.flux, hi, (r + 1) / c.q, p));
    }));
    threads.geometry.dispose();
    threads.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  }

  async function build() {
    job += 1;
    const mine = job;
    const steps = butterfly(state.wanted);
    let clock = performance.now();
    let step = steps.next();
    while (!step.done) {
      if (performance.now() - clock > 12) {
        await new Promise((ok) => { requestAnimationFrame(ok); }); // eslint-disable-line no-await-in-loop
        if (dead || mine !== job) return;
        clock = performance.now();
      }
      step = steps.next();
    }
    picture = step.value;
    state.detail = state.wanted;
    detail.input.value = state.detail;
    detail.out.textContent = state.detail;
    shape(picture);
    pickFlux();
    view.invalidate();
  }

  /** Light up the energies at one magnetic field: slanted bars are bands, upright ones are gaps. */
  function pickFlux() {
    if (!picture) return;
    const c = picture.columns.reduce((a, b) => (Math.abs(b.flux - state.at) < Math.abs(a.flux - state.at) ? b : a));
    state.flux = c;
    const [from, to, mid] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Object3D()];
    let n = 0;
    const bar = (thick) => {
      mid.position.copy(from).add(to).multiplyScalar(0.5);
      mid.up.set(1, 0, 0);
      mid.lookAt(to);
      mid.scale.set(thick, thick, from.distanceTo(to) + thick);
      mid.updateMatrix();
      stair.setMatrixAt(n, mid.matrix);
      n += 1;
    };
    c.bands.forEach(([lo, hi], r) => {
      place(c.flux, lo, r / c.q, from);
      place(c.flux, hi, (r + 1) / c.q, to);
      bar(0.026);
      if (r + 1 < c.q) { from.copy(to); place(c.flux, c.bands[r + 1][0], (r + 1) / c.q, to); bar(0.01); }
    });
    stair.count = n;
    stair.instanceMatrix.needsUpdate = true;
    field.out.textContent = c.flux.toFixed(3);
    fluxNow.textContent = `${c.q} ${c.q === 1 ? 'band' : 'bands'}`;
    fluxWords.textContent = `at ${c.p}/${c.q} of a flux quantum through each square of atoms`;
  }
  function pin(t) {
    state.pinned = t;
    [...key.children].forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === (t && signed(t)))));
    if (t) uniforms.chosen.value.set(t, 99);
    view.invalidate();
  }
  function words() {
    turn.textContent = state.above ? 'Back to the butterfly' : 'Look from above';
    line.textContent = state.above
      ? 'From above, the fractal turns into straight lines. The slope of each line is its whole number.'
      : 'Electrons on a grid of atoms, in a magnetic field. Each coloured pane is a gap: energies no electron can have there.';
  }

  // ---------------- pointing at a pane
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  function hover(e) {
    const box = canvas.getBoundingClientRect();
    point.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(point, view.camera);
    const hit = e.buttons || !picture ? null : ray.intersectObject(panes)[0];
    const id = hit && panes.geometry.attributes.name;
    state.over = hit ? { t: id.getX(hit.face.a), s: id.getY(hit.face.a) } : null;
    tip.hidden = !hit;
    if (hit) {
      const { t, s } = state.over;
      uniforms.chosen.value.set(t, s);
      tip.textContent = `${signed(t)}: ${Math.abs(t)} ${Math.abs(t) === 1 ? 'lane' : 'lanes'} of current ${t > 0 ? 'one way' : 'the other way'} round`;
      tip.style.left = `${clamp(e.clientX - box.left, 110, box.width - 110)}px`;
      tip.style.top = `${e.clientY - box.top}px`;
    } else if (state.pinned) uniforms.chosen.value.set(state.pinned, 99);
    view.invalidate();
  }
  const leave = () => { state.over = null; tip.hidden = true; if (state.pinned) uniforms.chosen.value.set(state.pinned, 99); view.invalidate(); };
  canvas.addEventListener('pointermove', hover);
  canvas.addEventListener('pointerdown', hover);
  canvas.addEventListener('pointerleave', leave);

  view.update = ({ dt }) => {
    if (state.playing) state.clock += dt;
    state.turn = dt ? damp(state.turn, Number(state.above), 3.2, dt) : Number(state.above);
    const ease = state.turn * state.turn * (3 - 2 * state.turn);
    const sway = (1 - ease) * (state.over ? 0.6 : 1);
    body.rotation.set((-Math.PI / 2) * ease + 0.16 * (1 - ease), sway * 0.42 * Math.sin(state.clock * 0.32 + 0.9), 0);
    view.root.rotation.set(view.spin.x, view.spin.y, 0);
    uniforms.dim.value = dt ? damp(uniforms.dim.value, Number(Boolean(state.over || state.pinned)), 9, dt) : Number(Boolean(state.over || state.pinned));
    threads.material.opacity = 0.2 - 0.17 * ease;
    if (state.growing && state.detail === state.wanted && dt) { // draw itself in, coarse to fine
      if (state.wanted >= FULL) state.growing = false;
      else if (state.clock > state.next) { state.wanted = Math.min(FULL, Math.ceil(state.wanted * 1.22)); state.next = state.clock + 0.32; build(); }
    }
  };
  state.next = 0.5;
  const spots = [[0, -1.78, 0], [-1.66, 0, 0], [-1.66, 0, 0]];
  const spot = new THREE.Vector3();
  view.afterDraw = () => tags.forEach((tag, i) => {
    spot.fromArray(spots[i]);
    if (i === 0) spot.set(0, -1.78 * (1 - state.turn), -1.64 * state.turn);
    const p = view.project(body.localToWorld(spot));
    const shown = [1, 1 - state.turn * 1.6, state.turn * 1.6 - 0.6][i];
    tag.style.opacity = clamp(shown, 0, 1);
    tag.style.transform = `translate(${p.x.toFixed(1)}px, ${Math.min(p.y, view.size.h - 16).toFixed(1)}px) translate(-50%, -50%)${i ? ' rotate(-90deg)' : ''}`;
  });

  const onMotion = (e) => { state.playing = !e.detail; view.invalidate(); };
  window.addEventListener('motionchange', onMotion);
  words();
  build();
  os.log(`Fractal Butterfly: exact bands for every flux up to denominator ${FULL}`);

  return {
    setActive(on) { view.setActive(on); },
    destroy() {
      dead = true;
      window.removeEventListener('motionchange', onMotion);
      view.destroy();
    },
  };
}
