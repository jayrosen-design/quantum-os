import test from 'node:test';
import assert from 'node:assert/strict';
import { State, applyPauli, rng, sampleCircuit } from '../js/quantum/sim.js';
import { noiseOf } from '../js/quantum/backends.js';
import {
  MESSAGE, OPS, PRESETS, SECRET, applyPart, blochs, distribution, fitTo, insertOp, links, moveOp, op, opAt, preset, randomOps, removeOp,
  timeline, toColumns, top, wiresFrom,
} from '../js/os/apps/composer/physics.js';
import {
  adopt, angleCode, angleText, compile, countPairs, coupling, lower, parseAngle, parseQasm, schedule, toAngles, toCirq, toQasm,
  toQiskit, unroute,
} from '../js/os/apps/composer/compile.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const close = (p, q, eps = 1e-9) => { assert.equal(p.length, q.length); p.forEach((v, i) => near(v, q[i], eps)); };
const finalState = (c) => timeline(c).states.at(-1);
const runOps = (ops, n) => { const s = new State(n); ops.forEach((o) => s[o.g](...o.q, ...o.p)); return s; };
/** A random circuit ending in random turns on every wire, so a wrong phase anywhere shows up in the readout. */
const scrambled = (n, layers, seed) => {
  const r = rng(seed + 99);
  const ops = randomOps(n, layers, seed);
  const pick = () => { const a = Math.floor(r() * n); return [a, (a + 1 + Math.floor(r() * (n - 1))) % n]; };
  ops.push(op('swap', pick()), op('cp', pick(), [r() * 6 - 3]), op('rzz', pick(), [r() * 6 - 3]), op('rxx', pick(), [r() * 6 - 3]));
  if (n > 2) ops.push(op('ccx', [n - 1, 0, 1]));
  for (let q = 0; q < n; q++) ops.push(op('ry', [q], [r() * 3]), op('rz', [q], [r() * 6]), op('h', [q]));
  return { n, cols: toColumns(ops) };
};
const BACKENDS = ['linear', 'square', 'heavy-hex', 'zephyr', 'all-to-all', 'reconfigurable'].map((topology) => ({
  topology, qubits: 40, p1: 0.001, p2: 0.01, readout: 0.02, gate1ns: 40, gate2ns: 70, family: topology === 'all-to-all' ? 'ion' : 'superconducting',
}));

test('editing keeps every gate on free wires and never leaves an empty step', () => {
  const r = rng(5);
  let cols = [];
  let count = 0;
  for (let k = 0; k < 400; k++) {
    const flat = cols.flat();
    const g = Object.keys(OPS)[Math.floor(r() * 22)];
    const c = Math.floor(r() * (cols.length + 2));
    if (r() < 0.5 || !flat.length) { cols = insertOp(cols, c, op(g, wiresFrom(g, Math.floor(r() * 5), 5))); count += 1; } else {
      const o = flat[Math.floor(r() * flat.length)];
      if (r() < 0.3) { cols = removeOp(cols, o.id); count -= 1; } else cols = moveOp(cols, c, { ...o, q: wiresFrom(o.g, Math.floor(r() * 5), 5) });
    }
    assert.equal(cols.flat().length, count);
    cols.forEach((col, i) => {
      assert.ok(col.length);
      col.forEach((o) => {
        assert.equal(new Set(o.q).size, OPS[o.g].q);
        for (let q = Math.min(...o.q); q <= Math.max(...o.q); q++) assert.equal(opAt(cols, i, q).id, o.id);
      });
    });
  }
  fitTo(cols, 3).flat().forEach((o) => assert.ok(Math.max(...o.q) < 3));
});

test('packing into steps does not change what the circuit does', () => {
  const ops = randomOps(5, 6, 3);
  near(finalState({ n: 5, cols: toColumns(ops) }).fidelity(runOps(ops, 5)), 1);
});

test('every preset gives its known distribution', () => {
  const p = Object.fromEntries(PRESETS.map((x) => [x.id, distribution(preset(x.id))]));
  close(p.bell, [0.5, 0, 0, 0.5]);
  near(p.ghz[0], 0.5);
  near(p.ghz[31], 0.5);
  close(p.superposition, new Array(8).fill(1 / 8));
  close(p.interference, [Math.cos(Math.PI / 6) ** 2, Math.sin(Math.PI / 6) ** 2]);
  close(p.qft, new Array(16).fill(1 / 16));
  near(p.grover[0b101], 121 / 128); // sin²(5·asin(1/√8))
  near(p.bv[(1 << 4) | SECRET], 1);
  near(p.random.reduce((a, b) => a + b), 1);
});

test('teleportation leaves the message on q2 and takes it away from q0', () => {
  const s = finalState(preset('teleport'));
  const b = s.bloch(2);
  near(b.x, Math.sin(MESSAGE.theta) * Math.cos(MESSAGE.phi));
  near(b.y, Math.sin(MESSAGE.theta) * Math.sin(MESSAGE.phi));
  near(b.z, Math.cos(MESSAGE.theta));
  near(s.bloch(0).x, 1);
  links(s).forEach((l) => near(l.v, 0, 1e-6));
});

test('the Fourier transform of 5 turns the phase five times round', () => {
  const s = finalState(preset('qft'));
  for (let k = 0; k < 16; k++) {
    near(s.re[k], Math.cos((2 * Math.PI * 5 * k) / 16) / 4);
    near(s.im[k], Math.sin((2 * Math.PI * 5 * k) / 16) / 4);
  }
});

test('half a gate done twice is the whole gate, and part gates keep the norm', () => {
  Object.keys(OPS).filter((g) => g !== 'measure' && g !== 'reset').forEach((g) => {
    const o = op(g, [2, 0, 1].slice(0, OPS[g].q), OPS[g].p.map(() => 1.234));
    const start = runOps(randomOps(3, 3, 8), 3);
    const twice = applyPart(applyPart(start.clone(), o, 0.5), o, 0.5);
    const once = applyPart(start.clone(), o, 1);
    const [re, im] = once.inner(twice);
    near(re, 1); // equal including the overall phase, so colours never jump
    near(im, 0);
    near(applyPart(start.clone(), o, 0.31).norm(), 1);
  });
});

test('playback joins up at the step boundaries', () => {
  const t = timeline(preset('teleport'));
  for (let c = 0; c < 5; c++) {
    assert.ok(t.at(c + 1e-6).fidelity(t.states[c]) > 1 - 1e-9);
    assert.ok(t.at(c + 1 - 1e-6).fidelity(t.states[c + 1]) > 1 - 1e-9);
  }
});

test('links are 2 bits in a Bell pair, 1 bit per pair in a GHZ state and 0 without entanglement', () => {
  near(links(finalState(preset('bell')))[0].v, 2);
  const ghz = links(finalState(preset('ghz')));
  assert.equal(ghz.length, 10);
  ghz.forEach((l) => near(l.v, 1, 1e-6));
  links(finalState(preset('superposition'))).forEach((l) => near(l.v, 0));
  // W state on three qubits: S(1) = H(1/3) and S(2) = S(1), so each pair shares H(1/3) = 0.9183 bits
  const w = new State(3);
  w.re.fill(0);
  [1, 2, 4].forEach((i) => { w.re[i] = 1 / Math.sqrt(3); });
  links(w).forEach((l) => near(l.v, 0.9182958340544896, 1e-6));
});

test('measuring one half of a Bell pair settles the other, and the overall odds stay exact', () => {
  const cols = toColumns([op('h', [0]), op('cx', [0, 1]), op('measure', [0])]);
  const seen = new Set();
  for (let seed = 1; seed < 30; seed++) {
    const s = timeline({ n: 2, cols }, seed).states[3];
    near(Math.abs(s.bloch(1).z), 1);
    near(s.bloch(0).z, s.bloch(1).z);
    seen.add(Math.round(s.bloch(0).z));
  }
  assert.equal(seen.size, 2);
  close(distribution({ n: 2, cols }), [0.5, 0, 0, 0.5]);
  close(distribution({ n: 2, cols: [...cols, [op('h', [1])]] }), [0.25, 0.25, 0.25, 0.25]);
  const reset = toColumns([op('h', [0]), op('cx', [0, 1]), op('reset', [0])]);
  close(distribution({ n: 2, cols: reset }), [0.5, 0, 0.5, 0]);
});

test('one-qubit matrices turn into angles and back', () => {
  const r = rng(4);
  for (let k = 0; k < 50; k++) {
    const g = ['h', 'x', 'y', 's', 'tdg', 'sx', 'rx', 'ry', 'rz', 'p'][k % 10];
    const a = OPS[g].p.map(() => r() * 12 - 6);
    const s = new State(1).u(0, 1, 2, 0.4);
    const want = s.clone()[g](0, ...a);
    const m = new State(1)[g](0, ...a); // first column, then the second
    const m2 = new State(1).x(0)[g](0, ...a);
    const angles = toAngles([m.re[0], m.im[0], m2.re[0], m2.im[0], m.re[1], m.im[1], m2.re[1], m2.im[1]]);
    near(s.clone().u(0, ...angles).fidelity(want), 1);
  }
});

test('translation to native gates keeps the readout odds and uses the textbook gate counts', () => {
  ['cz', 'rzz'].forEach((entangler) => {
    for (let seed = 1; seed < 6; seed++) {
      const c = scrambled(4, 3, seed);
      const native = lower(compile(c, { ...BACKENDS[4], family: entangler === 'rzz' ? 'ion' : 'atom' }).ops, 4, entangler);
      native.forEach((o) => assert.ok(['u', entangler].includes(o.g)));
      close(runOps(native, 4).probabilities(), distribution(c));
    }
  });
  const pairs = (g, family, p = []) => compile({ n: 3, cols: [[op(g, [0, 1, 2].slice(0, OPS[g].q), p)]] }, { ...BACKENDS[4], family }).pairs;
  assert.deepEqual(['cx', 'cz', 'swap', 'ccx'].map((g) => pairs(g, 'atom')), [1, 1, 3, 6]);
  assert.deepEqual([pairs('cp', 'atom', [1]), pairs('cp', 'ion', [1]), pairs('rxx', 'atom', [1]), pairs('rxx', 'ion', [1])], [2, 1, 2, 1]);
});

test('coupling maps have the right shape', () => {
  const degree = ({ nodes, edges }) => { const d = nodes.map(() => 0); edges.forEach(([a, b]) => { d[a] += 1; d[b] += 1; }); return Math.max(...d); };
  assert.equal(degree(coupling('linear', 9, 5)), 2);
  assert.equal(coupling('linear', 9, 5).nodes.length, 9);
  assert.equal(degree(coupling('square', 105, 5)), 4);
  assert.equal(coupling('square', 4, 4).edges.length, 4);
  assert.equal(degree(coupling('heavy-hex', 156, 5)), 3);
  const z = coupling('zephyr', 4400, 5);
  assert.equal(z.nodes.length, 160); // 4tm(2m + 1) sites
  assert.equal(degree(z), 19); // the full 4t + 4 = 20 needs a patch at least three cells wide
  // Edge count and checksum from running the loops in dwave_networkx 0.8.17 for Z(2, 4)
  assert.deepEqual([z.edges.length, z.edges.reduce((s, [a, b]) => s + Math.min(a, b) * 1009 + Math.max(a, b) ** 2 * 7 + a * b, 0)], [1224, 180526720]);
  assert.equal(coupling('all-to-all', 98, 6).edges.length, 15);
});

test('routed circuits only use neighbours and give the original odds once the final layout is undone', () => {
  BACKENDS.forEach((b) => {
    [[2, 2], [3, 3], [5, 4], [7, 3]].forEach(([n, layers], k) => {
      const c = scrambled(n, layers, 20 + k);
      const r = compile(c, b);
      const joined = new Set(r.map.edges.flatMap(([x, y]) => [`${x},${y}`, `${y},${x}`]));
      r.ops.filter((o) => o.q.length === 2).forEach((o) => assert.ok(joined.has(o.q.map((s) => r.region[s]).join())));
      const got = new Float64Array(1 << n);
      runOps(r.ops, n).probabilities().forEach((p, i) => { got[unroute(i, r.final)] += p; });
      close(got, distribution(c));
      assert.equal(r.pairs, countPairs(r.ops));
      if (b.topology === 'all-to-all') assert.equal(r.swaps, 0);
    });
  });
});

test('routing adds nothing when the circuit already fits, and one SWAP for a triangle on a square chip', () => {
  assert.equal(compile(preset('ghz'), BACKENDS[0]).swaps, 0);
  const tri = { n: 3, cols: toColumns([op('cz', [0, 1]), op('cz', [1, 2]), op('cz', [0, 2])]) };
  const r = compile(tri, BACKENDS[1]);
  assert.deepEqual([r.swaps, r.pairsBefore, r.pairs], [1, 3, 6]);
  assert.equal(compile(preset('ghz'), { ...BACKENDS[1], qubits: 4 }), null);
});

test('time estimate runs separate gates together', () => {
  const ops = [{ g: 'u', q: [0] }, { g: 'u', q: [1] }, { g: 'cz', q: [0, 1] }, { g: 'cz', q: [2, 3] }, { g: 'cz', q: [1, 2] }];
  assert.equal(schedule(ops, 4, { gate1ns: 40, gate2ns: 70 }), 180);
});

test('emulated noise reproduces the published average gate fidelity', () => {
  const [r1, r2] = [0.003, 0.02];
  const { p1, p2 } = noiseOf({ p1: r1, p2: r2, readout: 0 });
  // Entanglement fidelity from a maximally entangled state of the gate's qubits with untouched partners
  const entanglement = (k, p) => {
    const phi = new State(2 * k);
    for (let q = 0; q < k; q++) phi.h(q).cx(q, q + k);
    let f = 0;
    for (let v = 0; v < 4 ** k; v++) {
      const paulis = Array.from({ length: k }, (_, q) => 'IXYZ'[Math.floor(v / 4 ** q) % 4]);
      const weight = paulis.reduce((w, c) => w * (c === 'I' ? 1 - p : p / 3), 1);
      f += weight * phi.fidelity(applyPauli(phi.clone(), paulis.join('') + 'I'.repeat(k)));
    }
    return f;
  };
  near((2 * entanglement(1, p1) + 1) / 3, 1 - r1);
  near((4 * entanglement(2, p2) + 1) / 5, 1 - r2);
  assert.equal(noiseOf({ p1: 0, p2: 0, readout: 0 }), null);
});

test('sampling a routed circuit without noise lands on the right answer', () => {
  const r = compile(preset('bv'), { ...BACKENDS[0], p1: 0, p2: 0, readout: 0 });
  sampleCircuit({ n: 5, ops: r.ops }, { shots: 50, rand: rng(1) }).forEach((_, i) => assert.equal(unroute(i, r.final), (1 << 4) | SECRET));
});

test('export then import gives the same gates back', () => {
  const odd = [op('rx', [0], [0.123456789012345]), op('rz', [1], [-2.5e-7]), op('sdg', [2]), op('measure', [0]), op('y', [0]), op('reset', [1])];
  const list = [...PRESETS.map((x) => preset(x.id)), scrambled(6, 4, 2), { n: 3, cols: toColumns(odd) }];
  list.forEach((c) => {
    const back = parseQasm(toQasm(c));
    assert.equal(back.n, c.n);
    const strip = (ops) => ops.map(({ g, q }) => ({ g, q }));
    assert.deepEqual(strip(back.ops), strip(c.cols.flat()));
    back.ops.forEach((o, i) => close(o.p, c.cols.flat()[i].p, 1e-12));
  });
});

test('import reads OpenQASM 2, whole registers and gates from outside the palette', () => {
  const { n, ops } = parseQasm(`OPENQASM 2.0; include "qelib1.inc";
    qreg a[2]; qreg b[2]; creg c[2]; // two registers
    h a; /* both
    of them */ cx a, b; barrier a;
    u3(pi/2, 0, pi) b[1]; cu1(pi/4) a[0], b[0];
    measure a -> c;`);
  assert.equal(n, 4);
  assert.deepEqual(ops.map((o) => o.g), ['h', 'h', 'cx', 'cx', 'rz', 'ry', 'cp', 'measure', 'measure']);
  assert.deepEqual(ops[3].q, [1, 3]);
  assert.equal(parseQasm('qubit[2] q; bit[2] c; h q[0]; c = measure q;').ops.length, 1);
  const bad = (text, pattern) => assert.throws(() => parseQasm(text), pattern);
  bad('qubit[2] q;\n\nfoo q[0];', /Line 3: The gate “foo”/);
  bad('qubit[2] q;\nh q[5];', /Line 2: q\[5\] is past the end/);
  bad('qubit[2] q;\nif (c == 1) { x q[0]; }', /Line 2: .*outside the part/);
  bad('qubit[12] q;', /more than 10 qubits/);
  bad('qubit[2] q;\ncx q[0], q[0];', /same qubit twice/);
  bad('qubit q;\nrx(banana) q;', /Line 2: “banana”/);
  bad('qubit q;\nh q', /semicolon/);
  bad('hello', /semicolon/);
});

test('borrowed gates match the simulator', () => {
  const cases = [['cy', 2, []], ['ch', 2, []], ['crx', 2, [1.1]], ['cry', 2, [0.7]], ['crz', 2, [2.2]], ['cswap', 3, []], ['ccz', 3, []], ['ryy', 2, [0.9]], ['u', 1, [0.4, 1.3, -0.8]]];
  cases.forEach(([g, k, p]) => {
    const q = [2, 0, 1].slice(0, k);
    const s = runOps(randomOps(3, 3, 6), 3);
    const want = s.clone()[g](...q, ...p);
    adopt({ g, q, p }, 3).forEach((o) => s[o.g](...o.q, ...o.p));
    near(s.fidelity(want), 1);
  });
  assert.throws(() => adopt({ g: 'constructor', q: [0] }, 2), /not available/);
  assert.throws(() => adopt({ g: 'rx', q: [0] }, 2), /needs 1 angle/);
});

test('angles read and print', () => {
  near(parseAngle('3*pi/4'), (3 * Math.PI) / 4);
  near(parseAngle('−3π/8'), (-3 * Math.PI) / 8);
  near(parseAngle('2*(1 + pi) - .5e1'), 2 * (1 + Math.PI) - 5);
  ['', 'pi pi pi(', '2 +', 'x', '1/0', '(1'].forEach((t) => assert.throws(() => parseAngle(t)));
  assert.deepEqual([Math.PI, -Math.PI / 2, 0, (3 * Math.PI) / 8].map((a) => angleCode(a)), ['pi', '-pi/2', '0', '3*pi/8']);
  assert.deepEqual([-Math.PI / 2, (3 * Math.PI) / 8, 1.234].map(angleText), ['−π/2', '3π/8', '1.23']);
});

test('Python exports name each gate the way Qiskit and Cirq do', () => {
  const c = { n: 3, cols: toColumns([op('h', [0]), op('sdg', [0]), op('sx', [1]), op('cp', [0, 2], [Math.PI / 4]), op('rzz', [0, 1], [0.5]), op('ccx', [0, 1, 2])]) };
  const qiskit = toQiskit(c);
  ['qc.h(0)', 'qc.sdg(0)', 'qc.cp(pi/4, 0, 2)', 'qc.rzz(0.5, 0, 1)', 'qc.ccx(0, 1, 2)', 'StatevectorSampler'].forEach((x) => assert.ok(qiskit.includes(x), x));
  const cirq = toCirq(c);
  ['cirq.H(q[0])', '(cirq.S**-1)(q[0])', '(cirq.X**0.5)(q[1])', 'cirq.CZPowGate(exponent=(pi/4) / pi)(q[0], q[2])', 'cirq.CCNOT(q[0], q[1], q[2])'].forEach((x) => assert.ok(cirq.includes(x), x));
  assert.ok(toQiskit({ n: 1, cols: [[op('measure', [0])], [op('x', [0])]] }).includes('qiskit_aer'));
});

test('the most likely outcomes come first', () => {
  assert.deepEqual(top([0.1, 0.4, 0, 0.4, 0.1], 3).map((x) => x.i), [1, 3, 0]);
});
