// What the display on the desk shows: Bloch OS in miniature, with a time crystal worked out live by js/quantum/sim.js.
import { State } from '../../quantum/sim.js';
import { icon } from '../../os/icons.js';
import { clamp } from '../../core/util.js';

const SPINS = 10;
const KICKS = 60;
const WEAK = 0.04; // each kick turns the spins 4% too little
const START = 0b0110100111;
const APPS = ['composer', 'teleport', 'wormhole', 'timecrystal', 'waves', 'orbital', 'vortex', 'hofstadter', 'echo', 'braid', 'molecule', 'grover', 'shor', 'optimizer', 'surfacecode'];
const W = 1600;
const H = 1000;

/** The same drive as js/os/apps/timecrystal/physics.js: kick every spin, then let neighbours and local fields act. */
function crystal(linked) {
  const state = new State(SPINS).reset(START);
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const links = Array.from({ length: SPINS }, () => -Math.PI * (0.5 + rand()));
  const fields = Array.from({ length: SPINS }, () => Math.PI * (rand() - 0.5));
  return {
    read: () => Array.from({ length: SPINS }, (_, q) => state.expZ(q)),
    step() {
      for (let q = 0; q < SPINS; q += 1) state.rx(q, Math.PI * (1 - WEAK));
      if (linked) for (let q = 0; q < SPINS; q += 1) state.rzz(q, (q + 1) % SPINS, links[q] / 2);
      for (let q = 0; q < SPINS; q += 1) state.rz(q, fields[q]);
    },
  };
}

/** Raked sand around two stones, as on the real desktop. */
function wallpaper() {
  const [w, h] = [800, 500];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const stones = [[0.17, 0.36], [1.47, 0.72]];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let [nx, ny] = [0, 0];
      stones.forEach(([sx, sy]) => {
        const [dx, dy] = [x / h - sx, y / h - sy];
        const r = Math.hypot(dx, dy) + 1e-4;
        const a = (0.8 * Math.sin(150 * r)) / Math.sqrt(1 + 2.6 * r);
        nx += (a * dx) / r;
        ny += (a * dy) / r;
      });
      const lit = (nx * -0.62 - ny * 0.66 + 0.62) / (1.1 * Math.hypot(nx, ny, 1));
      const k = clamp(lit * 0.62 + 0.08) * (1 - 0.5 * Math.hypot(x / w - 0.3, y / h - 0.2));
      const i = (y * w + x) * 4;
      img.data.set([230 * k + 22, 196 * k + 19, 154 * k + 17, 255], i);
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

const shade = (z) => { // 0 is blue, 1 is orange, an even mix is dark
  const k = Math.abs(z) ** 0.8;
  const [r, g, b] = z > 0 ? [91, 140, 255] : [232, 102, 61];
  return `rgb(${40 + (r - 40) * k} ${42 + (g - 42) * k} ${48 + (b - 48) * k})`;
};

export function createScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const sand = wallpaper();
  const pictures = APPS.map((id) => {
    const img = new Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(icon(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" '))}`;
    return img;
  });
  const rows = [
    { name: 'Linked spins hold the beat', run: crystal(true), past: [] },
    { name: 'Loose spins drift away from it', run: crystal(false), past: [] },
  ];
  let kick = 0;
  const advance = () => { rows.forEach((r) => { r.past[kick % KICKS] = r.run.read(); r.run.step(); }); kick += 1; };
  while (kick < KICKS - 4) advance();

  const round = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
  const say = (text, x, y, size, fill, weight = 500, align = 'left') => {
    g.font = `${weight} ${size}px "Instrument Sans", Helvetica, sans-serif`;
    g.textAlign = align;
    g.fillStyle = fill;
    g.fillText(text, x, y);
  };
  const picture = (i, x, y, s) => { if (pictures[i].complete && pictures[i].naturalWidth) g.drawImage(pictures[i], x, y, s, s); };

  function draw() {
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath();
    g.roundRect(0, 0, W, H, 34);
    g.clip();
    g.drawImage(sand, 0, 0, W, H);
    g.fillStyle = '#1c1916d9';
    g.fillRect(0, 0, W, 58);
    say('Bloch OS', 34, 38, 25, '#fff', 600);
    say('Time Crystal', 168, 38, 25, '#d9d2c8');
    g.shadowColor = '#000000a0';
    g.shadowBlur = 60;
    g.shadowOffsetY = 26;
    round(180, 92, 1240, 752, 26, '#17181b');
    g.shadowColor = 'transparent';
    g.save();
    g.beginPath();
    g.roundRect(180, 92, 1240, 752, 26);
    g.clip();
    g.fillStyle = '#26272b';
    g.fillRect(180, 92, 1240, 66);
    g.restore();
    picture(3, 200, 104, 42);
    say('Time Crystal', 258, 134, 26, '#fff', 600);
    const [x0, cw, ch] = [226, 1148 / KICKS, 24.5];
    rows.forEach((r, k) => {
      const top = 254 + k * 298;
      say(r.name, x0, top - 24, 30, '#f4f4f2', 600);
      r.past.forEach((spins, t) => {
        const age = (kick - 1 - t + KICKS * 2) % KICKS;
        g.globalAlpha = age > KICKS - 5 ? 0 : 1; // a gap runs ahead of the newest kick
        spins.forEach((z, q) => { g.fillStyle = shade(z); g.fillRect(x0 + t * cw, top + q * ch, cw - 2.4, ch - 2.4); });
      });
      g.globalAlpha = 1;
    });
    const dock = APPS.length * 82 + 22;
    round((W - dock) / 2, 872, dock, 104, 30, '#1c1916d0');
    pictures.forEach((_, i) => picture(i, (W - dock) / 2 + 20 + i * 82, 889, 68));
    g.restore();
  }
  draw();
  return { canvas, draw, advance, ready: Promise.all(pictures.map((p) => p.decode().catch(() => {}))) };
}
