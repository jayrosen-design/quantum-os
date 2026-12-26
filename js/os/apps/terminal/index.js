// Terminal: a command line in front of the simulator.
import { createKit } from '../../../core/kit.js';
import { mountView } from '../../../core/stage.js';
import { el } from '../../../core/util.js';
import { State } from '../../../quantum/sim.js';
import { APPS } from '../index.js';
import { system } from '../monitor/system.js';
import { createSession } from './commands.js';
import { drawBlock, ket } from './view.js';

const TRY = ['ghz 5', 'teleport', 'bloch', 'devices', 'open wormhole', 'help'];
const SHAPES = { 'heavy-hex': 'heavy hexagons', square: 'square grid', 'all-to-all': 'every pair linked', linear: 'a line', zephyr: 'Zephyr lattice', reconfigurable: 'movable atoms' };

export function mount(root, os) {
  const out = el('div.out', { role: 'log', 'aria-label': 'Terminal output', tabindex: 0 });
  const input = el('input', { type: 'text', 'aria-label': 'Command', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
  const prompt = el('span.prompt', { 'aria-hidden': 'true' });
  const chips = el('div.chips', { 'aria-label': 'Examples' }, TRY.map((t) => el('button', { type: 'button', onclick: () => enter(t) }, t)));
  const form = el('form.entry', { onsubmit: (e) => { e.preventDefault(); const v = input.value; input.value = ''; enter(v); } }, prompt, input);
  root.append(el('div.term', {}, out, form, chips));

  const session = createSession({
    system, apps: APPS, open: (id) => os.open(id), exit: () => (os.exit ? os.exit() : os.notify('This terminal is running on its own.')),
  });
  let place = null; // position in the history while recalling
  let draft = '';
  let gone = false;
  let on = true;
  let views = [];
  let chain = Promise.resolve();

  const paintPrompt = () => { prompt.textContent = `${system.current.id} ›`; };
  const offQpu = system.on('qpu', paintPrompt);
  paintPrompt();

  const wipe = () => { views.forEach((v) => v.destroy()); views = []; out.replaceChildren(); };
  const toEnd = () => { out.scrollTop = out.scrollHeight; };

  /** The machine described beside a live qubit: H, then a steady turn about z and a slow tilt, computed each frame. */
  function aboutBlock({ device, qubits, topology }) {
    const canvas = el('canvas');
    const rows = [
      ['System', 'Bloch OS, a demonstration in your browser'], ['Processor', `${device}, emulated`], ['Qubits', `${qubits.toLocaleString('en-US')}, ${SHAPES[topology] || topology}`],
      ['Simulator', 'state vector, 16 qubits at most here'], ['Shots', session.shots.toLocaleString('en-US')],
    ];
    const kit = createKit('dark');
    const view = mountView(canvas, { fov: 26, position: [2.6, 1.5, 5.4], target: [0, 0, 0] });
    const sphere = kit.blochSphere({ color: 0xffc37a });
    const s = new State(1);
    view.root.add(sphere.object);
    view.update = ({ t }) => sphere.set(s.reset().ry(0, Math.PI / 2 + 0.75 * Math.sin(t * 0.5)).rz(0, t * 1.1).bloch(0));
    view.setActive(on);
    views.push(view);
    return el('div.about', {}, el('div.ball', { 'aria-hidden': 'true' }, canvas), el('dl', {}, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]), el('dt', {}, 'Colours'), el('dd', {}, ket('0'), ' ', ket('1'))));
  }

  async function perform(line) {
    const echo = el('p.echo', {}, el('span.prompt', {}, `${system.current.id} ›`), ` ${line}`);
    out.append(echo);
    toEnd();
    let blocks;
    try {
      blocks = await session.exec(line);
    } catch (err) {
      blocks = [{ t: 'text', v: `That stopped unexpectedly: ${err.message}`, tone: 'bad' }];
    }
    if (gone) return;
    const wrap = el('div.result');
    blocks.forEach((b) => {
      if (b.t === 'clear') { wipe(); return; }
      wrap.append(b.t === 'about' ? aboutBlock(b) : drawBlock(b, { suggest: enter }));
    });
    if (wrap.children.length) out.append(wrap);
    if (wrap.offsetHeight > out.clientHeight - 60) out.scrollTop = echo.offsetTop - 12; else toEnd(); // long answers start at their top
  }

  function enter(line) {
    if (!line.trim()) return;
    place = null;
    draft = '';
    chain = chain.then(() => (gone ? null : perform(line)));
  }

  function recall(step) {
    const h = session.history;
    if (place === null) { if (step > 0) return; draft = input.value; place = h.length; }
    place = Math.max(0, place + step);
    if (place >= h.length) { place = null; input.value = draft; } else input.value = h[place];
    input.setSelectionRange(input.value.length, input.value.length);
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && !e.altKey) { e.preventDefault(); recall(-1); }
    if (e.key === 'ArrowDown' && !e.altKey) { e.preventDefault(); recall(1); }
    if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); wipe(); }
    if (e.key === 'Tab' && !e.shiftKey && input.value.trim() && input.selectionStart === input.value.length) { // an empty line lets Tab move on
      const { line, options } = session.complete(input.value);
      if (!options.length) return;
      e.preventDefault();
      if (line !== input.value) input.value = line;
      else if (options.length > 1 && !(out.lastChild && out.lastChild.dataset.options === line)) {
        out.append(el('p.line.soft', { 'data-options': line }, options.join('   ')));
        toEnd();
      }
    }
  });
  out.addEventListener('click', (e) => { if (!window.getSelection().toString() && !e.target.closest('button')) input.focus({ preventScroll: true }); });

  system.load().then(() => {
    if (gone) return;
    enter('about');
    enter('bell');
  });
  if (window.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });

  return {
    setActive(yes) { on = yes; views.forEach((v) => v.setActive(yes)); },
    destroy() { gone = true; offQpu(); wipe(); },
  };
}
