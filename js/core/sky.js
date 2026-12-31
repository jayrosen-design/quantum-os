// The light all around: a high-dynamic-range sky with studio softboxes in front of it, worked out for every direction.
// 'light' is a bright overcast morning, 'dark' is dusk with the last glow on the horizon. Metal and glass mirror it.
import * as THREE from 'three';

/** The sky as an ordinary picture, for shaders of your own: { light, dark }, each a uniform. Filled in by stage.js. */
export const skies = { light: { value: null }, dark: { value: null } };

/** GLSL: vec3 sky(vec3 direction), in linear light. Lamps are many times brighter than white. */
const SKY = `
  float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
  float soft(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float clouds(vec3 d){vec3 p=d/(abs(d.y)+.22)*vec3(1.3,1.,1.3);float s=0.,k=.5;for(int i=0;i<5;i++){s+=k*soft(p);p=p*2.1+3.7;k*=.5;}return s;}
  /** A lamp with a soft cloth in front: brightest in the middle, fading at the edge. */
  vec3 lamp(vec3 d,vec3 at,vec2 size,float k,vec3 tint,float panes){
    vec3 z=-normalize(at),up=abs(z.y)>.98?vec3(0.,0.,1.):vec3(0.,1.,0.),x=normalize(cross(up,z)),y=cross(z,x);
    float facing=dot(d,-z);if(facing<=.01)return vec3(0.);
    vec3 p=d*(length(at)/facing)-at;vec2 q=vec2(dot(p,x),dot(p,y))/(size*.5);
    vec2 edge=smoothstep(vec2(1.04),vec2(.86),abs(q));
    float bars=panes>0.?smoothstep(.0,.03,abs(q.x))*smoothstep(.0,.02,abs(fract(q.y*panes*.5+.5)-.5)):1.;
    return tint*k*edge.x*edge.y*bars*(1.22-.5*dot(q,q)*.5);
  }
  vec3 dusk(vec3 d){
    float h=d.y,c=clouds(d+vec3(.3,0.,.1));
    vec3 high=vec3(.007,.0095,.018),low=vec3(.052,.034,.030);
    vec3 col=mix(low,high,smoothstep(-.02,.55,h));
    float glow=exp(-abs(h-.03)*9.)*(.55+.45*dot(normalize(vec3(d.x,.001,d.z)),normalize(vec3(.75,0.,-.65))));
    col+=vec3(.24,.150,.100)*glow*(.6+.8*c)+vec3(.035,.03,.045)*smoothstep(.45,.75,c)*smoothstep(0.,.35,h)*(1.-h);
    col=mix(vec3(.006,.0065,.009)+vec3(.02,.012,.008)*exp(h*5.),col,smoothstep(-.05,.01,h));
    col+=lamp(d,vec3(0.,15.,0.),vec2(9.,7.),7.2,vec3(1.),0.);
    col+=lamp(d,vec3(-13.,4.,5.),vec2(2.2,15.),9.,vec3(1.,.985,.96),0.);
    col+=lamp(d,vec3(13.,1.,3.),vec2(1.5,16.),6.4,vec3(.76,.88,1.),0.);
    col+=lamp(d,vec3(4.,2.,-14.),vec2(8.,3.),3.,vec3(1.,.93,.86),0.);
    col+=lamp(d,vec3(0.,-14.,5.),vec2(9.,4.),.5,vec3(1.,.9,.8),0.);
    return col;
  }
  vec3 morning(vec3 d){
    float h=d.y,c=clouds(d);
    vec3 col=mix(vec3(.60,.595,.59),vec3(.30,.35,.43),smoothstep(-.05,.8,h));
    col=mix(col,vec3(.70,.705,.72),smoothstep(.42,.78,c)*smoothstep(-.02,.25,h)*.7);
    col=mix(vec3(.34,.335,.33)*(1.+.3*exp(h*5.)),col,smoothstep(-.06,.02,h));
    col+=lamp(d,vec3(0.,14.,2.),vec2(16.,12.),4.6,vec3(1.),0.);
    col+=lamp(d,vec3(-14.,3.,5.),vec2(5.4,16.),5.,vec3(1.,.985,.955),4.);
    col+=lamp(d,vec3(14.,2.,4.),vec2(3.,16.),3.2,vec3(.93,.97,1.),0.);
    col+=lamp(d,vec3(0.,-13.,0.),vec2(18.,18.),.12,vec3(1.,.96,.9),0.);
    float flag=lamp(d,vec3(5.,1.,15.),vec2(3.,12.),1.,vec3(1.),0.).r+lamp(d,vec3(-6.,0.,15.),vec2(2.,12.),1.,vec3(1.),0.).r+lamp(d,vec3(0.,2.,-15.),vec2(5.,18.),1.,vec3(1.),0.).r;
    return col*(1.-.95*clamp(flag,0.,1.)); // black flags give polished metal its dark edges
  }`;

/** A dome painted with the sky, for the renderer to turn into reflections at every roughness. */
export function skyScene(tone) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;${SKY}void main(){gl_FragColor=vec4(${tone === 'light' ? 'morning' : 'dusk'}(normalize(d)),1.);}`,
  })));
  return scene;
}

/** The same sky as a small picture with ready-made blurs, for shaders that can't use the renderer's own. */
export function skyPicture(renderer, tone) {
  const target = new THREE.WebGLRenderTarget(512, 256, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;${SKY}void main(){float a=(u.x-.5)*6.2831853,b=(u.y-.5)*3.1415927;gl_FragColor=vec4(min(${tone === 'light' ? 'morning' : 'dusk'}(vec3(sin(a)*cos(b),sin(b),cos(a)*cos(b))),vec3(12.)),1.);}`,
  }));
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.setScissorTest(false);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(null);
  renderer.setScissorTest(true);
  quad.geometry.dispose();
  quad.material.dispose();
  return target.texture;
}
