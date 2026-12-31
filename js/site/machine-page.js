// Machine page. All words come from machines/<id>/data.js and all 3D from machines/<id>/model.js.
import { mountView, motion } from '../core/stage.js';
import { createKit } from '../core/kit.js';
import { clamp, damp, el, esc, lerp, ramp } from '../core/util.js';
import { MACHINES, FAMILIES, byId } from '../machines/index.js';
import { logoHtml } from '../core/logos.js';

const PLAY = '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M5 2.6v12.8L15 9z"/></svg>';
const PAUSE = '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M4 3h3.4v12H4zM10.6 3H14v12h-3.4z"/></svg>';
const BAR = 52; // height of the site bar, --nav in base.css
const cite = (n) => (n === undefined ? '' : `<sup><a href="#" data-source="${n}" aria-label="Source ${n + 1}">${n + 1}</a></sup>`);

/**
 * How far back to stand, and how far to move the subject, so that `object` fills the space between y = top and y = bottom
 * of a tall stage. It is measured on the model as the shot sees it: centred when it faces the camera, with room to sway.
 */
function frameHero(kit, object, shot, tan, { w, h }, top, bottom) {
  const look = kit.vec(shot.look);
  const back = kit.vec(shot.pos).sub(look);
  const near = back.length();
  back.normalize();
  const right = kit.vec([0, 1, 0]).cross(back).normalize();
  const up = back.clone().cross(right);
  const seen = [[], [], []];
  const add = (p) => {
    const high = p.clone().sub(look);
    if (Math.abs(high.dot(up)) > tan * (near - high.dot(back))) return; // waiting outside the picture for a later chapter
    [0, -0.2, 0.2].forEach((a, i) => {
      const q = kit.vec([p.x * Math.cos(a) + p.z * Math.sin(a), p.y, p.z * Math.cos(a) - p.x * Math.sin(a)]).sub(look);
      seen[i].push([q.dot(right), q.dot(up), q.dot(back)]);
    });
  };
  const corner = new kit.THREE.Matrix4();
  const walk = (o) => {
    if (!o.visible) return;
    o.children.forEach(walk);
    if (!o.isMesh || o.material.isShaderMaterial || (o.material.transparent && o.material.isMeshBasicMaterial)) return; // beams, floor shadows
    const { position } = o.geometry.attributes;
    const jump = Math.ceil(position.count / (o.isInstancedMesh ? 6 : 150));
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k += o.isInstancedMesh ? Math.ceil(o.count / 40) : 1) {
      if (o.isInstancedMesh) o.getMatrixAt(k, corner);
      for (let i = 0; i < position.count; i += jump) {
        const p = kit.vec([position.getX(i), position.getY(i), position.getZ(i)]);
        if (o.isInstancedMesh) p.applyMatrix4(corner);
        add(p.applyMatrix4(o.matrixWorld));
      }
    }
  };
  object.updateMatrixWorld(true);
  walk(object);
  const edges = (list, axis, d) => { // in pixels from the middle of the picture, seen from distance d
    let [lo, hi] = [Infinity, -Infinity];
    list.forEach((p) => {
      const x = (p[axis] * h) / (2 * tan * (d - p[2]));
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    });
    return [lo, hi];
  };
  const middle = (axis, d) => { const [lo, hi] = edges(seen[0], axis, d); return (lo + hi) / 2; };
  const reach = (axis, d) => { const m = middle(axis, d); return Math.max(...seen.flatMap((s) => edges(s, axis, d)).map((x) => Math.abs(x - m))); };
  let [a, b] = [near, near * 8];
  for (let i = 0; i < 12; i++) {
    const d = (a + b) / 2;
    if (reach(0, d) > w * 0.46 || reach(1, d) > (bottom - top) / 2) a = d; else b = d;
  }
  return { fit: ((b / near) * w) / h, x: -middle(0, b) / w, y: 0.5 - ((top + bottom) / 2 + middle(1, b)) / h };
}

/** Scroll-driven tour: camera and explosion follow the chapters. */
function mountTour(section, meta, data, model) {
  const kit = createKit(meta.tone);
  const machine = model.buildMachine(kit);
  const stage = section.querySelector('.tour-stage');
  const panels = [...section.querySelectorAll('.tour-panel')];
  const dots = [...section.querySelectorAll('.steps-dots a')];
  const names = ['hero', ...data.chapters.map((c) => c.id)];
  const shots = names.map((n) => machine.shots[n]);
  names.forEach((n, i) => { if (!shots[i]) throw new Error(`${meta.id}: buildMachine() has no shot called "${n}"`); });
  const home = Object.fromEntries(Object.entries(machine.parts).map(([k, p]) => [k, p.object.position.clone()]));
  const pin = section.querySelector('.pin');
  const amount = Object.fromEntries(Object.keys(machine.parts).map((k) => [k, shots[0].explode ?? 0]));
  const lifted = Object.fromEntries(Object.keys(machine.parts).map((k) => [k, (shots[0].hide || []).includes(k) ? 1 : 0]));
  const tmp = kit.vec([0, 0, 0]);
  const compact = window.matchMedia('(max-width: 860px) and (orientation: portrait)'); // as in machine.css: words below, not beside
  const place = (k, out, gone) => {
    const { object, explode: e = [0, 0, 0] } = machine.parts[k];
    object.position.set(home[k].x + e[0] * out, home[k].y + e[1] * out + gone ** 2 * 7, home[k].z + e[2] * out);
    object.visible = gone < 0.985;
  };

  const view = mountView(section.querySelector('canvas'), { tone: meta.tone, fov: 28, fit: 1.25, drag: true, shadows: 2048, look: { dust: meta.tone === 'dark' ? 0.7 : 0 } });
  view.root.add(machine.object);
  let active = -1;
  let hero = {};

  /** On a tall stage: the shot for panel i, framed to the space its words leave free. */
  const frame = (i) => {
    const { w, h } = view.size;
    if (i) {
      const free = panels[i].firstElementChild.offsetTop - BAR;
      return { fit: Math.max(1.25, w / Math.max(free, 1)), x: 0, y: 0.5 - (BAR + free / 2) / h };
    }
    const [title, low] = panels[0].children;
    const [top, bottom] = [title.offsetTop + title.offsetHeight + 16, low.offsetTop - 12];
    const key = [w, h, top, bottom].join();
    if (hero.key !== key) {
      Object.keys(machine.parts).forEach((k) => place(k, shots[0].explode ?? 0, (shots[0].hide || []).includes(k) ? 1 : 0));
      if (machine.update) machine.update({ t: 0, dt: 0, chapter: 'hero' });
      view.root.rotation.set(0, 0, 0);
      hero = { key, ...frameHero(kit, view.root, shots[0], Math.tan((view.camera.fov * Math.PI) / 360), view.size, top, bottom) };
    }
    return hero;
  };

  view.update = ({ t, dt }) => {
    const y = -section.getBoundingClientRect().top;
    let i = 0;
    while (i < panels.length - 2 && panels[i + 1].offsetTop <= y) i += 1;
    const pos = i + clamp((y - panels[i].offsetTop) / (panels[i + 1].offsetTop - panels[i].offsetTop));
    const f = ramp(pos - i, 0.2, 0.8);
    const [a, b] = [shots[i], shots[i + 1]];
    const snap = (from, to) => (dt ? damp(from, to, 9, dt) : to);

    [0, 1, 2].forEach((k) => {
      view.camera.position.setComponent(k, lerp(a.pos[k], b.pos[k], f));
      view.target.setComponent(k, lerp(a.look[k], b.look[k], f));
    });
    // text sits on the left on wide screens and at the bottom on narrow ones, so the subject moves out of its way
    const chapter = pos < 1 ? ramp(pos, 0.2, 0.8) : 1;
    stage.style.setProperty('--chapter', chapter.toFixed(3));
    if (meta.tone === 'dark') Object.assign(view.look, { shafts: lerp(0.3, 0.12, chapter), dust: 0.7 * (1 - chapter) }); // the air clears for the close-ups
    if (compact.matches) {
      const [from, to] = [frame(i), frame(i + 1)];
      view.fit = lerp(from.fit, to.fit, f);
      view.shift = [lerp(from.x, to.x, f), lerp(from.y, to.y, f)];
    } else {
      view.fit = 1.25;
      view.shift = [lerp(0.13, 0.17, chapter), lerp(0.02, 0, chapter)];
    }
    view.spin.y = snap(view.spin.y, view.spin.y * (1 - chapter));
    view.spin.x = snap(view.spin.x, view.spin.x * (1 - chapter));
    view.root.rotation.set(view.spin.x, view.spin.y + (1 - chapter) * Math.sin(t * 0.25) * 0.35, 0);

    let still = true;
    const parts = Object.keys(machine.parts);
    parts.forEach((k) => {
      const want = (s) => (s === shots[0] ? s.explode ?? 0 : s.explode ?? 1);
      const gone = (s) => ((s.hide || []).includes(k) ? 1 : 0);
      const [open, up] = [lerp(want(a), want(b), f), lerp(gone(a), gone(b), f)];
      amount[k] = snap(amount[k], open);
      lifted[k] = snap(lifted[k], up);
      still = still && Math.abs(amount[k] - open) + Math.abs(lifted[k] - up) < 0.01;
      place(k, amount[k], lifted[k]);
    });
    // a shot can name parts that are sealed inside others: nobody can see them, so they are not drawn until something opens
    const sealed = (k) => [f < 1 ? a : b, f > 0 ? b : a].every((s) => (s.sealed || []).includes(k));
    if (still) parts.filter(sealed).forEach((k) => { machine.parts[k].object.visible = false; });
    if (machine.update) machine.update({ t, dt, chapter: names[Math.round(pos)] });

    const now = Math.round(pos);
    if (now !== active) {
      active = now;
      dots.forEach((d, k) => { if (k === now) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); });
      const part = now && machine.parts[data.chapters[now - 1].part || data.chapters[now - 1].id];
      pin.classList.toggle('on', Boolean(part));
      if (part) pin.lastElementChild.textContent = data.chapters[now - 1].label || data.chapters[now - 1].title;
      view.pinPart = part || null;
    }
  };
  view.afterDraw = () => {
    if (!view.pinPart) return;
    tmp.set(...(view.pinPart.anchor || [0, 0, 0]));
    view.pinPart.object.localToWorld(tmp);
    const p = view.project(tmp);
    const x = clamp(p.x, 12, view.size.w - pin.offsetWidth - 12);
    pin.style.transform = `translate(${x}px, ${clamp(p.y, 64, view.size.h - 20)}px)`;
  };
  const onScroll = () => view.invalidate();
  window.addEventListener('scroll', onScroll, { passive: true });
  dots.forEach((d, k) => d.addEventListener('click', (e) => {
    e.preventDefault();
    panels[k].scrollIntoView({ behavior: motion.paused ? 'auto' : 'smooth' });
  }));
  return () => { window.removeEventListener('scroll', onScroll); view.destroy(); };
}

/** A stage beside a list of steps. Plays through once it is on screen; choosing a step takes over. */
function mountStepper(section, tone, steps, build, seconds) {
  const scene = build(createKit(tone));
  const items = [...section.querySelectorAll('.stepper li')];
  const play = section.querySelector('.play');
  let step = 0;
  let p = 0;
  let playing = !motion.paused;
  const paint = () => {
    items.forEach((li, i) => {
      li.classList.toggle('on', i === step);
      li.querySelector('button').setAttribute('aria-expanded', i === step);
    });
    play.innerHTML = playing ? PAUSE : PLAY;
    play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  };
  const view = mountView(section.querySelector('canvas'), {
    tone, fov: 30, fit: 1.35, drag: true, shadows: true, position: scene.camera.pos, target: scene.camera.look,
  });
  view.root.add(scene.object);
  const cam = scene.shots || steps.map(() => scene.camera);
  view.update = ({ t, dt }) => {
    if (playing) {
      p += dt / seconds;
      if (p >= 1) { p = 0; step = (step + 1) % steps.length; paint(); }
    } else p = dt ? damp(p, 1, 2.2, dt) : 1;
    items[step].style.setProperty('--p', p.toFixed(3));
    const c = cam[step] || scene.camera;
    [0, 1, 2].forEach((k) => {
      view.camera.position.setComponent(k, dt ? damp(view.camera.position.getComponent(k), c.pos[k], 2.6, dt) : c.pos[k]);
      view.target.setComponent(k, dt ? damp(view.target.getComponent(k), c.look[k], 2.6, dt) : c.look[k]);
    });
    scene.update({ t, dt, step, p, s: step + p });
    if (motion.paused && !playing && p > 0.999) view.essential = false; // the step the visitor asked for has settled
  };
  items.forEach((li, i) => li.querySelector('button').addEventListener('click', () => {
    step = i;
    p = 0;
    playing = false;
    view.essential = true;
    paint();
    view.invalidate();
  }));
  play.addEventListener('click', () => {
    playing = !playing;
    view.essential = true;
    paint();
    view.invalidate();
  });
  const onMotion = (e) => { playing = !e.detail; view.essential = false; paint(); };
  window.addEventListener('motionchange', onMotion);
  paint();
  return () => { window.removeEventListener('motionchange', onMotion); view.destroy(); };
}

const stepperHtml = (steps, label) => `<div class="stepper">
  <div class="stage"><canvas aria-label="${esc(label)}" role="img"></canvas><button type="button" class="play"></button></div>
  <ol>${steps.map((s) => `<li><div class="track"></div><button type="button">${esc(s.title)}</button><p>${esc(s.body)}</p></li>`).join('')}</ol>
</div>`;

function html(meta, d) {
  const next = MACHINES[(MACHINES.indexOf(meta) + 1) % MACHINES.length];
  return `
<section class="tour">
  <div class="tour-stage">
    <canvas role="img" aria-label="3D model of ${esc(`${meta.maker} ${meta.name}`)}. Drag or use the arrow keys to turn it."></canvas>
    <div class="pin" aria-hidden="true"><span></span></div>
    <nav class="steps-dots" aria-label="Chapters">${['Overview', ...d.chapters.map((c) => c.title)].map((t) => `<a href="#${meta.id}" aria-label="${esc(t)}" title="${esc(t)}"></a>`).join('')}</nav>
  </div>
  <div class="tour-panel tour-hero">
    <div><p class="maker">${logoHtml(meta)}</p><h1>${esc(meta.name)}</h1></div>
    <div class="low"><p class="lede">${esc(d.tagline)}</p><p>${esc(d.intro)}</p></div>
  </div>
  ${d.chapters.map((c) => `<div class="tour-panel"><div class="tour-card"><h2>${esc(c.title)}</h2><p>${esc(c.body)}</p>${c.specs ? `<dl>${c.specs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</div></div>`).join('')}
</section>
<section class="band"><div class="wrap figures">${d.facts.map((f) => `<div><b>${esc(f.value)}</b><p>${esc(f.label)}${cite(f.source)}</p></div>`).join('')}</div></section>
<section class="band make"><div class="wrap">
  <h2 class="rise">${esc(d.made.title)}</h2>${stepperHtml(d.made.steps, `How ${meta.maker} builds it, step by step`)}
</div></section>
<section class="band compute dark"><div class="wrap">
  <h2 class="rise">${esc(d.how.title)}</h2>${stepperHtml(d.how.steps, `How a ${FAMILIES[meta.family].toLowerCase()} machine computes`)}
</div></section>
<section class="band"><div class="wrap">
  <h2 class="rise">${esc(d.software.title)}</h2><p class="lede" style="margin-top:20px">${esc(d.software.body)}</p>
  <div class="soft-grid">
    <ol class="layers">${d.software.stack.map((l, i) => `<li style="--i:${i}"><b>${esc(l.name)}</b><span>${esc(l.what)}</span></li>`).join('')}</ol>
    <div>
      <div class="code"><header><span>${esc(d.software.code.file)}</span><button type="button" data-copy>Copy</button></header><pre tabindex="0"><code>${esc(d.software.code.source)}</code></pre></div>
      <div class="after-code"><a class="button" href="#os-composer-${meta.id}">Try it in Bloch OS</a><p class="small">${esc(d.software.access)}</p></div>
    </div>
  </div>
</div></section>
<section class="band" style="padding-top:0"><div class="wrap">
  <h2 class="rise">What’s shown, and what’s still open</h2>
  <div class="evidence">
    <div><h3>Demonstrated</h3><ul style="margin-top:16px">${d.reality.proven.map((x) => `<li>${esc(x.text)}${cite(x.source)}</li>`).join('')}</ul></div>
    <div><h3>Not settled yet</h3><ul style="margin-top:16px">${d.reality.open.map((x) => `<li>${esc(x.text)}${cite(x.source)}</li>`).join('')}</ul></div>
  </div>
  <details class="sources"><summary>Sources (${d.sources.length})</summary><ol>${d.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>, ${esc(s.publisher)}${s.date ? `, ${esc(s.date)}` : ''}</li>`).join('')}</ol></details>
</div></section>
<a class="next" href="#${next.id}" style="--next:${next.ground};--next-ink:${next.tone === 'dark' ? '#f4f4f2' : '#121316'}"><span>${esc(next.maker)}</span><b>${esc(next.name)}</b></a>`;
}

export async function prepare({ id }) {
  const meta = byId(id);
  const [{ default: data }, model] = await Promise.all([
    import(`../machines/${id}/data.js`), import(`../machines/${id}/model.js`),
  ]);
  return render(meta, data, model);
}

/** Split out so the dev harness can render a machine that is not in the registry. */
export function render(meta, data, model) {
  return {
    title: `${meta.maker} ${meta.name}`,
    mount(main) {
      const theme = {
        '--ground': meta.ground,
        '--accent': meta.accent,
        '--deep': meta.deep,
        '--bright': meta.tone === 'dark' ? meta.accent : `color-mix(in oklab, ${meta.accent}, white 60%)`,
      };
      const page = el('article.machine', { html: html(meta, data) });
      if (meta.tone === 'dark') page.classList.add('dark');
      const bar = document.getElementById('bar');
      [page, bar, main].forEach((n) => n && Object.entries(theme).forEach(([k, v]) => n.style.setProperty(k, v)));
      if (bar) bar.classList.toggle('dark', meta.tone === 'dark');
      if (bar) bar.style.color = 'var(--ink)';
      main.append(page);
      const steppers = page.querySelectorAll('.stepper');
      const undo = [
        mountTour(page.querySelector('.tour'), meta, data, model),
        mountStepper(steppers[0].closest('section'), meta.tone, data.made.steps, model.buildProcess, 6),
        mountStepper(steppers[1].closest('section'), 'dark', data.how.steps, model.buildCore, 7),
      ];
      page.addEventListener('click', (e) => {
        const src = e.target.closest('[data-source]');
        if (src) {
          e.preventDefault();
          const box = page.querySelector('.sources');
          box.open = true;
          box.querySelectorAll('li')[src.dataset.source]?.querySelector('a').focus();
        }
        const copy = e.target.closest('[data-copy]');
        if (copy) {
          navigator.clipboard.writeText(data.software.code.source).then(
            () => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Select and copy'; },
          );
        }
      });
      return {
        destroy() {
          undo.forEach((f) => f());
          [bar, main].forEach((n) => n && Object.keys(theme).forEach((k) => n.style.removeProperty(k)));
          if (bar) bar.classList.remove('dark');
        },
      };
    },
  };
}
