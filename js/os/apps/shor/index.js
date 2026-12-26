// Code Breaker: a drum whose pins are the numbers a^x mod N. Wound at the right setting, the pins line up.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import {
  clamp, damp, el, lerp, phaseHex, ramp,
} from '../../../core/util.js';
import {
  KEYS, bases, interpret, lock, luck, order, orderFinding, powmod, privateKey, sample, toNumbers, toText,
} from './physics.js';

const PINS = 96;
const BINS = 128;
const LENGTH = 8.4;
const CORE = 0.27; // drum radius
const FLOOR = -1.9;
const FRONT = 2.15; // z of the row of readings
const START = { 15: 7, 21: 2, 33: 5, 35: 2 };
const num = (x) => x.toLocaleString('en-US');
const sup = (x) => String(x).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
const percent = (p) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;

/** The instrument: drum, bearings, bed, the row of readings and its pointer. */
function buildDrum(kit) {
  const object = new THREE.Group();
  const drum = kit.at(new THREE.Group(), 0, 0.42, 0);
  const lying = (o) => { o.rotation.z = Math.PI / 2; return o; };
  drum.add(lying(kit.cylinder(CORE, LENGTH + 0.16, 'steelBrushed')));
  const ends = [-1, 1];
  ends.forEach((s) => {
    drum.add(kit.at(lying(kit.lathe([[0, -0.05], [0.4, -0.05], [0.44, -0.02], [0.44, 0.02], [0.4, 0.05], [0, 0.05]], 'brass')), s * (LENGTH / 2 + 0.1), 0, 0));
    drum.add(kit.at(lying(kit.cylinder(0.09, 0.5, 'steel')), s * (LENGTH / 2 + 0.34), 0, 0));
    const x = s * (LENGTH / 2 + 0.44);
    object.add(
      kit.at(kit.box(0.14, 2.4, 0.62, 'black', 0.05), x, 0.42 - 1.13, 0),
      kit.at(lying(kit.cylinder(0.2, 0.2, 'brass')), x, 0.42, 0),
    );
  });
  const bed = kit.at(kit.box(LENGTH + 1.2, 0.16, 3.5, 'blackGloss', 0.06), 0, FLOOR - 0.08, 1.1);
  const rail = kit.rod([-LENGTH / 2, FLOOR + 0.05, FRONT + 0.42], [LENGTH / 2, FLOOR + 0.05, FRONT + 0.42], 0.022, 'steel');
  const pointer = kit.at(kit.lathe([[0, 0.26], [0.03, 0.2], [0.085, 0.06], [0.085, 0], [0, 0]], 'brass', 32), 0, FLOOR + 0.02, FRONT + 0.42);

  const slots = Array.from({ length: PINS }, () => ({ p: [0, 0, 0], c: 0xffffff }));
  const paint = (roughness) => new THREE.MeshStandardMaterial({ metalness: 0.35, roughness });
  const stems = kit.instances(new THREE.CylinderGeometry(0.017, 0.026, 1, 8).translate(0, 0.5, 0), paint(0.35), slots);
  const heads = kit.instances(new THREE.SphereGeometry(0.056, 16, 12), paint(0.22), slots);
  const thread = new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(PINS * 3), 3)),
    new THREE.LineBasicMaterial({ color: 0xe8eefc, transparent: true, opacity: 0.2 }),
  );
  const bars = kit.instances(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), Array.from({ length: BINS }, () => ({ p: [0, 0, 0], c: 0xffffff })));
  [stems, heads, bars].forEach((o) => {
    o.frustumCulled = false;
    o.castShadow = false;
    o.receiveShadow = false;
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  });
  thread.frustumCulled = false;
  const spark = kit.glow(0xffffff, 0.62, 0.9);
  const halo = kit.glow(0xfff2d8, 1.7, 0);
  drum.add(stems, heads, thread, spark);
  const pending = [stems, heads, thread, spark, bars, halo]; // out of sight until there is a pattern to show
  pending.forEach((o) => { o.visible = false; });
  object.add(drum, bed, rail, pointer, bars, halo);

  const wheel = Array.from({ length: 96 }, (_, i) => new THREE.Color(phaseHex((i / 96) * 2 * Math.PI, 0.7)));
  const dark = new THREE.Color(0x5b6474);
  const bright = new THREE.Color(0xfff6e4);
  const c = new THREE.Color();
  const m = new THREE.Matrix4();
  const e = m.elements;
  const pinX = (i) => ((i + 0.5) / PINS - 0.5) * LENGTH;

  return {
    object,
    drum,
    pointer,
    halo,
    targets: [bed, bars],
    reveal() { pending.forEach((o) => { o.visible = true; }); },
    barX: (share) => (share - 0.5) * LENGTH,
    /** tall(i): pin length; turn: turns per pin (the winding). Colour is the phase that winding gives each pin. */
    pins(tall, turn) {
      const line = thread.geometry.attributes.position.array;
      for (let i = 0; i < PINS; i++) {
        const angle = 2 * Math.PI * (((turn * i) % 1) + 1);
        const [cs, sn, x, h] = [Math.cos(angle), Math.sin(angle), pinX(i), tall(i)];
        const reach = CORE + h;
        m.set(1, 0, 0, x, 0, h * cs, -sn, CORE * cs * 0.96, 0, h * sn, cs, CORE * sn * 0.96, 0, 0, 0, 1);
        stems.setMatrixAt(i, m);
        m.makeTranslation(x, reach * cs, reach * sn);
        heads.setMatrixAt(i, m);
        line.set([e[12], e[13], e[14]], i * 3);
        c.copy(wheel[(96 - Math.round((angle / (2 * Math.PI)) * 96) % 96) % 96]);
        heads.setColorAt(i, c);
        stems.setColorAt(i, c.multiplyScalar(0.8));
      }
      [stems, heads].forEach((o) => { o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; });
      thread.geometry.attributes.position.needsUpdate = true;
    },
    /** Put the travelling spark on the tip of pin `at`, which may lie between two pins. */
    play(at, opacity) {
      const line = thread.geometry.attributes.position.array;
      const i = Math.min(PINS - 2, Math.floor(at));
      const u = ramp(at - i, 0.45, 1);
      spark.position.set(...[0, 1, 2].map((k) => lerp(line[i * 3 + k], line[i * 3 + 3 + k], u)));
      spark.material.opacity = opacity;
    },
    /** values: chance per column; unit: scene height of chance 1; dim: 0 shows all, 1 leaves only column `pick` lit. */
    row(values, unit, pick, dim) {
      const w = LENGTH / BINS;
      for (let i = 0; i < BINS; i++) {
        const h = 0.02 + values[i] * unit;
        m.makeScale(w * 0.72, h, 0.2).setPosition((i + 0.5) * w - LENGTH / 2, FLOOR, FRONT);
        bars.setMatrixAt(i, m);
        const lit = i === pick ? 1 : clamp(0.42 + h * 0.6) * (1 - 0.6 * dim);
        bars.setColorAt(i, c.copy(dark).lerp(bright, lit).multiplyScalar(0.35 + 0.65 * lit));
      }
      bars.instanceMatrix.needsUpdate = true;
      bars.instanceColor.needsUpdate = true;
    },
  };
}

/** A few plucked notes, one per step, higher for larger numbers. */
function createBox() {
  let audio = null;
  return {
    play(steps, gap) {
      audio?.close();
      audio = new AudioContext();
      const scale = [0, 2, 4, 7, 9];
      const ranks = [...new Set(steps)].sort((a, b) => a - b);
      steps.forEach((v, i) => {
        const k = ranks.indexOf(v);
        const at = audio.currentTime + 0.05 + i * gap;
        const tone = audio.createOscillator();
        const level = audio.createGain();
        tone.type = 'triangle';
        tone.frequency.value = 220 * 2 ** ((scale[k % 5] + 12 * Math.floor(k / 5)) / 12);
        level.gain.setValueAtTime(0, at);
        level.gain.linearRampToValueAtTime(0.16, at + 0.008);
        level.gain.exponentialRampToValueAtTime(0.0008, at + 0.5);
        tone.connect(level).connect(audio.destination);
        tone.start(at);
        tone.stop(at + 0.55);
      });
    },
    stop() { audio?.close(); audio = null; },
  };
}

const row = (name, value) => el('div', {}, el('dt', {}, name), el('dd', { html: value }));

/** Why this reading did or did not work, in plain words. */
function verdict(out, { N, a }) {
  const { c, r, f } = out;
  const again = 'That is normal. Run it again.';
  if (f.top === 0) return `The reading was ${c}. ${c ? 'So close to zero it' : 'Zero lines up with every pattern, so it'} says nothing about this one. ${again}`;
  const hidden = order(a, N) / f.bottom; // how many times over the true fraction cancelled down
  switch (out.why) {
    case 'not-a-period': return Number.isInteger(hidden)
      ? `${a}${sup(r)} leaves ${powmod(a, r, N)}, not 1, so ${r} is not the repeat. The spike stands for ${hidden * f.top}/${hidden * r}, but fractions cancel down and hide that. ${again}`
      : `This reading fell beside a spike, so its fraction is wrong. ${again}`;
    case 'odd': return `The repeat length ${r} is right, but it is odd, so it cannot be split in half. Pick another a.`;
    case 'minus-one': return `The repeat length ${r} is right, but ${a}${sup(r / 2)} leaves ${N - 1}, one short of ${N}. That case gives no factors. Pick another a.`;
    case 'not-smallest': return `${r} is a repeat, but not the shortest one. ${again}`;
    default: return `The pattern repeats every ${r} steps, and that gives the factors away.`;
  }
}

export function mount(root, os) {
  let N = 21;
  let a = START[N];
  let run = null; // result of the simulated quantum part for this N and a
  let odds = 0; // chance that one run gives the factors
  let job = 0;
  const done = new Map();
  let dial = 0; // chosen reading
  let wound = 0; // what the drum shows, moving towards the dial
  let rest = 0; // the first spike, which winds the drum once per repeat
  let unit = 1; // scene height of chance 1
  let idle = true; // the drum drifts by itself until the visitor takes over
  let show = null; // { t, pace, reading } while a run plays
  let out = null; // interpretation of the last reading
  let open = false;
  let tries = 0;
  let wins = 0;
  let heard = 0;
  let head = 0;
  let columns = null; // chances on display

  // ---- page ----
  const canvas = el('canvas', { role: 'img', 'aria-label': 'A drum with 96 pins, one for each step of the pattern, above a row of light columns, one for each group of possible readings. Drag to turn it.' });
  const caption = el('p');
  const mark = el('div.mark', { hidden: true });
  const tiles = el('div.tiles', { 'aria-hidden': 'true' });
  const lockText = el('p');
  const letter = el('div.letter', {}, tiles, lockText);
  const sizes = Object.keys(KEYS).map(Number);
  const sizeButtons = sizes.map((v) => el('button', { type: 'button', onclick: () => choose(v, START[v]) }, String(v)));
  const base = el('select', { 'aria-label': 'Base a', onchange: () => choose(N, Number(base.value)) });
  const main = el('button.btn.primary', { type: 'button', onclick: () => press() });
  const hear = el('button.btn', { type: 'button', onclick: () => listen() }, 'Hear the pattern');
  const steps = el('dl.working');
  const reason = el('p.verdict', { role: 'status' });
  const dialOut = el('output');
  const slider = el('input', { type: 'range', min: 0, max: 1023, step: 1, value: 0, 'aria-label': 'Winding setting', oninput: () => { takeOver(); dial = Number(slider.value); readDial(); view.invalidate(); } });
  const strength = el('p.hint');
  const tally = el('p.hint');

  root.append(el(
    'div.app-layout', {},
    el('div.app-stage', {}, canvas, mark, el('div.app-over', {}, el('h2', {}, 'Break a code by finding its rhythm'), caption), letter),
    el(
      'div.app-side', {},
      el('div.field', {}, 'Number to break', el('span'), el('div.seg', { role: 'group', 'aria-label': 'Number to break' }, sizeButtons)),
      el('label.field', {}, 'Multiply again and again by', el('span'), base),
      main, hear, steps, reason,
      el('label.field', {}, 'Wind the drum yourself', dialOut, slider),
      strength, tally,
      el('section.gap', {
        html: `<h3>How far is this from real codes?</h3>
        <p>Banks and browsers use RSA numbers 2,048 bits long. These are published designs for machines that could break one.</p>
        <table><thead><tr><th scope="col">Estimate</th><th scope="col">Physical qubits</th><th scope="col">Time</th></tr></thead><tbody>
        <tr><td><a href="https://arxiv.org/abs/1905.09749" target="_blank" rel="noopener">2019</a></td><td>20 million</td><td>8 hours</td></tr>
        <tr><td><a href="https://arxiv.org/abs/2505.15917" target="_blank" rel="noopener">May 2025</a></td><td>under 1 million</td><td>under a week</td></tr>
        <tr><td><a href="https://arxiv.org/html/2602.11457v2" target="_blank" rel="noopener">Feb 2026</a></td><td>under 100,000</td><td>about a month</td></tr>
        <tr><td><a href="https://arxiv.org/abs/2610.37839" target="_blank" rel="noopener">Oct 2026</a></td><td>about 23,000 “cat” qubits</td><td>3.1 days</td></tr>
        </tbody></table>
        <p>None of these machines exists. Each design needs far more qubits than today’s, held steady for hours or weeks. The last one, by the company Alice &amp; Bob, also assumes qubits that hardly ever flip between 0 and 1 by accident. For scale, <a href="https://blog.google/technology/research/google-willow-quantum-chip/" target="_blank" rel="noopener">Google’s Willow chip has 105 qubits</a>.</p>
        <p>The estimates keep falling, so the replacement is already here. The US standards body NIST <a href="https://csrc.nist.gov/news/2024/postquantum-cryptography-fips-approved" target="_blank" rel="noopener">published three standards in August 2024</a> designed to resist quantum computers. It plans to <a href="https://csrc.nist.gov/pubs/ir/8547/final" target="_blank" rel="noopener">advise against RSA after 2030 and forbid it in its standards after 2035</a>.</p>`,
      }),
      el('details.truth', {
        html: `<summary>What’s real here</summary>
        <ul>
        <li><b>Exact:</b> the whole quantum part runs on a simulated state of 12 to 18 qubits: every multiplication, every gate of the Fourier transform, and a random measurement with the right odds. The columns are its true chances, added up in 128 groups. The fractions, factors and unlocked letters follow from the reading.</li>
        <li><b>A picture:</b> the drum. It shows the first 96 steps of the pattern, wound by the reading you choose. A pin’s colour is the phase that the transform gives that step. When equal pins line up, their waves add, and that reading becomes likely.</li>
        <li><b>Simplified:</b> no noise. The multiplications act as ready-made shuffles of the simulated state. On hardware they are the hard part and use almost all the gates. Keys this small can be broken by hand, and here the public and private numbers are often the same.</li>
        <li><b>In the lab:</b> seven atomic nuclei in a molecule <a href="https://arxiv.org/abs/quant-ph/0112176" target="_blank" rel="noopener">factored 15 in 2001</a>. A full circuit for 21 is <a href="https://algassert.com/post/2500" target="_blank" rel="noopener">over 100 times more expensive than for 15</a>, by Craig Gidney’s count, and he argues that published runs for 21 took shortcuts that needed the answer. <a href="https://arxiv.org/abs/1301.7007" target="_blank" rel="noopener">Such shortcuts can fake any size</a>.</li>
        <li><b>What a real machine adds:</b> room. Simulating a 2,048-bit run this way would need a list of numbers longer than any computer could store. A large quantum computer with error correction would simply hold the state.</li>
        </ul>`,
      }),
    ),
  ));

  // ---- scene ----
  const kit = createKit('dark');
  const toy = buildDrum(kit);
  const box = createBox();
  const view = mountView(canvas, {
    tone: 'dark', fov: 28, position: [0, 4.4, 18.4], target: [0, -0.35, 0.3], fit: 1.2, drag: true, update: tick,
  });
  view.root.add(toy.object);
  view.spin.y = -0.36;
  const at = new THREE.Vector3();

  view.afterDraw = () => {
    mark.hidden = !run;
    if (!run) return;
    mark.textContent = num(Math.round(spinOf(wound)));
    const p = view.project(view.root.localToWorld(at.copy(toy.pointer.position)));
    mark.style.transform = `translate(${clamp(p.x - mark.offsetWidth / 2, 4, view.size.w - mark.offsetWidth - 4).toFixed(1)}px, ${(p.y + 8).toFixed(1)}px)`;
  };

  // Settings c and c − Q wind the pins the same way, so the drum always takes the shorter turn.
  const signed = (c) => (c > run.Q / 2 ? c - run.Q : c);
  const spinOf = (c) => (Math.round(c) + run.Q) % run.Q;

  // ---- words and numbers ----
  function readDial() {
    if (!run) return;
    slider.max = run.Q - 1;
    slider.value = dial;
    dialOut.textContent = `${num(dial)} of ${num(run.Q)}`;
    strength.textContent = `When the pins line up, this reading is likely. Chance of ${num(dial)}: ${percent(run.p[dial])}.`;
  }

  function pattern() {
    return Array.from({ length: 7 }, (_, x) => powmod(a, x, N)).join(', ');
  }

  function write() {
    sizeButtons.forEach((b, i) => b.setAttribute('aria-pressed', sizes[i] === N));
    main.disabled = !run;
    hear.disabled = !run;
    slider.disabled = !run || Boolean(show);
    const deadEnd = out && ['odd', 'minus-one'].includes(out.why);
    main.textContent = show ? 'Skip to the reading' : !out ? 'Run the quantum part' : out.ok && !open ? `Unlock the message with ${out.p} × ${out.q}`
      : deadEnd ? 'Try another a' : 'Run it again';
    steps.replaceChildren(...(out ? [
      row('Reading', `<b>${num(out.c)}</b> of ${num(run.Q)}`),
      row('As a fraction', `${num(out.c)}/${num(run.Q)} ${out.c * out.f.bottom === out.f.top * run.Q ? '=' : '≈'} <b>${out.f.top}/${out.f.bottom}</b>`),
      ...(out.r ? [row('Repeats every', `<b>${out.r}</b> ${out.r === 1 ? 'step' : 'steps'}${out.why === 'not-a-period' ? '?' : ':'} ${a}${sup(out.r)} leaves ${powmod(a, out.r, N)}`)] : []),
      ...(out.ok ? [row('Factors', `<b>${N} = ${out.p} × ${out.q}</b><br>${out.p} divides ${a}${sup(out.r / 2)} − 1<br>${out.q} divides ${a}${sup(out.r / 2)} + 1`)] : []),
    ] : []));
    reason.textContent = out ? verdict(out, run) : `The message is locked with the number ${N}. Only someone who knows its two factors can open it. Find how often the pattern repeats and the factors follow.`;
    if (open) {
      const { e } = KEYS[N];
      const d = privateKey(e, out.p, out.q);
      reason.textContent = `With ${out.p} and ${out.q} you can work out the private number, ${d}. Raise each locked number to the power ${d}, divide by ${N}, and the remainder is the letter.`;
    }
    if (run && odds > 0.01) tally.textContent = `One run gives the factors ${percent(odds)} of the time for this N and a.${tries ? ` So far: ${wins} of ${tries}.` : ''}`;
    else tally.textContent = tries ? `No reading can give the factors when a is ${a}. The quantum part worked, but the arithmetic after it has nothing to split.` : '';
    const { e, words } = KEYS[N];
    letter.classList.toggle('open', open);
    lockText.textContent = open ? `${words}, unlocked` : `Locked message. Public key: ${N} and ${e}`;
  }

  function say(phase, k = 0) {
    caption.textContent = {
      idle: `Keep multiplying by ${a} and keep the remainder after dividing by ${N}: ${pattern()} … Each pin is one step. Wind the drum until the pins line up and you have found the repeat.`,
      spread: run && `The counting qubits hold every step number from 0 to ${num(run.Q - 1)} at once. All readings are equally likely.`,
      multiply: `Multiplication ${k}: one qubit decides whether to multiply by ${powmod(a, 2 ** Math.max(0, k - 1), N)}. Each step number is now tied to its own value.`,
      fold: 'The Fourier transform winds the pattern at every setting at once. Where the pins line up, their waves add and the chance grows. Everywhere else they cancel.',
      done: out && `The measurement gave ${num(out.c)}. ${out.c === 0 ? 'At zero the drum is not wound at all.' : 'Wound at that setting, equal pins line up.'} The dim spikes are readings it could have given.`,
    }[phase];
  }

  function lettersFor() {
    const { e, words } = KEYS[N];
    const locked = lock(toNumbers(words), e, N);
    tiles.replaceChildren(...locked.map((v, i) => el('span.tile', { style: `transition-delay:${i * 0.12}s` }, el('i', {}, String(v)), el('i', {}, words[i]))));
  }

  // ---- the quantum part, spread over frames ----
  async function compute() {
    const key = `${N}/${a}`;
    if (done.has(key)) return done.get(key);
    const work = orderFinding(N, a, { steps: PINS, bins: BINS });
    let end = performance.now() + 40; // enough for 15 and 21 in one go; larger numbers continue in short slices
    let step = work.next();
    while (!step.done) {
      if (performance.now() > end) {
        await new Promise((resolve) => { setTimeout(resolve); });
        end = performance.now() + 8;
      }
      step = work.next();
    }
    done.set(key, step.value);
    return step.value;
  }

  async function choose(size, b) {
    job += 1;
    const mine = job;
    N = size;
    a = b;
    base.replaceChildren(...bases(N).map((v) => el('option', { value: v, selected: v === a }, `a = ${v}`)));
    run = null;
    show = null;
    out = null;
    open = false;
    tries = 0;
    wins = 0;
    box.stop();
    heard = 0;
    lettersFor();
    say('idle');
    write();
    const result = await compute();
    if (mine !== job) return;
    run = result;
    odds = luck(run);
    toy.reveal();
    columns = Float64Array.from(run.folds[0]);
    idle = true;
    rest = home();
    unit = 1.55 / Math.max(...run.folds.at(-1));
    dial = rest;
    wound = dial;
    readDial();
    write();
    view.invalidate();
  }

  function home() {
    let c = 1;
    while (run.p[c] < 0.4 * run.p[0]) c += 1;
    return run.p[c + 1] > run.p[c] ? c + 1 : c;
  }

  function takeOver() { idle = false; }

  // ---- actions ----
  function start() {
    takeOver();
    out = null;
    open = false;
    show = { t: 0, pace: tries ? 2.1 : 1, reading: sample(run.p), phase: '' };
    dial = 0;
    view.essential = true;
    write();
    readDial();
    view.invalidate();
  }

  function finishRun() {
    const { reading } = show;
    show = null;
    out = interpret(reading, run);
    tries += 1;
    if (out.ok) wins += 1;
    dial = reading;
    columns.set(run.folds.at(-1));
    readDial();
    write();
    say('done');
    os.log(`Code Breaker: ${N} with a = ${a}, reading ${reading}${out.ok ? `, factors ${out.p} × ${out.q}` : ', no factors this time'}`);
  }

  function press() {
    if (!run) return;
    if (show) { finishRun(); view.invalidate(); return; }
    if (out && out.ok && !open) {
      const { e, words } = KEYS[N];
      const d = privateKey(e, out.p, out.q);
      const letters = toText(lock(lock(toNumbers(words), e, N), d, N));
      [...tiles.children].forEach((t, i) => { t.lastChild.textContent = letters[i]; });
      open = true;
      write();
      return;
    }
    if (out && ['odd', 'minus-one'].includes(out.why)) {
      const others = bases(N).filter((v) => v !== a);
      choose(N, others[Math.floor(Math.random() * others.length)]);
      return;
    }
    start();
  }

  const GAP = 0.2; // seconds per note
  function listen() {
    if (!run) return;
    const count = 36;
    box.play(Array.from({ length: count }, (_, x) => powmod(a, x, N)), GAP);
    heard = count * GAP;
    head = 0;
    view.essential = true;
    view.invalidate();
  }

  // ---- frame loop ----
  const height = (v) => 0.2 + (1.42 * v) / N;
  let stage = 0; // position in run.rhythm
  const tall = (i) => {
    const k = Math.min(run.rhythm.length - 1, Math.floor(stage));
    const next = Math.min(run.rhythm.length - 1, k + 1);
    return lerp(height(run.rhythm[k][i]), height(run.rhythm[next][i]), ramp(stage - k, 0, 0.8));
  };
  const phase = (name, k) => {
    if (show.phase === name + k) return;
    show.phase = name + k;
    say(name, k);
  };

  function playRun(dt) {
    show.t += dt * show.pace;
    const [first, each] = [1.6, 0.55];
    const muls = run.rhythm.length - 1;
    const folds = run.folds.length - 1;
    const t1 = first + muls * each + 0.5;
    const t2 = t1 + folds * each;
    const { t } = show;
    if (t < first) {
      stage = 0;
      phase('spread', 0);
    } else if (t < t1) {
      stage = Math.min(muls, (t - first) / each);
      phase('multiply', Math.min(muls, Math.floor(stage) + 1));
    } else {
      stage = muls;
      phase('fold', 0);
    }
    const f = clamp((t - t1) / each, 0, folds);
    const k = Math.min(folds - 1, Math.floor(f));
    const u = ramp(f - k, 0, 1);
    for (let i = 0; i < BINS; i++) columns[i] = lerp(run.folds[k][i], run.folds[k + 1][i], u);
    const goal = signed(show.reading);
    wound = goal * ramp(t, t1, t2 + 0.8);
    if (t > t2 + 1) finishRun();
  }

  let dim = 0;
  function tick({ t, dt }) {
    if (!run) return;
    if (!motion.paused || show || heard > 0) toy.drum.rotation.x += dt * 0.22;
    if (show) playRun(dt);
    else {
      stage = run.rhythm.length - 1;
      if (idle) {
        wound = rest + (run.Q / PINS) * 1.1 * Math.sin(t * 0.3 + 0.45) ** 3;
        dial = spinOf(wound);
        if (Math.abs(Number(slider.value) - dial) >= 1) readDial();
      } else {
        const goal = signed(dial);
        wound = motion.paused && !view.essential ? goal : damp(wound, goal, 5, dt);
      }
    }
    if (!run) return;
    toy.pins(tall, wound / run.Q);

    head = (head + dt / GAP) % (PINS - 1);
    heard = Math.max(0, heard - dt);
    toy.play(head, show ? 0.25 : 0.9);

    dim = motion.paused && !show ? Number(Boolean(out)) : damp(dim, out ? 1 : 0, 4, dt);
    const share = spinOf(wound) / run.Q;
    const pick = out ? Math.floor((out.c / run.Q) * BINS) : -1;
    
    toy.row(columns, unit, pick, dim);
    const x = toy.barX(share + 0.5 / run.Q);
    toy.pointer.position.x = x;
    toy.halo.material.opacity = out ? 0.75 * dim : 0;
    if (out) toy.halo.position.set(toy.barX((pick + 0.5) / BINS), FLOOR + columns[pick] * unit, FRONT);
    if (view.essential && !show && !heard && Math.abs(wound - signed(dial)) < 0.01) view.essential = false;
  }

  // ---- click the row of readings to wind the drum there ----
  const ray = new THREE.Raycaster();
  let down = null;
  canvas.addEventListener('pointerdown', (ev) => { down = [ev.clientX, ev.clientY]; });
  canvas.addEventListener('pointerup', (ev) => {
    if (!run || show || !down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2), view.camera);
    toy.targets[1].boundingSphere = null;
    const [hit] = ray.intersectObjects(toy.targets);
    if (!hit) return;
    const bin = clamp(Math.floor((view.root.worldToLocal(hit.point).x / LENGTH + 0.5) * BINS), 0, BINS - 1);
    const size = run.Q / BINS;
    let best = bin * size;
    for (let c = best; c < (bin + 1) * size; c++) if (run.p[c] > run.p[best]) best = c;
    takeOver();
    dial = best;
    readDial();
    view.invalidate();
  });

  choose(N, a);

  return {
    destroy() { job += 1; box.stop(); view.destroy(); root.replaceChildren(); },
    setActive(on) { if (!on) box.stop(); view.setActive(on); },
  };
}
