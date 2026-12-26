// Bloch OS: start-up, top bar, dock, launcher and phone switcher around the window manager in desktop.js.
import { motion } from '../core/stage.js';
import { el } from '../core/util.js';
import { APPS } from './apps/index.js';
import { nameOf, store, system } from './apps/monitor/system.js';
import { createWindows, mountWallpaper, phone } from './desktop.js';
import { GLYPH, MARK, icon } from './icons.js';

const byId = (id) => APPS.find((a) => a.id === id);
const LIGHT = ['guide', 'terminal']; // apps calm enough to keep the wallpaper moving behind them
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
let booted = false;

/* ---------- Start-up: twenty qubits relax to |0⟩ under the Bloch equations ---------- */

const QUBITS = 20;
const T1 = 0.34; // seconds, slowed down about ten thousand times so it can be seen
const T2 = 0.42;

/** Direction and length of one Bloch arrow over time: x = x₀e^(−t/T₂)cos(ωt + φ), z = 1 + (z₀ − 1)e^(−t/T₁). */
function relax(start, omega, phi, seconds) {
  let angle = start;
  return Array.from({ length: 37 }, (_, i) => {
    const t = (i / 36) * seconds;
    const x = Math.sin(start) * Math.exp(-t / T2) * Math.cos(omega * t + phi) / Math.cos(phi);
    const z = 1 + (Math.cos(start) - 1) * Math.exp(-t / T1);
    const now = Math.atan2(x, z);
    angle += Math.atan2(Math.sin(now - angle), Math.cos(now - angle));
    return [angle.toFixed(3), Math.max(0.12, Math.hypot(x, z))];
  });
}

function startUp(root) {
  if (booted || motion.paused || !root.animate) { booted = true; return; }
  booted = true;
  const needles = Array.from({ length: QUBITS }, () => el('i', {}, el('b'), el('u')));
  const line = el('p', {}, `Bringing up ${QUBITS} simulated qubits`);
  const screen = el(
    'div.os-boot', { role: 'status' },
    el('div.os-boot-in', {}, el('div.os-boot-mark', { html: MARK }), el('strong', {}, 'Bloch OS'), el('div.os-boot-row', { 'aria-hidden': 'true' }, needles), line),
    el('button.os-boot-skip', { type: 'button' }, 'Skip'),
  );
  root.append(screen);
  needles.forEach((n, i) => {
    const delay = 120 + i * 26;
    const start = 1.7 + ((i * 7) % 11) * 0.13;
    const timing = { duration: 1050, delay, fill: 'both' };
    const path = relax(i % 2 ? start : -start, 13 + ((i * 5) % 7), 0.35, 1.05);
    n.children[0].animate(path.map(([a, r]) => ({ transform: `rotate(${a}rad) scaleY(${r.toFixed(3)})` })), timing);
    n.children[1].animate(path.map(([a, r]) => ({ transform: `rotate(${a}rad) translateY(${(-19 * r).toFixed(2)}px)` })), timing);
    n.animate([{ color: '#e6cda6' }, { color: '#e6cda6', offset: 0.45 }, { color: '#79a1ff' }], timing);
  });
  let finished = false;
  const end = () => {
    if (finished) return;
    finished = true;
    window.removeEventListener('keydown', end);
    screen.style.pointerEvents = 'none';
    screen.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.then(() => screen.remove(), () => screen.remove());
  };
  setTimeout(() => { line.textContent = `${QUBITS} simulated qubits ready`; }, 1300);
  setTimeout(end, 1650);
  screen.addEventListener('click', end);
  window.addEventListener('keydown', end);
}

/* ---------- Loading apps ---------- */

const styles = new Map();
function addStyle(id) {
  if (!styles.has(id)) {
    styles.set(id, new Promise((ok) => {
      const link = el('link', { rel: 'stylesheet', href: new URL(`./apps/${id}/style.css`, import.meta.url).href, onload: ok, onerror: ok });
      document.head.append(link);
      setTimeout(ok, 4000);
    }));
  }
  return styles.get(id);
}

async function loadApp(w, os, params, attempt = 0) {
  const { app, body } = w;
  const job = {};
  w.loading = job;
  const wait = el('div.os-wait', { role: 'status', 'aria-label': `Opening ${app.name}`, html: icon(app.id) });
  body.replaceChildren(wait);
  try {
    const [mod] = await Promise.all([import(`./apps/${app.id}/index.js${attempt ? `?again=${attempt}` : ''}`), addStyle(app.id)]);
    if (w.closed || w.loading !== job) return;
    const root = el(`div.app.app-${app.id}`);
    body.replaceChildren(root);
    w.live = mod.mount(root, os, params || {}) || {};
    if (!w.running && w.live.setActive) w.live.setActive(false);
  } catch (err) {
    if (w.closed || w.loading !== job) return;
    system.log(`${app.name} did not start: ${err.message}`);
    body.replaceChildren(el(
      'div.os-sorry', {}, el('div', { html: icon(app.id) }), el('h3', {}, `${app.name} didn’t start`),
      el('p', {}, 'It may still be on its way, or the connection dropped. Everything else keeps working.'),
      el('button.btn.primary', { type: 'button', onclick: () => loadApp(w, os, params, attempt + 1) }, 'Try again'),
    ));
  }
}

/* ---------- The shell ---------- */

function mountShell(main, route) {
  const wall = el('canvas.os-wall', { 'aria-hidden': 'true' });
  const front = el('span.os-front');
  const qpu = el('button.os-qpu', { type: 'button', title: 'Open System Monitor', onclick: () => open('monitor') });
  const clock = el('time.os-clock');
  const pause = el('button.os-tool', { type: 'button', onclick: () => motion.set(!motion.paused) });
  const search = el('button.os-tool', { type: 'button', 'aria-label': 'Search apps', title: `Search apps (${MAC ? 'Cmd' : 'Ctrl'}+K or /)`, html: GLYPH.search, onclick: () => showLauncher() });
  const bar = el(
    'header.os-bar', {},
    el('button.os-name', { type: 'button', 'aria-label': 'Bloch OS: all apps', html: `${MARK}<b>Bloch OS</b>`, onclick: () => showLauncher() }), front,
    el('span.os-space'), qpu, search, pause, clock,
    el('a.os-exit', { href: '#', html: `${GLYPH.exit}<span>Exit<span class="more"> to site</span></span>` }),
  );

  const layer = el('div.os-layer');
  const hint = el('p.os-hint', { html: 'Open an app from the dock, or press <kbd>/</kbd> to search.' });
  const homeGrid = el('div.os-home', {}, APPS.map((a) => el('button', { type: 'button', onclick: () => open(a.id) }, el('span', { html: icon(a.id) }), a.name)));
  const dock = el('nav.os-dock', { 'aria-label': 'Dock' }, APPS.flatMap((a, i) => [
    i && a.system && !APPS[i - 1].system ? el('hr') : null,
    el('button', { type: 'button', 'data-id': a.id, 'aria-label': a.name, onclick: () => dockPress(a.id) }, el('span', { html: icon(a.id) }), el('em', { 'aria-hidden': 'true' }, a.name)),
  ]));
  const switcher = el('nav.os-switch', { 'aria-label': 'Open apps' });
  const toasts = el('div.os-toasts', { role: 'status', 'aria-live': 'polite' });
  const field = el('input', { type: 'text', placeholder: 'Search apps', 'aria-label': 'Search apps', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'os-found', autocomplete: 'off', spellcheck: 'false' });
  const found = el('div.os-found', { role: 'listbox', id: 'os-found', 'aria-label': 'Apps' });
  const about = el('p.os-about', { 'aria-live': 'polite' });
  const launcher = el('dialog.os-launch', { 'aria-label': 'Launcher' }, el('div.os-launch-in', {}, el('label', {}, el('span', { html: GLYPH.search }), field), found, about));
  const root = el('div.os', {}, wall, layer, hint, homeGrid, bar, dock, switcher, toasts, launcher);
  main.append(root);

  const wallpaper = mountWallpaper(wall);
  let gone = false;
  const dockButton = (id) => dock.querySelector(`[data-id="${id}"]`);

  const say = (text) => {
    const note = el('p', {}, text);
    toasts.append(note);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => { note.classList.add('out'); setTimeout(() => note.remove(), 300); }, 4200 + String(text).length * 30);
  };

  const windows = createWindows(layer, {
    dock: () => (phone() ? 0 : dock.offsetHeight + 12),
    target: (id) => (phone() ? homeGrid.children[APPS.findIndex((a) => a.id === id)] : dockButton(id)),
    say,
    covered(on) { root.classList.toggle('covered', on); },
    focus(id) {
      if (gone) return;
      const app = id && byId(id);
      front.textContent = app ? app.name : '';
      document.title = app ? `${app.name}, Bloch OS` : 'Bloch OS';
      window.history.replaceState(window.history.state, '', app ? `#os-${id}` : '#os');
    },
    list: () => refresh(),
  });

  function refresh() {
    const top = windows.top();
    const any = windows.wins.size > 0;
    dock.querySelectorAll('button').forEach((b) => {
      const w = windows.wins.get(b.dataset.id);
      b.classList.toggle('on', Boolean(w));
      b.setAttribute('aria-label', `${byId(b.dataset.id).name}${w ? (w.min ? ', minimised' : ', open') : ''}`);
      if (top && top.id === b.dataset.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    hint.hidden = Boolean(top) || phone();
    homeGrid.inert = !phone() || Boolean(top);
    root.classList.toggle('home', !top);
    const busy = document.activeElement && switcher.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    switcher.replaceChildren(
      el('button.os-switch-home', { type: 'button', 'data-id': 'home', 'aria-label': 'Home screen', 'aria-current': top ? null : 'true', html: GLYPH.grid, onclick: () => windows.home() }),
      ...[...windows.wins.values()].map((w) => el('button', {
        type: 'button', 'data-id': w.id, 'aria-label': w.app.name, 'aria-current': top === w ? 'true' : null, html: icon(w.id), onclick: () => windows.focus(w.id),
      })),
      any ? '' : el('span', {}, 'Apps you open appear here'),
    );
    if (busy) { const b = switcher.querySelector(`[data-id="${busy}"]`); if (b) b.focus(); }
    const visible = [...windows.wins.values()].filter((w) => !w.min);
    wallpaper.rest(visible.some((w) => !LIGHT.includes(w.id)) || (phone() && Boolean(top)));
  }

  const os = { open: (id, params) => open(id, params), notify: say, log: (text) => system.log(text), exit: () => { window.location.hash = ''; } };

  function open(id, params) {
    const app = byId(id);
    if (!app) { say(`There is no app called ${id}.`); return; }
    const w = windows.wins.get(id);
    if (w && !params) { windows.focus(id); return; }
    if (w) { // new parameters: start the app again with them
      windows.focus(id);
      if (w.live && w.live.destroy) w.live.destroy();
      w.live = null;
      loadApp(w, os, params);
      return;
    }
    system.log(`Opened ${app.name}`);
    loadApp(windows.open(app), os, params);
  }

  function dockPress(id) {
    const w = windows.wins.get(id);
    if (w && !w.min && windows.top() === w) windows.minimise(id); else open(id);
  }

  /* Launcher */
  let hits = [];
  let pick = 0;
  let from = null;
  const paintPick = () => {
    [...found.children].forEach((b, i) => b.setAttribute('aria-selected', String(i === pick)));
    const node = found.children[pick];
    if (node) { field.setAttribute('aria-activedescendant', node.id); node.scrollIntoView({ block: 'nearest' }); } else field.removeAttribute('aria-activedescendant');
    about.textContent = hits[pick] ? hits[pick].about : 'No app matches that.';
  };
  const find = () => {
    const q = field.value.trim().toLowerCase();
    const score = (a) => (a.name.toLowerCase().startsWith(q) ? 0 : a.name.toLowerCase().includes(q) ? 1 : 2);
    hits = APPS.filter((a) => `${a.name} ${a.about} ${a.id}`.toLowerCase().includes(q)).sort((a, b) => score(a) - score(b));
    pick = 0;
    found.replaceChildren(...hits.map((a, i) => el('button', {
      type: 'button', role: 'option', id: `os-hit-${a.id}`, tabindex: -1, onclick: () => choose(i), onpointermove: () => { if (pick !== i) { pick = i; paintPick(); } },
    }, el('span', { html: icon(a.id) }), a.name)));
    paintPick();
  };
  function choose(i) { const app = hits[i]; if (!app) return; from = null; launcher.close(); open(app.id); }
  function showLauncher() {
    if (launcher.open) { launcher.close(); return; }
    from = document.activeElement;
    field.value = '';
    launcher.showModal();
    find();
    field.focus();
  }
  field.addEventListener('input', find);
  field.addEventListener('keydown', (e) => {
    const cols = Math.max(1, [...found.children].filter((b) => b.offsetTop === found.children[0].offsetTop).length);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (e.key === 'Enter') { e.preventDefault(); choose(pick); }
    if (!step || !hits.length || (Math.abs(step) === 1 && cols > 1 && field.value && e.key === 'ArrowLeft' && field.selectionStart > 0 && pick === 0)) return;
    e.preventDefault();
    if (pick + step >= 0 && pick + step < hits.length) pick += step;
    paintPick();
  });
  launcher.addEventListener('click', (e) => { if (e.target === launcher) launcher.close(); });
  launcher.addEventListener('close', () => { if (from && from.isConnected) from.focus({ preventScroll: true }); });

  /* Keyboard */
  const typing = (t) => t.closest && t.closest('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=true]');
  const onKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); showLauncher(); return; }
    if (e.defaultPrevented || launcher.open) return;
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e.target)) { e.preventDefault(); showLauncher(); return; }
    const w = windows.active;
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyN') { e.preventDefault(); windows.next(); return; }
    if (!w || (typing(e.target) && e.target.value && e.key.startsWith('Arrow'))) return;
    const act = {
      ArrowLeft: () => windows.setMode(w.id, 'left'),
      ArrowRight: () => windows.setMode(w.id, 'right'),
      ArrowUp: () => windows.setMode(w.id, 'max'),
      ArrowDown: () => (w.mode === 'normal' || phone() ? windows.minimise(w.id) : windows.setMode(w.id, 'normal')),
      KeyW: () => windows.close(w.id),
    }[e.code];
    if (act) { e.preventDefault(); act(); }
  };
  window.addEventListener('keydown', onKey);

  /* Top bar */
  const paintMotion = () => {
    pause.innerHTML = motion.paused ? GLYPH.play : GLYPH.pause;
    pause.setAttribute('aria-label', motion.paused ? 'Play motion' : 'Pause motion');
    pause.title = pause.getAttribute('aria-label');
  };
  window.addEventListener('motionchange', paintMotion);
  paintMotion();
  const paintQpu = () => {
    const b = system.current;
    qpu.replaceChildren(el('i'), el('span', {}, el('b', {}, nameOf(b)), b.id === 'ideal' ? ', simulated' : ', emulated'));
    qpu.setAttribute('aria-label', `Virtual quantum processor: ${nameOf(b)}, emulated. Open System Monitor`);
  };
  const offQpu = system.on('qpu', paintQpu);
  paintQpu();
  let clockTimer = 0;
  const paintClock = () => {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    clock.dateTime = now.toISOString();
    clockTimer = setTimeout(paintClock, 60050 - (now.getTime() % 60000));
  };
  paintClock();

  /* Begin */
  refresh();
  startUp(root);
  system.log(`Bloch OS started. ${QUBITS} simulated qubits ready.`);
  system.load().then(() => { if (!gone) system.log(`${system.backends.length - 1} emulated processors found`); });
  const first = !store.read().visited;
  store.write({ visited: true });
  if (route.app) open(route.app, route.params);
  else if (first) open('guide');

  return {
    open,
    destroy() {
      gone = true;
      clearTimeout(clockTimer);
      offQpu();
      window.removeEventListener('motionchange', paintMotion);
      window.removeEventListener('keydown', onKey);
      windows.destroy();
      wallpaper.destroy();
      root.remove();
    },
  };
}

export async function prepare(route) {
  return { title: 'Bloch OS', mount: (main) => mountShell(main, route) };
}
