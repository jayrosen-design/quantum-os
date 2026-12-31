// A polished studio floor. It shows what stands on it upside down (a planar reflection that blurs with height), takes
// soft shadows, and is otherwise invisible, so the page's own background shows through.
import * as THREE from 'three';

/** Reflections cost a second drawing of the scene. The stage switches them off on slow devices. */
export const mirror = { on: true };
let busy = false;

const LOOK = `
  uniform vec3 color;uniform float opacity;uniform sampler2D seen;uniform sampler2D seenDepth;uniform mat4 back;uniform vec4 plane;
  uniform float shine;uniform vec2 area;varying vec4 vSeen;varying vec2 vSpot;varying vec3 vWorld;
  float heightAt(vec2 u){vec4 p=back*vec4(vec3(u,texture2D(seenDepth,u*area).r)*2.-1.,1.);return dot(plane,vec4(p.xyz/p.w,1.));}`;
const PAINT = `
  float d=length(vSpot);
  float pool=opacity*mix(mix(1.,.62,smoothstep(0.,.18,d)),mix(.16,0.,smoothstep(.45,1.,d)),smoothstep(.12,.5,d));
  float dark=1.-(1.-pool*.8)*(1.-min(.62,opacity*1.5)*(1.-getShadowMask())*smoothstep(1.3,.6,d));
  vec4 r=vec4(0.);
  if(shine>0.){
    vec2 u=vSeen.xy/vSeen.w;float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
    float far=distance(cameraPosition,vWorld),h=0.,n=0.;
    for(int i=0;i<4;i++){float a=float(i)*2.4+turn;vec2 q=clamp(u+vec2(cos(a),sin(a))*.012*float(i),.002,.998);if(texture2D(seenDepth,q*area).r<1.){h+=max(heightAt(q),0.);n+=1.;}}
    h=n>0.?h/n:0.;
    float wide=(.0015+h*.055/far*4.)*.55;
    for(int i=0;i<16;i++){float a=float(i)*2.3999632+turn;r+=texture2D(seen,clamp(u+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/16.)*wide,.002,.998)*area);}
    float graze=1.-abs(dot(normalize(cameraPosition-vWorld),plane.xyz));
    r*=.0625*shine*(.55+1.6*pow(graze,4.))*exp(-h*.55)*smoothstep(1.3,.35,d);
  }
  gl_FragColor=vec4(color*dark+r.rgb,1.-(1.-dark)*(1.-min(r.a,1.)));`;

/** A round floor lying flat at y = 0. r is the radius of the dark pool under the object, opacity how dark it is. */
export function studioFloor(r, opacity, shine) {
  const u = {
    seen: { value: null }, seenDepth: { value: null }, back: { value: new THREE.Matrix4() }, plane: { value: new THREE.Vector4() },
    shine: { value: 0 }, area: { value: new THREE.Vector2(1, 1) }, toSeen: { value: new THREE.Matrix4() }, reach: { value: r },
  };
  const material = new THREE.ShadowMaterial({ color: 0x000000, opacity, transparent: true, premultipliedAlpha: true, depthWrite: false });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 toSeen;uniform float reach;varying vec4 vSeen;varying vec2 vSpot;varying vec3 vWorld;')
      .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\nvSeen=toSeen*vec4(position,1.);vSpot=position.xy/reach;vWorld=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('uniform vec3 color;', '').replace('uniform float opacity;', '')
      .replace('#include <common>', `#include <common>\n${LOOK}`)
      .replace(/gl_FragColor = vec4\([^;]*;/, PAINT).replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
  };
  material.customProgramCacheKey = () => 'studio floor';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.6, r * 2.6), material);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.renderOrder = -1;
  floor.userData.floor = true;

  let target = null;
  const camera = new THREE.PerspectiveCamera();
  const [normal, spot, eye, look, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
  const [flat, clip, corner] = [new THREE.Plane(), new THREE.Vector4(), new THREE.Vector4()];
  const hidden = [];

  floor.onBeforeRender = (renderer, scene, from) => {
    if (busy) return;
    u.shine.value = 0;
    if (!mirror.on || shine <= 0 || material.opacity <= 0.002) return;
    spot.setFromMatrixPosition(floor.matrixWorld);
    normal.set(0, 0, 1).applyMatrix4(turn.extractRotation(floor.matrixWorld));
    eye.setFromMatrixPosition(from.matrixWorld);
    if (look.subVectors(eye, spot).dot(normal) <= 0.02) return; // seen from below
    // The same eye, mirrored in the floor.
    camera.position.copy(look.reflect(normal)).add(spot).addScaledVector(normal, 0);
    turn.extractRotation(from.matrixWorld);
    camera.up.set(0, 1, 0).applyMatrix4(turn).reflect(normal);
    look.set(0, 0, -1).applyMatrix4(turn).add(eye).sub(spot).reflect(normal).add(spot);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(from.projectionMatrix);
    // Cut away everything under the floor by tilting the near plane onto it.
    flat.setFromNormalAndCoplanarPoint(normal, spot).applyMatrix4(camera.matrixWorldInverse);
    clip.set(flat.normal.x, flat.normal.y, flat.normal.z, flat.constant);
    const e = camera.projectionMatrix.elements;
    corner.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    [e[2], e[6], e[10], e[14]] = [clip.x, clip.y, clip.z + 1 - 0.001, clip.w];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const now = renderer.getRenderTarget();
    if (!now) return;
    const [w, h] = [Math.ceil(now.viewport.z / 2), Math.ceil(now.viewport.w / 2)];
    if (!target || target.width < w || target.height < h || target.width > w * 2.5) {
      if (target) { target.depthTexture.dispose(); target.dispose(); }
      target = new THREE.WebGLRenderTarget(w, h, { type: now.texture.type, colorSpace: THREE.SRGBColorSpace });
      target.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      target.isXRRenderTarget = true;
    }
    target.viewport.set(0, 0, w, h);
    target.scissor.set(0, 0, w, h);
    target.scissorTest = true;
    hidden.length = 0;
    scene.traverse((o) => { if ((o.userData.floor || o.userData.unmirrored) && o.visible) { o.visible = false; hidden.push(o); } });
    busy = true;
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.setRenderTarget(now);
    busy = false;
    hidden.forEach((o) => { o.visible = true; });

    turn.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    u.back.value.copy(turn).invert();
    u.toSeen.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(turn).multiply(floor.matrixWorld);
    u.plane.value.set(normal.x, normal.y, normal.z, -normal.dot(spot));
    u.seen.value = target.texture;
    u.seenDepth.value = target.depthTexture;
    u.area.value.set(w / target.width, h / target.height);
    u.shine.value = shine;
    material.uniformsNeedUpdate = true;
  };
  material.addEventListener('dispose', () => { if (target) { target.depthTexture.dispose(); target.dispose(); } });
  return floor;
}
