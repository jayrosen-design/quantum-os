// One qubit state as a glowing sphere. Its brightness in each direction is the chance of finding the qubit pointing
// that way: (1 + cos of the angle to the state) / 2, exact for a single qubit.
import * as THREE from 'three';

const ZERO = 0x5b8cff;
const ONE = 0xff7a45;

const PAINT = /* glsl */`
  uniform vec3 zero; uniform vec3 one; uniform vec3 aim; uniform float k;
  vec3 tint(float h) { return mix(one, zero, smoothstep(-.62, .62, h)); }
  float odds(vec3 n) { return .5 + .5 * dot(n, aim); }`;

export function createStateOrb(dots = 5200) {
  const uniforms = {
    zero: { value: new THREE.Color(ZERO) }, one: { value: new THREE.Color(ONE) }, aim: { value: new THREE.Vector3(0, 0, 1) }, k: { value: 0 }, size: { value: 1 },
  };
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 o; varying vec3 n; varying vec3 e; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); o = position; n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `${PAINT}
      varying vec3 o; varying vec3 n; varying vec3 e;
      void main() {
        float face = max(0., dot(normalize(n), normalize(e)));
        float q = odds(normalize(o));
        float rim = pow(1. - face, 3.);
        float heart = pow(q, 5.);
        vec3 c = tint(o.y) * (q * q * .5 + rim * (.18 + q * .9)) + vec3(1., .96, .92) * heart * heart * .55;
        gl_FragColor = vec4(c * k, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  const pos = new Float32Array(dots * 3);
  for (let i = 0; i < dots; i++) { // evenly spread over the sphere
    const y = 1 - (2 * (i + 0.5)) / dots;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `${PAINT}
      uniform float size; varying vec3 c;
      void main() {
        vec3 n = normalize(position);
        float q = odds(n);
        vec4 p = modelViewMatrix * vec4(position * (1.012 + .05 * pow(q, 6.)), 1.);
        float front = smoothstep(-.5, .35, dot(normalize(normalMatrix * n), normalize(-p.xyz)));
        c = mix(tint(n.y), vec3(1.), pow(q, 7.) * .7) * (.05 + pow(q, 2.4)) * mix(.2, 1., front) * k;
        gl_PointSize = size * (.45 + 1.5 * q * q);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec3 c; void main() {
      float a = 1. - smoothstep(.15, .5, length(gl_PointCoord - .5));
      if (a < .01) discard;
      gl_FragColor = vec4(c * a, 1.);
      #include <colorspace_fragment>
    }`,
  }));
  const object = new THREE.Group();
  object.add(shell, dust);
  return {
    object,
    uniforms,
    /** theta from |0⟩ at the top, phi round the middle. */
    set(theta, phi) { uniforms.aim.value.set(Math.sin(theta) * Math.cos(phi), Math.cos(theta), -Math.sin(theta) * Math.sin(phi)); },
  };
}
