// QuEra Aquila: a long black enclosure pricked with dots, and inside it one optical table that builds a processor out of
// light and rubidium. Pasqal's model borrows the exported helpers. The layout follows figure 1.2 of QuEra's Aquila whitepaper; the glass cell and the atoms are
// enlarged so they can be seen. Beam colours are the whitepaper's too, since most of this light is infrared.
import { loadLogo, stamp } from '../../core/logos.js';

const LOGO = await loadLogo('quera-white');
const BEAM = 0.62; // height of the light above the table
const CORE = [1.15, 0.27, 0.25]; // where the atoms sit inside the enclosure
const TRAP = 0xff5cb0;
const MOVER = 0xffc24d;
const COOL = 0xff3a2e;
const BLUE = 0x4f8dff;
const DEEP = 0xd3203c;
const GLOWS = 0xff8a3c;
const ATOM = [0.56, 0.46, 1];

export const seeded = (seed) => { let s = seed * 7919; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

/** Merge every still mesh under g into one mesh per material, so a crowded bench costs a handful of draw calls. */
export function fuse(kit, g) {
  const { THREE } = kit;
  g.updateMatrixWorld(true);
  const inverse = g.matrixWorld.clone().invert();
  const bins = new Map();
  const keep = [];
  g.traverse((o) => {
    if (o === g || o.isGroup) return;
    if (!o.isMesh || o.isInstancedMesh || o.material.map || o.userData.live) { keep.push(o); return; }
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    Object.keys(geo.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k); });
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    if (!bins.has(o.material)) bins.set(o.material, []);
    bins.get(o.material).push(geo);
  });
  const out = new THREE.Group();
  keep.forEach((o) => {
    const m = new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
    o.removeFromParent();
    m.decompose(o.position, o.quaternion, o.scale);
    out.add(o);
  });
  bins.forEach((geos, m) => {
    const o = kit.mesh(kit.mergeGeometries(geos), m);
    if (m.transparent) o.castShadow = false;
    out.add(o);
  });
  return out;
}

/** Several soft-edged beams of one colour as a single mesh. segs: [from, to, radius, radius at the far end]. */
export function light(kit, segs, color, k = 1) {
  const { THREE } = kit;
  const { material } = kit.beam([0, 0, 0], [0, 1, 0], { color, k });
  const up = new THREE.Vector3(0, 1, 0);
  const geos = segs.map(([a, b, r = 0.02, far = r]) => {
    const A = kit.vec(a);
    const B = kit.vec(b);
    const g = new THREE.CylinderGeometry(far, r, A.distanceTo(B), 20, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, B.clone().sub(A).normalize()));
    return g.translate(...A.lerp(B, 0.5).toArray());
  });
  const o = new THREE.Mesh(kit.mergeGeometries(geos), material);
  o.userData.live = true;
  o.intensity = (x) => { material.uniforms.k.value = x; o.visible = x > 0.004; return o; };
  return o.intensity(k);
}

/** Glowing atoms, each one a soft disc that faces the camera. set(i, x, y, z, size, r, g, b); darker colour = dimmer. */
export function atomCloud(kit, n) {
  const { THREE } = kit;
  const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: `varying vec2 q;varying vec3 c;
      void main(){q=position.xy*2.;c=instanceColor;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      p.xy+=position.xy*length(instanceMatrix[0].xyz)*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec2 q;varying vec3 c;
      void main(){float r=length(q);float core=smoothstep(.3,.16,r);float halo=pow(max(0.,1.-r),3.);
      float m=max(c.r,max(c.g,c.b));gl_FragColor=vec4(mix(c/max(m,.001),vec3(1.),core*.42),min(1.,(core+halo*.75)*m));
      #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), n);
  o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  o.frustumCulled = false;
  o.userData.live = true;
  const m = o.instanceMatrix.array;
  const c = o.instanceColor.array;
  o.set = (i, x, y, z, size, r, g, b) => {
    const k = i * 16;
    m[k] = size; m[k + 5] = size; m[k + 10] = size; m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1;
    c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b;
  };
  o.done = () => { o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; };
  return o;
}

/** The hologram on the light modulator: the summed phase of one tilted wave per trap, exactly as such masks are made. */
export function phaseMask(kit, traps = 26, seed = 5) {
  const rand = seeded(seed);
  const waves = Array.from({ length: traps }, () => [(rand() - 0.5) * 34, (rand() - 0.5) * 34, rand() * 6.283]);
  return kit.texture(192, 144, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let re = 0;
        let im = 0;
        waves.forEach(([a, b, f]) => { const q = (a * x) / w + (b * y) / w + f; re += Math.cos(q); im += Math.sin(q); });
        const v = (Math.atan2(im, re) / 6.283 + 0.5) * 255;
        const i = (y * w + x) * 4;
        img.data[i] = 40 + v * 0.75; img.data[i + 1] = 24 + v * 0.68; img.data[i + 2] = 78 + v * 0.69; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}

/** Bench hardware on posts. Positions are [x, z] at beam height, with the atoms at the origin. */
export function hardware(kit, height = BEAM) {
  const { group, at, box, cylinder, rod, lathe, mesh, THREE } = kit;
  const stand = (drop) => group(rod([0, -drop, 0], [0, -height, 0], 0.024, 'steel', 12), at(cylinder(0.062, 0.03, 'black', { seg: 24 }), 0, -height + 0.015, 0));
  const place = (o, [x, z], turn = 0) => { o.position.set(x, 0, z); o.rotation.y = turn; return o; };
  const redRing = kit.paint(0xb3202b, { metalness: 0.7, roughness: 0.35 });
  return {
    lens(p, turn, r = 0.1, red = false) {
      const g = lathe([[0, -0.03], [r * 0.6, -0.02], [r, 0], [r * 0.6, 0.02], [0, 0.03]], 'glass', 32);
      g.rotation.x = Math.PI / 2;
      const ring = mesh(new THREE.TorusGeometry(r * 1.1, 0.024, 10, 36), red ? redRing : 'black');
      return place(group(g, ring, stand(r * 1.1)), p, turn);
    },
    /** Mirror that sends light arriving along `from` out along `to` (both [x, z] directions). */
    mirror(p, from, to, r = 0.095) {
      const n = [to[0] - from[0], to[1] - from[1]];
      const face = at(mesh(new THREE.CylinderGeometry(r, r, 0.03, 36).rotateX(Math.PI / 2), 'steel'), 0, 0, 0.016);
      const back = at(box(r * 2.3, r * 2.3, 0.035, 'black', 0.012), 0, 0, -0.018);
      const knobs = [[0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]].map(([x, y]) => at(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 12).rotateX(Math.PI / 2), 'brass'), x * r, y * r, -0.055));
      return place(group(face, back, ...knobs, stand(r)), p, Math.atan2(n[0], n[1]));
    },
    /** Fibre collimator shining along its local +z. */
    collimator(p, turn) {
      const barrel = lathe([[0, 0], [0.05, 0], [0.05, 0.13], [0.036, 0.14], [0.036, 0.2], [0.014, 0.22], [0.009, 0.3], [0, 0.3]], 'steel', 28);
      barrel.rotation.x = -Math.PI / 2;
      const holder = at(box(0.13, 0.13, 0.05, 'black', 0.015), 0, 0, -0.08);
      return place(group(barrel, holder, stand(0.05)), p, turn);
    },
    /** Camera looking along its local −z. */
    camera(p, turn) {
      const body = at(box(0.3, 0.32, 0.38, 'darkMetal', 0.025), 0, 0, 0.26);
      const fins = Array.from({ length: 7 }, (_, i) => at(box(0.32, 0.012, 0.3, 'black', 0), 0, -0.12 + i * 0.04, 0.27));
      const nose = at(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 36).rotateX(Math.PI / 2), 'black'), 0, 0, 0.02);
      const eye = at(mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.01, 36).rotateX(Math.PI / 2), 'sapphire'), 0, 0, -0.042);
      return place(group(body, ...fins, nose, eye, at(stand(0.16), 0, 0, 0.12), at(stand(0.16), 0, 0, 0.38)), p, turn);
    },
    block([x, z], [w, h, d], m, turn = 0, r = 0.015) {
      const o = box(w, h, d, m, r);
      o.position.set(x, -height + h / 2, z);
      o.rotation.y = turn;
      return o;
    },
    stand,
    place,
  };
}

/** Glass cell on its steel vacuum base, between a pair of copper coils. The atoms are at the origin. */
function vacuumCell(kit) {
  const { group, at, box, cylinder, lathe, rod, torus, THREE } = kit;
  const glass = kit.glassCell(0.34, 0.62, 0.34);
  const still = new THREE.Group();
  const steel = new THREE.Group();
  const coil = (z) => {
    const g = at(new THREE.Group(), 0, 0, z);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        const ring = kit.mesh(new THREE.TorusGeometry(0.315 + i * 0.022, 0.0115, 8, 72), 'copper');
        ring.position.z = (j - 1) * 0.022;
        g.add(ring);
      }
    }
    [0.297, 0.402].forEach((r) => {
      [-1, 1].forEach((s) => { const f = kit.mesh(new THREE.TorusGeometry(r, 0.008, 8, 72), 'black'); f.position.z = s * 0.036; g.add(f); });
    });
    return g;
  };
  still.add(coil(0.3), coil(-0.3));
  for (let k = 0; k < 4; k++) { // corner bars tie the coils together and carry the cooling light
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const [x, y] = [Math.cos(a) * 0.45, Math.sin(a) * 0.45];
    still.add(rod([x, y, -0.36], [x, y, 0.36], 0.016, 'steel', 12));
    const b = lathe([[0, 0], [0.034, 0], [0.034, 0.1], [0.02, 0.12], [0, 0.12]], 'black', 24);
    b.position.set(Math.cos(a) * 0.37, Math.sin(a) * 0.37, 0);
    b.rotation.z = a - Math.PI / 2;
    still.add(b, at(box(0.07, 0.07, 0.07, 'steelBrushed', 0.01), x, y, 0));
  }
  steel.add(
    at(box(0.4, 0.05, 0.4, 'steel', 0.012), 0, -0.335, 0), at(cylinder(0.13, 0.12, 'steel'), 0, -0.41, 0),
    at(cylinder(0.24, 0.05, 'steel'), 0, -0.485, 0), at(cylinder(0.24, 0.05, 'steelBrushed'), 0, -0.54, 0), at(cylinder(0.17, 0.08, 'steel'), 0, -0.6, 0),
    at(torus(0.241, 0.006, 'copper'), 0, -0.512, 0),
    rod([0.18, -0.6, -0.1], [0.5, -0.46, -0.42], 0.055, 'steel'), at(box(0.34, 0.36, 0.26, 'steelBrushed', 0.03), 0.62, -0.42, -0.52),
    at(box(0.36, 0.05, 0.28, 'black', 0.01), 0.62, -0.22, -0.52),
    kit.instances(new THREE.CylinderGeometry(0.013, 0.013, 0.13, 6), 'steelBrushed', Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * Math.PI * 2;
      return { p: [Math.cos(a) * 0.21, -0.512, Math.sin(a) * 0.21] };
    })),
  );
  const coils = fuse(kit, still);
  const base = fuse(kit, steel);
  return { object: group(glass, coils, base), glass, coils, base };
}

const coolingSegs = (r = 0.37) => [0, 1, 2, 3].map((k) => {
  const a = Math.PI / 4 + (k * Math.PI) / 2;
  return [[Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(a) * 0.006, Math.sin(a) * 0.006, 0], 0.024, 0.024];
});

/* Layouts for 256 atoms, about 0.26 units wide. */
const nearest = (points, n) => points.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2).slice(0, n);
const inRows = (points) => points.sort((a, b) => Math.round((b[1] - a[1]) * 400) || a[0] - b[0]);
function layouts() {
  const square = [];
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) square.push([(i - 7.5) * 0.0172, (7.5 - j) * 0.0172]);
  const kagome = [];
  const a = 0.0165;
  for (let u = -24; u < 24; u++) {
    for (let v = -24; v < 24; v++) if (!(u % 2 && v % 2)) kagome.push([(u + v / 2) * a, v * a * 0.866]);
  }
  const rings = [];
  [8, 16, 24, 32, 40, 48, 88].forEach((n, k) => {
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      const r = k < 6 ? 0.02 * (k + 1) : 0.146;
      rings.push([Math.cos(th) * r, Math.sin(th) * r]);
    }
  });
  const zones = []; // storage in dense rows on top, pairs waiting in the entangling zone below
  for (let j = 0; j < 9; j++) for (let i = 0; i < 24; i++) zones.push([(i - 11.5) * 0.0128, 0.128 - j * 0.0128]);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 10; i++) for (let k = 0; k < 2; k++) zones.push([(i - 4.5) * 0.031 + (k - 0.5) * 0.0112, -0.062 - j * 0.04]);
  return { square: inRows(square), kagome: inRows(nearest(kagome, 256)), rings: inRows(rings), zones };
}

/** The glowing register. draw(t, zones) with zones 0 → 1 blending from free patterns to the zoned layout. */
function register(kit) {
  const L = layouts();
  const order = [L.square, L.kagome, L.rings];
  const cloud = atomCloud(kit, 256);
  const g = kit.group(cloud);
  const panel = (y, h, color) => {
    const o = new kit.THREE.Mesh(new kit.THREE.PlaneGeometry(0.35, h), new kit.THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
    o.position.set(0, y, -0.004);
    g.add(o);
    return o;
  };
  const store = panel(0.077, 0.125, 0xb9afff);
  const gate = panel(-0.082, 0.085, BLUE);
  const { ramp, lerp } = kit;
  g.userData.draw = (t, zoneMix) => {
    const cycle = Math.max(0, t) / 6; // the first frame can arrive with t a hair below zero
    const from = order[Math.floor(cycle) % 3];
    const to = order[(Math.floor(cycle) + 1) % 3];
    const f = cycle % 1;
    const trip = (Math.max(0, t) / 7) % 1; // one round trip from storage to the gates and back
    const away = ramp(trip, 0.1, 0.35) - ramp(trip, 0.7, 0.95);
    const pulse = ramp(trip, 0.42, 0.48) - ramp(trip, 0.56, 0.62);
    for (let i = 0; i < 256; i++) {
      const row = i / 256;
      const k = ramp(f, 0.62 + row * 0.2, 0.76 + row * 0.2);
      let x = lerp(from[i][0], to[i][0], k);
      let y = lerp(from[i][1], to[i][1], k);
      const z = L.zones[i];
      const mover = i >= 192 && i < 212; // the last storage row travels as a group
      const goal = mover ? L.zones[216 + (i - 192) * 2] : z;
      x = lerp(x, mover ? lerp(z[0], goal[0], away) : z[0], zoneMix);
      y = lerp(y, mover ? lerp(z[1], goal[1] + 0.011, away) : z[1], zoneMix);
      const hot = zoneMix * pulse * (mover || (i >= 216 && i % 2 === 0) ? 1 : 0);
      const lit = 0.9 + Math.sin(t * 2.1 + i * 1.7) * 0.1;
      cloud.set(i, x, y, 0, 0.027 * (1 + hot * 0.6), lerp(ATOM[0], 0.45, hot) * lit, lerp(ATOM[1], 0.7, hot) * lit, lit);
    }
    cloud.done();
    store.material.opacity = zoneMix * 0.1;
    gate.material.opacity = zoneMix * (0.13 + pulse * 0.3);
  };
  return g;
}

/** Cones of trap light from the objective to a few of the sites. */
const cones = (kit, points, z0, r, k, color = TRAP) => light(kit, points.map(([x, y]) => [[0, 0, z0], [x, y, 0], r, 0.001]), color, k);

export function buildMachine(kit) {
  const { THREE, group, at, box, cylinder, rod, paint } = kit;
  const hw = hardware(kit);
  const [cx, cy, cz] = CORE;

  /* Enclosure: 5.2 long, 4 tall, 2.3 deep */
  const profile = paint(0x6d7277, { metalness: 0.9, roughness: 0.34 });
  const groove = paint(0x1b1d22, { metalness: 0.6, roughness: 0.5 });
  const bar = (w, h, d, x, y, z) => {
    const long = Math.max(w, h, d);
    const slot = (sx, sy, sz, dx, dy, dz) => at(box(sx, sy, sz, groove, 0), x + dx, y + dy, z + dz);
    const out = [at(box(w, h, d, profile, 0.02), x, y, z)];
    const cut = 0.012;
    if (long === w) out.push(slot(w * 0.98, 0.026, cut, 0, h * 0.2, (d / 2) * Math.sign(z)), slot(w * 0.98, 0.026, cut, 0, -h * 0.2, (d / 2) * Math.sign(z)));
    if (long === h) out.push(slot(0.026, h * 0.98, cut, w * 0.2, 0, (d / 2) * Math.sign(z)), slot(0.026, h * 0.98, cut, -w * 0.2, 0, (d / 2) * Math.sign(z)), slot(cut, h * 0.98, 0.026, (w / 2) * Math.sign(x), 0, 0));
    if (long === d) out.push(slot(cut, 0.026, d * 0.98, (w / 2) * Math.sign(x), 0, 0));
    return group(...out);
  };
  const frame = fuse(kit, group(
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => bar(0.2, 4, 0.2, sx * 2.5, 0, sz * 1.05))),
    ...[-1, 1].flatMap((sy) => [-1, 1].map((sz) => bar(4.8, 0.2, 0.2, 0, sy * 1.9, sz * 1.05))),
    ...[-1, 1].flatMap((sy) => [-1, 1].map((sx) => bar(0.2, 0.2, 1.9, sx * 2.5, sy * 1.9, 0))),
    ...[-1, 1].map((sx) => at(box(0.05, 3.6, 1.9, 'blackGloss', 0.01), sx * 2.5, 0, 0)),
    at(box(4.8, 3.6, 0.04, 'black', 0.01), 0, 0, -1.08), at(box(4.8, 0.06, 1.9, 'black', 0.01), 0, -1.9, 0),
    at(box(0.06, 0.1, 1.9, profile, 0.01), 2.54, -0.32, 0),
  ));
  const roof = fuse(kit, group(
    at(box(4.8, 0.05, 1.9, 'black', 0.01), 0, 1.96, 0), at(box(1.7, 0.34, 1.5, 'darkMetal', 0.03), 1.1, 2.17, -0.1),
    at(box(1.2, 0.24, 1.2, 'darkMetal', 0.03), -1.35, 2.12, -0.1),
    ...Array.from({ length: 9 }, (_, i) => at(box(1.4, 0.012, 0.02, 'black', 0), 1.1, 2.06 + i * 0.03, 0.655)),
  ));

  const [dl, dw, dh] = [-2.4, 3.4, 3.6];
  const dots = kit.texture(1564, 1656, (g, w, h) => {
    g.fillStyle = '#050609';
    g.fillRect(0, 0, w, h);
    const word = document.createElement('canvas');
    word.width = w;
    word.height = h;
    const o = word.getContext('2d', { willReadFrequently: true });
    stamp(o, LOGO, w * 0.05, h * 0.42, w * 0.82);
    const ink = o.getImageData(0, 0, w, h).data;
    const rand = seeded(11);
    const gap = 9.2;
    for (let y = 8; y < h - 6; y += gap) {
      for (let x = 8; x < w - 6; x += gap) {
        const inWord = ink[(Math.round(y) * w + Math.round(x)) * 4 + 3] > 100;
        const v = y / h;
        const edge = Math.max(kit.ramp(0.36 - v, 0, 0.36), kit.ramp(v - 0.74, 0, 0.26), kit.ramp(x / w - 0.8, 0, 0.3) * 0.5, kit.ramp(0.09 - x / w, 0, 0.09) * 0.6);
        if (rand() < (inWord ? 0.86 : edge * 0.4)) {
          g.fillStyle = `rgba(196,206,240,${0.45 + rand() * 0.55})`;
          g.beginPath();
          g.arc(x, y, 2.9, 0, 7);
          g.fill();
        }
      }
    }
  });
  const leaves = [[0, 0.3], [0.3, 0.6], [0.6, 1]].map(([a, b]) => {
    const g = new THREE.PlaneGeometry((b - a) * dw - 0.03, dh - 0.02);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, a + uv.getX(i) * (b - a));
    return g.translate(dl + ((a + b) / 2) * dw, 0, 0.032);
  });
  const doorFace = new THREE.Mesh(kit.mergeGeometries(leaves), new THREE.MeshStandardMaterial({
    map: dots, emissiveMap: dots, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.28, metalness: 0.3,
  }));
  const doors = at(group(doorFace, fuse(kit, group(
    ...[[0, 0.3], [0.3, 0.6], [0.6, 1]].map(([a, b]) => at(box((b - a) * dw - 0.015, dh, 0.06, 'blackGloss', 0.008), dl + ((a + b) / 2) * dw, 0, 0)),
    ...[0.03, 0.33, 0.63].map((a) => kit.tube([[dl + a * dw, 0.22, 0.03], [dl + a * dw, 0.22, 0.11], [dl + a * dw, -0.1, 0.11], [dl + a * dw, -0.1, 0.03]], 0.018, 'steel', { seg: 30, sides: 10 })),
  ))), 0, 0, 1.07);

  /* Bench. From here on the atoms are at the origin. */
  const violet = paint(0x5b3df0, { emissive: 0.35, roughness: 0.4 });
  const blueBox = paint(0x23379a, { metalness: 0.4, roughness: 0.4 });
  const rand = seeded(3);
  const fibre = (x, z, y = 0, from = x + (rand() - 0.5) * 0.7) => [[from, 1.32, -0.75], [from + 0.05, 0.95, -0.66], [x + 0.06, 0.62, z - 0.05], [x, y + 0.24, z], [x, y, z]];
  const things = group(
    at(box(4.7, 0.26, 1.9, 'steelBrushed', 0.03), -cx, -BEAM - 0.13, -cz),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => at(kit.lathe([[0, 0], [0.24, 0], [0.24, 0.1], [0.19, 0.13], [0.19, 1.1], [0.22, 1.12], [0.22, 1.24], [0, 1.24]], 'black', 40), -cx + sx * 1.9, -2.12, -cz + sz * 0.55))),
    at(box(3.4, 0.04, 1.3, 'darkMetal', 0.01), -cx, -1.62, -cz),
    ...[-1.2, -0.35, 0.5, 1.25].flatMap((x, i) => [
      at(box(0.72, 0.3 + (i % 2) * 0.12, 0.9, i === 1 ? blueBox : 'black', 0.02), -cx + x, -1.44 + (i % 2) * 0.06, -cz + 0.1),
      at(box(0.62, 0.05, 0.01, 'steelBrushed', 0), -cx + x, -1.42, -cz + 0.556),
      at(box(0.03, 0.03, 0.01, violet, 0), -cx + x + 0.24, -1.5, -cz + 0.556),
    ]),
    // cable gantry over the back of the table
    ...[-1, 1].map((s) => at(box(0.1, 1.95, 0.1, profile, 0.01), -cx + s * 2.25, -BEAM + 0.975, -cz - 0.85)),
    at(box(4.6, 0.1, 0.1, profile, 0.01), -cx, 1.33, -cz - 0.85), at(box(4.4, 0.03, 0.22, 'aluminium', 0.005), -cx, 1.27, -0.98),
  );
  const near = group( // the hardware that belongs to the cell
    hw.mirror([0, -0.8], [1, 0], [0, 1], 0.11),
    hw.mirror([-0.56, 0], [0, -1], [1, 0], 0.08), hw.collimator([-0.56, 0.4], Math.PI), hw.lens([-0.56, 0.2], 0, 0.07),
    hw.collimator([0.86, 0], -Math.PI / 2), hw.lens([0.62, 0], Math.PI / 2, 0.07, true),
    hw.block([0.98, -0.45], [0.22, 0.34, 0.5], 'darkMetal'),
  );
  const far = group( // everything upstream: relay lenses, camera, laser heads
    hw.lens([-2.1, -0.8], Math.PI / 2, 0.1, true), hw.lens([-1.36, -0.8], Math.PI / 2, 0.1), hw.collimator([-2.06, -0.16], Math.atan2(-0.69, -0.64)),
    hw.mirror([-1.05, -0.8], [-1, 0], [0, 1]), hw.lens([-1.05, -0.5], 0, 0.09, true), hw.camera([-1.05, -0.24], Math.PI),
    hw.block([-3.2, -0.5], [0.34, 0.3, 1.1], blueBox), hw.block([-3.2, -0.5], [0.36, 0.05, 1.12], 'black'),
    hw.block([-0.2, -1.05], [0.5, 0.16, 0.16], 'aluminium'), hw.block([-1.75, -1.05], [0.7, 0.2, 0.16], blueBox), hw.block([-2.75, -1.05], [0.3, 0.12, 0.16], 'aluminium'),
  );
  const fibres = at(group( // loose items that would block the close-ups
    fuse(kit, group(
      hw.block([-2.72, 0.34], [0.5, 0.22, 0.42], 'black'), hw.block([-2.72, 0.34], [0.4, 0.24, 0.32], 'darkMetal'),
      hw.mirror([-2.28, 0.4], [1, 0], [0, -1], 0.07), hw.mirror([-2.28, 0.1], [0, -1], [1, 0], 0.07),
    )),
    kit.cables([fibre(-2.06, 0.05), fibre(-1.65, 0.7), fibre(-0.56, 0.68), fibre(-0.42, 0.5, 0.42), fibre(-3.2, -0.4, -0.3), fibre(-1.05, 0.2, 0.16), fibre(1.1, 0), fibre(-2.75, -0.95, 0.1)], 0.013, violet),
    kit.cables([fibre(0.4, -0.1, 0.42), fibre(0.62, -0.5, -0.2), fibre(-1.71, 0.2, 0.2), fibre(-1.6, -0.06, 0.2), fibre(-2.72, 0.34, -0.36), fibre(0.98, -0.45, -0.26), fibre(-3.2, -0.7, -0.3)], 0.017, 'rubber'),
  ), cx, cy, cz);
  const holes = kit.opticalTable(4.7, 1.9).children[1];
  holes.position.set(-cx, -BEAM + 0.002, -cz);
  const objective = kit.objective(0.4);
  objective.rotation.x = -Math.PI / 2;
  objective.position.z = -0.21;
  near.add(objective, at(box(0.2, 0.05, 0.1, 'steelBrushed', 0.01), 0, -0.15, -0.42), rod([0, -0.18, -0.42], [0, -BEAM, -0.42], 0.05, 'steel'));
  const lamp = new THREE.PointLight(0x7458ff, 9, 5.5, 1.6);
  lamp.position.set(0.5, 1.15, 0.35);
  const strip = at(box(3.6, 0.03, 0.08, paint(0xa99bff, { emissive: 2.4 }), 0), -cx, 1.24, -0.94);
  strip.castShadow = false;
  const bench = at(group(fuse(kit, things), fuse(kit, near), holes, strip, lamp), cx, cy, cz);
  const optics = at(fuse(kit, far), cx, cy, cz);

  const cooling = light(kit, coolingSegs(), COOL, 0.5);
  const drive = group(
    light(kit, [[[-0.56, 0, 0.38], [-0.56, 0, 0], 0.016], [[-0.56, 0, 0], [0.16, 0, 0], 0.016, 0.011]], BLUE, 1.1),
    light(kit, [[[0.84, 0, 0], [-0.16, 0, 0], 0.02, 0.012]], DEEP, 1),
  );
  const trapLight = light(kit, [[[-2.1, 0, -0.24], [-2.72, 0, -0.8], 0.034], [[-2.72, 0, -0.8], [-2.1, 0, -0.8], 0.034, 0.05], [[-2.1, 0, -0.8], [-1.36, 0, -0.8], 0.05, 0.03], [[-1.36, 0, -0.8], [0, 0, -0.8], 0.036], [[0, 0, -0.8], [0, 0, -0.6], 0.036]], TRAP, 0.75);
  const glowLight = light(kit, [[[0, 0, -0.786], [-1.05, 0, -0.786], 0.018], [[-1.05, 0, -0.786], [-1.05, 0, -0.27], 0.022, 0.012]], GLOWS, 0.55);
  const beams = group(trapLight, glowLight, drive, cooling);
  beams.position.set(cx, cy, cz);
  const cell = at(vacuumCell(kit).object, cx, cy, cz);

  /* Spatial light modulator: a mirror whose every pixel can delay light a little */
  const slmTurn = Math.PI / 2 - 0.34;
  const hologram = phaseMask(kit);
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.225), new THREE.MeshStandardMaterial({ map: hologram, emissiveMap: hologram, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.16, metalness: 0.75 }));
  mask.position.z = 0.047;
  const slmBody = group(
    box(0.46, 0.4, 0.09, 'black', 0.02), at(box(0.34, 0.262, 0.006, 'steel', 0.003), 0, 0, 0.0435), at(box(0.3, 0.05, 0.05, 'steelBrushed', 0.01), 0, -0.22, 0),
    at(box(0.2, 0.012, 0.16, paint(0xc98a35, { roughness: 0.4 }), 0), 0, -0.12, -0.12), at(box(0.34, 0.3, 0.05, 'darkMetal', 0.01), 0, 0, -0.07),
    hw.stand(0.2), at(box(0.3, 0.04, 0.24, 'steelBrushed', 0.01), 0, -BEAM + 0.02, 0),
  );
  const slm = group(fuse(kit, slmBody), mask);
  slm.position.set(cx - 2.76, cy, cz - 0.82);
  slm.rotation.y = slmTurn;

  /* Two crossed acousto-optic deflectors: sound in a crystal steers the light left–right, then up–down */
  const crystalWave = (upright) => kit.texture(64, 64, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, upright ? 0 : w, upright ? h : 0);
    for (let i = 0; i <= 14; i++) s.addColorStop(i / 14, i % 2 ? '#fff4d8' : '#a5792a');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
  });
  const deflector = (z, upright) => {
    const tex = crystalWave(upright);
    const crystal = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.09), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25, transparent: true, opacity: 0.78, roughness: 0.1 }));
    const side = upright ? [0, -0.1, 0] : [-0.1, 0, 0];
    const g = group(
      at(box(0.3, 0.03, 0.17, 'aluminium', 0.008), 0, 0.105, 0), at(box(0.3, 0.05, 0.17, 'aluminium', 0.008), 0, -0.14, 0),
      ...[-1, 1].map((s) => at(box(0.04, 0.24, 0.17, 'aluminium', 0.008), s * 0.13, -0.01, 0)),
      at(box(upright ? 0.15 : 0.02, upright ? 0.02 : 0.15, 0.09, 'gold', 0.002), ...side), at(cylinder(0.022, 0.09, 'brass', { seg: 20 }), upright ? 0.05 : -0.06, 0.16, 0),
      hw.stand(0.16),
    );
    return at(group(fuse(kit, g), crystal), 0, 0, z);
  };
  const fan = light(kit, [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((k) => [[0, 0, 0], [k * 0.085, k * 0.02, -0.29], 0.008, 0.009]), MOVER, 1.1);
  const aod = at(group(
    deflector(0.2, false), deflector(-0.06, true), at(fan, 0, 0, -0.09),
    fuse(kit, group(hw.collimator([0, 0.42], Math.PI), hw.lens([0, -0.38], 0, 0.11, true), hw.mirror([0, -0.8], [0, -1], [1, 0]))),
    light(kit, [[[0, 0, 0.4], [0, 0, -0.09], 0.018]], MOVER, 1),
    light(kit, [-1, -0.33, 0.33, 1].map((k) => [[k * 0.085, 0, -0.38], [k * 0.03, 0, -0.8], 0.009]), MOVER, 0.7),
    light(kit, [[[0, 0, -0.812], [1.65, 0, -0.812], 0.014]], MOVER, 0.6),
  ), cx - 1.65, cy, cz);

  const atoms = register(kit);
  const L = layouts().square;
  const array = at(group(atoms, cones(kit, [0, 15, 120, 135, 240, 255, 52, 203].map((i) => L[i]), -0.21, 0.044, 0.1)), cx, cy, cz);

  const lid = ['frame', 'roof', 'doors'];
  const upstream = [...lid, 'optics', 'fibres', 'slm', 'aod'];
  let mix = 0;
  let wide = 1;
  let feed = 1;
  return {
    object: group(frame, roof, doors, bench, optics, fibres, beams, cell, slm, aod, array),
    parts: {
      frame: { object: frame, explode: [0, 0, 0], anchor: [2.6, 1.2, 1.1] },
      roof: { object: roof, explode: [0, 0.6, 0] },
      doors: { object: doors, explode: [0, 0, 1.1], anchor: [-0.5, 0.7, 0.05] },
      bench: { object: bench, explode: [0, 0, 0], anchor: [-1.05, 0.2, -0.05] },
      optics: { object: optics, explode: [0, 0, 0] },
      fibres: { object: fibres, explode: [0, 0, 0] },
      beams: { object: beams, explode: [0, 0, 0] },
      cell: { object: cell, explode: [0, 0, 0], anchor: [0.17, 0.31, 0.17] },
      slm: { object: slm, explode: [0, 0, 0], anchor: [0.12, 0.2, 0.05] },
      aod: { object: aod, explode: [0, 0, 0], anchor: [0.08, 0.12, 0.26] },
      array: { object: array, explode: [0, 0, 0], anchor: [0.128, 0.128, 0] },
    },
    shots: {
      hero: { pos: [5.9, 1.2, 11.6], look: [0, 0.12, 0] },
      enclosure: { pos: [6.6, 3.0, 12.6], look: [-0.45, 0.2, 0.2] },
      bench: { pos: [2.9, 3.1, 8.2], look: [-0.25, 0, 0], hide: lid },
      cell: { pos: [cx + 1.1, cy + 0.66, cz + 2.65], look: [cx - 0.14, cy - 0.12, cz], hide: upstream },
      slm: { pos: [cx - 1.15, cy + 0.5, cz + 0.8], look: [cx - 2.72, cy - 0.06, cz - 0.76], hide: [...lid, 'aod', 'fibres'] },
      aod: { pos: [cx - 0.35, cy + 0.85, cz + 1.75], look: [cx - 1.78, cy - 0.08, cz - 0.1], hide: [...lid, 'fibres'] },
      array: { pos: [cx + 0.28, cy + 0.12, cz + 0.78], look: [cx - 0.02, cy, cz], hide: upstream },
      zones: { pos: [cx + 0.2, cy + 0.04, cz + 0.83], look: [cx - 0.03, cy, cz], hide: upstream },
    },
    update({ t, dt, chapter }) {
      const ease = (now, want) => (dt ? kit.damp(now, want, 3.5, dt) : want);
      const close = chapter === 'array' || chapter === 'zones';
      mix = ease(mix, chapter === 'zones' ? 1 : 0);
      wide = ease(wide, close ? 0 : 1); // up close the beams would hide the atoms
      feed = ease(feed, close || chapter === 'cell' ? 0 : 1);
      atoms.userData.draw(t, mix);
      cooling.intensity(wide * 0.5);
      drive.children[0].intensity(wide * 1.1);
      drive.children[1].intensity(wide);
      trapLight.intensity(kit.lerp(0.1, 0.75, feed));
      glowLight.intensity(feed * 0.55);
      fan.scale.x = 0.72 + 0.28 * Math.sin(t * 0.9);
    },
  };
}

/** A soft ball of light: an electron cloud, brightest where you look through most of it. */
export function softBall(kit, r, color, k = 1) {
  const { material } = kit.beam([0, 0, 0], [0, 1, 0], { color, k });
  const o = new kit.THREE.Mesh(new kit.THREE.SphereGeometry(r, 40, 24), material);
  o.intensity = (x) => { material.uniforms.k.value = x; o.visible = x > 0.004; };
  o.tint = (c) => material.uniforms.c.value.set(c);
  return o;
}

/* The register while it is being built: 16 rows, 16 user columns, 11 reservoir columns on each side. */
const PITCH = 0.112;
const colX = (c) => (c - 18.5) * PITCH + (c < 11 ? -0.12 : c > 26 ? 0.12 : 0);
function loading(seed) {
  const rand = seeded(seed);
  const traps = [];
  const atoms = [];
  for (let r = 0; r < 16; r++) {
    const row = [];
    for (let c = 0; c < 38; c++) {
      const p = [colX(c), (7.5 - r) * PITCH];
      traps.push(p);
      if (rand() < 0.6) row.push(p);
    }
    const first = Math.max(0, Math.floor((row.length - 16) / 2)); // tweezers keep the order within a row
    row.forEach((p, i) => {
      const k = i - first;
      atoms.push({ from: p, to: k >= 0 && k < 16 ? [colX(11 + k), p[1]] : null, row: r });
    });
  }
  return { traps, atoms, rand };
}

/** The register is remade for every run: seal, catch, paint, load, sort, photograph. */
export function buildProcess(kit) {
  const { THREE, group, at, box, ramp, lerp } = kit;
  const { traps, atoms, rand } = loading(9);
  const gauss = () => (rand() + rand() + rand() + rand() - 2) * 1.0;

  const cell = vacuumCell(kit);
  const S = 3.3;
  const chamber = group(cell.object);
  chamber.scale.setScalar(S);
  const cooling = light(kit, coolingSegs(), COOL, 0);
  chamber.add(cooling);
  const air = atomCloud(kit, 90);
  const airSeed = Array.from({ length: 90 }, () => [(rand() - 0.5) * 0.3 * S, (rand() - 0.5) * 0.58 * S, (rand() - 0.5) * 0.3 * S, rand() * 0.5, rand() * 6.28]);

  const total = 1000;
  const cloud = atomCloud(kit, total);
  const seeds = Array.from({ length: total }, () => ({
    far: [(rand() - 0.5) * 1.05, (rand() - 0.5) * 1.95, (rand() - 0.5) * 1.05],
    ball: [gauss() * 0.3, gauss() * 0.24, gauss() * 0.3],
    lag: rand(), phase: rand() * 6.28,
  }));

  /* Hologram, objective and the light between them */
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.125), new THREE.MeshBasicMaterial({ map: phaseMask(kit, 34, 8) }));
  mask.position.z = 0.075;
  const modulator = group(mask, fuse(kit, group(
    box(2, 1.6, 0.14, 'black', 0.05), at(box(1.62, 1.245, 0.02, 'steel', 0.01), 0, 0, 0.062), at(box(0.8, 0.05, 0.5, kit.paint(0xc98a35, { roughness: 0.4 }), 0), 0, -0.6, -0.3),
  )));
  modulator.position.set(0, 0, -4.6);
  const lensBody = kit.objective(1.35);
  lensBody.rotation.x = -Math.PI / 2;
  lensBody.position.z = -1.3;
  const optics = group(modulator, lensBody);
  const throat = light(kit, [[[1.7, 0.1, -2.7], [0, 0, -4.52], 0.36], [[0, 0, -4.52], [0, 0, -2.5], 0.42, 0.34]], TRAP, 0);
  const picks = [0, 37, 9, 28, 570, 607, 580, 597, 228, 265, 240, 253, 118, 147, 460, 491];
  const pencils = light(kit, picks.map((i) => [[0, 0, -1.3], [...traps[i], 0], 0.15, 0.004]), TRAP, 0);
  const trapGlow = atomCloud(kit, traps.length);
  const needles = light(kit, traps.map(([x, y]) => [[x, y, -0.55], [x, y, 0], 0.03, 0.007]), TRAP, 0);

  /* The photograph */
  const picture = kit.texture(512, 512, (g, w, h) => {
    g.fillStyle = '#0d0a22';
    g.fillRect(0, 0, w, h);
    const cellPx = 512 / 128;
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const [u, v] = [((x - 10) / 108) * 16, ((y - 10) / 108) * 16];
        const inside = u > 0 && u < 16 && v > 0 && v < 16;
        const d = inside ? Math.hypot((u % 1) - 0.5, (v % 1) - 0.5) : 1;
        const lit = Math.exp(-d * d * 22) * (0.8 + rand() * 0.35) + rand() * 0.13;
        g.fillStyle = `rgb(${Math.min(255, 18 + lit * 260)},${Math.min(255, 12 + lit * 185)},${Math.min(255, 40 + lit * 225)})`;
        g.fillRect(x * cellPx, y * cellPx, cellPx, cellPx);
      }
    }
  });
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 1.98), new THREE.MeshBasicMaterial({ map: picture, transparent: true, opacity: 0 }));
  photo.position.set(2.45, 0, 0.032);
  const frame = at(box(2.16, 2.16, 0.05, 'blackGloss', 0.04), 2.45, 0, 0);
  const flash = light(kit, [[[0, 0, 0], [0, 0, -1.3], 0.9, 0.2]], GLOWS, 0);

  const from = new THREE.Vector3();
  const site = new THREE.Vector3();
  return {
    object: group(chamber, air, cloud, optics, throat, pencils, needles, trapGlow, photo, frame, flash),
    camera: { pos: [2.6, 1.6, 7.2], look: [0, -0.3, 0] },
    shots: [
      { pos: [2.2, 1.5, 6.4], look: [0.35, -0.45, 0] },
      { pos: [3.1, 1.3, 5.6], look: [0, -0.1, 0] },
      { pos: [5.4, 2.5, 4.0], look: [0, -0.15, -1.75] },
      { pos: [-3.4, 1.9, 5.8], look: [0.1, -0.05, -0.1] },
      { pos: [2.1, 1.7, 6.3], look: [0, -0.05, -0.1] },
      { pos: [0.4, 0.5, 6.3], look: [1.25, 0, 0] },
    ],
    update({ t, s }) {
      /* the glass cell, and the air leaving it */
      const gone = ramp(s, 2.01, 2.14);
      chamber.visible = gone < 0.99;
      chamber.position.y = gone * 5;
      cell.glass.position.y = (1 - ramp(s, 0.05, 0.45)) * 0.42;
      cell.coils.visible = s > 1.002;
      cell.coils.scale.setScalar(lerp(1.5, 1, ramp(s, 1, 1.25)));
      cooling.intensity(0.75 * ramp(s, 1.2, 1.4));
      air.visible = s < 1.05;
      airSeed.forEach(([x, y, z, lag, ph], i) => {
        const out = ramp(s, 0.45 + lag * 0.7, 0.62 + lag * 0.75);
        const shut = ramp(s, 0.05, 0.45);
        const w = Math.sin(t * 1.3 + ph) * 0.05;
        const lit = (1 - out) * 0.5 * shut;
        air.set(i, lerp(x + w, 0, out), lerp(y + w, -1.35, out), lerp(z - w, 0, out), 0.07, lit, lit * 0.95, lit * 0.8);
      });
      air.done();

      /* light modulator and traps */
      const show = ramp(s, 2, 2.16) * (1 - ramp(s, 3.01, 3.12));
      optics.visible = show > 0.01;
      modulator.position.z = lerp(-6.5, -4.6, show);
      lensBody.position.z = lerp(-2.6, -1.3, show);
      throat.intensity(0.85 * ramp(s, 2.2, 2.35) * (1 - ramp(s, 3.01, 3.08)));
      const lit = ramp(s, 2.3, 2.85);
      pencils.intensity(0.24 * ramp(s, 2.3, 2.5) * (1 - ramp(s, 3.01, 3.15)));
      trapGlow.visible = lit > 0.01;
      traps.forEach(([x, y], i) => {
        const k = ramp(lit * 1.4, Math.hypot(x, y) / 6, Math.hypot(x, y) / 6 + 0.35) * (Math.abs(x) > 1 ? 1 - ramp(s, 5.01, 5.12) : 1);
        const dim = lerp(0.85, 0.3, ramp(s, 3.2, 3.6)) * k;
        trapGlow.set(i, x, y, 0, 0.085, dim, dim * 0.36, dim * 0.69);
      });
      trapGlow.done();
      needles.intensity(0.34 * ramp(s, 3.02, 3.2) * (1 - ramp(s, 5.01, 5.12)));

      /* the atoms */
      cloud.visible = s > 1;
      const capture = (lag) => ramp(s, 1.28 + lag * 0.25, 1.65 + lag * 0.33);
      const shine = ramp(s, 5.1, 5.25) - ramp(s, 5.55, 5.75) * 0.6;
      for (let i = 0; i < total; i++) {
        const q = seeds[i];
        const a = atoms[i];
        const k = capture(q.lag);
        const j = (1 - ramp(s, 3, 3.4)) * 0.025;
        const swirl = (1 - k) * 2.6 + q.phase * 0.02;
        const [bx, bz] = [q.ball[0] * Math.cos(swirl) - q.ball[2] * Math.sin(swirl), q.ball[0] * Math.sin(swirl) + q.ball[2] * Math.cos(swirl)];
        from.set(lerp(q.far[0], bx, k), lerp(q.far[1], q.ball[1], k), lerp(q.far[2], bz, k));
        from.x += Math.sin(t * 2.3 + q.phase) * j * 1.6;
        from.y += Math.cos(t * 1.9 + q.phase * 3) * j * 1.6;
        let bright = lerp(0.35, 0.8, k) * ramp(s, 1.02, 1.2) * lerp(1, 0.16, ramp(s, 2.02, 2.2)) * lerp(1, 5, ramp(s, 3.01, 3.15));
        let warm = 0;
        if (a) {
          const land = ramp(s, 3.12 + q.lag * 0.35, 3.4 + q.lag * 0.4);
          from.lerp(site.set(a.from[0], a.from[1], 0), land);
          if (a.to) {
            const move = ramp(s, 4.05 + a.row * 0.05, 4.17 + a.row * 0.05);
            from.x = lerp(from.x, a.to[0], move);
            warm = Math.sin(move * Math.PI);
            bright = Math.min(1, bright + shine * 0.4);
          } else bright *= 1 - ramp(s, 5.01, 5.15);
        } else {
          const spread = 1 + ramp(s, 3.05, 3.6) * 7;
          from.set(from.x * spread, from.y * spread * 0.6, from.z);
          bright *= 1 - ramp(s, 3.15, 3.6);
        }
        const size = lerp(0.075, 0.15, ramp(s, 3.1, 3.7)) * (1 + shine * 0.35 + warm * 0.25);
        cloud.set(i, from.x, from.y, from.z, size, lerp(ATOM[0], 1, Math.max(warm, shine * 0.9)) * bright, lerp(ATOM[1], 0.72, Math.max(warm, shine * 0.5)) * bright, lerp(1, 0.32, Math.max(warm, shine * 0.8)) * bright);
      }
      cloud.done();

      /* the photograph develops */
      const card = ramp(s, 5.05, 5.3);
      frame.visible = card > 0.01;
      photo.visible = frame.visible;
      frame.position.z = lerp(-3, 0, card);
      photo.position.z = frame.position.z + 0.032;
      photo.material.opacity = ramp(s, 5.35, 5.8);
      flash.intensity(shine * 0.35);
    },
  };
}

/** Bloch spheres for a handful of atoms in four draw calls. set(i, position, [x, y, z] in quantum axes, colour). */
function spins(kit, n, size) {
  const { THREE } = kit;
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const make = (geo, m) => { const o = kit.instances(geo, m, Array.from({ length: n }, () => ({ p: [0, 0, 0], c: 0xffffff }))); o.frustumCulled = false; return o; };
  const shell = make(new THREE.SphereGeometry(1, 40, 24), kit.paint(0xaebcff, { opacity: 0.1, roughness: 0.1 }));
  const ring = make(new THREE.TorusGeometry(1, 0.012, 6, 72).rotateX(Math.PI / 2), kit.paint(0xdfe4ff, { opacity: 0.45 }));
  const shaft = make(new THREE.CylinderGeometry(0.05, 0.05, 1, 14).translate(0, 0.5, 0), white);
  const tip = make(new THREE.ConeGeometry(0.15, 0.34, 20).translate(0, -0.17, 0), white);
  [shell, ring].forEach((o) => { o.castShadow = false; o.receiveShadow = false; o.material.depthWrite = false; });
  const d = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const c = new THREE.Color();
  return {
    object: kit.group(shell, ring, shaft, tip),
    set(i, x, y, z, [bx, by, bz], color, scale = 1) {
      const R = size * scale;
      const put = (o, sx, sy) => { d.scale.set(sx, sy, sx); d.updateMatrix(); o.setMatrixAt(i, d.matrix); };
      d.position.set(x, y, z);
      d.quaternion.identity();
      put(shell, R, R);
      put(ring, R, R);
      dir.set(bx, bz, -by);
      const len = dir.length();
      if (len > 0.02) d.quaternion.setFromUnitVectors(up, dir.normalize());
      put(shaft, len > 0.04 ? R * Math.min(1, len * 2) : 1e-5, Math.max(1e-5, R * (len - 0.25)));
      d.position.addScaledVector(dir, R * len);
      put(tip, len > 0.04 ? R * Math.min(1, len * 2) : 1e-5, len > 0.04 ? R * Math.min(1, len * 2) : 1e-5);
      c.set(color);
      shaft.setColorAt(i, c);
      tip.setColorAt(i, c);
    },
    done() {
      [shell, ring, shaft, tip].forEach((o) => { o.instanceMatrix.needsUpdate = true; });
      shaft.instanceColor.needsUpdate = true;
      tip.instanceColor.needsUpdate = true;
    },
  };
}

/** Storage behind, gate zone in front: tip two qubits, carry one over, let the Rydberg blockade link them, read. */
export function buildCore(kit) {
  const { THREE, group, ramp, lerp } = kit;
  const ZERO = new THREE.Color(0x5b8cff);
  const ONE = new THREE.Color(0xff8a3c);
  const rand = seeded(21);
  const cols = [-2.4, 0, 2.4];
  const back = -1.7;
  const front = 0.75;
  const gap = 0.52;
  const R = 0.34;

  /* light traps: each a waist of light with an atom in its middle */
  const waist = (r = 0.06, h = 1.15) => Array.from({ length: 25 }, (_, i) => { const y = -h + (i / 24) * 2 * h; return [r * Math.sqrt(1 + (y / 0.26) ** 2), y]; });
  const traps = (points, color, k) => {
    const { material } = kit.beam([0, 0, 0], [0, 1, 0], { color, k });
    const o = new THREE.Mesh(kit.mergeGeometries(points.map(([x, z]) => new THREE.LatheGeometry(waist().map(([a, b]) => new THREE.Vector2(a, b)), 36).translate(x, 0, z))), material);
    o.userData.live = true;
    o.intensity = (x) => { material.uniforms.k.value = x; o.visible = x > 0.004; };
    return o;
  };
  const partners = traps(cols.map((x) => [x + gap, front]), TRAP, 0.3);
  const homes = traps(cols.map((x) => [x - gap, back]), TRAP, 0.3);
  const goals = traps(cols.map((x) => [x - gap, front]), TRAP, 0.08);
  const carry = traps(cols.map((x) => [x - gap, 0]), MOVER, 0);

  /* zones on the floor, with more atoms resting further back */
  const zone = (z, d, color) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(6.4, d), new THREE.MeshBasicMaterial({
      map: kit.texture(256, 64, (g, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 12); g.fill(); }),
      color, transparent: true, opacity: 0.09, depthWrite: false,
    }));
    o.rotation.x = -Math.PI / 2;
    o.position.set(0, -1.17, z);
    return o;
  };
  const store = zone(back - 0.75, 2.6, 0xb9afff);
  const gate = zone(front, 1.35, BLUE);
  const resting = Array.from({ length: 24 }, (_, i) => [((i % 12) - 5.5) * 0.53, 0, back - 0.85 - Math.floor(i / 12) * 0.75]);
  const cloud = atomCloud(kit, 6 + resting.length);

  const arrows = spins(kit, 6, R);
  const start = Array.from({ length: 6 }, () => { const a = rand() * 6.28; const z = rand() * 1.6 - 0.8; return [Math.cos(a) * 0.32, Math.sin(a) * 0.32, z * 0.4]; });

  /* light that acts on the atoms */
  const pump = light(kit, [...cols.map((x) => [[x - gap - 1.3, 1.9, back + 1.2], [x - gap, 0, back], 0.1, 0.1]), ...cols.map((x) => [[x + gap + 1.3, 1.9, front + 1.2], [x + gap, 0, front], 0.1, 0.1])], COOL, 0);
  const raman = [[-gap, back], [gap, front]].map(([dx, z]) => light(kit, cols.map((x) => [[x + dx + 1.5, 2.2, z + 1.5], [x + dx, 0, z], 0.045, 0.045]), 0xb98cff, 0));
  const blue = light(kit, [[[-5, 0, front], [5, 0, front], 0.13]], BLUE, 0);
  const deep = light(kit, [[[5, 0, front], [-5, 0, front], 0.07]], DEEP, 0);
  const swell = cols.map(() => softBall(kit, 0.78, 0x9db4ff, 0));
  const refusal = cols.map(() => softBall(kit, 0.78, 0x9db4ff, 0));
  const shell = cols.map((x) => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const o = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.013, 8, 120), m);
    o.position.set(x - gap, 0, front);
    return o;
  });
  const links = cols.map((x) => { const o = softBall(kit, 0.2, 0xffffff, 0); o.scale.set(3, 0.4, 0.4); o.position.set(x, 0, front); return o; });

  /* the answer, one digit above each atom */
  const digit = (v) => kit.texture(128, 128, (g, w, h) => {
    g.font = '600 104px Figtree, "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = v ? '#ff9a55' : '#7ea4ff';
    g.fillText(String(v), w / 2, h / 2 + 6);
  });
  const faces = [digit(0), digit(1)];
  const answer = [1, 0, 1, 0, 0, 1]; // movers first, then their partners
  const labels = answer.map((v) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: faces[v], transparent: true, opacity: 0, depthWrite: false })); o.scale.setScalar(0.5); return o; });

  const mix = new THREE.Color();
  const phase = new THREE.Color();
  const home = (i) => [cols[i % 3] + (i < 3 ? -gap : gap), i < 3 ? back : front];
  return {
    object: group(store, gate, partners, homes, goals, carry, arrows.object, cloud, pump, ...raman, blue, deep, ...swell, ...refusal, ...shell, ...links, ...labels),
    camera: { pos: [0, 2.6, 7.6], look: [0, -0.1, -0.4] },
    shots: [
      { pos: [2.9, 3.1, 8.8], look: [0, -0.15, -0.5] },
      { pos: [2.4, 2.5, 8.6], look: [0, -0.05, -0.4] },
      { pos: [-3.5, 3.7, 9.2], look: [0, -0.2, -0.4] },
      { pos: [0.7, 1.5, 6.3], look: [0, 0, 0.5] },
      { pos: [0.8, 2.6, 10.6], look: [0, 0.1, 0.2] },
    ],
    update({ t, step, p }) {
      const s = step + p;
      const reset = ramp(s, 0.35, 0.62);
      const tipA = ramp(s, 1.18, 1.45);
      const tipB = ramp(s, 1.58, 1.85);
      const grab = ramp(s, 2.02, 2.15) - ramp(s, 2.86, 2.98);
      const trip = ramp(s, 2.18, 2.8);
      const pulse = ramp(s, 3.12, 3.3) - ramp(s, 3.68, 3.84);
      const tangled = ramp(s, 3.3, 3.8);
      const look = ramp(s, 4.12, 4.3) - ramp(s, 4.62, 4.8) * 0.65;
      const told = ramp(s, 4.4, 4.6);

      const off = 1 - 0.75 * pulse; // the traps dim while Rydberg light is on
      partners.intensity(0.34 * off);
      homes.intensity(lerp(0.34, 0.07, trip));
      goals.intensity(lerp(0.07, 0.34, ramp(s, 2.8, 2.95)) * off);
      const z = lerp(back, front, trip);
      const lift = Math.sin(trip * Math.PI) * 0.12;
      carry.position.set(0, lift, z);
      carry.intensity(0.62 * grab);

      pump.intensity(0.42 * (ramp(s, 0.2, 0.34) - ramp(s, 0.66, 0.8)));
      raman[0].intensity(1.1 * (ramp(s, 1.12, 1.18) - ramp(s, 1.45, 1.52)));
      raman[1].intensity(1.1 * (ramp(s, 1.52, 1.58) - ramp(s, 1.85, 1.92)));
      blue.intensity(0.34 * pulse);
      deep.intensity(0.4 * pulse);
      gate.material.opacity = 0.09 + 0.16 * pulse + 0.05 * grab;

      phase.setHex(kit.phaseHex(Math.PI * ramp(s, 3.3, 3.75), 0.78));
      const breathe = 1 + Math.sin(t * 5) * 0.025;
      const refused = ramp(s, 3.36, 3.44) - ramp(s, 3.46, 3.56) + ramp(s, 3.58, 3.63) - ramp(s, 3.64, 3.7);
      cols.forEach((x, i) => {
        swell[i].position.set(x - gap, 0, front);
        swell[i].scale.setScalar(Math.max(0.01, pulse * breathe));
        swell[i].intensity(0.62 * pulse);
        refusal[i].position.set(x + gap, 0, front);
        refusal[i].scale.setScalar(0.36 + refused * 0.2);
        refusal[i].intensity(0.6 * refused);
      });
      shell.forEach((o, i) => { o.scale.setScalar(lerp(0.5, 1, pulse)); o.material.opacity = pulse * (i === 1 ? 0.95 : 0.4); o.material.color.copy(phase); o.lookAt(0.7, 1.5, 6.3); });
      links.forEach((o, i) => { o.tint(phase); o.intensity(0.6 * tangled * (1 - told) * (0.9 + 0.1 * Math.sin(t * 2))); });

      for (let i = 0; i < 6; i++) {
        const [x, z0] = home(i);
        const zz = i < 3 ? z : z0;
        const y = (i < 3 ? lift : 0) + Math.sin(t * 1.6 + i * 2) * 0.008;
        const a = (i < 3 ? tipA : tipB) * Math.PI * 0.5;
        const [m0, m1, m2] = start[i];
        const pure = 1 - tangled * (1 - told);
        const out = told * (answer[i] ? -1 : 1);
        const spinZ = (1 - told) * Math.cos(a) * pure + out;
        const spinX = (1 - told) * Math.sin(a) * pure;
        const b = [lerp(m0, spinX, reset), lerp(m1, 0, reset), lerp(m2, spinZ, reset)];
        mix.copy(ZERO).lerp(ONE, (1 - b[2]) / 2);
        arrows.set(i, x, y, zz, b, mix, 1);
        const glowing = look * (answer[i] ? 1 : 0.06);
        const base = 0.42 * (1 - look * 0.6);
        cloud.set(i, x, y, zz, 0.72 + glowing * 1.15, lerp(mix.r, 1, look) * (base + glowing * 0.58), lerp(mix.g, 0.86, look) * (base + glowing * 0.58), lerp(mix.b, 0.72, look) * (base + glowing * 0.58));
        labels[i].position.set(x, y + 0.78 + (1 - told) * -0.25, zz);
        labels[i].material.opacity = told;
      }
      resting.forEach(([x, y, zz], i) => {
        const lit = 0.55 + Math.sin(t * 1.4 + i * 1.9) * 0.08;
        cloud.set(6 + i, x, y + Math.sin(t + i) * 0.01, zz, 0.34, 0.36 * lit, 0.55 * lit, lit);
      });
      arrows.done();
      cloud.done();
    },
  };
}
