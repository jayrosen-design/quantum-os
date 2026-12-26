// Home page: the fall through the refrigerator, then how it works, the machines, the comparison and Bloch OS.
import * as compare from './home/compare.js';
import * as desk from './home/desk.js';
import * as dive from './home/dive.js';
import * as last from './home/last.js';
import * as machines from './home/machines.js';

/** The site bar takes the colour of whatever is under it. */
function tintBar(page) {
  const bar = document.getElementById('bar');
  let last = '';
  let queued = 0;
  const paint = () => {
    queued = 0;
    const under = [...page.children].find((n) => n.getBoundingClientRect().bottom > 66);
    if (!under) return;
    const lit = under.matches('.dark');
    const ground = getComputedStyle(under).getPropertyValue('--ground');
    const now = `${ground}${lit}`;
    if (now === last) return;
    last = now;
    bar.style.setProperty('--ground', ground);
    bar.style.color = 'var(--ink)';
    bar.classList.toggle('dark', lit);
  };
  const ask = () => { if (!queued) queued = requestAnimationFrame(paint); };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask);
  ask();
  return () => {
    cancelAnimationFrame(queued);
    window.removeEventListener('scroll', ask);
    window.removeEventListener('resize', ask);
    bar.style.removeProperty('--ground');
    bar.style.removeProperty('color');
    bar.classList.remove('dark');
  };
}

export async function prepare() {
  const how = await import('../concepts/index.js').catch((err) => { console.warn('How it works is not available:', err); return null; });
  return {
    title: 'Inside quantum computers',
    mount(main) {
      main.innerHTML = `<div class="homepage">${dive.html}<div class="how dark" id="how"></div>${machines.html}${compare.html}${desk.html}${last.html}</div>`;
      const page = main.firstElementChild;
      const undo = [dive.mount(page.querySelector('.dive'))];
      // the words go in at once, so links to a place further down land where they should
      if (how) undo.push(how.renderConcepts(page.querySelector('.how'))); else page.querySelector('.how').remove();
      undo.push(machines.mount(page.querySelector('.rigs')), compare.mount(page.querySelector('.kinds')), desk.mount(page.querySelector('.desk')), tintBar(page));
      return { destroy() { undo.forEach((f) => f && f()); } };
    },
  };
}
