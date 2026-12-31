// Teleporter: a message qubit crosses from Alice to Bob as entanglement plus two ordinary bits.
import * as THREE from 'three';
import { mountView, motion } from '../../../core/stage.js';
import { createKit } from '../../../core/kit.js';
import { el, clamp, lerp, ramp, damp } from '../../../core/util.js';
import { lineChart } from '../../../core/charts.js';
import {
  DISTANCES, delay, formatDelay, direction, angles, runOnce, exact, averageFidelity, CLASSICAL_LIMIT, repeat,
} from './physics.js';

const BLUE = new THREE.Color(0x5b8cff);
const ORANGE = new THREE.Color(0xe8663d);
const PEARL = new THREE.Color(0xf1ece2);
const PI = Math.PI;

const PRESETS = [
  { label: '|0⟩', name: 'state 0', theta: 0, phi: 0 },
  { label: '|1⟩', name: 'state 1', theta: PI, phi: 0 },
  { label: '|+⟩', name: 'plus, an equal mix', theta: PI / 2, phi: 0 },
  { label: '|i⟩', name: 'i, an equal mix a quarter turn on', theta: PI / 2, phi: PI / 2 },
];

// Moments of a run, in seconds on screen.
const T = { join: 1.5, flash: 1.5, bits: 2.5, arrive: 5.7, flip: 6.2, phase: 7.1, done: 8 };

const REST = new THREE.Vector3(1.04, 0.16, 0.5); // where Alice keeps her half of the pair, relative to her message

/** Quantum axes (z up) → scene axes, as in kit.blochSphere. */
const toScene = ({ x, y, z }) => new THREE.Vector3(x, z, -y);

// Light added over a transparent canvas: alpha follows brightness so the page background still shows through.
const LIGHT_OUT = `vec4 light(vec3 c){vec3 s=linearToOutputTexel(vec4(c,1.)).rgb;float k=clamp(max(s.r,max(s.g,s.b)),0.,1.);return vec4(s/max(k,.001),k);}`;

// ---------------------------------------------------------------- scenery

const NOISE = `
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}`;

// Coarse outlines of the land, [longitude, latitude]; the shader roughens the coasts.
const LAND = [
  [-17, 15, -16, 21, -10, 29, -6, 35, 3, 37, 10, 37, 11, 33, 20, 32, 25, 32, 32, 31, 34, 27, 37, 21, 43, 12, 51, 12, 48, 5, 41, -2, 40, -10, 40, -16, 35, -20, 35, -25, 31, -30, 26, -34, 19, -34, 15, -27, 12, -17, 13, -8, 9, -1, 9, 4, 4, 6, -4, 5, -8, 4, -13, 9],
  [-9, 37, -9, 43, -2, 43, -1, 46, -4, 48, 2, 51, 8, 54, 8, 57, 11, 56, 13, 54, 20, 55, 24, 59, 30, 60, 22, 61, 25, 65, 21, 65, 17, 61, 18, 60, 13, 55.5, 8, 58, 5, 61, 12, 66, 20, 70, 28, 71, 40, 67, 44, 67, 55, 69, 68, 69, 70, 73, 80, 73, 100, 77, 110, 74, 130, 72, 150, 71, 170, 69, 180, 68, 180, 65, 172, 60, 163, 60, 162, 56, 157, 51, 155, 58, 143, 59, 136, 55, 140, 50, 135, 43, 129, 41, 129, 35, 126, 35, 125, 39, 121, 39, 118, 38, 122, 37, 119, 35, 122, 30, 117, 23, 110, 21, 106, 20, 109, 12, 105, 9, 100, 13, 103, 3, 101, 3, 98, 9, 97, 17, 92, 22, 86, 20, 80, 15, 80, 10, 77, 8, 73, 17, 72, 21, 67, 25, 57, 26, 56, 27, 50, 30, 48, 30, 51, 25, 56, 25, 59, 22, 52, 16, 43, 13, 39, 21, 35, 28, 35, 32, 36, 37, 27, 37, 27, 41, 36, 42, 41, 41, 38, 46, 33, 46, 28, 44, 28, 41, 23, 40, 23, 37, 20, 40, 14, 45, 13, 44, 18, 40, 16, 38, 10, 44, 3, 43, 0, 40, -2, 37, -6, 36],
  [-168, 66, -160, 70, -140, 70, -125, 70, -110, 68, -95, 69, -82, 69, -94, 60, -93, 58, -82, 55, -79, 52, -78, 60, -70, 61, -64, 59, -56, 52, -66, 49, -61, 46, -70, 43, -74, 40, -76, 35, -81, 31, -80, 26, -83, 29, -90, 30, -97, 27, -97, 21, -91, 18.5, -87, 21, -88, 16, -83, 15, -83, 10, -79, 9, -83, 8.5, -92, 14, -105, 20, -110, 24, -114, 31, -110, 23, -117, 33, -124, 40, -124, 48, -133, 56, -146, 60, -158, 57, -162, 59, -166, 62],
  [-79, 9, -72, 12, -62, 10, -52, 5, -50, 0, -35, -6, -39, -15, -41, -22, -48, -26, -54, -34, -58, -38, -65, -42, -68, -50, -67, -55, -74, -52, -73, -40, -71, -30, -70, -18, -76, -14, -81, -6, -80, 1, -77, 4],
  [-44, 60, -53, 66, -58, 75, -68, 77, -60, 82, -30, 83, -20, 80, -20, 73, -30, 68, -40, 65],
  [114, -22, 122, -18, 130, -12, 136, -12, 140, -17, 142, -11, 146, -19, 153, -26, 150, -37, 144, -38, 138, -34, 131, -32, 118, -35, 115, -33],
  [-180, -78, -60, -73, -57, -64, -50, -76, 0, -70, 50, -67, 100, -66, 150, -68, 180, -78, 180, -90, -180, -90],
  [-5, 50, 1, 51, 0, 53, -2, 57, -5, 58, -4, 54], [131, 32, 136, 34, 141, 36, 143, 43, 140, 41, 137, 36], [44, -25, 47, -25, 50, -15, 44, -17],
  [109, 1, 113, -3, 117, -1, 119, 5, 115, 5], [95, 5, 105, -5, 104, -2, 100, 2], [131, -1, 141, -3, 150, -10, 140, -8],
  [167, -46, 174, -41, 178, -38, 173, -35, 172, -41], [-24, 65, -14, 65, -18, 66.5], [105, -7, 114, -8, 114, -9, 106, -8],
];

function landTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillRect(0, 0, 1024, 512);
  g.filter = 'blur(3px)';
  g.fillStyle = '#fff';
  LAND.forEach((p) => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(((p[i] + 180) / 360) * 1024, ((90 - p[i + 1]) / 180) * 512);
    g.fill();
  });
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A lit planet with a thin atmosphere. kind 0 is Earth, 1 is Mars. */
function planet(r, kind, { sun = [-0.55, 0.5, 0.65], detail = 1, longitude = 0, latitude = 0, seg = 96, air = 1.045 } = {}) {
  const uniforms = {
    land: { value: kind ? null : landTexture() },
    sun: { value: new THREE.Vector3(...sun).normalize() },
    drift: { value: 0 },
    detail: { value: detail },
  };
  const vertexShader = `varying vec3 o,n,v;void main(){o=normalize(position);n=normalize(mat3(modelMatrix)*normal);
    vec4 w=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`;
  const surface = kind ? `
    float a=fbm(p*2.1+fbm(p*3.)*1.4),b=fbm(p*7.*detail+3.);
    vec3 c=mix(vec3(.2,.065,.03),vec3(.62,.26,.12),smoothstep(.3,.68,a*.75+b*.25));
    c=mix(c,vec3(.76,.42,.23),smoothstep(.55,.75,b)*.5);
    c*=.82+.36*fbm(p*18.*detail);
    c=mix(c,vec3(.86,.83,.8),smoothstep(.93,.955,abs(p.y)+.03*(b-.5)));
    vec3 col=c*(day*1.25+.012);` : `
    vec3 q=p+.045*(vec3(fbm(p*9.*detail),fbm(p*9.*detail+4.),fbm(p*9.*detail+8.))-.5);
    vec2 uv=vec2(atan(-q.z,q.x)/6.2831853+.5,asin(clamp(normalize(q).y,-1.,1.))/3.1415927+.5);
    float l=smoothstep(.42,.58,texture2D(land,uv).r),f=fbm(p*8.*detail),lat=abs(p.y);
    vec3 ground=mix(vec3(.055,.105,.04),vec3(.33,.25,.14),smoothstep(.38,.62,f+.28*(1.-smoothstep(.12,.42,abs(lat-.4)))-.12));
    ground=mix(ground,vec3(.8,.84,.88),smoothstep(.9,.97,lat+.08*(f-.5)));
    vec3 sea=mix(vec3(.006,.03,.085),vec3(.012,.085,.15),f);
    vec3 c=mix(sea,ground,l);
    vec3 h=normalize(sun+v);
    c+=(1.-l)*vec3(1.,.9,.72)*pow(max(dot(n,h),0.),90.)*.55;
    vec3 w=p*vec3(2.6,4.2,2.6)*detail+vec3(drift,0.,drift*.6);
    float cl=smoothstep(.5,.74,fbm(w+1.7*fbm(w*1.6)));
    c=mix(c,vec3(.88,.91,.95),cl*.88);
    float town=l*(1.-cl)*pow(noise(p*70.*detail)*noise(p*31.*detail+9.),3.)*smoothstep(.05,-.12,dot(n,sun));
    vec3 col=c*(day*1.3+.008)+vec3(1.,.62,.28)*town*3.;`;
  const rim = kind ? 'vec3(.55,.33,.22)' : 'vec3(.22,.47,1.)';
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg / 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: `uniform sampler2D land;uniform vec3 sun;uniform float drift,detail;varying vec3 o,n,v;${NOISE}
      void main(){vec3 p=normalize(o);float day=smoothstep(-.12,.35,dot(n,sun))*(.25+.75*max(dot(n,sun),0.));${surface}
      float e=pow(1.-max(dot(n,v),0.),3.);col+=${rim}*e*smoothstep(-.25,.4,dot(n,sun))*${kind ? '.35' : '.9'};
      gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>\n}`,
  }));
  if (!kind) body.material.addEventListener('dispose', () => uniforms.land.value.dispose());
  const sky = new THREE.Mesh(new THREE.SphereGeometry(r * air, seg, seg / 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: `uniform vec3 sun;varying vec3 o,n,v;${LIGHT_OUT}void main(){float e=max(dot(-n,v),0.)/${Math.sqrt(1 - 1 / air ** 2).toFixed(4)};
      gl_FragColor=light(${rim}*pow(min(e,1.),2.6)*smoothstep(-.35,.5,dot(n,sun))*${kind ? '.5' : '1.1'});}`,
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(body);
  body.rotation.y = -((longitude + 90) * PI) / 180; // bring this longitude to face the camera
  tilt.rotation.x = (latitude * PI) / 180;
  g.add(tilt, sky);
  g.userData.turn = (t) => { body.rotation.y = -((longitude + 90) * PI) / 180 + t * 0.006; uniforms.drift.value = t * 0.01; };
  return g;
}

function stars(kit, count) {
  const rand = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(9182);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [a, z] = [rand() * 2 * PI, rand() * 2 - 1];
    const k = Math.sqrt(1 - z * z);
    pos.set([Math.cos(a) * k * 60, z * 60, Math.sin(a) * k * 60], i * 3);
    const b = 0.45 + 0.55 * rand() ** 4;
    col.set([b * (0.85 + 0.15 * rand()), b * 0.92, b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const map = kit.glow(0xffffff, 1).material.map;
  return new THREE.Points(g, new THREE.PointsMaterial({
    size: 1.15, map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}

const post = (kit, x, y, z, floor) => kit.group(
  kit.rod([x, floor, z], [x, y - 1.02, z], 0.05, 'steel'),
  kit.at(kit.lathe([[0, 0], [0.34, 0], [0.34, 0.05], [0.12, 0.1], [0.09, 0.22], [0, 0.22]], 'steelBrushed'), x, floor, z),
);

const SETS = {
  lab(kit) {
    const [A, B, floor] = [[-1.55, -0.66, 1.3], [1.5, 0.82, -2.6], -2.05];
    const table = kit.at(kit.opticalTable(9.5, 9), 0, floor, -1);
    table.rotation.y = 0.32;
    const y = -1.56;
    const turn = (m, x, z, r) => { const o = kit.at(m, x, y, z); o.rotation.y = r; return o; };
    const racks = [-4.4, -3.1, -1.8, 3.2, 4.5].map((x, i) => kit.at(kit.cabinet(1.15, 4.4 - (i % 2) * 0.5, 0.9, { panels: 7 + (i % 3), lights: i % 2 ? 0x8fb8ff : 0xffc27a }), x, floor - 0.9, -8.2));
    const bench = kit.group(
      table, post(kit, ...A, floor), post(kit, ...B, floor), ...racks,
      turn(kit.mirror(0.17), 0.95, 1.1, 2.2), turn(kit.mirror(0.17), 0.98, -2.62, -0.7),
      turn(kit.lens(0.2), 0.3, 1.42, 1.3), turn(kit.lens(0.2), 0.96, 0.1, 0), turn(kit.lens(0.17), 0.97, -1.2, 0),
      kit.at(kit.box(1.5, 0.5, 0.8, 'aluminium', 0.05), -2.7, floor + 0.27, -2.4), kit.at(kit.box(0.5, 0.2, 0.3, 'blackGloss', 0.03), -2.5, floor + 0.27, -1.95),
      kit.at(kit.box(0.7, 0.42, 0.6, 'black', 0.04), 3.1, floor + 0.23, -0.6), kit.at(kit.objective(0.5, 'steelBrushed'), 2.6, floor + 0.05, 0.3),
      turn(kit.mirror(0.14), -1.3, -2.3, 1.2), turn(kit.lens(0.16), -0.6, -2.4, 1.57), turn(kit.lens(0.16), -0.1, -2.42, 1.57),
    );
    return {
      A, B, wind: 0.045, object: bench, link: [[-0.35, y, 1.7], [0.3, y, 1.42], [0.9, y, 1.12], [0.97, y, 0.7], [0.98, y, -2.3], [1.15, y, -2.6]],
      bits: [[-1.55, y, 1.5], [-1, floor + 0.05, 2.1], [1.7, floor + 0.05, 1.7], [2.2, floor + 0.05, -1.6], [1.5, y, -2.6]],
    };
  },
  city(kit) {
    const [A, B, floor] = [[-1.5, -0.5, 1.6], [1.45, 1.0, -3.2], -2.3];
    const rand = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(77);
    const windows = kit.texture(96, 192, (g, w, h) => {
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 8; x++) {
          if (rand() > 0.42) continue;
          g.fillStyle = rand() < 0.75 ? `rgba(255,${190 + rand() * 40},${120 + rand() * 60},${0.35 + rand() * 0.65})` : 'rgba(190,214,255,.7)';
          g.fillRect(x * 12 + 3, y * 12 + 4, 6, 6);
        }
      }
    });
    const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const uv = block.attributes.uv;
    for (let i = 8; i < 16; i++) uv.setXY(i, 0.01, 0.01); // roofs stay dark
    const river = (x, z) => Math.abs(z + 0.9 - 0.55 * Math.sin(x * 0.7)) < 0.42;
    const list = [];
    for (let i = -20; i <= 20; i++) {
      for (let j = -22; j <= 7; j++) {
        const [x, z] = [i * 0.44 + (rand() - 0.5) * 0.08, j * 0.44 - 1 + (rand() - 0.5) * 0.08];
        const clear = (p, r) => Math.hypot(x - p[0], z - p[2]) < r;
        const height = 0.16 + rand() ** 3 * 0.85 + 0.35 * Math.exp(-((x - 1) ** 2 + (z + 5) ** 2) / 9);
        if (river(x, z) || clear(A, 0.5) || clear(B, 0.45) || i % 5 === 0 || Math.abs(x + 0.44) < 0.24 || rand() < 0.06) continue;
        list.push({ p: [x, floor, z], s: [0.24 + rand() * 0.12, z > 0.6 ? height * 0.55 : height, 0.24 + rand() * 0.12], c: [0x5a606e, 0x6b665f, 0x4c525f, 0x746a60][Math.floor(rand() * 4)] });
      }
    }
    const town = kit.instances(block, new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.85, emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: 1.1,
    }), list);
    const ground = kit.at(kit.box(40, 0.1, 30, kit.paint(0x1d2029, { roughness: 0.9 }), 0), 0, floor - 0.05, -6);
    const waterLine = Array.from({ length: 40 }, (_, k) => { const x = -12 + k * 0.62; return [x, floor + 0.004, -0.9 + 0.55 * Math.sin(x * 0.7)]; });
    const water = kit.tube(waterLine, 0.36, kit.paint(0x39465f, { metalness: 0.85, roughness: 0.12 }), { seg: 120, sides: 10 });
    water.scale.y = 0.01;
    water.position.y = floor;
    const tower = kit.group( // a broadcast tower like Berlin's
      kit.lathe([[0.17, 0], [0.09, 0.3], [0.06, 1], [0.05, 1.72], [0, 1.72]], 'ceramic'),
      kit.at(kit.sphere(0.17, 'steel'), 0, 1.8, 0), kit.at(kit.lathe([[0.03, 0], [0.026, 0.5], [0.008, 0.95], [0, 0.95]], 'white'), 0, 1.94, 0),
    );
    tower.scale.setScalar(1.35);
    const roof = (p, h) => kit.group(
      kit.at(kit.box(0.72, h, 0.72, 'darkMetal', 0.02), p[0], floor + h / 2, p[2]), kit.at(kit.box(0.8, 0.05, 0.8, 'steelBrushed', 0.02), p[0], floor + h, p[2]),
      kit.rod([p[0], floor + h, p[2]], [p[0], p[1] - 1.02, p[2]], 0.05, 'steel'),
    );
    const street = floor + 0.05;
    const fibre = [[-0.46, street + 0.3, 1.95], [-0.44, street, 1.7], [-0.44, street, -2.4], [-0.25, street, -2.7], [1.2, street, -2.74], [1.45, street + 0.2, -2.8]];
    return {
      A, B, wind: 0.04, buried: true, link: fibre, bits: [[-1.5, -1.5, 1.98], [-1.1, street, 2.05], ...fibre.slice(1), [1.45, 0, -2.9]], fog: [0xa8786e, 9.5, 24], object: kit.group(ground, town, water, kit.at(tower, -1.35, floor, -4.6), roof(A, 0.55), roof(B, 1.3)),
    };
  },
  orbit(kit) {
    const [A, B] = [[-1.5, -0.95, 1.2], [1.35, 1.0, -2.4]];
    const earth = kit.at(planet(15, 0, { detail: 2.6, longitude: 82, latitude: 62, sun: [-0.7, 0.42, 0.35], seg: 160, air: 1.014 }), -1, -17.6, -5);
    const dome = kit.group(
      kit.at(kit.cylinder(0.3, 0.26, 'white'), 0, 0.13, 0), kit.at(kit.lathe([[0.3, 0], [0.285, 0.1], [0.22, 0.21], [0.12, 0.275], [0, 0.3]], 'aluminium'), 0, 0.26, 0),
      kit.at(kit.box(0.11, 0.3, 0.2, 'black', 0.03), 0.03, 0.44, 0.17), kit.at(kit.box(0.5, 0.16, 0.34, 'white', 0.02), -0.5, 0.08, 0.05),
      kit.at(kit.plate(1.15, 0.05, 'ceramic'), -0.05, -0.02, 0),
    );
    const cells = kit.texture(256, 128, (g, w, h) => {
      g.fillStyle = '#101b3d';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c9d2e6';
      g.lineWidth = 1.5;
      for (let x = 0; x <= 8; x++) { g.beginPath(); g.moveTo((x * w) / 8, 0); g.lineTo((x * w) / 8, h); g.stroke(); }
      for (let y = 0; y <= 4; y++) { g.beginPath(); g.moveTo(0, (y * h) / 4); g.lineTo(w, (y * h) / 4); g.stroke(); }
    });
    const panel = () => kit.mesh(new THREE.BoxGeometry(1.15, 0.02, 0.5), new THREE.MeshStandardMaterial({ map: cells, metalness: 0.55, roughness: 0.28 }));
    const craft = kit.group(
      kit.box(0.46, 0.46, 0.54, 'gold', 0.03), kit.at(kit.cylinder(0.15, 0.34, 'black'), 0, -0.36, 0), kit.at(kit.torus(0.15, 0.014, 'steel'), 0, -0.53, 0),
      kit.at(panel(), 0.92, 0, 0), kit.at(panel(), -0.92, 0, 0), kit.rod([-0.35, 0, 0], [0.35, 0, 0], 0.03, 'steel'),
      kit.at(kit.lathe([[0, 0], [0.16, 0.05], [0.2, 0.12], [0.19, 0.12], [0.15, 0.06], [0, 0.015]], 'white'), 0.05, 0.24, 0.1),
    );
    craft.position.set(1.75, 2.62, -4.2);
    craft.rotation.set(0.5, -0.45, 0.2);
    return {
      A, B, sky: 900, link: [[0.4, 0.1, -0.5]], bits: [[-1.5, -0.95, 1.2], [0.2, -0.35, -0.4], [1.35, 1.0, -2.4]],
      object: kit.group(earth, kit.at(dome, A[0], A[1] - 1.75, A[2]), craft), tick: (t) => { earth.userData.turn(t * 0.6); craft.rotation.y = -0.45 + 0.1 * Math.sin(t * 0.23); },
    };
  },
  mars(kit) {
    const [A, B] = [[-1.45, -0.62, 1.1], [1.4, 0.85, -2.4]];
    const earth = kit.at(planet(2.5, 0, { longitude: -18, latitude: 24 }), -3.1, -3.35, -2.4);
    const mars = kit.at(planet(1.5, 1, { longitude: 40, latitude: 12 }), 3.45, 2.75, -7.5);
    return {
      A, B, sky: 1300, link: [[0.45, 0.3, -0.6]], bits: [[-1.45, -0.62, 1.1], [0.2, -0.3, -0.3], [1.4, 0.85, -2.4]],
      object: kit.group(earth, mars), tick: (t) => { earth.userData.turn(t * 3); mars.userData.turn(t * 3); },
    };
  },
};

// ---------------------------------------------------------------- the stage

/** A Bloch sphere held in a gimbal: the same instrument at both ends. */
function station(kit) {
  const paintOf = () => kit.paint(0xffffff, { emissive: 0.5 });
  const sphere = kit.blochSphere();
  const [shaft, tip, spot] = sphere.arrow.children;
  const skin = paintOf();
  shaft.material = skin;
  tip.material = skin;
  shaft.scale.x = 1.5;
  shaft.scale.z = 1.5;
  const poles = [kit.at(kit.sphere(0.05, kit.paint(0x5b8cff, { emissive: 0.7 }), 16), 0, 1, 0), kit.at(kit.sphere(0.05, kit.paint(0xe8663d, { emissive: 0.7 }), 16), 0, -1, 0)];
  const outer = kit.mesh(new THREE.TorusGeometry(1.17, 0.03, 16, 120), 'steel');
  const inner = kit.mesh(new THREE.TorusGeometry(1.1, 0.016, 12, 120), 'brass');
  const studs = kit.instances(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 24), 'steelBrushed', [
    { p: [1.17, 0, 0], r: [0, 0, PI / 2] }, { p: [-1.17, 0, 0], r: [0, 0, PI / 2] }, { p: [0, 1.17, 0] }, { p: [0, -1.17, 0] },
  ]);
  const ghosts = Array.from({ length: 4 }, () => {
    const m = new THREE.MeshBasicMaterial({ color: 0xe9eefb, transparent: true, opacity: 0, depthWrite: false });
    const g = kit.group(
      kit.mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.84, 10).translate(0, 0.42, 0), m),
      kit.mesh(new THREE.ConeGeometry(0.055, 0.16, 16).translate(0, 0.92, 0), m),
    );
    g.children.forEach((c) => { c.castShadow = false; c.receiveShadow = false; });
    g.userData.m = m;
    return g;
  });
  const core = kit.glow(0xdfe8ff, 0.42, 0);
  const halo = kit.glow(0xffffff, 3.4, 0);
  const flash = kit.mesh(new THREE.TorusGeometry(1, 0.012, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  flash.castShadow = false;
  const object = kit.group(sphere.object, ...poles, outer, inner, studs, ...ghosts, core, halo, flash);
  object.scale.setScalar(0.78);
  const colour = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    object, core, halo, flash, ghosts, inner, outer,
    /** Draw the arrow for a Bloch vector, blue towards |0⟩ and orange towards |1⟩. */
    show(v) {
      sphere.set(v);
      const k = clamp(v.z / Math.max(0.05, Math.hypot(v.x, v.y, v.z)), -1, 1);
      colour.copy(PEARL).lerp(k > 0 ? BLUE : ORANGE, Math.abs(k) ** 0.8);
      skin.color.copy(colour);
      skin.emissive.copy(colour);
      spot.material.color.copy(colour);
    },
    aim(ghost, v) { ghost.quaternion.setFromUnitVectors(up, toScene(v).normalize()); },
  };
}

/** The entangled link: two fine strands wound around each other, with light running both ways. */
function strandMaterial(tint) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, fade: { value: 1 }, noise: { value: 0 }, tint: { value: new THREE.Color(tint) }, way: { value: 1 }, pull: { value: new THREE.Vector3() } },
    vertexShader: `uniform vec3 pull;uniform float time,noise;varying float u;varying float f;float h(float x){return fract(sin(x*91.7)*4375.5);}
      void main(){u=uv.x;vec3 p=position;float s=floor(uv.x*70.);float j=mix(h(s+floor(time*2.)),h(s+1.+floor(time*2.)),fract(uv.x*70.));
      p+=(vec3(j,h(s*1.7+floor(time*2.)),h(s*2.3))-.5)*noise*.34*smoothstep(0.,.1,uv.x)*smoothstep(1.,.9,uv.x)+pull*pow(1.-uv.x,3.);
      vec4 m=modelViewMatrix*vec4(p,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform float time,fade,noise,way;uniform vec3 tint;varying float u;varying float f;${LIGHT_OUT}
      void main(){float d=fract(u*3.-way*time*.22);float p=pow(1.-abs(d-.5)*2.,7.);
      float gap=mix(1.,step(.45,fract(sin(floor(u*46.)*12.9+floor(time*2.)*3.)*437.5)),noise);
      gl_FragColor=light(tint*(.3+1.4*p)*gap*fade*f);}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function trailMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { head: { value: -1 }, fade: { value: 1 } },
    vertexShader: 'varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float head,fade;varying float u;${LIGHT_OUT}void main(){float d=head-u;float a=step(0.,d)*exp(-d*9.);
      gl_FragColor=light(vec3(1.,.93,.82)*(a*1.1+.05)*fade);}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function twist(curve, turns, r, phase) {
  const frames = curve.computeFrenetFrames(240, false);
  const pts = Array.from({ length: 241 }, (_, i) => {
    const u = i / 240;
    const a = phase + u * turns * 2 * PI;
    const k = r * Math.sin(PI * u) ** 0.5;
    return curve.getPointAt(u).addScaledVector(frames.normals[i], Math.cos(a) * k).addScaledVector(frames.binormals[i], Math.sin(a) * k);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 480, 0.011, 6);
}

const button = (label, onclick, extra = {}) => el('button', { type: 'button', onclick, ...extra }, label);

export function mount(root, os) {
  const sent = { theta: 1.02, phi: 0.7 }; // the message
  const state = { place: 'mars', F: 0.95, useBits: true, run: null };
  let F = state.F;
  let dead = false;

  // ---------------- markup
  const canvas = el('canvas', { 'aria-hidden': true });
  const title = el('h2', {}, '');
  const lead = el('p', {}, '');
  const over = el('div.app-over.tp-over', { 'aria-live': 'polite' }, title, lead);
  const label = (name) => { const s = el('span'); return { node: el('div.tp-label', {}, el('b', {}, name), s), sub: s }; };
  const alice = label('Alice');
  const bob = label('Bob');
  const chips = [0, 1].map(() => el('span.tp-bit', { hidden: true }, '0'));
  const grab = el('div.tp-grab', {
    tabindex: 0, role: 'slider', 'aria-label': 'Message arrow. Drag it, or use the arrow keys.', 'aria-valuemin': 0, 'aria-valuemax': 180, 'aria-valuenow': 58,
  });
  const clock = el('b');
  const pace = el('span');
  const fill = el('i');
  const trip = el('div.tp-trip', {}, el('div.tp-track', {}, fill), clock, pace);
  const stage = el('div.app-stage.tp-stage', {}, canvas, over, alice.node, bob.node, grab, ...chips, trip);

  const go = button('Teleport', () => start(), { class: 'btn primary tp-go' });
  const seg = (items, pressed, pick, name) => {
    const buttons = items.map((it) => button(it.label, () => pick(it), { 'aria-label': it.name || null }));
    const node = el('div.seg', { role: 'group', 'aria-label': name }, ...buttons);
    const mark = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', pressed(items[i])));
    mark();
    return { node, mark };
  };
  const range = (name, min, max, step, value, oninput) => {
    const out = el('output');
    const input = el('input', { type: 'range', min, max, step, value, 'aria-label': name });
    input.addEventListener('input', () => oninput(Number(input.value)));
    return { node: el('label.field', {}, el('span', {}, name), out, input), input, out };
  };
  const setMessage = (m) => { Object.assign(sent, m); clearRun(); sync(); };
  const presets = seg(PRESETS, (p) => Math.abs(p.theta - sent.theta) < 0.01 && (Math.abs(p.phi - sent.phi) < 0.01 || Math.sin(p.theta) < 0.01), (p) => setMessage({ theta: p.theta, phi: p.phi }), 'Message presets');
  const tilt = range('Chance of reading 1', 0, 100, 1, 50, (v) => setMessage({ theta: 2 * Math.asin(Math.sqrt(v / 100)) }));
  const phase = range('Phase', 0, 359, 1, 0, (v) => setMessage({ phi: (v * PI) / 180 }));
  const places = seg(DISTANCES.map((d) => ({ ...d, label: d.name })), (d) => d.id === state.place, (d) => { state.place = d.id; clearRun(); places.mark(); useSet(d.id); sync(); }, 'Distance');
  const placeNote = el('p.tp-note');
  const quality = range('Quality of the entangled link', 25, 100, 1, state.F * 100, (v) => { state.F = v / 100; clearRun(); sync(); });
  const qualityNote = el('p.tp-note');
  const uses = seg([{ label: 'Uses the two bits', on: true }, { label: 'Ignores them', on: false }], (o) => o.on === state.useBits, (o) => { state.useBits = o.on; clearRun(); uses.mark(); sync(); }, 'What Bob does');
  const runStat = el('b', {}, '–');
  const avgStat = el('b');
  const runWords = el('span', {}, 'match in the last run');
  const chartHost = el('div');
  const many = button('Repeat 1,000 times', () => tally(), { class: 'btn' });
  const manyNote = el('p.tp-note', { 'aria-live': 'polite' });
  const cite = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  const side = el(
    'div.app-side', {},
    el('div.tp-top', {}, go, el('p.tp-note', {}, 'Nothing travels faster than light, and no copy is made. Alice’s qubit is gone by the time Bob has it.')),
    el('section', {}, el('h3', {}, 'The message'), presets.node, tilt.node, phase.node, el('p.tp-note', {}, 'Or drag Alice’s arrow. Neither of them ever learns what it says.')),
    el('section', {}, el('h3', {}, 'The distance'), places.node, placeNote),
    el('section', {}, el('h3', {}, 'What Bob does'), uses.node),
    el('section', {}, quality.node, qualityNote),
    el('section', {}, el('h3', {}, 'How well it arrives'), el('div.stats', {}, el('div.stat', {}, runStat, runWords), el('div.stat', {}, avgStat, el('span', {}, 'average, all messages'))), chartHost, many, manyNote),
    el(
      'details.truth', {}, el('summary', {}, 'What’s real here'),
      el('p', {}, 'The sphere arrows, bits and percentages come from an exact simulation of three qubits: an entangled pair, a joint measurement by Alice, two ordinary bits, and Bob’s correction. The outcomes are drawn at random each time, as they would be in a lab.'),
      el('p', {}, 'Simplified: the noise is the same in every direction, and no photons are lost. Real links lose most of theirs. The delays use the speed of light in empty space; light in glass fibre is about a third slower. The scenery is not to scale, and entanglement does not look like a glowing thread.'),
      el('p', {}, 'Real versions: ', cite('https://arxiv.org/abs/1707.00934', 'the Micius team'), ' teleported photon states up to 1,400 km from Tibet to a satellite at 80% average fidelity. In 2026 a team including Qunnect and Deutsche Telekom reported ', cite('https://arxiv.org/abs/2602.16613', '90% over a 30 km fibre loop in Berlin'), ' that was also carrying ordinary data. Nobody has done it to Mars. The Mars distance is ', cite('https://www.nasa.gov/hrp/hazard-distance-from-earth/', 'NASA’s average'), '.'),
      el('p', {}, 'Without entanglement, no method can beat an average of 2/3. ', cite('https://arxiv.org/abs/quant-ph/9807091', 'The formula'), ' for an imperfect pair of fidelity F is (2F + 1)/3. Quantum networks would use this step to join distant quantum computers into one.'),
    ),
  );
  root.append(el('div.app-layout', {}, stage, side));
  const chart = lineChart(chartHost, { label: 'Average match against link quality', min: 40, max: 100, height: 180, xLabel: 'Link quality (%)', yLabel: 'Average match', unit: '%' });
  const lines = (f, from = 20) => Array.from({ length: 101 - from }, (_, i) => [from + i, 100 * f((from + i) / 100)]);
  const series = [
    { name: 'Uses the bits', points: lines(averageFidelity, 25) },
    { name: 'Ignores them', points: lines(() => 0.5) },
    { name: 'Best without entanglement', dash: true, color: '#a7abb4', points: lines(() => CLASSICAL_LIMIT) },
  ];

  // ---------------- scene
  const kit = createKit('dark');
  const home = { pos: new THREE.Vector3(-0.35, 0.95, 11.2), target: new THREE.Vector3(0, 0.02, -0.4) };
  const view = mountView(canvas, { position: home.pos.toArray(), target: home.target.toArray(), fov: 30, fit: 1, dprCap: 1.75 });
  const a = station(kit);
  const b = station(kit);
  const partner = kit.group(kit.sphere(0.075, 'sapphire', 24), kit.glow(0xdfe8ff, 0.5, 0.75)); // Alice's half of the pair
  const strands = [0xbfd2ff, 0xffe2c4].map((c, i) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), strandMaterial(c));
    m.material.uniforms.way.value = i ? -1 : 1;
    m.frustumCulled = false;
    return m;
  });
  const trail = new THREE.Mesh(new THREE.BufferGeometry(), trailMaterial());
  trail.frustumCulled = false;
  const packets = [kit.glow(0x5b8cff, 0.8, 0), kit.glow(0xe8663d, 0.8, 0)];
  view.root.add(a.object, b.object, partner, ...strands, trail, ...packets);
  const sets = {};
  let set = null;
  let route = null;

  function useSet(id) {
    if (set) view.root.remove(set.object);
    if (!sets[id]) {
      sets[id] = SETS[id](kit);
      if (sets[id].sky) sets[id].object.add(stars(kit, sets[id].sky));
      const v = (list) => new THREE.CatmullRomCurve3(list.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
      const start = new THREE.Vector3(...sets[id].A).add(REST).toArray();
      sets[id].linkCurve = v([start, ...sets[id].link, sets[id].B]);
      sets[id].bitCurve = v(sets[id].bits);
      sets[id].geometry = [twist(sets[id].linkCurve, 9, sets[id].wind || 0.07, 0), twist(sets[id].linkCurve, 9, sets[id].wind || 0.07, PI), new THREE.TubeGeometry(sets[id].bitCurve, 200, 0.02, 6)];
    }
    set = sets[id];
    view.root.add(set.object);
    a.object.position.set(...set.A);
    b.object.position.set(...set.B);
    strands.forEach((s, i) => { s.geometry = set.geometry[i]; s.material.depthTest = !set.buried; });
    trail.material.depthTest = !set.buried;
    [, , trail.geometry] = set.geometry;
    route = set.bitCurve;
    view.scene.fog = set.fog ? new THREE.Fog(...set.fog) : null;
    stage.dataset.place = id;
    view.invalidate();
  }

  // ---------------- a run
  const words = {
    idle: () => ['Alice wants to send Bob a qubit', 'They share an entangled pair, drawn as a thread. On its own, Bob’s half has no direction at all.'],
    join: () => ['She measures her two qubits together', 'It is a question about how they relate, so it reveals nothing about the message.'],
    gone: () => ['Her qubit is destroyed', 'Two random bits are left. Bob’s qubit is now one of four versions of the message. He cannot tell which.'],
    cross: () => ['Two bits cross at the speed of light', 'Until they arrive, Bob holds nothing useful. That is why this cannot send news faster than light.'],
    flip: (r) => (r.bits[0] ? ['The first bit is 1, so Bob flips his qubit', 'A half turn that swaps |0⟩ and |1⟩.'] : ['The first bit is 0, so no flip', 'Three of the four possibilities are already ruled out by the two bits.']),
    phase: (r) => (r.bits[1] ? ['The second bit is 1, so he gives it a half turn', 'A turn about the vertical axis.'] : ['The second bit is 0, so nothing more to do', '']),
    ignored: () => ['The bits arrive, and Bob ignores them', 'His qubit is still one of four versions. Averaged over many runs, that is no better than a coin toss.'],
    done: (r) => (state.useBits
      ? [`It arrived with a ${percent(r.fidelity)} match`, r.fidelity > 0.9999 ? 'Bob holds the exact state Alice had, and she no longer does.' : 'The imperfect link shortened the arrow. Bob holds the only copy.']
      : [`This time the match is ${percent(r.fidelity)}`, 'Send it again and it may come out differently. The average is always 50%.']),
  };
  const percent = (x) => `${+(100 * x).toFixed(1)}%`;
  let said = '';
  function say(key, r) {
    const id = key + (r ? r.id : '');
    if (said === id) return;
    said = id;
    const [h, p] = words[key](r);
    title.textContent = h;
    lead.textContent = p;
  }

  let count = 0;
  function start() {
    count += 1;
    const { bits } = runOnce(sent, state.F);
    const all = exact(sent, state.F);
    const outcome = all.outcomes.find((o) => o.bits[0] === bits[0] && o.bits[1] === bits[1]);
    state.run = {
      id: count, t: 0, bits, all, outcome, useBits: state.useBits, fidelity: state.useBits ? outcome.fixed : outcome.raw,
    };
    chips.forEach((c, i) => { c.textContent = bits[i]; c.dataset.bit = bits[i]; });
    packets.forEach((p, i) => p.material.color.copy(bits[i] ? ORANGE : BLUE));
    b.ghosts.forEach((g, i) => b.aim(g, normalised(all.outcomes[i].before)));
    view.essential = true;
    go.textContent = 'Teleport again';
    runStat.textContent = '…';
    os.log(`Teleport: outcome ${bits.join('')}, link ${percent(state.F)}`);
    view.invalidate();
  }
  function clearRun() {
    state.run = null;
    view.essential = false;
    runStat.textContent = '–';
    manyNote.textContent = '';
    view.invalidate();
  }
  const normalised = (v) => { const k = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / k, y: v.y / k, z: v.z / k }; };

  function tally() {
    const n = 1000;
    const yes = repeat(sent, state.F, n, { useBits: state.useBits });
    manyNote.textContent = `Bob checked each qubit against Alice’s message: ${yes} of 1,000 matched. Theory says ${percent(state.useBits ? averageFidelity(state.F) : 0.5)}.`;
  }

  // ---------------- controls ↔ state
  function sync() {
    presets.mark();
    const p1 = Math.sin(sent.theta / 2) ** 2;
    tilt.input.value = Math.round(p1 * 100);
    tilt.out.textContent = `${Math.round(p1 * 100)}%`;
    phase.input.value = Math.round((sent.phi * 180) / PI) % 360;
    phase.out.textContent = `${Math.round((sent.phi * 180) / PI) % 360}°`;
    grab.setAttribute('aria-valuenow', Math.round((sent.theta * 180) / PI));
    grab.setAttribute('aria-valuetext', `${Math.round(p1 * 100)}% chance of reading 1, phase ${phase.out.textContent}`);
    const d = DISTANCES.find((x) => x.id === state.place);
    placeNote.textContent = `From ${d.from} to ${d.to}, ${d.km < 1 ? `${d.km * 1000} metres` : d.km > 1e6 ? `${d.km / 1e6} million km on average` : `${d.km.toLocaleString('en-US')} km`}. Light needs ${formatDelay(delay(d.km))}.`;
    quality.out.textContent = `${Math.round(state.F * 100)}%`;
    qualityNote.textContent = state.F > 0.9999 ? 'A perfect pair. Every message arrives intact.' : state.F > 0.5 ? 'Noise makes the arrow arrive short, but better than any method without entanglement.' : 'Too noisy. Alice could do as well by measuring her qubit and phoning Bob.';
    avgStat.textContent = percent(state.useBits ? averageFidelity(state.F) : 0.5);
    chart.set(series, { mark: state.F * 100 });
    const s = delay(d.km);
    const factor = (T.arrive - T.bits) / s;
    const round = (x) => (x >= 1e6 ? `${+(x / 1e6).toPrecision(2)} million` : Math.round(+x.toPrecision(2)).toLocaleString('en-US'));
    pace.textContent = factor > 1 ? `Shown ${round(factor)} times slower than real light` : `Shown ${round(1 / factor)} times faster than real light`;
    if (!state.run) say('idle');
    view.invalidate();
  }

  // Dragging the arrow: the pointer picks a point on the sphere; past the edge it wraps round to the far side.
  const centre = new THREE.Vector3();
  const rim = new THREE.Vector3();
  let ring = { x: 0, y: 0, r: 60 };
  function place(e) {
    const box = canvas.getBoundingClientRect();
    let [x, y] = [(e.clientX - box.left - ring.x) / ring.r, -(e.clientY - box.top - ring.y) / ring.r];
    const r = Math.hypot(x, y);
    let z = Math.sqrt(Math.max(0, 1 - r * r));
    if (r > 1) {
      const back = clamp(2 - r, 0, 1);
      x *= back / r;
      y *= back / r;
      z = -Math.sqrt(1 - back * back);
    }
    const m = view.camera.matrixWorld.elements;
    const w = [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z); // camera axes → scene
    setMessage(angles({ x: w[0], y: -w[2], z: w[1] }));
  }
  grab.addEventListener('pointerdown', (e) => { grab.setPointerCapture(e.pointerId); place(e); });
  grab.addEventListener('pointermove', (e) => { if (grab.hasPointerCapture(e.pointerId)) place(e); });
  grab.addEventListener('keydown', (e) => {
    const step = { ArrowUp: [-0.1, 0], ArrowDown: [0.1, 0], ArrowLeft: [0, -0.1], ArrowRight: [0, 0.1] }[e.key];
    if (!step) return;
    e.preventDefault();
    setMessage({ theta: clamp(sent.theta + step[0], 0, PI), phi: (sent.phi + step[1] + 2 * PI) % (2 * PI) });
  });

  // ---------------- every frame
  const message = { x: 0, y: 0, z: 0 };
  const held = { x: 0, y: 0, z: 0 };
  const want = { pos: home.pos.clone(), target: home.target.clone() };
  const look = home.target.clone();
  const eye = home.pos.clone();
  const point = new THREE.Vector3();
  const rest = new THREE.Vector3();
  const setTo = (out, v, k) => { out.x = v.x * k; out.y = v.y * k; out.z = v.z * k; return out; };
  /** Turn a Bloch vector about x (flip) or z (phase) by an angle, as Bob's correction does. */
  const turnBy = (out, v, flip, half) => {
    const [y, z] = [v.y * Math.cos(flip) - v.z * Math.sin(flip), v.y * Math.sin(flip) + v.z * Math.cos(flip)];
    out.x = v.x * Math.cos(half) - y * Math.sin(half);
    out.y = v.x * Math.sin(half) + y * Math.cos(half);
    out.z = z;
    return out;
  };

  view.update = ({ t, dt }) => {
    const r = state.run;
    if (r) r.t += dt;
    const s = r ? r.t : 0;
    F = damp(F, state.F, 8, dt || 1);
    if (set.tick) set.tick(t);

    // Alice
    const kept = r ? 1 - ramp(s, T.flash, T.flash + 0.45) : 1;
    a.show(setTo(message, direction(sent), kept));
    a.core.material.opacity = 0.25 * (1 - kept);
    const pulse = r ? Math.exp(-(((s - T.flash - 0.12) / 0.16) ** 2)) : 0;
    a.halo.material.opacity = pulse * 0.7;
    const wave = r ? clamp((s - T.flash) / 0.9) : 0;
    a.flash.visible = wave > 0 && wave < 1;
    a.flash.scale.setScalar(1 + wave * 0.8);
    a.flash.material.opacity = (1 - wave) * 0.8;
    a.inner.rotation.set(0.5 + 0.1 * Math.sin(t * 0.4), t * 0.12 + (r ? 5 * ramp(s, 0, T.join) : 0), 0);
    a.outer.rotation.y = 0.35;
    b.outer.rotation.y = -0.3;
    const joined = r ? ramp(s, 0.1, T.join) : 0;
    const orbit = t * 0.5;
    rest.copy(a.object.position).add(REST);
    partner.position.set(rest.x + 0.04 * Math.cos(orbit * 0.8), rest.y + 0.07 * Math.sin(orbit), rest.z).lerp(a.object.position, joined);
    const pull = strands[0].material.uniforms.pull.value.copy(partner.position).sub(rest);
    strands[1].material.uniforms.pull.value.copy(pull);
    partner.visible = kept > 0.02;
    partner.scale.setScalar(0.3 + 0.7 * kept);

    // the link and the two bits
    const thread = r ? 1 - ramp(s, T.flash, T.flash + 0.7) : 1;
    strands.forEach((m) => {
      m.visible = thread > 0.01;
      m.material.uniforms.time.value = t;
      m.material.uniforms.fade.value = thread * (0.35 + 0.65 * F);
      m.material.uniforms.noise.value = clamp((1 - F) / 0.75) ** 1.3;
    });
    const along = r ? clamp((s - T.bits) / (T.arrive - T.bits)) : 0;
    const bitsOn = r ? ramp(s, T.flash + 0.3, T.bits) * (1 - ramp(s, T.arrive + 0.1, T.arrive + 0.5)) : 0;
    trail.visible = bitsOn > 0.01;
    trail.material.uniforms.head.value = along;
    trail.material.uniforms.fade.value = bitsOn;
    packets.forEach((p, i) => {
      p.visible = bitsOn > 0.01;
      if (!p.visible) return;
      route.getPointAt(clamp(along - i * 0.035), p.position);
      p.material.opacity = bitsOn;
    });

    // Bob
    const ghost = r ? ramp(s, T.flash + 0.2, T.flash + 0.9) : 0;
    const heard = r && r.useBits ? ramp(s, T.arrive, T.arrive + 0.45) : 0;
    b.ghosts.forEach((g, i) => {
      g.userData.m.opacity = ghost * 0.55 * (1 - heard) * (r && !r.useBits && s > T.arrive + 0.6 ? 0.45 : 1);
      g.visible = g.userData.m.opacity > 0.005;
      g.scale.setScalar(r ? Math.max(0.15, Math.hypot(r.outcome.before.x, r.outcome.before.y, r.outcome.before.z)) : 1);
    });
    if (heard > 0) {
      const flip = r.bits[0] * PI * ramp(s, T.flip, T.flip + 0.75);
      const half = r.bits[1] * PI * ramp(s, T.phase, T.phase + 0.75);
      turnBy(held, r.outcome.before, flip, half);
      b.show(setTo(held, held, 0.3 + 0.7 * heard));
    } else if (r && !r.useBits && s > T.arrive + 0.6) {
      b.show(setTo(held, r.outcome.before, 1));
    } else b.show(setTo(held, held, 0));
    b.core.material.opacity = r && (heard || (!r.useBits && s > T.arrive + 0.6)) ? 0 : 0.55 + 0.15 * Math.sin(t * 1.4);
    b.inner.rotation.set(0.5 + 0.1 * Math.sin(t * 0.37 + 1), -t * 0.1, 0);
    const land = r && r.useBits ? Math.exp(-(((s - T.done + 0.05) / 0.22) ** 2)) : 0;
    b.halo.material.opacity = land * 0.45;
    const ringOut = r && r.useBits ? clamp((s - T.done + 0.1) / 1) : 0;
    b.flash.visible = ringOut > 0 && ringOut < 1;
    b.flash.scale.setScalar(1 + ringOut * 0.7);
    b.flash.material.opacity = (1 - ringOut) * 0.7;

    // the camera leans in to whoever is acting; it holds still for visitors who prefer less motion
    want.pos.copy(home.pos);
    want.target.copy(home.target);
    if (r && !motion.paused) {
      const lean = (p, k) => { want.target.lerp(p, k); want.pos.lerp(point.copy(p).add(new THREE.Vector3(0, 0.5, 7.6)), k); };
      if (s < T.bits) lean(a.object.position, 0.55 * ramp(s, 0, 0.8));
      else if (s < T.arrive) lean(point.copy(packets[0].position), 0.32);
      else if (s < T.done + 0.8) lean(b.object.position, 0.62);
    }
    const speed = dt ? 1 - Math.exp(-2.4 * dt) : 1;
    eye.lerp(want.pos, speed);
    look.lerp(want.target, speed);
    const sway = motion.paused ? 0 : Math.sin(t * 0.17) * 0.35;
    view.camera.position.set(eye.x + sway, eye.y + 0.12 * Math.sin(t * 0.13), eye.z);
    view.target.copy(look);

    // words and clock
    if (r) {
      if (s < T.flash) say('join', r);
      else if (s < T.bits) say('gone', r);
      else if (s < T.arrive) say('cross', r);
      else if (!r.useBits) say(s < T.done ? 'ignored' : 'done', r);
      else if (s < T.phase) say('flip', r);
      else if (s < T.done) say('phase', r);
      else say('done', r);
      if (s >= T.done && runStat.textContent === '…') runStat.textContent = percent(r.fidelity);
      if (s > T.done + 2.5) view.essential = false;
    }
    const total = delay(DISTANCES.find((d) => d.id === state.place).km);
    trip.classList.toggle('on', Boolean(r) && s > T.flash + 0.3);
    fill.style.scale = `${along} 1`;
    clock.textContent = `${along < 1 ? 'The bits have been travelling for' : 'The bits took'} ${along > 0 ? formatDelay(total * along) : '0 seconds'}`;
  };

  const put = (node, x, y) => { node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; };
  view.afterDraw = () => {
    const measure = (st, node) => {
      centre.copy(st.object.position);
      const c = view.project(centre);
      rim.setFromMatrixColumn(view.camera.matrixWorld, 1).multiplyScalar(st.object.scale.x).add(centre);
      const r = Math.abs(view.project(rim).y - c.y);
      node.style.opacity = c.x > r * 0.4 && c.x < view.size.w - r * 0.4 ? 1 : 0;
      put(node, Math.min(c.x + r * 0.5, view.size.w - node.offsetWidth - 12), Math.min(c.y + r * 1.06, view.size.h - 86));
      return { x: c.x, y: c.y, r };
    };
    ring = measure(a, alice.node);
    measure(b, bob.node);
    grab.style.width = `${ring.r * 2.3}px`;
    put(grab, ring.x, ring.y);
    packets.forEach((p, i) => {
      const on = p.visible && p.material.opacity > 0.3;
      chips[i].hidden = !on;
      if (!on) return;
      const q = view.project(p.position);
      put(chips[i], q.x + (i ? -16 : 16), q.y - 30);
    });
    const r = state.run;
    const s = r ? r.t : 0;
    alice.sub.textContent = r && s > T.flash + 0.3 ? 'nothing left' : 'the message';
    bob.sub.textContent = !r || s < T.flash + 0.3 ? 'half of the pair' : s < T.arrive ? 'one of four, unknown' : r.useBits ? (s < T.done ? 'repairing' : 'the message') : 'still unknown to him';
  };

  useSet(state.place);
  sync();
  const onMotion = () => view.invalidate();
  window.addEventListener('motionchange', onMotion);

  return {
    destroy() {
      if (dead) return;
      dead = true;
      window.removeEventListener('motionchange', onMotion);
      Object.values(sets).forEach((x) => { view.root.add(x.object); x.geometry.forEach((g) => g.dispose()); }); // so the view frees them all
      view.destroy();
    },
    setActive(on) { view.setActive(on); },
  };
}
