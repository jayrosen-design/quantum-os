// The collection: a wide row of machines you scroll sideways. A model is built only when its tile comes near, one at a
// time and only while the row is at rest, and thrown away when it is far.
import * as THREE from 'three';
import { motion, mountView } from '../../core/stage.js';
import { createKit } from '../../core/kit.js';
import { esc } from '../../core/util.js';
import { logoHtml } from '../../core/logos.js';
import { FAMILIES, MACHINES } from '../../machines/index.js';

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen'];
const SHORT = { superconducting: 'Superconducting', topological: 'Topological', spin: 'Silicon spin', ion: 'Trapped ions', atom: 'Neutral atoms', photon: 'Photonics' };
const TALL_FIT = { ionq: 1.5 }; // how far to step back on a tall tile; a long machine needs more room
const kept = { family: '', left: 0 }; // so the row is where it was when a visitor comes back from a machine
const arrow = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const tile = (m) => `
  <a class="rig${m.tone === 'dark' ? ' dark' : ''}" href="#${m.id}" data-id="${m.id}" style="--ground:${m.ground};--accent:${m.accent}">
    <canvas aria-hidden="true"></canvas>
    <span class="rig-name"><span>${logoHtml(m)}</span><b>${esc(m.name)}</b></span>
    <span class="rig-line"></span>
  </a>`;

const used = [...new Set(MACHINES.map((m) => m.family))];

export const html = `
<section class="band rigs" id="machines">
  <header>
    <h2>${COUNT[MACHINES.length]} machines, taken apart</h2>
    <p class="lede">Each one opens up to show how it is made, how it computes and how you program it.</p>
  </header>
  <div class="rig-row" tabindex="0" role="region" aria-label="Machines. Use the left and right arrow keys to move along the row.">${MACHINES.map(tile).join('')}</div>
  <div class="rig-bar">
    <div class="rig-filter" role="group" aria-label="Show one kind of qubit">
      <button type="button" data-family="" aria-pressed="true">All ${MACHINES.length}</button>
      ${used.map((f) => `<button type="button" data-family="${f}" aria-pressed="false" title="${esc(FAMILIES[f])}">${SHORT[f] || esc(FAMILIES[f])}</button>`).join('')}
    </div>
    <div class="rig-move">
      <button type="button" data-step="-1" aria-label="Previous machine">${arrow('M12.500 4.500 7 10l5.500 5.500')}</button>
      <button type="button" data-step="1" aria-label="Next machine">${arrow('M7.500 4.500 13 10l-5.500 5.500')}</button>
    </div>
  </div>
</section>`;

export function mount(section) {
  const row = section.querySelector('.rig-row');
  const tiles = [...row.children].map((node) => ({ node, meta: MACHINES.find((m) => m.id === node.dataset.id), view: null, state: 'empty', model: null }));
  const [back, next] = section.querySelectorAll('.rig-move button');
  let near = false;
  let gone = false;
  let moved = 0;
  let timer = 0;

  tiles.forEach((t) => import(`../../machines/${t.meta.id}/data.js`).then(({ default: d }) => {
    t.node.querySelector('.rig-line').textContent = d.tagline;
  }).catch(() => {}));

  function open(t) {
    const machine = t.model.buildMachine(createKit(t.meta.tone));
    const shot = machine.shots.hero;
    Object.entries(machine.parts).forEach(([k, p]) => {
      const e = p.explode || [0, 0, 0];
      const x = shot.explode || 0;
      p.object.position.set(p.object.position.x + e[0] * x, p.object.position.y + e[1] * x, p.object.position.z + e[2] * x);
      if ([...(shot.hide || []), ...(shot.sealed || [])].includes(k)) p.object.visible = false;
    });
    t.view = mountView(t.node.querySelector('canvas'), {
      tone: t.meta.tone, fov: 28, fit: 1.5, position: shot.pos, target: shot.look, shadows: true, dprCap: 1.75,
    });
    t.view.root.add(machine.object);
    // how far the machine sits to one side of the shot, so that every tile can place it alike
    machine.object.updateMatrixWorld(true);
    const body = new THREE.Box3();
    if (machine.update) machine.update({ t: 0, dt: 0, chapter: 'hero' }); // some models hide parts for the hero here
    Object.values(machine.parts).forEach((p) => { if (p.object.visible) body.expandByObject(p.object); });
    const [dx, dy, dz] = [0, 1, 2].map((i) => shot.pos[i] - shot.look[i]);
    const middle = body.getCenter(new THREE.Vector3());
    const aside = ((middle.x - shot.look[0]) * dz - (middle.z - shot.look[2]) * dx) / Math.hypot(dx, dz);
    const spread = 2 * Math.tan(THREE.MathUtils.degToRad(14)) * Math.hypot(dx, dy, dz);
    t.view.update = ({ t: time, dt }) => {
      const { w, h } = t.view.size;
      const wide = w > h;
      t.view.fit = wide ? 1.46 : TALL_FIT[t.meta.id] || 1.05;
      const across = spread * Math.max(w / h, t.view.fit); // width of the view where the machine stands
      t.view.shift[0] = (wide ? 0.14 : 0) - aside / across; // wide tiles keep their left side for the words
      const r = t.node.getBoundingClientRect(); // turns as it passes by
      t.view.root.rotation.y = ((r.left + r.width / 2) / window.innerWidth - 0.5) * 0.5 + Math.sin(time * 0.3) * 0.09;
      if (machine.update) machine.update({ t: time, dt, chapter: 'hero' });
    };
    t.view.afterDraw = () => { t.node.classList.add('ready'); t.view.afterDraw = null; wait(180); };
    t.state = 'open';
  }
  function close(t) {
    if (t.view) t.view.destroy();
    t.view = null;
    t.node.classList.remove('ready');
    if (t.state === 'open') t.state = 'empty';
  }

  const gap = (t) => { // how many screens away the tile is, sideways
    const r = t.node.getBoundingClientRect();
    return Math.max(0, r.left - window.innerWidth, -r.right) / window.innerWidth;
  };
  const wait = (ms) => { clearTimeout(timer); timer = setTimeout(plan, ms); };

  async function plan() {
    if (gone) return;
    const shown = tiles.filter((t) => !t.node.hidden);
    tiles.forEach((t) => { if (t.view && (!near || t.node.hidden || gap(t) > 1.3)) close(t); });
    if (!near) return;
    const rest = 160 - (performance.now() - moved);
    if (rest > 0) { wait(rest); return; }
    tiles.forEach((t) => { // at rest, a tile that is partly off the side holds its last picture
      const r = t.node.getBoundingClientRect();
      const seen = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
      if (t.view) t.view.setActive(seen > r.width * 0.7 || !t.node.classList.contains('ready'));
    });
    const want = shown.filter((t) => t.state === 'empty' && gap(t) < 0.45).sort((a, b) => gap(a) - gap(b))[0];
    if (!want) return;
    want.state = 'loading';
    try {
      want.model = want.model || await import(`../../machines/${want.meta.id}/model.js`);
      if (gone) return;
      if (!near || want.node.hidden || gap(want) > 0.9) want.state = 'empty';
      else open(want);
    } catch (err) { // keep the tile: name, line and colour still stand on their own
      console.warn(`${want.meta.id} has no picture here:`, err);
      want.state = 'plain';
      want.node.classList.add('plain');
    }
    wait(80); // never two in one frame
  }

  const vertical = new IntersectionObserver(([e]) => { near = e.isIntersecting; plan(); }, { rootMargin: '45% 0px' });
  vertical.observe(row);

  const ends = () => {
    back.disabled = row.scrollLeft < 8;
    next.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 8;
  };
  const step = (dir) => {
    const shown = tiles.filter((t) => !t.node.hidden);
    const wide = shown.length > 1 ? shown[1].node.offsetLeft - shown[0].node.offsetLeft : row.clientWidth;
    const now = Math.round(row.scrollLeft / wide);
    row.scrollTo({ left: (now + dir) * wide, behavior: motion.paused ? 'auto' : 'smooth' });
  };
  const onScroll = () => {
    moved = performance.now();
    tiles.forEach((t) => { if (t.view && !t.view.active) t.view.setActive(true); });
    ends();
    kept.left = row.scrollLeft;
    wait(180);
  };
  row.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  row.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    step(dir);
  });
  back.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  const buttons = [...section.querySelectorAll('.rig-filter button')];
  const choose = (family, left) => {
    kept.family = family;
    buttons.forEach((x) => x.setAttribute('aria-pressed', x.dataset.family === family));
    tiles.forEach((t) => { t.node.hidden = Boolean(family) && t.meta.family !== family; });
    row.scrollTo({ left, behavior: 'instant' });
    ends();
  };
  buttons.forEach((b) => b.addEventListener('click', () => { choose(b.dataset.family, 0); plan(); }));
  choose(kept.family, kept.left);

  return () => {
    gone = true;
    clearTimeout(timer);
    vertical.disconnect();
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    tiles.forEach(close);
  };
}
