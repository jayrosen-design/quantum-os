// The one shared state of Bloch OS: which emulated processor is selected, the job queue and the system log.
// No DOM, so the shell, the Terminal, System Monitor and the tests all use the same object.
import { IDEAL, loadBackends, noiseOf } from '../../../quantum/backends.js';
import { bits, run, sampleCircuit } from '../../../quantum/sim.js';

const KEY = 'bloch-os';
const MAX_JOBS = 40;

/** Settings kept between visits. Private windows may refuse storage, so every access is guarded. */
export const store = {
  read() { try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  write(patch) { try { window.localStorage.setItem(KEY, JSON.stringify({ ...store.read(), ...patch })); } catch { /* not kept */ } },
};

/** What to call a processor: 'IBM Quantum System Two', or just 'Perfect qubits' for the ideal one. */
export const nameOf = (b) => (b.id === IDEAL.id ? b.name : `${b.maker} ${b.name}`);

const pause = () => new Promise((ok) => { setTimeout(ok, 0); });

/** Independent noisy runs to share the shots between: fewer for big registers, so a job stays near a second. */
export function trajectoriesFor(circuit, shots) {
  const work = 2 ** circuit.n * (circuit.ops.length + 6);
  return Math.max(12, Math.min(shots, 2000, Math.floor(1.5e8 / work)));
}

export function createSystem() {
  const target = new EventTarget();
  const queue = [];
  let busy = false;
  let count = 0;
  let ready = null;

  const system = {
    backends: [IDEAL],
    current: IDEAL,
    jobs: [], // newest first
    lines: [],

    /** Call fn after every change of kind 'qpu', 'jobs' or 'log'. Returns a function that stops it. */
    on(kind, fn) {
      target.addEventListener(kind, fn);
      return () => target.removeEventListener(kind, fn);
    },
    emit(kind) { target.dispatchEvent(new Event(kind)); },

    /** Fetch the emulated processors once and select the one used last time, or the first real one. */
    load() {
      ready ||= loadBackends().then((list) => {
        const wanted = store.read().qpu;
        system.backends = list;
        system.current = list.find((b) => b.id === wanted) || list[1] || IDEAL;
        system.emit('qpu');
        return list;
      });
      return ready;
    },
    use(id) {
      const b = system.backends.find((x) => x.id === id);
      if (!b) return null;
      system.current = b;
      store.write({ qpu: id });
      system.log(`Processor set to ${nameOf(b)}, emulated`);
      system.emit('qpu');
      return b;
    },
    log(text) {
      system.lines.push({ at: new Date(), text: String(text) });
      if (system.lines.length > 400) system.lines.shift();
      system.emit('log');
    },

    /**
     * Queue a circuit on the selected processor. Resolves to the finished job, whose `counts` maps basis index to
     * count. Noisy runs are spread over many short slices so the page never freezes.
     */
    submit({ name, circuit, shots = 1024, rand = Math.random }) {
      count += 1;
      const job = {
        id: count, name, circuit, shots, qpu: system.current, status: 'queued', done: 0, counts: new Map(), n: circuit.n,
      };
      job.finished = new Promise((ok) => { job.resolve = ok; });
      job.rand = rand;
      system.jobs.unshift(job);
      system.jobs.length = Math.min(system.jobs.length, MAX_JOBS);
      queue.push(job);
      system.emit('jobs');
      if (!busy) work();
      return job.finished;
    },
  };

  async function execute(job) {
    const { circuit, shots, rand } = job;
    const noise = noiseOf(job.qpu);
    const random = noise || circuit.ops.some((o) => o.g === 'measure' || o.g === 'reset');
    if (!random) {
      run(circuit, { rand }).state.sample(shots, rand).forEach((c, k) => job.counts.set(k, c));
      job.done = shots;
      return;
    }
    const trajectories = trajectoriesFor(circuit, shots);
    let ran = 0;
    let clock = performance.now();
    while (ran < trajectories) {
      const share = Math.floor(shots / trajectories) + (ran < shots % trajectories ? 1 : 0);
      sampleCircuit(circuit, { shots: share, noise, rand, trajectories: 1 }).forEach((c, k) => job.counts.set(k, (job.counts.get(k) || 0) + c));
      job.done += share;
      ran += 1;
      if (performance.now() - clock > 14) {
        system.emit('jobs');
        await pause();
        clock = performance.now();
      }
    }
  }

  async function work() {
    busy = true;
    while (queue.length) {
      const job = queue.shift();
      job.status = 'running';
      system.emit('jobs');
      try {
        await execute(job);
        job.status = 'done';
      } catch (err) {
        job.status = 'failed';
        job.error = err;
      }
      const top = [...job.counts].sort((a, b) => b[1] - a[1])[0];
      system.log(`Job ${job.id} ${job.name}: ${job.status === 'done' ? `${job.shots} shots on ${job.qpu.name}, most often ${bits(top[0], job.n)}` : `failed, ${job.error.message}`}`);
      system.emit('jobs');
      job.resolve(job);
    }
    busy = false;
  }
  return system;
}

export const system = createSystem();
