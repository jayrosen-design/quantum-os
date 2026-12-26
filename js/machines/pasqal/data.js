// Pasqal. Orion Gamma is the generation being delivered. The model and its dimensions follow Orion Beta, the one before; Gamma is larger.
export default {
  tagline: 'A quantum processor made of atoms and light, in a cabinet on wheels.',
  intro: 'The newest Orion holds more than 140 rubidium atoms in points of laser light, then lets them settle a problem together. European supercomputing centres in France, Germany and Italy have installed an Orion beside their own machines.',
  facts: [
    { value: '140+', label: 'rubidium atoms in Orion Gamma, each one a qubit', source: 0 },
    { value: '3.5 kW', label: 'average power, a little more than a kettle', source: 0 },
    { value: '5 µm', label: 'closest two atoms can sit, thinner than a hair', source: 1 },
    { value: '1,024', label: 'atoms in one gap-free array in a Pasqal laboratory, not in Orion', source: 2 },
  ],
  chapters: [
    {
      id: 'cabinet', part: 'front', label: 'Orion cabinet', title: 'It arrives on wheels',
      body: 'Orion needs no giant refrigerator. It is a black cabinet that runs at room temperature in an ordinary data centre. The glowing mark is Pasqal’s logo. The model has the size of Orion Beta, the generation before Gamma.',
      specs: [['Orion Beta', '3.3 × 2.1 × 1.6 m, 2.5 tonnes'], ['Orion Gamma', '5.9 × 3.9 × 2.0 m, 4 tonnes'], ['Room', '20 to 22 °C']],
    },
    {
      id: 'modules', part: 'electronics', label: 'Beta’s five modules', title: 'Built like a set of drawers',
      body: 'Take off the panels and the machine separates into modules. The optical core sits at the top. Lasers, control electronics, pumps and power supplies fill the space below, where a technician can reach each one.',
      specs: [['Modules', '5 in Beta, 9 in Gamma'], ['Average power', '3.5 kW']],
    },
    {
      id: 'bench', part: 'optics', label: 'Camera', title: 'A tabletop of tiny mirrors',
      body: 'Dozens of small mirrors and lenses are bolted to one metal slab. They steer the laser light along a path only a few hands wide. The grey box on posts is the camera that reads the answer.',
      specs: [['Atoms', 'Rubidium-87'], ['Mode', 'Analog']],
    },
    {
      id: 'chamber', label: 'Vacuum chamber', title: 'Emptier than it looks',
      body: 'We cut the steel chamber open so you can see in. Two strong lenses face each other across the gap, and the atoms float at the point between them. Nothing touches them except light.',
      specs: [['Lenses', '2, inside the vacuum'], ['Pressure', 'Close to that of space']],
    },
    {
      id: 'light', part: 'slm', label: 'Light modulator', title: 'Light becomes tweezers',
      body: 'In Orion Beta, a light modulator splits one laser into as many as 200 points. Each point can hold one atom. About half fill by chance, so a second, steerable beam moves atoms into the gaps.',
      specs: [['Traps', 'Up to 200'], ['Filled by chance', 'About half']],
    },
    {
      id: 'register', part: 'qubits', label: 'Atoms in three dimensions', title: 'A tower built from atoms',
      body: 'In 2018 the French lab behind Pasqal trapped atoms in 3D shapes, including this Eiffel tower of 126 traps. Those were laboratory arrays. The Orion machines open to users today arrange their atoms in flat patterns.',
      specs: [['Tower', '126 traps'], ['Ring', '120 traps'], ['Ball', '84 traps']],
    },
    {
      id: 'hall', part: 'front', label: 'Orion in a data hall', title: 'At work beside supercomputers',
      body: 'In June 2026 an Orion named SOL opened in Bologna next to Leonardo, one of Europe’s largest supercomputers. The big machine runs most of a program and hands the atoms the part that suits them.',
      specs: [['SOL', '140 qubits, Italy'], ['Ruby', 'CEA, France'], ['Jade', 'Jülich, Germany']],
    },
  ],
  made: {
    title: 'From a bare slab to a data hall',
    steps: [
      { title: 'Set the optical core', body: 'Mirrors, lenses and their mounts are bolted to a rigid metal slab. Once aligned, everything on the slab moves together, so the beams stay on target.' },
      { title: 'Pump out the air', body: 'The steel chamber is sealed and emptied until its vacuum is close to that of space. A single stray molecule can knock an atom out of its trap.' },
      { title: 'Level the traps', body: 'A camera measures the brightness of every trap. The light modulator then dims the strong ones and lifts the weak ones, round after round, until they match.' },
      { title: 'Add the other modules', body: 'Lasers, control electronics, computers and power supplies go into the same frame. Each is a separate module, so it can be serviced without touching the atoms.' },
      { title: 'Close the cabinet', body: 'Black panels keep out dust, draughts and stray light. An Orion Beta weighs about 2.5 tonnes and stands on castors.' },
      { title: 'Wheel it into place', body: 'It goes to a computing centre and joins the machines already there. It needs power, network and a room held at 20 to 22 °C.' },
    ],
  },
  how: {
    title: 'How atoms settle a problem together',
    steps: [
      { title: 'Place the atoms', body: 'Nine atoms sit about seven micrometres apart. All start in their lowest-energy state, written |0⟩ and drawn blue. The layout is the problem you are asking.' },
      { title: 'Shine one pulse on all', body: 'The same laser pulse reaches every atom. Each begins to swell towards a Rydberg state, written |1⟩ and drawn orange. Nobody steers any atom alone.' },
      { title: 'Neighbours refuse to match', body: 'Two swollen atoms side by side cost energy. As the light fades slowly, the group settles where neighbours differ. The colours here come from solving the real equations.' },
      { title: 'Read with a flash', body: 'A camera takes a picture. Atoms in |0⟩ glow and atoms in |1⟩ go dark. In our ideal simulation, about three runs in four show this checkerboard.' },
    ],
  },
  software: {
    title: 'You write the pulse, not the gates',
    body: 'Pulser is Pasqal’s open-source Python library. You place the atoms, draw how the laser changes over a few microseconds, and rehearse it on a laptop. This program is the one animated above.',
    stack: [
      { name: 'Your problem', what: 'A network, a magnet or a schedule, drawn as a layout of atoms' },
      { name: 'QoolQit and Pulser', what: 'Turn the problem into positions and laser pulses' },
      { name: 'Emulators', what: 'Rehearse the same program on ordinary computers' },
      { name: 'Pasqal Cloud or Slurm', what: 'Queue the job online or from a supercomputer' },
      { name: 'Control electronics', what: 'Shape the light, moment by moment' },
      { name: 'Lasers and atoms', what: 'Trap, sort, evolve, photograph, repeat' },
    ],
    code: {
      file: 'checkerboard.py',
      source: `import numpy as np
import pulser
from pulser import Pulse, RampWaveform

U = 2 * np.pi  # rad/µs, how strongly neighbours push
device = pulser.AnalogDevice
spacing = (device.interaction_coeff / U) ** (1 / 6)
atoms = pulser.Register.square(3, spacing, prefix="q")

seq = pulser.Sequence(atoms, device)
seq.declare_channel("laser", "rydberg_global")

on = RampWaveform(252, 0, 2 * U)  # nanoseconds
sweep = RampWaveform(800, -6 * U, 2 * U)
off = RampWaveform(3000, 2 * U, 0)
seq.add(Pulse.ConstantDetuning(on, -6 * U, 0), "laser")
seq.add(Pulse.ConstantAmplitude(2 * U, sweep, 0), "laser")
seq.add(Pulse.ConstantDetuning(off, 2 * U, 0), "laser")

result = pulser.backends.QutipBackendV2(seq).run()
print(result.final_bitstrings)`,
    },
    access: 'Orion machines are open through Pasqal Cloud, Google Cloud, Microsoft Azure Quantum, OVHcloud and Scaleway. Ruby, Jade and SOL are reached through the centres that host them.',
  },
  reality: {
    proven: [
      { text: 'SOL, an Orion with at least 140 qubits, was inaugurated beside the Leonardo supercomputer in June 2026.', source: 3 },
      { text: '256 atoms acted as a model magnet and settled more slowly than expected, in a range where leading classical methods lose accuracy (preprint, 2026).', source: 4 },
      { text: 'On an upgraded prototype with gates, error-detecting qubits solved 1,000 small equations with smaller errors than bare atoms did (preprint, 2026).', source: 5 },
      { text: 'The lab that led to Pasqal filled 3D arrays of up to 72 atoms without gaps (Nature, 2018).', source: 6 },
    ],
    open: [
      { text: 'Orion is analog. One laser drives every atom at once, so it cannot run an arbitrary list of gates.', source: 0 },
      { text: 'Runs are slow. Orion Beta’s guide promises at least one useful run every four seconds.', source: 1 },
      { text: 'SOL is due to gain gates in 2027. That upgrade has not happened yet.', source: 3 },
      { text: 'Vela, with more than 200 qubits, is expected in 2027. Error-corrected machines are still a roadmap.', source: 0 },
    ],
  },
  emulator: {
    qubits: 140, topology: 'reconfigurable', p1: 0.0004, p2: 0.013, readout: 0.006, gate1ns: 1000, gate2ns: 300, shots: 1000,
    note: 'Orion has no gates. These error rates come from Pasqal’s 2026 prototype with gates: 99.96% for one qubit and a median of 98.7% for two. Readout uses the 0.6% error in setting each atom, as the paper gives no separate readout error. Gate times are our estimates.',
  },
  sources: [
    { title: 'The power of neutral-atom quantum processors', publisher: 'Pasqal brochure', date: 'April 2026', url: 'https://www.pasqal.com/wp-content/uploads/2026/04/2026.04_Pasqal-Quantum-Computing-Processor-Brochure.pdf' },
    { title: 'Orion Beta: technical overview for advanced users', publisher: 'Pasqal', date: 'March 2025', url: 'https://www.pasqal.com/wp-content/uploads/2025/03/Technical-Overview-for-Advanced-Users-Orion-Beta.pdf' },
    { title: 'Pasqal first half 2026 results', publisher: 'The Quantum Insider', date: 'September 2026', url: 'https://thequantuminsider.com/2026/09/24/pasqal-first-half-2026-financial-results/' },
    { title: 'Inauguration of SOL, a new quantum computer', publisher: 'EuroHPC Joint Undertaking', date: 'June 2026', url: 'https://www.eurohpc-ju.europa.eu/inauguration-sol-new-quantum-computer-together-lisa-upgrade-leonardo-supercomputer-2026-06-11_en' },
    { title: 'Exploring the relaxation landscape of a 2D quantum magnet on a 256-qubit processor', publisher: 'arXiv 2608.07178', date: 'August 2026', url: 'https://arxiv.org/abs/2608.07178' },
    { title: 'Benchmarking a machine-learning differential equations solver on a neutral-atom logical processor', publisher: 'arXiv 2605.21276', date: 'May 2026', url: 'https://arxiv.org/abs/2605.21276' },
    { title: 'Synthetic three-dimensional atomic structures assembled atom by atom', publisher: 'Nature 561, 79; arXiv 1712.02727', date: '2018', url: 'https://arxiv.org/abs/1712.02727' },
    { title: 'Pasqal processors and where to reach them', publisher: 'Pasqal documentation', date: '2026', url: 'https://docs.pasqal.com/qpu-emulators/qpus/' },
    { title: 'Pulser tutorial: preparing an antiferromagnetic state', publisher: 'Pulser documentation', date: '2026', url: 'https://pulser.readthedocs.io/en/stable/tutorials/creating.html' },
  ],
};
