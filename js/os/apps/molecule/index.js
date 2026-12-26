// Molecule Lab: pull a molecule apart and watch its electrons, worked out by a small quantum circuit.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { lineChart } from '../../../core/charts.js';
import { clamp, damp, el } from '../../../core/util.js';
import { rng } from '../../../quantum/sim.js';
import {
  CHEMICAL_ACCURACY, Cloud, MOLECULES, Surface, Vqe, densityAt, densityGaussians, densityMatrix, shotNoise, solve,
} from './physics.js';

const UNIT = 0.72; // scene units per bohr
const LEVEL = 0.03; // the glass skin sits where the density is 0.03 electrons per cubic bohr
const DOTS = 6000;
const MAX_GAUSSIANS = 90; // ten pairs of orbitals, nine products each
const SAMPLES = 65; // distances on the energy curve: a power of two, plus one
const FLOOR = -2.45; // height of the contour map, in bohr

const TEXT = {
  h2: {
    label: 'H₂',
    name: 'Hydrogen',
    about: 'Two protons and two electrons: the smallest neutral molecule.',
    joined: 'Two atoms, one shared cloud. The electrons between the nuclei are the bond.',
    parted: 'The cloud has split in two. Each atom leaves with one electron.',
  },
  hehp: {
    label: 'HeH⁺',
    name: 'Helium hydride ion',
    about: 'Helium with an extra proton. Probably the first compound to form after the Big Bang.',
    joined: 'Helium holds most of the cloud and lends a little to the bare proton beside it.',
    parted: 'This bond breaks unevenly. Helium keeps both electrons and the proton leaves with none.',
  },
  h3p: {
    label: 'H₃⁺',
    name: 'Trihydrogen ion',
    about: 'Three protons held together by only two electrons. It is common in the clouds between stars.',
    joined: 'Two electrons, spread evenly round a triangle, hold three protons together.',
    parted: 'Two electrons shared by three distant protons: two thirds of an electron each, on average.',
  },
  h4: {
    label: 'H₄',
    name: 'A row of four hydrogens',
    about: 'Not a stable molecule, but a hard test: stretch it and all four electrons are entangled.',
    joined: 'Four atoms in a row share four electrons along the chain.',
    parted: 'The chain has come apart into four single atoms with one electron each.',
  },
};

const minus = (s) => String(s).replace('-', '−');
const milli = (hartree) => { const v = Math.max(0, hartree) * 1000; return v < 0.001 ? 'under 0.001' : v.toFixed(v < 1 ? 3 : 1); };
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

const GAUSSIANS = `
uniform vec4 g[${MAX_GAUSSIANS}];
uniform float w[${MAX_GAUSSIANS}];
uniform int count;
`;

/** Brightness = electrons along your line of sight. Each Gaussian integrates exactly, so there is no ray marching. */
function buildGlow(uniforms) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform vec3 size; uniform vec3 middle; varying vec3 p; varying vec3 eye;
      void main() {
        p = position * size + middle;
        eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz * size + middle;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `${GAUSSIANS}
      varying vec3 p; varying vec3 eye;
      void main() {
        vec3 ray = normalize(p - eye);
        float sum = 0.;
        for (int i = 0; i < ${MAX_GAUSSIANS}; i++) {
          if (i >= count) break;
          vec3 d = g[i].xyz - eye;
          float along = dot(d, ray);
          sum += w[i] * exp(-g[i].w * max(0., dot(d, d) - along * along));
        }
        float a = 1. - exp(-3.4 * max(0., sum));
        vec3 c = mix(vec3(.01, .16, .17), vec3(.06, .56, .46), smoothstep(0., .5, a));
        c = mix(c, vec3(.92, 1., .9), smoothstep(.45, .98, a));
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.;
        gl_FragColor = vec4(c, a * .96 + grain);
      }`,
    transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide,
  }));
  o.renderOrder = -2;
  o.frustumCulled = false;
  return o;
}

/** Contour map on the floor: the same density seen from straight above, one line per doubling. */
function buildMap(uniforms) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 p; varying vec2 u; uniform float span; void main() { u = position.xz; p = u * span; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${GAUSSIANS}
      varying vec2 p; varying vec2 u;
      void main() {
        float sum = 1e-7;
        for (int i = 0; i < ${MAX_GAUSSIANS}; i++) {
          if (i >= count) break;
          vec2 d = p - g[i].xz;
          sum += w[i] * exp(-g[i].w * dot(d, d));
        }
        float level = log2(sum / .004);
        float line = 1. - smoothstep(.4, 1.5, abs(fract(level - .5) - .5) / fwidth(level));
        float inside = smoothstep(-.6, .4, level);
        float fade = 1. - smoothstep(.55, 1., length(u));
        float a = (line * (.16 + .07 * clamp(level, 0., 7.)) + .035 * clamp(level, 0., 7.)) * inside * fade;
        gl_FragColor = vec4(mix(vec3(.2, .55, .5), vec3(.8, 1., .93), clamp(level / 8., 0., 1.)), a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  o.renderOrder = -3;
  o.frustumCulled = false;
  return o;
}

/** Thin glass skin at one density level: studio reflections, plus a rim that brightens where you see it edge-on. */
function buildSkin(side) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0x000000, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.05, depthWrite: false, side,
  });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.8);
      outgoingLight += rim * vec3(.36, .82, .72) * ${side === THREE.FrontSide ? '.85' : '.3'};
      diffuseColor.a = clamp(max(diffuseColor.a + rim * .42, dot(outgoingLight, vec3(.34)) * .85), 0., 1.);
      #include <opaque_fragment>`);
  };
  return m;
}

function buildScene(kit) {
  const root = new THREE.Group();
  root.scale.setScalar(UNIT);
  const shared = {
    g: { value: Array.from({ length: MAX_GAUSSIANS }, () => new THREE.Vector4()) },
    w: { value: new Float32Array(MAX_GAUSSIANS) },
    count: { value: 0 },
  };
  const glow = buildGlow({ ...shared, size: { value: new THREE.Vector3(1, 1, 1) }, middle: { value: new THREE.Vector3() } });
  const map = buildMap({ ...shared, span: { value: 1 } });
  map.position.y = FLOOR;

  const surface = new Surface();
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.BufferAttribute(surface.positions, 3).setUsage(THREE.DynamicDrawUsage));
  skin.setAttribute('normal', new THREE.BufferAttribute(surface.normals, 3).setUsage(THREE.DynamicDrawUsage));
  skin.setIndex(new THREE.BufferAttribute(surface.index, 1).setUsage(THREE.DynamicDrawUsage));
  const skins = [THREE.BackSide, THREE.FrontSide].map((side, i) => {
    const o = new THREE.Mesh(skin, buildSkin(side));
    o.renderOrder = 2 + i * 2;
    o.frustumCulled = false;
    return o;
  });

  const cloud = new Cloud(DOTS, rng(11));
  const dots = new THREE.BufferGeometry();
  dots.setAttribute('position', new THREE.BufferAttribute(cloud.points, 3).setUsage(THREE.DynamicDrawUsage));
  const { map: dot } = kit.glow(0xffffff).material;
  const points = new THREE.Points(dots, new THREE.PointsMaterial({
    map: dot, color: 0xc9fff0, size: 0.07, opacity: 0.75, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  points.renderOrder = 3;
  points.frustumCulled = false;

  // Nuclei are drawn after the glow, so they stay crisp inside it. They are thousands of times too large here.
  const looks = { H: kit.paint(0xf4f5f2, { roughness: 0.28, opacity: 0.999 }), He: kit.paint(0xffcd80, { metalness: 1, roughness: 0.24, opacity: 0.999 }) };
  const nuclei = Array.from({ length: 4 }, () => {
    const o = kit.sphere(0.15, looks.H, 40);
    o.renderOrder = 1;
    return o;
  });
  const bar = kit.paint(0x9aa3a6, { emissive: 0.25, roughness: 0.6 });
  const ruler = [kit.box(1, 0.018, 0.018, bar, 0), kit.box(0.018, 0.2, 0.018, bar, 0), kit.box(0.018, 0.2, 0.018, bar, 0)];
  root.add(map, glow, ...skins, points, ...nuclei, ...ruler);

  return {
    root,
    nuclei,
    cloud,
    surface,
    labelAt: new THREE.Vector3(),
    reach: 2,
    show({ atoms }, P) {
      let count = 0;
      densityGaussians(atoms, P).forEach(([x, y, z, a, k]) => {
        const weight = k * Math.sqrt(Math.PI / a);
        if (Math.abs(weight) < 2e-4) return; // too faint to see
        shared.g.value[count].set(x, y, z, a);
        shared.w.value[count] = weight;
        count += 1;
      });
      shared.count.value = count;
      const xs = atoms.map((a) => a.p[0]);
      const ys = atoms.map((a) => a.p[1]);
      const { size, middle } = glow.material.uniforms;
      size.value.set(Math.max(...xs) - Math.min(...xs) + 9, Math.max(...ys) - Math.min(...ys) + 9, 9);
      middle.value.set(0, (Math.max(...ys) + Math.min(...ys)) / 2, 0);
      glow.scale.copy(size.value);
      glow.position.copy(middle.value);
      map.material.uniforms.span.value = Math.max(...xs) + 4;
      map.scale.setScalar(Math.max(...xs) + 4);
      const low = Math.min(...ys);
      map.position.y = low + FLOOR;
      this.reach = Math.max(...xs) + 2.5;
      this.height = [low + FLOOR, Math.max(...ys) + 2.9]; // headroom for the caption

      nuclei.forEach((o, i) => {
        o.visible = i < atoms.length;
        if (!o.visible) return;
        o.position.set(...atoms[i].p);
        o.material = looks[atoms[i].name];
        o.scale.setScalar(atoms[i].name === 'He' ? 1.35 : 1);
      });
      // The ruler runs between the two lowest neighbouring nuclei.
      const pair = [...atoms].sort((a, b) => a.p[1] - b.p[1] || a.p[0] - b.p[0]).slice(0, 2).map((a) => a.p[0]);
      const [a, b] = [Math.min(...pair), Math.max(...pair)];
      const y = low - 1.72;
      ruler[0].position.set((a + b) / 2, y, 0);
      ruler[0].scale.x = b - a;
      ruler[1].position.set(a, y, 0);
      ruler[2].position.set(b, y, 0);
      this.labelAt.set((a + b) / 2, y, 0);

      surface.build(atoms, P, LEVEL);
      skin.setDrawRange(0, surface.indices);
      skin.attributes.position.needsUpdate = true;
      skin.attributes.normal.needsUpdate = true;
      skin.index.needsUpdate = true;
      cloud.aim(atoms, P);
      dots.attributes.position.needsUpdate = true;
    },
    stir() {
      cloud.stir(0.05, 0.03);
      dots.attributes.position.needsUpdate = true;
    },
  };
}

/** Log scale from a millionth of a hartree to one hartree, with the zone chemists aim for. */
function buildMeter() {
  const place = (hartree) => clamp((Math.log10(Math.max(hartree, 1e-9)) + 6) / 6) * 100;
  const mark = (name, color) => {
    const value = el('b');
    const pin = el('i', { style: `background:${color}` });
    return { pin, value, row: el('div', {}, el('span', {}, el('i', { style: `background:${color}` }), name), value) };
  };
  const simple = mark('Simple estimate (Hartree-Fock)', 'var(--c4)');
  const circuit = mark('Quantum circuit', 'var(--c3)');
  const zone = place(CHEMICAL_ACCURACY);
  const node = el(
    'div.ml-meter', {},
    el('h3', {}, 'Distance from the exact answer'),
    el('div.ml-scale', { 'aria-hidden': 'true' }, el('div.ml-zone', { style: `width:${zone}%` }), simple.pin, circuit.pin),
    el('div.ml-key.small', { 'aria-hidden': 'true' }, el('span', {}, 'Chemical accuracy'), el('span.soft', {}, 'Far off')),
    el('div.ml-rows', {}, simple.row, circuit.row),
    el('p.small.soft', {}, `In thousandths of a hartree, the energy unit for electrons. Below ${(CHEMICAL_ACCURACY * 1000).toFixed(1)}, a prediction is good enough for most chemistry.`),
  );
  return {
    node,
    set(hf, vqe) {
      [[simple, hf], [circuit, vqe]].forEach(([m, v]) => {
        m.pin.style.left = `${place(v)}%`;
        m.value.textContent = milli(v);
      });
    },
  };
}

function truth() {
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  return el(
    'details.truth', {}, el('summary', {}, 'What’s real here'),
    el('p', {}, 'Computed exactly, in this page: the forces between every electron and nucleus, the qubit version of the problem, the circuit’s state, and the exact answer it is compared with. The cloud is read from the circuit’s state, so it changes as the loop runs. Its glass skin sits at 0.03 electrons per cubic bohr.'),
    el('p', {}, 'Simplified: each atom gets one fixed orbital shape (the STO-3G set), so “exact” means exact for that set. It puts the best H₂ distance at 0.735 Å, close to the measured ', link('https://cccbdb.nist.gov/expgeom2x.asp?casno=1333740', '0.741 Å'), ', but it is 0.14 Å too long for HeH⁺. Nuclei are drawn far too large. The qubits here are perfect.'),
    el('p', {}, 'Real machines have run this loop. HeH⁺ came first, on a ', link('https://arxiv.org/abs/1304.3061', 'photonic chip in 2014'), '. H₂ followed on ', link('https://arxiv.org/abs/1512.06860', 'superconducting qubits in 2016'), ', molecules up to BeH₂ at ', link('https://arxiv.org/abs/1704.05018', 'IBM in 2017'), ' and chains of hydrogen at ', link('https://arxiv.org/abs/2004.04174', 'Google in 2020'), '.'),
    el('p', {}, 'A quantum computer adds nothing at this size: your browser solves each of these in milliseconds. The hope is for molecules with dozens of strongly entangled electrons. For the nitrogen-fixing cluster FeMoco, a ', link('https://arxiv.org/abs/2011.03494', '2021 study'), ' estimated about four million physical qubits and four days. A ', link('https://arxiv.org/abs/2605.30455', '2026 preprint'), ' estimates 89,000 qubits and under a month. No such machine exists yet.'),
  );
}

export function mount(root, os) {
  const kit = createKit('dark');
  const scene = buildScene(kit);
  const inner = new THREE.Group();
  inner.add(scene.root);

  const curves = {}; // per molecule: { hf, exact, vqe, done }
  let id = 'h2';
  let distance = MOLECULES.h2.start;
  let problem = solve(id, distance);
  let vqe = new Vqe(problem);
  let run = 0; // increases whenever the current loop should stop
  let looping = false;
  let glide = null; // { to, speed } while the atoms are being pulled for the visitor
  let held = null; // set while the visitor is dragging a nucleus
  let active = true;
  let alive = true;
  let history = [];
  let seed = 4;

  // Stage
  const canvas = el('canvas', { 'aria-label': 'The molecule, its nuclei and its electron cloud. Drag an atom to stretch the bond, or drag elsewhere to turn it.' });
  const caption = el('p.soft', { 'aria-live': 'polite' });
  const ruler = el('output.ml-ruler');
  const tags = Array.from({ length: 4 }, () => el('span.ml-tag', { 'aria-hidden': 'true' }));
  const stage = el('div.app-stage.ml-stage', {}, canvas, el('div.app-over', {}, el('h2', {}, 'Pull a molecule apart'), caption), ruler, ...tags);

  // Energy curve and distance slider share one axis
  const curveHost = el('div');
  const slider = el('input', { type: 'range', min: 0, max: 1000, step: 1, 'aria-label': 'Distance between neighbouring atoms, in ångström' });
  const reading = el('output');
  const curvePanel = el(
    'div.ml-curve', {},
    curveHost,
    el('div.ml-slide', {}, slider),
    el('div.ml-ends.small.soft', {}, el('span', {}, 'Closer'), el('label', {}, 'Distance between atoms ', reading), el('span', {}, 'Further')),
  );
  const curve = lineChart(curveHost, { label: 'Energy of the molecule against the distance between atoms', height: 172, yLabel: 'Energy, hartree' });

  // Controls
  const seg = el('div.seg', { role: 'group', 'aria-label': 'Molecule' }, Object.keys(TEXT).map((k) => el('button', { type: 'button', 'data-id': k, 'aria-label': `${TEXT[k].name}, ${TEXT[k].label}`, onclick: () => choose(k) }, TEXT[k].label)));
  const about = el('p.small.soft');
  const go = el('button.btn.primary', { type: 'button', onclick: () => runLoop() }, 'Run the loop');
  const pull = el('button.btn', { type: 'button', onclick: () => startGlide() }, 'Pull apart');
  const status = el('p.small');
  const loopHost = el('div');
  const loopChart = lineChart(loopHost, { label: 'Energy above the exact answer after each pass of the loop', min: 0, height: 150, xLabel: 'Pass', yLabel: 'Thousandths of a hartree above exact' });
  const how = el('p.small.soft');
  const meter = buildMeter();
  const noise = el('p.small.soft');
  const terms = el('div.mono.ml-terms');
  const side = el(
    'div.app-side', {},
    el('div.ml-block', {}, seg, about),
    el('div.btn-row', {}, go, pull),
    el('div.ml-block', {}, el('h3', {}, 'The loop, pass by pass'), status, loopHost),
    meter.node,
    el('div.ml-block', {}, el('h3', {}, 'How the loop works'), how),
    el('div.ml-block', {}, el('h3', {}, 'Why chemists care'), el('p.small.soft', {}, 'Catalysts, batteries and medicines all come down to how electrons rearrange. Ordinary computers handle most molecules well, and tiny ones like these exactly. They struggle when many electrons are strongly entangled. Those cases are where a large quantum computer may help.')),
    el('details.truth', {}, el('summary', {}, 'The question put to the qubits'), noise, terms),
    truth(),
  );
  root.append(el('div.app-layout', {}, el('div.ml-main', {}, stage, curvePanel), side));

  // View
  const at = new THREE.Vector3();
  const view = mountView(canvas, {
    tone: 'dark', fov: 30, position: [0, 1.15, 8], target: [0, 0, 0], fit: 1.45, drag: true, exposure: 1.05, dprCap: 1.75,
    update: ({ t, dt }) => {
      inner.rotation.y = 0.32 * Math.sin(t * 0.21);
      if (glide) {
        const step = glide.speed * dt;
        const left = glide.to - distance;
        if (Math.abs(left) <= step) { setDistance(glide.to); stopGlide(); } else setDistance(distance + Math.sign(left) * step);
      }
      if (dt) scene.stir();
      frameShot(dt);
    },
  });
  view.root.add(inner);
  view.afterDraw = () => {
    inner.updateWorldMatrix(true, true);
    const put = (node, p) => { node.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`; };
    put(ruler, view.project(scene.root.localToWorld(at.copy(scene.labelAt))));
    problem.atoms.forEach((a, i) => {
      const p = view.project(scene.root.localToWorld(at.set(...a.p)));
      p.y -= 24 * (a.name === 'He' ? 1.2 : 1);
      put(tags[i], p);
    });
  };

  function frameShot(dt) { // keep the whole cloud in frame as the molecule grows
    const [low, high] = scene.height;
    const middle = ((low + high) / 2 - 0.12) * UNIT;
    const far = Math.max(scene.reach * UNIT * 2.85, (high - low) * UNIT * 2.08);
    const k = dt ? 5 : 1e9;
    const d = damp(view.camera.position.z, far, k, dt || 1);
    view.target.y = damp(view.target.y, middle, k, dt || 1);
    view.camera.position.set(0, view.target.y + d * 0.17, d);
  }

  function drawCurve() {
    const c = curves[id];
    curve.set([
      { name: 'Simple estimate', color: 'var(--c4)', points: c.hf },
      { name: 'Exact', color: 'var(--ink)', points: c.exact },
      { name: 'Quantum circuit', color: 'var(--c3)', dash: true, points: c.vqe },
    ], { mark: distance });
  }

  /** Work out the energy curve a few points at a time: a coarse outline of the whole range first, then the gaps. */
  async function traceCurve(which) {
    const c = { hf: [], exact: [], vqe: [] };
    curves[which] = c;
    const [a, b] = MOLECULES[which].range;
    const order = [];
    for (let stride = SAMPLES - 1; stride >= 1; stride /= 2) {
      for (let i = 0; i < SAMPLES; i += stride) if (!order.includes(i)) order.push(i);
    }
    let spent = performance.now();
    for (let k = 0; k < order.length; k++) {
      const x = a + ((b - a) * order[k]) / (SAMPLES - 1);
      const p = solve(which, x);
      const add = (list, y) => { list.push([x, y]); list.sort((u, v) => u[0] - v[0]); };
      add(c.hf, p.hf.energy);
      add(c.exact, p.exact.energy);
      add(c.vqe, new Vqe(p).converge().energy);
      if (performance.now() - spent > 14 || k === order.length - 1) {
        if (id === which && k > 1) drawCurve();
        await wait(16);
        if (!alive) return;
        spent = performance.now();
      }
    }
  }

  function showNumbers() {
    const { hf, exact, ham, ansatz, atoms } = problem;
    meter.set(hf.energy - exact.energy, vqe.energy - exact.energy);
    ruler.textContent = `${distance.toFixed(2)} Å`;
    reading.textContent = `${distance.toFixed(2)} Å`;
    const between = [0, 1, 2].map((d) => (atoms[0].p[d] + atoms[1].p[d]) / 2);
    const text = TEXT[id][densityAt(atoms, problem.P, ...between) > LEVEL ? 'joined' : 'parted'];
    if (!looping && caption.textContent !== text) caption.textContent = text;
    const measured = ham.terms.length - 1;
    how.textContent = `The circuit sets ${ham.n} qubits to a trial state using ${ansatz.angles} adjustable ${ansatz.angles === 1 ? 'angle' : 'angles'}. Its energy is read from ${measured} measurements. An ordinary computer nudges the angles and asks again.`;
  }

  function showTerms() {
    const { ham } = problem;
    const spread = shotNoise(ham, vqe.state, 1000) * 1000;
    const need = Math.ceil(1000 * (spread / (CHEMICAL_ACCURACY * 1000)) ** 2 / 1000) * 1000;
    noise.textContent = `The energy is a weighted sum of simple yes-or-no measurements. X, Y and Z name how each qubit is read. A real machine must repeat them: 1,000 readings of each would leave an uncertainty of about ${spread.toFixed(1)} thousandths of a hartree here, and reaching chemical accuracy would take about ${need.toLocaleString('en-US')}.`;
    const word = ({ flip, sign }) => Array.from({ length: ham.n }, (_, q) => {
      const c = 'IXZY'[((flip >> q) & 1) + 2 * ((sign >> q) & 1)];
      return c === 'I' ? '' : `${c}${'₀₁₂₃₄₅₆₇'[q]}`;
    }).join('');
    const sorted = ham.terms.filter((t) => t.flip || t.sign).sort((a, b) => Math.abs(b.c) - Math.abs(a.c));
    terms.replaceChildren(
      ...sorted.slice(0, 14).map((t) => el('span', {}, `${t.c < 0 ? '−' : '+'}${Math.abs(t.c).toFixed(4)} ${word(t)}`)),
      ...(sorted.length > 14 ? [el('span.soft', {}, `and ${sorted.length - 14} more`)] : []),
    );
  }

  function showLoop() {
    const last = Math.max(8, history.length - 1);
    const above = (e) => (e - problem.exact.energy) * 1000;
    const level = (v) => [[0, v], [last, v]];
    loopChart.set([
      { name: 'Circuit', color: 'var(--c3)', points: history.map(([k, e]) => [k, above(e)]) },
      { name: 'Simple estimate', color: 'var(--c4)', dash: true, points: level(above(problem.hf.energy)) },
      { name: 'Chemical accuracy', color: 'var(--soft)', dash: true, points: level(CHEMICAL_ACCURACY * 1000) },
    ]);
  }

  function showCloud() {
    problem.P = densityMatrix(problem, vqe.state);
    scene.show(problem, problem.P);
    view.invalidate();
  }

  function report(done) {
    const off = vqe.energy - problem.exact.energy;
    status.setAttribute('aria-live', done && !glide && !held ? 'polite' : 'off'); // announce results, not every pass
    if (!done) { status.textContent = `Pass ${history.length - 1}: ${milli(off)} above exact`; return; }
    const passes = history.length - 1;
    const start = passes > 0 ? `Settled after ${passes} passes at ${minus(vqe.energy.toFixed(4))} hartree` : `Energy ${minus(vqe.energy.toFixed(4))} hartree`;
    if (off < CHEMICAL_ACCURACY) { status.textContent = `${start}. That is within chemical accuracy.`; return; }
    const trapped = vqe.energy - new Vqe(problem).converge().energy > 1e-4;
    status.textContent = `${start}, still ${milli(off)} too high. ${trapped
      ? 'The loop is stuck in a dip that isn’t the lowest one, a real problem for this method. Run it again.'
      : 'This short circuit can’t describe these electrons fully. A longer one would get closer.'}`;
  }

  function endLoop() {
    run += 1;
    looping = false;
    go.textContent = 'Run the loop';
    if (!glide) view.essential = false;
  }

  function setDistance(d) {
    const [a, b] = MOLECULES[id].range;
    distance = clamp(d, a, b);
    if (looping) endLoop();
    problem = solve(id, distance);
    settle();
    slider.value = Math.round(((distance - a) / (b - a)) * 1000);
    slider.setAttribute('aria-valuetext', `${distance.toFixed(2)} ångström`);
    if (!glide) pull.textContent = distance > (a + b) / 2 ? 'Push together' : 'Pull apart';
    showCloud();
    showNumbers();
    drawCurve();
    showLoop();
    report(true);
    if (!glide && !held) showTerms();
  }

  /** Run the whole loop at once from the simple estimate (every angle zero) and keep its path for the chart. */
  function settle() {
    vqe = new Vqe(problem);
    history = [[0, vqe.energy]];
    while (!vqe.settled && history.length < 80) history.push([history.length, vqe.step(0.14)]);
  }

  function startGlide() {
    if (glide) { stopGlide(); return; }
    const [a, b] = MOLECULES[id].range;
    const to = distance > (a + b) / 2 ? MOLECULES[id].start : b;
    endLoop();
    glide = { to, speed: Math.abs(to - distance) / 4.5 };
    view.essential = true;
    pull.textContent = 'Stop';
    view.invalidate();
  }
  function stopGlide() {
    glide = null;
    if (!looping) view.essential = false;
    setDistance(distance);
  }

  /** The visible loop: scramble the angles, then let the optimiser walk the energy down one pass at a time. */
  async function runLoop() {
    if (glide) stopGlide();
    if (looping) { setDistance(distance); return; }
    endLoop();
    const mine = run;
    looping = true;
    view.essential = true;
    go.textContent = 'Stop';
    seed += 1;
    const rand = rng(seed * 101);
    const big = problem.n > 3; // many angles: start nearer and stride longer
    const spread = big ? 0.4 : 1.5;
    vqe.start(Float64Array.from({ length: problem.ansatz.angles }, () => (rand() > 0.5 ? 1 : -1) * spread * (0.45 + 0.55 * rand())));
    history = [[0, vqe.energy]];
    caption.textContent = 'The circuit starts with random settings, so the cloud is in the wrong place. Watch it settle.';
    let flat = 0;
    while (flat < 2 && history.length < 90) {
      showCloud();
      showNumbers();
      showLoop();
      report(false);
      await wait(history.length < 3 ? 420 : big ? 110 : 170);
      while (!active && alive) await wait(300);
      if (!alive || mine !== run) return;
      const before = vqe.energy;
      vqe.step(big ? 0.3 : 0.14);
      history.push([history.length, vqe.energy]);
      flat = before - vqe.energy < 1e-7 ? flat + 1 : 0;
    }
    endLoop();
    showCloud();
    showNumbers();
    showLoop();
    showTerms();
    report(true);
    os.log(`Molecule Lab: ${TEXT[id].name} settled at ${vqe.energy.toFixed(4)} hartree`);
  }

  function choose(next) {
    glide = null;
    endLoop();
    id = next;
    distance = MOLECULES[id].start;
    problem = solve(id, distance);
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id));
    about.textContent = `${TEXT[id].name}. ${TEXT[id].about}`;
    tags.forEach((tag, i) => { tag.textContent = problem.atoms[i] ? problem.atoms[i].name : ''; });
    if (!curves[id]) traceCurve(id);
    setDistance(distance);
  }

  slider.addEventListener('input', () => {
    const [a, b] = MOLECULES[id].range;
    if (glide) stopGlide();
    setDistance(a + ((b - a) * slider.value) / 1000);
  });

  // Dragging a nucleus stretches the bond; dragging anywhere else turns the view.
  const nearest = (e) => {
    const box = canvas.getBoundingClientRect();
    let best = null;
    problem.atoms.forEach((a, i) => {
      const p = view.project(scene.root.localToWorld(at.set(...a.p)));
      const d = Math.hypot(p.x - (e.clientX - box.left), p.y - (e.clientY - box.top));
      if (d < 34 && (!best || d < best.d)) best = { i, d };
    });
    return best;
  };
  const middleOf = () => { const p = view.project(scene.root.localToWorld(at.set(0, 0, 0))); const box = canvas.getBoundingClientRect(); return [box.left + p.x, box.top + p.y]; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    const hit = nearest(e);
    if (!hit) return;
    e.stopPropagation();
    e.preventDefault();
    if (glide) stopGlide();
    const [x, y] = middleOf();
    held = { r: Math.max(12, Math.hypot(e.clientX - x, e.clientY - y)), from: distance };
    stage.setPointerCapture(e.pointerId);
    view.essential = true;
  }, true);
  stage.addEventListener('pointermove', (e) => {
    if (!held) { if (e.target === canvas && !e.buttons) canvas.style.cursor = nearest(e) ? 'ew-resize' : 'grab'; return; }
    e.stopPropagation();
    const [x, y] = middleOf();
    setDistance((held.from * Math.hypot(e.clientX - x, e.clientY - y)) / held.r);
  }, true);
  const drop = () => { if (!held) return; held = null; if (!looping && !glide) view.essential = false; setDistance(distance); };
  stage.addEventListener('pointerup', drop, true);
  stage.addEventListener('pointercancel', drop, true);

  choose('h2');
  let touched = false;
  ['pointerdown', 'keydown'].forEach((k) => root.addEventListener(k, () => { touched = true; }, true));
  if (!motion.paused) wait(900).then(() => { if (alive && active && !touched) runLoop(); });

  return {
    setActive(on) { active = on; view.setActive(on); },
    destroy() {
      alive = false;
      run += 1;
      view.destroy();
    },
  };
}
