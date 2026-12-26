export default {
  tagline: 'A quantum computer made of light, printed in a chip factory.',
  intro: 'Omega is PsiQuantum’s set of photonic chips. Each qubit is one particle of light. No finished computer exists yet: the company is testing linked cabinets of chips in Milpitas, California, and there is no public machine to use.',
  facts: [
    { value: '99.22%', label: 'fidelity when two photon qubits are joined, counting only the photons that arrived', source: 0 },
    { value: '2 K', label: 'working temperature, set by the detectors and not by the photons', source: 0 },
    { value: '250', label: 'chips in each test cabinet, with three cabinets connected by July 2026', source: 1 },
    { value: '300 mm', label: 'wafers, the standard size in modern chip factories', source: 0 },
  ],
  chapters: [
    {
      id: 'cabinet',
      title: 'A cabinet, not a chandelier',
      label: 'Vacuum door',
      body: 'Many quantum computers hang inside a gold, barrel-shaped refrigerator. PsiQuantum uses a stainless steel cabinet about as tall as a person. Red clamps hold the doors shut around a vacuum, so warm air never reaches the chips.',
      specs: [['Height', 'about 1.8 m'], ['Chips inside', 'about 250']],
    },
    {
      id: 'cold',
      title: 'Cold, but not the coldest',
      label: 'Copper backplane',
      body: 'Liquid helium flows through a copper wall at the back and keeps everything near 2 kelvin. The photons don’t need this. The detectors that catch them do, because their wires must be superconducting.',
      specs: [['Temperature', '2 to 4 K'], ['Cooling, PsiQuantum’s figure', 'about 30 W per cabinet']],
    },
    {
      id: 'blade',
      title: 'Chips slide in like servers',
      label: 'Blade',
      body: 'A blade is a cold metal shelf that carries many packaged chips. Hair-thin glass fibres pass light from one package to the next. Flat ribbon cables bring in power and timing.',
      specs: [['Links between chips', 'telecom optical fibre']],
    },
    {
      id: 'package',
      title: 'One chip, ready to plug in',
      label: 'Photonic package',
      body: 'The chip sits beside its circuit board on a metal plate that carries heat away. A strip of fibres lines up with the chip’s edge. A tiny misalignment there would waste light, and lost light is lost data.',
      specs: [['Electrical contacts', 'more than 1,000'], ['Optical connections', 'up to 200'], ['Light lost at best fibre joint', 'about 1.2%']],
    },
    {
      id: 'chip',
      title: 'Omega, magnified',
      label: 'Omega chip',
      body: 'Light runs in raised tracks of silicon nitride. Rings make photons and splitters mix them. Blocks of barium titanate redirect them when a voltage is applied. Folded superconducting wires, in the metal shield, notice each photon land.',
      specs: [['Detector wire', '90 nm wide, 5 nm thick'], ['Best detector design', '98.9% median efficiency']],
    },
    {
      id: 'network',
      title: 'Cabinets joined by fibre',
      label: 'Fibre link',
      body: 'These qubits are already light, so they can leave one chip and enter another without being converted. A commercially useful machine is expected to need about 100 cabinets. Sites are planned near Brisbane and in Chicago.',
      specs: [['Chip-to-chip fidelity', '99.72%'], ['Longest link tested', '250 m']],
    },
  ],
  made: {
    title: 'How the chip is made',
    steps: [
      { title: 'Print the pattern', body: 'GlobalFoundries makes the wafers in Malta, New York. Light projects each layer’s pattern one chip at a time, and the full process takes more than 20 rounds of this.' },
      { title: 'Etch the light tracks', body: 'Etching removes the bare film and leaves narrow ridges. Light stays inside a ridge the way it stays inside a glass fibre, even around bends.' },
      { title: 'Add a superconductor', body: 'A niobium nitride film about 5 nanometres thick goes on, then is cut into a folded wire 90 nanometres wide. One photon is enough to trip it.' },
      { title: 'Grow the switch crystal', body: 'Barium, titanium and oxygen settle as a thin crystal called barium titanate. PsiQuantum grows it in San Jose. A voltage across it changes how fast light passes.' },
      { title: 'Wire it and wall it off', body: 'Metal wiring connects every part. Trenches filled with metal become walls around the detectors, so scattered laser light can’t set them off by mistake.' },
      { title: 'Package the chip', body: 'The chip joins a circuit board on a metal plate. Then a strip of fibres is aligned to its edge, so photons can leave for other chips.' },
    ],
  },
  how: {
    title: 'How single photons compute',
    steps: [
      { title: 'Make a photon, hear its twin', body: 'A laser pulse circles a tiny ring. Now and then it turns into a pair of photons. One hits a detector, and that click says the other one is on its way.' },
      { title: 'Put one photon on two tracks', body: 'Upper track means 0, lower track means 1. A splitter puts the photon on both at once. A heater delays one track, which steers the result at the next splitter.' },
      { title: 'Try many, keep one', body: 'Sources fail most of the time. The plan is to run many side by side and use fast switches to pass on one that worked.' },
      { title: 'Fuse two groups', body: 'One photon from each entangled group meets at a set of splitters, and both are detected. The right pair of clicks links the two groups. The photons themselves are used up.' },
      { title: 'Weave a web and read it', body: 'Repeated fusions knit small rings into one large web. The clicks carry the calculation, and mismatched clicks show where a photon went missing.' },
    ],
  },
  software: {
    title: 'Design the program before the machine exists',
    body: 'You can’t run anything on PsiQuantum hardware today. You can use Construct, its free toolkit for writing programs for future error-corrected machines and working out how large those machines must be.',
    stack: [
      { name: 'Your algorithm', what: 'Written in Python with Workbench, or drawn as blocks in Circuit Designer.' },
      { name: 'Ready-made routines', what: 'More than 100 tested parts, such as adders and phase estimation.' },
      { name: 'Resource Analyzer', what: 'Counts the qubits, the costly gates and the running time, and shows which step dominates.' },
      { name: 'Fusion-based error correction', what: 'The published scheme that turns gates into patterns of photon fusions and clicks.' },
      { name: 'Omega chips and control electronics', what: 'Sources, switches and detectors in cold cabinets. Not open to outside users.' },
    ],
    code: {
      file: 'adder.py',
      source: `# pip install psiqdk
from psiqdk.workbench import QPU, Qubits
from psiqdk.workbench.qre import resource_estimator

# A simulated error-corrected machine
qc = QPU(num_qubits=10)

a = Qubits(4, "a", qc)
b = Qubits(4, "b", qc)
a.write(5)
b.write(6)

a += b  # add b into a, qubit by qubit

# What would this cost on real hardware?
print(resource_estimator(qc).resources())

print(a.read())  # 11`,
    },
    access: 'Construct has been free and open to anyone since May 2026. The hardware is not: outside testing so far has been by DARPA’s evaluators, on site.',
  },
  reality: {
    proven: [
      { text: 'Factory-made chips prepared and measured single-photon qubits with 99.98% fidelity, counting only the photons that were detected.', source: 0 },
      { text: 'Two photons from separate sources interfered with 99.50% visibility, and two qubits were fused with 99.22% fidelity.', source: 0 },
      { text: 'Qubits passed from chip to chip through fibre with 99.72% fidelity. PsiQuantum reports links up to 250 m.', source: 3 },
      { text: 'Three cabinets holding 250 chips each have been connected in Milpitas, as reported in July 2026.', source: 1 },
    ],
    open: [
      { text: 'Loss is the main problem. One published scheme survives about 2.7% loss per photon in total. The switch’s phase shifter alone lost roughly 2.3% in the 2025 paper.', source: 4 },
      { text: 'The headline fidelities leave lost photons out. The 2025 paper lists fast switching networks and repeatable fibre alignment as work still to do.', source: 0 },
      { text: 'We found no published error-corrected qubit and no algorithm run on this hardware. The first linked system was built to test the design, not to run programs.', source: 5 },
      { text: 'Dates are easy to misread. “Operational” in Australia by the end of 2027 means the cooling is ready for hardware, not that a full-size computer is running.', source: 1 },
    ],
  },
  emulator: {
    qubits: 12,
    topology: 'reconfigurable',
    p1: 0.0002,
    p2: 0.0078,
    readout: 0.0002,
    gate1ns: 8,
    gate2ns: 8,
    note: 'PsiQuantum has no public machine and gives no qubit count, so 12 is our choice. Errors come from its 2025 chip paper and ignore lost photons, which would be the larger problem. The paper has no one-qubit gate error, so its error for preparing and measuring a photon stands in. Timing uses that paper’s 125 MHz pulse rate.',
  },
  sources: [
    { title: 'A manufacturable platform for photonic quantum computing', publisher: 'Nature', date: '2025', url: 'https://www.nature.com/articles/s41586-025-08820-7' },
    { title: 'PsiQuantum has a plan to make a massive quantum computer out of light', publisher: 'MIT Technology Review', date: 'July 2026', url: 'https://www.technologyreview.com/2026/07/14/1140356/psiquantum-plan-massive-quantum-computer-out-of-light/amp/' },
    { title: 'Quantum computing: wafer, chip, package, blade, cabinet', publisher: 'PsiQuantum', date: '2026', url: 'https://www.psiquantum.com/quantum-computing' },
    { title: 'PsiQuantum announces Omega', publisher: 'PsiQuantum', date: 'February 2025', url: 'https://www.psiquantum.com/news-import/omega' },
    { title: 'Fusion-based quantum computation', publisher: 'Nature Communications', date: '2023', url: 'https://www.nature.com/articles/s41467-023-36493-1' },
    { title: 'PsiQuantum supercomputer: aiming for a million qubits', publisher: 'IEEE Spectrum', date: '2025', url: 'https://spectrum.ieee.org/psiquantum-supercomputer' },
    { title: 'PsiQuantum makes Construct available to all developers', publisher: 'PsiQuantum', date: 'May 2026', url: 'https://www.psiquantum.com/news-import/psiquantum-makes-construct-ftqc-software-available-to-all-developers' },
    { title: 'psiqdk-workbench package', publisher: 'Python Package Index', date: 'November 2026', url: 'https://pypi.org/project/psiqdk-workbench/' },
    { title: 'PsiQuantum signs $125 million agreement with DARPA', publisher: 'The Quantum Insider', date: 'July 2026', url: 'https://thequantuminsider.com/2026/07/22/psiquantum-signs-125-million-agreement-with-darpa/' },
  ],
};
