// Words for the IQM page. Every number comes from a source in the list at the bottom, checked in December 2026.
const S = {
  radiance: 0, paper: 1, ghz: 2, euro: 3, halocene: 4, upgrade: 5, vtt: 6, device: 7, fidelity: 8, tile: 9, resonance: 10, client: 11, pulse: 12, aws: 13, lumi: 14, tilePaper: 15,
};

export default {
  tagline: 'A full quantum computer in a row of cabinets, built to stand beside supercomputers.',
  intro: 'Radiance is the machine that IQM, a company from Espoo in Finland, delivers to computing centres. It comes with 20, 54 or 150 superconducting qubits. An IQM system with 54 qubits works beside a supercomputer near Munich.',
  facts: [
    { value: '54', label: 'qubits in the IQM machine opened near Munich in February 2026', source: S.euro },
    { value: '99.6%', label: 'median two-qubit gate fidelity on IQM Emerald, from its calibration data in July 2026', source: S.ghz },
    { value: '5.3 m', label: 'length of a complete Radiance system, cabinets included', source: S.radiance },
    { value: '10', label: 'links with supercomputers since 2021, by IQM’s own count', source: S.upgrade },
  ],
  chapters: [
    {
      id: 'row', part: 'portal',
      title: 'The cabinets',
      label: 'White panels, blue light',
      body: 'Cooling, electronics, power and water all stand in one row. IQM shaped it like the rows of racks that computing centres already use, so it can stand among them.',
      specs: [['Floor space', '1.3 × 5.3 m'], ['Ceiling needed', '2.9 m'], ['Power', 'about 26 kW']],
    },
    {
      id: 'can',
      title: 'The cryostat',
      label: 'Vacuum can',
      body: 'The brushed metal can hides a dilution refrigerator from Bluefors. The air inside is pumped out so that little heat leaks in, and helium does the cooling. Magnetic shields around the chip keep out fields that would disturb the qubits.',
    },
    {
      id: 'cold', part: 'k4',
      title: 'Inside the cold',
      label: 'Control lines',
      body: 'Each round plate is colder than the one above. Thin cables bring signals down, and small blocks along the way weaken them so that heat and noise stay behind. The layout here is simplified.',
      specs: [['Lines for a 20-qubit chip', '76']],
    },
    {
      id: 'case',
      title: 'The gold case',
      label: 'Chip package',
      body: 'The chip sits in a diamond-shaped window in the middle of a round case. The case is pure copper, which carries heat away well, with gold plating that isn’t magnetic. A lid closes over the top.',
    },
    {
      id: 'chip',
      title: 'Crystal 54',
      label: 'Qubit chip',
      body: 'Every pale disc is a qubit and every green link is a coupler that joins two of them. The grid is turned 45 degrees to the edge, which leaves room for more error checks. The chip is shown face up, with colours added.',
      specs: [['Qubits', '54'], ['Couplers', '90'], ['Two-qubit gate', '20 to 40 ns']],
    },
    {
      id: 'racks', part: 'cards',
      title: 'Control electronics',
      label: 'Pulse electronics',
      body: 'IQM builds its own control system. Cards slide into standard PXIe frames. Some make microwave pulses, some make pulses of current, and some read up to ten qubits at once. A battery supply keeps the power steady.',
    },
    {
      id: 'centre',
      title: 'Next to a supercomputer',
      label: 'Supercomputer racks',
      body: 'The Leibniz Supercomputing Centre has linked four IQM machines to its systems. IQM’s newer line, Halocene, has 150 qubits and is made for work on error correction. One is due at Finland’s CSC, home of the LUMI supercomputer, in 2027.',
    },
  ],
  made: {
    title: 'How the chip is made',
    steps: [
      { title: 'Coat the silicon', body: 'In a recipe IQM’s team published in 2023, a six-inch disc of pure silicon is covered with niobium. The metal is 200 nanometres thick and superconducts when cold.' },
      { title: 'Etch the circuit', body: 'Light prints the pattern in a protective coating. A reactive gas removes the bare niobium and leaves the qubits, couplers and wires.' },
      { title: 'Lay down the junctions', body: 'Aluminium vapour lands from one angle, picks up a very thin layer of oxide, then lands again from another. Each layer is 20 nanometres thick. Where they cross is a junction.' },
      { title: 'Build tiny bridges', body: 'Aluminium arches 800 nanometres thick hop over the wires and join the metal on both sides. They stop unwanted signals from running along the gaps.' },
      { title: 'Join two chips', body: 'On IQM’s larger processors the qubit chip is turned over and bonded to a second chip, which routes the signals. The joints superconduct too.' },
      { title: 'Close the case', body: 'The pair goes into its gold-plated case and the lid goes on. The case is then fixed to the coldest plate of the refrigerator.' },
    ],
  },
  how: {
    title: 'How it computes',
    steps: [
      { title: 'Tune each qubit', body: 'The ladders show how much energy each qubit can hold. A small current beside the qubit moves the rungs, much as a peg tunes a guitar string.' },
      { title: 'Lift them to |1⟩', body: 'A microwave pulse of up to 40 nanoseconds, at a qubit’s own frequency, moves it from |0⟩ to |1⟩. Stop halfway and it would be in both.' },
      { title: 'Open the coupler', body: 'A pulse switches on the green link and another lines up the rungs. The energy of the right qubit moves across, so the left one climbs to its third rung.' },
      { title: 'Bring it back', body: 'The energy returns and the pair looks unchanged, but its arrow now points the other way. This happens only if both were |1⟩. It is the two-qubit gate, called CZ.' },
      { title: 'Read several at once', body: 'Seven qubits share one line. Each has a resonator with its own pitch, and the pitch shifts with the qubit’s state. One pulse carrying many tones reads them all.' },
    ],
  },
  software: {
    title: 'From circuit to pulse',
    body: 'IQM doesn’t ask you to learn a new language. You can write in Qiskit, Cirq, Qrisp or CUDA-Quantum, and drop down to single pulses if you want more control.',
    stack: [
      { name: 'Your program', what: 'A circuit in Qiskit, Cirq, Qrisp or CUDA-Quantum.' },
      { name: 'IQM client', what: 'Fits the circuit to the chip and rewrites it in its two native gates, PRX and CZ.' },
      { name: 'Pulse access', what: 'Lets you change the shape and timing of the pulses. It began as a separate tool called Pulla.' },
      { name: 'Station control', what: 'Runs the jobs on the electronics and keeps the calibration, the settings that make each gate accurate.' },
      { name: 'Radiance', what: 'The cards, the refrigerator and the chip.' },
    ],
    code: {
      file: 'bell.py',
      source: `from iqm.qiskit_iqm import IQMProvider
from qiskit import QuantumCircuit, transpile

bell = QuantumCircuit(2)
bell.h(0)
bell.cx(0, 1)
bell.measure_all()

# Reads your key from the IQM_TOKEN environment variable
provider = IQMProvider(
    "https://resonance.iqm.tech",
    quantum_computer="garnet",
)
backend = provider.get_backend()

# Fit the circuit to the chip's grid and native gates
circuit = transpile(bell, backend=backend)

job = backend.run(circuit, shots=1000)
print(job.result().get_counts())`,
    },
    access: 'IQM Resonance, its cloud service, is free to join. Emerald and Garnet, two of its chips, are also on Amazon Braket. Radiance itself is sold to be installed on site.',
  },
  reality: {
    proven: [
      { text: 'Researchers in Spain tested IQM Emerald over the cloud in July 2026. The largest group that passed their entanglement test was 20 of its 54 qubits. IQM has since reported linking all 54, after correcting for readout errors.', source: S.ghz },
      { text: 'A 54-qubit system has been open to European researchers in Munich since February 2026, linked to the SuperMUC-NG supercomputer.', source: S.euro },
      { text: 'IQM’s coupler design was published in a peer-reviewed journal in 2023, with a gate fidelity of 99.81% on a test chip.', source: S.device },
    ],
    open: [
      { text: 'Calibration data from July 2026 says Emerald’s qubits hold a delicate state for about 16 microseconds, a median. That is roughly a ninth of the figure for IBM’s newest chip.', source: S.ghz },
      { text: 'A two-qubit fidelity of 99.93% has been reported, but on a two-qubit test device and in a preprint. IQM lists 99.85% for the best pair on a 54-qubit Radiance.', source: S.fidelity },
      { text: 'In June 2026 IQM said a new error-correcting code could cut errors up to 1,000 times. Its paper was revised in October to say 100 times. Both come from simulations, not a chip.', source: S.tilePaper },
      { text: 'Halocene is planned to protect up to five logical qubits. IQM hasn’t yet shown one that beats its best physical qubits, as far as we found.', source: S.halocene },
    ],
  },
  emulator: {
    qubits: 54,
    topology: 'square',
    p1: 0.00034,
    p2: 0.00418,
    readout: 0.0124,
    gate1ns: 40,
    gate2ns: 60,
    note: 'Median errors from the calibration data of IQM Emerald on 14 July 2026, as recorded in a benchmarking study. Gate times are the upper limits IQM lists as typical for Radiance. Its 2024 paper gives 20 to 40 ns for a two-qubit gate.',
  },
  sources: [
    { title: 'IQM Radiance', publisher: 'IQM', date: '2026', url: 'https://iqm.tech/products/iqm-radiance/' },
    { title: 'Technology and performance benchmarks of IQM’s 20-qubit quantum computer', publisher: 'arXiv, IQM', date: '2024', url: 'https://arxiv.org/abs/2408.12433' },
    { title: 'Cross-platform benchmarking of GHZ-state generation in quantum processors via cloud services (preprint, Table 1)', publisher: 'arXiv', date: 'November 2026', url: 'https://arxiv.org/abs/2611.14114' },
    { title: 'Inauguration of Euro-Q-Exa: expanding the European quantum computing infrastructure', publisher: 'EuroHPC Joint Undertaking', date: '12 February 2026', url: 'https://eurohpc-ju.europa.eu/inauguration-euro-q-exa-expanding-european-quantum-computing-infrastructure-2026-02-12_en' },
    { title: 'IQM Halocene', publisher: 'IQM', date: '2026', url: 'https://iqm.tech/products/iqm-halocene/' },
    { title: 'IQM unveils Halocene upgrade program at SC26', publisher: 'IQM press release', date: '17 November 2026', url: 'https://via.tt.se/pressmeddelande/4645998/iqm-unveils-halocene-upgrade-program-at-sc26-creating-a-path-to-over-1000-qubits-while-accelerating-integration-with-ai-based-applications?lang=en' },
    { title: 'VTT Q50', publisher: 'VTT', date: 'December 2026', url: 'https://qx.vtt.fi/docs/devices/q50.html' },
    { title: 'Long-distance transmon coupler with CZ gate fidelity above 99.8%', publisher: 'PRX Quantum 4, 010314 (arXiv copy)', date: '2023', url: 'https://arxiv.org/abs/2208.09460' },
    { title: 'Above 99.9% fidelity single-qubit gates, two-qubit gates, and readout in a single superconducting quantum device (preprint)', publisher: 'arXiv, IQM', date: 'August 2025', url: 'https://arxiv.org/abs/2508.16437' },
    { title: 'IQM achieves milestone in quantum error correction (directional tile codes)', publisher: 'IQM press release', date: '23 June 2026', url: 'https://iqm.tech/?p=19094' },
    { title: 'IQM Resonance', publisher: 'IQM', date: '2026', url: 'https://iqm.tech/products/iqm-resonance/' },
    { title: 'Qiskit on IQM user guide', publisher: 'IQM documentation', date: '2026', url: 'https://docs.iqm.tech/iqm-client/user_guide_qiskit.html' },
    { title: 'Submitting jobs with pulse-level access', publisher: 'VTT documentation', date: 'December 2026', url: 'https://qx.vtt.fi/docs/advanced/submit_pulse_jobs.html' },
    { title: 'Amazon Braket launches new 54-qubit superconducting quantum processor from IQM', publisher: 'AWS Quantum Technologies blog', date: '2025', url: 'https://aws.amazon.com/blogs/quantum-computing/amazon-braket-launches-new-54-qubit-superconducting-quantum-processor-from-iqm' },
    { title: 'IQM plans logical-qubit system for Finland’s LUMI AI Factory', publisher: 'The Quantum Insider', date: 'September 2026', url: 'https://thequantuminsider.com/2026/09/10/iqm-plans-logical-qubit-system-for-finlands-lumi-ai-factory/' },
    { title: 'Nearest-neighbour gates are all you need: high-rate quantum low-density parity-check codes on a planar grid (preprint, version 2)', publisher: 'arXiv, IQM and universities', date: 'October 2026', url: 'https://arxiv.org/abs/2606.19482' },
  ],
};
