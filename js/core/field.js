// Quantum waves as pictures: a phase palette and float textures that every graphics card can blend smoothly.
import * as THREE from 'three';
import { skies } from './sky.js';
import { phaseHex } from './util.js';

const cache = {};

/** The phase colours of phaseHex() as a strip that wraps round. Sample it at phase / 2π. Shared: never dispose it. */
export function phaseTexture(L = 0.7) {
  if (cache[L]) return cache[L];
  const data = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const c = phaseHex((i / 256) * 2 * Math.PI, L);
    data.set([c >> 16, (c >> 8) & 255, c & 255, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, 256, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.userData = { shared: true };
  t.needsUpdate = true;
  cache[L] = t;
  return t;
}

/** Write float arrays, interleaved, into 16-bit floats. Values must stay below 65,504; tiny ones become 0. */
export function toHalf(out, ...arrays) {
  const step = arrays.length;
  arrays.forEach((values, offset) => {
    const bits = new Int32Array(values.buffer, values.byteOffset, values.length);
    for (let i = 0, o = offset; i < bits.length; i++, o += step) {
      const b = bits[i];
      const e = (b & 0x7fffffff) - 0x38000000;
      out[o] = e > 0 ? ((b >> 16) & 0x8000) | (e >> 13) : 0;
    }
  });
}

const FORMAT = [null, THREE.RedFormat, THREE.RGFormat, null, THREE.RGBAFormat];

/** A blended half-float texture with n numbers a point: w × h, or w × h × d. Fill its image.data with toHalf(). */
export function fieldTexture(n, w, h, d = 0) {
  const data = new Uint16Array(n * w * h * (d || 1));
  const t = d ? new THREE.Data3DTexture(data, w, h, d) : new THREE.DataTexture(data, w, h);
  t.format = FORMAT[n];
  t.type = THREE.HalfFloatType;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  return t;
}

// Light for things with their own shader: the same sky and lamps that light everything else. Needs the uniform skyMap,
// one of `skies`. Part of the key light sinks in and comes out past the edge of the shade, tinted deeper.
export const STUDIO = `
  uniform sampler2D skyMap;
  vec3 skyAt(vec3 d,float blur){return textureLod(skyMap,vec2(atan(d.x,d.z)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5),blur).rgb;}
  vec3 lit(vec3 tint,vec3 n,vec3 v,float gloss){
    if(dot(n,v)<0.)n=-n;
    float c=dot(n,normalize(vec3(-.45,.8,.55))),key=max(c,0.),side=max(dot(n,normalize(vec3(.9,.1,.25))),0.);
    float spill=smoothstep(-.75,1.,c)-key,edge=pow(1.-max(dot(n,v),0.),5.);
    vec3 deep=tint*tint/(max(tint.r,max(tint.g,tint.b))+1e-3);
    return tint*(.2+.72*key+.28*side+.2*edge)+deep*spill*.34+skyAt(reflect(-v,n),5.*(1.-gloss))*gloss*(.045+.8*edge);
  }`;

/**
 * A cube from −1 to 1 whose inside is drawn by `march`, a GLSL function
 *   vec4 march(vec3 from, vec3 ray, float near, float far, vec2 pixel)
 * It gets the eye and the direction of sight in the cube's own space, and where the ray enters and leaves the cube (or
 * the ball inside it, with ball: true). It returns linear colour times coverage, and coverage. It can call
 * lit(tint, normal, toEye, gloss), which reflects the sky of `tone`, with directions turned by `turn`, a mat3 from the cube's space to the world's.
 */
export function volume(uniforms, march, { ball = false, tone = 'dark' } = {}) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, skyMap: skies[tone], turn: { value: new THREE.Matrix3() } },
    vertexShader: 'varying vec3 eye;varying vec3 sight;void main(){eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;sight=position-eye;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp sampler3D;uniform mat3 turn;varying vec3 eye;varying vec3 sight;${STUDIO}\n${march}
      void main(){
        vec3 d=normalize(sight);float a,b;
        ${ball ? 'float m=dot(eye,d),k=m*m-dot(eye,eye)+1.;if(k<=0.)discard;a=-m-sqrt(k);b=-m+sqrt(k);'
    : 'vec3 u=(-1.-eye)/d,w=(1.-eye)/d,lo=min(u,w),hi=max(u,w);a=max(lo.x,max(lo.y,lo.z));b=min(hi.x,min(hi.y,hi.z));'}
        a=max(a,0.);if(b<=a)discard;
        vec4 c=march(eye,d,a,b,gl_FragCoord.xy);
        if(c.a<.003)discard;
        vec3 plain=c.rgb/c.a;
        gl_FragColor=vec4(plain,c.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb*=c.a;
      }`,
    transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
  mesh.onBeforeRender = () => { material.uniforms.turn.value.setFromMatrix4(mesh.matrixWorld); material.uniformsNeedUpdate = true; };
  return mesh;
}
