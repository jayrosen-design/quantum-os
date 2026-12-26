// IonQ Tempo. Where Tempo's own figures are unpublished, the text says which IonQ system a number comes from.
export default {
  tagline: 'One line of floating atoms, steered by laser light.',
  intro: 'Tempo holds a row of barium ions above a small gold chip and never moves them out of line. Laser beams do the travelling instead. IonQ says it is delivering Tempo systems around the world.',
  facts: [
    { value: '64', label: 'qubits in a single chain on IonQ’s Tempo development system', source: 1 },
    { value: '100', label: 'qubits is the design target for a Tempo system', source: 0 },
    { value: '99.9%', label: 'two-qubit gate fidelity IonQ is targeting for Tempo', source: 0 },
    { value: '3.8 s', label: 'average lifetime of a qubit in an IonQ test chain of 40 barium ions', source: 3 },
  ],
  chapters: [
    {
      id: 'cabinet',
      title: 'A black wall with a bright line',
      label: 'Cabinet row',
      body: 'Tempo fills a row of dark cabinets, joined by a strip of light at waist height. Most of the space goes to lasers, optics and control electronics. The part that computes is smaller than your hand.',
      specs: [['Format', 'Data centre row'], ['Benchmark', '#AQ 64, reported by IonQ']],
    },
    {
      id: 'vacuum',
      title: 'Nothing, held in steel',
      label: 'Vacuum chamber',
      body: 'A stray air molecule would knock an ion out of line, so the chip lives in a chamber with almost no air. Windows let laser beams in and light from the ions out. IonQ has not published Tempo’s chamber design, so ours is simplified.',
    },
    {
      id: 'trap',
      title: 'A gold bowtie',
      label: 'Trap chip',
      body: 'Electrodes along the narrow middle make an electric field that holds ions in mid-air, a hair’s breadth above the metal. The waist is thin so that beams can cross from both sides without hitting an edge.',
      specs: [['Type', 'Surface trap'], ['Shape', 'After IonQ’s photographs']],
    },
    {
      id: 'chain',
      title: 'Sixty-four atoms in single file',
      label: 'Ion chain',
      body: 'Each dot is one barium atom missing an electron. Like charges repel, so the ions space themselves out in a line. They also feel each other’s motion: nudge one and the whole chain sways. That shared sway is how they compute.',
      specs: [['Ion', 'Barium'], ['Spacing in Forte', 'about 3 µm']],
    },
    {
      id: 'beams',
      title: 'Aim light, leave atoms alone',
      label: 'Beam steering',
      body: 'Sound waves in a crystal bend a laser beam, and changing the pitch changes the angle. That lets green light jump from any ion to any other. Any two qubits can be paired without moving either one.',
      specs: [['Light in the 40-ion test', '532 nm, green'], ['Steered by', 'Acousto-optic deflectors']],
    },
    {
      id: 'superion',
      title: 'Next, gates without lasers',
      label: 'Superion 256',
      body: 'In September 2026 IonQ announced Superion 256, which runs its gates with electronic signals from the chip in place of laser beams. The design came with its purchase of Oxford Ionics. First deliveries are due in 2027.',
      specs: [['Qubits', '256'], ['Status', 'Orders open, not yet delivered']],
    },
  ],
  made: {
    title: 'From wafer to a line of atoms',
    steps: [
      { title: 'Print the trap', body: 'Surface traps are made on a wafer, many at a time, with the same light-and-mask process used for computer chips. Gold goes on last.' },
      { title: 'Cut the bowtie', body: 'One trap comes free of the wafer. Its middle is narrowed to a thin bridge, which leaves a clear path for laser beams on either side.' },
      { title: 'Connect every electrode', body: 'The chip is fixed to a carrier. Fine gold wires at each end join its electrodes to the voltages that will hold and nudge the ions.' },
      { title: 'Seal out the air', body: 'The carrier goes into a steel chamber with a window above and one on each side. Then pumps remove almost all of the air.' },
      { title: 'Catch the atoms', body: 'A laser pulse knocks atoms off a piece of metal. A second laser strips an electron from each, and the trap’s field catches it. The chain fills ion by ion.' },
      { title: 'Line up the light', body: 'Lenses and deflectors are set on both sides until every beam lands on its own ion, a few thousandths of a millimetre from the next.' },
    ],
  },
  how: {
    title: 'One entangling gate, step by step',
    steps: [
      { title: 'Start still and at zero', body: 'Laser light slows the ions until the chain is almost motionless. A second pulse sets every qubit to |0⟩.' },
      { title: 'Turn one qubit', body: 'Two green beams meet on a single ion. The difference between their colours matches the gap between |0⟩ and |1⟩, so the arrow turns while its neighbours stay put.' },
      { title: 'Entangle any two', body: 'Beams push two ions in step with the chain’s sway, by an amount that depends on both qubits. When the sway dies away the pair is left entangled, even from far apart.' },
      { title: 'Look at the atoms', body: 'One more turn lines up the answers. Under the reading laser |1⟩ glows and |0⟩ stays dark, and a camera sees the whole chain. Errors aside, this pair always agrees.' },
    ],
  },
  software: {
    title: 'Use the tools you already know',
    body: 'IonQ does not ask you to learn a new language. You write in Qiskit, Cirq, PennyLane or CUDA-Q, and its cloud turns your circuit into the few laser pulses the machine understands.',
    stack: [
      { name: 'Qiskit, Cirq and others', what: 'Your circuit, in ordinary gates' },
      { name: 'IonQ Quantum Cloud', what: 'Checks the job, queues it and stores the results' },
      { name: 'Compiler', what: 'Rewrites the circuit in native gates: GPi, GPi2 and ZZ' },
      { name: 'Control system', what: 'Turns each gate into shaped laser pulses and beam angles' },
      { name: 'Ion chain', what: 'Pulses land on chosen ions, then a detector reads them' },
    ],
    code: {
      file: 'ghz.py',
      source: `# pip install qiskit qiskit-ionq
from qiskit import QuantumCircuit
from qiskit_ionq import IonQProvider

# Link five qubits so they always agree
qc = QuantumCircuit(5)
qc.h(0)
for i in range(1, 5):
    qc.cx(0, i)
qc.measure_all()

provider = IonQProvider()  # reads IONQ_API_KEY
backend = provider.get_backend("ionq_simulator")
backend.set_options(noise_model="forte-1")

job = backend.run(qc, shots=1000)
print(job.get_counts())

# On hardware:
# provider.get_backend("ionq_qpu.forte-1")`,
    },
    access: 'You need an IonQ account and key, even for its simulator. IonQ’s documentation lists two 36-qubit Forte systems for cloud users. Tempo is sold as a full system and was not on that list when we checked in December 2026.',
  },
  reality: {
    proven: [
      { text: 'Two ions entangled with an estimated error of about 1 in 12,000, on a test device whose gates use no lasers. IonQ reported this in a preprint.', source: 8 },
      { text: 'Any pair in a chain can be linked directly. IonQ published this for 30 qubits on Forte, the system before Tempo, in a peer-reviewed journal.', source: 4 },
      { text: 'Logical qubits that last about as long as the ions they are made from, in a 40-ion barium chain. This is a preprint, and runs with detected leakage were thrown out.', source: 3 },
      { text: 'IonQ reports a score of #AQ 64 on its Tempo development system, using 64 qubits in one chain. #AQ is a benchmark IonQ devised.', source: 1 },
    ],
    open: [
      { text: 'Independent, peer-reviewed measurements of a full Tempo system. We found none.' },
      { text: 'Superion 256 fidelity across the whole chip. IonQ has announced the machine but not published system results.', source: 6 },
      { text: 'How far one chain can grow. Longer chains have more ways to sway, which makes clean gates harder.', source: 4 },
      { text: 'Useful work that ordinary computers cannot do, which will need far more error-corrected qubits.' },
    ],
  },
  emulator: {
    qubits: 64,
    topology: 'all-to-all',
    p1: 0.000133,
    p2: 0.00371,
    readout: 0.005,
    gate1ns: 110000,
    gate2ns: 900000,
    note: 'IonQ has not published Tempo’s measured medians. Errors and gate times here come from the paper on Forte, its 36-ion predecessor, with the errors converted to averages over all inputs. IonQ’s target for Tempo is a lower two-qubit error of 0.1%.',
  },
  sources: [
    { title: 'IonQ Tempo product page', publisher: 'IonQ', date: 'read December 2026', url: 'https://ionq.com/quantum-systems/tempo' },
    { title: 'IonQ hits #AQ 64 milestone ahead of schedule', publisher: 'IonQ', date: 'October 2025', url: 'https://ionq.com/blog/ionq-hits-aq-64-milestone-ahead-of-schedule-and-sets-its-sights-even-higher' },
    { title: 'Third quarter 2026 results, exhibit 99.1', publisher: 'IonQ, filed with the SEC', date: 'November 2026', url: 'https://www.sec.gov/Archives/edgar/data/0001824920/000119312526449779/ionq-ex99_1.htm' },
    { title: 'Breakeven demonstration of quantum low-density parity-check codes', publisher: 'arXiv 2606.06455, preprint', date: 'June 2026', url: 'https://arxiv.org/abs/2606.06455' },
    { title: 'Benchmarking a trapped-ion quantum computer with 30 qubits', publisher: 'Quantum 8, 1516', date: 'November 2024', url: 'https://arxiv.org/abs/2308.05071' },
    { title: 'IonQ achieves 99.9% gate fidelity on barium platform', publisher: 'The Quantum Insider', date: 'September 2024', url: 'https://thequantuminsider.com/2024/09/12/ionq-achieves-99-9-gate-fidelity-on-barium-platform-a-step-on-the-roadmap-towards-ionq-tempo-for-next-gen-commercial-quantum-use/' },
    { title: 'Superion 256 product page', publisher: 'IonQ', date: 'read December 2026', url: 'https://ionq.com/quantum-systems/superion-256' },
    { title: 'IonQ launches Superion 256', publisher: 'SiliconANGLE', date: 'September 2026', url: 'https://siliconangle.com/2026/09/08/ionq-launches-superion-256-a-quantum-computer-built-for-volume-production/' },
    { title: 'Trapped-ion two-qubit gates with >99.99% fidelity without ground-state cooling', publisher: 'arXiv 2510.17286, preprint', date: 'October 2025', url: 'https://arxiv.org/abs/2510.17286' },
    { title: 'Backends: systems available in the cloud', publisher: 'IonQ documentation', date: 'read December 2026', url: 'https://docs.ionq.com/user-manual/backends' },
    { title: 'Qiskit-IonQ usage guide', publisher: 'Qiskit Community', date: 'read December 2026', url: 'https://qiskit-community.github.io/qiskit-ionq/guides/usage.html' },
  ],
};
