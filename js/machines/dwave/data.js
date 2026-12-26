// D-Wave Advantage2. Researched December 2026; every number below is in the listed sources.
export default {
  tagline: 'It does not run gates. It lets a problem settle into its answer.',
  intro: 'Advantage2 is a quantum annealer. You describe a problem as pushes and pulls between more than 4,400 qubits, then let them settle towards the lowest energy they can find. Customers have used it over the cloud since May 2025.',
  facts: [
    { value: '4,400+', label: 'superconducting qubits, each one a loop', source: 0 },
    { value: '20', label: 'other qubits that each qubit connects to', source: 0 },
    { value: '20 mK', label: 'measured qubit temperature, just above absolute zero', source: 2 },
    { value: '12.5 kW', label: 'average electrical power for the whole machine', source: 1 },
  ],
  chapters: [
    {
      id: 'room',
      title: 'A computer you could walk into',
      label: 'Service door',
      part: 'door',
      body: 'Advantage2 lives inside its own dark metal room. The glowing panel is a door. Almost everything in here exists to keep one small chip cold, quiet and shielded. The lower cabinets hold the controls and part of the cooling system.',
      specs: [['Length, width, height', '3.5 × 2.1 × 3.0 m'], ['Mass', '3,900 kg']],
    },
    {
      id: 'cryostat',
      title: 'The cold column',
      label: 'Cryostat',
      body: 'With the walls away you see the refrigerator, with its electronics alongside. Helium circulates through the pipes above, and each stage below is colder than the last. At the foot, the processor runs at about a fiftieth of a degree above absolute zero.',
      specs: [['Qubit temperature', '20 ± 1 mK']],
    },
    {
      id: 'shields',
      title: 'Keeping the Earth out',
      label: 'Nested magnetic shields',
      body: 'Each qubit is a loop that responds to magnetism, so even the Earth’s field would swamp it. D-Wave’s patents describe cylinders nested inside one another. The outer ones steer magnetic fields around the chip. An inner superconducting layer blocks what is left.',
      specs: [['Field described in the patent', 'Nanoteslas']],
    },
    {
      id: 'board',
      title: 'A chip set like a jewel',
      label: 'Sample holder',
      body: 'The processor sits turned on its corner in the middle of a gold-coloured plate. Rings of connectors surround it, and looms of fine copper wire carry the settings for every qubit and coupler. This whole piece hangs inside the shields.',
    },
    {
      id: 'weave',
      title: 'Loops, woven like cloth',
      label: 'One qubit and its neighbours',
      body: 'Each qubit is a long, thin loop. Half run one way and half cross them. The gold loop crosses sixteen others and links to four more alongside, all in green. D-Wave calls the pattern Zephyr. This is a small patch of it.',
      specs: [['Couplers on one system', '40,938']],
    },
    {
      id: 'gate',
      title: 'A second machine, with gates',
      label: '17-qubit gate-model processor',
      body: 'In January 2026 D-Wave bought Quantum Circuits, which builds a different machine that does run gates. It stores each qubit as one photon shared by two cavities. If the photon is lost, the machine can tell. D-Wave says its first 17-qubit system now runs.',
      specs: [['First sale', '$15 million, December 2026']],
    },
  ],
  made: {
    title: 'How a woven chip is made',
    steps: [
      { title: 'Stack a sandwich', body: 'SkyWater makes D-Wave’s processors at its Minnesota factory. D-Wave’s patents describe the start: niobium, then aluminium left to oxidise into an insulating skin, then niobium again.' },
      { title: 'Carve the junctions', body: 'Etching removes most of the top layer and leaves small posts. Each post is a Josephson junction, a gap so thin that pairs of electrons tunnel across it.' },
      { title: 'Fill, then polish flat', body: 'Glass-like silicon dioxide fills the space between the posts. A spinning pad polishes everything flat, because the next layer needs a level floor.' },
      { title: 'Weave the wiring', body: 'More niobium goes down, is cut into wires, buried and polished, over and over. Some loops run one way and some run across them, and a coupler joins each crossing.' },
      { title: 'Set the chip in its plate', body: 'The finished chip is turned on its corner and fixed in the centre of the sample holder. Rows of fine wires join its edges to the circuit board.' },
      { title: 'Plug in and close up', body: 'Copper looms plug in all round. Then the shields slide up over the plate, one inside the next, and the refrigerator starts its long cool-down.' },
    ],
  },
  how: {
    title: 'How annealing finds an answer',
    steps: [
      { title: 'Two currents in one loop', body: 'Current circles the loop with no resistance. Clockwise means 0 and anticlockwise means 1. A quantum loop can hold both directions at once, which is where every qubit starts.' },
      { title: 'One valley becomes two', body: 'Picture the loop’s energy as a landscape. At first there is a single valley. The machine slowly raises a hill in the middle, leaving one valley for 0 and one for 1.' },
      { title: 'Tilt it, and tunnel', body: 'Your problem tilts the ground, so one valley lies lower. The qubit does not have to climb the hill. It can tunnel straight through to the lower side.' },
      { title: 'Let the whole weave settle', body: 'Couplers tie each loop to its neighbours, some wanting to match and some to differ. As the quantum blur fades, the group settles on a pattern that suits most.' },
      { title: 'Read every loop', body: 'Now each current runs one way only, and detectors read them all as 0s and 1s. One run takes microseconds, so the machine repeats it many times and keeps the best.' },
    ],
  },
  software: {
    title: 'Describe the problem, not the steps',
    body: 'There is no list of gates to write. In Ocean, D-Wave’s open-source Python kit, you say which choices attract or repel each other, and the machine looks for the best arrangement.',
    stack: [
      { name: 'Your problem', what: 'Schedules, routes, layouts or a magnetic material' },
      { name: 'Ocean SDK', what: 'Turns it into an energy score for every possible answer' },
      { name: 'Hybrid solvers', what: 'Share large problems, up to two million variables, between ordinary computers and the quantum chip' },
      { name: 'Embedding', what: 'Fits your variables onto real qubits, chaining several together when one has too few links' },
      { name: 'Leap', what: 'D-Wave’s cloud service, which queues and runs the job' },
      { name: 'Advantage2', what: 'More than 4,400 qubits, annealing together' },
    ],
    code: {
      file: 'seating.py',
      source: `import dimod
from dwave.system import DWaveSampler, EmbeddingComposite

# Each pair would rather not share a table.
rivals = [("Ana", "Ben"), ("Ben", "Cy"), ("Cy", "Dee"),
          ("Dee", "Ana"), ("Ana", "Cy")]

# +1 and -1 are the two tables. A positive coupling
# means the energy is lower when the pair is apart.
J = {pair: 1.0 for pair in rivals}
bqm = dimod.BinaryQuadraticModel.from_ising({}, J)

qpu = DWaveSampler(solver=dict(topology__type="zephyr"))
sampler = EmbeddingComposite(qpu)
answers = sampler.sample(bqm, num_reads=1000)

print(answers.first.sample)  # best seating found
print(answers.first.energy)  # -3.0: one clash is unavoidable`,
    },
    access: 'Through D-Wave’s Leap cloud, which it offers in 42 countries. Advantage2 is also sold for use on site. Italy’s first was delivered to Como in 2026.',
  },
  reality: {
    proven: [
      { text: 'In Science in 2025, D-Wave’s team showed that annealers follow the equations of quantum mechanics closely when simulating magnetic materials.', source: 5 },
      { text: 'A university-led study in Physical Review Letters found that an earlier D-Wave annealer, with added error suppression, scaled better than a leading classical method on one family of problems, when near-best answers were enough.', source: 7 },
      { text: 'D-Wave’s other design, the dual-rail qubit, ran a two-qubit gate in about 500 ns and flagged most of its own errors. It was published in Nature in 2026.', source: 9 },
      { text: 'D-Wave reports that its hybrid technology is in daily use, for example in network planning at the mobile operator NTT DOCOMO. This is the company’s own account.', source: 4 },
    ],
    open: [
      { text: 'Is the 2025 result out of reach for ordinary computers? In 2026, also in Science, another team simulated the same kind of dynamics accurately on ordinary computers.', source: 6 },
      { text: 'There is no proof that annealing beats the best classical software on everyday planning problems. Known advantages are narrow.', source: 7 },
      { text: 'An annealer cannot run every quantum algorithm. That needs gates, and D-Wave’s gate machine has only 17 qubits so far.', source: 10 },
      { text: 'D-Wave’s plan calls for ten error-corrected qubits by 2030 and a hundred by 2032. Those are goals, not products.', source: 15 },
    ],
  },
  emulator: {
    qubits: 4400,
    topology: 'zephyr',
    p1: 0.001,
    p2: 0.001,
    readout: 0.001,
    gate1ns: 50,
    gate2ns: 500,
    note: 'Advantage2 is an annealer and cannot run gate circuits. This profile borrows D-Wave’s dual-rail gate design instead: about 99.9% for two-qubit gates in 500 ns, not counting the lost photons it flags, about 0.5% per gate. Readout is the annealer’s published limit. The one-qubit gate error and 50 ns time are our assumptions.',
  },
  sources: [
    { title: 'Advantage2 quantum computer data sheet', publisher: 'D-Wave', date: 'May 2025', url: 'https://go.dwavequantum.com/rs/100-UBX-183/images/d-wave-advantage2-data-sheet-final.pdf?version=0' },
    { title: 'Energy-efficient quantum technology for advanced computing (size, mass and power)', publisher: 'D-Wave', date: '2025', url: 'https://www.dwavequantum.com/media/ij1dx3ev/advanced-computing_data-sheet.pdf' },
    { title: 'QPU-specific properties: Advantage2_system1', publisher: 'D-Wave documentation', date: 'read December 2026', url: 'https://docs.dwavequantum.com/en/latest/quantum_research/solver_properties_specific.html' },
    { title: 'Quantum annealing: an introduction', publisher: 'D-Wave documentation', date: 'read December 2026', url: 'https://docs.dwavequantum.com/en/latest/quantum_research/quantum_annealing_intro.html' },
    { title: 'D-Wave reports third quarter 2026 results', publisher: 'Business Wire', date: 'November 2026', url: 'https://www.financialcontent.com/article/bizwire-2026-11-10-d-wave-reports-third-quarter-2026-results' },
    { title: 'Beyond-classical computation in quantum simulation', publisher: 'Science 388, 199 (free copy on arXiv)', date: '2025', url: 'https://arxiv.org/abs/2403.00910' },
    { title: 'Dynamics of disordered quantum systems with two- and three-dimensional tensor networks', publisher: 'Science 392, 868 (free copy on arXiv)', date: '2026', url: 'https://arxiv.org/abs/2503.05693' },
    { title: 'Scaling advantage in approximate optimization with quantum annealing', publisher: 'Physical Review Letters 134, 160601 (free copy on arXiv)', date: '2025', url: 'https://arxiv.org/abs/2401.07184' },
    { title: 'Zephyr topology of D-Wave quantum processors', publisher: 'D-Wave technical report', date: '2021', url: 'https://www.dwavequantum.com/media/2uznec4s/14-1056a-a_zephyr_topology_of_d-wave_quantum_processors.pdf' },
    { title: 'An entangling gate for dual-rail erasure qubits', publisher: 'Nature, listed by D-Wave', date: 'August 2026', url: 'https://www.dwavequantum.com/resources/publication/an-entangling-gate-for-dual-rail-erasure-qubits/' },
    { title: 'QuantumCT purchases a D-Wave gate-model quantum computer for $15M', publisher: 'The Quantum Insider', date: 'December 2026', url: 'https://thequantuminsider.com/2026/12/16/quantumct-buys-dwave-gate-model-quantum-computer-15-million/' },
    { title: 'Systems and methods for magnetic shielding for a superconducting computing system (US 11,064,637)', publisher: 'D-Wave patent', date: '2021', url: 'https://patents.google.com/patent/US11064637B2/en' },
    { title: 'Quantum processors: junction and wiring fabrication (US 11,856,871)', publisher: 'D-Wave patent', date: '2023', url: 'https://patents.google.com/patent/US11856871' },
    { title: 'SkyWater and D-Wave sign multi-year quantum manufacturing agreement', publisher: 'The Quantum Insider', date: 'October 2026', url: 'https://thequantuminsider.com/2026/10/13/skywater-d-wave-manufacturing-agreement/' },
    { title: 'Annealing quantum computing: Advantage2 system diagram', publisher: 'D-Wave', date: 'read December 2026', url: 'https://www.dwavequantum.com/solutions-and-products/systems/annealing-quantum-computing/' },
    { title: 'Gate-model quantum computing: roadmap', publisher: 'D-Wave', date: 'read December 2026', url: 'https://www.dwavequantum.com/solutions-and-products/systems/gate-model-quantum-computing/' },
  ],
};
