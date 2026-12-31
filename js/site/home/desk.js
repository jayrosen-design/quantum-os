// Bloch OS as an object: a display floating over a dark desk, running a small simulation. The desk really mirrors it:
// its shader follows each reflected ray to the screen and reads the picture there, softer the further it travelled.
import * as THREE from 'three';
import { mountView } from '../../core/stage.js';
import { weather } from '../../core/surface.js';
import { createKit } from '../../core/kit.js';
import { esc } from '../../core/util.js';
import { APPS } from '../../os/apps/index.js';
import { icon } from '../../os/icons.js';
import { createScreen } from './screen.js';

const DEMOS = [
  ['wormhole', 'Send a qubit into a simulated wormhole and see how much comes out.'],
  ['timecrystal', 'Kick a ring of spins and watch it answer at half the beat.'],
  ['teleport', 'Destroy a quantum state here and rebuild it over there.'],
  ['vortex', 'Tie a whirlpool in a knot and watch it come undone.'],
  ['orbital', 'Cut open the shapes an electron makes round an atom.'],
  ['hofstadter', 'Walk round a fractal made of every energy an electron can have.'],
  ['braid', 'Compute by tying the paths of particles in knots.'],
  ['molecule', 'Pull two atoms apart and find the distance where they rest.'],
];

export const html = `
<section class="desk dark">
  <header>
    <div>
      <h2>Bloch OS</h2>
      <p class="lede">An operating system for a quantum computer you don’t own yet. The machine is pretend. The quantum physics is worked out for real, in your browser.</p>
    </div>
    <a class="button" href="#os">Start Bloch OS</a>
  </header>
  <canvas class="desk-view" aria-hidden="true"></canvas>
  <p class="desk-note">Running on the display now: two rings of ten spins. Every kick is 4% too weak. Almost every linked spin still flips in time with it, and that is a time crystal.</p>
  <ul class="desk-demos">${DEMOS.map(([id, about]) => `
    <li><a href="#os-${id}">${icon(id)}<b>${esc(APPS.find((a) => a.id === id).name)}</b><span>${about}</span></a></li>`).join('')}
  </ul>
</section>`;

const SIZE = [5.6, 3.5];

function stone(kit, r, seed) {
  const geo = new THREE.SphereGeometry(r, 56, 36);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r];
    const k = 1 + 0.06 * Math.sin(x * 3 + seed) * Math.cos(z * 2.4 + seed * 2) + 0.04 * Math.sin(y * 4 + z * 3 + seed);
    p.setXYZ(i, x * r * k * 1.25, y * r * k * 0.62, z * r * k);
  }
  geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, kit.paint(0x2a2623, { roughness: 0.62 }));
  o.castShadow = true;
  return o;
}

export function mount(section) {
  let view = null;
  let gone = false;
  const canvas = section.querySelector('.desk-view');

  function open() {
    const kit = createKit('dark');
    const screen = createScreen();
    const picture = new THREE.CanvasTexture(screen.canvas);
    picture.colorSpace = THREE.SRGBColorSpace;
    picture.anisotropy = 8;
    const refresh = () => { screen.draw(); picture.needsUpdate = true; if (view) view.invalidate(); };

    view = mountView(canvas, { tone: 'dark', fov: 27, fit: 1.6, position: [0, 2.9, 11.9], target: [0, 1.42, 0], shadows: 2048, look: { shafts: 0.22, dust: 0.6 }, dprCap: 1.75 });
    view.key.position.set(-5, 9, 3);
    view.key.color.set(0xffe2bd);

    const display = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(...SIZE), new THREE.MeshBasicMaterial({ map: picture, transparent: true, toneMapped: false }));
    face.position.z = 0.046;
    display.add(kit.box(SIZE[0] + 0.1, SIZE[1] + 0.1, 0.085, 'darkMetal', 0.09), face);

    const uniforms = { screen: { value: picture }, toScreen: { value: new THREE.Matrix4() }, half2: { value: new THREE.Vector2(SIZE[0] / 2, SIZE[1] / 2) } };
    const wood = new THREE.MeshStandardMaterial({ color: 0x241b15, roughness: 0.42, metalness: 0.1, transparent: true, envMapIntensity: 0.1 });
    wood.onBeforeCompile = (s) => {
      weather(s, wood);
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSpot; uniform sampler2D screen; uniform mat4 toScreen; uniform vec2 half2;
        float speck(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(speck(i), speck(i + vec2(1., 0.)), f.x), mix(speck(i + vec2(0., 1.)), speck(i + 1.), f.x), f.y); }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // walnut: year rings cut lengthwise, bent by slow noise, with fine pores along the grain
        float bend = cloud(vSpot.xz * vec2(.35, .9)) * 2.6 + cloud(vSpot.xz * vec2(1.1, 3.)) * .5;
        float ring = fract(vSpot.z * 2.3 + bend); ring = smoothstep(0., .75, ring) * (1. - smoothstep(.86, 1., ring));
        float pore = cloud(vSpot.xz * vec2(5., 170.)) * .6 + cloud(vSpot.xz * vec2(14., 420.)) * .4;
        pore = mix(pore, .5, clamp(fwidth(vSpot.z) * 90., 0., 1.)); // too fine to see from far away
        diffuseColor.rgb *= mix(vec3(1.5, 1.38, 1.25), vec3(.5, .46, .44), ring) * (.7 + .6 * pore);
        roughnessFactor = clamp(roughnessFactor * (1.15 - .3 * pore), .05, 1.);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        diffuseColor.a = smoothstep(6.4, 3.6, abs(vSpot.x)) * smoothstep(-2.6, -.9, vSpot.z);
        vec3 ray = reflect(normalize(vSpot - cameraPosition), vec3(0., 1., 0.));
        vec3 a = (toScreen * vec4(vSpot, 1.)).xyz;
        vec3 b = (toScreen * vec4(ray, 0.)).xyz;
        float far = -a.z / b.z;
        vec2 hit = (a.xy + b.xy * far) / half2;
        float soft = .02 + far * .05;
        float inside = smoothstep(1. + soft, 1. - soft, abs(hit.x)) * smoothstep(1. + soft, 1. - soft, abs(hit.y)) * step(0., far);
        vec3 seen = textureLod(screen, clamp(hit * .5 + .5, .004, .996), 1.2 + far * 1.5).rgb;
        float shine = .34 + .66 * pow(1. - abs(ray.y), 3.);
        totalEmissiveRadiance += seen * inside * shine * (.44 + .36 * pore);
        vec3 spill = textureLod(screen, vec2(.5), 9.).rgb;
        totalEmissiveRadiance += spill * diffuseColor.rgb * 5. / (1. + dot(a, a) * .32);`);
    };
    const top = new THREE.Mesh(new THREE.PlaneGeometry(13, 11), wood);
    top.rotation.x = -Math.PI / 2;
    top.position.z = 2.9;
    top.receiveShadow = true;
    const stones = [stone(kit, 0.42, 1.2), stone(kit, 0.25, 3.1)];
    stones[0].position.set(3.3, 0.2, 1.3);
    stones[1].position.set(2.5, 0.12, 1.75);
    view.root.add(display, top, ...stones);

    let since = 0;
    view.update = ({ t, dt }) => {
      display.position.set(-0.12, 2.04 + 0.035 * Math.sin(t * 0.8), 0);
      display.rotation.set(-0.05, 0.2 + 0.05 * Math.sin(t * 0.33), 0);
      display.updateMatrixWorld();
      uniforms.toScreen.value.copy(display.matrixWorld).invert();
      since += dt;
      if (since > 0.4) { since = 0; screen.advance(); refresh(); }
    };
    screen.ready.then(() => { if (!gone) refresh(); });
    document.fonts.ready.then(() => { if (!gone) refresh(); });
  }

  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); open(); } }, { rootMargin: '40% 0px' });
  near.observe(canvas);
  return () => { gone = true; near.disconnect(); if (view) view.destroy(); };
}
