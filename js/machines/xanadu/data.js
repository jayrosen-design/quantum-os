export default {
  tagline: 'Four server racks, 35 light chips and 13 km of fibre.',
  intro: 'Aurora is Xanadu’s photonic computer, shown in January 2025. Its qubits are pulses of laser light, so most of it runs at room temperature. It proves the parts work together, but it loses too much light to beat ordinary computers.',
  facts: [
    { value: '35', label: 'photonic chips, joined by optical fibre', source: 1 },
    { value: '13 km', label: 'of fibre, linking the parts and holding light back until it is needed', source: 1 },
    { value: '12', label: 'qubits made on every tick of a 1 MHz clock', source: 0 },
    { value: '95%', label: 'of the light is lost on the longest path. The target is about 1%', source: 0 },
  ],
  chapters: [
    {
      id: 'racks',
      title: 'It looks like a server room',
      label: 'Laser rack',
      body: 'Aurora fills four standard 19-inch racks. The one on the left holds the lasers, and the other three hold the chips. Yellow fibres carry light between them. To grow the machine, you add more racks and more fibre.',
      specs: [['Racks', '4, at room temperature'], ['Lasers', '5'], ['Pulse length', '1 billionth of a second']],
    },
    {
      id: 'sources',
      title: 'Chips that reshape light',
      label: 'Source chip',
      body: 'Laser pulses circle tiny rings on 24 source chips. Each ring squeezes the light, which makes one of its properties quieter and another noisier. Splitters on the same chip then mix the squeezed pulses together.',
      specs: [['Source chips', '24, three of them spares'], ['Squeezer rings', '84'], ['Chip size', '8 × 5 mm']],
    },
    {
      id: 'detectors',
      title: 'The only cold part',
      label: 'Photon counters',
      body: 'Part of each pulse travels by fibre to a separate cryostat, where sensors count its photons one by one. The right count means the rest of the pulse is now in a rare, useful state. These sensors work near absolute zero.',
      specs: [['Photon counters', '36'], ['Temperature', '0.012 K'], ['Best efficiency', '97%']],
    },
    {
      id: 'refinery',
      title: 'Keep the good, drop the rest',
      label: 'Refinery chip',
      body: 'Most attempts fail. On six refinery chips, switches read the photon counts and steer the best pulse of each group onward. They switch by voltage, in a crystal called lithium niobate, and they must act before the light arrives.',
      specs: [['Refinery chips', '6'], ['Light lost per switch', 'about 4%'], ['Chip size', '14.6 × 4.5 mm']],
    },
    {
      id: 'fibre',
      title: 'Fibre is the memory',
      label: 'Delay spools',
      body: 'Light can’t stand still, so Aurora sends it the long way round. Spools of fibre hold pulses back while the electronics decide. Other loops delay a pulse by one clock tick so it can meet the next one.',
      specs: [['Fibre in the machine', '13 km'], ['One clock tick', '1 microsecond, about 200 m of fibre']],
    },
    {
      id: 'qpu',
      title: 'Where the computing happens',
      label: 'QPU chip',
      body: 'Five silicon chips weave the pulses into one large entangled web and then measure them. Each result sets the angle of later measurements, which is how the program runs. The electronics react within one clock tick.',
      specs: [['QPU chips', '5, in silicon'], ['Reaction time', '976 billionths of a second'], ['Longest web', '86.4 billion pulses in 2 hours']],
    },
  ],
  made: {
    title: 'How the machine is made',
    steps: [
      { title: 'Lay down a glass-like film', body: 'A silicon wafer gets a layer of oxide, then a thin film of silicon nitride. Light travels through this film with very little loss.' },
      { title: 'Carve rings and splitters', body: 'Etching removes most of the film. What stays are narrow tracks: rings to squeeze light, and places where two tracks nearly touch so light can cross over.' },
      { title: 'Bury it and add heaters', body: 'More oxide covers the tracks. Small metal heaters go on top. Warming a track by a few degrees tunes the light inside it.' },
      { title: 'Use three materials', body: 'No single material does everything well. Sources are silicon nitride, refinery switches are lithium niobate, and QPU chips are silicon with built-in germanium light sensors.' },
      { title: 'Attach the fibre', body: 'Each chip is wired to a circuit board. Then a block of fibres is lined up with its edge and glued. Every joint has to waste as little light as possible.' },
      { title: 'Slide it into a rack', body: 'Finished modules go into ordinary 19-inch racks. Fibre connects the modules to each other, to the lasers, and to the cold photon counters.' },
    ],
  },
  how: {
    title: 'How squeezed light computes',
    steps: [
      { title: 'Squeeze a pulse', body: 'Even dark light has a little noise, spread evenly like a round hill. A ring on the chip squashes the hill: less noise in one direction, more in the other.' },
      { title: 'Mix the pulses', body: 'Four squeezed pulses meet at splitters. Afterwards none of them can be described alone. A phase shifter turns each one before it meets the next.' },
      { title: 'Count photons, get a qubit', body: 'Three outputs are counted. If each holds exactly 3 photons, the fourth turns into a grid of peaks. Its pattern stores a 0 or a 1, and small shifts can be spotted.' },
      { title: 'Link pulses into a web', body: 'A splitter entangles two pulses. A fibre loop holds one back by a tick so it links to the next. Repeat, and a web grows across space and time.' },
      { title: 'Measure to compute', body: 'A bright beam reads each pulse along one chosen direction. The result picks the direction for the next pulse, and those choices are the program.' },
    ],
  },
  software: {
    title: 'Write it in Python with PennyLane',
    body: 'PennyLane is Xanadu’s free, open-source toolkit. It runs on simulators and on many other companies’ quantum computers. We found no public access to Aurora itself.',
    stack: [
      { name: 'Your program', what: 'A Python function that applies gates and returns a measurement.' },
      { name: 'PennyLane', what: 'Builds the circuit, works out gradients for training, and estimates how large a machine it needs.' },
      { name: 'Catalyst', what: 'Compiles the whole program, loops and decisions included, into fast machine code.' },
      { name: 'Lightning', what: 'Xanadu’s simulator for laptops, GPUs and supercomputers. Plugins send the same program to other makers’ hardware.' },
      { name: 'Real-time decoder', what: 'Inside Aurora, fast electronics turn each round of results into the next measurement angles.' },
      { name: 'Aurora', what: 'Lasers, chips, fibre and photon counters. Used for Xanadu’s own research.' },
    ],
    code: {
      file: 'cluster.py',
      source: `# pip install pennylane
import pennylane as qp

n = 12
dev = qp.device("lightning.qubit", wires=n)

@qp.qnode(dev)
def cluster():
    # The kind of web Aurora weaves: a ring of linked qubits
    for i in range(n):
        qp.Hadamard(i)
    for i in range(n):
        qp.CZ([i, (i + 1) % n])
    # Any qubit must agree with its two neighbours
    return qp.expval(qp.Z(0) @ qp.X(1) @ qp.Z(2))

print(cluster())  # 1.0 when every link is right`,
    },
    access: 'PennyLane is free to install. Version 2.0, aimed at error-corrected machines, has been in open beta since December 2026. Strawberry Fields, Xanadu’s older toolkit for light, was archived in January 2026.',
  },
  reality: {
    proven: [
      { text: 'All the main parts of a photonic design ran together in one system: sources, photon counting, switching, entangling and live feedback.', source: 0 },
      { text: 'Aurora wove a web of 86.4 billion entangled pulses over two hours, and ran a small error-detecting code with a decoder keeping pace.', source: 0 },
      { text: 'A later chip, separate from Aurora, produced GKP states: the grid-shaped qubits the design depends on.', source: 3 },
      { text: 'Xanadu and HyperLight report a switch that loses about 0.16% of the light, near the level their design calls for. This is a company figure.', source: 4 },
    ],
    open: [
      { text: 'Loss is far too high. About 56% of light is lost on the way to the photon counters and over 95% on the other path. The design needs about 1%.', source: 0 },
      { text: 'Aurora ran on simpler stand-in states, not true GKP qubits. The later GKP chip succeeded about 3 times in 10,000 tries, and its states were still far below the quality needed.', source: 3 },
      { text: 'Error correction that makes a qubit last longer has not been shown on this machine, as an outside physicist noted at launch.', source: 2 },
      { text: 'Xanadu, listed on Nasdaq and in Toronto since March 2026, plans up to 200 error-corrected qubits by 2029 and over 1,000 by 2031. These are goals, not results.', source: 5 },
    ],
  },
  emulator: {
    qubits: 12,
    topology: 'reconfigurable',
    p1: 0.18,
    p2: 0.34,
    readout: 0.18,
    gate1ns: 1000,
    gate2ns: 1000,
    note: 'Xanadu has not published gate error rates for Aurora. These are our estimates from the grid states made by its 2025 GKP chip. They are so high that most circuits here return near-random answers, which is a fair picture of where the hardware stood. Timing uses Aurora’s 1 MHz clock.',
  },
  sources: [
    { title: 'Scaling and networking a modular photonic quantum computer', publisher: 'Nature', date: 'January 2025', url: 'https://www.nature.com/articles/s41586-024-08406-9' },
    { title: 'Xanadu introduces Aurora', publisher: 'Xanadu, via PR Newswire', date: 'January 2025', url: 'https://www.prnewswire.com/news-releases/xanadu-introduces-aurora-worlds-first-scalable-networked-and-modular-quantum-computer-302355496.html' },
    { title: 'This quantum computer built on server racks paves the way to bigger machines', publisher: 'MIT Technology Review', date: 'January 2025', url: 'https://www.technologyreview.com/2025/01/30/1110672/this-quantum-computer-built-on-server-racks-paves-the-way-to-bigger-machines/' },
    { title: 'Integrated photonic source of Gottesman–Kitaev–Preskill qubits', publisher: 'Nature', date: 'June 2025', url: 'https://www.nature.com/articles/s41586-025-09044-5' },
    { title: 'Xanadu and HyperLight cut optical switch loss to 7 mdB', publisher: 'Quantum Computing Report', date: 'November 2026', url: 'https://quantumcomputingreport.com/xanadu-and-hyperlight-cut-optical-switch-loss-to-7-mdb-using-thin-film-lithium-niobate/' },
    { title: 'Xanadu targets more than 1,000 logical qubits by 2031', publisher: 'The Quantum Insider', date: 'August 2026', url: 'https://thequantuminsider.com/2026/08/31/xanadu-1000-logical-qubits-2031/' },
    { title: 'PennyLane 0.45 release', publisher: 'Xanadu', date: 'May 2026', url: 'https://www.pennylane.ai/blog/2026/05/pennylane-release-0.45' },
    { title: 'Xanadu releases PennyLane 2.0 for fault-tolerant quantum computing', publisher: 'The Quantum Insider', date: 'December 2026', url: 'https://thequantuminsider.com/2026/12/16/xanadu-releases-pennylane-2-fault-tolerant-quantum-computing/' },
    { title: 'Strawberry Fields repository (archived)', publisher: 'GitHub', date: 'January 2026', url: 'https://github.com/XanaduAI/strawberryfields' },
    { title: 'Canadian quantum firm Xanadu debuts on public markets after SPAC deal', publisher: 'Yahoo Finance', date: 'March 2026', url: 'https://finance.yahoo.com/markets/stocks/articles/canadian-quantum-firm-xanadu-debuts-081913517.html' },
  ],
};
