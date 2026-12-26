// The Bloch OS command line: parser, commands and completion. No DOM, so test/terminal.test.js can drive it.
// A command returns a list of blocks ({ t: 'text' | 'counts' | 'amps' | 'bloch' | 'table' | 'code' | 'about' | 'clear' })
// and view.js draws them.
import { GATES, State, bits, run } from '../../../quantum/sim.js';
import { noiseOf } from '../../../quantum/backends.js';
import { nameOf } from '../monitor/system.js';

const MAX_QUBITS = 16;
const MAX_SHOTS = 20000;

export class CommandError extends Error {}
const fail = (message) => { throw new CommandError(message); };

const text = (v, tone = '') => ({ t: 'text', v, tone });
const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** Work out an angle such as pi/2, -3*pi/4 or 0.25. Numbers, pi, + - * / and brackets only. */
export function evalExpr(source) {
  const tokens = source.toLowerCase().replace(/π/g, 'pi').match(/\d*\.?\d+(?:e[+-]?\d+)?|pi|[-+*/()]|\S/g) || [];
  let i = 0;
  const bad = () => fail(`I can’t read the angle “${source}”. Try pi/2 or 0.5.`);
  const next = () => tokens[i];
  const atom = () => {
    const tok = tokens[i];
    i += 1;
    if (tok === '-') return -atom();
    if (tok === '+') return atom();
    if (tok === 'pi') return Math.PI;
    if (tok === '(') {
      const v = sum();
      if (tokens[i] !== ')') bad();
      i += 1;
      return v;
    }
    if (tok === undefined || !/^[\d.]/.test(tok)) bad();
    return Number(tok);
  };
  const product = () => {
    let v = atom();
    while (next() === '*' || next() === '/' || next() === 'pi' || next() === '(') {
      const op = next();
      if (op === '*' || op === '/') i += 1;
      const r = atom();
      v = op === '/' ? v / r : v * r;
    }
    return v;
  };
  function sum() {
    let v = product();
    while (next() === '+' || next() === '-') {
      const op = next();
      i += 1;
      const r = product();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const value = sum();
  if (i < tokens.length || !Number.isFinite(value)) bad();
  return value;
}

const ALIAS = { cnot: 'cx', not: 'x', toffoli: 'ccx', had: 'h', u1: 'p', cphase: 'cp', phase: 'p' };
const isGate = (name) => Object.hasOwn(GATES, ALIAS[name] || name);

/** 'rz((1+2)*pi/4) 2' → ['rz', '(1+2)*pi/4', '2']; the middle part is undefined when there are no brackets. */
function split(source) {
  const name = /^[a-z]\w*/i.exec(source);
  if (!name) fail(`I can’t read “${source}”.`);
  const rest = source.slice(name[0].length).trim();
  if (rest[0] !== '(') return [name[0].toLowerCase(), undefined, rest];
  let depth = 0;
  const end = [...rest].findIndex((c) => { depth += c === '(' ? 1 : c === ')' ? -1 : 0; return depth === 0; });
  if (end < 0) fail(`“${source}” is missing a closing bracket.`);
  return [name[0].toLowerCase(), rest.slice(1, end), rest.slice(end + 1).trim()];
}

/** Edit distance, for “did you mean”. Swapping two neighbouring letters counts as one slip. */
function distance(a, b) {
  const d = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
export function nearest(word, options) {
  const [best] = options.map((o) => [distance(word, o), o]).sort((a, b) => a[0] - b[0]);
  return best && best[0] <= Math.max(1, Math.floor(word.length / 3)) ? best[1] : null;
}

function readQubits(rest, name) {
  const words = rest.replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
  return words.map((w) => {
    const m = /^(?:q\[?)?(\d+)\]?$/.exec(w);
    if (!m) fail(`“${w}” isn’t a qubit. Qubits are numbers from 0, as in ${name} 0.`);
    if (Number(m[1]) >= MAX_QUBITS) fail(`This simulator goes up to ${MAX_QUBITS} qubits here, numbered 0 to ${MAX_QUBITS - 1}.`);
    return Number(m[1]);
  });
}

function parseStatement(source) {
  const [word, inside, after] = split(source);
  const name = ALIAS[word] || word;
  if (name === 'measure') {
    if (!after || after.toLowerCase() === 'all') return { readout: true };
    return readQubits(after, 'measure').map((q) => ({ g: 'measure', q: [q] }));
  }
  if (name === 'reset') return readQubits(after, 'reset').map((q) => ({ g: 'reset', q: [q] }));
  if (name === 'barrier') return [];
  const gate = Object.hasOwn(GATES, name) ? GATES[name] : null;
  if (!gate) {
    const hint = nearest(name, Object.keys(GATES));
    fail(`There is no gate called “${name}”.${hint ? ` Did you mean ${hint}?` : ' Type help gates for the list.'}`);
  }
  let rest = after;
  let angles = inside === undefined ? [] : inside.split(',').filter((s) => s.trim());
  if (gate.p.length && inside === undefined) { // also accept “rx pi/2 0”
    const [first, ...others] = rest.trim().split(/\s+/);
    if (!first || !others.length) fail(`${name} needs an angle and ${plural(gate.q, 'qubit')}, as in ${name}(pi/2) ${[0, 1, 2].slice(0, gate.q).join(' ')}.`);
    angles = [first];
    rest = others.join(' ');
  }
  if (angles.length !== gate.p.length) fail(gate.p.length ? `${name} takes one angle, as in ${name}(pi/2) 0.` : `${name} takes no angle.`);
  const q = readQubits(rest, name);
  const example = `${name}${gate.p.length ? '(pi/2)' : ''} ${[0, 1, 2].slice(0, gate.q).join(' ')}`;
  if (gate.q === 1 && q.length > 1) return q.map((k) => ({ g: name, q: [k], p: angles.map(evalExpr) })); // h 0 1 2
  if (q.length !== gate.q) fail(`${name} needs ${plural(gate.q, 'qubit')}, as in ${example}.`);
  if (new Set(q).size !== q.length) fail(`${name} needs ${gate.q} different qubits.`);
  return [{ g: name, q, p: angles.map(evalExpr) }];
}

/** Text → { n, ops, readout }. Statements are separated by ; and look like h 0, cx 0 1 or rz(pi/4) q[2]. */
export function parseProgram(source) {
  const ops = [];
  let readout = false;
  source.split(/[;\n]/).map((s) => s.trim()).filter(Boolean).forEach((s) => {
    if (readout) fail('measure reads every qubit, so it has to come last.');
    const r = parseStatement(s);
    if (r.readout) readout = true; else ops.push(...r);
  });
  return { n: Math.max(1, ...ops.flatMap((o) => o.q.map((q) => q + 1))), ops, readout };
}

const angle = (a) => {
  const k = a / Math.PI;
  const near = [1, 2, 3, 4, 6, 8, 16].find((d) => Math.abs(k * d - Math.round(k * d)) < 1e-9);
  if (!near || Math.abs(k) < 1e-12) return Math.abs(a) < 1e-12 ? '0' : String(+a.toFixed(6));
  const top = Math.round(k * near);
  const pi = Math.abs(top) === 1 ? 'pi' : `${Math.abs(top)}*pi`;
  return `${top < 0 ? '-' : ''}${pi}${near === 1 ? '' : `/${near}`}`;
};

/** The circuit as an OpenQASM 3 program. Readings along the way get their own bits; c holds the final reading of every qubit. */
export function toQasm({ n, ops }) {
  const early = ops.filter((o) => o.g === 'measure').length;
  const lines = ['OPENQASM 3.0;', 'include "stdgates.inc";', '', `qubit[${n}] q;`, `bit[${n}] c;`, ...(early ? [`bit[${early}] mid;`] : []), ''];
  let k = 0;
  const extra = { rzz: 'gate rzz(t) a, b { cx a, b; rz(t) b; cx a, b; }', rxx: 'gate rxx(t) a, b { h a; h b; cx a, b; rz(t) b; cx a, b; h a; h b; }' };
  Object.keys(extra).filter((g) => ops.some((o) => o.g === g)).forEach((g) => lines.splice(2, 0, extra[g]));
  ops.forEach((o) => {
    const q = o.q.map((i) => `q[${i}]`).join(', ');
    if (o.g === 'measure') { lines.push(`mid[${k}] = measure ${q};`); k += 1; } else lines.push(`${o.g}${o.p && o.p.length ? `(${o.p.map(angle).join(', ')})` : ''} ${q};`);
  });
  lines.push('', 'c = measure q;');
  return lines.join('\n');
}

export const bellCircuit = () => ({ n: 2, ops: [{ g: 'h', q: [0], p: [] }, { g: 'cx', q: [0, 1], p: [] }] });
export const ghzCircuit = (n) => ({ n, ops: [{ g: 'h', q: [0], p: [] }, ...Array.from({ length: n - 1 }, (_, i) => ({ g: 'cx', q: [i, i + 1], p: [] }))] });

/**
 * Teleport the state u(θ, φ)|0⟩ from qubit 0 to qubit 2 and report how well it arrived. Noise follows every gate.
 * Averages over `runs`; fidelity is (1 + sent·received) / 2 for the Bloch arrows.
 */
export function teleport(theta, phi, { noise = null, runs = 1, rand = Math.random } = {}) {
  const sent = new State(1).u(0, theta, phi, 0).bloch(0);
  const got = { x: 0, y: 0, z: 0 };
  let last = null;
  for (let k = 0; k < runs; k++) {
    const prep = run({ n: 3, ops: [{ g: 'u', q: [0], p: [theta, phi, 0] }, { g: 'h', q: [1] }, { g: 'cx', q: [1, 2] }, { g: 'cx', q: [0, 1] }, { g: 'h', q: [0] }, { g: 'measure', q: [0] }, { g: 'measure', q: [1] }] }, { noise, rand });
    const s = prep.state;
    if (prep.bits[1]) s.x(2);
    if (prep.bits[0]) s.z(2);
    const b = s.bloch(2);
    got.x += b.x / runs;
    got.y += b.y / runs;
    got.z += b.z / runs;
    last = prep.bits;
  }
  return { sent, got, bits: last, fidelity: (1 + sent.x * got.x + sent.y * got.y + sent.z * got.z) / 2 };
}

/** CHSH score of an entangled pair at the best detector angles: 2√2 with perfect qubits, at most 2 without entanglement. */
export function chshCircuits() {
  const a = [0, Math.PI / 2];
  const b = [Math.PI / 4, (3 * Math.PI) / 4];
  return [[0, 0, 1], [0, 1, -1], [1, 0, 1], [1, 1, 1]].map(([i, j, sign]) => {
    const c = bellCircuit();
    c.ops.push({ g: 'ry', q: [0], p: [-a[i]] }, { g: 'ry', q: [1], p: [-b[j]] });
    return { circuit: c, sign, name: `CHSH setting ${i}${j}` };
  });
}
export const correlationOf = (counts, shots) => [...counts].reduce((s, [k, c]) => s + (k === 0 || k === 3 ? c : -c), 0) / shots;

export const HELP = {
  bell: ['bell', 'Entangle two qubits and read them'],
  ghz: ['ghz 5', 'Entangle up to 16 qubits in one shared state'],
  coin: ['coin', 'Flip a simulated quantum coin'],
  teleport: ['teleport pi/3 pi/2', 'Teleport a qubit; the angles set its arrow'],
  chsh: ['chsh', 'Score entanglement against any prearranged plan'],
  run: ['run h 0; cx 0 1; measure', 'Run a program from scratch'],
  measure: ['measure', 'Read the register, once per shot'],
  state: ['state', 'List the amplitudes in the register'],
  bloch: ['bloch', 'Draw each qubit’s arrow'],
  reset: ['reset', 'Empty the register'],
  shots: ['shots 4096', 'Set how many times to repeat'],
  qasm: ['qasm', 'Print the register as OpenQASM 3'],
  devices: ['devices', 'List the emulated processors'],
  use: ['use ibm', 'Switch processor; use ideal removes the noise'],
  jobs: ['jobs', 'Show recent jobs'],
  open: ['open wormhole', 'Open an app'],
  apps: ['apps', 'List the apps'],
  log: ['log', 'Show the system log'],
  history: ['history', 'Show what you typed'],
  about: ['about', 'Describe this machine'],
  clear: ['clear', 'Clear the screen'],
  exit: ['exit', 'Go back to the website'],
};
const COMMANDS = Object.keys(HELP);
const SYNONYM = { neofetch: 'about', uname: 'about', ls: 'apps', cls: 'clear', quit: 'exit', '?': 'help', man: 'help', device: 'devices', backends: 'devices', tele: 'teleport' };

const integer = (word, lo, hi, what) => {
  const n = Number(word);
  if (!Number.isInteger(n) || n < lo || n > hi) fail(`${what} has to be a whole number from ${lo} to ${hi.toLocaleString('en-US')}.`);
  return n;
};

/**
 * One command-line session. env supplies the system it talks to:
 * { system, apps: [{ id, name, about }], open(id), exit(), rand }.
 */
export function createSession(env) {
  const { system, apps, rand = Math.random } = env;
  let register = { n: 1, ops: [] };
  let shots = 1024;
  const history = [];

  const settle = () => run(register, { rand }).state;
  const chance = () => register.ops.some((o) => o.g === 'measure' || o.g === 'reset');

  async function sample(name, circuit) {
    const b = system.current;
    if (circuit.n > b.qubits) fail(`${b.name} has ${plural(b.qubits, 'qubit')} and this needs ${circuit.n}. Type devices to pick another.`);
    const job = await system.submit({ name, circuit, shots, rand });
    if (job.status === 'failed') fail(`That job failed: ${job.error.message}`);
    const exact = circuit.ops.some((o) => o.g === 'measure' || o.g === 'reset') ? null : run(circuit).state.probabilities();
    const rows = [...job.counts].sort((x, y) => y[1] - x[1] || x[0] - y[0]);
    return {
      t: 'counts',
      n: circuit.n,
      shots,
      rows: rows.map(([k, c]) => ({ bits: bits(k, circuit.n), count: c, p: c / shots, noise: Boolean(exact && exact[k] < 1e-9) })),
      device: nameOf(b),
      ideal: !noiseOf(b),
    };
  }

  const summary = (r) => {
    const wrong = r.rows.reduce((s, x) => s + (x.noise ? x.count : 0), 0);
    if (r.ideal) return `${plural(r.shots, 'shot')} on perfect qubits.`;
    return `${plural(r.shots, 'shot')} on ${r.device}, emulated.${wrong ? ` ${((100 * wrong) / r.shots).toFixed(1)}% are answers a perfect machine would never give.` : ''}`;
  };
  const amplitudes = () => {
    const s = settle();
    const rows = [];
    for (let i = 0; i < s.dim; i++) {
      const p = s.re[i] ** 2 + s.im[i] ** 2;
      if (p > 1e-10) rows.push({ bits: bits(i, s.n), re: s.re[i], im: s.im[i], p });
    }
    return { t: 'amps', rows, total: s.dim };
  };
  const arrows = (state, list) => ({ t: 'bloch', list: list.map((q) => ({ label: `q${q}`, ...state.bloch(q) })) });
  const every = (n) => Array.from({ length: n }, (_, i) => i);

  const table = {
    help: ([topic]) => {
      if (topic === 'gates' || isGate(topic)) {
        const names = topic === 'gates' ? Object.keys(GATES) : [ALIAS[topic] || topic];
        return [{ t: 'table', head: ['Gate', 'Write', 'What it does'], rows: names.map((g) => [GATES[g].label, `${g}${GATES[g].p.length ? '(pi/2)' : ''} ${every(GATES[g].q).join(' ')}`, GATES[g].about]), run: 1 }];
      }
      if (topic && HELP[SYNONYM[topic] || topic]) {
        const [example, what] = HELP[SYNONYM[topic] || topic];
        return [text(`${what}.`), text(`Example: ${example}`, 'soft')];
      }
      if (topic) fail(`There is no help for “${topic}”.`);
      return [
        { t: 'table', head: ['Type', 'What it does'], rows: COMMANDS.map((c) => HELP[c]), run: 0 },
        text('Gates work as commands too: h 0, then cx 0 1, then bloch. Type help gates for the list. Tab completes, the up arrow recalls.', 'soft'),
      ];
    },
    bell: async () => {
      register = bellCircuit();
      const r = await sample('Bell pair', register);
      return [r, text(`${summary(r)} ${r.ideal ? 'The' : 'Errors aside, the'} two qubits agree, although neither had a value until it was read.`, 'soft')];
    },
    ghz: async ([word = '3']) => {
      const n = integer(word, 2, MAX_QUBITS, 'The number of qubits');
      register = ghzCircuit(n);
      const r = await sample(`GHZ ${n}`, register);
      return [r, text(`${summary(r)} ${r.ideal ? 'All' : 'Errors aside, all'} ${n} qubits answer together: all 0 or all 1.`, 'soft')];
    },
    coin: async () => {
      const s = new State(1).h(0);
      const side = s.measure(0, rand);
      return [text(side ? 'Tails (1)' : 'Heads (0)', side ? 'one' : 'zero'), text('A real qubit would make this choice by itself. Here your browser’s number generator stands in for it.', 'soft')];
    },
    teleport: (words) => {
      const [theta, phi] = [words[0] || 'pi/3', words[1] || 'pi/2'].map(evalExpr);
      const noise = noiseOf(system.current);
      const r = teleport(theta, phi, { noise, runs: noise ? 300 : 1, rand });
      return [
        { t: 'bloch', list: [{ label: 'sent', ...r.sent }, { label: 'arrived', ...r.got }] },
        text(`${noise ? 'Last run, the' : 'The'} two classical bits were ${r.bits[0]}${r.bits[1]}. Match: ${(100 * r.fidelity).toFixed(2)}%${noise ? `, averaged over 300 runs on ${system.current.name}, emulated` : ''}.`),
        text('The arrow is destroyed at the sender, and nothing useful arrives until the two bits do.', 'soft'),
      ];
    },
    chsh: async () => {
      let score = 0;
      for (const { circuit, sign, name } of chshCircuits()) {
        const job = await system.submit({ name, circuit, shots, rand });
        score += sign * correlationOf(job.counts, shots);
      }
      const beats = score > 2 + 6 / Math.sqrt(shots); // 6/√shots is three standard errors at most
      return [
        text(`Score ${score.toFixed(3)}`, beats ? 'good' : 'bad'),
        text(`Anything prearranged scores 2 at most. Quantum mechanics allows 2.828. ${beats ? 'These pairs beat the plan.' : 'Too much noise, or too few shots, to tell this time.'}`, 'soft'),
      ];
    },
    run: async (_, rest) => {
      if (!rest) fail('Give it a program, as in run h 0; cx 0 1; measure');
      register = { n: 1, ops: [] };
      return program(rest);
    },
    state: () => [amplitudes(), text(chance() ? 'This circuit reads or resets a qubit part way, so this is one possible run.' : `${plural(register.n, 'qubit')}, ${plural(register.ops.length, 'gate')}. Bits read right to left, q0 last.`, 'soft')],
    bloch: ([q]) => {
      const list = q === undefined ? every(register.n) : readQubits(q, 'bloch');
      if (list[0] >= register.n) fail(`The register has ${plural(register.n, 'qubit')}. Try bloch 0.`);
      const s = settle();
      const block = arrows(s, list);
      const short = block.list.filter((b) => Math.hypot(b.x, b.y, b.z) < 0.98).length;
      return [block, text(register.ops.length ? short ? 'A short or missing arrow means that qubit is entangled: it has no state of its own.' : 'Up is |0⟩, down is |1⟩, sideways is both.' : 'The register is empty, so qubit 0 points straight up at |0⟩. Try h 0, then bloch.', 'soft')];
    },
    reset: () => { register = { n: 1, ops: [] }; return [text('Register empty.')]; },
    shots: ([n]) => {
      if (n !== undefined) shots = integer(n, 1, MAX_SHOTS, 'Shots');
      return [text(`${plural(shots, 'shot')} per run.`)];
    },
    qasm: () => {
      if (!register.ops.length) fail('The register is empty. Try bell first.');
      return [{ t: 'code', v: toQasm(register) }];
    },
    devices: () => [{
      t: 'table',
      head: ['Name', 'Machine', 'Qubits', 'Two-qubit error'],
      rows: system.backends.map((b) => [b.id, nameOf(b), b.qubits.toLocaleString('en-US'), b.p2 ? `${+(b.p2 * 100).toPrecision(2)}%` : 'none']),
      run: 0,
      prefix: 'use ',
      mark: system.backends.indexOf(system.current),
    }, text('All emulated here. Nothing reaches real hardware. Switch to one, as in use ibm, to read where its error rates come from.', 'soft')],
    use: ([id]) => {
      if (!id) fail('Which one? Type devices for the list, then use ibm.');
      const b = system.use(id.toLowerCase());
      if (!b) {
        const hint = nearest(id.toLowerCase(), system.backends.map((x) => x.id));
        fail(`There is no processor called “${id}”.${hint ? ` Did you mean ${hint}?` : ' Type devices for the list.'}`);
      }
      return [text(`Now emulating ${nameOf(b)}, ${plural(b.qubits, 'qubit')}.`), ...(b.note ? [text(b.note, 'soft')] : [])];
    },
    jobs: () => (system.jobs.length ? [{ t: 'table', head: ['Job', 'Circuit', 'Processor', 'Shots', 'Status'], rows: system.jobs.slice(0, 12).map((j) => [`${j.id}`, j.name, j.qpu.name, j.shots.toLocaleString('en-US'), j.status]) }] : [text('No jobs yet. Try bell.')]),
    open: ([...words]) => {
      const want = words.join(' ').toLowerCase();
      if (!want) fail('Which app? Type apps for the list, then open wormhole.');
      const app = apps.find((a) => a.id === want || a.name.toLowerCase() === want) || apps.find((a) => want.length > 2 && a.name.toLowerCase().includes(want));
      if (!app) {
        const hint = nearest(want, apps.map((a) => a.id));
        fail(`There is no app called “${want}”.${hint ? ` Did you mean ${hint}?` : ' Type apps for the list.'}`);
      }
      env.open(app.id);
      return [text(`Opening ${app.name}.`)];
    },
    apps: () => [{ t: 'table', head: ['Name', 'App', 'What it does'], rows: apps.map((a) => [a.id, a.name, a.about]), run: 0, prefix: 'open ' }],
    log: () => (system.lines.length ? [{ t: 'table', head: ['Time', 'Event'], rows: system.lines.slice(-20).map((l) => [l.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), l.text]) }] : [text('Nothing logged yet.')]),
    history: () => [{ t: 'table', head: ['', 'Command'], rows: history.map((h, i) => [String(i + 1), h]), run: 1 }],
    about: () => [{ t: 'about', device: nameOf(system.current), qubits: system.current.qubits, topology: system.current.topology }],
    clear: () => [{ t: 'clear' }],
    exit: () => { env.exit(); return [text('Going back to the website.')]; },
  };

  /** Add statements to the register; read it if the program ends in measure. */
  async function program(source) {
    const p = parseProgram(source);
    register = { n: Math.max(register.n, p.n), ops: [...register.ops, ...p.ops] };
    if (!p.readout) return [amplitudes()];
    const r = await sample('Program', register);
    return [r, text(summary(r), 'soft')];
  }

  /** Run one line. Always resolves to blocks; mistakes come back as a message, never as an exception. */
  async function exec(line) {
    const source = line.trim();
    if (!source) return [];
    history.push(source);
    try {
      const [first, ...words] = source.split(/\s+/);
      const name = SYNONYM[first.toLowerCase()] || first.toLowerCase();
      const whole = source.slice(first.length).trim();
      const gateLike = (/^[a-z]\w*/i.exec(source) || [''])[0].toLowerCase();
      if (name === 'measure' || isGate(gateLike) || (source.includes(';') && name !== 'run')) return await program(source);
      if (name === 'reset' && words.length) return await program(source);
      if (Object.hasOwn(table, name)) return await table[name](words, whole);
      const hint = nearest(name, [...COMMANDS, 'help', ...Object.keys(GATES)]);
      return [text(`There is no command called “${first}”.${hint ? ` Did you mean ${hint}?` : ' Type help for the list.'}`, 'bad')];
    } catch (err) {
      if (err instanceof CommandError) return [text(err.message, 'bad')];
      throw err;
    }
  }

  return {
    exec,
    history,
    get register() { return register; },
    get shots() { return shots; },
    complete: (line) => complete(line, { apps, devices: system.backends }),
  };
}

/** Tab completion: { line, options }. line is the longest unambiguous extension of what was typed. */
export function complete(line, { apps = [], devices = [] } = {}) {
  const from = Math.max(line.lastIndexOf(';') + 1, 0);
  const head = line.slice(0, from);
  const part = line.slice(from).replace(/^\s+/, '');
  const lead = head + line.slice(from, line.length - part.length);
  const words = part.split(/\s+/);
  const last = words[words.length - 1].toLowerCase();
  let pool;
  if (words.length === 1 && from) pool = [...Object.keys(GATES), 'measure'];
  else if (words.length === 1) pool = [...COMMANDS, 'help', ...Object.keys(GATES)];
  else if (words[0] === 'use') pool = devices.map((d) => d.id);
  else if (words[0] === 'open') pool = apps.map((a) => a.id);
  else if (words[0] === 'help') pool = [...COMMANDS, 'gates', ...Object.keys(GATES)];
  else if (words[0] === 'run' && words.length === 2) pool = Object.keys(GATES);
  else pool = [];
  const options = [...new Set(pool.filter((o) => o.startsWith(last)))].sort();
  if (!options.length) return { line, options };
  let common = options[0];
  while (!options.every((o) => o.startsWith(common))) common = common.slice(0, -1);
  const before = lead + part.slice(0, part.length - last.length);
  return { line: before + common + (options.length === 1 ? ' ' : ''), options };
}
