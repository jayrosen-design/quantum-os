// Infleqtion Sqale. The bench follows the drawing of the processor in arXiv 2408.08288 (figure 5): a two-chamber glass
// cell between two facing lenses, two-storey beam-steering modules left and right, camera, microwave horn. The cell and
// the atom grid are drawn far larger than life. Infrared light (1064, 1040, 852 nm) is shown as shades of red.
import { loadLogo, nameplate } from '../../core/logos.js';

const LOGO = await loadLogo('infleqtion-white');
const TRAP = 0xff3f2e;
const COOL = 0xff5a45;
const BLUE = 0x4a86ff;
const ATOM = 0xffd2c4;
const ZERO = 0x5b8cff;
const ONE = 0xe8663d;

const TOP = -1.5; // table surface
const MID = 0.55; // height of the atoms

/* Helpers, also used by ../atom/model.js */

/** Merge a group's plain meshes by material, so a bench full of optics costs a handful of draw calls. */
export function bake(kit, source) {
  const { THREE } = kit;
  source.updateMatrixWorld(true);
  const inverse = source.matrixWorld.clone().invert();
  const bins = new Map();
  const rest = [];
  source.traverse((o) => {
    if (o === source || o.isGroup) return;
    const m = new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
    if (!o.isMesh || o.isInstancedMesh || !o.material.isMeshStandardMaterial || o.material.map) { rest.push([o, m]); return; }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    Object.keys(g.attributes).filter((k) => k !== 'position' && k !== 'normal').forEach((k) => g.deleteAttribute(k));
    g.applyMatrix4(m);
    if (!bins.has(o.material)) bins.set(o.material, []);
    bins.get(o.material).push(g);
  });
  const out = new THREE.Group();
  bins.forEach((list, material) => {
    const o = kit.mesh(kit.mergeGeometries(list), material);
    o.castShadow = !material.transparent;
    out.add(o);
  });
  rest.forEach(([o, m]) => { m.decompose(o.position, o.quaternion, o.scale); out.add(o); });
  return out;
}

/** Many soft points of light in one draw call. put(i, x, y, z, size), tint(i, color, strength), then flush(). */
export function sparks(kit, n, color = 0xffffff, core = 1) {
  const { THREE } = kit;
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('at', at);
  g.setAttribute('tint', tint);
  g.instanceCount = n;
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { k: { value: 1 }, core: { value: core } },
    vertexShader: 'attribute vec4 at;attribute vec4 tint;varying vec2 q;varying vec4 c;void main(){q=position.xy*2.;c=tint;vec4 p=modelViewMatrix*vec4(at.xyz,1.);p.xy+=position.xy*at.w*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform float k;uniform float core;varying vec2 q;varying vec4 c;void main(){float d=length(q);if(d>1.)discard;float a=smoothstep(.3,.14,d)*core;gl_FragColor=vec4(mix(c.rgb,vec3(1.),a*.6),(pow(1.-d,2.4)*.7+a)*c.a*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  o.frustumCulled = false;
  const c = new THREE.Color();
  o.put = (i, x, y, z, s) => at.setXYZW(i, x, y, z, s);
  o.tint = (i, hex, a = 1) => { c.set(hex); tint.setXYZW(i, c.r, c.g, c.b, a); };
  o.flush = () => { at.needsUpdate = true; tint.needsUpdate = true; };
  o.level = (x) => { o.material.uniforms.k.value = x; o.visible = x > 0.004; };
  for (let i = 0; i < n; i++) o.tint(i, color);
  return o;
}

/** Soft-edged light in any tube-like geometry, drawn once per matrix. The ends fade out unless `ends` is 0. */
export function lightRods(kit, geo, list, color, k = 1, ends = 0.25) {
  const { THREE } = kit;
  const o = kit.instances(geo, new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, f: { value: Math.max(ends, 1e-4) } },
    vertexShader: 'varying vec3 n;varying vec3 e;varying float v;void main(){vec4 p=vec4(position,1.);vec3 m=normal;\n#ifdef USE_INSTANCING\np=instanceMatrix*p;m=mat3(instanceMatrix)*m;\n#endif\np=modelViewMatrix*p;n=normalize(normalMatrix*m);e=normalize(-p.xyz);v=uv.y;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 c;uniform float k;uniform float f;varying vec3 n;varying vec3 e;varying float v;void main(){float a=pow(abs(dot(normalize(n),normalize(e))),1.7);a*=smoothstep(0.,f,v)*smoothstep(1.,1.-f,v);gl_FragColor=vec4(mix(c,vec3(1.),pow(a,6.)*.45),a*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), list);
  o.castShadow = false;
  o.receiveShadow = false;
  o.frustumCulled = false;
  o.level = (x) => { o.material.uniforms.k.value = x; o.visible = x > 0.004; };
  return o;
}

/** A focused beam: narrow at the waist (y = 0), wider at both ends. Total length 1 along y. */
export const waistGeo = (kit, w0, w1, sides = 10) => new kit.THREE.LatheGeometry(
  Array.from({ length: 13 }, (_, i) => {
    const y = i / 12 - 0.5;
    return new kit.THREE.Vector2(Math.hypot(w0, w1 * y * 2), y);
  }), sides,
);

/** Spin arrow centred on the origin, one unit long, pointing along +y. */
export const arrowGeo = (kit) => kit.mergeGeometries([
  new kit.THREE.CylinderGeometry(0.035, 0.035, 0.72, 10).translate(0, -0.14, 0).toNonIndexed(),
  new kit.THREE.ConeGeometry(0.11, 0.3, 16).translate(0, 0.35, 0).toNonIndexed(),
]);

export const seeded = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
export const bump = (kit, x, a, b, c, d) => kit.ramp(x, a, b) * (1 - kit.ramp(x, c, d));

/* Parts, shared by the machine and the assembly story */

/** Small bench optics; the beam runs 0.24 above the board. type, x, z, turn about y. */
export function optic(kit, red, type, x, z, turn = 0) {
  const H = 0.24;
  const g = new kit.THREE.Group();
  const lying = (o, y = H) => { o.rotation.z = Math.PI / 2; o.position.y = y; return o; };
  const post = (h = H - 0.06) => g.add(
    kit.at(kit.cylinder(0.02, h, 'steel', { seg: 12 }), 0, h / 2, 0), kit.at(kit.box(0.08, 0.026, 0.15, 'black', 0), 0, 0.013, 0.02),
  );
  if (type === 'mirror') {
    post();
    const disc = kit.at(kit.cylinder(0.062, 0.016, 'steel', { seg: 28 }), 0, H, 0.026);
    disc.rotation.x = Math.PI / 2;
    const knob = (kx, ky) => { const k = kit.at(kit.cylinder(0.014, 0.05, 'brass', { seg: 10 }), kx, H + ky, -0.045); k.rotation.x = Math.PI / 2; return k; };
    g.add(kit.at(kit.box(0.16, 0.16, 0.034, 'black', 0), 0, H, 0), disc, knob(0.055, -0.055), knob(-0.055, 0.055));
  } else if (type === 'lens') {
    post(H - 0.09);
    const ring = kit.at(new kit.THREE.Mesh(new kit.THREE.TorusGeometry(0.075, 0.016, 8, 28), kit.mat('black')), 0, H, 0);
    const glass = kit.at(kit.lathe([[0, -0.02], [0.07, 0], [0, 0.02]], 'sapphire', 24), 0, H, 0);
    glass.rotation.x = Math.PI / 2;
    ring.rotation.y = Math.PI / 2;
    glass.rotation.y = Math.PI / 2;
    g.add(ring, glass);
  } else if (type === 'cube') {
    g.add(kit.at(kit.box(0.17, H - 0.055, 0.17, 'black', 0.012), 0, (H - 0.055) / 2, 0), kit.at(kit.box(0.11, 0.11, 0.11, 'sapphire', 0), 0, H, 0));
  } else if (type === 'aod') { // crystal deflector: radio tone in, beam angle out
    g.add(
      kit.at(kit.box(0.17, H - 0.1, 0.17, 'darkMetal', 0.012), 0, (H - 0.1) / 2, 0), kit.at(kit.box(0.15, 0.2, 0.21, 'aluminium', 0.016), 0, H, 0),
      lying(kit.cylinder(0.04, 0.156, 'black', { seg: 20 })), kit.at(kit.cylinder(0.016, 0.07, 'gold', { seg: 12 }), 0, H + 0.13, 0.05),
    );
  } else if (type === 'iso') {
    g.add(
      kit.at(kit.box(0.24, H - 0.07, 0.1, 'black', 0.01), 0, (H - 0.07) / 2, 0), lying(kit.cylinder(0.082, 0.34, 'white', { seg: 32 })),
      lying(kit.cylinder(0.087, 0.03, 'black', { seg: 32 })), lying(kit.cylinder(0.05, 0.38, 'darkMetal', { seg: 24 })),
    );
  } else if (type === 'fibre') {
    post();
    g.add(lying(kit.cylinder(0.045, 0.2, 'steel', { seg: 24 })), lying(kit.cylinder(0.06, 0.05, 'black', { seg: 24 })));
  } else if (type === 'driver') { // heat-sunk radio amplifier
    g.add(kit.at(kit.box(0.3, 0.07, 0.36, red, 0.01), 0, 0.045, 0));
    for (let i = 0; i < 7; i++) g.add(kit.at(kit.box(0.3, 0.13, 0.018, red, 0), 0, 0.14, -0.15 + i * 0.05));
  }
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  return g;
}

/** Thin straight beams along a polyline, all in one mesh. */
export function pathLight(kit, lines, r, color, opacity = 0.9) {
  const rods = lines.flatMap((pts) => pts.slice(1).map((p, i) => kit.rod(pts[i], p, r, 'steel', 8)));
  rods.forEach((o) => { o.updateMatrix(); o.geometry.applyMatrix4(o.matrix); });
  const m = new kit.THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: kit.THREE.AdditiveBlending, depthWrite: false });
  const o = kit.mesh(kit.mergeGeometries(rods.map((x) => x.geometry)), m);
  o.castShadow = false;
  o.receiveShadow = false;
  return o;
}

/** Two-storey beam-steering module. The light leaves along +x at height MID; turn it round for the other side. */
function steering(kit, red, color, seed) {
  const g = new kit.THREE.Group();
  const paths = [];
  const rand = seeded(seed);
  const tiers = [{ y: MID - 0.24 - 1.0, flip: -1 }, { y: MID - 0.24, flip: 1 }];
  tiers.forEach(({ y, flip }, tier) => {
    const board = kit.group(kit.at(kit.box(1.5, 0.07, 2.5, 'aluminium', 0.02), 0, -0.035, 0));
    const holes = [];
    for (let x = -0.65; x < 0.7; x += 0.13) for (let z = -1.15; z < 1.2; z += 0.13) holes.push({ p: [x, 0.0012, z] });
    const dots = kit.instances(new kit.THREE.CircleGeometry(0.013, 6).rotateX(-Math.PI / 2), 'black', holes);
    dots.castShadow = false;
    board.add(dots);
    const corners = [[-0.52, -0.95], [-0.52, 0.86], [0.02, 0.86], [0.02, -0.78], [0.5, -0.78], [0.5, 0], [0.95, 0]].map(([x, z]) => [x, z * flip]);
    for (let i = 1; i < corners.length - 1; i++) {
      const [a, b, c] = [corners[i - 1], corners[i], corners[i + 1]];
      const unit = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
      const [u, v] = [unit(a, b), unit(b, c)];
      const n = [v[0] - u[0], v[1] - u[1]];
      board.add(optic(kit, red, i === 5 && tier === 1 ? 'cube' : 'mirror', b[0] - n[0] * 0.02, b[1] - n[1] * 0.02, Math.atan2(n[0], n[1])));
    }
    const q = Math.PI / 2;
    [['fibre', -0.52, -1.0, q], ['iso', -0.52, -0.5, q], ['lens', -0.52, 0.0, q], ['cube', -0.52, 0.4, 0], ['aod', 0.02, 0.5, q], ['lens', 0.02, 0.2, q],
      ['aod', 0.02, -0.08, q], ['lens', 0.02, -0.42, q], ['lens', 0.26, -0.78, 0], ['driver', -0.22, 0.05, 0], ['cube', 0.5, -0.4, 0], ['driver', 0.5, 0.62, 0],
      ['iso', 0.45, 1.02, 0.1], ['mirror', -0.25, -0.95, 0.6 + rand()], ['lens', -0.25, -0.62, 0.4], ['fibre', 0.3, 0.34, 0.5]]
      .forEach(([k, x, z, a]) => board.add(optic(kit, red, k, x, z * flip, a)));
    board.position.y = y;
    g.add(board);
    paths.push(corners.map(([x, z]) => [x, y + 0.24, z]));
  });
  paths.push([[0.5, tiers[0].y + 0.24, 0], [0.5, MID, 0]]); // lower storey joins the upper one
  [[-0.66, -1.15], [-0.66, 1.15], [0.66, -1.15], [0.66, 1.15]].forEach(([x, z]) => g.add(
    kit.at(kit.cylinder(0.055, tiers[1].y - 0.07 - TOP, 'steel', { seg: 24 }), x, (TOP + tiers[1].y - 0.07) / 2, z),
    kit.at(kit.cylinder(0.09, 0.05, 'black', { seg: 24 }), x, TOP + 0.025, z),
  ));
  return kit.group(bake(kit, g), pathLight(kit, paths, 0.009, color));
}

/** Lens barrel with its front element at the origin, body running along +y. */
function barrel(kit) {
  return bake(kit, kit.group(
    kit.lathe([[0, 0.02], [0.27, 0.02], [0.29, 0.0], [0.31, 0.02], [0.45, 0.36], [0.47, 0.38], [0.47, 0.5]], 'aluminium'),
    kit.lathe([[0.47, 0.5], [0.49, 0.51], [0.49, 0.72], [0.47, 0.73]], 'black', 60),
    kit.lathe([[0.45, 0.73], [0.46, 0.74], [0.46, 0.8], [0.45, 0.81]], 'gold'),
    kit.lathe([[0.45, 0.8], [0.47, 0.82], [0.47, 1.12], [0.45, 1.14], [0.38, 1.16], [0.38, 1.3], [0.34, 1.32], [0, 1.32]], 'aluminium'),
    kit.at(kit.sphere(0.4, 'sapphire', 40), 0, 0.31, 0), // only its cap shows, as the curved front element
    kit.at(kit.torus(0.38, 0.014, 'steel', 64), 0, 1.24, 0),
  ));
}

/** Barrel on its focusing stage. side −1 is the left, infrared lens; +1 the right, blue lens. */
function lensStage(kit, side) {
  const b = barrel(kit);
  b.position.set(side * 0.42, MID, 0);
  b.rotation.z = -side * (Math.PI / 2);
  const x = side * 1.12;
  const h = MID - 0.52 - TOP;
  const base = bake(kit, kit.group(
    kit.at(kit.box(0.44, 0.1, 0.86, 'black', 0.02), x, MID - 0.47, 0), kit.at(kit.box(0.4, 0.09, 0.74, 'steel', 0.015), x, MID - 0.57, 0),
    kit.at(kit.box(0.46, 0.09, 0.74, 'black', 0.015), x, MID - 0.67, 0), kit.at(kit.box(0.3, h - 0.3, 0.46, 'aluminium', 0.04), x, TOP + (h - 0.3) / 2, 0),
    kit.at(kit.box(0.62, 0.08, 0.72, 'aluminium', 0.02), x, TOP + 0.04, 0), kit.rod([x, MID - 0.57, 0.36], [x, MID - 0.57, 0.52], 0.045, 'brass'),
    kit.rod([x, MID - 0.67, 0.36], [x, MID - 0.67, 0.5], 0.045, 'brass'),
  ));
  return kit.group(b, base);
}

/** The two-chamber cell on its pumping stack, with the lower chamber's magnets. */
function vacuumCell(kit) {
  const solid = bake(kit, kit.group(
    kit.at(kit.box(0.7, 0.055, 0.7, 'silicon', 0.006), 0, -0.055, 0), kit.at(kit.box(0.62, 0.06, 0.62, 'silicon', 0.006), 0, -0.98, 0),
    kit.at(kit.cylinder(0.46, 0.1, 'steel'), 0, -1.06, 0), kit.at(kit.cylinder(0.43, 0.03, 'copper'), 0, -1.12, 0),
    kit.at(kit.cylinder(0.46, 0.1, 'steel'), 0, -1.185, 0), kit.at(kit.cylinder(0.22, 0.3, 'steel'), 0, -1.36, 0),
    kit.rod([0, -1.34, 0], [0, -1.34, -0.7], 0.13, 'steel', 32), kit.at(kit.box(0.7, 0.62, 0.44, 'steelBrushed', 0.05), 0, -1.17, -0.95),
    kit.at(kit.box(0.74, 0.36, 0.3, 'black', 0.03), 0, -1.17, -0.95), kit.rod([0.36, -1.0, -0.95], [0.56, -1.0, -0.95], 0.05, 'ceramic'),
    // caesium source: a pale gold bead in a glass finger, and its two feed wires
    kit.at(kit.lathe([[0, -0.05], [0.04, -0.03], [0.05, 0], [0.035, 0.03], [0, 0.04]], 'gold', 32), 0.12, -0.84, 0.08),
    kit.rod([0.12, -0.95, 0.08], [0.12, -0.87, 0.08], 0.01, 'gold'),
    ...[[-1, 0], [1, 0], [0, -1], [0, 1]].flatMap(([a, b]) => { // bar magnets steer the cold stream up the middle
      const s = a || b;
      return [kit.at(kit.box(a ? 0.07 : 0.12, 0.66, a ? 0.12 : 0.07, 'black', 0.012), a * 0.37 + (b ? s * 0.37 : 0), -0.52, b * 0.37 - (a ? s * 0.37 : 0))];
    }),
  ));
  const bolts = kit.instances(new kit.THREE.CylinderGeometry(0.026, 0.026, 0.26, 6), 'steel', Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { p: [Math.cos(a) * 0.4, -1.12, Math.sin(a) * 0.4] };
  }));
  const ground = kit.paint(0xd4e3ff, { roughness: 0.2, emissive: 0.28, opacity: 0.75 }); // ground glass edges catch the light
  const frame = (w, y0, y1) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b], i, all) => {
    const [c, d] = all[(i + 1) % 4];
    const at = (p, q, y) => [p * w, y, q * w];
    return [kit.rod(at(a, b, y0), at(a, b, y1), 0.0085, ground, 6), kit.rod(at(a, b, y1), at(c, d, y1), 0.0085, ground, 6), kit.rod(at(a, b, y0), at(c, d, y0), 0.0085, ground, 6)];
  });
  const edges = bake(kit, kit.group(...frame(0.33, -0.025, 1.115), ...frame(0.29, -0.95, -0.08)));
  const upper = kit.group(edges, kit.at(kit.glassCell(0.66, 1.14, 0.66), 0, 0.545, 0), kit.at(kit.glassCell(0.54, 1.03, 0.54), 0, 0.54, 0));
  const lower = kit.group(kit.at(kit.glassCell(0.58, 0.87, 0.58), 0, -0.515, 0), kit.at(kit.glassCell(0.48, 0.86, 0.48), 0, -0.515, 0));
  return kit.group(solid, bolts, upper, lower);
}

/** Coil pair and the ring that carries the cooling-light launchers. Six directions, all aimed at the atoms. */
const AIMS = [[1, 1, 0], [-1, 1, 0], [-1, -1, 0], [1, -1, 0], [0, -0.55, 1], [0, 0.55, -1]].map((v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
});
function trapOptics(kit) {
  const fibre = kit.paint(0xf0b63c, { roughness: 0.45 });
  const g = new kit.THREE.Group();
  const winding = Array.from({ length: 50 }, (_, i) => [0.985 + 0.012 * Math.abs(Math.sin((i / 49) * Math.PI * 9)), -0.075 + (i / 49) * 0.15]);
  [-1, 1].forEach((s) => g.add(
    kit.at(kit.lathe([[0.8, -0.1], [1.03, -0.1], [1.03, -0.078], [0.9, -0.078], [0.9, 0.078], [1.03, 0.078], [1.03, 0.1], [0.8, 0.1], [0.8, -0.1]], 'black', 96), 0, MID + s * 0.66, 0),
    kit.at(kit.lathe(winding, 'copper', 96), 0, MID + s * 0.66, 0),
  ));
  [[0.72, 0.72], [-0.72, 0.72], [0.72, -0.72], [-0.72, -0.72]].forEach(([x, z]) => g.add(kit.rod([x * 0.93, TOP, z * 0.93], [x * 0.93, MID + 0.6, z * 0.93], 0.032, 'steel')));
  const ring = kit.lathe([[1.52, -0.06], [1.7, -0.06], [1.72, -0.04], [1.72, 0.04], [1.7, 0.06], [1.52, 0.06], [1.5, 0.04], [1.5, -0.04], [1.52, -0.06]], 'aluminium', 128);
  ring.rotation.x = Math.PI / 2;
  g.add(kit.at(ring, 0, MID, -0.72));
  [-1, 1].forEach((s) => g.add(kit.at(kit.box(0.22, 0.62, 0.3, 'aluminium', 0.03), s * 0.95, TOP + 0.3, -0.72)));
  const up = new kit.THREE.Vector3(0, 1, 0);
  AIMS.forEach((d, i) => {
    const launcher = kit.group(
      kit.lathe([[0, 0], [0.12, 0], [0.15, 0.015], [0.15, 0.1], [0.135, 0.12], [0.135, 0.42], [0.09, 0.46], [0.09, 0.54], [0.03, 0.56], [0.03, 0.66], [0, 0.66]], 'black', 40),
      kit.at(kit.torus(0.145, 0.011, 'brass', 48), 0, 0.105, 0), kit.at(kit.cylinder(0.112, 0.012, 'sapphire', { seg: 32 }), 0, -0.002, 0),
    );
    launcher.quaternion.setFromUnitVectors(up, kit.vec(d));
    launcher.position.set(d[0] * 1.3, MID + d[1] * 1.3, d[2] * 1.3);
    g.add(launcher);
    const at = (r, dz = 0) => [d[0] * r, MID + d[1] * r, d[2] * r + dz];
    if (i < 4) {
      g.add(kit.rod(at(1.6, -0.12), at(1.6, -0.7), 0.045, 'steel'), kit.at(kit.box(0.2, 0.2, 0.09, 'black', 0.02), ...at(1.6, -0.12)));
      const out = Math.sign(d[0]);
      g.add(kit.tube([at(1.94), at(2.15, -0.1), [out * 1.75, MID + d[1] * 1.5, -0.75], [out * 1.35, d[1] > 0 ? 0.4 : -0.8, -1.25], [out * 1.2, TOP + 0.05, -1.4]], 0.017, fibre, { seg: 48 }));
    } else {
      const [x, y, z] = at(1.62);
      g.add(kit.rod([x, y - 0.1, z], [x, TOP, z], 0.04, 'steel'), kit.at(kit.box(0.26, 0.04, 0.26, 'black', 0.01), x, TOP + 0.02, z));
      g.add(kit.tube([at(1.94), [0.12, y - 0.1, z * 1.22], [0.5, TOP + 0.05, z * 1.1], [1.1, TOP + 0.03, z * 0.98]], 0.017, fibre, { seg: 32 }));
    }
  });
  return bake(kit, g);
}

function microwaveHorn(kit) {
  return bake(kit, kit.group(
    kit.lathe([[0.075, 0], [0.085, 0.06], [0.25, 0.42], [0.268, 0.44], [0.268, 0.46], [0.238, 0.46], [0.06, 0.05], [0, 0.04]], 'brass', 64),
    kit.at(kit.cylinder(0.085, 0.14, 'brass'), 0, -0.06, 0), kit.at(kit.cylinder(0.13, 0.03, 'brass'), 0, -0.135, 0),
    kit.at(kit.cylinder(0.085, 0.16, 'steel'), 0, -0.23, 0), kit.rod([0, -0.23, 0.06], [0, -0.23, 0.16], 0.026, 'gold'),
  ));
}

function emccd(kit) {
  const g = kit.group(
    kit.box(0.86, 0.62, 0.62, 'white', 0.06), kit.at(kit.box(0.05, 0.5, 0.5, 'darkMetal', 0.02), -0.44, 0, 0),
    kit.at(kit.box(0.2, 0.4, 0.16, 'aluminium', 0.02), 0.1, -0.5, 0), kit.at(kit.box(0.6, 0.06, 0.5, 'aluminium', 0.015), 0.05, -0.68, 0),
  );
  for (let i = 0; i < 9; i++) g.add(kit.at(kit.box(0.02, 0.56, 0.68, 'black', 0), 0.06 + i * 0.042, 0, 0));
  const snout = kit.lathe([[0, 0], [0.2, 0], [0.22, 0.02], [0.22, 0.12], [0.17, 0.14], [0.17, 0.3], [0.19, 0.31], [0.19, 0.42], [0.17, 0.43], [0.17, 0.62], [0.2, 0.63], [0.2, 0.7], [0.16, 0.7], [0.15, 0.64], [0, 0.64]], 'darkMetal', 48);
  snout.rotation.z = Math.PI / 2;
  const front = kit.at(kit.sphere(0.26, 'sapphire', 32), -0.86, 0, 0);
  front.scale.set(0.35, 0.6, 0.6);
  const band = kit.at(kit.torus(0.195, 0.01, 'brass', 48), -0.8, 0, 0);
  band.rotation.set(0, Math.PI / 2, 0);
  g.add(kit.at(snout, -0.45, 0, 0), front, band);
  return bake(kit, g);
}

function table(kit) {
  const legs = [[-2.95, -1.35], [2.95, -1.35], [-2.95, 1.35], [2.95, 1.35]].flatMap(([x, z]) => [
    kit.at(kit.cylinder(0.17, 0.66, 'aluminium', { seg: 48 }), x, TOP - 0.68, z), kit.at(kit.cylinder(0.2, 0.09, 'black', { seg: 48 }), x, TOP - 0.38, z),
    kit.at(kit.cylinder(0.21, 0.26, 'black', { seg: 48 }), x, TOP - 1.12, z), kit.at(kit.cylinder(0.26, 0.05, 'steel', { seg: 48 }), x, TOP - 1.27, z),
  ]);
  return kit.group(bake(kit, kit.group(kit.at(kit.box(7.1, 0.16, 3.56, 'black', 0.03), 0, TOP - 0.27, 0), ...legs)), kit.at(kit.opticalTable(7.1, 3.56, 'aluminium'), 0, TOP, 0), kit.at(nameplate(kit, LOGO, 1.24), 1.5, TOP - 0.24, 1.8));
}

/** 14 × 16 tweezers in the plane between the lenses, 114 of them holding a qubit. */
function tweezerGrid(kit, pitch = 0.0305, length = 0.62) {
  const spots = [];
  for (let r = 0; r < 14; r++) for (let c = 0; c < 16; c++) spots.push({ y: (r - 6.5) * pitch, z: (c - 7.5) * pitch, held: (r > 1 && r < 12 && c > 1 && c < 13) || (r === 12 && c > 4 && c < 9) });
  const rods = lightRods(kit, waistGeo(kit, 0.0022, 0.0105, 8), spots.map(({ y, z }) => ({ p: [0, y, z], r: [0, 0, Math.PI / 2], s: [1, length, 1] })), TRAP, 0.34, 0.3);
  const held = spots.filter((s) => s.held);
  const atoms = sparks(kit, held.length, ATOM);
  held.forEach(({ y, z }, i) => atoms.put(i, 0, y, z, pitch * 1.15));
  atoms.flush();
  return { object: kit.group(rods, atoms), rods, atoms, held };
}

/* The machine */

export function buildMachine(kit) {
  const { THREE } = kit;
  const redPaint = kit.paint(0xb21f2c, { metalness: 0.5, roughness: 0.38 });
  const bench = kit.group(table(kit), kit.at(kit.floorShadow(4.4, 0.75), 0, TOP - 1.29, 0));
  const cell = vacuumCell(kit);
  const mot = trapOptics(kit);
  const lensL = lensStage(kit, -1);
  const lensR = lensStage(kit, 1);
  const red = kit.group(kit.at(steering(kit, redPaint, TRAP, 5), 0, 0, 0));
  red.position.x = -2.68;
  const blue = kit.group(steering(kit, redPaint, BLUE, 11));
  blue.position.x = 2.68;
  blue.children[0].rotation.y = Math.PI;
  const horn = microwaveHorn(kit);
  horn.position.set(0.44, MID + 1.42, 0.5);
  horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.42, -1, -0.5).normalize());
  const camera = emccd(kit);
  camera.position.set(1.28, TOP + 0.73, 1.22);

  // Light
  const axisRed = kit.beam([-1.75, MID, 0], [-0.5, MID, 0], { color: TRAP, r: 0.05 });
  const axisBlue = kit.beam([1.75, MID, 0], [0.5, MID, 0], { color: BLUE, r: 0.05 });
  red.add(kit.beam([0.94, MID, 0], [1.5, MID, 0], { color: TRAP, r: 0.05 }));
  blue.add(kit.beam([-0.94, MID, 0], [-1.5, MID, 0], { color: BLUE, r: 0.05 }));
  const cooling = AIMS.map((d) => kit.beam([d[0] * 1.3, MID + d[1] * 1.3, d[2] * 1.3], [0, MID, 0], { color: COOL, r: 0.1, k: 0.5 }));
  const halo = kit.glow(COOL, 0.9, 0.5);
  halo.position.y = MID;
  const N = 420;
  const cloud = sparks(kit, N, ATOM, 0.6);
  const rand = seeded(77);
  const shell = Array.from({ length: N }, () => {
    const [u, a, r] = [rand() * 2 - 1, rand() * 6.283, 0.17 * rand() ** 0.8];
    const q = Math.sqrt(1 - u * u);
    return [q * Math.cos(a) * r, u * r * 0.8, q * Math.sin(a) * r, rand() * 6.283];
  });
  const stream = sparks(kit, 90, ATOM, 0.5); // the cold stream from the lower chamber
  const grid = tweezerGrid(kit);
  grid.object.position.y = MID;
  const pair = [kit.beam([0, 0, 0], [0, 1, 0], { color: BLUE, r: 0.0085 }), kit.beam([0, 0, 0], [0, 1, 0], { color: BLUE, r: 0.0085 })];
  const pairRed = [kit.beam([0, 0, 0], [0, 1, 0], { color: 0xff8a5c, r: 0.0085 }), kit.beam([0, 0, 0], [0, 1, 0], { color: 0xff8a5c, r: 0.0085 })];
  const light = kit.group(axisRed, axisBlue, ...cooling, halo, cloud, stream, grid.object, ...pair, ...pairRed);
  cell.add(light);

  // How bright each kind of light is in each chapter: cooling beams, cloud, tweezer grid, aimed gate beams, lens light
  const mood = {
    hero: [0.42, 0.9, 0, 0, 1], bench: [0.4, 0.9, 0, 0, 1], cell: [0, 0.85, 0, 0, 0], mot: [1.05, 1.2, 0, 0, 0],
    array: [0, 0, 1, 0, 0], lenses: [0, 0, 1, 0.9, 1], steer: [0, 0, 0.8, 0.9, 1], camera: [0, 0, 1, 0, 0],
  };
  const now = [...mood.hero];
  const sinkers = [bench, red, blue, camera].map((o) => [o, o.position.y]);
  const targets = [[4, 5], [9, 3], [6, 9], [3, 10], [8, 7]]; // row, column of each pair's first atom
  return {
    object: kit.group(bench, cell, mot, lensL, lensR, red, blue, horn, camera),
    parts: {
      bench: { object: bench, anchor: [-3.2, TOP, 1.75] },
      cell: { object: cell, anchor: [0.33, 0.9, 0.33] },
      mot: { object: mot, explode: [0, 0, 0], anchor: [-1.03, MID + 1.03, 0.1] },
      array: { object: grid.object, anchor: [0, 0.2, 0.22] },
      lensL: { object: lensL, explode: [-0.62, 0, 0], anchor: [-0.8, MID + 0.44, 0.15] },
      lensR: { object: lensR, explode: [0.62, 0, 0] },
      red: { object: red, explode: [-0.75, 0, 0], anchor: [0.02, MID + 0.12, 0.5] },
      blue: { object: blue, explode: [0.75, 0, 0] },
      horn: { object: horn, explode: [0.25, 0.45, 0.2] },
      camera: { object: camera, explode: [0.1, 0, 0.35], anchor: [-0.6, 0.22, 0.05] },
    },
    shots: { // close-ups keep the left third empty, because the words sit there
      hero: { pos: [-3.5, 4.3, 13.4], look: [0, -0.5, 0] },
      bench: { pos: [10.9, 10.4, 3.9], look: [0.1, -0.65, 0], explode: 0 },
      cell: { pos: [1.9, 1.35, 6.1], look: [0, -0.08, 0], hide: ['mot', 'lensL', 'lensR', 'horn', 'camera', 'red', 'blue', 'bench'] },
      mot: { pos: [3.1, 2.3, 7.2], look: [0, 0.4, 0], hide: ['lensL', 'lensR', 'horn', 'camera', 'red', 'blue', 'bench'] },
      array: { pos: [-1.78, 1.12, 0.62], look: [0, MID, 0], hide: ['mot', 'lensL', 'lensR', 'horn', 'camera', 'red', 'blue', 'bench'] },
      lenses: { pos: [5.1, 1.75, 4.6], look: [0, 0.4, 0], explode: 0.75, hide: ['mot', 'horn', 'camera', 'red', 'blue', 'bench'] },
      steer: { pos: [-0.9, 3.1, 5.4], look: [-3.5, 0.05, 0], hide: ['mot', 'horn', 'camera'] },
      camera: { pos: [-2.9, 1.5, 7.3], look: [0.55, -0.35, 0.9], explode: 0.6, hide: ['mot', 'horn', 'lensL', 'lensR', 'red', 'blue', 'bench'] },
    },
    update({ t, dt, chapter }) {
      sinkers.forEach(([o, y]) => { o.position.y = y - Math.abs(o.position.y - y); }); // the page lifts hidden parts away; the heavy ones go down instead
      const want = mood[chapter] || mood.hero;
      now.forEach((v, i) => { now[i] = dt ? kit.damp(v, want[i], 5, dt) : want[i]; });
      const [cool, fog, tweezers, gates, axis] = now;
      cooling.forEach((b) => b.intensity(cool));
      halo.material.opacity = fog * 0.55;
      cloud.level(fog);
      stream.level(fog * 0.9);
      if (fog > 0.01) {
        shell.forEach(([x, y, z, f], i) => {
          const w = 1 + 0.14 * Math.sin(t * 1.7 + f);
          cloud.put(i, x * w, MID + y * w + 0.008 * Math.sin(t * 3 + f * 3), z * w, 0.034);
        });
        cloud.flush();
        for (let i = 0; i < 90; i++) {
          const u = (i / 90 + t * 0.16 + shell[i][3] * 0.02) % 1;
          const spread = 0.02 + 0.05 * (1 - Math.min(1, u * 2));
          stream.put(i, Math.cos(shell[i][3] * 7) * spread, -0.75 + u * 1.25, Math.sin(shell[i][3] * 5) * spread, 0.03 * Math.sin(u * Math.PI) + 0.004);
        }
        stream.flush();
      }
      axisRed.intensity(0.85 * axis);
      axisBlue.intensity(0.8 * axis);
      grid.rods.level(tweezers * 0.36);
      grid.atoms.level(tweezers);
      const beat = Math.max(0, t) * 0.42; // the very first frame can carry a tiny negative time
      const [r, c] = targets[Math.floor(beat) % targets.length];
      const f = beat % 1;
      const k = gates * bump(kit, f, 0.12, 0.32, 0.72, 0.9);
      [0, 1].forEach((i) => {
        const y = MID + (r - 6.5) * 0.0305;
        const z = (c + i - 7.5) * 0.0305;
        pair[i].set([0.44, y, z], [0, y, z]).intensity(k);
        pairRed[i].set([-0.44, y, z], [0, y, z]).intensity(k);
      });
    },
  };
}

/* Making it */

export function buildProcess(kit) {
  const { THREE, ramp } = kit;
  const W = 0.9;
  const H = 1.8;
  const plateGeo = new THREE.BoxGeometry(W, H, 0.08);
  const glass = kit.paint(0xdcebff, { roughness: 0.03, opacity: 0.26 });
  glass.depthWrite = false;
  glass.side = THREE.DoubleSide;
  const film = kit.paint(0x9c6bff, { roughness: 0.05, metalness: 0.4, opacity: 0.001 });
  film.depthWrite = false;
  film.side = THREE.DoubleSide;
  const edge = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
  const edgeGeo = new THREE.EdgesGeometry(plateGeo);
  const filmGeo = new THREE.PlaneGeometry(W * 0.94, H * 0.97).translate(0, 0, 0.0415);
  const walls = [0, 1, 2, 3].map(() => {
    const body = kit.mesh(plateGeo, glass);
    body.castShadow = false;
    return kit.group(body, new THREE.LineSegments(edgeGeo, edge), new THREE.Mesh(filmGeo, film));
  });

  // Step 1: polishing lap, with the interference fringes that show how flat the plate is
  const lap = bake(kit, kit.group(kit.cylinder(1.5, 0.12, 'darkMetal', { seg: 96 }), kit.at(kit.cylinder(1.44, 0.02, kit.paint(0x7c2b36, { roughness: 0.9 }), { seg: 96 }), 0, 0.065, 0), kit.at(kit.torus(1.5, 0.03, 'steel'), 0, 0.05, 0), kit.at(kit.cylinder(0.3, 0.7, 'steel'), 0, -0.4, 0)));
  const grooves = kit.instances(new THREE.BoxGeometry(2.7, 0.006, 0.012), 'black', [0, 1, 2, 3, 4, 5].map((i) => ({ p: [0, 0.077, 0], r: [0, (i / 6) * Math.PI, 0] })));
  lap.add(grooves);
  const fringes = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.98, H * 0.98), new THREE.ShaderMaterial({
    uniforms: { flat_: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float flat_;uniform float k;varying vec2 q;void main(){float b=1.-flat_;float h=b*(4.2*dot(q,q)+1.4*sin(q.x*3.+1.)*q.y)+q.y*(.9+1.2*b);float s=.5+.5*cos(6.2832*h);vec3 c=mix(vec3(1.,.42,.34),vec3(1.,.86,.8),s);gl_FragColor=vec4(c,(.12+.75*s*s)*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false,
  }));

  // Step 2: evaporation source and its plume
  const crucible = kit.group(kit.lathe([[0, 0], [0.3, 0], [0.36, 0.3], [0.3, 0.3], [0.26, 0.08], [0, 0.08]], 'ceramic'), kit.at(kit.torus(0.38, 0.025, 'copper'), 0, 0.12, 0), kit.at(kit.torus(0.385, 0.025, 'copper'), 0, 0.2, 0), kit.at(kit.cylinder(0.27, 0.02, kit.paint(0xffa14a, { emissive: 1.6 })), 0, 0.2, 0));
  const heat = kit.glow(0xffa45c, 1.6, 0.8);
  const plume = sparks(kit, 260, 0xffb98f, 0.6);
  const rand = seeded(31);
  const jets = Array.from({ length: 260 }, () => [rand(), rand() * 6.283, Math.sqrt(rand()), rand()]);
  const carrier = kit.group(kit.torus(1.02, 0.035, 'steel'), kit.at(kit.cylinder(0.05, 0.9, 'steel'), 0, 0.45, 0), ...[0, 1].map((i) => kit.rod([Math.cos(i * 1.571) * 1.02, 0, Math.sin(i * 1.571) * 1.02], [-Math.cos(i * 1.571) * 1.02, 0, -Math.sin(i * 1.571) * 1.02], 0.022, 'steel')));

  // Step 3: silicon frames, lid and the finger jig
  const frame = () => {
    const s = new THREE.Shape([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(new THREE.Path([[-0.38, -0.38], [-0.38, 0.38], [0.38, 0.38], [0.38, -0.38]].map(([x, y]) => new THREE.Vector2(x, y))));
    return kit.mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2), 'silicon');
  };
  const baseFrame = frame();
  const topFrame = frame();
  const lid = kit.group(kit.mesh(new THREE.BoxGeometry(1, 0.08, 1), glass), new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.08, 1)), edge));
  const seamMat = kit.paint(0xff7a3c, { emissive: 1.4, opacity: 0.9 });
  const seam = kit.mesh(kit.mergeGeometries([-1, 1].flatMap((s) => [new THREE.BoxGeometry(1.02, 0.03, 0.1).translate(0, 0, s * 0.45), new THREE.BoxGeometry(0.1, 0.03, 0.8).translate(s * 0.45, 0, 0)])), seamMat);
  const ions = sparks(kit, 72, 0xffc27a, 0.8);
  const fingers = [];
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < 9; i++) {
      const u = -0.44 + i * 0.11;
      const s = k % 2 ? 1 : -1;
      fingers.push(k < 2 ? { p: [u, -0.36, s * 0.47], r: [s * 0.08, 0, 0] } : { p: [s * 0.47, -0.36, u], r: [0, 0, -s * 0.08], s: [0.4, 1, 2.5] });
    }
  }
  const jig = kit.group(bake(kit, kit.group(kit.at(kit.box(1.26, 0.2, 1.26, 'aluminium', 0.03), 0, 0.02, 0), kit.at(kit.box(1.02, 0.12, 1.02, 'steel', 0.02), 0, -0.11, 0), kit.at(kit.cylinder(0.12, 1.6, 'steel'), 0, 0.9, 0), kit.at(kit.cylinder(0.2, 0.08, 'black'), 0, 0.16, 0))), kit.instances(new THREE.BoxGeometry(0.085, 0.44, 0.034), 'steel', fingers));

  // Step 4: pumping stack, heaters, gas
  const stack = kit.group(bake(kit, kit.group(kit.at(kit.cylinder(0.72, 0.14, 'steel'), 0, -0.07, 0), kit.at(kit.cylinder(0.68, 0.03, 'copper'), 0, -0.155, 0), kit.at(kit.cylinder(0.72, 0.14, 'steel'), 0, -0.24, 0), kit.at(kit.cylinder(0.3, 0.6, 'steel'), 0, -0.6, 0))), kit.instances(new THREE.CylinderGeometry(0.036, 0.036, 0.4, 6), 'steel', Array.from({ length: 16 }, (_, i) => ({ p: [Math.cos(i * 0.3927) * 0.64, -0.155, Math.sin(i * 0.3927) * 0.64] }))));
  const hot = kit.paint(0xff4a12, { emissive: 1 });
  const heaters = kit.group(...[0, 1, 2, 3].flatMap((i) => {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    const [x, z] = [Math.cos(a) * 1.35, Math.sin(a) * 1.35];
    return [kit.at(kit.cylinder(0.05, 2.1, hot, { seg: 24 }), x, 0, z), kit.at(kit.cylinder(0.08, 0.14, 'ceramic', { seg: 24 }), x, 1.1, z), kit.at(kit.cylinder(0.08, 0.14, 'ceramic', { seg: 24 }), x, -1.1, z)];
  }), kit.at(kit.torus(1.35, 0.03, 'steel'), 0, 1.2, 0), kit.at(kit.torus(1.35, 0.03, 'steel'), 0, -1.2, 0));
  const warmth = kit.glow(0xff6a3c, 4.6, 0);
  const gas = sparks(kit, 150, 0xffe0d0, 0.8);
  const motes = Array.from({ length: 150 }, () => [rand() - 0.5, rand(), rand() - 0.5, rand() * 6.283, rand()]);
  const bead = kit.at(kit.lathe([[0, -0.08], [0.09, -0.05], [0.12, 0], [0.08, 0.05], [0, 0.07]], 'gold'), 0.16, -0.78, 0.12);

  // Step 5: the lenses and the shared focus
  const lenses = [-1, 1].map((s) => { const b = barrel(kit); b.scale.setScalar(1.35); b.rotation.z = -s * (Math.PI / 2); return b; });
  const cone = waistGeo(kit, 0.012, 0.36, 40);
  const cones = [lightRods(kit, cone, [{ p: [0, 0, 0], r: [0, 0, Math.PI / 2], s: [1, 1.3, 1] }], TRAP, 0.5, 0.02), lightRods(kit, cone, [{ p: [0, 0, 0], r: [0, 0, Math.PI / 2], s: [0.94, 1.3, 0.94] }], BLUE, 0.4, 0.02)];
  const grid = tweezerGrid(kit, 0.036, 0.7);

  // Step 6: the bench gathers round the cell, using the machine's own parts
  const redPaint = kit.paint(0xb21f2c, { metalness: 0.5, roughness: 0.38 });
  const rig = new THREE.Group();
  rig.scale.setScalar(1.4);
  rig.position.y = -MID * 1.4;
  const slab = table(kit);
  const left = kit.group(steering(kit, redPaint, TRAP, 5));
  const right = kit.group(steering(kit, redPaint, BLUE, 11));
  right.children[0].rotation.y = Math.PI;
  const coils = trapOptics(kit);
  const horn = microwaveHorn(kit);
  horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.42, -1, -0.5).normalize());
  const cam = emccd(kit);
  rig.add(slab, left, right, coils, horn, cam);
  const cooling = AIMS.map((d) => kit.beam([d[0] * 1.82, d[1] * 1.82, d[2] * 1.82], [0, 0, 0], { color: COOL, r: 0.13 }));

  const object = kit.group(...walls, lap, fringes, crucible, heat, plume, carrier, baseFrame, topFrame, lid, seam, ions, jig, stack, heaters, warmth, gas, bead, ...lenses, ...cones, grid.object, rig, ...cooling);
  const [pA, pB, pC] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [qA, qB, qC] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
  const e = new THREE.Euler();
  const show = (o, on) => { o.visible = on; };

  return {
    object,
    camera: { pos: [2.6, 2.6, 4.6], look: [0, 0, 0] },
    shots: [
      { pos: [1.7, 3.1, 3.7], look: [0, 0.0, 0.05] },
      { pos: [0.8, 0.9, 6.6], look: [0, 0.12, 0] },
      { pos: [2.5, 2.3, 4.7], look: [0, 0.42, 0] },
      { pos: [2.1, 0.9, 5.7], look: [0, -0.18, 0] },
      { pos: [1.7, 1.5, 5.5], look: [0, 0, 0] },
      { pos: [-4.6, 5.2, 14.6], look: [0, -0.9, 0] },
    ],
    update({ s, t }) {
      const coat = ramp(s, 1.02, 1.28); // plates leave the lap for the coater
      const box = ramp(s, 2.02, 2.32); // and close into a cell
      walls.forEach((w, i) => {
        // on the lap (first plate) or waiting behind it
        if (i === 0) { pA.set(0.06 * Math.sin(s * 25), 0.13, 0.06 * Math.cos(s * 25)); e.set(-Math.PI / 2, 0, 0.25 * Math.sin(s * 9)); } else { pA.set(-0.5 + i * 0.26, 0.55, -2.1 - i * 0.1); e.set(-0.12, 0, 0); }
        qA.setFromEuler(e);
        const a = (i / 4) * Math.PI * 2 + s * 3.2;
        pB.set(Math.sin(a) * 0.92, 0.75, Math.cos(a) * 0.92);
        e.set(0.62, a + Math.PI, 0, 'YXZ');
        qB.setFromEuler(e);
        const f = (i / 4) * Math.PI * 2;
        pC.set(Math.sin(f) * (W / 2 - 0.04), 0, Math.cos(f) * (W / 2 - 0.04));
        e.set(0, f + Math.PI, 0, 'YXZ');
        qC.setFromEuler(e);
        w.position.copy(pA).lerp(pB, coat).lerp(pC, box);
        w.position.y += Math.sin(coat * Math.PI) * 0.4;
        w.quaternion.copy(qA).slerp(qB, coat).slerp(qC, box);
        w.scale.x = kit.lerp(1, 0.94, box);
      });
      film.opacity = ramp(s, 1.32, 1.9) * kit.lerp(0.42, 0.13, box);

      show(lap, s < 1.3);
      lap.position.y = -ramp(s, 1.02, 1.3) * 3;
      grooves.rotation.y = s * 14;
      show(fringes, s < 1.08);
      fringes.position.copy(walls[0].position);
      fringes.position.y += 0.044;
      fringes.quaternion.copy(walls[0].quaternion);
      fringes.material.uniforms.flat_.value = ramp(s, 0.05, 0.85);
      fringes.material.uniforms.k.value = 1 - ramp(s, 1, 1.08);

      const steam = bump(kit, s, 1.2, 1.36, 2.0, 2.14);
      show(crucible, s > 1.02 && s < 2.3);
      crucible.position.y = -1.45 - (1 - ramp(s, 1.04, 1.24)) * 1.6 - ramp(s, 2.04, 2.3) * 2;
      show(carrier, s > 1.02 && s < 2.3);
      carrier.position.y = 1.55 + (1 - ramp(s, 1.04, 1.24)) * 1.6 + ramp(s, 2.04, 2.3) * 2.6;
      carrier.rotation.y = -s * 3.2;
      heat.position.set(0, crucible.position.y + 0.32, 0);
      heat.material.opacity = steam * 0.9;
      show(heat, steam > 0.01);
      plume.level(steam);
      if (steam > 0.004) {
        jets.forEach(([u, a, r, w], i) => {
          const k = (u + t * (0.28 + 0.1 * w) + s) % 1;
          const spread = 0.1 + r * k * 1.15;
          plume.put(i, Math.cos(a) * spread, -1.2 + k * 2.25, Math.sin(a) * spread, 0.05 * (1 - k * 0.5) * Math.min(1, (1 - k) * 5));
        });
        plume.flush();
      }

      const closed = s > 2.02;
      const drop = (a, b) => (1 - ramp(s, a, b));
      [baseFrame, topFrame, lid].forEach((o) => show(o, closed));
      baseFrame.position.y = -H / 2 - 0.05 - drop(2.05, 2.28) * 2.2;
      topFrame.position.y = H / 2 + drop(2.18, 2.42) * 2.4;
      lid.position.y = H / 2 + 0.09 + drop(2.26, 2.5) * 2.6;
      const press = bump(kit, s, 2.42, 2.62, 3.04, 3.2);
      show(jig, s > 2.3 && s < 3.22);
      jig.position.y = H / 2 + 0.13 + 0.58 + (1 - press) * 2.2;
      const fuse = bump(kit, s, 2.62, 2.78, 3.0, 3.1);
      seamMat.emissiveIntensity = fuse * 2.2;
      seamMat.opacity = fuse * 0.9;
      show(seam, fuse > 0.01);
      seam.position.y = H / 2 + 0.05;
      ions.level(fuse);
      if (fuse > 0.004) {
        for (let i = 0; i < 72; i++) {
          const [x, y, z, , k] = motes[i];
          const u = (y + t * 0.35 + s * 2) % 1;
          const along = (x + z) * 0.48;
          const s4 = i % 4;
          ions.put(i, s4 < 2 ? along : (s4 === 2 ? 0.45 : -0.45), H / 2 + 0.06 + u * 0.16, s4 < 2 ? (s4 ? 0.45 : -0.45) : along, 0.045 * Math.sin(u * Math.PI) * (0.6 + k));
        }
        ions.flush();
      }

      const oven = bump(kit, s, 3.18, 3.36, 4.0, 4.14);
      show(stack, s > 3.03);
      stack.position.y = -H / 2 - 0.05 - drop(3.06, 3.24) * 1.6;
      show(heaters, s > 3.03 && s < 4.22);
      heaters.position.y = (1 - bump(kit, s, 3.06, 3.24, 4.02, 4.2)) * 3.4;
      hot.emissiveIntensity = 0.1 + oven * 0.95;
      warmth.material.opacity = oven * 0.42;
      show(warmth, oven > 0.01);
      gas.level(bump(kit, s, 3.14, 3.28, 4.0, 4.08));
      if (gas.visible) {
        const left_ = 1 - ramp(s, 3.36, 3.85) * 0.93; // fewer molecules as pumping goes on
        motes.forEach(([x, y, z, f, k], i) => {
          const on = kit.clamp((left_ - i / 150) * 12);
          const sink = (1 - on) * 1.2;
          const wob = 0.09 * oven;
          gas.put(i, x * 0.66 * (1 - sink * 0.6) + wob * Math.sin(t * 5 + f), (y - 0.5) * 1.6 - sink * 0.9, z * 0.66 * (1 - sink * 0.6) + wob * Math.cos(t * 4.3 + f * 2), 0.055 * on * (0.6 + k * 0.6));
        });
        gas.flush();
      }
      const gold = ramp(s, 3.84, 3.96);
      show(bead, gold > 0.01);
      bead.scale.setScalar(Math.max(0.01, gold));

      const focus = ramp(s, 4.14, 4.6);
      show(lenses[0], s > 4.02);
      show(lenses[1], s > 4.02);
      lenses.forEach((b, i) => { b.position.x = (i ? 1 : -1) * (0.56 + (1 - focus) * 3.2); });
      const lit = ramp(s, 4.6, 4.78);
      const later = 1 - ramp(s, 5.0, 5.2);
      cones[0].level(lit * 0.42 * later);
      cones[1].level(lit * 0.36 * later);
      grid.rods.level(ramp(s, 4.78, 4.95) * 0.3 * later);
      grid.atoms.level(ramp(s, 4.8, 4.98) * later);

      show(rig, s > 5);
      if (s > 5) {
        const from = (a, b) => (1 - ramp(s, a, b));
        slab.position.y = -from(5.02, 5.28) * 5;
        left.position.x = -2.68 - from(5.2, 5.46) * 5;
        right.position.x = 2.68 + from(5.3, 5.56) * 5;
        coils.position.y = from(5.46, 5.68) * 5;
        horn.position.set(0.44, MID + 1.42 + from(5.6, 5.78) * 4, 0.5);
        cam.position.set(1.28, TOP + 0.73, 1.22 + from(5.66, 5.84) * 5);
      }
      const on = ramp(s, 5.86, 5.98);
      cooling.forEach((b) => b.intensity(on * 0.75));
    },
  };
}

/* How it computes */

export function buildCore(kit) {
  const { THREE, ramp, clamp, lerp } = kit;
  const D = 0.8; // spacing between traps
  const X = (c) => (c - 2.5) * D;
  const Z = (r) => (r - 2.5) * D;
  // Rows 0 and 5 are the reserve, rows 1 to 4 compute, as in figure 1 of arXiv 2408.08288
  const gaps = [[1, 1], [2, 4], [2, 2], [3, 0], [3, 3], [4, 2], [4, 5]];
  const spares = [[0, 1], [0, 5], [0, 3], [5, 0], [5, 4], [5, 2], [5, 5]];
  const lanes = [1.5, 4.5, 2.5, 0.5, 3.5, 2.5, 4.5]; // column of the gap each spare travels along
  const atoms = [];
  for (let r = 1; r < 5; r++) for (let c = 0; c < 6; c++) if (!gaps.some(([a, b]) => a === r && b === c)) atoms.push({ r, c, r0: r, c0: c, move: -1 });
  gaps.forEach(([r, c], i) => atoms.push({ r, c, r0: spares[i][0], c0: spares[i][1], move: i }));
  atoms.push({ r: 0, c: 0, r0: 0, c0: 0, move: -1, idle: true });
  const N = atoms.length;
  const find = (r, c) => atoms.findIndex((a) => a.r === r && a.c === c);

  const sites = [];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) sites.push([X(c), Z(r)]);
  const rods = lightRods(kit, waistGeo(kit, 0.03, 0.17, 14), sites.map(([x, z]) => ({ p: [x, 0, z], s: [1, 2.6, 1] })), TRAP, 0.3, 0.45);
  const glow = sparks(kit, N, ATOM);
  const arrows = kit.instances(arrowGeo(kit), kit.paint(0xffffff, { roughness: 0.35, emissive: 0 }), Array.from({ length: N }, () => ({ p: [0, 0, 0], c: 0xffffff })));
  arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  arrows.frustumCulled = false;
  const mover = lightRods(kit, waistGeo(kit, 0.05, 0.24, 18), Array.from({ length: 4 }, () => ({ p: [0, -9, 0] })), 0xff9a5a, 0.75, 0.4);

  // Step 1: atoms falling in
  const rain = sparks(kit, 220, ATOM, 0.7);
  const rand = seeded(913);
  const drops = Array.from({ length: 220 }, () => [(rand() - 0.5) * 3.2, rand(), (rand() - 0.5) * 3.2, rand() * 6.283]);
  const fog = kit.glow(COOL, 5.2, 0);
  fog.position.y = 2.1;

  // Step 2: microwaves over everything, blue light on one
  const waves = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 6.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, w: { value: 0 }, c: { value: new THREE.Color(0xffcdb8) } },
    vertexShader: 'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float k;uniform float w;uniform vec3 c;varying vec2 q;void main(){vec2 d=q-vec2(-3.1,0.);float r=length(d);float s=pow(.5+.5*sin(r*5.2-w),3.);float a=s*exp(-r*.13)*smoothstep(.15,.7,r)*smoothstep(.55,.95,d.x/max(r,.001))*smoothstep(4.2,2.6,q.x)*smoothstep(3.2,2.2,abs(q.y));gl_FragColor=vec4(c,a*.85*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  const horn = microwaveHorn(kit);
  horn.scale.setScalar(1.7);
  horn.rotation.z = -Math.PI / 2;
  horn.position.set(-3.75, 0, 0);
  const single = kit.beam([0, 0, 0], [0, 1, 0], { color: BLUE, r: 0.07 });

  // Steps 3 and 4: aimed pairs of beams, red from above and blue from below
  const PAIRS = 8;
  const pulse = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
  const aimRed = lightRods(kit, pulse, Array.from({ length: PAIRS }, () => ({ p: [0, -9, 0] })), 0xff6a4a, 1, 0.3);
  const aimBlue = lightRods(kit, pulse, Array.from({ length: PAIRS }, () => ({ p: [0, -9, 0] })), BLUE, 1, 0.3);
  // Rydberg state: points drawn from the radial shells of an s orbital (8s here; the real one is 69s)
  const M = 900;
  const orbital = sparks(kit, M * 2, 0xff8f78, 0);
  const radial = (r) => { // unnormalised |R(r)·r|² for n = 8, l = 0
    const n = 8;
    const x = (2 * r) / n;
    let [a, b] = [1, 2 - x];
    for (let k = 1; k < n - 1; k++) [a, b] = [b, ((2 * k + 2 - x) * b - (k + 1) * a) / (k + 1)];
    return (r * Math.exp(-x / 2) * b) ** 2;
  };
  let top = 0;
  for (let r = 0; r < 150; r += 0.2) top = Math.max(top, radial(r));
  const cloud = [];
  while (cloud.length < M) {
    const r = rand() * 150;
    if (rand() * top < radial(r)) {
      const u = rand() * 2 - 1;
      const a = rand() * 6.283;
      const q = Math.sqrt(1 - u * u);
      cloud.push([(q * Math.cos(a) * r) / 125, (u * r) / 125, (q * Math.sin(a) * r) / 125]);
    }
  }
  const reach = new THREE.Mesh(new THREE.SphereGeometry(1.12, 48, 32), new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, c: { value: new THREE.Color(0xffa08a) } },
    vertexShader: 'varying vec3 n;varying vec3 e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform float k;uniform vec3 c;varying vec3 n;varying vec3 e;void main(){float f=1.-abs(dot(normalize(n),normalize(e)));gl_FragColor=vec4(c,(pow(f,3.)*.75+.03)*k);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const links = lightRods(kit, pulse, Array.from({ length: 4 }, () => ({ p: [0, -9, 0] })), 0xffe2d6, 0.8, 0.12);

  // Step 5: photons, collecting lens, picture
  const ones = atoms.map((a, i) => !a.idle && [1, 2, 5, 6, 8, 11, 12, 15, 17, 19, 22].includes(i));
  const flash = sparks(kit, 260, 0xffb08c, 0.8);
  const lit = atoms.map((_, i) => i).filter((i) => ones[i]);
  const rays = Array.from({ length: 260 }, (_, i) => [lit[i % lit.length], rand(), rand() * 6.283, Math.sqrt(rand())]);
  const optic_ = kit.group(kit.lathe([[0, -0.26], [0.9, -0.18], [1.7, 0], [0.9, 0.18], [0, 0.26]], 'glass'), kit.torus(1.76, 0.07, 'black'), kit.at(kit.torus(1.76, 0.03, 'brass'), 0, 0.09, 0));
  optic_.position.y = 1.75;
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    map: kit.texture(48, 48, (g) => {
      for (let y = 0; y < 48; y++) {
        for (let x = 0; x < 48; x++) {
          let v = 0.1 + rand() * 0.1;
          lit.forEach((i) => { v += (0.9 + 0.2 * rand()) * Math.exp(-(((x - 4 - atoms[i].c * 8) ** 2) + ((y - 4 - atoms[i].r * 8) ** 2)) / 2.6); });
          const c = clamp(v);
          g.fillStyle = `rgb(${Math.round(40 + 215 * c)},${Math.round(16 + 214 * c ** 1.4)},${Math.round(24 + 190 * c ** 1.7)})`;
          g.fillRect(x, y, 1, 1);
        }
      }
    }),
  }));
  photo.material.map.magFilter = THREE.NearestFilter;
  photo.position.set(0, 3.55, -0.9);
  photo.rotation.x = -0.5;
  const wash = kit.beam([-4.4, 0, 0], [4.4, 0, 0], { color: 0xff7a5a, r: 2.1, k: 0 });

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const tone = new THREE.Color();
  const mix = new THREE.Color();
  const pose = (mesh, i, x, y, z, sx, sy, sz) => { dummy.position.set(x, y, z); dummy.quaternion.identity(); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); };
  const lay = (mesh, i, x0, x1, z, r) => { dummy.position.set((x0 + x1) / 2, 0, z); dummy.rotation.set(0, 0, Math.PI / 2); dummy.scale.set(r, Math.abs(x1 - x0), r); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); };
  const spin = (i, x, y, z, theta, phi, size, hex) => {
    dir.set(Math.sin(theta) * Math.cos(phi), Math.cos(theta), -Math.sin(theta) * Math.sin(phi));
    dummy.position.set(x, y, z);
    dummy.quaternion.setFromUnitVectors(up, dir);
    dummy.scale.setScalar(Math.max(size, 1e-4));
    dummy.updateMatrix();
    arrows.setMatrixAt(i, dummy.matrix);
    arrows.setColorAt(i, tone.set(hex));
  };
  /** Point along a list of corner points, eased at both ends. */
  const along = (pts, u) => {
    const k = ramp(u, 0, 1) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(k));
    return [lerp(pts[i][0], pts[i + 1][0], k - i), lerp(pts[i][1], pts[i + 1][1], k - i)];
  };
  // Block A travels lanes to stand beside block B, stretching on the way
  const blockA = [[1, 0, 3, 2], [1, 1, 3, 5], [2, 0, 4, 2], [2, 1, 4, 5]].map(([r, c, r1, c1]) => ({
    i: find(r, c), path: [[X(c), Z(r)], [X(c + 0.5), Z(r + 0.5)], [X(c + 0.5), Z(r1 - 0.5)], [X(c1 - 0.5), Z(r1 - 0.5)], [X(c1), Z(r1)]],
  }));
  const blockB = [[3, 3], [3, 4], [4, 3], [4, 4]].map(([r, c]) => find(r, c));
  const target = find(2, 3);
  const duo = [find(2, 2), target];

  const object = kit.group(rods, glow, arrows, mover, rain, fog, waves, horn, single, aimRed, aimBlue, orbital, reach, links, flash, optic_, photo, wash);
  return {
    object,
    camera: { pos: [0, 3.6, 7.6], look: [0, 0, 0] },
    shots: [
      { pos: [1.4, 4.5, 7.0], look: [0, 0.05, 0.1] },
      { pos: [-1.3, 4.0, 7.7], look: [-0.5, -0.1, 0] },
      { pos: [0.9, 1.2, 3.7], look: [0, 0, Z(2)] },
      { pos: [0.4, 4.7, 4.9], look: [0, -0.2, 0.2] },
      { pos: [2.2, 3.0, 9.9], look: [0, 1.7, 0] },
    ],
    update({ t, step, p }) {
      const at = [step === 0, step === 1, step === 2, step === 3, step === 4];
      rods.level(at[2] ? 0.13 : 0.3);
      mover.level(0);
      links.level(0);
      aimRed.level(0);
      aimBlue.level(0);
      single.intensity(0);
      orbital.level(0);
      rain.level(0);
      flash.level(0);
      waves.visible = at[1];
      horn.visible = at[1];
      reach.visible = at[2];
      fog.visible = at[0];
      optic_.visible = at[4];
      photo.visible = at[4];
      wash.intensity(0);

      if (at[0]) {
        const landed = ramp(p, 0.02, 0.3);
        fog.material.opacity = (1 - landed) * 0.55;
        rain.level(1 - ramp(p, 0.24, 0.36));
        if (rain.visible) {
          drops.forEach(([x, y, z, f], i) => { rain.put(i, x + 0.05 * Math.sin(t * 2 + f), 2.9 - y * 1.7 - landed * (2.2 + y), z + 0.05 * Math.cos(t * 1.7 + f), 0.09 * clamp(2.9 - y * 1.7 - landed * (2.2 + y) + 0.6)); });
          rain.flush();
        }
      }
      atoms.forEach((a, i) => {
        let [x, z] = [X(a.c), Z(a.r)];
        let [theta, phi, size, hex, shine, big, y] = [0, 0, 0.5, ZERO, 0.75, 0.42, 0];
        if (at[0]) {
          const land = ramp(p, 0.1 + 0.16 * ((i * 7) % 10) / 10, 0.24 + 0.14 * ((i * 7) % 10) / 10);
          y = (1 - land) * 1.6;
          shine = 0.95 * land;
          hex = ATOM;
          size = 0;
          if (a.move >= 0) {
            const start = 0.4 + a.move * 0.074;
            const u = clamp((p - start) / 0.074);
            const lane = X(lanes[a.move]);
            [x, z] = along([[X(a.c0), Z(a.r0)], [lane, Z(a.r0)], [lane, Z(a.r)], [X(a.c), Z(a.r)]], u);
            if (u > 0 && u < 1) { pose(mover, 0, x, 0, z, 1, 2.8, 1); [1, 2, 3].forEach((k) => pose(mover, k, 0, -9, 0, 1, 1, 1)); mover.instanceMatrix.needsUpdate = true; mover.level(0.85); big = 0.6; }
          }
          const ready = a.idle ? 0 : ramp(p, 0.93, 0.99);
          size = ready * 0.5;
          if (ready > 0.5) hex = ZERO;
        } else if (at[1]) {
          theta = (Math.PI / 2) * ramp(p, 0.1, 0.46);
          if (i === target) phi = Math.PI * ramp(p, 0.6, 0.88);
          hex = theta > 0.4 ? kit.phaseHex(phi) : ZERO;
          if (i === target) big = 0.42 + 0.3 * ramp(p, 0.52, 0.6);
        } else if (at[2]) {
          theta = Math.PI / 2;
          hex = kit.phaseHex(0);
          if (duo.includes(i)) {
            const linked = ramp(p, 0.6, 0.85);
            size = lerp(0.42, 0.17, linked);
            big = 0.5;
          } else { shine = 0.16; size = 0.0; big = 0.3; }
        } else if (at[3]) {
          const mine = blockA.find((b) => b.i === i);
          theta = Math.PI / 2;
          hex = kit.phaseHex(0);
          if (mine) {
            [x, z] = along(mine.path, clamp((p - 0.1) / 0.56));
          } else if (!blockB.includes(i)) { shine = 0; size = 0; }
          if (size) size = lerp(0.5, 0.26, ramp(p, 0.82, 0.98));
        } else {
          const seen = ramp(p, 0.08, 0.4);
          const one = ones[i];
          theta = one ? lerp(Math.PI / 2, Math.PI, ramp(p, 0.04, 0.2)) : lerp(Math.PI / 2, 0, ramp(p, 0.04, 0.2));
          hex = one ? ONE : ZERO;
          shine = one ? 0.75 + 0.35 * seen : lerp(0.75, 0.16, seen);
          big = one ? 0.42 + 0.36 * seen : 0.36;
        }
        if (a.idle) { size = 0; hex = ATOM; shine *= at[0] ? 1 : 0.35; }
        glow.put(i, x, y, z, big);
        glow.tint(i, at[3] ? ATOM : hex, shine);
        spin(i, x, y, z, theta, phi, size, hex);
      });
      glow.flush();
      arrows.instanceMatrix.needsUpdate = true;
      arrows.instanceColor.needsUpdate = true;

      if (at[1]) {
        waves.material.uniforms.k.value = ramp(p, 0.02, 0.12) * (1 - 0.85 * ramp(p, 0.42, 0.52));
        waves.material.uniforms.w.value = t * 5 + p * 30;
        single.set([X(3), -1.9, Z(2)], [X(3), 1.5, Z(2)]).intensity(1.2 * ramp(p, 0.55, 0.62));
      }
      if (at[2]) {
        const on = ramp(p, 0.06, 0.18);
        for (let k = 0; k < PAIRS; k++) {
          const x = k < 2 ? X(2 + k) : 0;
          pose(aimRed, k, x, k < 2 ? 1.05 : -9, Z(2), 0.075, 2.1, 0.075);
          pose(aimBlue, k, x, k < 2 ? -1.05 : -9, Z(2), 0.075, 2.1, 0.075);
        }
        aimRed.instanceMatrix.needsUpdate = true;
        aimBlue.instanceMatrix.needsUpdate = true;
        aimRed.level(on * 1.1);
        aimBlue.level(on * 1.1);
        const swell = ramp(p, 0.18, 0.42);
        const share = 0.5 + 0.34 * Math.sin(t * 1.5); // one excitation, shared by two atoms
        orbital.level(swell * 1.5);
        if (swell > 0.004) {
          for (let k = 0; k < 2; k++) {
            const w = k ? share : 1 - share;
            const a = t * 0.25 * (k ? 1 : -1);
            const [ca, sa] = [Math.cos(a), Math.sin(a)];
            cloud.forEach(([cx, cy, cz], i) => {
              const j = i + k * M;
              orbital.put(j, X(2 + k) + (cx * ca - cz * sa) * swell * 0.72, cy * swell * 0.72, Z(2) + (cx * sa + cz * ca) * swell * 0.72, 0.066);
              orbital.tint(j, 0xff9a80, 0.2 + w * 0.8);
            });
          }
          orbital.flush();
        }
        reach.position.set(0, 0, Z(2));
        reach.material.uniforms.k.value = swell;
        const tie = ramp(p, 0.6, 0.85);
        for (let k = 0; k < 4; k++) lay(links, k, k ? 9 : X(2) + 0.06, k ? 9.1 : X(3) - 0.06, Z(2), 0.05);
        links.instanceMatrix.needsUpdate = true;
        links.level(tie * 0.9);
      }
      if (at[3]) {
        const going = bump(kit, p, 0.04, 0.12, 0.64, 0.74);
        blockA.forEach((b, k) => { const [x, z] = along(b.path, clamp((p - 0.1) / 0.56)); pose(mover, k, x, 0, z, 1, 2.8, 1); });
        mover.instanceMatrix.needsUpdate = true;
        mover.level(going * 0.85);
        const fire = ramp(p, 0.76, 0.84);
        const spots = [[3, 2], [3, 3], [3, 4], [3, 5], [4, 2], [4, 3], [4, 4], [4, 5]];
        spots.forEach(([r, c], k) => {
          pose(aimRed, k, X(c), 0.9, Z(r), 0.06, 1.8, 0.06);
          pose(aimBlue, k, X(c), -0.9, Z(r), 0.06, 1.8, 0.06);
        });
        aimRed.instanceMatrix.needsUpdate = true;
        aimBlue.instanceMatrix.needsUpdate = true;
        aimRed.level(fire);
        aimBlue.level(fire);
        [[3, 2], [3, 4], [4, 2], [4, 4]].forEach(([r, c], k) => lay(links, k, X(c) + 0.06, X(c + 1) - 0.06, Z(r), 0.045));
        links.instanceMatrix.needsUpdate = true;
        links.level(ramp(p, 0.84, 0.97) * 0.85);
      }
      if (at[4]) {
        const on = ramp(p, 0.06, 0.2);
        wash.intensity(on * 0.13);
        flash.level(on);
        if (on > 0.004) {
          rays.forEach(([i, u, a, r], k) => {
            const q = (u + t * 0.33) % 1;
            const spread = Math.min(1, q * 1.7) * r;
            flash.put(k, lerp(X(atoms[i].c), 0, 0.35 * q) + Math.cos(a) * spread * 0.8, q * 1.75, lerp(Z(atoms[i].r), 0, 0.35 * q) + Math.sin(a) * spread * 0.8, 0.085 * Math.sin(Math.min(1, q * 1.05) * Math.PI));
          });
          flash.flush();
        }
        photo.material.opacity = ramp(p, 0.3, 0.62) * 0.96;
      }
    },
  };
}
