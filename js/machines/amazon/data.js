export default {
  tagline: 'A small chip that stores each qubit as two opposite waves.',
  intro: 'Ocelot is a research prototype from the AWS Center for Quantum Computing at Caltech. It keeps one protected qubit alive using five cat qubits and four helpers. You can’t rent it: Amazon Braket customers use other companies’ machines.',
  facts: [
    { value: '5 + 4', label: 'cat qubits that hold the data, plus ordinary qubits that check them', source: 0 },
    { value: '1.65%', label: 'error per round for the full five-cat memory', source: 0 },
    { value: '2.8 µs', label: 'for one round of error checking', source: 0 },
    { value: '> 1 ms', label: 'before a cat holding two photons flips from one wave to the other', source: 0 },
  ],
  chapters: [
    {
      id: 'stack',
      part: 'top',
      title: 'Two chips, face to face',
      label: 'Qubit chip',
      body: 'Ocelot is a sandwich of two silicon chips. Parts that only store go on the lower one. Parts that switch go on the upper one, which sits face down. Each chip can then be made the way that suits it best.',
      specs: [['Upper chip', '16 × 14 mm'], ['Lower chip', '20 × 20 mm']],
    },
    {
      id: 'cats',
      title: 'Five winding tracks',
      label: 'Storage resonator',
      body: 'Each coloured line is a strip of superconducting tantalum where microwave light bounces to and fro. It can hold a wave, or the exact opposite wave, or both at once. That pair is the qubit, named after Schrödinger’s cat.',
      specs: [['Pitch', '5.2 to 5.4 GHz'], ['Average storage time', 'over 60 µs']],
    },
    {
      id: 'buffers',
      title: 'A partner that feeds it in pairs',
      label: 'Buffer filter',
      body: 'Each track has a partner circuit called a buffer. It trades light only two photons at a time. That tops up both waves equally and pulls them back when they drift, so one rarely turns into the other.',
    },
    {
      id: 'ancillas',
      title: 'Four go-betweens',
      label: 'Ancilla transmon',
      body: 'Flip the upper chip and you find four transmon qubits, one between each pair of neighbouring cats. They keep asking whether two neighbours agree, without learning what either one holds. When a cat slips, the go-betweens beside it notice.',
    },
    {
      id: 'package',
      title: 'Stitched to the outside world',
      label: 'Chip carrier',
      body: 'Aluminium wires run from pads on the lower chip’s edge to a circuit board. The board sits in a solid gold-coloured carrier that holds the chip steady and draws heat out of it.',
    },
    {
      id: 'fridge',
      title: 'Into the cold',
      label: 'Dilution refrigerator',
      body: 'The package hangs inside a magnetic shield at the bottom of a refrigerator, at 10 millikelvin. In that cold, tantalum carries current without resistance, and stray heat adds almost no unwanted light to the tracks.',
      specs: [['Amplifiers', '10 mK and 4 K'], ['Chip', '10 mK']],
    },
  ],
  made: {
    title: 'How Ocelot is made',
    steps: [
      { title: 'Build the switching chip first', body: 'Aluminium circuits go onto pure silicon. Tiny overlaps of aluminium, oxide and aluminium form the junctions that let a circuit switch.' },
      { title: 'Measure it warm', body: 'No two junctions come out quite alike. Testing them at room temperature shows what frequency each will have once it is cold.' },
      { title: 'Cut the storage chip to match', body: 'Now the second chip is patterned from a film of tantalum. The length of each winding track sets its pitch, so it is tailored to the junctions just measured.' },
      { title: 'Plant the indium bumps', body: 'Soft metal bumps are added to both chips. Small spacers will stop them being pressed too close, which keeps the gap even.' },
      { title: 'Flip and press', body: 'The switching chip is turned over, lined up and pressed down. The bumps weld together, joining the two chips electrically and mechanically.' },
      { title: 'Stitch the edges', body: 'Aluminium wires link the pads around the edge to a circuit board. The finished stack then goes into its carrier and magnetic shield.' },
    ],
  },
  how: {
    title: 'How a cat qubit works',
    steps: [
      { title: 'Split one wave into two', body: 'This surface maps the light in one track. As photons enter two by two, one mound splits. Blue is a wave, orange its opposite. The ripples between show it is both.' },
      { title: 'Let the wells hold it', body: 'Noise nudges the wave, and the buffer pulls it back. Reaching the opposite side takes a big jump, so this kind of flip gets rarer exponentially as light is added.' },
      { title: 'Turn the map around', body: 'A helper qubit is set to both of its states at once. In one of them the map turns half a circle, so blue becomes orange. In the other it stays put.' },
      { title: 'Ask neighbours to compare', body: 'Losing a photon flips the ripples, not the mounds. Helpers compare each pair of cats, and the two beside the slip both disagree with their last answer.' },
      { title: 'Read, find, repeat', body: 'Each helper is read out in a few hundred nanoseconds. The pattern of disagreements points to the cat that slipped, and the next round begins.' },
    ],
  },
  software: {
    title: 'Braket rents out other machines',
    body: 'Amazon Braket is the AWS service for running quantum programs. It does not offer Ocelot. The same Python code runs on a free simulator on your laptop, or on hardware from AQT, IonQ, IQM, QuEra or Rigetti.',
    stack: [
      { name: 'Your program', what: 'Written in Python with the Braket SDK, or in Qiskit, PennyLane or CUDA-Q.' },
      { name: 'Simulators', what: 'Check it first on your laptop, or on larger simulators that AWS runs.' },
      { name: 'Amazon Braket', what: 'Queues the job, sends it to the machine you name, and stores the results in your account.' },
      { name: 'Compiler', what: 'Rewrites the circuit in gates that machine has, on the qubits it has free.' },
      { name: 'Quantum processor', what: 'Trapped ions, neutral atoms or superconducting chips, run by the companies that built them.' },
    ],
    code: {
      file: 'cat_check.py',
      source: `from braket.circuits import Circuit
from braket.devices import LocalSimulator

# Ocelot's idea in miniature: three data qubits, two checks
circuit = Circuit().h(range(3))
circuit.phase_flip(range(3), probability=0.1)

for check, (left, right) in [(3, (0, 1)), (4, (1, 2))]:
    circuit.h(check)
    circuit.cnot(check, left).cnot(check, right)
    circuit.h(check)
circuit.measure([3, 4])

device = LocalSimulator('braket_dm')  # simulates noise
result = device.run(circuit, shots=1000).result()

# '00' is all quiet, '11' points to the middle qubit
print(result.measurement_counts)`,
    },
    access: 'Anyone with an AWS account can use Braket and pay per run. The SDK and its local simulator are free. Ocelot stays inside the AWS lab.',
  },
  reality: {
    proven: [
      { text: 'One protected qubit built from five cat qubits and four transmons, published in Nature in February 2025.', source: 0 },
      { text: 'Phase flips fell as the code grew from three cats to five. Flips between the two waves became rarer as light was added, though five cats still suffered more of them than three.', source: 0 },
      { text: 'A gate that checks a cat without spoiling its protection: phase flips stayed over 25 times more common than bit flips.', source: 0 },
    ],
    open: [
      { text: 'A clear win overall. The five-cat memory made 1.65% errors per round, against an average of 1.75% for three. Faults in the helper qubits would in time set a floor of their own.', source: 0 },
      { text: 'The claim that this route cuts error-correction costs by up to 90%. That is Amazon’s projection, not a measurement.', source: 2 },
      { text: 'Computing. Ocelot is a memory for one qubit. It has not run logic between protected qubits.', source: 0 },
      { text: 'What comes next. We found no announced successor by December 2026. Meanwhile AWS plans to offer QuEra’s error-corrected neutral-atom machine by 2028.', source: 4 },
    ],
  },
  emulator: {
    qubits: 9,
    topology: 'linear',
    p1: 0.0035,
    p2: 0.048,
    readout: 0.015,
    gate1ns: 30,
    gate2ns: 420,
    note: 'Ocelot is a memory, not a general computer, so this is a stand-in. The two-qubit error is half its published phase-flip chance per round, for cats holding two photons, and readout is its published 1.5%. Single-qubit error uses its bit-flip chance per round. The two-qubit time is the middle of the published range, 292 to 552 ns. Single-qubit gate time is not published, so 30 ns is a typical value.',
  },
  sources: [
    { title: 'Hardware-efficient quantum error correction via concatenated bosonic qubits', publisher: 'arXiv 2409.13025, published in Nature', date: 'February 2025', url: 'https://arxiv.org/abs/2409.13025' },
    { title: 'Amazon announces Ocelot quantum chip', publisher: 'Amazon Science', date: 'February 2025', url: 'https://www.amazon.science/blog/amazon-announces-ocelot-quantum-chip' },
    { title: 'Amazon’s new Ocelot chip brings us closer to building a practical quantum computer', publisher: 'Amazon', date: 'February 2025', url: 'https://www.aboutamazon.com/news/aws/quantum-computing-aws-ocelot-chip' },
    { title: 'Amazon Braket supported regions and devices', publisher: 'AWS documentation', date: '2026', url: 'https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices.html' },
    { title: 'AWS deepens strategic collaboration with QuEra to bring fault-tolerant quantum computing to Amazon Braket', publisher: 'AWS Quantum Technologies Blog', date: 'June 2026', url: 'https://aws.amazon.com/blogs/quantum-computing/aws-deepens-strategic-collaboration-with-quera-to-bring-fault-tolerant-quantum-computing-to-amazon-braket/' },
  ],
};
