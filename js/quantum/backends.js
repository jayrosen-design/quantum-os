// Emulated devices for Bloch OS: an ideal simulator plus one noise profile per machine in the collection.
// Each machine's data.js supplies `emulator`: { qubits, topology, p1, p2, readout, gate1ns, gate2ns, shots, note }.
import { MACHINES } from '../machines/index.js';

export const IDEAL = {
  id: 'ideal', maker: 'Bloch', name: 'Perfect qubits', qubits: 20, topology: 'all-to-all', p1: 0, p2: 0, readout: 0, gate1ns: 0, gate2ns: 0,
  note: 'No noise at all. Real machines are not like this yet.',
};

let loaded = null;
/** All backends, ideal first. A machine whose data is missing is left out. */
export function loadBackends() {
  loaded ||= Promise.all(MACHINES.map((m) => import(`../machines/${m.id}/data.js`)
    .then((d) => (d.default.emulator ? { id: m.id, maker: m.maker, name: m.name, family: m.family, ...d.default.emulator } : null))
    .catch(() => null))).then((list) => [IDEAL, ...list.filter(Boolean)]);
  return loaded;
}

/**
 * Noise object for sim.run / sim.sampleCircuit, or null for the ideal backend.
 * The simulator applies a random X, Y or Z to each qubit of a gate with some probability. Published error rates are
 * average infidelities r, which miss some of those hits: a gate with total error probability e on a d-level system
 * has r = e·d/(d + 1). This converts the published figures so the emulated gates have the published fidelity.
 */
export function noiseOf({ p1, p2, readout }) {
  if (!p1 && !p2 && !readout) return null;
  return { p1: Math.min(0.75, 1.5 * p1), p2: 1 - Math.sqrt(1 - Math.min(0.9375, 1.25 * p2)), readout };
}
