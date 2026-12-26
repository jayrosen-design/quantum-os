export default {
  tagline: 'Caesium atoms in a glass cell, each reached by its own beam of light.',
  intro: 'Infleqtion is a Colorado company, called ColdQuanta until 2022. It has traded on the New York Stock Exchange since February 2026. Sqale is its quantum computer. One is running at the UK’s national centre near Oxford.',
  facts: [
    { value: '100+', label: 'atoms working as qubits', source: 0 },
    { value: '98.8%', label: 'two-qubit gate fidelity, or 99.48% once flagged runs are thrown out', source: 0 },
    { value: '30', label: 'logical qubits entangled across 80 atoms, with errors detected but not corrected', source: 3 },
    { value: '416 ns', label: 'length of the laser pulse that links two atoms', source: 1 },
  ],
  chapters: [
    {
      id: 'bench',
      title: 'A processor on a bench',
      label: 'Optical bench',
      body: 'Sqale computes on an optical bench: lasers, mirrors and beam-steering crystals around one small glass cell. Light cools the atoms, so there is no refrigerator. This model follows the layout Infleqtion published, with the cell drawn larger than life.',
      specs: [['Offered as', 'On-site system, private cloud beta'], ['Any qubit to any other', 'Yes, by moving atoms']],
    },
    {
      id: 'cell',
      title: 'The glass cell',
      label: 'Two-chamber vacuum cell',
      body: 'Two glass chambers, one above the other, hold an ultra-high vacuum. A cold stream of caesium atoms rises from the lower chamber into the upper one. Infleqtion makes the cell itself, and sells others like it to research labs.',
      specs: [['Atom', 'Caesium'], ['Trapped atoms last about', '26 seconds']],
    },
    {
      id: 'mot',
      title: 'Six beams stop the atoms',
      label: 'Magneto-optical trap',
      body: 'Laser light pushes from six directions, tuned so that it slows any atom that moves. Magnetic coils above and below give the atoms a centre to settle towards. Further cooling takes them to a few millionths of a degree above absolute zero.',
      specs: [['Atom temperature', '2.6 µK']],
    },
    {
      id: 'array',
      title: 'Atoms on a grid of light',
      label: 'Optical tweezers',
      body: 'Each spot of infrared light holds one atom. In a 2025 experiment the grid had 224 traps, and 114 of them held qubits. Neighbours sit 6 micrometres apart, about a tenth of the width of a hair.',
      specs: [['Grid', '14 × 16 traps'], ['Trapping light', '1,064 nm']],
    },
    {
      id: 'lenses',
      part: 'lensL',
      title: 'Infrared from one side, blue from the other',
      label: 'High-aperture lens',
      body: 'Two matching lenses face each other across the cell. One focuses the infrared light that holds the atoms and drives half of each gate. The other focuses the blue light that completes it. Both gather the atoms’ glow for the camera.',
      specs: [['Numerical aperture', '0.7 each'], ['Gate light', '1,040 nm and 459 nm']],
    },
    {
      id: 'steer',
      part: 'red',
      title: 'Light that can take aim',
      label: 'Beam-steering module',
      body: 'Many atom machines carry atoms into a wide zone of light. Sqale can point narrow beams at chosen atoms where they sit. Sound waves in a crystal bend each beam. The two storeys hold two sources, one for each atom in a pair.',
      specs: [['Time to re-aim', '2 µs']],
    },
    {
      id: 'camera',
      title: 'One look, atom kept',
      label: 'EMCCD camera',
      body: 'A camera built for very faint light photographs the grid. Atoms in one state glow and the others stay dark. The light is gentle enough that about 99 in every 100 atoms are still in place afterwards.',
      specs: [['Exposure', '6 ms'], ['Atoms lost per look', '0.9%']],
    },
  ],
  made: {
    title: 'How the cell and the bench are built',
    steps: [
      { title: 'Polish the glass', body: 'The walls start as flat plates. For Infleqtion’s sharpest-imaging cells, the glass is flat to within a quarter of a wavelength of light.' },
      { title: 'Coat the faces', body: 'A thin film stops reflections, so laser light goes through the wall instead of scattering. It is tuned to the colours that caesium or other atoms need.' },
      { title: 'Bond without glue', body: 'Glue would leak gas into the vacuum. In a process Infleqtion patented, springy fingers press the lid down evenly while heat and voltage fuse glass to silicon.' },
      { title: 'Bake it empty', body: 'Heat drives gas off the walls while pumps carry it away. Infleqtion’s catalogue cells can take 300 °C. Then a little caesium goes in.' },
      { title: 'Face the lenses', body: 'Two lens barrels close in from opposite sides until both focus on the same flat sheet of atoms, through the glass.' },
      { title: 'Build the bench', body: 'Two-storey steering modules go on either side, one storey per laser source. The trap optics, microwave horn and camera fill the space around them.' },
    ],
  },
  how: {
    title: 'How Sqale computes',
    steps: [
      { title: 'Load and sort', body: 'Cooled atoms land in the traps at random. A camera finds the gaps, then a moving trap drags spare atoms in from the outer rows.' },
      { title: 'Turn them all, then adjust one', body: 'Microwaves turn every qubit together. A blue beam then lands on one atom and shifts only its phase, in 250 billionths of a second.' },
      { title: 'Entangle in place', body: 'Infrared and blue light hit two neighbours. Either could swell into a giant Rydberg atom, but one blocks the other. That shifts the pair’s shared phase, which links them.' },
      { title: 'Move only when needed', body: 'To link distant atoms, a moving trap slides a block along the lanes between its neighbours, then lets go. A typical trip takes 7 milliseconds.' },
      { title: 'Read the grid', body: 'Under 852-nanometre light, atoms in state 1 glow and atoms in state 0 stay dark. The camera records the pattern, and the atoms stay put.' },
    ],
  },
  software: {
    title: 'From a circuit to aimed light',
    body: 'Superstaq is Infleqtion’s compiler. You write an ordinary Cirq or Qiskit circuit, and it rewrites the circuit in Sqale’s own gates and fits it to a grid of atoms.',
    stack: [
      { name: 'Your program', what: 'A circuit written in Cirq or Qiskit' },
      { name: 'Superstaq', what: 'Shortens the circuit and assigns its qubits to a grid of atoms' },
      { name: 'Native gates', what: 'A global microwave turn, a local phase shift, a two-atom CZ, and moves' },
      { name: 'Control', what: 'Radio tones that aim the beams and shape each pulse' },
      { name: 'Atoms', what: 'Caesium in a grid of infrared traps' },
    ],
    code: {
      file: 'bell_sqale.py',
      source: `import cirq
import cirq_superstaq as css

q = cirq.LineQubit.range(2)
bell = cirq.Circuit(
    cirq.H(q[0]),
    cirq.CNOT(q[0], q[1]),
    cirq.measure(*q),
)

service = css.Service()  # uses your Superstaq key

# The same circuit in Sqale's own gates
print(service.cq_compile(bell).circuit)

job = service.create_job(
    bell,
    repetitions=100,
    target="cq_sqale_simulator",
    method="noise-sim",
)  # on hardware: target="cq_sqale_qpu", no method
print(job.counts(0))`,
    },
    access: 'Superstaq has a free trial for simulated runs. Hardware is open through a private cloud beta or as an on-site system. Researchers and companies can work with the one at the UK’s National Quantum Computing Centre.',
  },
  reality: {
    proven: [
      { text: 'Two-qubit gates at 99.35% fidelity on a pair of atoms, using beams aimed at single atoms. Leaving out runs where an atom was lost gives 99.73%. Published in PRX Quantum in 2025.', source: 1 },
      { text: 'Reading caesium atoms without throwing them away: 0.9% lost per look.', source: 1 },
      { text: 'Up to 12 logical qubits, and a cut-down version of Shor’s algorithm run on logical qubits. The authors say the pre-compiled circuits do not scale.', source: 2 },
      { text: 'Infleqtion reports entangling 30 logical qubits across 80 atoms, in about 1,000 physical operations.', source: 3 },
    ],
    open: [
      { text: 'The 30-qubit result can detect errors but not correct them. Infleqtion has not published how many runs it discarded.', source: 4 },
      { text: 'Today’s system cannot measure some qubits in the middle of a program and act on the result. That is listed for the 2027 model.', source: 0 },
      { text: 'Holding quality as the grid grows. The current system lists 98.8% for two-qubit gates, below the one pair tested in the 2025 paper.', source: 0 },
      { text: 'The plan calls for 100 logical qubits in 2028 and 1,000 by 2030. Those are targets, not results.', source: 3 },
    ],
  },
  emulator: {
    qubits: 100,
    topology: 'reconfigurable',
    p1: 0.001,
    p2: 0.012,
    readout: 0.023,
    gate1ns: 4100,
    gate2ns: 416,
    note: 'Gate errors are Infleqtion’s listed figures for the current system: 99.9% for a local phase gate and 98.8% raw for CZ. Readout is the 2.3% error of an earlier array, which includes setting the qubit and losing atoms. The one-qubit time is a microwave turn of every atom.',
  },
  sources: [
    { title: 'Sqale specifications and roadmap', publisher: 'Infleqtion', date: 'read December 2026', url: 'https://infleqtion.com/quantum-computing/' },
    { title: 'A universal neutral-atom quantum computer with individual optical addressing and non-destructive readout', publisher: 'arXiv 2408.08288, published in PRX Quantum 6, 030334', date: '2025', url: 'https://arxiv.org/html/2408.08288v3' },
    { title: 'Demonstration of a logical architecture uniting motion and in-place entanglement', publisher: 'arXiv 2509.13247, preprint', date: '2025', url: 'https://arxiv.org/abs/2509.13247' },
    { title: 'Infleqtion achieves 30 entangled logical qubits on its Sqale quantum computer', publisher: 'Infleqtion, SEC Form 8-K', date: '24 September 2026', url: 'https://www.sec.gov/Archives/edgar/data/0002007825/000162828026063328/infq-20260924xexx991.htm' },
    { title: 'Infleqtion’s 30 logical qubits, analysed', publisher: 'PostQuantum.com', date: 'September 2026', url: 'https://postquantum.com/industry-news/infleqtion-30-logical-qubits/' },
    { title: 'Ultra-high-vacuum glass cells', publisher: 'Infleqtion', date: 'read December 2026', url: 'https://infleqtion.com/quantum-cores/uhv-glass-cells' },
    { title: 'Quantum cell manufacture using multi-finger flexure jig, US 12,291,482', publisher: 'Google Patents', date: '2025', url: 'https://patents.google.com/patent/US12291482B1/en' },
    { title: 'Infleqtion delivers an operational 100-qubit system at the National Quantum Computing Centre', publisher: 'Infleqtion', date: 'March 2026', url: 'https://infleqtion.com/infleqtion-delivers-the-uks-only-operational-100-qubit-quantum-computing-system-at-the-national-quantum-computing-centre/' },
    { title: 'Compiling and submitting circuits onto Sqale via Cirq', publisher: 'Superstaq documentation', date: 'read December 2026', url: 'https://superstaq.readthedocs.io/en/stable/optimizations/sqale/sqale_compile_css.html' },
    { title: 'Infleqtion to begin trading on NYSE', publisher: 'The Quantum Insider', date: '17 February 2026', url: 'https://thequantuminsider.com/2026/02/17/infleqtion-to-begin-trading-on-nyse-today/' },
    { title: 'ColdQuanta announces new corporate brand and name, Infleqtion', publisher: 'The Quantum Insider', date: '1 December 2022', url: 'https://thequantuminsider.com/2022/12/01/coldquanta-announces-new-corporate-brand-name-infleqtion/' },
  ],
};
