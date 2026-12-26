export default {
  tagline: 'A chip whose protected qubits get more reliable as they grow.',
  intro: 'Willow is Google Quantum AI’s 105-qubit superconducting processor, made in Santa Barbara and shown in December 2024. Two years on it is still Google’s flagship chip, and Google has picked outside research teams to use it.',
  facts: [
    { value: '105', label: 'qubits on a square grid, each linked to as many as four neighbours', source: 0 },
    { value: '99.67%', label: 'average two-qubit gate fidelity on the 2024 error-correction chip, every qubit running at once', source: 0 },
    { value: '0.143%', label: 'error per round for a protected qubit spread over 101 physical ones', source: 1 },
    { value: '68 µs', label: 'average time an excited qubit holds its energy, on the same chip', source: 0 },
  ],
  chapters: [
    {
      id: 'cryostat',
      part: 'p2',
      title: 'Each plate is colder than the last',
      label: 'Cryostat plates',
      body: 'Almost everything you can see here is a refrigerator. Heat is caught at each gold plate on the way down, so the bottom one can sit near 10 millikelvin. That is far colder than outer space.',
      specs: [['Amplifier plate', '3 K'], ['Bottom plate', '10 mK']],
    },
    {
      id: 'looms',
      part: 'p3',
      title: 'Hundreds of lines for one chip',
      label: 'Coaxial cables',
      body: 'Each qubit is steered by microwave pulses and small currents sent down from room temperature, along its own coaxial cables. The bends give the metal somewhere to go when it shrinks in the cold.',
    },
    {
      id: 'quiet',
      title: 'Turning down the noise',
      label: 'Filters',
      body: 'A signal from a warm room carries warm noise with it. Attenuators on the cold plates turn both down together. Filters above the chip then stop stray static and infrared light, so what arrives is faint but clean.',
    },
    {
      id: 'shield',
      part: 'pack',
      title: 'A dark, quiet box',
      label: 'Processor package',
      body: 'The processor lives inside a can that keeps out magnetic fields, under a superconducting lid that keeps out light. Google described this packaging for Sycamore, the chip before Willow. A connector for every line sits around its edge.',
    },
    {
      id: 'chip',
      title: 'Willow',
      label: 'Willow processor',
      body: 'The dark square carries the qubits. It sits face down on a larger chip, whose fan of fine lines leads out to the cables. In Google’s published design, bumps of the soft metal indium join the two.',
    },
    {
      id: 'grid',
      title: '105 qubits in a diamond',
      label: 'Qubit grid',
      body: 'Turn the dark chip over and you see the qubits. Each plus shape is a superconducting circuit that behaves like a single atom. The gold links are tunable couplers: off, and two neighbours ignore each other. On, and they interact.',
      specs: [['Qubits', '105'], ['Couplers', '182'], ['Two-qubit gate', '42 ns']],
    },
    {
      id: 'decoder',
      title: 'Keeping up in real time',
      label: 'Control electronics',
      body: 'Error correction sends out a fresh set of alarms every 1.1 microseconds. Ordinary computers beside the cryostat must work out what went wrong without falling behind. Google showed this on a 72-qubit sister chip.',
      specs: [['Average decoder delay', '63 µs'], ['Longest run', '1 million rounds']],
    },
  ],
  made: {
    title: 'How the chip is made',
    steps: [
      { title: 'Start with bare silicon', body: 'The wafer is unusually pure, so it hardly conducts. Google has not published Willow’s full recipe. These steps follow the one it published for Sycamore.' },
      { title: 'Coat it in aluminium', body: 'A thin film of aluminium settles on the wafer in a vacuum. Below about one kelvin it carries current with no resistance at all.' },
      { title: 'Draw the circuit with light', body: 'Light shining through a patterned mask marks a coating, one chip at a time. Acid or plasma then removes the metal that isn’t wanted. Sycamore’s 14 layers used light and electron beams.' },
      { title: 'Build the junctions', body: 'Two strips of aluminium cross with a skin of oxide between them. This Josephson junction is what makes the circuit act like an atom.' },
      { title: 'Flip one chip onto the other', body: 'Qubits are made on one chip and wiring on another. One is turned over and pressed down, and tiny indium bumps weld the pair together.' },
      { title: 'Wire it up and close the lid', body: 'Aluminium wires thinner than a hair join the chip to a circuit board. A superconducting lid goes on top to shut out light.' },
    ],
  },
  how: {
    title: 'How Willow computes',
    steps: [
      { title: 'Start every qubit at zero', body: 'In the cold, each plus-shaped circuit settles into its lowest energy state. That state stands for 0. Reset pulses empty any qubit that is still excited.' },
      { title: 'Turn one with a pulse', body: 'A 25 nanosecond microwave pulse rocks the current in one qubit. The pulse’s strength and timing decide how far the arrow turns. Here it stops halfway between 0 and 1.' },
      { title: 'Open the coupler', body: 'For 42 nanoseconds the coupler lets two neighbours feel each other. Both arrows shrink to nothing: neither qubit has a state of its own any more, because the two are entangled.' },
      { title: 'Listen for the answer', body: 'A tone bounces off a small resonator beside each qubit. It returns slightly shifted if the qubit is 1. The question forces an answer, and the superposition ends.' },
      { title: 'Catch errors as they happen', body: 'Half the qubits keep checking the others. One slip trips the checks beside it, and a decoder works back to the cause. Each larger patch halved the errors.' },
    ],
  },
  software: {
    title: 'Program Willow on your laptop',
    body: 'Cirq is Google’s open-source Python library for writing quantum circuits. Anyone can run one against a model of a real Willow chip, noise included. Running on the hardware itself needs an invitation.',
    stack: [
      { name: 'Your circuit', what: 'Written in Python with Cirq: which gate, on which qubit, in what order.' },
      { name: 'Compiler', what: 'Rewrites it using only gates the chip has, between qubits that are neighbours.' },
      { name: 'Virtual machine', what: 'qsim runs it on your own computer with noise measured on a real chip.' },
      { name: 'Error correction tools', what: 'Stim simulates huge error-checking circuits, so decoders can be tested before the hardware exists.' },
      { name: 'Control electronics', what: 'Turn each gate into microwave pulses and current steps timed to the nanosecond.' },
      { name: 'Willow', what: 'Runs the pulses, reads every qubit, and repeats tens of thousands of times a second.' },
    ],
    code: {
      file: 'bell_on_willow.py',
      source: `import cirq
import cirq_google as cg

# A laptop stand-in for a Willow chip, with its measured noise
name = 'willow_pink'
engine = cg.engine.create_default_noisy_quantum_virtual_machine(name)
willow = engine.get_sampler(name)

a, b = cirq.GridQubit(4, 4), cirq.GridQubit(4, 5)
bell = cirq.Circuit(
    cirq.Y(a) ** 0.5,
    cirq.Y(b) ** 0.5,
    cirq.CZ(a, b),
    cirq.Y(b) ** -0.5,
    cirq.measure(a, b, key='m'),
)

result = willow.run(bell, repetitions=2000)
print(result.histogram(key='m'))  # mostly 0 (00) and 3 (11)`,
    },
    access: 'Cirq, qsim and Stim are free and open source. Willow itself is not open to the public. Google took proposals for its Early Access Program until May 2026 and says selected teams have been notified. MIT is buying the first Google machine for use on site, with installation starting in 2027.',
  },
  reality: {
    proven: [
      { text: 'Error correction that improves with size. Going from a distance-3 to a distance-5 to a distance-7 surface code cut errors 2.14 times at each step, a result published in Nature.', source: 1 },
      { text: 'A protected qubit that outlives its parts. The largest one lasted 2.4 times longer than the best single qubit on the chip.', source: 1 },
      { text: 'A cheaper way to make “magic states”, the ingredient a full quantum computer needs most. Willow made them with 40 times fewer errors, reported in Science in October 2026.', source: 4 },
      { text: 'Quantum Echoes, a measurement on 65 qubits whose answer another quantum computer could check. Google estimated one circuit would take 3.2 years on the Frontier supercomputer.', source: 3 },
    ],
    open: [
      { text: 'Whether Quantum Echoes is still out of reach for ordinary computers. A December 2026 preprint reports reproducing the ups and downs in the 65-qubit data with a classical method, and questions the original estimate.', source: 6 },
      { text: 'What causes rare bursts of errors. They struck about once an hour in tests, and set a floor under how good a longer code could get.', source: 1 },
      { text: 'A useful answer nobody could get another way. Google says its molecule experiment is not yet beyond classical simulation.', source: 3 },
      { text: 'The road from 105 qubits to the tens of thousands Google says come next. Since March 2026 it has also been building neutral-atom machines.', source: 5 },
    ],
  },
  emulator: {
    qubits: 105,
    topology: 'square',
    p1: 0.00035,
    p2: 0.0033,
    readout: 0.0077,
    gate1ns: 25,
    gate2ns: 42,
    note: 'Average errors from Google’s Willow spec sheet for the chip used in error correction in 2024, with all qubits running at once. In 2025 Google reported better fidelities for its current Willow: 99.97% for one-qubit gates, 99.88% for two-qubit gates and 99.5% for readout.',
  },
  sources: [
    { title: 'Willow spec sheet', publisher: 'Google Quantum AI', date: 'December 2024', url: 'https://quantumai.google/static/site-assets/downloads/willow-spec-sheet.pdf' },
    { title: 'Quantum error correction below the surface code threshold', publisher: 'arXiv 2408.13687, published in Nature', date: '2024', url: 'https://arxiv.org/abs/2408.13687' },
    { title: 'Meet Willow, our state-of-the-art quantum chip', publisher: 'Google', date: 'December 2024', url: 'https://blog.google/innovation-and-ai/technology/research/google-willow-quantum-chip/' },
    { title: 'A verifiable quantum advantage', publisher: 'Google Research', date: 'October 2025', url: 'https://research.google/blog/a-verifiable-quantum-advantage/' },
    { title: 'Bringing the magic: Google breaks open a bottleneck in quantum computing', publisher: 'Google', date: 'October 2026', url: 'https://blog.google/innovation-and-ai/models-and-research/quantum-computing/magic-state-cultivation-quantum-computing/' },
    { title: 'Building superconducting and neutral atom quantum computers', publisher: 'Google', date: 'March 2026', url: 'https://blog.google/innovation-and-ai/technology/research/neutral-atom-quantum-computers/' },
    { title: 'Coherent-core simulation of out-of-time-order correlators', publisher: 'arXiv 2612.17283, not yet peer reviewed', date: 'December 2026', url: 'https://arxiv.org/abs/2612.17283' },
    { title: 'Supplementary information for “Quantum supremacy using a programmable superconducting processor” (wiring, fabrication and packaging of Sycamore)', publisher: 'arXiv 1910.11333', date: '2019', url: 'https://arxiv.org/abs/1910.11333' },
    { title: 'Our quantum hardware: the engine for verifiable quantum advantage', publisher: 'Google', date: 'October 2025', url: 'https://blog.google/innovation-and-ai/technology/research/quantum-hardware-verifiable-advantage/' },
    { title: 'Quantum Virtual Machine', publisher: 'Cirq documentation', date: '2026', url: 'https://quantumai.google/cirq/simulate/quantum_virtual_machine' },
    { title: 'Willow Early Access Program', publisher: 'Google Quantum AI', date: '2026', url: 'https://quantumai.google/willowearlyaccess' },
    { title: 'Bringing a Google quantum computer to MIT’s campus', publisher: 'Google', date: 'December 2026', url: 'https://blog.google/innovation-and-ai/models-and-research/quantum-computing/google-quantum-computer-mit/' },
  ],
};
