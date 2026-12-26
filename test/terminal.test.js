import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chshCircuits, complete, correlationOf, createSession, evalExpr, nearest, parseProgram, teleport, toQasm,
} from '../js/os/apps/terminal/commands.js';
import { createSystem, trajectoriesFor } from '../js/os/apps/monitor/system.js';
import { IDEAL } from '../js/quantum/backends.js';
import { rng, run } from '../js/quantum/sim.js';
import { adjacency, chain, layoutFor } from '../js/os/apps/monitor/layout.js';
import { bytes, memoryFor, memoryText } from '../js/os/apps/monitor/memory.js';
import { FRINGE, intensity, landing } from '../js/os/apps/guide/physics.js';

const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not within ${e} of ${b}`);
const NOISY = { ...IDEAL, id: 'noisy', maker: 'Test', name: 'Noisy', qubits: 5, p1: 0.001, p2: 0.02, readout: 0.02, gate1ns: 40, gate2ns: 70 };

function session() {
  const system = createSystem();
  system.backends = [IDEAL, NOISY];
  const opened = [];
  const s = createSession({
    system, apps: [{ id: 'wormhole', name: 'Wormhole', about: '' }, { id: 'monitor', name: 'System Monitor', about: '' }], open: (id) => opened.push(id), exit: () => opened.push('exit'), rand: rng(7),
  });
  return { s, system, opened };
}
const said = (blocks) => blocks.filter((b) => b.t === 'text').map((b) => b.v).join(' ');

test('angles', () => {
  close(evalExpr('pi/2'), Math.PI / 2);
  close(evalExpr('-3*pi/4'), (-3 * Math.PI) / 4);
  close(evalExpr('2pi'), 2 * Math.PI);
  close(evalExpr('(1+2)*0.5 - 1'), 0.5);
  close(evalExpr('1e-3'), 0.001);
  ['', 'pie', '1/0', '2**3', 'alert(1)', '(1'].forEach((s) => assert.throws(() => evalExpr(s), /can’t read the angle/, s));
});

test('programs parse in every accepted spelling', () => {
  assert.deepEqual(parseProgram('h 0; cx 0 1; measure'), { n: 2, readout: true, ops: [{ g: 'h', q: [0], p: [] }, { g: 'cx', q: [0, 1], p: [] }] });
  assert.deepEqual(parseProgram('H q[0];CNOT q0,q1').ops, parseProgram('h 0; cx 0 1').ops);
  assert.deepEqual(parseProgram('rx(pi/2) 0').ops, parseProgram('rx pi/2 0').ops);
  assert.equal(parseProgram('rz((1+2)*pi/4) 2').n, 3);
  assert.equal(parseProgram('h 0 1 2').ops.length, 3);
  assert.deepEqual(parseProgram('measure 1').ops, [{ g: 'measure', q: [1] }]);
});

test('mistakes get a helpful message', () => {
  const says = (src, re) => assert.throws(() => parseProgram(src), re, src);
  says('cx 0', /needs 2 qubits/);
  says('cx 1 1', /different qubits/);
  says('hh 0', /Did you mean/);
  says('h zero', /isn’t a qubit/);
  says('h 99', /up to 16/);
  says('rx 0', /needs an angle/);
  says('h(pi) 0', /takes no angle/);
  says('measure; h 0', /come last/);
  assert.equal(nearest('teleprt', ['teleport', 'bell']), 'teleport');
  assert.equal(nearest('hlep', ['help', 'bell']), 'help');
  assert.equal(nearest('xyzzy', ['teleport', 'bell']), null);
});

test('bell and ghz give only the all-equal answers on perfect qubits', async () => {
  const { s } = session();
  for (const [line, n] of [['bell', 2], ['ghz 5', 5], ['run h 0; cx 0 1; measure', 2]]) {
    const [counts] = await s.exec(line);
    assert.equal(counts.t, 'counts');
    assert.deepEqual(counts.rows.map((r) => r.bits).sort(), ['0'.repeat(n), '1'.repeat(n)]);
    assert.equal(counts.rows.reduce((a, r) => a + r.count, 0), 1024);
    counts.rows.forEach((r) => close(r.p, 0.5, 0.08));
  }
});

test('gates build up the register one line at a time', async () => {
  const { s } = session();
  await s.exec('h 0');
  const [amps] = await s.exec('cx 0 1');
  assert.deepEqual(amps.rows.map((r) => r.bits), ['00', '11']);
  amps.rows.forEach((r) => close(r.p, 0.5));
  const [arrows] = await s.exec('bloch');
  arrows.list.forEach((b) => close(Math.hypot(b.x, b.y, b.z), 0));
  await s.exec('reset');
  assert.equal(s.register.ops.length, 0);
  assert.match((await s.exec('qasm'))[0].v, /empty/);
});

test('a noisy processor gives some wrong answers and marks them', async () => {
  const { s, system } = session();
  assert.match(said(await s.exec('use noisy')), /Now emulating/);
  assert.equal(system.current.id, 'noisy');
  await s.exec('shots 4000');
  const [counts] = await s.exec('bell');
  const wrong = counts.rows.filter((r) => r.noise).reduce((a, r) => a + r.p, 0);
  // Two depolarising errors of 2% (8/15 + … of them visible) and two 2% readout flips: about 6%.
  assert.ok(wrong > 0.025 && wrong < 0.1, `wrong share ${wrong}`);
  assert.match(said(await s.exec('ghz 9')), /has 5 qubits/);
  assert.equal(system.jobs[0].status, 'done');
  assert.equal(system.jobs[0].done, 4000);
});

test('commands, apps and mistakes', async () => {
  const { s, opened } = session();
  await s.exec('open wormhole');
  await s.exec('open system monitor');
  assert.deepEqual(opened, ['wormhole', 'monitor']);
  assert.match(said(await s.exec('open wormhle')), /Did you mean wormhole/);
  assert.match(said(await s.exec('bel')), /Did you mean bell/);
  assert.match(said(await s.exec('ghz 40')), /from 2 to 16/);
  assert.match(said(await s.exec('constructor')), /no command/);
  assert.match(said(await s.exec('use nothing')), /no processor/);
  assert.equal((await s.exec('clear'))[0].t, 'clear');
  assert.equal((await s.exec('neofetch'))[0].t, 'about');
  assert.equal((await s.exec('help')).length, 2);
  assert.equal((await s.exec('help gates'))[0].rows.length, 20);
  assert.equal((await s.exec('   ')).length, 0);
  assert.equal(s.history[0], 'open wormhole');
});

test('tab completion', () => {
  const env = { apps: [{ id: 'teleport' }, { id: 'terminal' }], devices: [{ id: 'ibm' }, { id: 'ideal' }, { id: 'google' }] };
  assert.equal(complete('be', env).line, 'bell ');
  assert.equal(complete('open te', env).line, 'open te');
  assert.deepEqual(complete('open te', env).options, ['teleport', 'terminal']);
  assert.equal(complete('use goo', env).line, 'use google ');
  assert.equal(complete('run h 0; sw', env).line, 'run h 0; swap ');
  assert.deepEqual(complete('zzz', env), { line: 'zzz', options: [] });
});

test('teleport is exact on perfect qubits, whatever the two bits', () => {
  for (let k = 0; k < 20; k++) {
    const r = teleport(0.3 + k * 0.13, k * 0.4, { rand: rng(k) });
    close(r.fidelity, 1, 1e-12);
  }
  const noisy = teleport(1, 1, { noise: { p1: 0.01, p2: 0.05, readout: 0.02 }, runs: 400, rand: rng(3) });
  assert.ok(noisy.fidelity < 0.98 && noisy.fidelity > 0.8);
});

test('CHSH reaches 2√2', () => {
  const score = chshCircuits().reduce((sum, { circuit, sign }) => {
    const p = run(circuit).state.probabilities();
    return sum + sign * correlationOf([...p].map((v, i) => [i, v]), 1);
  }, 0);
  close(score, 2 * Math.SQRT2);
});

test('OpenQASM output', () => {
  const q = toQasm(parseProgram('h 0; rz(pi/4) 1; cx 0 1; rzz(-pi/2) 0 1'));
  assert.match(q, /^OPENQASM 3\.0;/);
  assert.match(q, /rz\(pi\/4\) q\[1\];\ncx q\[0\], q\[1\];\nrzz\(-pi\/2\) q\[0\], q\[1\];/);
  assert.match(q, /gate rzz/);
  assert.match(q, /c = measure q;$/);
  // A reading part-way must not replace the final one: the counts here always cover every qubit at the end.
  const early = toQasm(parseProgram('h 0; cx 0 1; measure 0; h 0'));
  assert.match(early, /bit\[2\] c;\nbit\[1\] mid;/);
  assert.match(early, /mid\[0\] = measure q\[0\];\nh q\[0\];\n\nc = measure q;$/);
});

test('lines that start with a sign or a digit get an answer, not a crash', async () => {
  const { s } = session();
  assert.equal((await s.exec('?')).length, 2);
  for (const line of ['123', '(1)', '!']) assert.match(said(await s.exec(line)), /no command/);
});

test('CHSH does not claim a win from a handful of shots', async () => {
  const { s } = session();
  assert.match(said(await s.exec('chsh')), /beat the plan/);
  await s.exec('shots 1');
  assert.match(said(await s.exec('chsh')), /too few shots/);
});

test('small jobs give every shot its own random run', () => {
  const coin = { n: 1, ops: [{ g: 'h', q: [0], p: [] }, { g: 'measure', q: [0] }] };
  assert.equal(trajectoriesFor(coin, 1024), 1024);
  assert.ok(trajectoriesFor({ n: 14, ops: Array(200).fill(coin.ops[0]) }, 1024) < 60);
});

test('processor layouts have the right number of qubits and neighbours', () => {
  const degree = (l) => adjacency(l).map((a) => a.length);
  const hex = layoutFor('heavy-hex', 156);
  assert.equal(hex.nodes.length, 156);
  assert.equal(Math.max(...degree(hex)), 3);
  const square = layoutFor('square', 105);
  assert.equal(square.nodes.length, 105);
  assert.equal(Math.max(...degree(square)), 4);
  assert.equal(layoutFor('all-to-all', 20).edges.length, 190);
  assert.equal(layoutFor('linear', 12).edges.length, 11);
  assert.equal(layoutFor('zephyr', 4400).nodes.length, 4400);
  ['heavy-hex', 'square', 'all-to-all', 'linear', 'zephyr', 'reconfigurable'].forEach((t) => {
    const l = layoutFor(t, 64);
    const c = chain(l, 6);
    assert.equal(new Set(c).size, 6, t);
    const adj = adjacency(l);
    c.slice(1).forEach((q, i) => assert.ok(adj[c[i]].includes(q), `${t} chain is broken`));
  });
});

test('memory of a state vector', () => {
  assert.equal(memoryFor(20), 16 * 2 ** 20);
  assert.equal(bytes(memoryFor(20)), '16.8 MB');
  assert.equal(memoryText(50), '18 PB');
  assert.equal(memoryText(120), '10³⁷ bytes'); // 2^124 = 2.1e37
  assert.equal(memoryText(4400), '10¹³²⁵ bytes'); // far beyond the largest double
});

test('grains land in fringes one wavelength ratio apart', () => {
  close(intensity(0), 1);
  close(intensity(FRINGE / 2), 0, 1e-12);
  const rand = rng(5);
  let bright = 0;
  let dark = 0;
  for (let i = 0; i < 6000; i++) {
    const k = Math.abs(landing(rand) / FRINGE);
    if (Math.abs(k - Math.round(k)) < 0.15) bright += 1;
    if (Math.abs(Math.abs(k - Math.round(k)) - 0.5) < 0.15) dark += 1;
  }
  assert.ok(bright > dark * 7, `${bright} bright, ${dark} dark`);
});
