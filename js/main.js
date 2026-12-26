// Router. The address hash picks the view: empty = home, #how/#machines/#compare = a place on the home page,
// #<machine id> = a machine, #os or #os-<app id> = the operating system, #os-composer-<machine id> = Circuit Studio set
// to that machine.
import { motion } from './core/stage.js';
import { MACHINES, byId } from './machines/index.js';
import { APPS } from './os/apps/index.js';

const main = document.getElementById('view');
const root = document.documentElement;
const ICON = {
  pause: '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M4 3h3.4v12H4zM10.6 3H14v12h-3.4z"/></svg>',
  play: '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M5 2.6v12.8L15 9z"/></svg>',
};
let current = null; // { key, destroy }
let turn = 0;

const button = document.getElementById('motion');
const paintButton = () => {
  button.innerHTML = motion.paused ? ICON.play : ICON.pause;
  button.setAttribute('aria-label', motion.paused ? 'Play motion' : 'Pause motion');
  button.title = button.getAttribute('aria-label');
};
button.addEventListener('click', () => motion.set(!motion.paused));
window.addEventListener('motionchange', paintButton);
paintButton();

document.getElementById('foot-nav').innerHTML = MACHINES.map((m) => `<a href="#${m.id}">${m.maker} ${m.name}</a>`).join('');

function parse() {
  const h = window.location.hash.slice(1);
  if (byId(h)) return { key: h, kind: 'machine', id: h };
  const [os, app, machine] = h.split('-');
  if (os === 'os' && (!app || APPS.some((a) => a.id === app))) {
    return { key: 'os', kind: 'os', app: app || null, params: byId(machine) ? { backend: machine } : null };
  }
  return { key: 'home', kind: 'home', anchor: h };
}

const loaders = {
  home: () => import('./site/home.js'),
  machine: () => import('./site/machine-page.js'),
  os: () => import('./os/shell.js'),
};

/** Glide when already on the page; jump when it has just been drawn, and again once the fonts have settled the layout. */
function goTo(id, y, jump = false) {
  const go = () => {
    if (y !== undefined) window.scrollTo({ top: y, behavior: 'instant' });
    else document.getElementById(id)?.scrollIntoView({ behavior: jump || motion.paused ? 'instant' : 'smooth' });
  };
  go();
  if (!jump) return;
  const at = window.scrollY;
  document.fonts.ready.then(() => { if (Math.abs(window.scrollY - at) < 4) go(); });
}

// Each entry in the browser's history remembers how far down it was, so Back returns to the same place.
window.history.scrollRestoration = 'manual';
let saving = 0;
window.addEventListener('scroll', () => {
  clearTimeout(saving);
  saving = setTimeout(() => window.history.replaceState({ y: window.scrollY }, ''), 150);
}, { passive: true });

async function show() {
  clearTimeout(saving); // the last scroll belonged to the page being left
  const route = parse();
  const y = window.history.state?.y; // set only on a page that has been open before
  turn += 1;
  if (current && current.key === route.key) {
    if (route.kind === 'home') { if (route.anchor || y !== undefined) goTo(route.anchor, y); else window.scrollTo({ top: 0 }); }
    if (route.kind === 'os' && route.app) current.open(route.app, route.params);
    return;
  }
  const mine = turn;
  const leave = () => {
    if (current) current.destroy();
    current = null;
    main.replaceChildren();
  };
  try {
    const page = await (await loaders[route.kind]()).prepare(route);
    if (mine !== turn) return; // a newer navigation won
    const first = root.dataset.view === undefined;
    const swap = () => {
      if (mine !== turn) return;
      leave();
      root.dataset.view = route.kind;
      document.title = page.title; // first, so a view can refine it as it mounts
      const live = page.mount(main) || {};
      current = { key: route.key, destroy: () => {}, open: () => {}, ...live };
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (route.anchor || y !== undefined) goTo(route.anchor, y, true);
    };
    if (document.startViewTransition && !motion.paused && !first) await document.startViewTransition(swap).updateCallbackDone;
    else swap();
    if (mine === turn && !first && !route.anchor) main.focus({ preventScroll: true });
  } catch (err) {
    console.error(err);
    if (mine !== turn) return;
    leave();
    root.dataset.view = 'home';
    main.innerHTML = '<section class="band"><h2>This page didn’t load</h2><p class="lede">Check your connection, then <a href="">go back to the start</a>.</p></section>';
  }
}
window.addEventListener('hashchange', show);
show();
