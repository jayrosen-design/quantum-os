// Apps in Bloch OS. Metadata only, so the launcher can draw before any app loads. Code lives in ./<id>/index.js
// with its styles in ./<id>/style.css. `real` says how honest the demo is.
export const APPS = [
  { id: 'composer', name: 'Circuit Studio', about: 'Build a circuit and run it on emulated machines', w: 1080, h: 700 },
  { id: 'teleport', name: 'Teleporter', about: 'Move a quantum state using entanglement and two ordinary bits', w: 960, h: 660 },
  { id: 'wormhole', name: 'Wormhole', about: 'Send a qubit through a simulated traversable wormhole', w: 1000, h: 680 },
  { id: 'timecrystal', name: 'Time Crystal', about: 'Matter that keeps its own beat', w: 1000, h: 680 },
  { id: 'waves', name: 'Wave Tank', about: 'Send one particle through gaps, walls and chaos', w: 1040, h: 700 },
  { id: 'orbital', name: 'Electron Cloud', about: 'Cut open the shapes an electron makes round an atom', w: 1040, h: 700 },
  { id: 'vortex', name: 'Superfluid', about: 'Tie a whirlpool in a knot and see it come undone', w: 1040, h: 700 },
  { id: 'hofstadter', name: 'Fractal Butterfly', about: 'Every energy an electron can have in a magnetic field', w: 1040, h: 700 },
  { id: 'echo', name: 'Quantum Echo', about: 'Change one qubit in 9,025 and follow the damage', w: 1040, h: 700 },
  { id: 'braid', name: 'Knot Computer', about: 'Compute by tying the paths of particles in knots', w: 1040, h: 700 },
  { id: 'molecule', name: 'Molecule Lab', about: 'Find the shape of a molecule from its electrons', w: 980, h: 670 },
  { id: 'grover', name: 'Quantum Search', about: 'Find one item in many, faster than checking', w: 940, h: 640 },
  { id: 'shor', name: 'Code Breaker', about: 'Factor a number by hearing its rhythm', w: 980, h: 670 },
  { id: 'optimizer', name: 'Optimizer', about: 'Anneal a traffic jam into its smoothest flow', w: 980, h: 670 },
  { id: 'surfacecode', name: 'Error Correction', about: 'Keep a fragile qubit alive with a surface code', w: 1000, h: 680 },
  // System apps, written with the shell. `system: true` puts them after the divider in the dock.
  { id: 'guide', name: 'Guide', about: 'What this is, why it matters, and a tour', w: 980, h: 660, system: true },
  { id: 'terminal', name: 'Terminal', about: 'Type quantum programs and run them', w: 820, h: 620, system: true },
  { id: 'monitor', name: 'System Monitor', about: 'Look inside the emulated processor', w: 1080, h: 680, system: true },
];
