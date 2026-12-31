// Dust in the air of the studio: specks that drift, twinkle as they turn, and light up only where the key light
// reaches them. Decoration for scenes that stand in a room, never for a vacuum chamber or a picture of data.
import * as THREE from 'three';

/** Adds dust around the subject of a view, which needs shadows. view.look.dust sets how bright it is, at any time. */
export function addDust(view, count = 420) {
  const place = new Float32Array(count * 3);
  const kind = new Float32Array(count * 2);
  let seed = 12345;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i += 1) {
    place.set([rand(), rand(), rand()], i * 3);
    kind.set([rand(), rand() ** 3], i * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3));
  geometry.setAttribute('kind', new THREE.BufferAttribute(kind, 2));
  const uniforms = {
    t: { value: 0 }, middle: { value: new THREE.Vector3() }, span: { value: 1 }, px: { value: 1 }, k: { value: 0 },
    map: { value: null }, toShadow: { value: new THREE.Matrix4() }, tint: { value: view.key.color },
  };
  const dust = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec2 kind;uniform float t;uniform vec3 middle;uniform float span;uniform float px;uniform float k;uniform sampler2D map;uniform mat4 toShadow;varying float glow;varying float blur;
      void main(){
        vec3 slow=vec3(sin(t*.11+kind.x*40.),t*.35*(kind.x-.65),cos(t*.09+kind.x*70.))*.05;
        vec3 p=middle+(fract(position+slow)-.5)*span*vec3(2.1,1.5,1.7);
        vec3 s=(toShadow*vec4(p,1.)).xyz;float lit=s.z>=1.?1.:step(s.z-.002,texture2D(map,s.xy).r);
        vec4 m=viewMatrix*vec4(p,1.);float away=-m.z/length((viewMatrix*vec4(middle,1.)).xyz);
        blur=clamp(abs(away-1.)*2.6,0.,1.);
        float wide=px*(.0028+.004*kind.y+.02*blur*blur);
        float edge=smoothstep(.5,.3,abs(fract(position.y+slow.y)-.5));
        glow=k*lit*edge*(.35+.65*pow(.5+.5*sin(t*(.6+kind.x)+kind.x*90.),3.))*(.25+.75*kind.y)*mix(1.,.09,blur);
        gl_PointSize=clamp(wide,1.4,64.);gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: `uniform vec3 tint;varying float glow;varying float blur;
      void main(){float d=length(gl_PointCoord-.5)*2.;float a=mix(exp(-d*d*4.),smoothstep(1.,.82,d)*(.75+.25*d),blur);if(d>1.)discard;gl_FragColor=vec4(tint*a*glow,a*glow);}`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  }));
  dust.frustumCulled = false;
  dust.userData.unmirrored = true;
  dust.onBeforeRender = (renderer, scene, camera) => {
    const { shadow } = view.key;
    uniforms.t.value = view.t + 60;
    uniforms.middle.value.copy(view.target);
    uniforms.span.value = 2 * camera.position.distanceTo(view.target) * Math.tan((camera.fov * Math.PI) / 360);
    uniforms.px.value = view.canvas.height;
    uniforms.k.value = view.look.dust;
    if (shadow.map) { uniforms.map.value = shadow.map.depthTexture || shadow.map.texture; uniforms.toShadow.value.copy(shadow.matrix); }
  };
  view.scene.add(dust);
}
