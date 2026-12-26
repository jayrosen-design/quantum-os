// A Bloch sphere as an instrument: glass shell, engraved graticule, steel needle. Quantum z is up.
import * as THREE from 'three';

export const ZERO = 0x5b8cff;
export const ONE = 0xe8663d;

export const shellMaterial = () => new THREE.ShaderMaterial({
  uniforms: { zero: { value: new THREE.Color(ZERO) }, one: { value: new THREE.Color(ONE) }, k: { value: 1 } },
  vertexShader: `
    varying vec3 n; varying vec3 e; varying float h;
    void main() {
      vec4 q = vec4(position, 1.);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      vec4 p = modelViewMatrix * q;
      n = normalize(normalMatrix * normal); e = normalize(-p.xyz); h = position.y;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    uniform vec3 zero; uniform vec3 one; uniform float k;
    varying vec3 n; varying vec3 e; varying float h;
    float pane(vec2 p, vec2 c, vec2 s) { vec2 d = abs(p - c) - s; return smoothstep(.05, -.03, max(d.x, d.y)); }
    void main() {
      vec3 N = normalize(n);
      float edge = 1. - abs(dot(N, normalize(e)));
      vec3 tint = mix(one, zero, smoothstep(-.75, .75, h));
      tint = mix(vec3(.62, .7, .84), tint, smoothstep(.12, .8, abs(h)) * .85);
      vec3 r = reflect(-normalize(e), N);
      vec2 m = r.xy / sqrt(2. * (1. + r.z) + .001); // where the studio lights would sit on a chrome ball
      float window = pane(m, vec2(-.5, .47), vec2(.07, .12)) * .1 * smoothstep(.2, .62, m.y + .1) + pane(m, vec2(.66, .3), vec2(.015, .16)) * .06;
      float a = pow(edge, 3.2) * .62 + .018 + window;
      gl_FragColor = vec4(mix(tint, vec3(1.), clamp(window * 3., 0., .8)), a * k);
      #include <colorspace_fragment>
    }`,
  transparent: true,
  depthWrite: false,
});

// Lines on the surface fade out as they go round the back.
const lineMaterial = (opacity) => new THREE.ShaderMaterial({
  uniforms: { k: { value: opacity } },
  vertexShader: `
    varying float f;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.);
      f = dot(normalize(normalMatrix * normalize(position)), normalize(-p.xyz));
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: 'uniform float k; varying float f; void main() { gl_FragColor = vec4(.82, .87, .96, k * mix(.3, 1., smoothstep(-.25, .35, f))); }',
  transparent: true,
  depthWrite: false,
});

/** Glass tube: open cylinder along x, from 0 to `long`, lit by two long strips. */
export function glassTube(r, long) {
  const m = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 n; varying vec3 e;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `
      varying vec3 n; varying vec3 e;
      float strip(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }
      void main() {
        vec3 N = normalize(n);
        float edge = 1. - abs(dot(N, normalize(e)));
        float a = pow(edge, 2.6) * .42 + .03 + strip(N.y, .66, .05) * .5 + strip(N.y, .82, .02) * .22 + strip(N.y, -.78, .05) * .16;
        gl_FragColor = vec4(mix(vec3(.6, .7, .88), vec3(1.), .4), a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long, 64, 1, true).rotateZ(Math.PI / 2).translate(long / 2, 0, 0), m);
  tube.renderOrder = 2;
  return tube;
}

const circle = (f, n = 128) => Array.from({ length: n * 2 }, (_, i) => new THREE.Vector3(...f((Math.ceil(i / 2) / n) * Math.PI * 2)));
const { cos, sin } = Math;

function graticule(fine) {
  const pts = [];
  const longs = fine ? 6 : 2;
  for (let i = 0; i < longs; i++) {
    const a = (i / longs) * Math.PI;
    pts.push(...circle((t) => [sin(t) * cos(a), cos(t), sin(t) * sin(a)]));
  }
  if (fine) [-60, -30, 30, 60].forEach((d) => { const [r, y] = [cos((d * Math.PI) / 180), sin((d * Math.PI) / 180)]; pts.push(...circle((t) => [cos(t) * r, y, sin(t) * r])); });
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/**
 * fine adds more lines and engraved adds a steel equator with degree marks, for a sphere shown large.
 * Returns { object, set(arrow), poles(p0, p1), shell, needle }; set() takes a Bloch vector { x, y, z }.
 */
export function createOrb(kit, { fine = false, engraved = fine } = {}) {
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), shellMaterial());
  shell.renderOrder = 3;
  const lines = new THREE.LineSegments(graticule(fine), lineMaterial(fine ? 0.2 : 0.26));
  const equator = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(circle((t) => [cos(t), 0, sin(t)])), lineMaterial(0.75));
  const object = kit.group(shell, lines, equator);

  if (engraved) {
    const ring = kit.torus(1.0, 0.0055, 'steel', 160);
    object.add(ring, kit.instances(new THREE.BoxGeometry(0.03, 0.002, 0.005), 'steel', Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      const long = i % 18 === 0 ? 3.4 : i % 6 === 0 ? 2.2 : 1.1;
      return { p: [cos(a) * (1.004 - 0.015 * long), 0, sin(a) * (1.004 - 0.015 * long)], r: [0, -a, 0], s: [long, 1, 1] };
    })));
  }

  const axis = kit.rod([0, -1, 0], [0, 1, 0], fine ? 0.004 : 0.006, kit.paint(0x8f98aa, { roughness: 0.6 }), 8);
  const top = kit.at(kit.sphere(0.05, kit.paint(ZERO, { roughness: 0.35, emissive: 0.35 }), 24), 0, 1, 0);
  const bottom = kit.at(kit.sphere(0.05, kit.paint(ONE, { roughness: 0.35, emissive: 0.35 }), 24), 0, -1, 0);

  const steel = kit.paint(0xf4f6fa, { metalness: 0.85, roughness: 0.22, emissive: 0.1 });
  const shaft = kit.lathe([[0, 0], [0.03, 0], [0.026, 0.3], [0.016, 1], [0, 1]], steel, 24);
  const tip = kit.lathe([[0, -0.19], [0.022, -0.185], [0.062, -0.17], [0.056, -0.15], [0, 0]], steel, 32);
  const hub = kit.sphere(0.052, steel, 24);
  const shine = kit.glow(0xffffff, 0.34, 0.5);
  const needle = kit.group(shaft, tip, shine);
  object.add(axis, top, bottom, needle, hub);

  const up = new THREE.Vector3(0, 1, 0);
  const d = new THREE.Vector3();
  return {
    object,
    shell,
    needle,
    tip: d,
    set({ x, y, z }) {
      d.set(x, z, -y);
      const len = d.length();
      needle.visible = len > 0.02;
      if (needle.visible) {
        needle.quaternion.setFromUnitVectors(up, d.normalize());
        const k = Math.min(1, len / 0.4); // a short arrow shrinks as a whole
        tip.scale.setScalar(k);
        tip.position.y = len;
        shaft.scale.set(k, Math.max(0.001, len - 0.17 * k), k);
        shine.position.y = len;
        shine.material.opacity = 0.5 * k;
      }
      d.multiplyScalar(len);
    },
    /** Pole beads grow with the odds of reading 0 or 1. */
    poles(p0, p1) {
      top.scale.setScalar(0.45 + 1.15 * Math.sqrt(p0));
      bottom.scale.setScalar(0.45 + 1.15 * Math.sqrt(p1));
    },
  };
}
