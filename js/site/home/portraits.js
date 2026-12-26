// Small sculptures of the six kinds of qubit, one to a canvas. Each builder returns { object, update(t) }.
import * as THREE from 'three';
import { mountView } from '../../core/stage.js';
import { createKit } from '../../core/kit.js';
import { clamp } from '../../core/util.js';

const BLUE = new THREE.Color(0x2456e6);
const ORANGE = new THREE.Color(0xe2571f);
const PALE = new THREE.Color(0xf3efe8);

/** A cross of metal in a moat, swinging between 0 and 1. */
function superconducting(kit) {
  const g = new THREE.Group();
  const arm = (k, w) => [[-w, -k], [w, -k], [w, -w], [k, -w], [k, w], [w, w], [w, k], [-w, k], [-w, w], [-k, w], [-k, -w], [-w, -w]];
  const path = (P, points) => { const p = new P(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
  const slab = (shape, h) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
    return geo.rotateX(-Math.PI / 2);
  };
  const metal = path(THREE.Shape, [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]);
  metal.holes.push(path(THREE.Path, arm(0.99, 0.27).reverse()));
  const film = new THREE.Mesh(slab(metal, 0.05), new THREE.MeshStandardMaterial({ color: 0xd3d8df, metalness: 1, roughness: 0.3 }));
  film.position.y = 0.1;
  const charge = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.55, roughness: 0.28, emissiveIntensity: 0.42 });
  const cross = new THREE.Mesh(slab(path(THREE.Shape, arm(0.86, 0.13)), 0.05), charge);
  cross.position.y = 0.1;
  g.add(kit.box(2.46, 0.2, 2.46, 'silicon', 0.03), film, cross, kit.at(kit.box(0.07, 0.05, 0.17, 'gold', 0.01), 0, 0.125, 0.93));
  g.rotation.set(0, 0.62, 0);
  g.scale.setScalar(0.84);
  return {
    object: g,
    update(t) {
      const z = Math.cos(t * 0.9); // pale halfway, where 0 and 1 are equally likely
      charge.color.copy(PALE).lerp(z > 0 ? BLUE : ORANGE, Math.abs(z) ** 0.7);
      charge.emissive.copy(charge.color);
    },
  };
}

/** Five ions between four gold rods. */
function ion(kit) {
  const g = new THREE.Group();
  const R = 0.66; // the rods sit above, below, in front and behind, so the ions can be seen between them
  [[R, 0], [-R, 0], [0, R], [0, -R]].forEach(([y, z]) => g.add(kit.rod([-1.22, y, z], [1.22, y, z], 0.1, 'gold', 36)));
  [-1.2, 1.2].forEach((x) => {
    const ring = kit.plate(0.86, 0.1, 'ceramic', { inner: 0.4, bevel: 0.02 });
    ring.rotation.z = Math.PI / 2;
    ring.position.x = x;
    g.add(ring);
  });
  const skin = kit.paint(0x2f62ff, { roughness: 0.3, emissive: 0.7 });
  const ions = Array.from({ length: 5 }, () => kit.sphere(0.135, skin, 28));
  const halos = ions.map((o) => { const h = kit.glow(0x5b8cff, 0.7, 0.55); o.add(h); return h; });
  g.add(...ions, kit.beam([0.5, 1.45, 1.5], [-0.5, -1.45, -1.5], { color: 0xff4a3d, r: 0.045, k: 0.8 }));
  g.rotation.set(0.42, 0.62, 0);
  const rest = [-0.78, -0.36, 0, 0.36, 0.78]; // ions push each other apart, so the outer gaps are wider
  return {
    object: g,
    update(t) {
      ions.forEach((o, i) => {
        o.position.set(rest[i] + 0.022 * Math.sin(t * 2.1), 0.012 * Math.sin(t * 3.3 + i * 1.9), 0);
        halos[i].material.opacity = i === 2 ? 0.75 : 0.4;
      });
    },
  };
}

/** Atoms at the waists of a square of laser beams. One is being carried to a new place. */
function atom(kit) {
  const g = new THREE.Group();
  const N = 4;
  const waist = [];
  for (let i = 0; i <= 14; i += 1) { const y = (i / 14) * 2 - 1; waist.push(new THREE.Vector2(0.035 * Math.sqrt(1 + (y / 0.17) ** 2), y * 0.86)); }
  const light = new THREE.MeshBasicMaterial({ color: 0xe8352a, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide });
  const beams = [];
  for (let i = 0; i < N * N; i += 1) beams.push({ p: [((i % N) - 1.5) * 0.56, 0, (Math.floor(i / N) - 1.5) * 0.56] });
  const cones = kit.instances(new THREE.LatheGeometry(waist, 28), light, beams);
  cones.castShadow = false;
  const skin = kit.paint(0xf0552f, { roughness: 0.25, emissive: 0.35 });
  const atoms = beams.filter((_, i) => i !== 5 && i !== 10).map(({ p }) => { const o = kit.sphere(0.105, skin, 24); o.position.set(...p); return o; });
  const mover = kit.sphere(0.105, kit.paint(0x2f62ff, { roughness: 0.25, emissive: 0.5 }), 24);
  g.add(cones, ...atoms, mover);
  g.rotation.set(0.16, 0.4, 0);
  const [from, to] = [beams[5].p, beams[10].p];
  return {
    object: g,
    update(t) {
      atoms.forEach((o, i) => { o.position.y = 0.014 * Math.sin(t * 2.4 + i * 2.1); });
      const s = clamp(Math.sin(t * 0.7) * 1.6, -1, 1) * 0.5 + 0.5;
      const k = s * s * (3 - 2 * s);
      mover.position.set(from[0] + (to[0] - from[0]) * k, 0.42 * Math.sin(Math.PI * k), from[2] + (to[2] - from[2]) * k);
    },
  };
}

/** One electron, drawn large, wobbling like a top above the gates that hold it. */
function spin(kit) {
  const g = new THREE.Group();
  g.add(kit.at(kit.box(2.46, 0.34, 1.7, 'silicon', 0.03), 0, -0.72, 0));
  [-0.98, -0.62, 0.62, 0.98].forEach((x, i) => {
    const high = i === 1 || i === 2 ? 0.34 : 0.2;
    g.add(kit.at(kit.box(0.2, high, 1.5, i === 1 || i === 2 ? 'gold' : 'aluminium', 0.04), x, -0.55 + high / 2, 0));
  });
  g.add(kit.at(kit.box(0.7, 0.05, 1.5, 'copper', 0.02), 0, -0.525, 0));
  const top = new THREE.Group();
  const skin = kit.paint(0x2456e6, { roughness: 0.2, metalness: 0.1, emissive: 0.18 });
  const steel = kit.paint(0x1a1c22, { roughness: 0.35, metalness: 0.6 });
  top.add(kit.sphere(0.4, skin, 48), kit.rod([0, -0.82, 0], [0, 0.72, 0], 0.045, steel, 24), kit.at(kit.cylinder(0.14, 0.32, steel, { top: 0.001, seg: 36 }), 0, 0.86, 0));
  top.position.y = 0.36;
  g.add(top);
  g.rotation.set(0.05, 0.52, 0);
  return { object: g, update(t) { top.rotation.set(0.36 * Math.cos(t * 1.5), 0, 0.36 * Math.sin(t * 1.5)); } };
}

/** A pulse of light meets a coupler, and leaves in both paths at once. */
function photon(kit) {
  const g = new THREE.Group();
  const side = (x) => 0.09 + 0.42 * clamp((Math.abs(x) - 0.22) / 0.62) ** 2 * (3 - 2 * clamp((Math.abs(x) - 0.22) / 0.62));
  g.add(kit.at(kit.box(2.5, 0.18, 1.7, 'silicon', 0.03), 0, -0.12, 0));
  [-1, 1].forEach((s) => g.add(kit.tube(Array.from({ length: 41 }, (_, i) => { const x = -1.24 + i * 0.062; return [x, 0, s * side(x)]; }), 0.05, 'white', { seg: 90, sides: 12 })));
  const wave = Array.from({ length: 61 }, (_, i) => { const x = (i / 60 - 0.5) * 1.15; return [x, 0.5 * Math.exp(-((x / 0.25) ** 2)) * Math.cos(x * 24), 0]; });
  const skin = kit.paint(0xff6a1f, { roughness: 0.3, emissive: 0.75 });
  const packets = [-1, 1].map(() => kit.tube(wave, 0.036, skin, { seg: 220, sides: 10 }));
  g.add(...packets);
  g.rotation.set(0.12, 0.5, 0);
  return {
    object: g,
    update(t) {
      const x = ((t * 0.42 + 0.75) % 1.9) - 0.95;
      const split = clamp((x + 0.22) / 0.44); // an even coupler: each path ends with amplitude 1/√2
      const size = [Math.cos((split * Math.PI) / 4), Math.sin((split * Math.PI) / 4)];
      const edge = clamp((0.95 - Math.abs(x)) / 0.16);
      packets.forEach((p, i) => {
        p.position.set(x, 0.1, (i ? 1 : -1) * side(x));
        p.scale.set(1, Math.max(0.001, size[i] * edge), 1);
        p.visible = size[i] * edge > 0.03;
      });
    },
  };
}

/** Two thin wires joined by a third. One state is shared between the far ends. */
function topological(kit) {
  const g = new THREE.Group();
  g.add(kit.at(kit.box(2.5, 0.16, 1.7, 'siliconMatte', 0.03), 0, -0.2, 0));
  const wire = kit.paint(0xbfd9e2, { roughness: 0.25, metalness: 1 });
  [-0.5, 0.5].forEach((z) => g.add(kit.rod([-1.02, 0, z], [1.02, 0, z], 0.085, wire, 32)));
  g.add(kit.rod([0, 0, -0.5], [0, 0, 0.5], 0.075, wire, 32));
  [-0.62, -0.3, 0.3, 0.62].forEach((x) => g.add(kit.at(kit.box(0.09, 0.05, 1.5, 'gold', 0.015), x, -0.105, 0)));
  const ends = [[-1.02, -0.5], [1.02, -0.5], [-1.02, 0.5], [1.02, 0.5]].map(([x, z]) => {
    const skin = kit.paint(0x00a3b8, { roughness: 0.25, emissive: 0.8 });
    const o = kit.at(kit.sphere(0.15, skin, 32), x, 0, z);
    const halo = kit.glow(0x12b5c9, 0.95, 0.5);
    o.add(halo);
    return { o, halo, skin };
  });
  g.add(...ends.map(({ o }) => o));
  g.rotation.set(0.1, 0.5, 0);
  return {
    object: g,
    update(t) {
      const k = 0.5 + 0.5 * Math.sin(t * 1.1);
      ends.forEach(({ halo, skin }) => { halo.material.opacity = 0.2 + 0.5 * k; skin.emissiveIntensity = 0.4 + 0.7 * k; });
    },
  };
}

const BUILD = { superconducting, ion, atom, spin, photon, topological };

export function mountPortrait(canvas, id) {
  const kit = createKit('light');
  const { object, update } = BUILD[id](kit);
  const base = object.rotation.y;
  const view = mountView(canvas, { tone: 'light', fov: 26, fit: 1, position: [0, 3.45, 6.75], target: [0, -0.02, 0], shadows: true, dprCap: 2 });
  Object.assign(view.key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
  view.root.add(object, kit.at(kit.floorShadow(1.35, 0.2), 0, -1, 0));
  view.t = 1.4;
  view.update = ({ t }) => { object.rotation.y = base + 0.22 * Math.sin(t * 0.35); update(t); };
  return view;
}
