// Draws the result blocks of commands.js. suggest(text) runs a command when the visitor clicks an example.
import { el, phaseCss } from '../../../core/util.js';

const NS = 'http://www.w3.org/2000/svg';

export function ket(bits, bare = false) {
  return el('span.ket', {}, bare ? '' : '|', [...bits].map((b) => el(b === '1' ? 'b.one' : 'b.zero', {}, b)), bare ? '' : '⟩');
}

/** Flat drawing of a Bloch sphere, seen slightly from above. z up, x towards the viewer, y to the right. */
export function blochDisc({ x, y, z }, label) {
  const eye = ([a, b, c]) => {
    const across = b * 0.88 - a * 0.47;
    const near = a * 0.88 + b * 0.47;
    return [60 + across * 44, 60 - c * 41 + near * 15];
  };
  const [tx, ty] = eye([x, y, z]);
  const len = Math.hypot(x, y, z);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${label}: x ${x.toFixed(2)}, y ${y.toFixed(2)}, z ${z.toFixed(2)}`);
  const color = z > 0.999 ? 'var(--zero)' : z < -0.999 ? 'var(--one)' : '#f3d9ab';
  const a = Math.atan2(ty - 60, tx - 60);
  const wing = (d) => `${(tx - 9 * Math.cos(a + d)).toFixed(1)} ${(ty - 9 * Math.sin(a + d)).toFixed(1)}`;
  svg.innerHTML = `<circle cx="60" cy="60" r="44" fill="#ffffff08" stroke="#ffffff52"/><ellipse cx="60" cy="60" rx="44" ry="15" fill="none" stroke="#ffffff38"/>
    <path d="M60 16V104" stroke="#ffffff30" stroke-dasharray="3 4"/><text x="60" y="11" text-anchor="middle" fill="var(--zero)">0</text><text x="60" y="117" text-anchor="middle" fill="var(--one)">1</text>
    ${len < 0.03 ? '<circle cx="60" cy="60" r="4.500" fill="none" stroke="#f3d9ab" stroke-width="2"/>' : `<path d="M60 60L${tx.toFixed(1)} ${ty.toFixed(1)}" stroke="${color}" stroke-width="3.400" stroke-linecap="round"/><path d="M${tx.toFixed(1)} ${ty.toFixed(1)}L${wing(0.42)}L${wing(-0.42)}Z" fill="${color}" stroke="${color}" stroke-width="1.500" stroke-linejoin="round"/>`}`;
  return el('figure.disc', {}, svg, el('figcaption', {}, label));
}

const signed = (v) => `${v < 0 ? '−' : ' '}${Math.abs(v).toFixed(3)}`;
const MAX_ROWS = 12;

const draw = {
  text: ({ v, tone }) => el(`p.line${tone ? `.${tone}` : ''}`, {}, v),
  code: ({ v }) => el('pre.code', {}, v),
  counts: ({ rows, shots }) => {
    const top = Math.max(...rows.map((r) => r.count));
    const more = rows.length - MAX_ROWS;
    return el(
      'div.counts', { role: 'table', 'aria-label': `Results of ${shots} shots` },
      rows.slice(0, MAX_ROWS).map((r) => el(
        `div.row${r.noise ? '.noise' : ''}`, { role: 'row', title: r.noise ? 'An error: a perfect machine never gives this answer' : null },
        el('span', { role: 'cell' }, ket(r.bits, true)),
        el('span.track', { 'aria-hidden': 'true' }, el('i', { style: `width:${((100 * r.count) / top).toFixed(1)}%` })),
        el('span.num', { role: 'cell' }, r.count.toLocaleString('en-US')),
        el('span.num.pct', { role: 'cell' }, `${(100 * r.p).toFixed(1)}%`),
      )),
      more > 0 ? el('p.line.soft', {}, `and ${more} rarer answer${more === 1 ? '' : 's'}`) : null,
    );
  },
  amps: ({ rows, total }) => el(
    'div.amps', {},
    rows.slice(0, MAX_ROWS).map((r) => el(
      'div.row', {}, ket(r.bits),
      el('span.track', { 'aria-hidden': 'true' }, el('i', { style: `width:${(100 * Math.sqrt(r.p)).toFixed(1)}%;background:${phaseCss(Math.atan2(r.im, r.re))}` })),
      el('span.num', {}, `${signed(r.re)} ${r.im < 0 ? '−' : '+'} ${Math.abs(r.im).toFixed(3)}i`), el('span.num.pct', {}, `${(100 * r.p).toFixed(1)}%`),
    )),
    rows.length > MAX_ROWS ? el('p.line.soft', {}, `and ${rows.length - MAX_ROWS} more of ${total}`) : null,
  ),
  bloch: ({ list }) => el('div.discs', {}, list.map((b) => blochDisc(b, b.label))),
  table: ({ head, rows, run, prefix = '', mark }, { suggest }) => el('div.table', {}, el(
    'table', {}, el('thead', {}, el('tr', {}, head.map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, rows.map((r, k) => el('tr', { class: k === mark ? 'mark' : null }, r.map((c, i) => el('td', {}, i === run ? el('button.eg', { type: 'button', onclick: () => suggest(prefix + c) }, c) : String(c)))))),
  )),
};

export const drawBlock = (block, ctx) => draw[block.t](block, ctx);
