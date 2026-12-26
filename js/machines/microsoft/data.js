// Microsoft: Majorana 2 (June 2026), the lead-based successor to Majorana 1. The physics behind it is disputed; the copy
// keeps what was measured, what Microsoft concludes and what critics say apart.
export default {
  tagline: 'A chip built to keep each qubit in two places at once.',
  intro: 'Majorana 2, shown in June 2026, replaces the Majorana 1 chip of 2025. It is a research prototype with four qubits in its basic pattern. Microsoft says it is a new kind of qubit. Many physicists are not convinced yet.',
  facts: [
    { value: '4', label: 'qubits, called tetrons, in the basic pattern of the chip', source: 0 },
    { value: '22 s', label: 'how long one wire held its state on average, in a preprint', source: 0 },
    { value: '35 nm', label: 'width of each superconducting wire', source: 0 },
    { value: '2029', label: 'when Microsoft now aims to have a scalable machine', source: 1 },
  ],
  chapters: [
    {
      id: 'case',
      title: 'One chip in a gold case',
      label: 'Case',
      body: 'Majorana 2 sits in a metal case with a blue circuit board inside. The case holds everything still and draws heat away while the chip is cooled to near absolute zero in a strong magnetic field.',
      specs: [['Announced', '2 June 2026'], ['Runs at', 'near absolute zero']],
    },
    {
      id: 'board',
      title: 'Most of it is wiring',
      label: 'Circuit board',
      body: 'Pulled apart, you can see the case, the board, the bars that clamp its connections, the carrier and a cover plate. Nearly all of it is there to bring voltages and microwaves to one sliver of semiconductor.',
    },
    {
      id: 'carrier',
      title: 'The chip in the window',
      label: 'Chip and carrier',
      body: 'Fine lines run in from every edge of the carrier to a small die in the middle. Each line sets a voltage on the chip, or carries the faint microwave signal that reads a qubit.',
    },
    {
      id: 'cell',
      title: 'Four qubits, ten micrometres',
      label: 'Superconducting wire',
      body: 'The basic pattern is four H shapes lying on their sides. Each H is one qubit, called a tetron. Gold, steel and copper show three layers of gates above them. The wires are drawn thicker than life.',
      specs: [['Wire length', '3.5 µm'], ['Wire width', '35 nm'], ['Gate layers', '3']],
    },
    {
      id: 'tetron',
      title: 'One qubit, four ends',
      label: 'End of a wire',
      body: 'Two superconducting wires joined by a bridge. In the right conditions, theory says, a lone electron can be shared between the two ends of a wire. Those ends are called Majorana zero modes. Whether these devices contain them is disputed.',
    },
    {
      id: 'stack',
      title: 'Lead instead of aluminium',
      label: 'Lead wire',
      body: 'The wire is lead, ten nanometres thick, on a layered crystal. Electrons sit in a thin sheet below it and borrow its superconductivity. Lead binds electrons into pairs more firmly than the aluminium in Majorana 1.',
      specs: [['Superconductor', 'lead, 10 nm'], ['Electron sheet', 'InAs 6 nm, InAsSb 2 nm'], ['Substrate', 'GaSb']],
    },
  ],
  made: {
    title: 'Built from the atoms up',
    steps: [
      { title: 'Grow the crystal', body: 'Layers of semiconductor grow on a gallium antimonide wafer, matched to it atom by atom. One pair of layers, eight nanometres thick, will hold the electrons.' },
      { title: 'Add the lead', body: 'Ten nanometres of lead go on top. The join between metal and crystal has to be sharp and clean, or stray electrons spoil the wire.' },
      { title: 'Leave only the H shapes', body: 'Lead stays only where the qubits will be. Each H has two wires 3.5 micrometres long and a thinner bridge between them.' },
      { title: 'Seal it', body: 'An insulating film keeps the gates apart from the wires. In an earlier aluminium device it was about twelve nanometres of aluminium and hafnium oxide.' },
      { title: 'Lay three sets of gates', body: 'First the gates that tune the wires. Then cutters that open and close paths. Last, the gates that form quantum dots, which do the reading.' },
      { title: 'Pack the chip', body: 'The finished chip goes on a carrier, the carrier joins the circuit board, and the board goes into its gold case.' },
    ],
  },
  how: {
    title: 'Computing by asking questions',
    steps: [
      { title: 'Tune the wires', body: 'Cool the chip, switch on a magnetic field and set the gate voltages. Electrons in the wires pair up, and a shared state is meant to form at the two ends.' },
      { title: 'Store a bit as odd or even', body: 'An even number of electrons in each wire means 0. An odd number in each means 1. No single spot holds the answer, which is meant to protect it.' },
      { title: 'Read odd or even', body: 'Cutters connect a quantum dot to both ends of one wire. A microwave bounces off the dot, and its echo depends on whether the count is odd or even.' },
      { title: 'Ask a different question', body: 'Connect the left ends of both wires instead. This second measurement leaves the qubit in an equal mix of 0 and 1, with no carefully shaped pulse.' },
      { title: 'Compare two qubits', body: 'To link two qubits, the plan is one shared measurement: same or different? The design allows for it. No published result shows it working yet.' },
    ],
  },
  software: {
    title: 'The software is already open',
    body: 'No one outside Microsoft can run a program on a Majorana chip. Its quantum tools are free, though, and they work today with simulators and other companies’ machines.',
    stack: [
      { name: 'Your program', what: 'Written in Q#, OpenQASM or Cirq.' },
      { name: 'Quantum Development Kit', what: 'Editing, debugging and simulation on your own computer.' },
      { name: 'Resource estimator', what: 'Works out how many qubits and how much time a program would need on an error-corrected machine.' },
      { name: 'Azure Quantum', what: 'Sends jobs to machines from IonQ, Pasqal, Quantinuum and Rigetti.' },
      { name: 'Tetron chip, planned', what: 'Voltage pulses open and close cutters. Each measurement returns 0 or 1.' },
    ],
    code: {
      file: 'Main.qs',
      source: `import Std.Measurement.*;

// Entangle two qubits by measuring whether they match,
// the kind of step a tetron chip is designed for.
operation Main() : (Result, Result) {
    use (a, b) = (Qubit(), Qubit());
    H(a);
    H(b);

    // Same or different? This links the two
    // without revealing either value.
    let parity = Measure([PauliZ, PauliZ], [a, b]);
    if parity == One {
        X(b);
    }

    // The two results now always agree.
    return (MResetZ(a), MResetZ(b));
}`,
    },
    access: 'The Quantum Development Kit is free and runs in Visual Studio Code. Azure Quantum connects it to partner machines.',
  },
  reality: {
    proven: [
      { text: 'Odd or even can be read from one wire in a few millionths of a second with about 1% error. This was peer reviewed in 2025, on aluminium devices. The authors say it does not by itself show the state is topological.', source: 2 },
      { text: 'A lead wire kept its odd or even state for 22 seconds on average, against 1 to 12 thousandths of a second before. This comes from one device, in a preprint.', source: 0 },
      { text: 'Protected qubits made 11 to 800 times fewer errors than the plain circuits they were compared with. The highest figures needed runs with detected errors to be thrown out. That was Microsoft software on Quantinuum’s trapped ions, published in Nature in 2026.', source: 3 },
      { text: 'With Atom Computing, Microsoft reported 24 linked logical qubits made from neutral atoms, and 28 running an algorithm.', source: 4 },
    ],
    open: [
      { text: 'Is it a topological qubit? Nature’s editors wrote that the results in the 2025 paper “do not represent evidence for the presence of Majorana zero modes”.', source: 5 },
      { text: 'Can the tuning test be trusted? In June 2026 Nature published Henry Legg’s critique, which says small changes to the measurement window flip its verdict. Microsoft’s reply, also in Nature, stands by the results.', source: 6 },
      { text: 'Does it compute? The Majorana 2 paper has one kind of measurement on one wire of one qubit. A qubit needs two kinds. Microsoft reported both on an aluminium chip in a 2025 preprint, which critics also question. No gate, linked pair or algorithm has been published.', source: 7 },
      { text: 'Will others see the same thing? Physicists ask for many devices and independent checks, partly because an earlier Nature paper was retracted in 2021.', source: 8 },
    ],
  },
  emulator: {
    qubits: 4,
    topology: 'square',
    p1: 0.16,
    p2: 0.16,
    readout: 0.005,
    gate1ns: 1000,
    gate2ns: 1000,
    note: 'A stand-in, not a measurement of Majorana 2, which has no published gate errors. Readout uses the 0.5% error and gates use the 16% error that Microsoft estimated for the two kinds of measurement on an aluminium device in 2025. Two-qubit steps have not been shown. The 1,000 ns times are our round figure: published measurements took a few microseconds.',
  },
  sources: [
    { title: '20 Second Parity Lifetime in an InAs–Pb Tetron Device (preprint)', publisher: 'Microsoft Quantum, arXiv:2606.03884', date: 'June 2026', url: 'https://arxiv.org/abs/2606.03884' },
    { title: 'The Majorana 2 quantum processor', publisher: 'Microsoft Quantum', date: 'June 2026', url: 'https://quantum.microsoft.com/en-us/insights/blogs/majorana-2-scalable-quantum-processor' },
    { title: 'Interferometric single-shot parity measurement in InAs–Al hybrid devices', publisher: 'Nature 638, 651 (open version on arXiv)', date: '2025', url: 'https://arxiv.org/abs/2401.09549' },
    { title: 'Microsoft’s application of error correction to trapped-ion qubits', publisher: 'Microsoft Quantum', date: 'June 2026', url: 'https://quantum.microsoft.com/en-us/insights/blogs/microsoft-application-of-error-correction-to-trapped-ion-qubits' },
    { title: 'Microsoft and Atom Computing offer a commercial quantum machine', publisher: 'Microsoft Azure Quantum', date: 'November 2024', url: 'https://azure.microsoft.com/en-us/blog/quantum/2024/11/19/microsoft-and-atom-computing-offer-a-commercial-quantum-machine-with-the-largest-number-of-entangled-logical-qubits-on-record/' },
    { title: 'Experts weigh in on Microsoft’s topological qubit claim', publisher: 'Physics World', date: 'February 2025', url: 'https://physicsworld.com/a/experts-weigh-in-on-microsofts-topological-qubit-claim/' },
    { title: 'Researchers cast new doubt on Microsoft’s quantum computing advance', publisher: 'Computerworld', date: 'June 2026', url: 'https://www.computerworld.com/article/4189622/researchers-cast-new-doubt-on-microsofts-quantum-computing-advance-2.html' },
    { title: 'Microsoft Majorana 2 analysis', publisher: 'PostQuantum', date: '2026', url: 'https://postquantum.com/industry-news/microsoft-majorana-2-analysis/' },
    { title: 'Microsoft’s upgraded Majorana quantum computing chip fizzles with physicists', publisher: 'Scientific American', date: '2026', url: 'https://www.scientificamerican.com/article/microsofts-upgraded-majorana-quantum-computing-chip-fizzles-with-physicists/' },
    { title: 'Distinct Lifetimes for X and Z Loop Measurements in a Majorana Tetron Device (preprint)', publisher: 'Microsoft Quantum, arXiv:2507.08795', date: '2025', url: 'https://arxiv.org/abs/2507.08795' },
    { title: 'Critique published by Nature challenges Microsoft’s quantum computing claims', publisher: 'University of St Andrews', date: 'June 2026', url: 'https://news.st-andrews.ac.uk/archive/critique-published-by-nature-challenges-microsofts-quantum-computing-claims' },
    { title: 'List of quantum computing providers on Azure Quantum', publisher: 'Microsoft Learn', date: 'April 2026', url: 'https://learn.microsoft.com/en-us/azure/quantum/qc-target-list' },
  ],
};
