// Rigetti Cepheus-1-108Q. Researched December 2026; every number below is in the listed sources.
export default {
  tagline: 'Twelve small chips, tiled so closely that they work as one.',
  intro: 'Cepheus-1-108Q is Rigetti’s largest quantum computer, open to customers since April 2026. It joins twelve nine-qubit chiplets into one 108-qubit processor, designed and made in the company’s own chip factory, Fab-1.',
  facts: [
    { value: '108', label: 'qubits, on twelve chiplets of nine', source: 1 },
    { value: '99.5%', label: 'median two-qubit gate fidelity, reported by Rigetti in November 2026', source: 0 },
    { value: '60 ns', label: 'to run a two-qubit gate', source: 11 },
    { value: '25 µs', label: 'median energy lifetime (T1) of a qubit at launch', source: 11 },
  ],
  chapters: [
    {
      id: 'cold',
      title: 'Colder at every plate',
      label: 'Dilution refrigerator',
      body: 'The processor hangs from the bottom of a refrigerator, and each plate is colder than the one above. Rigetti measures its chips at about a hundredth of a degree above absolute zero. There, aluminium and niobium carry current with no resistance.',
      specs: [['Chip temperature in tests', 'About 10 mK']],
    },
    {
      id: 'ribbons',
      title: 'Ribbons in place of cables',
      label: 'Flexible signal lines',
      body: 'Every qubit needs its own signal lines, and stiff round cables soon fill a fridge. Rigetti prints many lines side by side on thin, bendable ribbons. Filters and attenuators along the way remove heat and noise before signals reach the chip.',
      specs: [['One ribbon replaces', 'Up to 10 coaxial lines']],
    },
    {
      id: 'chip',
      title: 'Twelve chips, one processor',
      label: 'The 3 × 4 tile of chiplets',
      body: 'One flaw can spoil a large chip. So Rigetti makes small ones, tests them, and tiles twelve good ones, three across and four down. We have drawn it larger than life here. The mirrored side you see is the back of each chiplet.',
      specs: [['Qubits per chiplet', '9'], ['Chiplets', '12']],
    },
    {
      id: 'stack',
      title: 'Face down, on soft metal',
      label: 'Indium bumps',
      part: 'bumps',
      body: 'The qubits are on the hidden side. Each chiplet is flipped face down onto a larger carrier chip and pressed onto tiny bumps of indium. The bumps hold it in place, set the gap, and become superconducting when cold.',
      specs: [['Bump width in published test chips', '40 µm']],
    },
    {
      id: 'couplers',
      title: 'A gate that opens and shuts',
      label: 'Coupler across a seam',
      part: 'lattice',
      body: 'Between neighbouring qubits sits a tunable coupler. A magnetic pulse opens it for a gate, then shuts it so the qubits leave each other alone. Couplers also cross the seams, shown in red, so the grid carries on from chip to chip.',
      specs: [['Links between qubits', '195'], ['Neighbours per qubit', 'Up to 4']],
    },
    {
      id: 'control',
      title: 'The conductor of the orchestra',
      label: 'Control electronics',
      body: 'Outside the fridge, racks turn each program into precisely timed microwave and magnetic pulses, and listen for the replies. Rigetti builds this hardware itself around programmable chips called FPGAs, with an ordinary computer alongside.',
    },
  ],
  made: {
    title: 'From a bare wafer to a tiled processor',
    steps: [
      { title: 'Coat the silicon', body: 'Work starts with a polished silicon wafer 150 mm across. A thin, even film of niobium goes on top. Rigetti also makes superconducting holes that carry signals through the silicon.' },
      { title: 'Print the circuits', body: 'Light shines through a mask onto a light-sensitive coating. Etching clears the unwanted niobium, leaving pads, resonators and wiring for many chiplets at once.' },
      { title: 'Grow the junctions', body: 'Aluminium arrives at one angle, is lightly oxidised, then arrives again from another. Where the strips overlap with oxide between them, you have a Josephson junction, the heart of a qubit.' },
      { title: 'Tune every junction', body: 'No two junctions come out alike. Probes apply a small alternating voltage to the warm chips, which raises each junction’s resistance until all sit close to one target.' },
      { title: 'Cut and sort', body: 'Tests decide which chiplets are good enough. A saw cuts the wafer apart, and only the good ones go forward. A flaw costs nine qubits, not a hundred.' },
      { title: 'Flip and press', body: 'Twelve chiplets turn face down and line up over the carrier. Gentle heat and pressure squeeze the indium bumps until every chip is bonded.' },
    ],
  },
  how: {
    title: 'How two chiplets share one calculation',
    steps: [
      { title: 'Let it go quiet', body: 'Each qubit is a tiny circuit that would ring at a few gigahertz. In the cold it settles into its calmest state, called 0. A blue ring means 0.' },
      { title: 'Turn it with a microwave', body: 'A pulse at the qubit’s own frequency tips its arrow. Stop at the equator and the qubit holds 0 and 1 in equal measure, half blue and half orange.' },
      { title: 'Open the coupler', body: 'A magnetic pulse opens the coupler across the seam. The qubits gain a joint phase and each arrow shrinks to nothing. Now entangled, neither has a state of its own.' },
      { title: 'Listen for the answer', body: 'After one more quarter turn, a faint tone passes a resonator beside each qubit. Its echo tells 0 from 1. Over many runs the pair agrees, 00 or 11, apart from errors.' },
    ],
  },
  software: {
    title: 'From Python down to the pulse',
    body: 'Rigetti’s Python library is called pyQuil. It writes programs in Quil, a plain instruction language that can describe a whole algorithm or the exact shape of one pulse.',
    stack: [
      { name: 'Your program', what: 'pyQuil, or Qiskit, PennyLane and CUDA-Q through Amazon Braket' },
      { name: 'Quil', what: 'Readable instructions that mix quantum gates with ordinary memory' },
      { name: 'The quilc compiler', what: 'Rewrites your gates as the few the chip can do: RX, RZ and CZ' },
      { name: 'Quantum Cloud Services', what: 'Books time, sends the job and returns results' },
      { name: 'Control electronics', what: 'Play each gate as microwave and magnetic pulses' },
      { name: 'Cepheus', what: '108 qubits on twelve chiplets' },
    ],
    code: {
      file: 'bell.py',
      source: `from pyquil import Program, get_qc
from pyquil.gates import CNOT, H, MEASURE
from pyquil.quilbase import Declare

bell = Program(
    Declare("ro", "BIT", 2),
    H(0),
    CNOT(0, 1),
    MEASURE(0, ("ro", 0)),
    MEASURE(1, ("ro", 1)),
).wrap_in_numshots_loop(1000)

# A simulated nine-qubit square, the shape of one chiplet.
# With cloud access, pass the name of a live processor.
qc = get_qc("9q-square-qvm")

executable = qc.compile(bell)
result = qc.run(executable).readout_data.get("ro")
print(result[:5])  # both bits agree in every row`,
    },
    access: 'Customers reach Cepheus through Rigetti’s own cloud, Amazon Braket or Azure Quantum. Systems from 9 to 108 qubits are also sold for use on site. The simulator is free to install.',
  },
  reality: {
    proven: [
      { text: 'Qubits on four separate chips were entangled and passed a Bell test, published in 2021. This was the first step towards tiling.', source: 4 },
      { text: 'A coupler that spans two chips can be switched fully off, with gates about as good as those within one chip.', source: 3 },
      { text: 'Small alternating voltages can tune a finished junction, and treated junctions show fewer defects.', source: 5 },
      { text: 'Rigetti reports a median two-qubit fidelity of 99.5% across all 108 qubits, up from 99.1% at launch. This is the company’s own figure.', source: 0 },
    ],
    open: [
      { text: 'Quality is uneven across the chip. A 2026 university test found that selected routes held up over distance while many others did not.', source: 10 },
      { text: 'Error correction is at an early stage. Live decoding was shown with eight qubits on an older Rigetti machine, which is far from a protected logical qubit.', source: 7 },
      { text: 'Memory is short. At launch the median qubit kept its phase for about 10 µs, which limits how long a program can be.', source: 11 },
      { text: 'More than 300 qubits by mid-2028, and about 1,000 within roughly three years, are targets. Nobody yet knows if tiling keeps its quality at that size.', source: 0 },
    ],
  },
  emulator: {
    qubits: 108,
    topology: 'square',
    p1: 0.0013,
    p2: 0.005,
    readout: 0.045,
    gate1ns: 40,
    gate2ns: 60,
    note: 'Published medians. The two-qubit error is Rigetti’s November 2026 figure (99.5%). Everything else is from the April 2026 specification sheet, including a 4.5% readout error when all qubits are read at once. The one-qubit error is for gates run alone: the sheet gives 0.4% when all run together. An independent study recorded larger gate errors in July 2026, 0.26% for one-qubit and 1.3% for two-qubit gates, and only groups of up to four qubits passed its entanglement test.',
  },
  sources: [
    { title: 'Third-quarter 2026 results (Form 8-K, exhibit 99.1)', publisher: 'Rigetti Computing, via the SEC', date: 'November 2026', url: 'https://www.sec.gov/Archives/edgar/data/0001838359/000110465926125152/rgti-ex99d1.htm' },
    { title: 'Amazon Braket launches Rigetti Cepheus-1-108Q superconducting device', publisher: 'AWS Quantum Technologies Blog', date: 'June 2026', url: 'https://aws.amazon.com/blogs/quantum-computing/amazon-braket-launches-rigetti-cepheus-1-108q-superconducting-device/' },
    { title: 'What we build: technology stack and processor history', publisher: 'Rigetti Computing', date: 'read December 2026', url: 'https://www.rigetti.com/what-we-build' },
    { title: 'Modular superconducting qubit architecture with a multi-chip tunable coupler', publisher: 'Physical Review Applied 21, 054063 (free copy on arXiv)', date: '2024', url: 'https://arxiv.org/abs/2308.09240' },
    { title: 'Entanglement across separate silicon dies in a modular superconducting qubit device', publisher: 'npj Quantum Information 7, 142 (free copy on arXiv)', date: '2021', url: 'https://arxiv.org/abs/2102.13293' },
    { title: 'Alternating bias assisted annealing of amorphous oxide tunnel junctions', publisher: 'Communications Materials 5, 150 (free copy on arXiv)', date: '2024', url: 'https://arxiv.org/abs/2401.07415' },
    { title: 'Scaling alternating-bias-assisted annealing for precision transmon frequency targeting', publisher: 'arXiv preprint', date: 'December 2026', url: 'https://arxiv.org/abs/2608.27789' },
    { title: 'Demonstrating real-time and low-latency quantum error correction with superconducting qubits', publisher: 'arXiv preprint', date: '2024', url: 'https://arxiv.org/abs/2410.05202' },
    { title: 'pyQuil documentation: getting started', publisher: 'Rigetti Computing', date: 'version 4', url: 'https://pyquil-docs.rigetti.com/en/v4/getting_started.html' },
    { title: 'Rigetti announces general availability of 108-qubit system', publisher: 'The Quantum Insider', date: 'April 2026', url: 'https://thequantuminsider.com/2026/04/08/rigetti-108-qubit-system-availability/' },
    { title: 'How far can you do nothing on a quantum computer?', publisher: 'arXiv preprint', date: '2026', url: 'https://arxiv.org/abs/2608.21904' },
    { title: 'Cepheus-1-108Q specification sheet', publisher: 'Rigetti Computing', date: 'April 2026', url: 'https://qcs.rigetti.com/static/pdf/108Q%20Spec%20Sheet%20-%20April%202026.pdf' },
    { title: 'Cross-platform benchmarking of GHZ-state generation in quantum processors via cloud services (preprint, Table 1)', publisher: 'arXiv', date: 'November 2026', url: 'https://arxiv.org/abs/2611.14114' },
    { title: 'List of quantum computing providers on Azure Quantum', publisher: 'Microsoft Learn', date: 'April 2026', url: 'https://learn.microsoft.com/en-us/azure/quantum/qc-target-list' },
  ],
};
