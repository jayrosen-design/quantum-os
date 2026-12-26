// Small live charts for the operating system: SVG, thin marks, one axis, a tooltip on every mark.
// Series colours come from CSS variables --c1…--c4 (checked for colour-blind separation on the window surface).
import { el, esc } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, parent) => {
  const n = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  if (parent) parent.append(n);
  return n;
};
const fmt = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : String(+v.toPrecision(3)));

function frame(host, label) {
  host.classList.add('chart');
  host.replaceChildren();
  const root = svg('svg', { role: 'img', 'aria-label': label }, host);
  const tip = el('div.chart-tip', { hidden: true });
  host.append(tip);
  return {
    root,
    tip(x, y, html) {
      if (html === null) { tip.hidden = true; return; }
      tip.hidden = false;
      tip.innerHTML = html;
      const w = host.clientWidth;
      tip.style.left = `${Math.min(w - tip.offsetWidth - 4, Math.max(4, x - tip.offsetWidth / 2))}px`;
      tip.style.top = `${Math.max(0, y - tip.offsetHeight - 10)}px`;
    },
  };
}

/** Axis from min to max in about four steps. An end that is not fixed moves out to a round number. */
function scale(lo, hi, min, max) {
  const rough = (hi - lo) / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = min !== null && max !== null ? rough : ten * [1, 2, 2.5, 5, 10].find((k) => k * ten >= rough * 0.999);
  const a = min ?? Math.floor(lo / step + 1e-6) * step;
  const b = max ?? Math.ceil((hi - a) / step - 1e-6) * step + a;
  return { min: a, max: b, step, digits: Math.min(8, Math.max(0, 2 - Math.floor(Math.log10(step)))) };
}

function yAxis(root, { max, min, step, digits, x0, x1, y0, y1, unit = '' }) {
  for (let v = min; v <= max + step * 1e-6; v += step) {
    const y = y0 - ((y0 - y1) * (v - min)) / (max - min);
    svg('line', { x1: x0, x2: x1, y1: y, y2: y, class: v === min ? 'axis' : 'grid' }, root);
    svg('text', { x: x0 - 6, y: y + 4, 'text-anchor': 'end' }, root).textContent = (Math.abs(v) >= 1000 ? fmt(v) : +v.toFixed(digits)) + unit;
  }
}

/**
 * Bar chart. const c = barChart(host, { label, unit, max, color }); c.set([{ label, value, color?, note? }]).
 * `max` fixes the scale (use 1 for probabilities); otherwise it follows the data.
 */
export function barChart(host, { label = 'Bar chart', unit = '', max = null, color = 'var(--c1)', height = 180, xLabel = '' } = {}) {
  const f = frame(host, label);
  let data = [];
  const draw = () => {
    const w = host.clientWidth;
    if (!w) return;
    f.root.setAttribute('width', w);
    f.root.setAttribute('height', height);
    f.root.replaceChildren();
    const s = scale(0, max ?? Math.max(1e-9, ...data.map((d) => d.value)), 0, max);
    const top = s.max;
    const [x0, x1, y0, y1] = [40, w - 4, height - (xLabel ? 40 : 24), 8];
    yAxis(f.root, { ...s, x0, x1, y0, y1, unit });
    const slot = (x1 - x0) / Math.max(1, data.length);
    const bw = Math.max(1, Math.min(44, slot - 2));
    const every = Math.ceil((Math.max(...data.map((d) => String(d.label).length), 1) * 7.6 + 8) / slot);
    data.forEach((d, i) => {
      const h = Math.max(0, ((y0 - y1) * Math.min(d.value, top)) / top);
      const x = x0 + slot * i + (slot - bw) / 2;
      const r = Math.min(4, bw / 2, h);
      svg('path', { d: `M${x},${y0}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`, style: `fill:${d.color || color}` }, f.root);
      if (i % every === 0) svg('text', { x: x + bw / 2, y: y0 + 16, 'text-anchor': 'middle' }, f.root).textContent = d.label;
      const hit = svg('rect', { x: x0 + slot * i, y: y1, width: slot, height: y0 - y1, fill: 'transparent' }, f.root);
      hit.addEventListener('pointerenter', () => f.tip(x + bw / 2, y0 - h, `<b>${esc(d.label)}</b> ${esc(fmt(d.value) + unit)}${d.note ? `<br>${esc(d.note)}` : ''}`));
      hit.addEventListener('pointerleave', () => f.tip(0, 0, null));
    });
    if (xLabel) svg('text', { x: (x0 + x1) / 2, y: height - 4, 'text-anchor': 'middle' }, f.root).textContent = xLabel;
  };
  new ResizeObserver(draw).observe(host);
  return { set(d) { data = d; draw(); } };
}

/**
 * Line chart. const c = lineChart(host, { label, min, max, xLabel, yLabel });
 * c.set([{ name, color?, dash?, points: [[x, y], …] }], { mark: x? }). Two or more series get a legend.
 */
export function lineChart(host, { label = 'Line chart', min = null, max = null, height = 200, xLabel = '', yLabel = '', unit = '' } = {}) {
  const f = frame(host, label);
  const legend = el('div.chart-legend');
  host.prepend(legend);
  let series = [];
  let opt = {};
  const draw = () => {
    const w = host.clientWidth;
    if (!w) return;
    f.root.setAttribute('width', w);
    f.root.setAttribute('height', height);
    f.root.replaceChildren();
    const all = series.flatMap((s) => s.points);
    const shown = series.length > 1 || yLabel;
    legend.innerHTML = shown ? `${yLabel ? `<span class="y">${esc(yLabel)}</span>` : ''}${series.length > 1 ? series.map((s, i) => `<span><i style="color:${s.color || `var(--c${i + 1})`}"${s.dash ? ' class="dash"' : ''}></i>${esc(s.name)}</span>`).join('') : ''}` : '';
    if (!all.length) return;
    const xs = all.map((p) => p[0]);
    const ys = all.map((p) => p[1]);
    const [xa, xb] = [Math.min(...xs), Math.max(...xs)];
    let lo = min ?? Math.min(...ys);
    let hi = max ?? Math.max(...ys);
    if (hi - lo < 1e-9) { hi += 0.5; lo -= 0.5; }
    const axis = scale(lo, hi, min, max);
    lo = axis.min;
    hi = axis.max;
    const [x0, x1, y0, y1] = [48, w - 8, height - (xLabel ? 38 : 22), 8];
    const X = (x) => x0 + ((x1 - x0) * (x - xa)) / (xb - xa || 1);
    const Y = (y) => y0 - ((y0 - y1) * (y - lo)) / (hi - lo);
    yAxis(f.root, { ...axis, x0, x1, y0, y1, unit });
    [0, 0.25, 0.5, 0.75, 1].forEach((k) => {
      svg('text', { x: x0 + (x1 - x0) * k, y: y0 + 16, 'text-anchor': k === 0 ? 'start' : k === 1 ? 'end' : 'middle' }, f.root).textContent = fmt(xa + (xb - xa) * k);
    });
    if (xLabel) svg('text', { x: (x0 + x1) / 2, y: height - 4, 'text-anchor': 'middle' }, f.root).textContent = xLabel;
    if (opt.mark !== undefined) svg('line', { x1: X(opt.mark), x2: X(opt.mark), y1, y2: y0, class: 'mark' }, f.root);
    series.forEach((s, i) => {
      svg('path', {
        d: s.points.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(''),
        class: 'line', style: `stroke:${s.color || `var(--c${i + 1})`}${s.dash ? ';stroke-dasharray:5 5' : ''}`,
      }, f.root);
    });
    const cross = svg('line', { y1, y2: y0, class: 'cross', visibility: 'hidden' }, f.root);
    const hit = svg('rect', { x: x0, y: y1, width: x1 - x0, height: y0 - y1, fill: 'transparent' }, f.root);
    hit.addEventListener('pointermove', (e) => {
      const px = e.clientX - f.root.getBoundingClientRect().left;
      const x = xa + ((px - x0) / (x1 - x0)) * (xb - xa);
      const near = series.map((s) => s.points.reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b), s.points[0]));
      if (!near[0]) return;
      cross.setAttribute('x1', X(near[0][0]));
      cross.setAttribute('x2', X(near[0][0]));
      cross.setAttribute('visibility', 'visible');
      f.tip(X(near[0][0]), Math.min(...near.filter(Boolean).map((p) => Y(p[1]))), `<b>${esc(fmt(near[0][0]))}</b>${near.map((p, i) => (p ? `<br>${esc(series[i].name)}: ${esc(fmt(p[1]) + unit)}` : '')).join('')}`);
    });
    hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); f.tip(0, 0, null); });
  };
  new ResizeObserver(draw).observe(host);
  return { set(s, o = {}) { series = s; opt = o; draw(); } };
}
