// System Monitor: the emulated processor in 3D, its queue, its error rates and the memory it takes to simulate it.
import * as THREE from 'three';
import { barChart } from '../../../core/charts.js';
import { createKit } from '../../../core/kit.js';
import { mountView } from '../../../core/stage.js';
import { weather } from '../../../core/surface.js';
import { clamp, damp, el } from '../../../core/util.js';
import { noiseOf } from '../../../quantum/backends.js';
import { bits } from '../../../quantum/sim.js';
import { bellCircuit, ghzCircuit } from '../terminal/commands.js';
import { adjacency, chain, layoutFor } from './layout.js';
import { bytes, memoryFor, memoryText } from './memory.js';
import { nameOf, system } from './system.js';

const WIRING = {
  'heavy-hex': 'Each qubit links to two or three neighbours, in a honeycomb with a qubit on every edge.',
  square: 'Each qubit links to its four nearest neighbours.',
  'all-to-all': 'Any qubit can work with any other.',
  linear: 'Each qubit links to the one before and the one after.',
  zephyr: 'Each qubit is a long loop that crosses sixteen others and links to four more.',
  reconfigurable: 'Nothing is wired. Atoms are carried next to each other when they need to interact.',
};
const FLOATING = ['ion', 'atom'];
const ZERO = new THREE.Color(0x4a7dff);
const BOTH = new THREE.Color(0xf4e3c4); // halfway, so a changing qubit never turns muddy
const ONE = new THREE.Color(0xf0602f);
const MOST = 16;

/** Random layers of one-qubit turns and neighbouring CZ gates: the kind of circuit used to stress a processor. */
function randomCircuit(n, layers) {
  const ops = [];
  for (let l = 0; l < layers; l++) {
    for (let q = 0; q < n; q++) ops.push({ g: ['sx', 't', 'h'][Math.floor(Math.random() * 3)], q: [q], p: [] });
    for (let q = l % 2; q + 1 < n; q += 2) ops.push({ g: 'cz', q: [q, q + 1], p: [] });
  }
  return { n, ops };
}
const JOBS = [ // button, name in the queue, circuit
  ['Run a Bell pair', 'Bell pair', () => bellCircuit()], ['Run GHZ on 8', 'GHZ on 8 qubits', () => ghzCircuit(8)], ['Run a stress test', 'Stress test on 14 qubits', () => randomCircuit(14, 10)],
];

/** Shaded like a solid, but lit from inside in its own instance colour. */
function glowing() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  m.userData.finish = { scatter: 0 }; // the colour is a reading, so nothing may wash it out
  m.onBeforeCompile = (s) => {
    weather(s, m);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.62;');
  };
  return m;
}

function processor(canvas) {
  const kit = createKit('dark');
  const view = mountView(canvas, { fov: 28, position: [0, 9.2, 11.6], target: [0, -0.1, 0], fit: 1.86, shift: [0, 0], drag: true, exposure: 1.1 });
  canvas.setAttribute('aria-label', 'The processor. Drag or use the arrow keys to turn it.');
  canvas.setAttribute('role', 'img');
  const table = new THREE.Group();
  view.root.add(table);
  let scene = null;
  let shot = null; // the bits now shown on the lit qubits
  const d = new THREE.Object3D();
  const c = new THREE.Color();
  const lift = new Float32Array(MOST);

  const clear = () => {
    if (!scene) return;
    table.remove(scene.group);
    scene.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose(); // its matrices and colours are buffers of their own
      if (o.material && !o.material.userData.shared && !(o.material.map && o.material.map.userData.shared)) o.material.dispose();
    });
    scene = null;
  };

  function build(b) {
    clear();
    const layout = layoutFor(b.topology, b.qubits);
    const { nodes, edges, pitch } = layout;
    const bars = Boolean(nodes[0].along);
    const floats = FLOATING.includes(b.family);
    const r = clamp(pitch * (floats ? 0.2 : 0.25), 0.03, 0.2);
    const group = new THREE.Group();
    const y = floats ? 0.55 : 0.1;
    const idle = floats ? 0xd8c7a8 : 0xcdbb9a;
    const xs = Math.max(...nodes.map((n) => Math.abs(n.x))) + 0.55;
    const zs = Math.max(...nodes.map((n) => Math.abs(n.z))) + 0.55;

    if (floats) {
      group.add(kit.at(kit.floorShadow(Math.max(xs, zs) * 1.25, 0.5), 0, -0.35, 0));
      const halo = kit.glow(0xffd9a8, Math.max(xs, zs) * 2.6, 0.07);
      halo.position.y = 0.4;
      group.add(halo);
    } else {
      const [bx, bz] = [xs + 0.62, zs + 0.62]; // chip on a carrier board with a gold rim and a row of contacts
      group.add(
        kit.at(kit.box(bx * 2 + 0.1, 0.12, bz * 2 + 0.1, 'gold', 0.05), 0, -0.17, 0), kit.at(kit.box(bx * 2, 0.14, bz * 2, kit.paint(0x2f2a27, { roughness: 0.6 }), 0.05), 0, -0.14, 0),
        kit.at(kit.box(xs * 2, 0.16, zs * 2, 'silicon', 0.03), 0, -0.05, 0),
      );
      const contacts = [];
      for (let x = -xs + 0.12; x < xs; x += 0.2) [-1, 1].forEach((k) => contacts.push({ p: [x, -0.06, k * (zs + 0.32)], s: [0.09, 1, 0.3] }));
      for (let z = -zs + 0.12; z < zs; z += 0.2) [-1, 1].forEach((k) => contacts.push({ p: [k * (xs + 0.32), -0.06, z], s: [0.3, 1, 0.09] }));
      group.add(kit.instances(new THREE.BoxGeometry(1, 0.03, 1), 'goldMatte', contacts));
      group.add(kit.at(kit.floorShadow(Math.max(xs, zs) * 1.7, 0.6), 0, -0.5, 0.3));
    }

    if (layout.drawn && edges.length < 6000) {
      if (edges.length > nodes.length * 4) { // every pair: fine threads
        const pts = new Float32Array(edges.length * 6);
        edges.forEach(([a, e], i) => pts.set([nodes[a].x, y, nodes[a].z, nodes[e].x, y, nodes[e].z], i * 6));
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe8c994, transparent: true, opacity: clamp(4.2 / nodes.length, 0.035, 0.5), depthWrite: false })));
      } else {
        group.add(kit.instances(new THREE.BoxGeometry(1, 0.03, 1), 'brass', edges.map(([a, e]) => {
          const [A, B] = [nodes[a], nodes[e]];
          return { p: [(A.x + B.x) / 2, y - 0.045, (A.z + B.z) / 2], r: [0, -Math.atan2(B.z - A.z, B.x - A.x), 0], s: [Math.hypot(A.x - B.x, A.z - B.z), 1, Math.max(0.02, r * 0.34)] };
        })));
      }
    }
    const thin = Math.max(0.014, pitch * 0.05);
    const body = floats ? new THREE.SphereGeometry(r, 18, 12) : new THREE.CylinderGeometry(r * 0.9, r * 1.05, 0.05, 32);
    const skin = floats ? new THREE.MeshStandardMaterial({ color: idle, emissive: idle, emissiveIntensity: 0.35, roughness: 0.4 }) : kit.paint(0xe2c28d, { metalness: 0.6, roughness: 0.38 });
    if (bars) {
      const metal = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.45, roughness: 0.4 });
      group.add(kit.instances(new THREE.BoxGeometry(1, 1, 1), metal, nodes.map((n) => ({
        p: [n.x, n.along === 'x' ? 0.075 : 0.045, n.z], s: n.along === 'x' ? [n.len, 0.02, thin] : [thin, 0.02, n.len], c: n.along === 'x' ? 0xe9c27f : 0xc3cad4,
      }))));
    } else group.add(kit.instances(body, skin, nodes.map((n) => ({ p: [n.x, y, n.z] }))));

    const lit = new THREE.InstancedMesh(bars ? new THREE.BoxGeometry(1, 1, 1) : body.clone(), glowing(), MOST);
    const links = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xfff2da, toneMapped: false }), MOST);
    [lit, links].forEach((o) => { o.count = 0; o.frustumCulled = false; group.add(o); });
    table.add(group);
    scene = { group, layout, lit, links, r, y, bars, floats, thin, adj: adjacency(layout), path: [], moves: b.topology === 'reconfigurable' };
    lift.fill(0);
    view.invalidate();
  }

  const at = new THREE.Vector3();
  const to = new THREE.Vector3();
  /** Position of lit qubit i. Movable atoms drift towards the partner they are entangling with, then back. */
  const where = (i, t, v) => {
    const { layout, path, y, moves } = scene;
    const n = layout.nodes[path[i]];
    v.set(n.x, y, n.z);
    if (!moves) return v;
    const phase = (t / 2.4) % 2;
    const other = phase < 1 ? i ^ 1 : ((i + 1) ^ 1) - 1;
    if (other < 0 || other >= path.length) return v;
    const m = layout.nodes[path[other]];
    const k = 0.34 * Math.sin((phase % 1) * Math.PI) ** 2;
    return v.set(n.x + (m.x - n.x) * k, y, n.z + (m.z - n.z) * k);
  };

  view.update = ({ t, dt }) => {
    const drag = view.spin;
    view.root.rotation.set(drag.x, drag.y, 0);
    table.rotation.y = 0.16 * Math.sin(t * 0.16);
    if (!scene || !scene.path.length || !shot) return;
    const { lit, links, path, r, bars, thin, layout, floats } = scene;
    path.forEach((q, i) => {
      const one = shot[i];
      lift[i] = dt ? damp(lift[i], one, 9, dt) : one;
      where(i, t, at);
      d.rotation.set(0, 0, 0);
      if (bars) {
        const n = layout.nodes[q];
        d.position.set(n.x, 0.13 + lift[i] * 0.1, n.z);
        if (n.along === 'x') d.scale.set(n.len, 0.05, thin * 2.6); else d.scale.set(thin * 2.6, 0.05, n.len);
      } else {
        d.position.set(at.x, at.y + 0.03 + lift[i] * (floats ? 0.12 : 0.1), at.z);
        d.scale.setScalar(floats ? 1.5 : 1.18);
      }
      d.updateMatrix();
      lit.setMatrixAt(i, d.matrix);
      if (lift[i] < 0.5) c.lerpColors(ZERO, BOTH, lift[i] * 2); else c.lerpColors(BOTH, ONE, lift[i] * 2 - 1);
      lit.setColorAt(i, c);
      if (!i) return;
      where(i - 1, t, to);
      d.position.set((at.x + to.x) / 2, at.y, (at.z + to.z) / 2);
      d.rotation.set(0, -Math.atan2(at.z - to.z, at.x - to.x), 0);
      d.scale.set(at.distanceTo(to), 0.035, Math.max(0.025, r * 0.3));
      if (bars) d.scale.setScalar(0);
      d.updateMatrix();
      links.setMatrixAt(i - 1, d.matrix);
    });
    lit.count = path.length;
    links.count = path.length - 1;
    lit.instanceMatrix.needsUpdate = true;
    links.instanceMatrix.needsUpdate = true;
    if (lit.instanceColor) lit.instanceColor.needsUpdate = true;
  };

  return {
    view,
    build,
    /** Place an n-qubit job on linked qubits. */
    assign(n) { if (scene) scene.path = chain(scene.layout, Math.min(n, MOST), scene.adj); },
    show(values) { shot = values; view.invalidate(); },
    destroy() { clear(); view.destroy(); },
  };
}

const percent = (p) => `${+(p * 100).toPrecision(2)}%`;
const oneIn = (p) => { const n = 1 / p; const s = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return (Math.round(n / s) * s).toLocaleString('en-US'); };

export function mount(root, os) {
  const canvas = el('canvas');
  const name = el('h2');
  const wiring = el('p');
  const reading = el('p.reading');
  const list = el('ul.jobs');
  const select = el('select', { id: 'mon-qpu', onchange: () => system.use(select.value) });
  const rates = el('dl.rates');
  const reach = el('p.small');
  const amount = el('b');
  const amountNote = el('p.small');
  const slider = el('input', { type: 'range', min: 4, max: 60, value: 20, 'aria-label': 'Qubits to store', oninput: () => paintMemory() });
  const count = el('output');
  const unit = el('p.small');
  const chart = el('div');
  root.append(el(
    'div.app-layout', {},
    el(
      'div.left', {}, el('div.app-stage', {}, canvas, el('div.app-over', {}, name, wiring), reading),
      el('section.queue', { 'aria-label': 'Job queue' }, el('div.head', {}, el('h3', {}, 'Emulated job queue'), el('div.btn-row', {}, JOBS.map(([label, job, make]) => el('button.btn', { type: 'button', onclick: () => send(job, make()) }, label)))), list),
    ),
    el(
      'div.app-side', {},
      el('div.field', {}, el('label', { for: 'mon-qpu' }, 'Emulated processor'), select),
      el('section', {}, el('h3', {}, 'Error rates'), rates, reach),
      el('section', {}, el('h3', {}, 'Memory to simulate qubits'), el('div.field', {}, el('span', {}, 'Qubits held exactly'), count, slider), el('div.stat', {}, amount), amountNote, unit, chart),
      el('details.truth', { html: `<summary>What’s real here</summary>
        <p>Nothing here is connected to a quantum computer. Jobs run on a simulator in your browser, with a random error after each gate and readout at the rate shown. To save time, big jobs share each random run between several shots. The coloured qubits show single shots drawn from the last job’s results.</p>
        <p>The layout follows the published pattern of links, but which qubits sit at the edge is our choice. Real qubits differ from one another. Here they all share one published figure.</p>
        <p>The emulator does not charge for moving data between distant qubits, so real results would be worse for circuits that need it. Memory figures are exact: 16 bytes for each of 2ⁿ amplitudes.</p>` }),
    ),
  ));

  const qpu = processor(canvas);
  const bars = barChart(chart, { label: 'Memory for the last eight qubit counts', height: 130, color: '#d9b57c', xLabel: 'qubits' });
  let gone = false;
  let on = true;
  let timer = 0;
  let shown = null;

  function send(label, circuit) {
    const b = system.current;
    if (circuit.n > b.qubits) { os.notify(`${b.name} has only ${b.qubits} qubits, so ${label} doesn’t fit.`); return; }
    system.submit({ name: label, circuit, shots: 1024 });
  }

  function paintMemory() {
    const n = Number(slider.value);
    const b = system.current;
    count.textContent = n;
    amount.textContent = bytes(memoryFor(n));
    const laptops = memoryFor(n) / 16e9;
    amountNote.textContent = laptops <= 1 ? 'Fits in a laptop with 16 GB.' : `That is ${laptops < 1000 ? Math.ceil(laptops).toLocaleString('en-US') : laptops < 1e6 ? `${Math.round(laptops / 1000).toLocaleString('en-US')} thousand` : `${Math.round(laptops / 1e6).toLocaleString('en-US')} million`} laptops with 16 GB each.`;
    if (b.qubits > 60) amountNote.textContent += ` All ${b.qubits.toLocaleString('en-US')} qubits of ${b.name} would take about ${memoryText(b.qubits)}.`;
    const top = memoryFor(n);
    const k = Math.floor(Math.log10(top) / 3);
    unit.textContent = `Each qubit doubles it. In ${bytes(1000 ** k).replace('1 ', '')}:`;
    bars.set(Array.from({ length: 8 }, (_, i) => n - 7 + i).filter((q) => q > 0).map((q) => ({ label: q, value: memoryFor(q) / 1000 ** k, note: bytes(memoryFor(q)) })));
  }

  function paintDevice() {
    const b = system.current;
    select.replaceChildren(...system.backends.map((x) => el('option', { value: x.id, selected: x === b }, nameOf(x))));
    name.textContent = nameOf(b);
    wiring.textContent = `Emulated, ${b.qubits.toLocaleString('en-US')} qubits. ${WIRING[b.topology]}`;
    rates.replaceChildren(...[['One-qubit gate', b.p1], ['Two-qubit gate', b.p2], ['Reading a qubit', b.readout]].flatMap(([label, p]) => [
      el('dt', {}, label), el('dd', {}, el('b', {}, p ? percent(p) : 'none'), p ? ` 1 in ${oneIn(p)}` : ''),
    ]));
    reach.textContent = b.p2 ? `After ${Math.round(Math.log(2) / (-2 * Math.log(1 - noiseOf(b).p2))).toLocaleString('en-US')} two-qubit gates, the chance that none went wrong is down to one half. ${b.note || ''}` : b.note;
    qpu.build(b);
    qpu.view.canvas.dataset.qpu = b.id;
    paintMemory();
    shown = null;
    paintJobs();
  }

  function paintJobs() {
    const jobs = system.jobs.slice(0, 3);
    list.replaceChildren(...(jobs.length ? jobs.map((j) => {
      const top = [...j.counts].sort((a, b) => b[1] - a[1]).slice(0, 14);
      const max = top.length ? top[0][1] : 1;
      const done = j.done / j.shots;
      return el(
        'li', {}, el('span.what', {}, el('b', {}, j.name), ` ${j.qpu.name}`),
        el('span.state', {}, j.status === 'running' ? el('progress', { max: 1, value: done, 'aria-label': `${j.name} progress` }) : { queued: 'Waiting', done: `${j.shots.toLocaleString('en-US')} shots`, failed: 'Failed' }[j.status]),
        el('span.mini', { 'aria-hidden': 'true' }, top.map(([, n]) => el('i', { style: `height:${Math.max(6, (100 * n) / max)}%` }))),
      );
    }) : [el('li.soft', {}, 'Nothing has run yet. Send a job with the buttons above.')]));
    const job = system.jobs.find((j) => j.counts.size && j.qpu === system.current);
    if (job && shown !== job) { shown = job; qpu.assign(job.n); nextShot(); }
  }

  /** Show one recorded shot of the latest job at a time, slowly enough to read. */
  function nextShot() {
    clearTimeout(timer);
    if (gone || !shown) return;
    let k = Math.random() * shown.done;
    const [index] = [...shown.counts].find(([, n]) => { k -= n; return k <= 0; }) || [0];
    qpu.show(Array.from({ length: shown.n }, (_, q) => (index >> q) & 1));
    reading.replaceChildren(el('span', {}, `${shown.name}, one shot: `), ...[...bits(index, shown.n)].map((b) => el(b === '1' ? 'b.one' : 'b.zero', {}, b)));
    if (on && !document.documentElement.classList.contains('motion-paused')) timer = setTimeout(nextShot, 1100);
  }

  const offs = [system.on('qpu', paintDevice), system.on('jobs', paintJobs)];
  window.addEventListener('motionchange', nextShot);
  system.load().then(() => {
    if (gone) return;
    if (system.current.id === select.value) paintJobs(); else paintDevice();
    if (!system.jobs.some((j) => j.qpu === system.current)) {
      if (system.current.qubits >= 14) send(JOBS[2][1], JOBS[2][2]());
      const n = Math.min(8, system.current.qubits);
      send(`GHZ on ${n} qubits`, ghzCircuit(n));
    }
  });
  paintDevice();

  return {
    setActive(yes) { on = yes; qpu.view.setActive(yes); if (yes) nextShot(); else clearTimeout(timer); },
    destroy() {
      gone = true;
      clearTimeout(timer);
      offs.forEach((f) => f());
      window.removeEventListener('motionchange', nextShot);
      qpu.destroy();
    },
  };
}
