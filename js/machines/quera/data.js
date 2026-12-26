// QuEra. Aquila is the analog machine anyone can rent; Gemini is the gate-model machine that followed it.
export default {
  tagline: 'A processor of 256 atoms that takes a new shape for every problem.',
  intro: 'Aquila holds rubidium atoms in pinpoints of laser light and lets you choose where each one sits. It has been open on Amazon Braket since 2022. Its successor, Gemini, runs gates beside a supercomputer in Japan.',
  facts: [
    { value: '256', label: 'rubidium atoms in Aquila, each one a qubit', source: 0 },
    { value: '4 µm', label: 'closest two atoms can sit, about a twentieth of a hair', source: 0 },
    { value: '99.5%', label: 'two-qubit gate fidelity QuEra lists for Gemini', source: 2 },
    { value: '<12 kW', label: 'power for the Gemini system in Japan, says QuEra', source: 2 },
  ],
  chapters: [
    {
      id: 'enclosure', part: 'doors', label: 'Front doors', title: 'No giant fridge',
      body: 'Nothing here is refrigerated. The black walls keep out dust, draughts and stray light, so that one table of lasers can hold still. Only the atoms get cold, and light does that job.',
      specs: [['Room', 'Ordinary temperature'], ['Mode', 'Analog'], ['Open to users', 'Since 2022']],
    },
    {
      id: 'bench', label: 'Optical table', title: 'A workshop made of light',
      body: 'Lasers of six colours cross this table: some hold atoms, some cool them, some compute and one takes the picture. Most of this light is infrared, so the colours here follow QuEra’s own diagram.',
      specs: [['Laser colours', '6'], ['Working area', 'Under 200 µm wide']],
    },
    {
      id: 'cell', label: 'Glass vacuum cell', title: 'A small box of nothing',
      body: 'The glass cell is about two centimetres across and almost empty, so stray gas rarely knocks an atom away. Copper coils shape the magnetic field. Red beams slow the atoms until they are millionths of a degree above absolute zero.',
      specs: [['Cell', 'About 2 cm'], ['Atoms', 'Rubidium-87'], ['Pressure', 'Ultra-high vacuum']],
    },
    {
      id: 'slm', label: 'Light modulator', title: 'One beam becomes hundreds',
      body: 'This mirror is a tiny screen. Each pixel delays the light by a chosen amount, and the ripples add up to hundreds of bright points inside the cell. Each point is a trap. Change the picture and you change the processor.',
      specs: [['Traps', 'About 600'], ['Name', 'Spatial light modulator']],
    },
    {
      id: 'aod', label: 'Acousto-optic deflectors', title: 'Tweezers steered by sound',
      body: 'Sound waves running through a crystal bend a laser beam. Change the pitch and the beam moves. Two crystals, one for left and right and one for up and down, make tweezers that pick up atoms and carry them.',
      specs: [['Name', 'Acousto-optic deflector'], ['Placed correctly', 'Over 99%']],
    },
    {
      id: 'array', label: 'Atom array', title: 'Draw your own chip',
      body: 'Each dot is one atom. A grid, a woven kagome pattern, a set of rings: any layout works if atoms keep their distance. Neighbours close enough to interact become the wiring, so the drawing is the problem you are solving.',
      specs: [['Field', '75 × 76 µm'], ['Minimum spacing', '4 µm'], ['Coherence', '5.8 µs (T2*)']],
    },
    {
      id: 'zones', part: 'array', label: 'Storage above, gates below', title: 'Gemini moves its qubits',
      body: 'QuEra’s gate-model machine keeps atoms in a storage zone and carries them to a gate zone when they are needed. Any atom can meet any other. No wires, just a short trip. Gemini has 260 atoms and two zones.',
      specs: [['Parallel gate pairs', '20'], ['One-qubit fidelity', '99.9%'], ['Two-qubit fidelity', '99.5%']],
    },
  ],
  made: {
    title: 'Rebuilt from scratch for every run',
    steps: [
      { title: 'Seal the glass cell', body: 'The one part built by hand. A glass cell joins a steel base, and pumps remove the air until an atom can sit undisturbed.' },
      { title: 'Catch a cloud', body: 'Rubidium vapour drifts in at room temperature. Laser beams and a magnetic field slow it into a small cold cloud, millionths of a degree above absolute zero.' },
      { title: 'Paint the traps', body: 'A hologram on the light modulator splits one laser into about 600 bright points. A microscope objective shrinks the pattern to less than the width of three hairs.' },
      { title: 'Let atoms fall in', body: 'The cloud settles over the traps. Each point of light ends up holding one atom or none, with roughly a 60% chance of one.' },
      { title: 'Sort them into place', body: 'A camera sees which traps are full. Moving tweezers slide the spares from the sides, row by row, until the middle has no gaps.' },
      { title: 'Check with a photograph', body: 'A second picture confirms the layout, then the computation runs in about four millionths of a second. Afterwards everything is thrown away and rebuilt, up to ten times a second.' },
    ],
  },
  how: {
    title: 'How moving atoms compute',
    steps: [
      { title: 'Start every atom the same', body: 'Each atom stores a qubit in the spin of its outer electron and its core. Laser light resets them all to |0⟩, drawn here as a blue arrow pointing up.' },
      { title: 'Tip each atom halfway', body: 'A short laser pulse tips an atom into an equal mix of |0⟩ and |1⟩. The length of the pulse sets how far it turns.' },
      { title: 'Carry it to a partner', body: 'Tweezers lift atoms from storage and set each one beside a partner. A whole row moves at once, and the qubits survive the trip.' },
      { title: 'Let one block the other', body: 'Two lasers swell an atom to a Rydberg state, about a thousand times its normal size. Its neighbour can’t swell too. That refusal shifts the pair’s shared phase and links them.' },
      { title: 'Ask each atom with light', body: 'Under a readout laser, atoms in one state glow and the others stay dark. A camera reads the pattern as a row of 0s and 1s.' },
    ],
  },
  software: {
    title: 'You draw atoms, then play a pulse',
    body: 'Bloqade is QuEra’s open-source toolkit. For Aquila you place atoms and shape two laser curves over a few microseconds. For Gemini you write gates, and the compiler works out which atoms to move.',
    stack: [
      { name: 'Your program', what: 'Atom positions and laser curves, or a circuit of gates' },
      { name: 'Bloqade', what: 'Checks the layout, simulates it, and prepares the job' },
      { name: 'Amazon Braket', what: 'Queues the job for Aquila and returns the pictures as bits' },
      { name: 'Control electronics', what: 'Turn curves into radio tones for modulators and deflectors' },
      { name: 'Lasers and atoms', what: 'Trap, sort, compute, photograph, repeat' },
    ],
    code: {
      file: 'checkerboard.py',
      source: `from bloqade.analog.atom_arrangement import Square

times = [0.4, 3.2, 0.4]  # microseconds
drive = 15.8             # rad/µs, how hard to push
sweep = [-16.33, -16.33, 16.33, 16.33]  # rad/µs

program = (
    Square(3, lattice_spacing=5.9)
    .rydberg.rabi.amplitude.uniform.piecewise_linear(
        durations=times, values=[0.0, drive, drive, 0.0]
    )
    .detuning.uniform.piecewise_linear(
        durations=times, values=sweep
    )
)

# Rehearse on this computer, then send it to Aquila
rehearsal = program.bloqade.python().run(1000)
print(rehearsal.report().counts())
task = program.parallelize(24).braket.aquila().run_async(100)`,
    },
    access: 'Anyone with an Amazon Web Services account can run Aquila through Braket. QuEra lists more than 100 hours a week. Gemini-class machines are installed on a customer’s own site.',
  },
  reality: {
    proven: [
      { text: 'Aquila showed “string breaking”, a process from particle physics, in two dimensions (Nature, 2025).', source: 6 },
      { text: 'A Harvard-led team with QuEra and MIT ran circuits on arrays of up to 280 atoms, including one with 48 error-detected logical qubits (Nature, 2023).', source: 3 },
      { text: 'A Harvard-led array kept more than 3,000 atoms running for over two hours, replacing lost atoms as it went (Nature, 2025).', source: 5 },
      { text: 'With up to 448 atoms, a larger error-correcting patch made 2.14 times fewer errors per round than a smaller one (Nature, 2025).', source: 4 },
    ],
    open: [
      { text: 'Aquila is analog. It follows one family of equations and cannot run an arbitrary list of gates.', source: 0 },
      { text: 'Libra, planned for 2028 with over 256 logical qubits and one error in a million, is a target. Nobody has shown a machine like it.', source: 7 },
      { text: 'Atom machines are slow between runs. QuEra lists about one run a second for Gemini, and useful programs will need far more.', source: 2 },
      { text: 'Codes that need only about two atoms per logical qubit are part of QuEra’s plan, with error rates that are still projections.', source: 8 },
    ],
  },
  emulator: {
    qubits: 260, topology: 'reconfigurable', p1: 0.001, p2: 0.005, readout: 0.003, gate1ns: 5000, gate2ns: 270, shots: 1000,
    note: 'Aquila has no gates, so this uses the figures QuEra lists for Gemini: 99.9%, 99.5% and 99.7%. Gate times come from the 2025 Harvard-led experiment.',
  },
  sources: [
    { title: 'Aquila: QuEra’s 256-qubit neutral-atom quantum computer', publisher: 'QuEra, arXiv 2306.11727', date: '2023', url: 'https://arxiv.org/abs/2306.11727' },
    { title: 'Aquila product page', publisher: 'QuEra', date: '2026', url: 'https://www.quera.com/aquila' },
    { title: 'Gemini-class gate-model quantum computer', publisher: 'QuEra', date: 'December 2026', url: 'https://www.quera.com/gemini' },
    { title: 'Logical quantum processor based on reconfigurable atom arrays', publisher: 'Nature, arXiv 2312.03982', date: '2023', url: 'https://arxiv.org/abs/2312.03982' },
    { title: 'A fault-tolerant neutral-atom architecture for universal quantum computation', publisher: 'Nature', date: '2025', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12727508' },
    { title: 'Continuous operation of a coherent 3,000-qubit system', publisher: 'Nature, arXiv 2506.20660', date: '2025', url: 'https://arxiv.org/abs/2506.20660' },
    { title: 'Observation of string breaking on a (2 + 1)D Rydberg quantum simulator', publisher: 'Nature, arXiv 2410.16558', date: '2025', url: 'https://arxiv.org/abs/2410.16558' },
    { title: 'QuEra announces 2028 fault-tolerant quantum computer with AWS', publisher: 'QuEra', date: 'June 2026', url: 'https://www.quera.com/press-releases/quera-announces-2028-fault-tolerant-quantum-computer-and-expanded-multi-year-strategic-collaboration-with-aws' },
    { title: 'QuEra unveils gigaquop-class fault-tolerant roadmap', publisher: 'QuEra', date: 'June 2026', url: 'https://www.quera.com/press-releases/quera-unveils-gigaquop-class-fault-tolerant-roadmap-and-invites-organizations-to-co-design-quantum-applications' },
    { title: 'Bloqade, the neutral atom SDK', publisher: 'QuEra', date: '2026', url: 'https://bloqade.quera.com/' },
    { title: 'bloqade-analog 0.16.9', publisher: 'Python Package Index', date: 'March 2026', url: 'https://pypi.org/project/bloqade-analog/' },
  ],
};
