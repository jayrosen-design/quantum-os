// The Bloch OS icon set, drawn by hand on a 120-unit grid. Every tile shares one shape, one light from above and one
// shadow; the picture on it shows what the app does. icon(id) returns an SVG string that scales to any size.
const TILE = 'M60 3C101 3 117 19 117 60S101 117 60 117 3 101 3 60 19 3 60 3Z';
let uid = 0;

/** Path of a sine wave: from x0 to x1 around y. */
const wave = (x0, x1, y, amp, length, phase = 0) => Array.from({ length: 49 }, (_, i) => {
  const x = x0 + ((x1 - x0) * i) / 48;
  return `${i ? 'L' : 'M'}${x.toFixed(1)} ${(y - amp * Math.sin(((x - x0) / length) * Math.PI * 2 + phase)).toFixed(1)}`;
}).join('');

const ticks = (r0, r1, count) => Array.from({ length: count }, (_, i) => {
  const a = (i / count) * Math.PI * 2;
  const p = (r) => `${(60 + Math.sin(a) * r).toFixed(1)} ${(60 - Math.cos(a) * r).toFixed(1)}`;
  return `M${p(r0)}L${p(r1)}`;
});

function funnel() {
  const radius = (y) => 11 + 0.0205 * (y - 60) ** 2;
  const rings = [22, 31, 40, 49, 60, 71, 80, 89, 98].map((y) => {
    const rx = radius(y);
    const near = 1 - Math.abs(y - 60) / 60;
    return `<ellipse cx="60" cy="${y}" rx="${rx.toFixed(1)}" ry="${(rx * 0.3).toFixed(1)}" stroke-width="${(1.6 + near * 1.6).toFixed(1)}" opacity="${(0.5 + near * 0.5).toFixed(2)}"/>`;
  }).join('');
  const spokes = [-0.92, -0.55, 0, 0.55, 0.92].map((k) => {
    const pts = Array.from({ length: 27 }, (_, i) => {
      const y = 22 + (i / 26) * 76;
      const r = radius(y);
      return `${i ? 'L' : 'M'}${(60 + k * r).toFixed(1)} ${(y + Math.sqrt(1 - k * k) * r * 0.3).toFixed(1)}`;
    }).join('');
    return `<path d="${pts}" stroke-width="1.7" opacity=".62"/>`;
  }).join('');
  return rings + spokes;
}

/** A closed curve that passes over and under itself: short pieces, drawn from the back to the front. */
function threads(at, count, colour, width, edge) {
  const pieces = Array.from({ length: count }, (_, i) => {
    const pts = [0, 0.5, 1.12].map((d) => at((i + d) / count));
    const d = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
    return { z: pts[1][2], svg: `<path d="${d}" stroke="${edge}" stroke-width="${width + 4}"/><path d="${d}" stroke="${colour(i / count, pts[1][2])}" stroke-width="${width}" stroke-linecap="round"/>` };
  });
  return `<g fill="none">${pieces.sort((a, b) => a.z - b.z).map((q) => q.svg).join('')}</g>`;
}
const trefoil = (u) => {
  const t = 2 * Math.PI * u;
  return [60 + 13.2 * (Math.sin(t) + 2 * Math.sin(2 * t)), 57 + 13.2 * (Math.cos(t) - 2 * Math.cos(2 * t)), -Math.sin(3 * t)];
};
/** The first eight rows of a Sierpinski triangle: the shape of the damage in Quantum Echo. */
const HEAP = Array.from({ length: 8 }, (_, r) => Array.from({ length: r + 1 }, (__, k) => [60 + (k - r / 2) * 11.4, 22 + r * 10.8, r, k]).filter(([, , , k]) => (k & (r - k)) === 0)).flat();

// tile: [top colour, bottom colour]. art(ref) returns the picture; ref('name') points at one of `paint`.
const ICONS = {
  composer: {
    tile: ['#fdf8ec', '#ddcfb4'],
    paint: { gate: ['#ff8b63', '#d9431c'], blue: ['#5487ff', '#1e49d2'] },
    art: (ref) => `
      <g stroke="#4b453d" stroke-width="4.5" stroke-linecap="round"><path d="M17 43H103"/><path d="M17 79H103"/></g>
      <g filter="${ref('drop')}">
        <rect x="26" y="25" width="36" height="36" rx="9" fill="${ref('gate')}"/>
        <path d="M37.500 34v18M50.500 34v18M37.500 43h13" stroke="#fff" stroke-width="4.500" stroke-linecap="round" fill="none"/>
        <path d="M83 43V79" stroke="#2f5fe4" stroke-width="5"/>
        <circle cx="83" cy="43" r="8" fill="${ref('blue')}"/>
        <circle cx="83" cy="79" r="15.500" fill="${ref('blue')}"/>
        <path d="M83 71v16M75 79h16" stroke="#fff" stroke-width="4.200" stroke-linecap="round"/>
      </g>`,
  },
  teleport: {
    tile: ['#2fbda8', '#075f5a'],
    paint: { ball: ['r', '#ffffff', '#ffe9c9', '#e39a52'], pad: ['#0b4a47', '#06302f'] },
    art: (ref) => `
      <ellipse cx="34" cy="92" rx="21" ry="6.500" fill="${ref('pad')}" opacity=".55"/>
      <ellipse cx="84" cy="92" rx="23" ry="7" fill="${ref('pad')}" opacity=".8"/>
      <circle cx="34" cy="66" r="17" fill="#ffffff1f" stroke="#d9fff7" stroke-width="3.600" stroke-dasharray="6.200 5.940" stroke-linecap="round"/>
      <g fill="#eafffb"><circle cx="38" cy="38" r="2.200" opacity=".55"/><circle cx="47" cy="29.500" r="2.800" opacity=".7"/><circle cx="58" cy="26" r="3.400" opacity=".85"/><circle cx="69.500" cy="29" r="4"/></g>
      <g filter="${ref('drop')}"><circle cx="84" cy="64" r="22" fill="${ref('ball')}"/></g>`,
  },
  wormhole: {
    tile: ['#5c3017', '#120805'],
    paint: { ring: ['#ffd9a0', '#e06d1c'], bead: ['r', '#ffffff', '#a9c4ff', '#2f62f0'], halo: ['r', '#ff9c4488', '#ff8a2c22', '#ff8a2c00'] },
    art: (ref) => `
      <circle cx="60" cy="60" r="46" fill="${ref('halo')}"/>
      <ellipse cx="60" cy="22" rx="40.600" ry="12.200" fill="#150703" opacity=".7"/>
      <g fill="none" stroke="${ref('ring')}">${funnel()}</g>
      <g filter="${ref('drop')}"><circle cx="60" cy="62" r="9.500" fill="${ref('bead')}"/></g>`,
  },
  timecrystal: {
    tile: ['#e4f4fa', '#8ebfd4'],
    paint: {},
    art: (ref) => {
      const t = ticks(41, 48.5, 12);
      return `
      <g fill="none" stroke-linecap="round" stroke-width="4.600">
        <path d="${t.filter((_, i) => i % 2 === 0).join('')}" stroke="#0f4a62"/>
        <path d="${t.filter((_, i) => i % 2).join('')}" stroke="#fff"/>
      </g>
      <g filter="${ref('drop')}">
        <path d="M60 23L82 41V76L60 97L38 76V41Z" fill="#2a8fb5"/>
        <path d="M60 23L82 41L68 46H52L38 41Z" fill="#e9fbff"/>
        <path d="M60 23L68 46H52Z" fill="#bfeaf7"/>
        <path d="M38 41L52 46V72L38 76Z" fill="#9adcf0"/>
        <path d="M52 46H68V72H52Z" fill="#54b8d8"/>
        <path d="M68 46L82 41V76L68 72Z" fill="#1d7597"/>
        <path d="M38 76L52 72L60 97Z" fill="#48a9ca"/>
        <path d="M52 72H68L60 97Z" fill="#2687ab"/>
        <path d="M68 72L82 76L60 97Z" fill="#0f5a78"/>
        <path d="M54.500 49.500V68" stroke="#fff" stroke-width="2.200" stroke-linecap="round" opacity=".85"/>
      </g>`;
    },
  },
  waves: {
    tile: ['#3f78b4', '#0b2039'],
    paint: { wall: ['#f1ead9', '#b9ad93'], dot: ['r', '#ffffff', '#ffe2a8', '#f0a13a'] },
    art: (ref) => `
      <g fill="none" stroke-linecap="round" stroke-width="4.400">${[43, 77].flatMap((y) => [13, 24, 35, 46].map((r, i) => `<path d="M${54 + r * 0.42} ${y - r * 0.91}A${r} ${r} 0 0 1 ${54 + r * 0.42} ${y + r * 0.91}" stroke="${i % 2 ? '#ffb347' : '#9fc6ff'}" opacity="${1 - i * 0.17}"/>`)).join('')}
        <path d="M17 34V86M30 34V86" stroke="#9fc6ff" opacity=".8"/></g>
      <g filter="${ref('drop')}" fill="${ref('wall')}"><rect x="44" y="12" width="10" height="24" rx="4"/><rect x="44" y="50" width="10" height="20" rx="4"/><rect x="44" y="84" width="10" height="24" rx="4"/></g>
      <g filter="${ref('drop')}"><circle cx="99" cy="60" r="7.500" fill="${ref('dot')}"/></g>`,
  },
  orbital: {
    tile: ['#eef1f8', '#aab6cf'],
    paint: { lobe: ['r', '#d7e4ff', '#5b8cff', '#1f44b4'], ring: ['r', '#ffe6ad', '#eda72c', '#9a5a05'], core: ['r', '#ffffff', '#fff4dc', '#ffc96b'] },
    art: (ref) => `
      <g filter="${ref('drop')}">
        <path d="M60 60C38 46 36 15 60 15S82 46 60 60Z" fill="${ref('lobe')}"/>
        <path d="M60 60C38 74 36 105 60 105S82 74 60 60Z" fill="${ref('lobe')}"/>
        <path d="M60 48C88 48 104 52 104 60S88 72 60 72 16 68 16 60 32 48 60 48Z" fill="${ref('ring')}"/>
        <path d="M46 47C40 34 44 18 60 18" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" opacity=".65"/>
      </g>
      <circle cx="60" cy="60" r="5.500" fill="${ref('core')}"/>`,
  },
  vortex: {
    tile: ['#2c7682', '#05171b'],
    paint: { halo: ['r', '#9ff0ea55', '#5cc9cf1f', '#5cc9cf00'] },
    art: (ref) => `
      <circle cx="60" cy="60" r="50" fill="${ref('halo')}"/>
      <g filter="${ref('drop')}">${threads(trefoil, 72, (u, z) => `hsl(${((u * 3 * 360) % 360).toFixed(0)} 78% ${(66 + 8 * z).toFixed(0)}%)`, 9, '#06232a')}</g>`,
  },
  hofstadter: {
    tile: ['#4b4954', '#131217'],
    paint: { blue: ['#5f97ff', '#1f56d8'], red: ['#ff7a4d', '#cf3413'] },
    art: (ref) => {
      const wing = (fill, turn) => `<path d="M57 57C57 44 50 37 40 34C31 31 22 25 17 18C16 34 22 50 57 57Z" fill="${fill}" transform="${turn}"/>`;
      const small = (fill, turn) => `<path d="M17 36C19 49 27 56 40 58.500C27 58.500 19 58 14 57C14 50 15 43 17 36Z" fill="${fill}" transform="${turn}"/><path d="M50 34C53 37 56 41 57 47V31C55 33 53 34 50 34Z" fill="#ffd23f" transform="${turn}"/>`;
      const [a, b, c, d] = ['', 'translate(120 0) scale(-1 1)', 'translate(0 120) scale(1 -1)', 'translate(120 120) scale(-1 -1)'];
      return `<g filter="${ref('drop')}">${wing(ref('red'), a)}${wing(ref('blue'), b)}${wing(ref('blue'), c)}${wing(ref('red'), d)}${small('#ffb02e', a)}${small('#35d0c4', b)}${small('#35d0c4', c)}${small('#ffb02e', d)}</g>`;
    },
  },
  echo: {
    tile: ['#fdfbf6', '#d3cabb'],
    paint: { x: ['r', '#ffc9bd', '#e8432a', '#96200d'], z: ['r', '#c4eef0', '#1c8b97', '#07434c'] },
    art: (ref) => `<g filter="${ref('drop')}">${HEAP.map(([x, y, r]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.900" fill="${ref(r % 2 ? 'z' : 'x')}"/>`).join('')}</g>`,
  },
  braid: {
    tile: ['#e6eff1', '#8ba7af'],
    paint: {},
    art: (ref) => {
      const rope = (side) => (u) => [60 + side * 21 * Math.cos(3 * Math.PI * u), 15 + 90 * u, side * Math.sin(3 * Math.PI * u)];
      const two = (u) => (u < 0.5 ? rope(1)(u * 2) : rope(-1)(Math.min(1, u * 2 - 1)));
      return `<g filter="${ref('drop')}">${threads(two, 84, (u, z) => (u < 0.5 ? `hsl(352 72% ${(47 + 8 * z).toFixed(0)}%)` : `hsl(187 78% ${(33 + 7 * z).toFixed(0)}%)`), 14, '#dfe9ec')}</g>`;
    },
  },
  molecule: {
    tile: ['#5cc07a', '#12633a'],
    paint: { o: ['r', '#ffd2c2', '#f4673f', '#a92f10'], h: ['r', '#ffffff', '#f3f1ea', '#aeb4a8'], bond: ['#eef3ea', '#a9bda9'] },
    art: (ref) => `
      <g fill="#d9ffe2" opacity=".16"><ellipse cx="60" cy="58" rx="45" ry="33"/><ellipse cx="60" cy="54" rx="33" ry="27"/></g>
      <g filter="${ref('drop')}">
        <path d="M60 46L29 83M60 46L91 83" stroke="${ref('bond')}" stroke-width="9.500" stroke-linecap="round" fill="none"/>
        <circle cx="29" cy="83" r="13.500" fill="${ref('h')}"/>
        <circle cx="91" cy="83" r="13.500" fill="${ref('h')}"/>
        <circle cx="60" cy="45" r="22" fill="${ref('o')}"/>
      </g>`,
  },
  grover: {
    tile: ['#5b93ff', '#1540c4'],
    paint: { ring: ['#ffffff', '#cfdcff'], hit: ['r', '#fff3c9', '#ffc23c', '#e07a06'], glass: ['#ffffff42', '#ffffff12'], grip: ['#22315f', '#0c1538'] },
    art: (ref) => `
      <g fill="#dbe6ff" opacity=".6">${[24, 42, 60, 78, 96].flatMap((y) => [24, 42, 60, 78, 96].map((x) => (Math.hypot(x - 54, y - 52) < 31 || (x > 76 && y > 70) ? '' : `<circle cx="${x}" cy="${y}" r="4"/>`))).join('')}</g>
      <g filter="${ref('drop')}">
        <path d="M75 73L94 92" stroke="${ref('grip')}" stroke-width="13" stroke-linecap="round"/>
        <circle cx="54" cy="52" r="26" fill="${ref('glass')}" stroke="${ref('ring')}" stroke-width="7.500"/>
        <circle cx="54" cy="52" r="11.500" fill="${ref('hit')}"/>
      </g>`,
  },
  shor: {
    tile: ['#ef6a4e', '#94200f'],
    paint: { body: ['#fff0cf', '#dfa049'], shackle: ['#fffaf0', '#c9bfae'] },
    art: (ref) => `
      <g filter="${ref('drop')}">
        <path d="M43 57V40a17 17 0 0 1 33.200-5.300" fill="none" stroke="${ref('shackle')}" stroke-width="9" stroke-linecap="round"/>
        <rect x="27" y="53" width="66" height="47" rx="13" fill="${ref('body')}"/>
        <path d="M28 66q0-12 12-12h40q12 0 12 12" fill="none" stroke="#fff" stroke-width="1.800" opacity=".7"/>
      </g>
      <path d="${wave(37, 83, 77, 9, 15.33)}" fill="none" stroke="#8d2312" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  optimizer: {
    tile: ['#ffd257', '#e58a10'],
    paint: { back: ['#d8791b', '#b9590c'], front: ['#6b3208', '#3a1702'], ball: ['r', '#ffffff', '#fff6e2', '#d9b983'] },
    art: (ref) => `
      <path d="M0 58C14 34 26 36 38 54S58 66 70 46 98 24 120 50V120H0Z" fill="${ref('back')}" opacity=".62"/>
      <path d="M0 74C8 58 16 54 24 62C31 70 34 76 42 72C51 67 53 49 62 49C73 49 74 94 88 94C101 94 104 68 120 60V120H0Z" fill="${ref('front')}"/>
      <path d="M38 58C48 34 74 30 84 62" fill="none" stroke="#fff" stroke-width="3.400" stroke-dasharray="1 7.600" stroke-linecap="round"/>
      <circle cx="35.500" cy="63" r="8.500" fill="#ffffff2e" stroke="#fff" stroke-width="2.200" opacity=".9"/>
      <g filter="${ref('drop')}"><circle cx="88" cy="81.500" r="12.500" fill="${ref('ball')}"/></g>`,
  },
  surfacecode: {
    tile: ['#7d94a6', '#2b3d4c'],
    paint: { a: ['#ffb26a', '#ec7d2c'], b: ['#7fb0ff', '#3f74e6'], dot: ['r', '#ffffff', '#f4f1ea', '#b9bcc0'], bad: ['r', '#ffd5cc', '#f0452b', '#8f1705'] },
    art: (ref) => `
      <g filter="${ref('drop')}">
        <path d="M32 32A14 12 0 0 1 60 32Z" fill="${ref('b')}"/><path d="M60 88A14 12 0 0 0 88 88Z" fill="${ref('b')}"/>
        <path d="M32 60A12 14 0 0 0 32 88Z" fill="${ref('a')}"/><path d="M88 32A12 14 0 0 1 88 60Z" fill="${ref('a')}"/>
        <rect x="32" y="32" width="28" height="28" fill="${ref('a')}"/><rect x="60" y="60" width="28" height="28" fill="${ref('a')}"/>
        <rect x="60" y="32" width="28" height="28" fill="${ref('b')}"/><rect x="32" y="60" width="28" height="28" fill="${ref('b')}"/>
      </g>
      <g filter="${ref('drop')}">${[32, 60, 88].flatMap((y) => [32, 60, 88].map((x) => (x === 60 && y === 60 ? '' : `<circle cx="${x}" cy="${y}" r="6.600" fill="${ref('dot')}"/>`))).join('')}
        <circle cx="60" cy="60" r="10.500" fill="${ref('bad')}" stroke="#fff" stroke-width="2.600"/></g>`,
  },
  terminal: {
    tile: ['#5a5c62', '#17181b'],
    paint: { face: ['#0c0d0f', '#1d1f23'], cur: ['#ffbe6b', '#ee7f22'] },
    art: (ref) => `
      <path d="M60 15C93 15 105 27 105 60S93 105 60 105 15 93 15 60 27 15 60 15Z" fill="${ref('face')}"/>
      <path d="M60 15.800C93 15.800 104.200 27 104.200 60S93 104.200 60 104.200 15.800 93 15.800 60 27 15.800 60 15.800Z" fill="none" stroke="#ffffff24" stroke-width="1.600"/>
      <g filter="${ref('drop')}">
        <path d="M35 41L55 60L35 79" fill="none" stroke="#f6f1e7" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="62" y="73" width="25" height="9.500" rx="3" fill="${ref('cur')}"/>
      </g>`,
  },
  monitor: {
    tile: ['#e06d90', '#7c1f42'],
    paint: { chip: ['#33292d', '#120b0e'], pin: ['#ffe9c4', '#d9a251'] },
    art: (ref) => `
      <g filter="${ref('drop')}">
        <g fill="${ref('pin')}">${[42, 54, 66, 78].map((p) => `<rect x="${p - 3}" y="19" width="6" height="82" rx="2.500"/><rect x="19" y="${p - 3}" width="82" height="6" rx="2.500"/>`).join('')}</g>
        <rect x="28" y="28" width="64" height="64" rx="14" fill="${ref('chip')}"/>
        <rect x="29" y="29" width="62" height="62" rx="13" fill="none" stroke="#ffffff2b" stroke-width="1.600"/>
      </g>
      <path d="M36 62H46L52 47L62 76L69 55L73 62H84" fill="none" stroke="#ffd9e4" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  guide: {
    tile: ['#f0d9ac', '#b98d4e'],
    paint: { globe: ['r', '#ffffff', '#fff7e6', '#dcbf8c'], arm: ['#4c80ff', '#1a45cf'] },
    art: (ref) => `
      <g filter="${ref('drop')}"><circle cx="60" cy="60" r="36" fill="${ref('globe')}"/></g>
      <g fill="none" stroke="#7d5a2a" stroke-width="2.400"><path d="M24 60A36 11.500 0 0 0 96 60"/><path d="M24 60A36 11.500 0 0 1 96 60" opacity=".4" stroke-dasharray="4 4"/><path d="M60 24V96" opacity=".35"/><circle cx="60" cy="60" r="36" opacity=".7"/></g>
      <g filter="${ref('drop')}"><path d="M60 60L78.500 39.500" stroke="${ref('arm')}" stroke-width="6.500" stroke-linecap="round"/><path d="M87 30L83.500 48.500L69.800 36Z" fill="${ref('arm')}" stroke="${ref('arm')}" stroke-width="2.500" stroke-linejoin="round"/></g>
      <circle cx="60" cy="60" r="5.500" fill="#e0561f"/>`,
  },
  unknown: {
    tile: ['#8e8d8a', '#46443f'],
    paint: {},
    art: () => '<circle cx="60" cy="60" r="24" fill="none" stroke="#fff" stroke-width="7"/>',
  },
};

const stops = (colors, at) => colors.map((c, i) => `<stop offset="${at[i]}" stop-color="${c}"/>`).join('');

/** SVG markup for one app icon. Decorative: the control around it carries the name. */
export function icon(id, className = 'os-icon') {
  const { tile, paint, art } = ICONS[id] || ICONS.unknown;
  uid += 1;
  const name = (k) => `ic${uid}${k}`;
  const ref = (k) => `url(#${name(k)})`;
  const paints = Object.entries(paint).map(([k, c]) => (c[0] === 'r'
    ? `<radialGradient id="${name(k)}" cx=".36" cy=".3" r=".78">${stops(c.slice(1), [0, 0.42, 1])}</radialGradient>`
    : `<linearGradient id="${name(k)}" x1="0" y1="0" x2="0" y2="1">${stops(c, [0, 1])}</linearGradient>`)).join('');
  return `<svg class="${className}" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="${name('tile')}" x1="0" y1="0" x2="0" y2="1">${stops(tile, [0, 1])}</linearGradient>
    <linearGradient id="${name('edge')}" x1="0" y1="0" x2="0" y2="1">${stops(['#ffffffb8', '#ffffff1f', '#0000001a', '#00000059'], [0, 0.3, 0.7, 1])}</linearGradient>
    <radialGradient id="${name('sheen')}" cx=".5" cy="0" r=".85">${stops(['#ffffff47', '#ffffff00'], [0, 1])}</radialGradient>
    <clipPath id="${name('clip')}"><path d="${TILE}"/></clipPath>
    <filter id="${name('drop')}" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="2.600" flood-color="#000" flood-opacity=".34"/></filter>
    ${paints}</defs>
    <g clip-path="${ref('clip')}"><path d="${TILE}" fill="${ref('tile')}"/><path d="${TILE}" fill="${ref('sheen')}"/>${art(ref)}</g>
    <path d="M60 4C100.300 4 116 19.700 116 60S100.300 116 60 116 4 100.300 4 60 19.700 4 60 4Z" fill="none" stroke="${ref('edge')}" stroke-width="2"/></svg>`;
}

/** One-colour mark of the system: a Bloch sphere with its arrow. */
export const MARK = '<svg class="os-mark" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9.200"/><path d="M2.800 12a9.200 3 0 0 0 18.400 0"/><path d="M12 12l3.800-5"/><circle cx="15.900" cy="6.900" r="1.200" fill="currentColor"/></svg>';

const glyph = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const GLYPH = {
  min: glyph('<path d="M5 10h10"/>'),
  max: glyph('<rect x="4.800" y="4.800" width="10.400" height="10.400" rx="2.400"/>'),
  restore: glyph('<rect x="4" y="7" width="9" height="9" rx="2"/><path d="M7.600 4H14a2 2 0 0 1 2 2v6.400"/>'),
  close: glyph('<path d="M5.500 5.500l9 9M14.500 5.500l-9 9"/>'),
  pause: glyph('<path d="M7.400 4.800v10.400M12.600 4.800v10.400" stroke-width="2.600"/>'),
  play: glyph('<path d="M6.800 4.600v10.800L15.400 10z" fill="currentColor"/>'),
  search: glyph('<circle cx="8.800" cy="8.800" r="4.800"/><path d="M12.500 12.500l3.600 3.600"/>'),
  grid: glyph('<g fill="currentColor" stroke="none"><rect x="3.400" y="3.400" width="5.600" height="5.600" rx="1.700"/><rect x="11" y="3.400" width="5.600" height="5.600" rx="1.700"/><rect x="3.400" y="11" width="5.600" height="5.600" rx="1.700"/><rect x="11" y="11" width="5.600" height="5.600" rx="1.700"/></g>'),
  exit: glyph('<path d="M8.500 4.500L3.500 10l5 5.500M4 10h12.500"/>'),
};
