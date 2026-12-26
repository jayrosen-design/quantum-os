// Bakes many small parts into one mesh per material, so a chandelier of a thousand parts costs a few draw calls.
import * as THREE from 'three';

/** `look` maps kit material names to the materials to use instead. */
export function weld(kit, group, look) {
  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  const buckets = new Map();
  const kept = [];
  group.traverse((o) => {
    const m = o.material && (look[o.material.name] || o.material);
    if (o.isInstancedMesh) { o.material = m; kept.push(o); return; }
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    Object.keys(g.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(toLocal.clone().multiply(o.matrixWorld));
    if (!buckets.has(m)) buckets.set(m, []);
    buckets.get(m).push(g);
  });
  const out = new THREE.Group();
  out.name = group.name;
  buckets.forEach((list, m) => {
    out.add(new THREE.Mesh(kit.mergeGeometries(list), m));
    list.forEach((g) => g.dispose());
  });
  kept.forEach((o) => {
    o.updateMatrixWorld(true);
    o.matrix.multiplyMatrices(toLocal, o.matrixWorld);
    o.matrixAutoUpdate = false;
    out.add(o);
  });
  return out;
}
