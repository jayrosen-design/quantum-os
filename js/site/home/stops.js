// The fall, stop by stop: words, temperature, colour of the air, and where the camera is.
import { CHIP } from './chandelier.js';
import { JUNCTION } from './chip.js';
import { clamp, lerp, ramp } from '../../core/util.js';

const chipPoint = ([x, y, z]) => CHIP.at.map((c, i) => c + [x, y, z][i] * CHIP.unit);
const J = JUNCTION.unit * CHIP.unit; // one junction unit in world units
/** Radius and centre of the last glow, in junction units. */
export const ORB = { r: 3.2, at: [0, 0, 5.5] };
const junction = chipPoint(JUNCTION.at);
const orb = junction.map((v, i) => v + ORB.at[i] * J);

// look: point the camera faces. far: distance. turn, tilt: direction it looks from, in radians.
export const STOPS = [
  { id: 'hero', kelvin: 300, air: '#ffffff', look: [0, 0.72, 0], far: 8.1, turn: 0, tilt: -0.1, haze: 0.1 },
  {
    id: 'room', kelvin: 300, air: '#ffffff', look: [0, 3.2, 0], far: 5.8, turn: 0.5, tilt: 0.3, haze: 0.25,
    title: 'It starts in a warm room', text: 'The top plate sits at room temperature. Every wire to the chip begins its trip here.',
  },
  {
    id: 'k50', kelvin: 50, air: '#f0f4f9', look: [0, 2.3, 0], far: 4.5, turn: 1.45, tilt: 0.13, haze: 0.4,
    title: 'The first plate', text: 'A mechanical cooler does the first big step. Air would freeze solid on this metal.',
  },
  {
    id: 'k4', kelvin: 4, air: '#d3dfec', look: [0, 1.32, 0], far: 4.0, turn: 2.35, tilt: 0.06, haze: 0.5,
    title: 'As cold as liquid helium', text: 'Small amplifiers here lift the chip’s faint replies so the outside world can hear them.',
  },
  {
    id: 'space', kelvin: 2.7, air: '#0d1730', look: [0, 0.95, 0], far: 4.3, turn: 3.15, tilt: -0.16, haze: 0.3,
    title: 'This is outer space', text: 'The emptiest parts of the sky are at 2.7 K. Every plate below this point is colder than that.',
  },
  {
    id: 'still', kelvin: 0.8, air: '#0a1226', look: [0, 0.36, 0], far: 3.5, turn: 4.0, tilt: 0.1, haze: 0.5,
    title: 'The still', text: 'Pumps draw off helium-3, a rare and light kind of helium, and it carries heat away as it goes.',
  },
  {
    id: 'cold', kelvin: 0.1, air: '#080e1c', look: [0, -0.34, 0], far: 3.0, turn: 4.95, tilt: 0.02, haze: 0.5,
    title: 'The cold plate', text: 'Coils chill the returning helium. Small dampers on the wires leading down soak up stray heat from above.',
  },
  {
    id: 'mix', kelvin: 0.015, air: '#070b16', look: [0, -1.08, 0], far: 2.7, turn: 5.75, tilt: -0.14, haze: 0.5,
    title: 'The coldest plate', text: 'Helium-3 slips into helium-4 here, and that mixing takes in heat. It is about 180 times colder than space.',
  },
  {
    id: 'chip', kelvin: 0.015, mm: 20, air: '#080b13', look: chipPoint([0, 0, 0]), far: 1.5, turn: 6.18, tilt: 0.04, haze: 0.7,
    title: 'The chip', text: 'A thumbnail of silicon under a thin film of metal. The pattern cut into that film is the computer.',
  },
  {
    id: 'qubit', kelvin: 0.015, mm: 0.3, air: '#090b11', look: chipPoint([0.08, 0, 0]), far: 0.108, turn: 5.72, tilt: -0.42, haze: 0.75,
    title: 'One qubit', text: 'A metal cross about as wide as three hairs. Its electrons, paired up, swing back and forth as one.',
  },
  {
    id: 'junction', kelvin: 0.015, mm: 0.0002, air: '#0a0b10', look: junction.map((v, i) => v + [0, 0.2, 0.8][i] * J), far: 27 * J, turn: 5.95, tilt: -0.62, haze: 0.8,
    title: 'The junction', text: 'Two strips of metal, kept apart by a few layers of atoms. The pairs tunnel through, and that gives the circuit its 0 and its 1.',
  },
  {
    id: 'state', kelvin: 0.015, air: '#0e0f12', look: orb, far: 15.5 * J, turn: 6.283, tilt: 0.12, haze: 0.8,
    title: 'One state', text: 'Not 0, not 1, but an exact blend of both. The brighter the side, the likelier you are to find the qubit pointing that way.',
  },
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const AIR = STOPS.map((s) => rgb(s.air));
const NIGHT = STOPS.findIndex((s) => s.id === 'space');

/** Slows near each stop and hurries between them. */
const dwell = (s) => { const i = Math.floor(s); const f = s - i; return i + f - 0.125 * Math.sin(f * Math.PI * 2); };

const split = (s) => { const i = clamp(Math.floor(s), 0, STOPS.length - 2); return [i, clamp(s - i)]; };
const log = (a, b, f) => Math.exp(lerp(Math.log(a), Math.log(b), f));

export function airAt(s) {
  const [i, f0] = split(s);
  const f = i === NIGHT - 1 ? ramp(f0, 0.36, 0.72) : f0;
  return AIR[i].map((a, k) => lerp(a, AIR[i + 1][k], f));
}
export const nightAt = (s) => ramp(s, NIGHT - 0.66, NIGHT - 0.26);
export const kelvinAt = (s) => { const [i, f] = split(dwell(s)); return log(STOPS[i].kelvin, STOPS[i + 1].kelvin, f); };
const SIZED = STOPS.findIndex((s) => s.mm);
export const sizeAt = (s) => { const [i, f] = split(clamp(dwell(s), SIZED, STOPS.length - 2)); return log(STOPS[i].mm, STOPS[i + 1].mm || STOPS[i].mm, f); };

/** Camera at scroll position s, written into out: { look, far, turn, tilt, haze }. */
export function cameraAt(s, out) {
  const [i, f] = split(dwell(s));
  const [a, b] = [STOPS[i], STOPS[i + 1]];
  out.far = log(a.far, b.far, f);
  // when the view zooms a lot, the aim moves in step with the zoom so the target stays put on screen
  const k = a.far / b.far > 1.6 ? 1 - (out.far - b.far) / (a.far - b.far) : f;
  for (let j = 0; j < 3; j++) out.look[j] = lerp(a.look[j], b.look[j], k);
  out.turn = lerp(a.turn, b.turn, f);
  out.tilt = lerp(a.tilt, b.tilt, f);
  out.haze = lerp(a.haze, b.haze, f);
  return out;
}

export function sayKelvin(k) {
  if (k >= 9.95) return k.toFixed(0);
  if (k >= 0.995) return k.toFixed(1);
  if (k >= 0.0995) return k.toFixed(2);
  return k.toFixed(3);
}
export function saySize(mm) {
  if (mm >= 9.95) return [mm.toFixed(0), 'mm'];
  if (mm >= 0.995) return [mm.toFixed(1), 'mm'];
  if (mm >= 0.0995) return [mm.toFixed(2), 'mm'];
  const um = mm * 1000;
  return [um >= 9.95 ? um.toFixed(0) : um.toFixed(1), 'µm'];
}
/** Position on the log thermometer: 0 at 300 K, 1 at 0.01 K. */
export const onScale = (k) => Math.log(300 / k) / Math.log(300 / 0.01);
