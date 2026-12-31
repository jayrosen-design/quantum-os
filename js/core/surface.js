// The surface of things. Every MeshStandardMaterial on the site gets fine detail from two noise textures that are drawn
// on the graphics card at start-up: small bumps (a normal map), smudges and scratches (a roughness map), and light that
// sinks a little way into plastic and ceramic before it comes out (subsurface scattering). No image files are loaded.
import * as THREE from 'three';

const SIZE = 512;
const maps = { grain: { value: null }, brush: { value: null } };

const NOISE = `
  float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float soft(vec2 p,vec2 period){ // value noise that repeats after a whole number of cells
    vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
    vec2 a=mod(i,period),b=mod(i+1.,period);
    return mix(mix(hash(a),hash(vec2(b.x,a.y)),f.x),mix(hash(vec2(a.x,b.y)),hash(b),f.x),f.y);
  }
  float layers(vec2 u,float first,int count){
    float sum=0.,k=.5,f=first;
    for(int i=0;i<count;i++){sum+=k*soft(u*f+float(i)*17.,vec2(f));k*=.55;f*=2.;}
    return sum;
  }
  float scratch(vec2 u,float seed){ // straight, thin and rare
    float best=0.;
    for(int i=0;i<7;i++){
      float s=seed+float(i)*3.7;vec2 way=vec2(floor(hash(vec2(s,1.))*7.)-3.,floor(hash(vec2(s,2.))*7.)-3.);
      if(abs(way.x)+abs(way.y)<1.)way=vec2(2.,1.);
      float along=fract(dot(u,vec2(-way.y,way.x))+hash(vec2(s,3.)))-.5;
      float broken=smoothstep(.45,.75,soft(u*vec2(9.,9.)+s,vec2(9.)));
      best=max(best,broken*smoothstep(.007,.0,abs(along)));
    }
    return best;
  }`;
const KINDS = {
  grain: `
    float height(vec2 u){return .6*layers(u,30.,4)+.35*soft(u*190.,vec2(190.))-.5*scratch(u,4.);}
    float wear(vec2 u){return clamp(.5+(layers(u,29.,4)-.47)*1.1+.4*scratch(u,9.),0.,1.);}`,
  brush: `
    float strokes(vec2 u,float s){return .62*soft(vec2(u.x*5.+s,u.y*250.),vec2(5.,250.))+.38*soft(vec2(u.x*11.+s,u.y*170.),vec2(11.,170.))+.12*soft(vec2(u.x*3.,u.y*61.+s),vec2(3.,61.));}
    float height(vec2 u){return strokes(u,0.)*.9+.12*soft(u*200.,vec2(200.));}
    float wear(vec2 u){return clamp(.5+(strokes(u,5.)-.55)*1.25+(layers(u,31.,3)-.44)*.3,0.,1.);}`,
};

/** Draw the two textures: slope in red and green, roughness in blue, height in alpha. */
export function makeSurfaces(renderer) {
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  Object.entries(KINDS).forEach(([name, code]) => {
    const target = new THREE.WebGLRenderTarget(SIZE, SIZE, {
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false,
    });
    quad.material = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;${NOISE}${code}
        void main(){float e=1./${SIZE}.,h=height(u);vec2 slope=vec2(height(u+vec2(e,0.))-h,height(u+vec2(0.,e))-h)*3.2;
        gl_FragColor=vec4(clamp(slope*.5+.5,0.,1.),wear(u),h);}`,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    renderer.setRenderTarget(target);
    renderer.setScissorTest(false);
    renderer.render(scene, new THREE.Camera());
    quad.material.dispose();
    maps[name].value = target.texture;
  });
  renderer.setRenderTarget(null);
  renderer.setScissorTest(true);
  quad.geometry.dispose();
}

/**
 * How a material is worn: bumps (slope), how much its roughness and brightness vary, how far light sinks in.
 * A material can choose with userData.finish = { bump, wear, tint, scatter, brushed }.
 */
function finish(m) {
  const metal = m.metalness > 0.6;
  let f = { bump: 0.055, wear: 0.35, tint: 0.05, scatter: 0.5, brushed: false }; // plastic, paint, ceramic
  if (metal) {
    f = { bump: 0.009, wear: 0.16, tint: 0.012, scatter: 0, brushed: false }; // polished
    const plated = m.map || m.color.r > m.color.b * 1.5; // gold, copper and printed layers have no brush marks
    if (m.roughness >= 0.34) f = plated ? { ...f, bump: 0.02, wear: 0.09 } : { bump: 0.035, wear: 0.15, tint: 0.014, scatter: 0, brushed: true };
  } else if (m.roughness >= 0.7) f = { bump: 0.2, wear: 0.2, tint: 0.1, scatter: 0.25, brushed: false }; // rubber, stone
  return { ...f, ...m.userData.finish };
}

const VARYINGS = 'varying vec3 vSkin;varying vec3 vSkinNormal;';
/** 1 draws the detail, 0 leaves it out. The stage turns it off on slow devices. */
export const detail = { value: 1 };

const PARS = `${VARYINGS}
  uniform sampler2D skinMap;uniform vec4 skin;uniform float skinOn;
  void skinAt(vec3 p,vec3 w,float k,float lod,inout vec4 sum,inout vec3 slope){ // one look for each side that faces us
    if(w.x>0.){vec4 a=textureLod(skinMap,p.zy,lod);vec2 x=a.xy*2.-1.;sum+=k*w.x*a;slope+=k*w.x*vec3(0.,x.y,x.x);}
    if(w.y>0.){vec4 a=textureLod(skinMap,p.xz,lod);vec2 x=a.xy*2.-1.;sum+=k*w.y*a;slope+=k*w.y*vec3(x.x,0.,x.y);}
    if(w.z>0.){vec4 a=textureLod(skinMap,p.xy,lod);vec2 x=a.xy*2.-1.;sum+=k*w.z*a;slope+=k*w.z*vec3(x.xy,0.);}
  }`;
const LOOK = `
  vec3 skinStepX=dFdx(vSkin),skinStepY=dFdy(vSkin),skinSlope=vec3(0.);float skinWear=0.;
  if(skinOn>.5){
    vec3 w=max(pow(abs(normalize(vSkinNormal)),vec3(6.))-.02,0.);w/=w.x+w.y+w.z;
    // The noise is drawn at the size that suits the distance, so detail never runs out however close the camera comes.
    float lx=length(skinStepX),ly=length(skinStepY),wide=log2(mix(max(lx,ly),min(lx,ly),.35)*${SIZE}.+1e-9);
    float size=min(-.9,wide+.4),step0=floor(size),k=size-step0;vec4 texel=vec4(0.);
    skinAt(vSkin*exp2(-step0),w,1.-k,wide-step0,texel,skinSlope);
    skinAt(vSkin*exp2(-step0-1.)+.37,w,k,wide-step0-1.,texel,skinSlope);
    skinWear=texel.b*2.-1.;
    diffuseColor.rgb*=1.+skin.z*skinWear;
  }`;
const ROUGH = 'roughnessFactor=clamp(roughnessFactor*(1.+skin.y*skinWear),.03,1.);';
const BUMP = `{
    vec2 rise=vec2(dot(skinSlope,skinStepX),dot(skinSlope,skinStepY))*skin.x;
    #if defined(USE_MAP) && defined(SKIN_RELIEF)
      float ink=dot(diffuseColor.rgb,vec3(.33))*diffuseColor.a;rise+=clamp(vec2(dFdx(ink),dFdy(ink)),-.4,.4)*length(skinStepX)*SKIN_RELIEF;
    #endif
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);
    float area=dot(sx,r1);
    if(abs(area)>1e-14)normal=normalize(normal-(rise.x*r1+rise.y*r2)/area);
  }`;
const SCATTER = `
  #if NUM_DIR_LIGHTS > 0
    if(skin.w>0.){
      vec3 toKey=directionalLights[0].direction;
      float bend=clamp(length(fwidth(nonPerturbedNormal))/(length(fwidth(vViewPosition))+1e-6)*.22,0.,1.); // thin and curved parts glow most
      float facing=dot(nonPerturbedNormal,toKey);
      float spill=smoothstep(-.75,1.,facing)-max(facing,0.);
      float through=pow(saturate(dot(geometryViewDir,-normalize(toKey+nonPerturbedNormal*.4))),3.);
      vec3 inside=diffuseColor.rgb*(1.-metalnessFactor);inside=mix(inside,inside*inside/(max(inside.r,max(inside.g,inside.b))+1e-4),.35);
      reflectedLight.directDiffuse+=inside*directionalLights[0].color*skin.w*(spill*(.22+.55*bend)+through*(.15+.6*bend));
    }
  #endif`;

/** Adds the detail to a standard material's shader. Materials with their own onBeforeCompile can call it too. */
export function weather(shader, material) {
  const f = finish(material);
  shader.uniforms.skinMap = f.brushed ? maps.brush : maps.grain;
  shader.uniforms.skinOn = detail;
  shader.uniforms.skin = { value: new THREE.Vector4(f.bump, f.wear, f.tint, f.scatter) };
  const relief = material.map && material.metalness > 0.6 ? '#define SKIN_RELIEF .6\n' : '';
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VARYINGS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 skinScale=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
      #ifdef USE_INSTANCING
        skinScale*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vSkin=position*skinScale+fract(float(gl_InstanceID)*vec3(.618,.414,.732))*3.;
      #else
        vSkin=position*skinScale;
      #endif
      vSkinNormal=normal;`);
  shader.fragmentShader = relief + shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${PARS}`)
    .replace('#include <roughnessmap_fragment>', `${LOOK}\n#include <roughnessmap_fragment>\n${ROUGH}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP}`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SCATTER}`);
}

const plain = (m) => m.transparent && !(m.map && m.metalness > 0.6); // glass stays clean, printed chip layers don't
THREE.MeshStandardMaterial.prototype.onBeforeCompile = function surface(shader) { if (!plain(this)) weather(shader, this); };
THREE.MeshStandardMaterial.prototype.customProgramCacheKey = function key() {
  const own = Object.prototype.hasOwnProperty.call(this, 'onBeforeCompile') ? this.onBeforeCompile.toString() : 'surface';
  return `${own}${plain(this)}${Boolean(this.map && this.metalness > 0.6)}`;
};
