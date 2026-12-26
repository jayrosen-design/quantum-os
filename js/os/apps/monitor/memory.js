// What an ordinary computer has to store to follow n qubits exactly: 2^n amplitudes of 16 bytes (two 64-bit numbers).
export const memoryFor = (n) => 16 * 2 ** n;

const UNITS = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 16777216 → '16.8 MB'. */
export function bytes(b) {
  const k = Math.min(UNITS.length - 1, Math.max(0, Math.floor(Math.log10(b) / 3)));
  return `${+(b / 1000 ** k).toPrecision(3)} ${UNITS[k]}`;
}

/** Memory for n qubits as text. Past the last unit it gives a power of ten, worked out from logarithms. */
export function memoryText(n) {
  const power = Math.floor((n + 4) * Math.log10(2));
  return power < 27 ? bytes(memoryFor(n)) : `10${[...String(power)].map((d) => RAISED[d]).join('')} bytes`;
}
