// "How it works": seven ideas, each a full-width scene. Words appear at once; each 3D view starts when it is close.
import { el } from '../core/util.js';
import * as qubit from './qubit.js';
import * as measure from './measure.js';
import * as pair from './pair.js';
import * as waves from './waves.js';
import * as space from './space.js';
import * as fading from './fading.js';
import * as patch from './patch.js';

const SCENES = [qubit, measure, pair, waves, space, fading, patch];

const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
const NOTES = `<div class="cx-notes"><details><summary>What is calculated here, and sources</summary><ul>
<li>Odds, readings, correlations and interference come from a state-vector simulation running on your device. The arrows, tallies and scores are its output.</li>
<li>The water is a real sum of eight circular waves. It stands in for three qubits: the percentages come from a three-qubit circuit, and the two agree to within a few percent.</li>
<li>The CHSH score of an ideal pair reaches 2√2, about 2.83. Ours is counted from up to 40,000 sampled pairs, so it can land a few hundredths either side. In 2023 two superconducting qubits joined by a 30-metre link scored 2.0747 ± 0.0033. ${link('https://pmc.ncbi.nlm.nih.gov/articles/PMC10172133/', 'Storz et al., Nature 2023')}.</li>
<li>Memory counts 16 bytes per number. El Capitan has 5,898,240 GiB, which 49 qubits would pass. ${link('https://hpc.llnl.gov/hardware/compute-platforms/el-capitan', 'Lawrence Livermore National Laboratory')}.</li>
<li>Willow in 2024: average T1 68 µs, T2 89 µs, 42 ns gates, and a 101-qubit memory that lasted 291 µs against 119 µs for its best single qubit. ${link('https://arxiv.org/abs/2408.13687', 'Google Quantum AI, 2024')}.</li>
<li>IonQ Aria, retired in 2026: T1 10 to 100 s, T2 about 1 s, 600 µs two-qubit gates. We draw T1 as 10 s. ${link('https://learn.microsoft.com/en-us/azure/quantum/provider-ionq', 'Azure Quantum')} and ${link('https://ionq.com/posts/july-25-2022-ionq-aria-part-one-practical-performance', 'IonQ')}.</li>
<li>Harvard’s atoms: T1 4 s, T2 1.49 s, 400 ns gates, and moves of about 300 µs. A later array held atoms coherent for 12.6 s. ${link('https://pmc.ncbi.nlm.nih.gov/articles/PMC9021024/', 'Bluvstein et al., Nature 2022')} and ${link('https://arxiv.org/abs/2403.12021', 'Manetsch et al., 2024')}.</li>
<li>“Forgets” means T2, when the arrow is down to about 37% of its length. The curves use the standard T1 and T2 formulas. Gate counts are our arithmetic: time divided by one two-qubit gate.</li>
<li>In the last scene a small arrow shows only whether that qubit has been flipped. In a real patch each qubit is entangled with the rest and has no arrow of its own. After a repair, leftover flips that cancel out as a whole are drawn as back in place. We include bit flips only, and checks that never fail.</li>
</ul></details></div>`;

export function renderConcepts(container) {
  const root = el('div.concepts.dark', { html: SCENES.map((s) => s.html).join('') + NOTES });
  container.append(root);
  const sections = [...root.querySelectorAll('.cx')];
  const open = new Map(); // section → destroy
  const near = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting || open.has(e.target)) return;
    near.unobserve(e.target);
    open.set(e.target, SCENES[sections.indexOf(e.target)].mount(e.target));
  }), { rootMargin: '70% 0px' });
  sections.forEach((s) => near.observe(s));
  return () => {
    near.disconnect();
    open.forEach((destroy) => destroy());
    root.remove();
  };
}
