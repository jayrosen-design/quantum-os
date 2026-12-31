// The light in the fall. The room is computed in the shader instead of read from a picture, so daylight can turn into
// night while you scroll, and every polished part mirrors and shades the round plates above and below it.
import * as THREE from 'three';
import { weather } from '../../core/surface.js';

const DISCS = 6;

const ROOM = /* glsl */`
uniform vec4 uDisc[${DISCS}]; // height, radius, steel or gold
uniform vec2 uTurn;
uniform float uNight;
uniform float uDim;
uniform float uSweep;
uniform vec3 uBounce;
uniform float uSpin;

// A soft rectangular light: c points at it, u is its horizontal axis, s its half size, w how blurred it looks.
float lamp(vec3 d, vec3 c, vec3 u, vec2 s, float w) {
  float k = dot(d, c);
  if (k < .04) return 0.;
  vec2 p = abs(vec2(dot(d, u), dot(d, cross(c, u)))) / k;
  vec2 e = 1. - smoothstep(max(s - w, vec2(0.)), s + w, p);
  vec2 n = s / (s + w * .6);
  return e.x * e.y * n.x * n.y;
}
vec3 dayRoom(vec3 d, float w) {
  float up = smoothstep(-.75 - w, .85 + w, d.y);
  vec3 c = mix(vec3(.62, .55, .47), vec3(.88, .92, 1.), up);
  c *= mix(1., .2, smoothstep(-.3 - w * .5, .75 + w * .5, d.z) * (1. - smoothstep(.3, 1., abs(d.y)))); // the dark behind the camera gives gold its depth
  float behind = 1. - smoothstep(-.5 - w, .1 + w, d.z);
  float low = 1. - smoothstep(-.06, .12, d.y);
  c *= 1. - behind * low * mix(.72, .12, smoothstep(-.75, .55, d.x + d.y * .5)); // shade behind and below, so undersides roll from deep to pale
  c += vec3(1.5, 1.42, 1.3) * lamp(d, vec3(.2, -.24, -.95), vec3(-.978, 0., -.206), vec2(.1, .16), w + .06);
  c *= 1. - .88 * lamp(d, vec3(.848, 0., -.53), vec3(.53, 0., .848), vec2(.16, 3.), w);
  c *= 1. - .88 * lamp(d, vec3(-.848, 0., -.53), vec3(.53, 0., -.848), vec2(.16, 3.), w);
  c += vec3(3.6, 3.5, 3.4) * lamp(d, vec3(-.507, .676, .535), vec3(.726, 0., .688), vec2(.62, .34), w);
  c += vec3(2.7, 2.7, 2.8) * lamp(d, vec3(.928, .1, .357), vec3(.359, 0., -.933), vec2(.1, 1.3), w);
  c += vec3(2.2, 2.2, 2.2) * lamp(d, vec3(-.92, -.05, .39), vec3(.39, 0., .92), vec2(.05, 1.5), w);
  c += vec3(1.3, 1.25, 1.2) * lamp(d, vec3(.15, -.8, .58), vec3(1., 0., 0.), vec2(.7, .16), w);
  return c;
}
vec3 nightRoom(vec3 d, float w) {
  vec3 c = mix(vec3(.012, .016, .03), vec3(.05, .075, .14), smoothstep(-.5 - w, 1. + w, d.y));
  c += vec3(2.6, 3.3, 4.6) * lamp(d, vec3(-.86, .3, -.41), vec3(-.43, 0., .9), vec2(.12, 1.5), w);
  c += vec3(1.7, 2.3, 3.6) * lamp(d, vec3(.95, .05, -.3), vec3(.3, 0., .954), vec2(.07, 1.7), w);
  c += vec3(3.4, 2.6, 1.9) * lamp(d, vec3(.45, .62, .642), vec3(.819, 0., -.574), vec2(.5, .13), w);
  c += vec3(1.1, 1.2, 1.5) * lamp(d, vec3(-.55, -.35, .758), vec3(.809, 0., .587), vec2(.06, .9), w);
  vec3 aim = normalize(vec3(uSweep, .12, .8));
  vec3 side = normalize(vec3(aim.z, 0., -aim.x));
  c += vec3(1.5, 1.65, 2.) * lamp(d, aim, side, vec2(.16, 1.4), w + .12);
  c += vec3(.14, .2, .36) * lamp(d, aim, side, vec2(.9, 1.6), w + .7);
  return c;
}
vec3 room(vec3 d, float w) {
  d = vec3(d.x * uTurn.x - d.z * uTurn.y, d.y, d.x * uTurn.y + d.z * uTurn.x);
  vec3 c = vec3(0.);
  if (uNight < .999) c += dayRoom(d, w) * (1. - uNight);
  if (uNight > .001) c += nightRoom(d, w) * uNight;
  return c * uDim;
}
// How much of the sky above and below a point the plates cover.
vec2 cover(vec3 p) {
  vec2 c = vec2(0.);
  float q = dot(p.xz, p.xz);
  for (int i = 0; i < ${DISCS}; i++) {
    float h = uDisc[i].x - p.y;
    float R = uDisc[i].y * uDisc[i].y;
    float s = h * h + q + R;
    float f = .5 * (1. - (h * h + q - R) / sqrt(max(1e-6, s * s - 4. * R * q)));
    if (abs(h) < .055) f = 0.;
    if (h > 0.) c.x = max(c.x, f); else c.y = max(c.y, f);
  }
  return c;
}
vec3 mirrored(vec3 p, vec3 r, float rough) {
  float w = .02 + 1.3 * rough * rough;
  float best = 1e3;
  float hit = 0.;
  vec3 plate = uBounce;
  float rim = 1.;
  vec3 at = vec3(0.);
  for (int i = 0; i < ${DISCS}; i++) {
    float t = (uDisc[i].x - p.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y);
    if (t < .05 || t > best) continue;
    vec3 h = p + r * t;
    float edge = .01 + t * w * .6;
    float a = 1. - smoothstep(uDisc[i].y - edge, uDisc[i].y + edge, length(h.xz));
    if (a > .004) { best = t; hit = a; at = h; rim = uDisc[i].y; plate = uDisc[i].z > .5 ? vec3(.7, .73, .77) : uBounce; }
  }
  vec3 open = room(r, w);
  if (hit < .004) return open;
  float far = length(at.xz);
  float turn = atan(at.z, at.x) + uSpin; // cable bundles stand between the plates and show up in them as dark patches
  float wires = (1. - smoothstep(.05, .45, abs(fract((turn - .5) / 1.0472 + .5) - .5) * 2.)) * (1. - smoothstep(.1, .24, abs(far / rim - .66)));
  vec3 deep = plate * mix(plate, vec3(1.), .5); // light between two plates bounces twice, so it comes back a deeper gold
  float lit = smoothstep(.15, 1.02, far / rim);
  vec3 back = room(normalize(vec3(r.x, -r.y, r.z)), w + .06) * mix(deep * .3, plate * .92, lit * lit) * (1. - .55 * wires);
  return mix(open, back, hit);
}
vec3 placeOf(vec3 v) { return cameraPosition - (vec4(v, 0.) * viewMatrix).xyz; }

vec3 getIBLIrradiance(const in vec3 normal) {
  vec3 n = transformNormalByInverseViewMatrix(normal, viewMatrix);
  vec2 c = cover(placeOf(vViewPosition)) * vec2(.5 + .5 * n.y, .5 - .5 * n.y);
  float shut = clamp(c.x + c.y, 0., .96);
  return PI * mix(room(n, 1.), room(vec3(n.x, 0., n.z) + vec3(0., 1e-3, 0.), 1.) * uBounce * .4, shut);
}
vec3 getIBLRadiance(const in vec3 viewDir, const in vec3 normal, const in float roughness) {
  vec3 p = placeOf(vViewPosition);
  vec3 r = reflect(-viewDir, normal);
  r = normalize(mix(r, normal, pow4(roughness)));
  r = transformDirectionByInverseViewMatrix(r, viewMatrix);
  #ifdef TURNED // the fine grooves of a lathe spread reflections outward from the middle
    vec3 n = transformNormalByInverseViewMatrix(normal, viewMatrix);
    if (abs(n.y) > .9 && dot(p.xz, p.xz) > 1e-4) {
      vec3 out1 = vec3(normalize(p.xz), 0.).xzy;
      vec3 v = normalize(p - cameraPosition);
      vec3 sum = mirrored(p, r, roughness) * .34;
      sum += mirrored(p, reflect(v, normalize(n + out1 * .09)), roughness) * .22;
      sum += mirrored(p, reflect(v, normalize(n - out1 * .09)), roughness) * .22;
      sum += mirrored(p, reflect(v, normalize(n + out1 * .2)), roughness) * .11;
      sum += mirrored(p, reflect(v, normalize(n - out1 * .2)), roughness) * .11;
      return sum;
    }
  #endif
  float inside = mix(.66, 1., smoothstep(.15, .8, length(p.xz)));
  return mirrored(p, r, roughness) * inside;
}
`;

/** Studio materials for one scene. `uniforms` steer all of them at once. */
export function createStudio(discs) {
  const uniforms = {
    uDisc: { value: Array.from({ length: DISCS }, (_, i) => new THREE.Vector4(discs[i] ? discs[i].y : -99, discs[i] ? discs[i].r : 0.01, i === 0 ? 1 : 0, 0)) },
    uTurn: { value: new THREE.Vector2(1, 0) },
    uNight: { value: 0 },
    uDim: { value: 1 },
    uSweep: { value: 0 },
    uSpin: { value: 0 },
    uBounce: { value: new THREE.Color(0xffc070) },
    uAir: { value: new THREE.Color(1, 1, 1) }, // page colour behind the scene, as shown on screen
    uHaze: { value: new THREE.Vector4(0, 1, 0, 0) }, // start, end, most, everywhere
  };
  const metal = (color, metalness, roughness, { turned = false, side = THREE.FrontSide, emissive = 0 } = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, side, emissive: color, emissiveIntensity: emissive });
    if (turned) m.defines.TURNED = '';
    m.onBeforeCompile = (shader) => {
      weather(shader, m);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>', ROOM)
        .replace('#include <dithering_fragment>', `
          float dist_ = smoothstep(uHaze.x, uHaze.y, length(vViewPosition)) * uHaze.z;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uAir, max(dist_, uHaze.w));`)
        .replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;\nuniform vec3 uAir;\nuniform vec4 uHaze;');
    };
    m.customProgramCacheKey = () => `studio${turned ? '-turned' : ''}`;
    return m;
  };
  return { uniforms, metal };
}
