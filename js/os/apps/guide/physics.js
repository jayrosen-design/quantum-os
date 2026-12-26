// Two-slit interference on a distant screen, one particle at a time.
// x is measured so that bright stripes are FRINGE apart. Each slit is a quarter as wide as the gap between them, which
// makes the slow fade towards the sides.
export const FRINGE = 1;
const SLIT = 0.25;
const EDGE = 3.6; // the tray ends just inside the first zero of the envelope

const sinc = (u) => (Math.abs(u) < 1e-9 ? 1 : Math.sin(u) / u);

/** Chance of landing at x, relative to the middle: |ψ₁ + ψ₂|² for two equal slits. */
export const intensity = (x) => (Math.cos((Math.PI * x) / FRINGE) * sinc((Math.PI * SLIT * x) / FRINGE)) ** 2;

/** One random landing place, drawn from intensity() by rejection sampling. */
export function landing(rand = Math.random) {
  for (;;) {
    const x = (rand() * 2 - 1) * EDGE;
    if (rand() < intensity(x)) return x;
  }
}
