// Intel: Tunnel Falls (2023), still the chip Intel's quantum page leads with in late 2026.
export default {
  tagline: 'Twelve electron spins, held on a chip made like any other.',
  intro: 'Tunnel Falls came out in 2023 as a research chip for universities and national labs. Intel makes it on the same kind of production line as ordinary processors. Newer chips on its 18A process are in development.',
  facts: [
    { value: '12', label: 'quantum dots in a row, for up to 12 qubits', source: 0 },
    { value: '24,000', label: 'test devices on every wafer, and more', source: 0 },
    { value: '96%', label: 'of the 12-dot devices tested on a wafer worked fully', source: 1 },
    { value: '99.9%', label: 'accuracy of one-qubit steps on a tested pair of qubits', source: 1 },
  ],
  chapters: [
    {
      id: 'wafer',
      title: 'It starts as a full wafer',
      label: 'One test chip',
      body: 'Tunnel Falls is printed on 300 millimetre silicon wafers, the size used for laptop and server chips. Each rectangle is a complete test chip. A wafer carries more than 24,000 devices, with 1,230 versions of the 12-dot design.',
      specs: [['Wafer', '300 mm across'], ['Made at', 'Intel’s D1 factory']],
    },
    {
      id: 'chip',
      title: 'Tunnel Falls',
      label: 'Qubit chip',
      body: 'One die is cut out and wired to a board so it can go into a refrigerator. Beside it here sits Pando Tree, a control chip that works at the same temperature. The qubits fill a strip too small to see.',
      specs: [['Dots in a row', '12'], ['Charge sensors', '4'], ['Tested at', '20 mK']],
    },
    {
      id: 'array',
      title: 'Twenty-five gates in a row',
      label: 'Plunger gate',
      body: 'Zoom in and you find metal fingers, 45 to 100 nanometres apart. Brass-coloured ones, called plungers, pull electrons in. Steel-blue ones, called barriers, keep them apart. Four sensors watch from the other side.',
    },
    {
      id: 'dots',
      title: 'A well for one electron',
      label: 'One electron',
      body: 'Cut along the row and the wells appear. Electrons are trapped in a sheet of silicon three to ten nanometres thick, between layers of silicon-germanium. Each plunger holds one apart from its neighbours. Its spin is the qubit.',
      specs: [['Silicon sheet', '3 to 10 nm'], ['Gate spacing', '45 to 100 nm']],
    },
    {
      id: 'magnet',
      title: 'A magnet to tell them apart',
      label: 'Cobalt magnet',
      body: 'Two pieces of cobalt sit above the gates. Their field changes a little from dot to dot, so each electron answers to its own microwave frequency. One shared wire can then steer any of the twelve.',
      specs: [['Closest frequencies', '14.8 MHz apart']],
    },
    {
      id: 'cold',
      title: 'Control chips in the cold',
      label: 'Horse Ridge II',
      body: 'Every gate needs a voltage, and a million wires won’t fit in a refrigerator. Intel’s answer is two chips. Horse Ridge II makes the signals at 4 kelvin. Pando Tree, beside the qubits, shares them among up to 64 connections.',
      specs: [['Horse Ridge II', '4 K'], ['Pando Tree', '10 to 20 mK']],
    },
  ],
  made: {
    title: 'Made on a normal chip line',
    steps: [
      { title: 'Grow the silicon sheet', body: 'Silicon-germanium goes on the wafer, then a sheet of silicon a few nanometres thick, then more silicon-germanium. The best wafers use silicon-28, whose atoms have no magnetism of their own.' },
      { title: 'Print with extreme ultraviolet', body: 'Lenses would absorb this light, so mirrors carry it to the wafer. One exposure at a time prints every fine gate, rectangle by rectangle.' },
      { title: 'Swap soft lines for metal', body: 'The first gates are only placeholders. They are etched away, metal fills the gaps, and a spinning pad polishes the top flat. Ordinary transistors are made this way too.' },
      { title: 'Add wires and a magnet', body: 'Copper lines fan out from the gates. For chips that will be steered by microwaves, cobalt magnets go on top.' },
      { title: 'Test the whole wafer cold', body: 'A robotic prober holds the wafer near 1 kelvin and touches needles to one device after another. It finds bad chips before anyone packages them.' },
      { title: 'Cut, mount and wire', body: 'The wafer is cut into dies. A good one is fixed to a circuit board, and fine metal wires join the two.' },
    ],
  },
  how: {
    title: 'Computing with one electron each',
    steps: [
      { title: 'Catch an electron', body: 'Voltages shape hills and wells in the silicon. Lower a hill and a single electron slips in. The current through a nearby sensor drops each time one arrives.' },
      { title: 'Turn its spin', body: 'A microwave shakes the electron from side to side in the magnet’s uneven field. At the right frequency its spin turns from up to down. Its neighbour, tuned differently, ignores it.' },
      { title: 'Let two spins meet', body: 'Lower the hill between two electrons for about ten billionths of a second and their clouds overlap. Their spins trade places in part, and the pair becomes entangled.' },
      { title: 'Turn spin into charge', body: 'Tip the wells. Opposite spins may share one dot, so the electron moves and the sensor notices. Matching spins may not, so it stays where it is.' },
    ],
  },
  software: {
    title: 'A C++ kit with a simulated chip',
    body: 'You write quantum routines inside ordinary C++. The kit can run them on a perfect simulator, or on a model of Intel’s own quantum dots. It doesn’t yet reach a real Intel chip.',
    stack: [
      { name: 'Your program', what: 'C++ or Python, with quantum routines marked as kernels.' },
      { name: 'Compiler', what: 'Built on LLVM. It turns each kernel into the steps a chip can do.' },
      { name: 'Runtime', what: 'Passes numbers back and forth between the quantum part and the rest.' },
      { name: 'Simulators', what: 'State vector, Clifford, tensor network, or a model of quantum dots.' },
      { name: 'Quantum dot chip, planned', what: 'Voltage and microwave pulses on the gates.' },
    ],
    code: {
      file: 'ghz.cpp',
      source: `#include <clang/Quantum/quintrinsics.h>
#include <quantum_full_state_simulator_backend.h>
const int N = 4;
qbit q[N];

quantum_kernel void ghz() {
  for (int i = 0; i < N; i++) PrepZ(q[i]);
  H(q[0]);
  for (int i = 0; i < N - 1; i++) CNOT(q[i], q[i + 1]);
}

int main() {
  iqsdk::IqsConfig settings(N, "noiseless");
  iqsdk::FullStateSimulator device(settings);
  if (iqsdk::QRT_ERROR_SUCCESS != device.ready()) return 1;
  std::vector<std::reference_wrapper<qbit>> ids;
  for (int i = 0; i < N; ++i) ids.push_back(std::ref(q[i]));
  ghz();
  auto shots = device.getSamples(1000, ids);
  for (const auto &r : iqsdk::FullStateSimulator::samplesToHistogram(shots))
    std::cout << r.first << " : " << r.second << std::endl;
}`,
    },
    access: 'The kit comes as a Docker image and is also installed on qBraid. Tunnel Falls chips go to partner labs, not to the public.',
  },
  reality: {
    proven: [
      { text: 'All 12 qubits of one Tunnel Falls device were tuned up and each was steered on its own, at 20 thousandths of a degree above absolute zero.', source: 0 },
      { text: 'Across one wafer, 223 of 232 twelve-dot devices worked fully. This is peer reviewed, in Nature.', source: 1 },
      { text: 'Two qubits made from three electrons each ran side by side on six dots. Their two-qubit CNOT step was 97.6% accurate, or 96.7% when its pulses overlapped. This is a preprint from Intel’s own team.', source: 2 },
      { text: 'A control chip worked in the same cold stage as Tunnel Falls and fed up to 64 of its connections, Intel reports.', source: 3 },
    ],
    open: [
      { text: 'Two-qubit steps still go wrong about 2.5% of the time. The same preprint says error correction will need less than 0.1%.', source: 2 },
      { text: 'The successor promised for 2024 has not been named. Intel now describes a special version of its 18A process, called 18A-Q, for the next chips.', source: 4 },
      { text: 'With Hitachi, the aim is a prototype with 100 qubits in fiscal 2028 and 1,000 in fiscal 2030. These are plans, not results.', source: 5 },
      { text: 'Intel agreed to buy the software company Classiq in October 2026. The deal is expected to close in the first half of 2027.', source: 6 },
    ],
  },
  emulator: {
    qubits: 12,
    topology: 'linear',
    p1: 0.001,
    p2: 0.0245,
    readout: 0.07,
    gate1ns: 830,
    gate2ns: 600,
    note: 'Pieced together from separate Intel devices. One-qubit error is from Nature 2024. Two-qubit error is the CNOT of a 2025 preprint that used three electrons per qubit. Readout is worked out from the 86.4% two-qubit starting state in the same preprint. The one-qubit time follows from a 600 kHz spin rotation, and the two-qubit time is an estimate.',
  },
  sources: [
    { title: '12-spin-qubit arrays fabricated on a 300 mm semiconductor manufacturing line', publisher: 'Intel, arXiv:2410.16583', date: '2024', url: 'https://arxiv.org/abs/2410.16583' },
    { title: 'Probing single electrons across 300-mm spin qubit wafers', publisher: 'Nature 629, 80', date: '2024', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11062914/' },
    { title: 'Operating two exchange-only qubits in parallel (preprint)', publisher: 'Intel, arXiv:2504.01191', date: '2025', url: 'https://arxiv.org/abs/2504.01191' },
    { title: 'Intel debuts new chip focused on addressing quantum computing’s wiring bottleneck', publisher: 'The Quantum Insider', date: 'June 2024', url: 'https://thequantuminsider.com/2024/06/21/intel-debuts-new-chip-focused-on-addressing-quantum-computings-wiring-bottleneck/' },
    { title: 'Intel bets on Classiq acquisition to turn quantum efforts into commercially viable business', publisher: 'Tom’s Hardware', date: 'November 2026', url: 'https://www.tomshardware.com/tech-industry/quantum-computing/intel-bets-on-classiq-acquisition-to-turn-quantum-efforts-into-commercially-viable-business-deal-positions-company-as-leading-vendor-of-qubit-chips-acquisition-to-close-by-the-first-half-of-2027' },
    { title: 'Intel 18A gains external adopter: Hitachi for silicon quantum chip project', publisher: 'TrendForce', date: 'July 2026', url: 'https://www.trendforce.com/news/2026/07/27/news-intel-18a-gains-external-adopter-hitachi-for-silicon-quantum-chip-project-1000-qubit-system-targeted-for-fy2030/' },
    { title: 'Intel and Classiq to accelerate scalable quantum computing', publisher: 'Intel', date: 'October 2026', url: 'https://www.intel.com/content/www/us/en/newsroom/news/corporate/intel-classiq-accelerate-scalable-quantum-computing.html' },
    { title: 'Intel’s new chip to advance silicon spin qubit research', publisher: 'Intel', date: 'June 2023', url: 'https://www.intc.com/news-events/press-releases/detail/1626/intels-new-chip-to-advance-silicon-spin-qubit-research' },
    { title: 'Lenses and mirrors', publisher: 'ASML', date: 'accessed December 2026', url: 'https://www.asml.com/en/technology/lithography-principles/lenses-and-mirrors' },
    { title: 'Quantum computing', publisher: 'Intel', date: 'accessed December 2026', url: 'https://www.intel.com/content/www/us/en/research/quantum-computing.html' },
    { title: 'Intel Quantum SDK overview', publisher: 'Intel', date: 'accessed December 2026', url: 'https://www.intel.com/content/www/us/en/developer/tools/quantum-sdk/overview.html' },
    { title: 'A tour of GHZ examples, Intel Quantum SDK documentation', publisher: 'Intel', date: 'accessed December 2026', url: 'https://intel.github.io/quantum-sdk-docs/tutorial/tutorials.html' },
  ],
};
