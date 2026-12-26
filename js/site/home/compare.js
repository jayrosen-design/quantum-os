// Six ways to make a qubit: a portrait of each, a chart of gate time against memory time, and what is good and hard.
import { MACHINES } from '../../machines/index.js';
import { esc } from '../../core/util.js';
import { mountPortrait } from './portraits.js';
import { MORE, QUBITS, SOURCES } from './qubits.js';

const FACTS = [['held', 'How it is held'], ['temp', 'Temperature'], ['gate', 'Two-qubit gate'], ['memory', 'Memory'], ['fidelity', 'Two-qubit accuracy']];
const link = ([title, by, url]) => `<li><a href="${url}" rel="noopener" target="_blank">${esc(title)}</a><span>${esc(by)}</span></li>`;
const builders = (id) => MACHINES.filter((m) => m.family === id).map((m) => `<a href="#${m.id}">${esc(m.maker)}</a>`).join('');

const detail = (q) => `
  <h3>${esc(q.name)}</h3>
  <p class="lede">${esc(q.what)}</p>
  <dl>${FACTS.map(([k, label]) => `<div><dt>${label}</dt><dd>${esc(q[k])}</dd></div>`).join('')}</dl>
  <div class="kind-sides"><p><b>Good at</b>${esc(q.good)}</p><p><b>Hard part</b>${esc(q.hard)}</p></div>
  <p class="kind-makers"><span>Built by</span>${builders(q.id)}</p>`;

export const html = `
<section class="band kinds" id="compare">
  <div class="wrap">
    <header>
      <h2>Six ways to make a qubit</h2>
      <p class="lede">Nobody knows yet which will win. The quick ones forget quickly, and the patient ones work slowly.</p>
    </header>
    <fieldset class="kind-row">
      <legend class="sr">Choose a kind of qubit</legend>
      ${QUBITS.map((q, i) => `<label><input type="radio" name="kind" value="${q.id}"${i ? '' : ' checked'}><canvas aria-hidden="true"></canvas><span>${esc(q.short)}</span></label>`).join('')}
    </fieldset>
    <div class="kind-body">
      <figure class="kind-chart">
        <figcaption><b>Speed against memory</b> Further left is faster. Higher up remembers for longer. The dashed lines show how many gates fit before the memory fades. The topological points show readings on a 2025 device, as no gate has been shown.</figcaption>
        <div class="kind-plot"></div>
      </figure>
      <div class="kind-detail"></div>
    </div>
    <p class="kind-others">Other builders worth knowing: Alice &amp; Bob, Fujitsu, Origin Quantum and Oxford Quantum Circuits make superconducting circuits, Alpine Quantum Technologies traps ions, Quandela works with photons, and Diraq and Quantum Motion with spins in silicon. D-Wave’s superconducting machine anneals instead of running gates, so these gate figures do not describe it.</p>
    <details>
      <summary>All the figures in a table</summary>
      <div class="kind-table" tabindex="0" role="region" aria-label="Table of the six kinds of qubit"><table>
        <thead><tr><th scope="col">Qubit</th>${FACTS.map(([, label]) => `<th scope="col">${label}</th>`).join('')}<th scope="col">Good at</th><th scope="col">Hard part</th></tr></thead>
        <tbody>${QUBITS.map((q) => `<tr><th scope="row">${esc(q.name)}</th>${FACTS.map(([k]) => `<td>${esc(q[k])}</td>`).join('')}<td>${esc(q.good)}</td><td>${esc(q.hard)}</td></tr>`).join('')}</tbody>
      </table></div>
    </details>
    <details class="kind-sources">
      <summary>Where the numbers come from</summary>
      <p>These are strong published results, mostly on a few qubits in a laboratory or from the maker’s own tests. A full machine does less well. Memory is measured in different ways in different papers, so compare powers of ten, not digits. We checked them in December 2026.</p>
      ${QUBITS.map((q) => `<h4>${esc(q.name)}</h4><ul>${q.cite.map((c) => link(SOURCES[c])).join('')}</ul>`).join('')}
      <h4>The refrigerator and the other builders</h4><ul>${MORE.map(link).join('')}</ul>
    </details>
  </div>
</section>`;

// Chart: both axes are powers of ten, in seconds.
const X = [-8, -3];
const Y = [-5, 4];
const XT = [[-8, '10 ns'], [-7, '100 ns'], [-6, '1 µs'], [-5, '10 µs'], [-4, '100 µs'], [-3, '1 ms']];
const YT = [[-5, '10 µs'], [-3, '1 ms'], [0, '1 s'], [Math.log10(60), '1 min'], [Math.log10(3600), '1 hour']];

function plot(w, h, chosen) {
  const small = w < 520;
  const box = { l: 62, r: 14, t: 14, b: 58 };
  const px = (s) => box.l + ((Math.log10(s) - X[0]) / (X[1] - X[0])) * (w - box.l - box.r);
  const py = (s) => h - box.b - ((Math.log10(s) - Y[0]) / (Y[1] - Y[0])) * (h - box.t - box.b);
  const [x0, x1, y0, y1] = [px(1e-8), px(1e-3), py(1e-5), py(1e4)];
  const tilt = (-Math.atan2(py(1e-5) - py(1e-4), px(1e-7) - px(1e-8)) * 180) / Math.PI;
  const steps = (n, text, at, dy) => {
    const a = Math.max(1e-8, 1e-5 / n);
    return `<line class="ref" x1="${px(a)}" y1="${py(a * n)}" x2="${x1}" y2="${py(1e-3 * n)}"/>
      <text class="ref-name" text-anchor="middle" transform="translate(${px(at)} ${py(at * n)}) rotate(${tilt})" y="${dy}">${text}</text>`;
  };
  const marks = QUBITS.filter((q) => q.band || q.line).map((q) => {
    let shape;
    let label;
    if (q.band) {
      const [a, b, c, d] = q.band;
      const [l, r, t, bt] = [px(a), px(b), py(d), py(c)];
      const pad = Math.max(0, (24 - (r - l)) / 2);
      shape = `<rect x="${l - pad}" y="${t}" width="${r - l + pad * 2}" height="${bt - t}" rx="${Math.min(12, (r - l) / 2 + pad)}"/>`;
      if (q.id === 'superconducting') label = `<text x="${x0 + 6}" y="${bt + (small ? 15 : 22)}">${q.short}</text>`;
      else if (small && q.id === 'atom') label = `<text x="${(l + r) / 2}" y="${t - 11}" text-anchor="middle">${q.short}</text>`;
      else if (q.tag === 'left') label = `<text x="${l - pad - 9}" y="${(t + bt) / 2 + 5}" text-anchor="end">${q.short}</text>`;
      else label = `<text x="${r + pad + 9}" y="${(t + bt) / 2 + 5}">${q.short}</text>`;
    } else {
      const [[a, b], [c, d]] = q.line;
      shape = `<line x1="${px(a)}" y1="${py(b)}" x2="${px(c)}" y2="${py(d)}"/><circle cx="${px(a)}" cy="${py(b)}" r="8"/><circle cx="${px(c)}" cy="${py(d)}" r="8"/>`;
      label = small ? `<text x="${px(a) + 14}" y="${py(b) + 4}">${q.short}</text>` : `<text x="${px(c) + 16}" y="${py(d) + 5}">${q.short}</text>`;
    }
    return `<g class="mark${q.line ? ' hollow' : ''}${q.id === chosen ? ' on' : ''}" data-id="${q.id}"><title>${esc(q.name)}. Gate: ${esc(q.gate)}. Memory: ${esc(q.memory)}.</title>${shape}${label}</g>`;
  }).join('');
  return `<svg width="${w}" height="${h}" role="img" aria-label="Chart of gate time against memory time. The table below has every value.">
    <path class="void" d="M${px(1e-5)} ${py(1e-5)}L${x1} ${py(1e-3)}V${y0}Z"/>
    ${XT.map(([k]) => `<line class="grid" x1="${px(10 ** k)}" x2="${px(10 ** k)}" y1="${y1}" y2="${y0}"/>`).join('')}
    ${YT.map(([k, t]) => `<line class="grid" x1="${x0}" x2="${x1}" y1="${py(10 ** k)}" y2="${py(10 ** k)}"/><text class="tick" x="${x0 - 10}" y="${py(10 ** k) + 5}" text-anchor="end">${t}</text>`).join('')}
    ${XT.filter((_, i) => !small || i % 2 === 0).map(([k, t]) => `<text class="tick" x="${px(10 ** k)}" y="${y0 + 22}" text-anchor="middle">${t}</text>`).join('')}
    <text class="axis" x="${x1}" y="${h - 8}" text-anchor="end">Time for one two-qubit gate</text>
    <text class="axis" x="${x0 + 8}" y="${y1 + 16}">Memory</text>
    ${steps(1e6, '1 million gates fit', small ? 1e-5 : 1.6e-5, -9)}
    ${steps(1e3, '1,000 gates fit', small ? 1.6e-4 : 2.4e-4, -9)}
    ${steps(1, '1 gate fits', small ? 2.2e-4 : 3e-4, -9)}
    ${marks}
    ${chosen === 'photon' ? `<text class="lost" x="${small ? x0 + 8 : x1 - 8}" y="${small ? y1 + 42 : y0 - 10}"${small ? '' : ' text-anchor="end"'}>${small ? 'No photons here' : 'Photons don’t fit on this chart'}</text>` : ''}
  </svg>`;
}

export function mount(section) {
  const host = section.querySelector('.kind-plot');
  const panel = section.querySelector('.kind-detail');
  const labels = [...section.querySelectorAll('.kind-row label')];
  let chosen = QUBITS[0].id;
  const draw = () => {
    const { width, height } = host.getBoundingClientRect();
    if (width) host.innerHTML = plot(Math.round(width), Math.round(height), chosen);
  };
  const choose = (id) => {
    chosen = id;
    section.querySelector(`input[value=${id}]`).checked = true;
    panel.innerHTML = detail(QUBITS.find((q) => q.id === id));
    draw();
  };
  section.querySelector('.kind-row').addEventListener('change', (e) => choose(e.target.value));
  host.addEventListener('click', (e) => { const mark = e.target.closest('.mark'); if (mark) choose(mark.dataset.id); });
  const size = new ResizeObserver(draw);
  size.observe(host);
  choose(chosen);

  // the sculptures are made when the row comes near, one after another
  const views = [];
  let timer = 0;
  const make = () => {
    const i = views.length;
    views.push(mountPortrait(labels[i].querySelector('canvas'), QUBITS[i].id));
    if (views.length < QUBITS.length) timer = setTimeout(make, 60);
  };
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); make(); } }, { rootMargin: '60% 0px' });
  near.observe(labels[0]);

  return () => { clearTimeout(timer); near.disconnect(); size.disconnect(); views.forEach((v) => v.destroy()); };
}
