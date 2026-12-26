// Shape reference for js/machines/<id>/model.js: three builders, each taking the studio kit. Not published.

/** The whole machine. Parts explode along their vectors as the visitor scrolls through the chapters. */
export function buildMachine(kit) {
  const f = kit.fridge();
  const can = kit.group(
    kit.at(kit.cylinder(1.52, 4.6, 'white', { open: true }), 0, 0.2, 0),
    kit.at(kit.plate(1.52, 0.06, 'white'), 0, -2.1, 0),
  );
  const chip = kit.group(
    kit.at(kit.box(0.7, 0.06, 0.7, 'gold'), 0, -0.5, 0),
    kit.at(kit.chip(0.5, 0.5, 0.03, {
      draw: (g, w, h) => {
        g.strokeStyle = '#cfd6e4';
        g.lineWidth = w * 0.01;
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) g.strokeRect((i + 0.25) * w / 6, (j + 0.25) * h / 6, w / 12, h / 12);
      },
    }), 0, -0.45, 0),
  );
  f.payload.add(chip);
  return {
    object: kit.group(f.object, can),
    parts: { // object, explode vector at full explosion, anchor for the label in the object's own space
      can: { object: can, explode: [0, 0, 0], anchor: [1.5, 0.4, 0] },
      '50k': { object: f.stages['50k'], explode: [0, 0.9, 0] },
      '4k': { object: f.stages['4k'], explode: [0, 0.6, 0] },
      still: { object: f.stages.still, explode: [0, 0.25, 0] },
      cold: { object: f.stages.mxc, explode: [0, -0.5, 0], anchor: [0.7, 0, 0] },
      chip: { object: chip, explode: [0, -0.5, 0], anchor: [0.25, -0.45, 0] },
    },
    shots: { // hero plus one per chapter id. explode 0–1 (hero defaults to 0, chapters to 1). hide lifts parts away.
      hero: { pos: [0, 1, 13], look: [0, 0, 0] },
      can: { pos: [-3, 1.5, 11], look: [0, 0, 0], explode: 0 },
      cold: { pos: [2, 1, 7], look: [0, -1, 0], hide: ['can'] },
      chip: { pos: [1, 0.4, 3], look: [0, -2.2, 0], hide: ['can'] },
    },
    update({ t }) { chip.rotation.y = t * 0.1; },
  };
}

/** How it is made. s runs 0 → number of data.made.steps; step and p are its whole and fractional parts. */
export function buildProcess(kit) {
  const wafer = kit.cylinder(1.4, 0.06, 'silicon');
  const film = kit.at(kit.cylinder(1.4, 0.03, 'niobium'), 0, 0.05, 0);
  return {
    object: kit.group(wafer, film),
    camera: { pos: [0, 3, 5], look: [0, 0, 0] }, // optional: shots: [{ pos, look }, …] one per step
    update({ s }) { film.position.y = 0.05 + (1 - kit.ramp(s, 0, 0.8)) * 2; film.visible = s > 0.02; },
  };
}

/** The qubit itself, always on a dark stage. step matches data.how.steps, p is progress through it. */
export function buildCore(kit) {
  const b = kit.blochSphere();
  return {
    object: b.object,
    camera: { pos: [0, 1, 5], look: [0, 0, 0] },
    update({ step, p }) { const a = step === 0 ? 0 : p * Math.PI; b.set({ x: Math.sin(a), y: 0, z: Math.cos(a) }); },
  };
}
