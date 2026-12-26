export default {
  tagline: 'More than 1,200 atoms held in light, with the information stored in their nuclei.',
  intro: 'Atom Computing sells the AC1000, the successor to its 2021 prototype, Phoenix. With Microsoft it is also supplying a machine named Magne to Denmark. The qubits are ytterbium atoms, and each bit lives in the spin of a nucleus.',
  facts: [
    { value: '1,200+', label: 'ytterbium atoms working as qubits', source: 0 },
    { value: '99.6%', label: 'two-qubit gate fidelity, from the maker’s specification', source: 0 },
    { value: '7.2 s', label: 'how long a qubit keeps its phase, with one refocusing pulse', source: 1 },
    { value: '90', label: 'rounds of error correction in a row, with lost atoms replaced on the way', source: 1 },
  ],
  chapters: [
    {
      id: 'tower',
      title: 'Atoms ride up a tower',
      label: 'Upper vacuum chamber',
      body: 'Atoms are caught at the bottom and used at the top, 30 centimetres higher. Keeping the two apart lets the machine collect fresh atoms while it computes. No picture of the inside has been published, so this cutaway follows the company’s papers.',
      specs: [['Atom', 'Ytterbium-171'], ['Between the two regions', '30 cm']],
    },
    {
      id: 'mot',
      title: 'A trap with a green heart',
      label: 'Core-shell trap',
      body: 'Each trapping beam is a ring of violet light around a green core. The violet catches fast atoms. The green, tuned to a much finer line, chills the ones that reach the middle. This kind of trap also scatters less stray light upwards.',
      specs: [['Outer ring', '399 nm'], ['Core', '556 nm'], ['Atoms caught', '1.5 million a second']],
    },
    {
      id: 'lift',
      title: 'Carried on green light',
      label: 'Moving lattice',
      body: 'Two green beams, one from each end, overlap to make a ladder of bright layers. Shifting their colours very slightly makes the ladder climb. In the 2024 experiment it carried tens of thousands of cold atoms to the top in a tenth of a second.',
      specs: [['Light', '532 nm'], ['Ride', '30 cm in 100 ms']],
    },
    {
      id: 'cavity',
      title: 'Eight mirrors, one bright point',
      label: 'Build-up cavities',
      body: 'Light bounces around two loops of four mirrors, and both loops cross at the atoms. Every lap adds to the last, so the traps they form need about a hundredth of the usual laser power. They hold atoms still while the camera looks.',
      specs: [['Finesse', 'About 3,000'], ['Atoms kept per picture', '99.8%'], ['Exposure', '7 ms']],
    },
    {
      id: 'lens',
      title: 'One lens for every atom',
      label: 'Microscope objective',
      body: 'A single microscope objective looks up at the array. It focuses the light that holds each atom, and gathers the glow when they are photographed. Its view is half a millimetre wide, more than four times the width of the array.',
      specs: [['Numerical aperture', '0.65'], ['Field of view', '0.5 mm']],
    },
    {
      id: 'array',
      title: '1,225 places to put an atom',
      label: 'Target array',
      body: 'The traps form a square, 35 by 35, about a tenth of a millimetre across. Its neighbour, in blue, is the reserve. In the 2024 experiment, atoms from the reserve kept the square 99% full for as long as it ran.',
      specs: [['Spacing', '3.3 µm'], ['Reserve', '105 traps']],
    },
    {
      id: 'room',
      title: 'It fits in an ordinary room',
      label: 'Lasers and electronics',
      body: 'The AC1000 is built to go on a customer’s own site. The company quotes a floor of about 56 square metres and modest power. Magne will stand in Copenhagen, in a room finished in September 2026. The layout drawn here is our own.',
      specs: [['Floor space', 'About 56 m²'], ['Magne expected to run', 'Spring 2027']],
    },
  ],
  made: {
    title: 'Built, then filled one atom at a time',
    steps: [
      { title: 'Raise the column', body: 'Two vacuum chambers are joined by a narrow tube. The lower one will catch atoms. The upper one will keep them. The order shown here is our reading of the papers.' },
      { title: 'Set the mirrors', body: 'The objective goes in, then eight mirrors in two loops. When every bounce overlaps the last, the light inside builds up.' },
      { title: 'Catch a cloud', body: 'A beam of ytterbium enters from the side. Violet and green light slow the atoms and hold them in the middle.' },
      { title: 'Lift it', body: 'The trap light goes out and the green ladder carries the cloud 30 centimetres up, into the reserve traps beside the main square.' },
      { title: 'Fill the square', body: 'Each reserve trap ends up with one atom or none. A single moving trap drags the atoms across, one after another, over many rounds of loading.' },
      { title: 'Photograph and mend', body: 'The mirrors light up and the camera takes a picture. Every empty site it finds is filled from the reserve, until about 99% are full.' },
    ],
  },
  how: {
    title: 'How it computes',
    steps: [
      { title: 'Store the bit in the nucleus', body: 'The nucleus of ytterbium-171 is a tiny magnet with two settings. Full electron shells wrap around it and shut out most disturbances.' },
      { title: 'Turn a row of qubits', body: 'Two steered laser beams land on each chosen atom, tuned close to the green line. Together they turn its nucleus. Atoms along a row can be worked on at once.' },
      { title: 'Bring pairs together', body: 'Moving traps slide atoms into the gate zone. An ultraviolet pulse drives each pair towards a giant Rydberg state, which only one can reach. That entangles them.' },
      { title: 'Measure some, spare the rest', body: 'Helper atoms move to the measurement zone and are photographed in the mirror-built traps. The data atoms wait in the register and keep their quantum state.' },
      { title: 'Replace what was lost', body: 'The picture also shows which atoms have gone. Spares slide in from storage, fresh atoms arrive from below, and the next round begins.' },
    ],
  },
  software: {
    title: 'Standard code in, moving atoms out',
    body: 'The AC1000 takes programs in two common formats, OpenQASM and QIR. Microsoft’s Quantum Development Kit compiles your code to QIR, and can simulate a machine of this kind on your own computer.',
    stack: [
      { name: 'Your program', what: 'Written in OpenQASM or Qiskit' },
      { name: 'Microsoft QDK', what: 'Compiles it to QIR, a common format, and adds the moves' },
      { name: 'Error correction', what: 'Groups atoms into sturdier logical qubits' },
      { name: 'Atom’s control system', what: 'Schedules moves, pulses and pictures, and reacts to results mid-program' },
      { name: 'Atoms', what: 'Ytterbium nuclei in a square of optical traps' },
    ],
    code: {
      file: 'bell_atoms.py',
      source: `from qdk.openqasm import compile
from qdk.simulation import NeutralAtomDevice

bell = """
include "stdgates.inc";
qubit[2] q;
bit[2] r;

h q[0];
cx q[0], q[1];
r = measure q;
"""

qir = compile(bell)
device = NeutralAtomDevice()

# A simulated neutral-atom machine
print(device.simulate(qir, type="cpu", shots=100))

# In a notebook: watch the atoms change zones
device.show_trace(qir)`,
    },
    access: 'The code runs on a general neutral-atom simulator, not on the AC1000 itself. The machine is sold for installation on a customer’s site. Researchers and companies across the Nordic region are due to share Magne.',
  },
  reality: {
    proven: [
      { text: 'Two-qubit gates on ytterbium nuclei at 99.40% fidelity, or 99.72% when lost atoms are left out.', source: 2 },
      { text: 'A 1,225-site array kept about 99% full by reloading it again and again. Published in PRX Quantum in 2024.', source: 3 },
      { text: 'With Microsoft, 24 logical qubits entangled across 48 atoms, with errors detected and lost atoms corrected.', source: 4 },
      { text: 'Up to 90 rounds of error correction with a small toric code, and 70 with a larger one. Over eight rounds the larger failed less often on one type of error, 0.56% against 0.74% a round.', source: 1 },
    ],
    open: [
      { text: 'Whether bigger codes keep winning. Over long runs the two sizes failed at nearly the same rate on that error type. The paper is a preprint.', source: 1 },
      { text: 'Losing atoms. About 1 in every 100 two-qubit gates loses one. In the company’s model, losses cost more than all other random errors together.', source: 1 },
      { text: 'Speed. A round of error checks took 80 to 150 milliseconds. The company says new optics will close the gap with faster rivals, but gives no figures.', source: 5 },
      { text: 'Magne’s 50 logical qubits are a design target, set in 2025. The machine is not running yet.', source: 7 },
    ],
  },
  emulator: {
    qubits: 1200,
    topology: 'reconfigurable',
    p1: 0.001,
    p2: 0.004,
    readout: 0.002,
    gate1ns: 65000,
    gate2ns: 110,
    note: 'Error rates are the limits in the AC1000 specification: above 99.9% for one qubit, 99.6% for two and 99.8% for preparing and reading. Times are from the company’s papers and leave out moving the atoms, which takes milliseconds.',
  },
  sources: [
    { title: 'AC1000 specification', publisher: 'Atom Computing', date: 'read December 2026', url: 'https://atom-computing.com/ac1000/' },
    { title: 'Quantum error correction with the toric code', publisher: 'arXiv 2606.04079, preprint', date: 'June 2026', url: 'https://arxiv.org/abs/2606.04079' },
    { title: 'High-fidelity universal gates in the ytterbium-171 ground-state nuclear-spin qubit', publisher: 'arXiv 2411.11708, published in PRX Quantum 6, 020334', date: '2025', url: 'https://arxiv.org/abs/2411.11708' },
    { title: 'Iterative assembly of ytterbium-171 atom arrays with cavity-enhanced optical lattices', publisher: 'arXiv 2401.16177, published in PRX Quantum 5, 030316', date: '2024', url: 'https://arxiv.org/html/2401.16177' },
    { title: 'Fault-tolerant quantum computation with a neutral atom processor', publisher: 'arXiv 2411.11822, preprint', date: 'November 2024', url: 'https://arxiv.org/abs/2411.11822' },
    { title: 'Closing the speed gap', publisher: 'Atom Computing', date: '6 October 2026', url: 'https://atom-computing.com/closing-the-speed-gap/' },
    { title: 'QuNorth clears facility milestone for Magne quantum computer', publisher: 'The Quantum Insider', date: '2 September 2026', url: 'https://thequantuminsider.com/2026/09/02/qunorth-clears-facility-milestone-for-magne-quantum-computer/' },
    { title: 'EIFO and the Novo Nordisk Foundation acquire Magne, announcement', publisher: 'Atom Computing', date: '17 July 2025', url: 'https://atom-computing.com/eifo-and-the-novo-nordisk-foundation-acquire-the-worlds-most-powerful-quantum-computer/' },
    { title: 'Mid-circuit qubit measurement and rearrangement in a ytterbium-171 atomic array', publisher: 'arXiv 2305.19119, Physical Review X 13, 041034', date: '2023', url: 'https://arxiv.org/abs/2305.19119' },
    { title: 'Simulate jobs on neutral atom quantum computers in the QDK', publisher: 'Microsoft Learn', date: 'October 2026', url: 'https://learn.microsoft.com/en-us/azure/quantum/overview-qdk-neutral-atom-simulator' },
    { title: 'Visualize qubits on a neutral atom device', publisher: 'Microsoft Learn', date: 'July 2026', url: 'https://learn.microsoft.com/en-us/azure/quantum/how-to-use-neutral-atom-visualizer' },
    { title: 'Atom Computing unveils its first-generation system, Phoenix', publisher: 'The Quantum Insider', date: '21 July 2021', url: 'https://thequantuminsider.com/2021/07/21/atom-computing-trifecta-unveils-first-generation-quantum-computing-system-appoints-new-ceo-closes-15-million-in-series-a-funding/' },
  ],
};
