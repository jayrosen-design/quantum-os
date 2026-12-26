// Grover's search as a gate-by-gate state-vector run, plus the exact formulas it has to match.
import { M, State } from '../../../quantum/sim.js';

/** The angle θ with sin²θ = marked / items. Each round turns the state by 2θ towards the marked items. */
export const searchAngle = (n, marked = 1) => Math.asin(Math.sqrt(marked / 2 ** n));

/** Chance that a look after k rounds lands on a marked item: sin²((2k+1)θ). */
export const chanceAfter = (k, n, marked = 1) => Math.sin((2 * k + 1) * searchAngle(n, marked)) ** 2;

/** The number of rounds that brings (2k+1)θ closest to a quarter turn. */
export const bestRounds = (n, marked = 1) => Math.max(0, Math.round(Math.PI / (4 * searchAngle(n, marked)) - 0.5));

/** Chance that opening k different items one by one has met a marked one. */
export function oneByOneChance(k, n, marked = 1) {
  const items = 2 ** n;
  let miss = 1;
  for (let i = 0; i < marked; i++) miss *= Math.max(0, items - k - i) / (items - i);
  return 1 - miss;
}

/** Average number of items opened before the first marked one turns up. */
export const oneByOneAverage = (n, marked = 1) => (2 ** n + 1) / (marked + 1);

/** 0 … 2^n − 1 in random order: the route the one-by-one search takes. */
export function shuffled(items, rand = Math.random) {
  const list = Array.from({ length: items }, (_, i) => i);
  for (let i = items - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export class Search {
  constructor(n, marked) {
    this.n = n;
    this.marked = marked;
    this.qubits = Array.from({ length: n }, (_, q) => q);
    this.state = new State(n);
    this.restart();
  }

  restart() {
    this.rounds = 0;
    this.state.reset();
    this.qubits.forEach((q) => this.state.h(q));
    return this;
  }

  /** Negate the single basis state `item`: X on its 0 bits, a Z controlled by every other qubit, X again. */
  negate(item) {
    const zeros = this.qubits.filter((q) => !((item >> q) & 1));
    zeros.forEach((q) => this.state.x(q));
    this.state.controlled(this.qubits.slice(0, -1), this.n - 1, M.z);
    zeros.forEach((q) => this.state.x(q));
  }

  /** One use of the checking rule: every marked item changes sign. */
  oracle() {
    this.marked.forEach((item) => this.negate(item));
    this.rounds += 1;
    return this;
  }

  /** Reflect every amplitude about the average: H on all, negate |0…0⟩, H on all. */
  diffuse() {
    const { state, qubits } = this;
    qubits.forEach((q) => state.h(q));
    this.negate(0);
    qubits.forEach((q) => state.h(q));
    // The gates give the reflection times −1. That overall sign has no effect; undo it so that pictures stay upright.
    for (let i = 0; i < state.dim; i++) { state.re[i] = -state.re[i]; state.im[i] = -state.im[i]; }
    return this;
  }

  round() { return this.oracle().diffuse(); }

  /** Every amplitude in this algorithm is a real number, so the sign is all there is to its phase. */
  amplitudes() { return Float64Array.from(this.state.re); }

  chance() {
    return this.marked.reduce((s, i) => s + this.state.re[i] ** 2 + this.state.im[i] ** 2, 0);
  }

  /** Measure all qubits: returns the item read and leaves the state collapsed on it. */
  look(rand = Math.random) {
    const [item] = this.state.sample(1, rand).keys();
    this.state.reset(item);
    return item;
  }
}

export const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
