// The camera: what happens to a picture between the 3D scene and the page. The scene is drawn into a high-dynamic-range
// buffer, then this adds ambient occlusion, light shafts, glare around bright things, motion blur and colour grading.
// Colours are kept the way the page shows them (sRGB) but without an upper limit, so what was see-through before still
// blends the same way, and anything brighter than white can glow.
import * as THREE from 'three';

const STEP = 128; // buffers are shared between views of similar size
const VERTEX = 'varying vec2 at;void main(){at=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON = `
  varying vec2 at;
  float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 toLight(vec3 c){return mix(pow(max(c,0.)*.9478672986+.0521327014,vec3(2.4)),c*.0773993808,vec3(lessThanEqual(c,vec3(.04045))));}
  vec3 toScreen(vec3 c){return mix(pow(max(c,0.),vec3(.41666))*1.055-.055,c*12.92,vec3(lessThanEqual(c,vec3(.0031308))));}`;
const DEPTH = `
  uniform sampler2D depths;uniform vec2 part;uniform mat4 unproject;
  vec3 spot(vec2 u){vec4 p=unproject*vec4(vec3(u,texture2D(depths,u*part).r)*2.-1.,1.);return p.xyz/p.w;}`;

// Ambient occlusion: how much of the sky each point can see, from the horizon around it in the depth buffer. And light
// shafts: how much of the way to the eye the key light reaches, from its shadow map. Both at half size, then smoothed.
const AIR = `${COMMON}${DEPTH}
  uniform vec2 pixel;uniform float reach;uniform float scale;uniform float dense;
  uniform mat4 toShadow;uniform mat4 toWorld;uniform sampler2D shadowMap;uniform vec2 span;
  vec3 facing(vec2 u,vec3 p){
    vec3 l=p-spot(u-vec2(pixel.x,0.)),r=spot(u+vec2(pixel.x,0.))-p,d=p-spot(u-vec2(0.,pixel.y)),t=spot(u+vec2(0.,pixel.y))-p;
    return normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(d.z)<abs(t.z)?d:t));
  }
  float occlusion(vec3 p){
    vec3 n=facing(at,p),v=normalize(-p);
    float far=min(reach*scale/-p.z,.22);
    if(far<pixel.y*1.5)return 1.;
    float turn=noise(gl_FragCoord.xy),start=noise(gl_FragCoord.yx+17.),open=0.;
    for(int s=0;s<SLICES;s++){
      float a=(float(s)+turn)*3.14159265/float(SLICES);
      vec2 way=vec2(cos(a),sin(a));
      vec3 flat3=vec3(way,0.),axis=normalize(cross(flat3,v)),side=normalize(flat3-v*dot(flat3,v));
      vec3 np=n-axis*dot(n,axis);float len=length(np)+1e-5;
      float g=sign(dot(side,np))*acos(clamp(dot(np,v)/len,-1.,1.));
      vec2 rim=vec2(-1.);
      for(int i=0;i<STEPS;i++){
        float k=(float(i)+start)/float(STEPS);k=k*k+.012;
        vec2 o=way*far*k*vec2(pixel.x/pixel.y,1.);
        for(int e=0;e<2;e++){
          vec2 u=at+(e==0?-o:o);if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;
          vec3 d=spot(u)-p;float dist=length(d);
          float c=mix(dot(d,v)/dist,-1.,smoothstep(.5,1.,dist/reach));
          if(e==0)rim.x=max(rim.x,c);else rim.y=max(rim.y,c);
        }
      }
      vec2 h=vec2(-acos(clamp(rim.x,-1.,1.)),acos(clamp(rim.y,-1.,1.)));
      h=g+clamp(h-g,-1.5707963,1.5707963);
      open+=len*.25*((-cos(2.*h.x-g)+cos(g)+2.*h.x*sin(g))+(-cos(2.*h.y-g)+cos(g)+2.*h.y*sin(g)));
    }
    return clamp(open/float(SLICES),0.,1.);
  }
  float patchy(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    #define R(o) fract(sin(dot(i+o,vec2(41.3,289.1)))*4375.85)
    return mix(mix(R(vec2(0.,0.)),R(vec2(1.,0.)),f.x),mix(R(vec2(0.,1.)),R(vec2(1.,1.)),f.x),f.y);}
  float shafts(vec3 p){
    vec3 a=(toWorld*vec4(normalize(p)*span.x,1.)).xyz,b=(toWorld*vec4(normalize(p)*min(length(p),span.y),1.)).xyz;
    float k=noise(gl_FragCoord.xy+5.),sum=0.;
    for(int i=0;i<20;i++){
      vec3 s=(toShadow*vec4(mix(a,b,(float(i)+k)/20.),1.)).xyz; // across the beam in x and y, along it in z
      vec2 q=s.xy-.5;
      float beam=1.-smoothstep(.12,.42,length(q));
      float rays=smoothstep(.34,.8,.62*patchy(s.xy*vec2(26.,17.))+.38*patchy(s.xy*vec2(61.,43.)+9.)); // broken up on the way in, as by a window
      float clear=s.z>=1.?1.:step(s.z-.0015,texture2D(shadowMap,s.xy).r);
      sum+=beam*(.1+.9*rays)*clear*exp(-max(s.z-.2,0.)*3.2);
    }
    float rim=1.3*(1.-smoothstep(0.,1.,length((at-.5)*vec2(2.,2.3)))); // gone before the canvas ends
    return sum/20.*length(b-a)*rim;
  }
  void main(){
    vec3 p=spot(at);bool empty=texture2D(depths,at*part).r>=1.;
    float open=1.,light=0.;
    #ifdef OCCLUSION
      if(!empty)open=occlusion(p);
    #endif
    #ifdef SHAFTS
      light=shafts(p)*dense;
    #endif
    gl_FragColor=vec4(open,light,empty?-1e3:p.z,1.);
  }`;
const SMOOTH = `${COMMON}
  uniform sampler2D air;uniform vec2 part;uniform vec2 pixel;uniform float reach;
  void main(){
    vec4 mid=texture2D(air,at*part);vec2 sum=vec2(0.);vec2 all=vec2(0.);
    for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){
      vec4 c=texture2D(air,clamp(at+vec2(x,y)*pixel,pixel*.5,1.-pixel*.5)*part);
      float near=exp(-abs(c.z-mid.z)/(reach*.35)),w=exp(-float(x*x+y*y)*.18);
      sum+=c.xy*w*vec2(near,1.);all+=w*vec2(near,1.);
    }
    gl_FragColor=vec4(sum/all,mid.z,1.);
  }`;

// Glare: light above white is spread by a chain of ever smaller copies, the way a lens spreads it.
const BRIGHT = `${COMMON}
  uniform sampler2D picture;uniform vec2 part;uniform vec2 pixel;uniform float knee;
  vec4 tap(vec2 o){
    vec4 c=texture2D(picture,clamp(at+o*pixel,pixel,1.-pixel)*part);c.rgb=min(toLight(c.rgb),vec3(24.));
    float l=max(c.r,max(c.g,c.b));c.rgb*=smoothstep(knee,knee*2.2,l);return vec4(c.rgb/(1.+l),1./(1.+l)); // one hot pixel must not sparkle
  }
  void main(){vec4 s=tap(vec2(0.))*2.+tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,-1.));gl_FragColor=vec4(s.rgb/s.a,1.);}`;
const SPREAD = `${COMMON}
  uniform sampler2D picture;uniform vec2 part;uniform vec2 pixel;uniform float k;
  vec3 tap(float x,float y){return texture2D(picture,clamp(at+vec2(x,y)*pixel,pixel*.5,1.-pixel*.5)*part).rgb;}
  void main(){
    vec3 s=tap(0.,0.)*4.+(tap(-1.,0.)+tap(1.,0.)+tap(0.,-1.)+tap(0.,1.))*2.+tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.);
    gl_FragColor=vec4(s/16.*k,1.);
  }`;

const FINISH = `${COMMON}
  uniform sampler2D picture;uniform sampler2D air;uniform sampler2D glare;uniform sampler2D depths;
  uniform vec2 part;uniform vec2 airPart;uniform vec2 glarePart;uniform vec2 airPixel;
  uniform float occlude;uniform float shaft;uniform vec3 shaftTint;uniform float shine;uniform float spill;uniform float grain;uniform float seed;
  uniform vec3 shadows;uniform vec3 lights;uniform float contrast;uniform float colour;
  uniform mat4 before;uniform float mid;uniform float shutter;
  vec3 shoulder(vec3 c){ // brings anything above white back, without shifting its hue
    float top=max(c.r,max(c.g,c.b));if(top<.76)return c;
    float now=1.-.0576/(top-.52);return mix(vec3(now),c*(now/top),1./(.1*(top-now)+1.));
  }
  void main(){
    vec4 c=texture2D(picture,at*part);
    #ifdef MOTION
      float z=texture2D(depths,at*part).r;vec4 was=before*vec4(vec3(at,z>=1.?mid:z)*2.-1.,1.);
      vec2 move=(at-(was.xy/was.w*.5+.5))*shutter;float far=length(move);
      if(far>.0008){
        if(far>.05)move*=.05/far;
        float k=noise(gl_FragCoord.xy)-.5;c=vec4(0.);
        for(int i=0;i<9;i++)c+=texture2D(picture,clamp(at+move*((float(i)+k)/8.-.5),vec2(0.),vec2(1.))*part);
        c/=9.;
      }
    #endif
    vec3 l=toLight(c.rgb);
    #ifdef AIR
      vec2 a=texture2D(air,clamp(at,airPixel,1.-airPixel)*airPart).xy;
      float bright=max(l.r,max(l.g,l.b))/max(c.a,.05),dark=mix(1.,a.x,occlude*(1.-smoothstep(.75,1.6,bright)));
      vec3 bounce=l/max(c.a,.05);l*=mix(vec3(dark),vec3(1.),clamp(bounce*bounce*.45,0.,.5)*dark); // pale things light their own corners
      vec3 beam=shaftTint*a.y*shaft;l+=beam;c.a=max(c.a,min(1.,max(beam.r,max(beam.g,beam.b))*2.));
    #endif
    #ifdef GLARE
      vec3 g=texture2D(glare,at*glarePart).rgb*shine*mix(spill,1.,c.a);l+=g;c.a=max(c.a,min(1.,max(g.r,max(g.g,g.b))*1.6));
    #endif
    l=shoulder(l);
    float grey=dot(l,vec3(.2126,.7152,.0722)),tone=sqrt(clamp(grey,0.,1.));
    l=mix(vec3(grey),l,colour);
    vec3 s=toScreen(max(l,0.));
    s+=(s-s*s)*(s-.5)*contrast; // a gentle S-curve: black, middle grey and white stay put
    s*=mix(shadows,lights,smoothstep(.12,.8,tone));
    float dots=fract(sin(dot(gl_FragCoord.xy+seed,vec2(12.9898,78.233)))*43758.5453)-.5;
    s+=dots*grain*(.35+1.3*tone*(1.-tone)*2.)*c.a; // film grain, which also hides banding
    s=min(max(s,0.),vec3(1.));
    gl_FragColor=vec4(min(s,vec3(max(c.a,max(s.r,max(s.g,s.b))))),max(c.a,max(s.r,max(s.g,s.b))*step(.002,c.a)));
  }`;

/** Colour grading. shadows and lights tint the two ends; both average 1 so greys keep their brightness. */
const GRADES = {
  dark: { shadows: [0.965, 0.995, 1.05], lights: [1.012, 1.002, 0.982], contrast: 0.42, colour: 1.05, grain: 0.022 },
  light: { shadows: [0.985, 0.998, 1.022], lights: [1.004, 1.001, 0.994], contrast: 0.3, colour: 1.05, grain: 0.01 },
};

const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({
  vertexShader: VERTEX, fragmentShader, defines, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
  depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
});

/** Everything the camera does, for one renderer. level 2 is all of it; 1 leaves out shafts; 0 only grades. */
export function createLens(renderer) {
  const float = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = float ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const sets = new Map();
  const scene = new THREE.Scene();
  const eye = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  const v2 = () => new THREE.Vector2();
  const m4 = () => new THREE.Matrix4();
  const depth = { depths: null, part: v2(), unproject: m4() };
  const airOf = (defines) => pass(AIR, { ...depth, pixel: v2(), reach: 1, scale: 1, dense: 1, toShadow: m4(), toWorld: m4(), shadowMap: null, span: v2() }, defines);
  const airs = {
    both: airOf({ OCCLUSION: '', SHAFTS: '', SLICES: 2, STEPS: 5 }),
    ao: airOf({ OCCLUSION: '', SLICES: 2, STEPS: 5 }),
    quick: airOf({ OCCLUSION: '', SLICES: 1, STEPS: 4 }),
  };
  const smooth = pass(SMOOTH, { air: null, part: v2(), pixel: v2(), reach: 1 });
  const bright = pass(BRIGHT, { picture: null, part: v2(), pixel: v2(), knee: 1 });
  const spread = pass(SPREAD, { picture: null, part: v2(), pixel: v2(), k: 1 });
  const widen = pass(SPREAD, { picture: null, part: v2(), pixel: v2(), k: 1 });
  widen.blending = THREE.CustomBlending;
  widen.blendSrc = THREE.OneFactor;
  widen.blendDst = THREE.OneFactor;
  const ends = {};
  const finisher = (key) => {
    ends[key] = ends[key] || pass(FINISH, {
      picture: null, air: null, glare: null, depths: null, part: v2(), airPart: v2(), glarePart: v2(), airPixel: v2(), occlude: 1, shaft: 1, shaftTint: new THREE.Color(1, 1, 1), shine: 0.1, spill: 1, grain: 0.01, seed: 0,
      shadows: new THREE.Vector3(1, 1, 1), lights: new THREE.Vector3(1, 1, 1), contrast: 0, colour: 1, before: m4(), mid: 0.9, shutter: 0,
    }, Object.fromEntries(key.split(' ').filter(Boolean).map((k) => [k, ''])));
    return ends[key];
  };

  const buffer = (w, h, options = {}) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, ...options });
  let clock = 0;
  function setFor(w, h) {
    const [W, H] = [Math.ceil(w / STEP) * STEP, Math.ceil(h / STEP) * STEP];
    const key = `${W}x${H}`;
    let s = sets.get(key);
    if (!s) {
      const picture = buffer(W, H, { depthBuffer: true, samples: W * H > 3.4e6 ? 2 : 4, colorSpace: THREE.SRGBColorSpace });
      picture.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
      picture.isXRRenderTarget = true; // three then encodes colours for the screen, as it does without a buffer
      s = { W, H, picture, air: [buffer(W / 2, H / 2), buffer(W / 2, H / 2)], glare: [], used: 0 };
      for (let i = 1, [gw, gh] = [W / 2, H / 2]; i <= 6 && Math.min(gw, gh) >= 8; i += 1, gw = Math.ceil(gw / 2), gh = Math.ceil(gh / 2)) s.glare.push(buffer(gw, gh));
      sets.set(key, s);
    }
    clock += 1;
    s.used = clock;
    sets.forEach((old, k) => { // give back sizes that no view has needed for a while
      if (clock - old.used < (sets.size > 6 ? 12 : 300)) return;
      [old.picture, ...old.air, ...old.glare].forEach((t) => t.dispose());
      old.picture.depthTexture.dispose();
      sets.delete(k);
    });
    return s;
  }

  function run(material, target, w, h) {
    quad.material = material;
    renderer.setRenderTarget(target);
    if (target) { target.viewport.set(0, 0, w, h); target.scissor.set(0, 0, w, h); target.scissorTest = true; renderer.setRenderTarget(target); }
    renderer.render(scene, eye);
  }

  const now = m4();
  const inverse = m4();
  const point = new THREE.Vector3();
  const sizeAt = (n, i) => Math.max(1, Math.ceil(n / 2 ** (i + 1)));

  return {
    /** Draw the scene of a view into the buffer. */
    shoot(v, w, h) {
      const s = setFor(w, h);
      s.picture.viewport.set(0, 0, w, h);
      s.picture.scissor.set(0, 0, w, h);
      s.picture.scissorTest = true;
      renderer.setRenderTarget(s.picture);
      renderer.clear();
      renderer.render(v.scene, v.camera);
      return s;
    },

    /** Develop the buffer onto the screen canvas. `real` is the time since the last frame, in seconds. */
    develop(v, s, w, h, level, real) {
      const { camera, look } = v;
      const u = v.memory;
      const part = [w / s.W, h / s.H];
      const [aw, ah] = [Math.ceil(w / 2), Math.ceil(h / 2)];
      const airPart = [aw / s.air[0].width, ah / s.air[0].height];
      const away = camera.position.distanceTo(v.target);
      const tall = 2 * away * Math.tan((camera.fov * Math.PI) / 360); // height of the scene at the subject
      const lamp = v.key.shadow.map && v.key.castShadow ? v.key.shadow : null;
      const shafts = level > 1 && look.shafts > 0 && lamp;
      const occlude = level > 0 && look.ao > 0;
      const glare = level > 0 && look.glare > 0 ? s.glare : [];

      if (shafts || occlude) {
        const m = shafts ? airs.both : airs[level > 1 ? 'ao' : 'quick'];
        const q = m.uniforms;
        q.depths.value = s.picture.depthTexture;
        q.part.value.set(...part);
        q.unproject.value.copy(camera.projectionMatrixInverse);
        q.pixel.value.set(1 / aw, 1 / ah);
        q.reach.value = tall * 0.085 * look.reach;
        q.scale.value = 0.5 / Math.tan((camera.fov * Math.PI) / 360);
        if (shafts) {
          q.toShadow.value.copy(lamp.matrix);
          q.toWorld.value.copy(camera.matrixWorld);
          q.shadowMap.value = lamp.map.depthTexture || lamp.map.texture;
          q.span.value.set(Math.max(camera.near, away - tall * 1.1), away + tall * 0.9);
          q.dense.value = 1 / (tall * 1.4);
        }
        run(m, s.air[0], aw, ah);
        smooth.uniforms.air.value = s.air[0].texture;
        smooth.uniforms.part.value.set(...airPart);
        smooth.uniforms.pixel.value.set(1 / aw, 1 / ah);
        smooth.uniforms.reach.value = tall * 0.085;
        run(smooth, s.air[1], aw, ah);
      }

      if (glare.length) {
        bright.uniforms.picture.value = s.picture.texture;
        bright.uniforms.part.value.set(...part);
        bright.uniforms.pixel.value.set(1 / w, 1 / h);
        bright.uniforms.knee.value = look.knee;
        run(bright, glare[0], sizeAt(w, 0), sizeAt(h, 0));
        const hop = (material, from, to, k) => {
          const [fw, fh] = [sizeAt(w, from), sizeAt(h, from)];
          material.uniforms.picture.value = glare[from].texture;
          material.uniforms.part.value.set(fw / glare[from].width, fh / glare[from].height);
          material.uniforms.pixel.value.set(1 / fw, 1 / fh);
          material.uniforms.k.value = k;
          run(material, glare[to], sizeAt(w, to), sizeAt(h, to));
        };
        for (let i = 1; i < glare.length; i += 1) hop(spread, i - 1, i, 1);
        renderer.autoClear = false;
        for (let i = glare.length - 1; i > 0; i -= 1) hop(widen, i, i - 1, 1.15);
        renderer.autoClear = true;
      }

      // Motion blur: where was this point one frame ago? True for the camera and for the model turning as a whole.
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(v.root.matrixWorld);
      const moved = level > 0 && look.blur > 0 && u.fresh && real < 0.25 && !u.last.equals(now) && u.w === w && u.h === h;
      const end = finisher([moved ? 'MOTION' : '', shafts || occlude ? 'AIR' : '', glare.length ? 'GLARE' : ''].join(' '));
      const q = end.uniforms;
      if (moved) {
        q.before.value.copy(u.last).multiply(inverse.copy(now).invert());
        q.mid.value = point.copy(v.target).project(camera).z * 0.5 + 0.5;
        q.shutter.value = look.blur * Math.min(1, 0.011 / Math.max(real, 0.004)); // open for 1/90 s
        q.depths.value = s.picture.depthTexture;
      }
      u.last.copy(now);
      Object.assign(u, { fresh: true, w, h });

      const grade = GRADES[v.tone];
      q.picture.value = s.picture.texture;
      q.part.value.set(...part);
      if (shafts || occlude) {
        q.air.value = s.air[1].texture;
        q.airPart.value.set(...airPart);
        q.airPixel.value.set(0.5 / aw, 0.5 / ah);
        q.occlude.value = occlude ? look.ao : 0;
        q.shaft.value = shafts ? look.shafts : 0;
        q.shaftTint.value.copy(v.key.color);
      }
      if (glare.length) {
        q.glare.value = glare[0].texture;
        q.glarePart.value.set(sizeAt(w, 0) / glare[0].width, sizeAt(h, 0) / glare[0].height);
        q.shine.value = look.glare / glare.length;
        q.spill.value = v.tone === 'light' ? 0 : 1; // a bright page would hide it anyway
      }
      q.shadows.value.set(...grade.shadows);
      q.lights.value.set(...grade.lights);
      q.contrast.value = grade.contrast * look.grade;
      q.colour.value = 1 + (grade.colour - 1) * look.grade;
      q.grain.value = grade.grain * look.grade;
      q.seed.value = (v.count % 61) * 1.37;
      renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, w, h);
      renderer.setScissor(0, 0, w, h);
      renderer.setClearColor(0x000000, 0);
      run(end, null, w, h);
    },
  };
}
