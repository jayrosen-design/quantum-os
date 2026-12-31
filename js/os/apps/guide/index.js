// Guide: what this is, why it matters and a tour. The picture is two-slit interference, one random grain at a time.
import * as THREE from 'three';
import { createKit } from '../../../core/kit.js';
import { mountView } from '../../../core/stage.js';
import { el } from '../../../core/util.js';
import { APPS } from '../index.js';
import { system } from '../monitor/system.js';
import { icon } from '../../icons.js';
import { landing } from './physics.js';

const GRAINS = 9000;
const READY = 6400; // already on the tray when the window opens
const DROP = 1.5; // height a grain falls from
const TIME = 0.5; // seconds
const RATE = 90; // grains a second
const WIDE = 1.22; // scene units per stripe
const DEEP = 1.6;
const SIZE = 0.024;
const COLORS = [0xf2dcb0, 0xe0bd86, 0xc99a5e, 0xfff0d0, 0xb98548];

function sandTray(canvas) {
  const kit = createKit('dark');
  const view = mountView(canvas, { fov: 27, position: [-3.2, 6.2, 10.4], target: [0, 0.1, 0], fit: 3, shift: [0.2, 0.03], exposure: 1.15 });
  const tray = kit.group(
    kit.at(kit.box(9.5, 0.2, DEEP * 2 + 0.6, kit.paint(0x4a4038, { roughness: 0.34, metalness: 0.75 }), 0.08), 0, -0.13, 0),
    kit.at(kit.box(9.2, 0.04, DEEP * 2 + 0.3, kit.paint(0x171412, { roughness: 0.75 }), 0.02), 0, -0.02, 0),
    kit.at(kit.floorShadow(6.4, 0.7), 0, -0.24, 0.3),
  );
  const grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(SIZE, 0), new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 }), GRAINS);
  grains.frustumCulled = false;
  const piles = new Uint16Array(160 * 44);
  const home = new Float32Array(GRAINS * 3);
  const pile = new Int32Array(GRAINS).fill(-1);
  const m = new THREE.Matrix4();
  const falling = [];
  let next = 0;
  let owed = 0;

  const put = (i, x, y, z) => { m.makeTranslation(x, y, z); grains.setMatrixAt(i, m); };
  /** Choose where a grain lands. The place across the stripes is the physics; the place along them is even. */
  const choose = (i) => {
    if (pile[i] >= 0) piles[pile[i]] -= 1; // the oldest grain is picked up again
    const x = landing() * WIDE;
    const z = (Math.random() * 2 - 1) * DEEP;
    const k = Math.floor((x / (9 * WIDE / 1.22) + 0.5) * 159) * 44 + Math.floor((z / DEEP / 2 + 0.5) * 43.99);
    home.set([x, SIZE * 0.5 + piles[k] * SIZE * 0.72, z], i * 3);
    piles[k] += 1;
    pile[i] = k;
  };
  const c = new THREE.Color();
  for (let i = 0; i < GRAINS; i++) {
    grains.setColorAt(i, c.setHex(COLORS[(i * 7) % COLORS.length]));
    if (i < READY) { choose(i); put(i, home[i * 3], home[i * 3 + 1], home[i * 3 + 2]); } else put(i, 0, -50, 0);
  }
  next = READY;
  view.root.add(tray, grains);
  view.update = ({ dt }) => {
    const tall = view.size.w < view.size.h * 1.35; // phone: the tray sits under the words instead of beside them
    view.fit = tall ? 1.2 : 3;
    view.shift = tall ? [0, -0.13] : [view.size.w < 900 ? 0.27 : 0.2, 0.03];
    view.root.rotation.y = tall ? 0.34 : 0.06;
    if (!dt) return;
    owed += dt * RATE;
    while (owed >= 1) {
      owed -= 1;
      choose(next);
      falling.push({ i: next, t: 0 });
      next = (next + 1) % GRAINS;
    }
    for (let k = falling.length - 1; k >= 0; k--) {
      const f = falling[k];
      f.t = Math.min(TIME, f.t + dt);
      const u = f.t / TIME;
      put(f.i, home[f.i * 3], home[f.i * 3 + 1] + DROP * (1 - u * u), home[f.i * 3 + 2]);
      if (u === 1) falling.splice(k, 1);
    }
    grains.instanceMatrix.needsUpdate = true;
  };
  return view;
}

const PAY = {
  wormhole: 'Send a qubit into a simulated wormhole and see how much comes out.',
  teleport: 'Destroy a state here, rebuild it over there.',
  timecrystal: 'Kick a chain of spins and hear it answer at half the beat.',
  vortex: 'Tie a whirlpool in a knot, then see it come undone.',
  orbital: 'Cut open the shapes an electron makes round an atom.',
  hofstadter: 'Walk round a fractal made of every energy an electron can have.',
  waves: 'Send one particle through gaps, walls, crystals and chaos.',
  echo: 'Change one qubit out of 9,025 and follow the damage.',
  braid: 'Compute by tying the paths of particles in knots.',
  composer: 'Drop gates on wires and watch the odds change.',
  grover: 'See the right answer grow while the wrong ones fade.',
  shor: 'Find the hidden rhythm that breaks a code.',
  molecule: 'Pull two atoms apart and find where they want to sit.',
  optimizer: 'Let a jammed city settle into its smoothest traffic.',
  surfacecode: 'Break qubits and let the code repair them.',
};

export function mount(root, os) {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const demos = Object.keys(PAY).map((id) => APPS.find((a) => a.id === id)).filter(Boolean);
  const stop = (a) => el('li', {}, el('button', { type: 'button', onclick: () => os.open(a.id) }, el('span.art', { html: icon(a.id) }), el('span', {}, el('b', {}, a.name), PAY[a.id])));
  const odds = el('span', {}, 'every few hundred two-qubit steps or so');
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const keys = [[mac ? 'Cmd K' : 'Ctrl K', 'Search for an app'], ['Alt Shift ←  →', 'Snap a window to one half'], ['Alt Shift ↑  ↓', 'Fill the screen, or step back down'], ['Alt Shift N', 'Go to the next window'], ['Alt Shift W', 'Close the window']];

  root.append(el(
    'div.guide', {},
    el('header', {}, canvas, el(
      'div.hello', {}, el('h2', {}, 'Welcome to Bloch OS'),
      el('p', {}, 'A pretend operating system for a quantum computer. The quantum physics inside it is real, worked out in miniature by your browser.'),
      el('div.btn-row', {}, el('button.btn.primary', { type: 'button', onclick: () => os.open('wormhole') }, 'Open the wormhole'), el('button.btn', { type: 'button', onclick: () => os.open('composer') }, 'Build a circuit')),
    ), el('p.note', {}, 'Each grain lands at random, yet together they draw the stripes of a wave. That is quantum physics in one picture.')),
    el(
      'div.pages', {},
      el('section', {}, el('h3', {}, 'Take the tour'), el('p.soft', {}, 'Fifteen demos. Each opens in its own window with something already running.'), el('ul.tour', {}, demos.map(stop))),
      el(
        'section.why', {}, el('h3', {}, 'Why quantum computers matter'),
        el('div.cols', {}, [
          ['Nature is hard to copy', 'To hold the exact state of 50 qubits, an ordinary computer needs 18 petabytes of memory. Each extra qubit doubles that. Molecules and materials run into the same wall.'],
          ['A different way to answer', 'A quantum computer lets many possibilities overlap like waves. A good program makes the wrong answers cancel and the right one add up. It is a special tool, not a faster laptop.'],
          ['Still early', ['A typical machine today slips up about once ', odds, '. Long programs need qubits that correct each other, and that is what the makers are building now.']],
        ].map(([h, p]) => el('div', {}, el('h4', {}, h), el('p', {}, p)))),
      ),
      el('section.tools', {}, el('h3', {}, 'Two more tools'), el('ul.tour', {}, [
        ['terminal', 'Type quantum programs and run them line by line.'], ['monitor', 'See the emulated processor, its errors and its job queue.'],
      ].map(([id, line]) => el('li', {}, el('button', { type: 'button', onclick: () => os.open(id) }, el('span.art', { html: icon(id) }), el('span', {}, el('b', {}, APPS.find((a) => a.id === id).name), line)))))),
      el('section.keys', {}, el('h3', {}, 'Getting around'), el('dl', {}, keys.flatMap(([k, v]) => [el('dt', {}, el('kbd', {}, k)), el('dd', {}, v)]))),
      el('details.truth', { html: `<summary>What’s real here</summary>
        <p>There is no quantum computer behind this page. Every demo is calculated on your own device, which is only possible because the systems are small.</p>
        <p>In the picture above, where each grain lands across the stripes is drawn at random from the exact two-slit formula. The falling, the sand and the tray are decoration.</p>
        <p>The furrows in the desktop sand are two circular waves added together at every point. The arrows at start-up follow the equations of qubits settling to 0, slowed down so you can see it.</p>
        <p>The emulated processors use published error rates where there are any, and say so where there are not. They have no connection to the real machines. Bloch OS is an independent demonstration and no company here has endorsed it.</p>` }),
    ),
  ));

  const view = sandTray(canvas);
  let gone = false;
  system.load().then((list) => { // median published two-qubit error across the machines on this site
    const p = list.map((b) => b.p2).filter(Boolean).sort((a, b) => a - b);
    if (gone || !p.length) return;
    const n = 1 / p[Math.floor(p.length / 2)];
    const step = n > 200 ? 50 : 10;
    odds.textContent = `every ${Math.round(n / step) * step} two-qubit steps`;
  });
  return { setActive: (on) => view.setActive(on), destroy() { gone = true; view.destroy(); } };
}
