// Quantum teleportation on a real three-qubit state vector (Bennett et al., 1993).
// Qubit 0 is the message, qubit 1 is Alice's half of the entangled pair, qubit 2 is Bob's half.
//
// Link quality F is the fidelity of the shared pair with a perfect Bell pair. The noise is even in every direction: with
// probability 1 − F the pair suffers one of the three Pauli errors, each equally likely, so F = 1/4 is no link at all.
import { State, M } from '../../../quantum/sim.js';

const ERRORS = [null, M.x, M.y, M.z];
export const LIGHT = 299792.458; // km per second

export const DISTANCES = [
  { id: 'lab', name: 'Lab', from: 'one end of the bench', to: 'the other end', km: 0.01 },
  { id: 'city', name: 'City', from: 'a city lab', to: 'a telecom building', km: 30 },
  { id: 'orbit', name: 'Orbit', from: 'a ground station', to: 'a satellite', km: 1400 },
  { id: 'mars', name: 'Mars', from: 'Earth', to: 'Mars', km: 225e6 },
];
/** Shortest possible trip for the two bits, in seconds. */
export const delay = (km) => km / LIGHT;

export function formatDelay(s) {
  if (s >= 90) return `${+(s / 60).toPrecision(3)} minutes`;
  if (s >= 1) return `${+s.toPrecision(3)} seconds`;
  if (s >= 1e-3) return `${+(s * 1e3).toPrecision(3)} milliseconds`;
  if (s >= 1e-6) return `${+(s * 1e6).toPrecision(3)} microseconds`;
  return `${+(s * 1e9).toPrecision(3)} nanoseconds`;
}

/** cos(θ/2)|0⟩ + e^{iφ} sin(θ/2)|1⟩ on one qubit of a state. */
const setMessage = (state, q, { theta, phi }) => state.u(q, theta, phi, 0);

export const direction = ({ theta, phi }) => ({
  x: Math.sin(theta) * Math.cos(phi), y: Math.sin(theta) * Math.sin(phi), z: Math.cos(theta),
});
export const angles = ({ x, y, z }) => ({
  theta: Math.atan2(Math.hypot(x, y), z),
  phi: (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI),
});

/** The shared pair and the message, before Alice does anything. error picks one of the four link errors. */
export function begin(message, error = 0) {
  const s = new State(3);
  setMessage(s, 0, message);
  s.h(1).cx(1, 2);
  if (error) s.apply1(2, ERRORS[error]);
  return s;
}

/** Turn the Bell measurement on qubits 0 and 1 into an ordinary readout of both. */
const bellBasis = (s) => s.cx(0, 1).h(0);

/** Bob's repair: flip if the first bit is 1, then a half turn of phase if the second is 1. */
export function correct(state, [flip, phase]) {
  if (flip) state.x(2);
  if (phase) state.z(2);
  return state;
}

const fidelityWith = (b, d) => (1 + b.x * d.x + b.y * d.y + b.z * d.z) / 2;

/** One run with random outcomes. Returns the bits and Bob's exact fidelity in this run, with and without his repair. */
export function runOnce(message, F, rand = Math.random) {
  const error = rand() < F ? 0 : 1 + Math.floor(rand() * 3);
  const s = bellBasis(begin(message, error));
  const phase = s.measure(0, rand);
  const flip = s.measure(1, rand);
  const d = direction(message);
  const raw = fidelityWith(s.bloch(2), d);
  return { error, bits: [flip, phase], raw, fixed: fidelityWith(correct(s, [flip, phase]).bloch(2), d) };
}

/**
 * Exact description with no randomness: for each of the four outcomes, its probability and Bob's state given the two
 * bits, averaged over the errors he cannot see. `before` is what he holds until the bits arrive, `after` his repaired
 * qubit. Blind is what he holds if he never hears the outcome.
 */
export function exact(message, F) {
  const weights = [F, (1 - F) / 3, (1 - F) / 3, (1 - F) / 3];
  const d = direction(message);
  const outcomes = [[0, 0], [0, 1], [1, 0], [1, 1]].map((bits) => {
    const out = { bits, p: 0, before: { x: 0, y: 0, z: 0 }, after: { x: 0, y: 0, z: 0 } };
    weights.forEach((w, error) => {
      if (!w) return;
      const s = bellBasis(begin(message, error));
      const want = bits[1] | (bits[0] << 1);
      let p = 0;
      for (let i = 0; i < 8; i++) {
        if ((i & 3) === want) p += s.re[i] ** 2 + s.im[i] ** 2;
        else { s.re[i] = 0; s.im[i] = 0; }
      }
      out.p += w * p;
      s.normalize();
      const a = s.bloch(2);
      const b = correct(s, bits).bloch(2);
      ['x', 'y', 'z'].forEach((k) => { out.before[k] += w * p * a[k]; out.after[k] += w * p * b[k]; });
    });
    ['x', 'y', 'z'].forEach((k) => { out.before[k] /= out.p; out.after[k] /= out.p; });
    out.raw = fidelityWith(out.before, d);
    out.fixed = fidelityWith(out.after, d);
    return out;
  });
  const blind = { x: 0, y: 0, z: 0 };
  outcomes.forEach((o) => ['x', 'y', 'z'].forEach((k) => { blind[k] += o.p * o.before[k]; }));
  return { outcomes, blind, fidelity: outcomes.reduce((s, o) => s + o.p * o.fixed, 0), blindFidelity: fidelityWith(blind, d) };
}

/** Average fidelity over every message for a pair of fidelity F (Horodecki, 1999). */
export const averageFidelity = (F) => (2 * F + 1) / 3;
/** The best anyone can do without entanglement: measure, phone the result across, prepare a copy (Massar and Popescu, 1995). */
export const CLASSICAL_LIMIT = 2 / 3;

/** Send the same message many times; Bob checks each qubit against it and gets a yes or a no. */
export function repeat(message, F, runs, { useBits = true, rand = Math.random } = {}) {
  let yes = 0;
  for (let k = 0; k < runs; k++) {
    const r = runOnce(message, F, rand);
    if (rand() < (useBits ? r.fixed : r.raw)) yes += 1;
  }
  return yes;
}
