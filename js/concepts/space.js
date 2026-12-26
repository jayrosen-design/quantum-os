// Scene 5. One point for every number needed to describe n qubits. Each new qubit slides out a full copy of the lattice.
import * as THREE from 'three';
import { clamp, damp, lerp, phaseHex, ramp } from '../core/util.js';
import { rng } from '../quantum/sim.js';
import { bytesFor, formatBytes, readRegister } from './physics.js';
import { onSlide, openStage, pin, slider } from './stagecraft.js';

const DRAWN = 18; // 2^18 points: a 64 × 64 × 64 lattice
const MOST = 60;
const CAPITAN = 5898240 * 2 ** 30; // El Capitan's total memory in bytes, from LLNL

export const html = `
<section class="cx cx-space">
  <canvas role="img" aria-label="A lattice of points that doubles with every qubit until it surrounds you"></canvas>
  <div class="cx-slot" data-slot="all"></div>
  <h2 class="rise">Every added qubit doubles the space</h2>
  <div class="count"><b></b><p></p></div>
  <div class="side">
    <p>One point is one number. An ordinary computer that tracks them all must store each one. A quantum computer holds them at once, but reading it gives back one answer, so its programs must steer the waves toward a useful one.</p>
    ${slider('Qubits', { min: 1, max: MOST, step: 1, value: 12 })}
  </div>
  <p class="drawn"></p>
</section>`;

const eased = (n, b) => ramp(n - b, 0, 1);

function lattice() {
  const count = 2 ** DRAWN;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(count), 1)); // the shader places points by number
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const phases = Array.from({ length: DRAWN }, () => 0);
  const hue = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) { const c = phaseHex((i / 256) * Math.PI * 2, 0.74); hue.set([c >> 16, (c >> 8) & 255, c & 255, 255], i * 4); }
  const map = new THREE.DataTexture(hue, 256, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      grown: { value: new Float32Array(DRAWN) }, phase: { value: phases }, map: { value: map },
      px: { value: 1 }, fog: { value: 1 }, dim: { value: 0 }, pick: { value: 0 }, size: { value: 0.3 }, near: { value: 1 }, glow: { value: 1 },
    },
    vertexShader: `
      uniform float grown[${DRAWN}]; uniform float phase[${DRAWN}]; uniform sampler2D map;
      uniform float px; uniform float fog; uniform float dim; uniform float pick; uniform float size; uniform float near; uniform float glow;
      varying vec4 c;
      void main() {
        vec3 p = vec3(0.); float a = 0.;
        for (int b = 0; b < ${DRAWN}; b++) {
          float bit = float((gl_VertexID >> b) & 1) - .5;
          p[b % 3] += bit * float(1 << (b / 3)) * grown[b];
          a += (bit + .5) * phase[b];
        }
        vec4 v = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * v;
        float mine = abs(float(gl_VertexID) - pick) < .5 ? 1. : 0.;
        float d = -v.z;
        float s = size * px / max(d, .01);
        s = mix(s, max(s, 13.), mine * dim); // keep the chosen point visible from far away
        gl_PointSize = clamp(s, 1.7, 60.);
        float far = exp(-d * fog) * smoothstep(near * .25, near, d) * glow;
        c.rgb = mix(texture2D(map, vec2(a / 6.2831853, .5)).rgb, vec3(1.), max(mine * dim, .12));
        c.a = mix(far * clamp(s / 1.7, .1, 1.) * (1. - .92 * dim), 1., mine * dim);
      }`,
    fragmentShader: `
      varying vec4 c;
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.;
        float r = dot(q, q);
        if (r > 1.) discard;
        float ball = sqrt(1. - r);
        float light = .5 + .7 * max(dot(vec3(q.x, -q.y, ball), normalize(vec3(-.5, .7, .6))), 0.);
        gl_FragColor = vec4(c.rgb * light, c.a * smoothstep(1., .72, r));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  return { points, u: material.uniforms, geo, map };
}

const comma = (n) => (2n ** BigInt(n)).toLocaleString('en-US');

export function mount(section) {
  const stage = openStage(section, { fov: 40, dprCap: 1.5 });
  const { view } = stage;
  const cloud = lattice();
  const { u } = cloud;
  view.root.add(cloud.points);
  const rand = rng(4);
  const big = section.querySelector('.count b');
  const note = section.querySelector('.count p');
  const tag = section.querySelector('.drawn');
  let n = 1;
  let shown = null;
  let t = 0;
  let quiet = 0; // seconds since the slider moved, which paces the readings
  let bits = '';
  const chosen = new THREE.Vector3();

  const choose = () => {
    bits = readRegister(n, rand);
    u.pick.value = parseInt(bits.slice(-DRAWN), 2);
    tag.textContent = `You read ${bits.length > 20 ? `${bits.slice(0, 18)}…` : bits}`;
  };
  onSlide(section, (value, user) => {
    n = value;
    const text = comma(n);
    big.textContent = text;
    big.style.setProperty('--chars', text.length);
    big.classList.toggle('long', text.length > 9);
    const bytes = bytesFor(n);
    note.textContent = `numbers, or ${formatBytes(bytes)} of ordinary memory${bytes > CAPITAN ? ', more than the supercomputer El Capitan has' : ''}${n > DRAWN ? `. We drew the first ${comma(DRAWN)}.` : ''}`;
    quiet = 0;
    choose();
    if (user) stage.wake(2.5);
    return `${n}`;
  });

  view.update = ({ dt }) => {
    const step = stage.ambient(dt);
    t += step;
    quiet += step;
    shown = shown === null || !dt ? n : damp(shown, n, 3.2, dt);
    const drawn = Math.min(shown, DRAWN);
    const wide = 2 ** (drawn / 3); // width of the lattice in steps
    const bend = (Math.PI * 2 * 0.9) / Math.max(4, wide); // about one slow colour wave from side to side
    for (let b = 0; b < DRAWN; b++) { // each qubit brings its own phase, larger for the qubits that span more
      u.grown.value[b] = eased(drawn, b);
      u.phase.value[b] = 2 ** Math.floor(b / 3) * bend * Math.cos(t * 0.11 + (b % 3) * 2.1);
    }
    cloud.geo.setDrawRange(0, 2 ** Math.ceil(drawn - 1e-3));

    const inside = ramp(shown, 11, 18); // step back at first, then let it close around the viewer
    const away = wide * lerp(2.5 + 2.6 / wide, lerp(1.06, 0.62, ramp(shown, 18, MOST)), inside);
    const turn = 0.62 + t * 0.045;
    view.camera.position.set(Math.sin(turn) * away, away * 0.3, Math.cos(turn) * away);
    view.shift[0] = stage.size.w > 860 ? 0.13 * (1 - inside) : 0;
    view.shift[1] = 0.05 * (1 - inside);
    u.px.value = view.canvas.height / (2 * Math.tan((40 * Math.PI) / 360));
    u.size.value = lerp(0.34, 0.15, ramp(shown, 3, 14)) + 0.02 * inside;
    u.fog.value = lerp(0.012, 1.5 / wide, inside);
    u.near.value = lerp(2.5, wide * 0.42, inside);
    u.glow.value = lerp(1, 0.9, inside);

    // every few seconds the register is read: one point stays, the rest go dark, then it is prepared again
    const cycle = quiet % 9;
    if (quiet > 9 && cycle < step) choose();
    u.dim.value = ramp(cycle, 4, 4.8) * (1 - ramp(cycle, 7.6, 8.6));
    tag.classList.toggle('on', u.dim.value > 0.5);
  };
  view.afterDraw = () => {
    chosen.set(0, 0, 0);
    for (let b = 0; b < DRAWN; b++) {
      const k = (((u.pick.value >> b) & 1) - 0.5) * 2 ** Math.floor(b / 3) * u.grown.value[b];
      chosen.setComponent(b % 3, chosen.getComponent(b % 3) + k);
    }
    const p = pin(view, tag, cloud.points, chosen.x, chosen.y, chosen.z);
    const off = p.behind || p.x < 0 || p.x > view.size.w;
    tag.style.transform = `translate(${clamp(p.x, 0, Math.max(0, view.size.w - tag.offsetWidth - 30)).toFixed(0)}px, ${clamp(p.y, 90, view.size.h - 40).toFixed(0)}px)`;
    if (off) tag.classList.remove('on');
  };
  return () => { cloud.map.dispose(); stage.destroy(); };
}
