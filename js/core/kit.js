// The studio kit: shared materials and parts, so every machine looks like it was photographed in the same room.
// createKit('light' | 'dark') returns everything below. Units are arbitrary; a whole machine is about 4 units tall.
import * as THREE from 'three';
import { RoundedBoxGeometry, mergeGeometries } from 'three';
import * as util from './util.js';

const V = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));
const cache = {};

const METALS = { // colour, metalness, roughness
  gold: [0xffcd80, 1, 0.24],
  goldMatte: [0xf2c27c, 1, 0.44],
  copper: [0xe8986e, 1, 0.28],
  brass: [0xe8cd8c, 1, 0.3],
  steel: [0xc6cad0, 1, 0.26],
  steelBrushed: [0xb4b9c0, 1, 0.46],
  aluminium: [0xe2e5e9, 1, 0.38],
  darkMetal: [0x3b3f46, 0.95, 0.4],
  niobium: [0x8b94a6, 1, 0.24],
  tantalum: [0x7a7f8c, 1, 0.2],
  silicon: [0x39424f, 0.92, 0.1],
  siliconMatte: [0x4a5361, 0.6, 0.42],
  ceramic: [0xf1efe9, 0, 0.55],
  white: [0xf6f6f6, 0, 0.42],
  grey: [0x9a9da3, 0.1, 0.5],
  black: [0x15161a, 0.35, 0.42],
  blackGloss: [0x08090b, 0.1, 0.12],
  rubber: [0x1c1d20, 0, 0.8],
  pcb: [0x123a36, 0.1, 0.5],
};
const CLEAR = { // colour, opacity, roughness
  glass: [0xe6f1ff, 0.16, 0.02],
  sapphire: [0xb9d4ff, 0.42, 0.04],
  oxide: [0x9fc3ff, 0.3, 0.08],
  resist: [0xd8522f, 0.55, 0.2],
};

function material(name) {
  if (cache[name]) return cache[name];
  let m;
  if (METALS[name]) {
    const [color, metalness, roughness] = METALS[name];
    m = new THREE.MeshStandardMaterial({ color, metalness, roughness });
  } else if (CLEAR[name]) {
    const [color, opacity, roughness] = CLEAR[name];
    m = new THREE.MeshPhysicalMaterial({
      color, opacity, roughness, transparent: true, metalness: 0, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide,
    });
  } else throw new Error(`No material called ${name}`);
  m.name = name;
  m.userData.shared = true;
  cache[name] = m;
  return m;
}

function gradientSprite() {
  if (cache.dot) return cache.dot;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.62)');
  r.addColorStop(0.45, 'rgba(255,255,255,.16)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  cache.dot = new THREE.CanvasTexture(c);
  return cache.dot;
}

export function createKit(tone = 'dark') {
  const blending = tone === 'light' ? THREE.NormalBlending : THREE.AdditiveBlending;
  const mat = (m) => (typeof m === 'string' ? material(m) : m);
  const mesh = (geo, m) => {
    const o = new THREE.Mesh(geo, mat(m));
    o.castShadow = true;
    o.receiveShadow = true;
    return o;
  };
  const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
  const group = (...children) => { const g = new THREE.Group(); children.filter(Boolean).forEach((c) => g.add(c)); return g; };

  /** A plain coloured or emissive material of your own. */
  const paint = (color, { metalness = 0, roughness = 0.5, emissive = 0, opacity = 1 } = {}) => new THREE.MeshStandardMaterial({
    color, metalness, roughness, emissive: color, emissiveIntensity: emissive, opacity, transparent: opacity < 1,
  });

  const box = (w, h, d, m, r = 0.02) => mesh(
    r ? new RoundedBoxGeometry(w, h, d, Math.min(3, Math.ceil(r / 0.02)), Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d), m,
  );
  const cylinder = (r, h, m, { top = r, seg = 64, open = false } = {}) => mesh(new THREE.CylinderGeometry(top, r, h, seg, 1, open), m);
  const sphere = (r, m, seg = 32) => mesh(new THREE.SphereGeometry(r, seg, Math.round(seg / 2)), m);
  const torus = (r, tube, m, seg = 96) => { const t = mesh(new THREE.TorusGeometry(r, tube, tube > 0.02 ? 16 : 8, seg), m); t.rotation.x = Math.PI / 2; return t; };

  /** Turned part from a profile [[radius, y], …]. */
  const lathe = (profile, m, seg = 72) => mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);

  /** Flat disc lying in the XZ plane, centred on y = 0. holes: [[x, z, r], …]; inner cuts a central bore. */
  const plate = (r, h, m, { holes = [], inner = 0, bevel = 0.012 } = {}) => {
    const s = new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2);
    [...(inner ? [[0, 0, inner]] : []), ...holes].forEach(([x, z, hr]) => {
      s.holes.push(new THREE.Path().absarc(x, -z, hr, 0, Math.PI * 2, true));
    });
    const g = new THREE.ExtrudeGeometry(s, {
      depth: h - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 40,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -h / 2 + bevel, 0);
    const y = h / 2 + 0.0005;
    const R = r + bevel + 0.001;
    const rim = new THREE.LatheGeometry([[R - 0.03, -y], [R - bevel, -y], [R, -y + bevel], [R, y - bevel], [R - bevel, y], [R - 0.03, y]]
      .map(([a, b]) => new THREE.Vector2(a, b)), 128).toNonIndexed(); // smooth rim over the faceted extrusion
    return mesh(mergeGeometries([g, rim]), m);
  };

  const curve = (points) => new THREE.CatmullRomCurve3(points.map(V), false, 'centripetal');
  const tube = (points, r, m, { seg = 40, sides = 8 } = {}) => mesh(new THREE.TubeGeometry(curve(points), seg, r, sides), m);
  /** Many tubes as one mesh. paths: [[p0, p1, …], …]. */
  const cables = (paths, r, m, { seg = 24, sides = 6 } = {}) => mesh(
    mergeGeometries(paths.map((p) => new THREE.TubeGeometry(curve(p), seg, r, sides))), m,
  );
  /** Straight rod between two points. */
  const rod = (a, b, r, m, sides = 16) => {
    const A = V(a);
    const B = V(b);
    const o = mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), sides), m);
    o.position.copy(A).lerp(B, 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    return o;
  };
  /** One geometry drawn many times. list: [{ p: [x,y,z], r?: [x,y,z], s?: number|[x,y,z], c?: 0xRRGGBB }]. */
  const instances = (geo, m, list) => {
    const o = new THREE.InstancedMesh(geo, mat(m), list.length);
    const d = new THREE.Object3D();
    list.forEach(({ p, r = [0, 0, 0], s = 1, c }, i) => {
      d.position.set(...p);
      d.rotation.set(...r);
      if (Array.isArray(s)) d.scale.set(...s); else d.scale.setScalar(s);
      d.updateMatrix();
      o.setMatrixAt(i, d.matrix);
      if (c !== undefined) o.setColorAt(i, new THREE.Color(c));
    });
    geo.computeBoundingSphere();
    o.castShadow = geo.boundingSphere.radius * Math.max(...list.map(({ s = 1 }) => [s].flat()).flat()) > 0.04; // screws cast none you could see
    o.receiveShadow = true;
    return o;
  };

  /** Texture painted with canvas 2D. draw(ctx, w, h). */
  const texture = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  /**
   * Chip lying flat: substrate w×d, thickness h, with an optional patterned top painted by draw(ctx, w, h) at `res`
   * pixels per unit. The pattern is metallic; transparent pixels show the substrate.
   */
  const chip = (w, d, h, { substrate = 'silicon', draw = null, res = 512, metalness = 0.9, roughness = 0.25 } = {}) => {
    const g = group(box(w, h, d, substrate, 0.01));
    if (draw) {
      const top = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.985, d * 0.985), new THREE.MeshStandardMaterial({
        map: texture(Math.round(w * res), Math.round(d * res), draw), transparent: true, metalness, roughness,
      }));
      top.rotation.x = -Math.PI / 2;
      top.position.y = h / 2 + 0.002;
      top.receiveShadow = true;
      g.add(top);
      g.userData.top = top;
    }
    return g;
  };

  /** Soft light spot that always faces the camera. o.material.opacity sets its brightness. */
  const glow = (color, size = 1, opacity = 1) => {
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: gradientSprite(), color, opacity, blending, depthWrite: false, transparent: true }));
    o.scale.setScalar(size);
    o.material.map.userData = { shared: true };
    return o;
  };

  /** Laser or microwave beam with soft edges. Returns a mesh with .set(a, b) and .intensity(k), k from 0 to about 1.5. */
  const beam = (a, b, { color = 0xff3b30, r = 0.03, k = 1 } = {}) => {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
    const o = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(color) }, k: { value: k } },
      vertexShader: 'varying vec3 n;varying vec3 e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform vec3 c;uniform float k;varying vec3 n;varying vec3 e;void main(){float f=abs(dot(normalize(n),normalize(e)));float s=pow(f,2.2);gl_FragColor=vec4(mix(c,vec3(1.),pow(f,9.)*.65),s*k);\n#include <colorspace_fragment>\n}',
      transparent: true, depthWrite: false, blending, side: THREE.FrontSide,
    }));
    o.set = (p, q) => {
      const A = V(p);
      const B = V(q);
      o.scale.set(r, Math.max(1e-4, A.distanceTo(B)), r);
      o.position.copy(A).lerp(B, 0.5);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
      return o;
    };
    o.intensity = (x) => { o.material.uniforms.k.value = x; o.visible = x > 0.004; return o; };
    return o.set(a, b).intensity(k);
  };

  /** Soft round shadow on the floor, for objects that stand on something. */
  const floorShadow = (r = 2, opacity = tone === 'light' ? 0.28 : 0.6) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({
      map: gradientSprite(), color: 0x000000, opacity, transparent: true, depthWrite: false,
    }));
    o.material.map.userData = { shared: true };
    o.rotation.x = -Math.PI / 2;
    return o;
  };

  /**
   * The golden chandelier: the inside of a dilution refrigerator. Hangs from y = +2.2 down to the mixing chamber.
   * stages: [{ id, y, r }] top to bottom. Returns { object, stages: { id: group }, payload } where payload is an empty
   * group at the bottom of the coldest plate for your processor. Each stage group owns its plate and everything
   * hanging from it, so stages can be exploded apart along y.
   */
  const fridge = ({
    stages = [
      { id: '50k', y: 2.2, r: 1.36 }, { id: '4k', y: 1.36, r: 1.18 }, { id: 'still', y: 0.6, r: 0.98 },
      { id: 'cold', y: -0.04, r: 0.82 }, { id: 'mxc', y: -0.66, r: 0.7 },
    ],
    lines = 28, plateMetal = 'gold', rodMetal = 'steel', lineMetal = 'copper', coil = true, seed = 4,
  } = {}) => {
    const rand = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(seed * 7919);
    const out = { object: new THREE.Group(), stages: {}, payload: new THREE.Group() };
    stages.forEach((st, i) => {
      const g = at(new THREE.Group(), 0, st.y, 0);
      out.stages[st.id] = g;
      out.object.add(g);
      const holes = Array.from({ length: 10 }, (_, k) => {
        const a = (k / 10) * Math.PI * 2 + 0.31;
        return [Math.cos(a) * st.r * 0.7, Math.sin(a) * st.r * 0.7, st.r * (k % 2 ? 0.06 : 0.1)];
      });
      g.add(plate(st.r, 0.07, plateMetal, { holes }), at(torus(st.r * 0.985, 0.016, plateMetal), 0, -0.05, 0));
      g.add(instances(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 6), 'steel', Array.from({ length: 24 }, (_, k) => {
        const a = (k / 24) * Math.PI * 2;
        return { p: [Math.cos(a) * st.r * 0.92, 0.05, Math.sin(a) * st.r * 0.92] };
      })));
      const next = stages[i + 1];
      if (!next) { out.payload.position.y = -0.05; g.add(out.payload); return; }
      const drop = st.y - next.y;
      const rr = next.r * 0.86;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.9 + i * 0.25;
        const [x, z] = [Math.cos(a) * rr, Math.sin(a) * rr];
        g.add(rod([x, -0.03, z], [x, -drop + 0.03, z], 0.028, rodMetal));
      }
      const paths = [];
      const blocks = [];
      for (let k = 0; k < lines; k++) {
        const a = (k / lines) * Math.PI * 2 + i * 0.1;
        const [r0, r1] = [next.r * 0.66, next.r * 0.6];
        const sway = 0.07 + rand() * 0.05;
        const p = (r, y, da = 0) => [Math.cos(a + da) * r, y, Math.sin(a + da) * r];
        paths.push([p(r0, 0), p(r0, -drop * 0.22), p(r0 + sway, -drop * 0.42, 0.09), p(r0 + sway, -drop * 0.58, -0.05), p(r1, -drop * 0.8), p(r1, -drop)]);
        blocks.push({ p: p(r1, -drop + 0.13), r: [0, -a, 0] });
      }
      g.add(cables(paths, 0.0115, lineMetal));
      g.add(instances(new THREE.BoxGeometry(0.05, 0.12, 0.05), i % 2 ? 'gold' : 'steel', blocks));
    });
    if (coil && stages.length > 3) { // continuous heat exchanger between the still and the cold plate
      const a = stages[stages.length - 3];
      const b = stages[stages.length - 2];
      const h = a.y - b.y - 0.16;
      const pts = Array.from({ length: 180 }, (_, k) => {
        const th = (k / 180) * Math.PI * 2 * 7;
        return [Math.cos(th) * 0.24, -0.08 - (k / 180) * h, Math.sin(th) * 0.24];
      });
      out.stages[a.id].add(tube(pts, 0.024, 'steel', { seg: 420 }));
      out.stages[a.id].add(at(cylinder(0.2, 0.2, plateMetal), 0, 0.14, 0));
    }
    const m = stages[stages.length - 1];
    out.stages[m.id].add(at(lathe([[0, 0], [0.2, 0], [0.2, 0.22], [0.13, 0.27], [0, 0.27]], plateMetal), 0, 0.035, 0));
    return out;
  };

  /** Microscope objective pointing along −y, tip at the origin. */
  const objective = (s = 1, m = 'black') => {
    const g = group(
      lathe([[0, 0], [0.13, 0], [0.24, 0.2], [0.3, 0.24], [0.3, 0.72], [0.26, 0.76], [0.26, 0.95], [0, 0.95]], m),
      at(torus(0.3, 0.012, 'brass'), 0, 0.42, 0), at(cylinder(0.12, 0.012, 'glass'), 0, -0.004, 0),
    );
    g.scale.setScalar(s);
    return g;
  };

  /** Lens standing in a ring mount; its axis is z. */
  const lens = (r = 0.3) => {
    const glassPart = lathe([[0, -0.07], [r * 0.6, -0.045], [r, 0], [r * 0.6, 0.045], [0, 0.07]], 'glass');
    glassPart.rotation.x = Math.PI / 2;
    const ring = mesh(new THREE.TorusGeometry(r * 1.06, 0.035, 12, 64), 'black');
    return group(glassPart, ring, rod([0, -r * 1.06, 0], [0, -r * 1.06 - 0.5, 0], 0.035, 'steel'), at(cylinder(0.12, 0.05, 'black'), 0, -r * 1.06 - 0.5, 0));
  };

  /** Mirror at 45° in a kinematic mount. */
  const mirror = (r = 0.2) => {
    const head = group(box(r * 2.4, r * 2.4, 0.07, 'black', 0.02), at(mesh(new THREE.CylinderGeometry(r, r, 0.05, 48).rotateX(Math.PI / 2), 'steel'), 0, 0, 0.05));
    head.rotation.y = Math.PI / 4;
    return group(head, rod([0, -r * 1.2, 0], [0, -r * 1.2 - 0.4, 0], 0.035, 'steel'), at(cylinder(0.1, 0.05, 'black'), 0, -r * 1.2 - 0.4, 0));
  };

  /** Optical table top with its grid of tapped holes; the surface is y = 0. */
  const opticalTable = (w, d, m = 'steelBrushed') => {
    const list = [];
    for (let x = -w / 2 + 0.15; x < w / 2; x += 0.2) for (let z = -d / 2 + 0.15; z < d / 2; z += 0.2) list.push({ p: [x, 0.001, z] });
    const dots = instances(new THREE.CircleGeometry(0.022, 10).rotateX(-Math.PI / 2), 'black', list);
    dots.castShadow = false;
    return group(at(box(w, 0.24, d, m, 0.03), 0, -0.12, 0), dots);
  };

  /** Rectangular glass vacuum cell. */
  const glassCell = (w, h, d) => {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: 0xdfeaff, transparent: true, opacity: 0.55 }));
    const body = box(w, h, d, 'glass', 0);
    body.castShadow = false;
    return group(body, edges);
  };

  /** Equipment rack or cabinet standing on y = 0. */
  const cabinet = (w, h, d, { m = 'black', panels = 5, lights = 0x8fb8ff } = {}) => {
    const g = group(at(box(w, h, d, m, 0.03), 0, h / 2, 0));
    for (let i = 0; i < panels; i++) {
      const y = h * 0.08 + ((i + 0.5) / panels) * h * 0.86;
      g.add(at(box(w * 0.86, (h * 0.86) / panels - 0.03, 0.02, 'darkMetal', 0.008), 0, y, d / 2 + 0.006));
      if (lights) g.add(at(box(0.05, 0.012, 0.01, paint(lights, { emissive: 2 }), 0), w * 0.34, y, d / 2 + 0.02));
    }
    return g;
  };

  /**
   * Bloch sphere of radius 1. set({ x, y, z }) uses quantum axes (z up). An arrow shorter than the sphere means the
   * qubit is mixed or entangled.
   */
  const blochSphere = ({ color = 0x5b8cff } = {}) => {
    const line = (pts, opacity = 0.5) => new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts.map(V)),
      new THREE.LineBasicMaterial({ color: tone === 'light' ? 0x30343c : 0xdfe6f5, transparent: true, opacity }),
    );
    const ring = (f, o) => line(Array.from({ length: 97 }, (_, i) => f((i / 96) * Math.PI * 2)), o);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshPhysicalMaterial({
      color: tone === 'light' ? 0xffffff : 0xaecbff, transparent: true, opacity: tone === 'light' ? 0.22 : 0.09, roughness: 0.1, depthWrite: false,
    }));
    const shaft = mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 16).translate(0, 0.5, 0), paint(color, { emissive: 0.5 }));
    const tip = mesh(new THREE.ConeGeometry(0.075, 0.2, 24).translate(0, -0.1, 0), paint(color, { emissive: 0.5 }));
    const spot = glow(color, 0.5, 0.8);
    const arrow = group(shaft, tip, spot);
    const object = group(
      shell, ring((a) => [Math.cos(a), 0, Math.sin(a)], 0.45), ring((a) => [Math.cos(a), Math.sin(a), 0], 0.18),
      ring((a) => [0, Math.cos(a), Math.sin(a)], 0.18), line([[0, -1.12, 0], [0, 1.12, 0]], 0.35), arrow,
    );
    const up = new THREE.Vector3(0, 1, 0);
    return {
      object,
      arrow,
      set({ x, y, z }) {
        const d = new THREE.Vector3(x, z, -y); // quantum (x, y, z) → scene (x, z, −y), right-handed
        const len = d.length();
        arrow.visible = len > 0.02;
        if (!arrow.visible) return;
        arrow.quaternion.setFromUnitVectors(up, d.normalize());
        shaft.scale.y = Math.max(0.01, len - 0.18);
        tip.position.y = len;
        spot.position.y = len;
      },
    };
  };

  return {
    THREE, tone, mat, mesh, at, group, paint, box, cylinder, sphere, torus, lathe, plate, curve, tube, cables, rod, instances,
    texture, chip, glow, beam, floorShadow, fridge, objective, lens, mirror, opticalTable, glassCell, cabinet, blochSphere,
    mergeGeometries, vec: V, ...util,
  };
}
