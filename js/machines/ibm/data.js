// Words for the IBM page. Every number comes from a source in the list at the bottom, checked in December 2026.
const S = {
  r2: 0, ghz: 1, qdc: 2, starling: 3, modular: 4, links: 5, fab: 6, packaging: 7, kide: 8, chicago: 9, systemTwo: 10,
  coupler: 11, utility: 12, tindall: 13, code: 14, rcs: 15, kookaburra: 16, sampler: 17, plans: 18, processors: 19,
};

export default {
  tagline: 'A room-sized refrigerator, built to hold more than one quantum chip.',
  intro: 'IBM’s System Two is a modular quantum computer: one shared cold space, racks of control electronics and swappable processors. The newest run Nighthawk r2, a chip with 120 programmable qubits that went online in 2026.',
  facts: [
    { value: '120', label: 'programmable qubits on Nighthawk r2, joined by 218 couplers', source: S.r2 },
    { value: '99.8%', label: 'median two-qubit gate fidelity, from the chip’s calibration data in September 2026', source: S.ghz },
    { value: '200 µs', label: 'median time a qubit holds its energy, IBM reports', source: S.r2 },
    { value: '100,000', label: 'circuits a second, IBM reports, about 25 times its Heron chips', source: S.r2 },
  ],
  chapters: [
    {
      id: 'door',
      title: 'The enclosure',
      label: 'Mirrored doors',
      body: 'Behind the doors sit a refrigerator with room for several processors and the electronics that steer them. The first System Two started with three Heron chips. The one unveiled in Chicago in November 2026 runs Nighthawk.',
    },
    {
      id: 'racks',
      title: 'The control racks',
      label: 'Control electronics',
      body: 'A qubit is steered by microwave pulses, and a coupler by short pulses of current. These racks make the pulses, listen for the replies and keep everything in time, at ordinary room temperature.',
    },
    {
      id: 'vessel',
      title: 'The cryostat',
      label: 'Hexagonal vacuum chamber',
      body: 'IBM took delivery of the first Kide cryostat from Bluefors in 2023. It is a six-sided vacuum chamber with doors, so one person can reach the hardware. Three cooling units work together. Some inner details here are simplified.',
      specs: [['Weight', '5.7 tons'], ['Cooling units', '3'], ['Can hold', 'up to 500 kg']],
    },
    {
      id: 'flex',
      title: 'The flat cables',
      label: 'Flexible wiring',
      body: 'Round cables would take up too much room, so signals run down flat, flexible strips. Each strip is clamped to every gold plate on the way, which stops heat before it reaches the chip.',
      specs: [['Printed line for one Nighthawk r2', 'about 1.4 km']],
    },
    {
      id: 'processor',
      title: 'Nighthawk r2',
      label: 'Processor package',
      body: 'The processor hangs at the coldest point, sealed under a metal lid. Each programmable qubit has its own reset element, a switchable drain that empties it between runs. That is why the chip can repeat so quickly.',
      specs: [['Qubits', '120'], ['Couplers', '218'], ['Reset elements', '120']],
    },
    {
      id: 'chip',
      title: 'Under the lid',
      label: 'Qubit chip',
      body: 'The chip is turned to face you, and each small square is a qubit. Couplers join it to its neighbours in a square grid, so most qubits can work directly with four others. On IBM’s Heron chips it is two or three.',
      specs: [['Grid', 'square'], ['Two-qubit gate', '68 ns']],
    },
    {
      id: 'future',
      title: 'The road to Starling',
      label: 'Links between two chips',
      body: 'Loon, a test chip, tries out the long links that error correction needs. New rectangular cryostats join side by side. Kookaburra was due in 2026 but is missing from IBM’s November update. Starling, meant to correct its own errors, is planned for 2029.',
    },
  ],
  made: {
    title: 'How the chip is made',
    steps: [
      { title: 'Start with a wide wafer', body: 'Nighthawk begins as a polished silicon disc 300 mm across, the size used for mainstream computer chips. It is processed at the Albany NanoTech Complex in New York.' },
      { title: 'Print the circuit', body: 'A thin film of superconducting metal covers the wafer. Light carries the pattern on to it, one chip at a time, and the metal that isn’t needed is etched away.' },
      { title: 'Make the junctions', body: 'Each qubit needs a Josephson junction: two strips of superconductor that cross, with a very thin insulating barrier between them. This is what makes it a qubit and not a plain circuit.' },
      { title: 'Wire a second chip', body: 'A separate chip carries the signals. Three layers of metal run sideways, and vias, which are tiny upright connections, take each signal up or down between them.' },
      { title: 'Join the two', body: 'The qubit chip is turned over and pressed on to a bed of superconducting bumps. Signals can now reach a qubit in the middle of the chip from below.' },
      { title: 'Package and test', body: 'The stack goes on a carrier under a metal lid. Then it is cooled in a refrigerator, because a qubit only shows whether it works when it is cold.' },
    ],
  },
  how: {
    title: 'How it computes',
    steps: [
      { title: 'Empty the qubits', body: 'A coupler opens to a cold reservoir and any energy drains away, leaving each qubit in |0⟩. Left alone this takes about 200 µs. With the drain open, about 25 ns.' },
      { title: 'Turn them', body: 'A 40-nanosecond microwave pulse, tuned to one qubit’s fixed frequency, turns its state. Here both arrows swing from |0⟩ to halfway between |0⟩ and |1⟩.' },
      { title: 'Link them', body: 'The coupler in the middle is normally off. A 68-nanosecond pulse switches it on and the pair picks up a shared phase. Each arrow shrinks because the information now sits in both.' },
      { title: 'Read them', body: 'After one more turn, a tone bounces off a resonator beside each qubit. The echo depends on the state, so every run lands in one of two clouds. The two answers match.' },
    ],
  },
  software: {
    title: 'From Python to pulses',
    body: 'You write a circuit in Qiskit, IBM’s open-source toolkit. Software then fits it to the real chip, runs it thousands of times and hands back counts or averages.',
    stack: [
      { name: 'Your program', what: 'A circuit written in Qiskit, or a ready-made workflow from IBM Quantum Functions.' },
      { name: 'Transpiler', what: 'Places your qubits on the grid and rewrites every gate as CZ, RZ, SX and X, the ones the chip can do.' },
      { name: 'Runtime primitives', what: 'Sampler returns measured bits. Estimator returns averages and can reduce the effect of errors.' },
      { name: 'Control electronics', what: 'Turns gates into timed microwave and current pulses, and digitises the replies.' },
      { name: 'Nighthawk or Heron', what: 'Transmon qubits with tunable couplers, kept about a hundredth of a degree above absolute zero.' },
    ],
    code: {
      file: 'bell.py',
      source: `from qiskit import QuantumCircuit
from qiskit.transpiler import generate_preset_pass_manager
from qiskit_ibm_runtime import QiskitRuntimeService
from qiskit_ibm_runtime.executor_sampler import Sampler

bell = QuantumCircuit(2)
bell.h(0)
bell.cx(0, 1)
bell.measure_all()

service = QiskitRuntimeService()
backend = service.least_busy(operational=True, simulator=False)

# Fit the circuit to this chip's grid and native gates
pm = generate_preset_pass_manager(
    backend=backend, optimization_level=3,
)
isa_circuit = pm.run(bell)

job = Sampler(mode=backend).run([isa_circuit], shots=1000)
print(job.result()[0].data.meas.get_counts())`,
    },
    access: 'Anyone can open a free account and use up to ten minutes of quantum time every 28 days. Paid plans charge by use, in advance or by contract.',
  },
  reality: {
    proven: [
      { text: 'In 2023 a 127-qubit IBM chip simulated a small magnet with useful accuracy after its errors were compensated for. The work was published in Nature.', source: S.utility },
      { text: 'In 2024 IBM published a peer-reviewed design that protects 12 logical qubits with 288 physical ones. The usual method would need nearly 3,000.', source: S.code },
      { text: 'In 2026 IBM joined two Nighthawk chips with four 80-centimetre cables. It reports moving qubit states across with 99% average fidelity.', source: S.links },
      { text: 'IBM reports accurate averages from Nighthawk r2 circuits with more than 7,500 gates, using error mitigation.', source: S.r2 },
    ],
    open: [
      { text: 'Ordinary computers caught up with the 2023 result. A peer-reviewed simulation matched it more precisely than the chip did.', source: S.tindall },
      { text: 'A 2026 preprint says Nighthawk r2 drew random samples no supercomputer could. It isn’t peer reviewed yet, and the task has no direct use.', source: S.rcs },
      { text: 'Loon’s median gate error is near 0.3%. IBM says Starling needs errors in the low 0.01% range and qubits that last for milliseconds.', source: S.starling },
      { text: 'Kookaburra was to be the first module to store and process protected qubits, in 2026. IBM’s November updates don’t say what happened to it.', source: S.kookaburra },
    ],
  },
  emulator: {
    qubits: 120,
    topology: 'square',
    p1: 0.00022,
    p2: 0.00203,
    readout: 0.0073,
    gate1ns: 40,
    gate2ns: 68,
    note: 'Median errors from the calibration data of ibm_phoenix (Nighthawk r2) on 3 September 2026, as recorded in a benchmarking study.',
  },
  sources: [
    { title: 'IBM Quantum Nighthawk r2: more circuits, faster', publisher: 'IBM Quantum blog', date: '31 August 2026', url: 'https://www.ibm.com/quantum/blog/nighthawk-r2' },
    { title: 'Cross-platform benchmarking of GHZ-state generation in quantum processors via cloud services (preprint, Table 1)', publisher: 'arXiv', date: 'November 2026', url: 'https://arxiv.org/abs/2611.14114' },
    { title: 'The year of advantage, and what comes next', publisher: 'IBM Quantum blog', date: '11 November 2026', url: 'https://www.ibm.com/quantum/blog/qdc-2026' },
    { title: 'Tracking progress on the path to IBM Quantum Starling', publisher: 'IBM Quantum blog', date: 'November 2026', url: 'https://www.ibm.com/quantum/blog/path-to-ibm-quantum-starling' },
    { title: 'IBM connects its first modular cryogenic systems', publisher: 'IBM Newsroom', date: '19 August 2026', url: 'https://newsroom.ibm.com/2026-08-19-ibm-connects-its-first-modular-cryogenic-systems-in-milestone-toward-fault-tolerant-quantum-computing' },
    { title: 'Modular quantum computing takes shape with l-couplers', publisher: 'IBM Quantum blog', date: '27 October 2026', url: 'https://www.ibm.com/quantum/blog/connecting-quantum-processors-with-l-couplers' },
    { title: 'Building quantum computers with advanced semiconductor fab', publisher: 'IBM Quantum blog', date: '12 November 2025', url: 'https://www.ibm.com/quantum/blog/300mm-fab' },
    { title: 'Eagle’s quantum performance progress (chip packaging explained)', publisher: 'IBM Quantum blog', date: '23 March 2022', url: 'https://www.ibm.com/quantum/blog/eagle-quantum-processor-performance' },
    { title: 'KIDE cryogenic platform: from design to delivery', publisher: 'Bluefors', date: '2023', url: 'https://bluefors.com/stories/kide-cryogenic-platform-from-design-to-delivery/' },
    { title: 'IBM’s most advanced quantum computer unveiled at UChicago’s Hyde Park Labs', publisher: 'University of Chicago News', date: '6 November 2026', url: 'https://news.uchicago.edu/story/ibms-most-advanced-quantum-computer-unveiled-uchicagos-hyde-park-labs' },
    { title: 'IBM debuts Heron and IBM Quantum System Two', publisher: 'IBM Newsroom', date: '4 December 2023', url: 'https://newsroom.ibm.com/2023-12-04-IBM-Debuts-Next-Generation-Quantum-Processor-IBM-Quantum-System-Two,-Extends-Roadmap-to-Advance-Era-of-Quantum-Utility' },
    { title: 'Tunable coupling architecture for fixed-frequency transmons', publisher: 'arXiv, IBM Quantum', date: '2021', url: 'https://arxiv.org/abs/2101.07746' },
    { title: 'New IBM, UC Berkeley paper shows path toward useful quantum', publisher: 'IBM Quantum blog, on the Nature paper', date: '14 June 2023', url: 'https://www.ibm.com/quantum/blog/utility-toward-useful-quantum' },
    { title: 'Efficient tensor network simulation of IBM’s Eagle kicked Ising experiment', publisher: 'PRX Quantum 5, 010308 (arXiv copy)', date: '2024', url: 'https://arxiv.org/abs/2306.14887' },
    { title: 'Landmark IBM error correction paper on Nature cover', publisher: 'IBM Quantum blog', date: '27 March 2024', url: 'https://www.ibm.com/quantum/blog/nature-qldpc-error-correction' },
    { title: 'Quantum computational advantage in random-circuit sampling on IBM superconducting quantum computers (preprint)', publisher: 'arXiv, BlueQubit', date: 'November 2026', url: 'https://arxiv.org/abs/2609.28657' },
    { title: 'IBM Quantum roadmap 2026: where is Kookaburra?', publisher: 'PostQuantum', date: 'November 2026', url: 'https://postquantum.com/engineering-news/ibm-quantum-roadmap-kookaburra/' },
    { title: 'Sampler quickstart', publisher: 'IBM Quantum documentation', date: '2026', url: 'https://quantum.cloud.ibm.com/docs/en/guides/get-started-with-sampler' },
    { title: 'Plans overview', publisher: 'IBM Quantum documentation', date: '2026', url: 'https://quantum.cloud.ibm.com/docs/guides/plans-overview' },
    { title: 'Processor types', publisher: 'IBM Quantum documentation', date: '2026', url: 'https://quantum.cloud.ibm.com/docs/en/guides/processor-types' },
  ],
};
