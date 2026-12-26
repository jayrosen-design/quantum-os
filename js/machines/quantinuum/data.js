// Quantinuum Helios. Figures come from the Helios paper and data sheet unless a source says otherwise.
export default {
  tagline: 'Ninety-eight single atoms, driven around a track the size of a thumbnail.',
  intro: 'Helios holds barium ions just above a chip and moves them, one by one, to wherever a calculation needs them. Quantinuum launched it in November 2025 and runs it from Colorado, with cloud access for customers.',
  facts: [
    { value: '98', label: 'barium-ion qubits, any of which can meet any other', source: 0 },
    { value: '99.921%', label: 'average two-qubit gate fidelity, checked with Sandia National Laboratories', source: 2 },
    { value: '48', label: 'error-corrected logical qubits made from those 98, as reported by Quantinuum', source: 3 },
    { value: '15 K', label: 'approximate temperature of the chamber around the chip', source: 5 },
  ],
  chapters: [
    {
      id: 'enclosure',
      title: 'From the outside, a quiet box',
      label: 'Enclosure and racks',
      body: 'Helios stands in a mint-green enclosure beside a row of electronics racks. Behind the panels are lasers, mirrors, optical fibre and a vacuum chamber, all arranged around one small chip.',
      specs: [['Base unit power', 'under 40 kW'], ['Where it runs', 'Cloud or on site']],
    },
    {
      id: 'stage',
      title: 'Cold keeps strangers out',
      label: 'Cold stage',
      body: 'The chip sits on a stack of metal plates in a chamber cooled to about 15 kelvin. Cold lowers the gas pressure, so fewer stray atoms bump into the ions, and the few that do arrive carry very little energy.',
      specs: [['Chamber', 'about 15 K'], ['Control voltages', '273']],
    },
    {
      id: 'chip',
      title: '1,228 electrodes, no moving parts',
      label: 'Trap chip',
      body: 'Voltages on the chip shape pockets of electric field that hold single ions above the surface and carry them along. Only the ions move. We have drawn the ring larger than life so you can see it.',
      specs: [['Trap length', '15.3 mm'], ['Electrodes', '1,228']],
    },
    {
      id: 'ring',
      title: 'The ring is the memory',
      label: 'Storage ring',
      body: 'Waiting qubits sit in a loop. The whole line can turn like a conveyor until the qubit a program asks for reaches the exit. Electrodes share voltages in groups of three, which keeps the wiring manageable.',
      specs: [['Real diameter', '2.8 mm'], ['Partner ion', 'Ytterbium, for cooling']],
    },
    {
      id: 'junction',
      title: 'A crossroads for atoms',
      label: 'X junction',
      body: 'Four tracks meet in an X. An ion arriving here can stay in the ring or turn into the upper or lower leg. This is what lets any qubit be paired with any other, however far apart they started.',
    },
    {
      id: 'zones',
      title: 'Where light does the work',
      label: 'Quantum logic zones',
      body: 'Up to 16 qubits at a time stop in the legs, where laser beams skim across the chip. Eight zones can prepare, turn and read qubits. Four of them can also entangle a pair. Then the next batch rolls in.',
      specs: [['Zone spacing', '0.75 mm'], ['Gate light', '515 nm, green'], ['Two-qubit gate', 'about 70 µs']],
    },
  ],
  made: {
    title: 'Building a trap for single atoms',
    steps: [
      { title: 'Stack the layers', body: 'Surface traps are made on wafers, like computer chips. Wiring goes underneath, then insulation, then the metal that will become the electrodes. Quantinuum has not published the exact layers in Helios.' },
      { title: 'Draw the track', body: 'Light through a mask sets the pattern: one ring, one junction and two legs, divided into 1,228 separate electrodes.' },
      { title: 'Cut a waist', body: 'Material comes away on both sides of the track. A narrow middle lets laser beams skim just above the surface without clipping an edge.' },
      { title: 'Wire it up', body: 'The chip is fixed to a carrier and fine wires join it to the electronics. Electrodes that share a voltage cut the number of signals to 273.' },
      { title: 'Bolt it into the cold', body: 'The carrier goes onto the cold stage. Then the chamber is closed, pumped out and cooled to about 15 kelvin.' },
      { title: 'Load the ions', body: 'A stream of cold barium and ytterbium atoms reaches the trap. Lasers knock one electron off each atom, and from then on the electric field can hold it.' },
    ],
  },
  how: {
    title: 'One gate, start to finish',
    steps: [
      { title: 'Bring a pair together', body: 'Changing voltages slide two pockets of electric field along the track. Each carries a barium qubit and a ytterbium partner. The pockets merge and four ions share one trap.' },
      { title: 'Cool the partners', body: 'Moving shakes the ions. Ultraviolet light cools only the ytterbium, which draws the motion out of the barium next to it. The light barely touches the qubits.' },
      { title: 'Turn each qubit', body: 'A pulse of green light turns one barium ion, then the other. Each arrow swings from |0⟩ to an equal mix of |0⟩ and |1⟩.' },
      { title: 'Entangle them', body: 'Crossed beams push the ions by an amount that depends on both qubits. Each arrow shrinks to nothing, because the information now belongs to the pair and not to either ion.' },
      { title: 'Read the answer', body: 'One more turn lines up the answers. Then blue light hits both ions: |1⟩ glows and |0⟩ stays dark. Errors aside, this pair always agrees.' },
    ],
  },
  software: {
    title: 'Programs that change course as they run',
    body: 'You write in Guppy, a language inside Python where loops and decisions can depend on a measurement made a moment ago. A real-time engine then plans which ions to move while the program is running.',
    stack: [
      { name: 'Guppy', what: 'Your program, with loops, functions and mid-run decisions' },
      { name: 'TKET', what: 'Rewrites the circuit so it needs fewer gates' },
      { name: 'Nexus', what: 'Sends the job to an emulator or to Helios and stores the results' },
      { name: 'Real-time engine', what: 'Maps qubits to ions and plans every move, live' },
      { name: 'Helios', what: 'Voltages move the ions and laser pulses act on them' },
    ],
    code: {
      file: 'bell.py',
      source: `# pip install guppylang
from guppylang import guppy
from guppylang.std.builtins import output
from guppylang.std.quantum import cx, h, measure, qubit


@guppy
def bell() -> None:
    a, b = qubit(), qubit()
    h(a)
    cx(a, b)
    output("a", measure(a).read())
    output("b", measure(b).read())


# Runs on Selene, the emulator that comes with Guppy
emulator = bell.emulator(n_qubits=2).with_seed(1)
shots = [s.as_dict() for s in emulator.with_shots(1000).run()]
print(sum(s["a"] == s["b"] for s in shots), "of 1000 agree")`,
    },
    access: 'Guppy and its emulator run on your own computer with no account. Helios itself is open to subscribers through Quantinuum Nexus, and is also sold for installation on site.',
  },
  reality: {
    proven: [
      { text: 'Average fidelities of 99.9975% for one-qubit gates and 99.921% for two-qubit gates, published in Nature in June 2026. Sandia National Laboratories, a partner and co-author, assessed the machine.', source: 2 },
      { text: 'Random circuits on all 98 qubits that the team estimates are far beyond exact simulation on ordinary computers.', source: 0 },
      { text: 'Quantinuum reports 48 error-corrected logical qubits, and 94 with error detection only, on the same 98 ions.', source: 3 },
      { text: 'Quantinuum reports about five errors per million rounds of error checking for a logical qubit held in memory, using a code with more ions per logical qubit.', source: 9 },
    ],
    open: [
      { text: 'Speed. One full layer of gates on 98 qubits takes about 55 milliseconds, most of it spent moving and cooling ions.', source: 0 },
      { text: 'The December 2026 run of eight logical qubits with live error decoding is a preprint. In its hardest test, a three-qubit gate, all eight came out right only about 55% of the time.', source: 10 },
      { text: 'One junction works today. Larger machines are planned around grids with hundreds of them.', source: 3 },
      { text: 'Beating ordinary computers at random circuits does not yet solve a problem that people need solved.', source: 11 },
    ],
  },
  emulator: {
    qubits: 98,
    topology: 'all-to-all',
    p1: 0.000025,
    p2: 0.00079,
    readout: 0.00048,
    gate1ns: 500,
    gate2ns: 70000,
    note: 'Average errors from the Helios paper. One-qubit time assumes the 1 MHz peak drive rate it quotes. Moving and cooling ions adds roughly 55 ms per full layer.',
  },
  sources: [
    { title: 'Helios: A 98-qubit trapped-ion quantum computer', publisher: 'arXiv 2511.05465', date: 'November 2025', url: 'https://arxiv.org/abs/2511.05465' },
    { title: 'Quantinuum Helios Product Data Sheet, version 1.2', publisher: 'Quantinuum', date: 'June 2026', url: 'https://docs.quantinuum.com/systems/_static/assets/data_sheets/Quantinuum%20Helios%20Product%20Data%20Sheet.pdf' },
    { title: 'In the Mountain West, a quantum computing collaboration announces major results', publisher: 'Sandia National Laboratories', date: 'June 2026', url: 'https://newsreleases.sandia.gov/in-the-mountain-west-a-quantum-computing-collaboration-announces-major-results/' },
    { title: 'Introducing Helios', publisher: 'Quantinuum', date: 'November 2025', url: 'https://quantinuum.com/blog/introducing-helios-the-most-accurate-quantum-computer-in-the-world' },
    { title: 'Helios product page', publisher: 'Quantinuum', date: 'read December 2026', url: 'https://www.quantinuum.com/products-solutions/quantinuum-systems/helios' },
    { title: 'A new ion-based quantum computer makes error correction simpler', publisher: 'MIT Technology Review', date: 'November 2025', url: 'https://www.technologyreview.com/2025/11/05/1127659/a-new-ion-based-quantum-computer-makes-error-correction-simpler/' },
    { title: 'Reduce, reuse, recycle, for helium’s sake', publisher: 'Quantinuum', date: 'April 2022', url: 'https://www.quantinuum.com/blog/reduce-reuse-recycle-for-heliums-sake' },
    { title: 'A Race Track Trapped-Ion Quantum Processor (the previous machine, H2)', publisher: 'Physical Review X 13, 041052', date: '2023', url: 'https://arxiv.org/abs/2305.03828' },
    { title: 'Guppy: getting started', publisher: 'Quantinuum documentation', date: 'read December 2026', url: 'https://docs.quantinuum.com/guppy/getting_started.html' },
    { title: 'Quantinuum reports a 10x reduction in logical error rate on Helios', publisher: 'The Quantum Insider', date: 'October 2026', url: 'https://thequantuminsider.com/2026/10/19/quantinuum-reports-a-10x-reduction-in-logical-error-rate-on-helios/' },
    { title: 'Real-time GPU-decoded fault-tolerant computation on Helios (preprint arXiv 2612.02257)', publisher: 'Quantum Computing Report', date: 'December 2026', url: 'https://quantumcomputingreport.com/quantinuum-demonstrates-real-time-gpu-decoded-universal-fault-tolerant-computation-on-98-qubit-helios/' },
    { title: 'Why this 98-qubit quantum computer is a big deal', publisher: 'Scientific American', date: '2026', url: 'https://www.scientificamerican.com/article/why-this-98-qubit-quantum-computer-is-a-big-deal/' },
  ],
};
