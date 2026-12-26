// Scene 4. Eight paths leave together and meet at eight answers. The water is the sum of eight circular waves, coloured
// by phase. At each answer the eight arrivals are laid tip to tail as arrows: in step they stand up, otherwise they curl.
import * as THREE from 'three';
import { damp, phaseHex } from '../core/util.js';
import { answerOdds, PATHS, slip, TANK } from './physics.js';
import { onSlide, openStage, percent, pin, slider } from './stagecraft.js';

const LONG = 3.7; // height of eight arrows in a line
const STEM = 0.72; // clears the rail when a chain curls into a loop
const FAN = 0.74; // half angle of the water, in radians

export const html = `
<section class="cx cx-waves">
  <canvas role="img" aria-label="Ripples from eight sources merge into one beam that lands on one of eight answers. Chains of arrows stand up where waves agree and curl where they cancel"></canvas>
  <h2 class="rise">Answers add up like waves</h2>
  <div class="cx-copy">
    <p>Eight paths run at once. Each answer adds up its eight arrivals as arrows, tip to tail. In step, they stand tall. Out of step, they curl round and cancel.</p>
  </div>
  <div class="cx-slot" data-slot="set"></div>
  <ol class="answers">${Array.from({ length: PATHS }, (_, k) => `<li><b>0%</b><span>${k.toString(2).padStart(3, '0')}</span></li>`).join('')}</ol>
  ${slider('Phase step between paths', { min: 0, max: 315, step: 1, value: 225 })}
</section>`;

function palette() {
  const data = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const c = phaseHex((i / 256) * Math.PI * 2, 0.7);
    data.set([c >> 16, (c >> 8) & 255, c & 255, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, 256, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const FIELD = `
  uniform vec3 src[8]; // x, z, head start
  uniform float wave; uniform float time;
  // returns (Re, Im, dRe/dx, dRe/dz) of the summed wave
  vec4 field(vec2 p) {
    vec4 s = vec4(0.);
    for (int j = 0; j < 8; j++) {
      vec2 d = p - src[j].xy;
      float r = length(d) + .02;
      float a = wave * r - time + src[j].z;
      float k = sqrt(${TANK.R.toFixed(1)} / (r + .8)) / 8.;
      vec2 cs = vec2(cos(a), sin(a)) * k;
      s += vec4(cs, -cs.y * wave * d / r);
    }
    return s;
  }`;

function water() {
  const [rows, cols] = [230, 260];
  const pos = new Float32Array((rows + 1) * (cols + 1) * 3);
  const index = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const r = TANK.R * (0.0 + 1.0 * (i / rows));
      const a = FAN * (j / cols * 2 - 1);
      pos.set([r * Math.sin(a), 0, r * Math.cos(a)], (i * (cols + 1) + j) * 3);
      if (i < rows && j < cols) {
        const v = i * (cols + 1) + j;
        index.push(v, v + cols + 1, v + 1, v + 1, v + cols + 1, v + cols + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  const map = palette();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      src: { value: TANK.sources.map(([x, z]) => new THREE.Vector3(x, z, 0)) },
      wave: { value: TANK.k },
      time: { value: 0 },
      map: { value: map },
    },
    vertexShader: `${FIELD}
      varying vec2 p; varying vec3 e;
      void main() {
        p = position.xz;
        vec4 w = modelMatrix * vec4(position.x, .085 * clamp(field(p).x, -1.2, 1.2), position.z, 1.);
        e = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${FIELD}
      uniform sampler2D map; varying vec2 p; varying vec3 e;
      void main() {
        vec4 f = field(p);
        float amp = length(f.xy);
        vec3 hue = texture2D(map, vec2(atan(f.y, f.x) / 6.2831853, .5)).rgb;
        vec3 n = normalize(vec3(-.1 * f.z, 1., -.1 * f.w));
        vec3 v = normalize(e);
        vec3 r = reflect(-v, n);
        float glint = pow(max(dot(r, normalize(vec3(-.35, .75, -.55))), 0.), 26.) * .5;
        float light = .42 + .75 * max(dot(n, normalize(vec3(-.5, .6, .35))), 0.);
        float on = smoothstep(.01, .85, amp * amp);
        vec3 c = vec3(.007, .009, .014) + hue * on * light + vec3(.75, .82, 1.) * glint * (.11 + .4 * on);
        float side = abs(atan(p.x, p.y)) / ${FAN.toFixed(3)};
        float edge = smoothstep(1., .72, side) * smoothstep(.0, .7, length(p)) * smoothstep(${TANK.R.toFixed(1)}, ${(TANK.R - 0.35).toFixed(2)}, length(p));
        gl_FragColor = vec4(c, edge);
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, uniforms: material.uniforms, map };
}

export function mount(section) {
  const stage = openStage(section, { fov: 34 });
  const { view, kit } = stage;
  const sea = water();
  const world = kit.group(sea.mesh);
  world.position.set(0, -0.9, -TANK.R);
  view.root.add(world);

  // rail along the answers, with a stud under each chain
  const R = TANK.R + 0.5;
  const feet = TANK.answers.map(([x, z]) => [(x * R) / TANK.R, (z * R) / TANK.R]);
  world.add(
    kit.tube(Array.from({ length: 33 }, (_, i) => { const a = (i / 16 - 1) * 0.72; return [Math.sin(a) * R, 0, Math.cos(a) * R]; }), 0.022, 'steel', { seg: 120 }),
    kit.instances(new THREE.CylinderGeometry(0.02, 0.02, STEM, 12).translate(0, STEM / 2, 0), 'steel', feet.map(([x, z]) => ({ p: [x, 0, z] }))),
    kit.instances(new THREE.CylinderGeometry(0.09, 0.11, 0.06, 32), 'steel', feet.map(([x, z]) => ({ p: [x, 0, z] }))),
    kit.instances(new THREE.SphereGeometry(0.06, 20, 14), kit.paint(0xf4f4f2, { emissive: 0.7 }), TANK.sources.map(([x, z]) => ({ p: [x, 0.08, z] }))),
  );

  // eight chains of eight arrows
  let step = LONG / PATHS;
  const count = PATHS * PATHS;
  const blank = Array.from({ length: count }, () => ({ p: [0, 0, 0], c: 0xffffff }));
  const skin = () => kit.paint(0xffffff, { roughness: 0.34, metalness: 0.1 });
  const rods = kit.instances(new THREE.CylinderGeometry(0.03, 0.03, step * 0.8, 14).translate(0, step * 0.4, 0), skin(), blank);
  const heads = kit.instances(new THREE.ConeGeometry(0.075, step * 0.34, 18).translate(0, step * 0.83, 0), skin(), blank);
  [rods, heads].forEach((m) => { m.frustumCulled = false; });
  world.add(rods, heads);
  const o = new THREE.Object3D();
  const colour = new THREE.Color();
  let zoom = 1;
  const drawChains = (phi) => {
    step = (LONG / PATHS) * zoom;
    for (let k = 0; k < PATHS; k++) {
      const turn = slip(phi, k);
      let x = feet[k][0];
      let y = STEM;
      for (let j = 0; j < PATHS; j++) {
        const a = j * turn;
        o.position.set(x, y, feet[k][1]);
        o.rotation.set(0, 0, -a);
        o.scale.setScalar(zoom);
        o.updateMatrix();
        const i = k * PATHS + j;
        rods.setMatrixAt(i, o.matrix);
        heads.setMatrixAt(i, o.matrix);
        colour.setHex(phaseHex(a, 0.72));
        rods.setColorAt(i, colour);
        heads.setColorAt(i, colour);
        x += Math.sin(a) * step;
        y += Math.cos(a) * step;
      }
    }
    [rods, heads].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
  };

  const items = [...section.querySelectorAll('.answers li')];
  const range = section.querySelector('.cx-range');
  let phi = 0;
  let shown = null;
  let t = 0;
  onSlide(section, (deg, user) => {
    phi = (deg * Math.PI) / 180;
    const p = answerOdds(phi);
    const best = p.indexOf(Math.max(...p));
    items.forEach((li, k) => {
      li.firstChild.textContent = percent(p[k]);
      li.classList.toggle('lit', p[k] > 0.2);
    });
    if (user) stage.wake(1.2);
    return `${deg}°, most likely ${best.toString(2).padStart(3, '0')}`;
  });

  view.update = ({ dt }) => {
    t += stage.ambient(dt);
    const was = shown;
    shown = shown === null || !dt ? phi : damp(shown, phi, 12, dt);
    if (Math.abs(shown - phi) < 1e-4) shown = phi;
    const wide = stage.size.w > 700;
    const size = wide ? 1 : 1.42; // larger arrows on a phone
    if (shown !== was || size !== zoom) {
      zoom = size;
      drawChains(shown);
      sea.uniforms.src.value.forEach((s, j) => { s.z = TANK.start(shown, j); });
    }
    sea.uniforms.time.value = (t * 2.2) % (Math.PI * 2);
    world.position.y = wide ? -1.5 : -0.6;
    stage.frame('set', wide ? 13.6 : 13.2, wide ? 4.5 : 5.4, [0, wide ? 0.78 : 1.25, 1]);
  };
  let edges = '';
  view.afterDraw = () => {
    const xs = items.map((li, k) => pin(view, li, world, feet[k][0], -0.32, feet[k][1]).x);
    const now = `left:${(xs[0] - 15).toFixed(0)}px;width:${(xs[PATHS - 1] - xs[0] + 30).toFixed(0)}px`;
    if (now !== edges) { // line the slider up so its thumb sits under the answer the beam is hitting
      edges = now;
      const [left, width] = now.split(';').map((x) => x.split(':')[1]);
      range.style.left = left;
      range.style.width = width;
    }
  };
  return () => { sea.map.dispose(); stage.destroy(); };
}
