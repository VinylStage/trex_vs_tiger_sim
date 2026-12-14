import type { CupBattleSlot, CupEntry } from '../sim/cup/cup';
import { CUP_BATCH_RUNS } from '../sim/cup/seeds';
import { FREE_MODEL_VERSION } from '../sim/free/version';
import { planLiveCards, type GateInput } from '../ui/live-gates';
import type { CheckNote } from './protocol';

/*
 * The session-start check ("방송 전 점검", #315, RENEWAL-1.0 §10.7): with OBS running, the
 * overlay runs a short calibration batch on its own workers, sets the OBS load factor `c_obs` and
 * the batch worker count from it, and tells the streamer in one sentence how live cards will fare.
 * This module is the arithmetic, pure and unit-tested; src/stream/check.ts runs the measurements.
 *
 * - **Load factor.** One batch worker runs a fixed run range alone (`soloMs`); then `w` workers
 *   each run the same range at once (`ms[w]`). `ms[w] ÷ soloMs` is how much slower a run gets
 *   when every worker is busy next to OBS: the factor gate (b) multiplies a run's solo time by.
 * - **Worker count.** Throughput with `w` workers is `w ÷ factor`. The check keeps the fewest
 *   workers within `WORKER_SHARE` of the best measured throughput, which leaves OBS the most room.
 * - **Reference battles.** Three cup battles from the curated lists (docs/CUP.md §11), each at
 *   the run its all-pairs measurement found longest, the costliest live battle that pair can
 *   draw. Their live-worker times go through the same gates as a real battle (`planLiveCards`).
 */

/** Seed of the all-pairs measurement (tests/fixtures/cup-pairs-mv5.json). */
export const CHECK_SEED = 20261019;

/** A reference battle: the two entrants and the run the all-pairs measurement found longest. */
export interface CheckReference {
  readonly a: CupEntry;
  readonly b: CupEntry;
  readonly run: number;
}

/**
 * Lightest first: two bears (2 animals), lions against tigers (6), and _T. rex_ against the raptor
 * pack (13), the slowest live battle of every pair (docs/CUP.md §11.4).
 */
export const CHECK_REFERENCES_LIST: readonly CheckReference[] = [
  { a: { sp: 'polarBear', n: 1 }, b: { sp: 'brownBear', n: 1 }, run: 6 },
  { a: { sp: 'lion', n: 3 }, b: { sp: 'tiger', n: 3 }, run: 68 },
  { a: { sp: 'trex', n: 1 }, b: { sp: 'raptor', n: 12 }, run: 72 },
];

/** The cup slot of a reference battle, for `cupFreeConfig`. */
export function referenceSlot(r: CheckReference): CupBattleSlot {
  return {
    battleIndex: 0,
    matchIndex: 0,
    round: 0,
    game: 0,
    entrants: [0, 1],
    sides: [r.a, r.b],
    mv: FREE_MODEL_VERSION,
    seed: CHECK_SEED,
    runs: CUP_BATCH_RUNS,
    run: r.run,
  };
}

/** Wall time the solo run range should take, ms (S). */
export const SOLO_TARGET_MS = 600;
/** Fewest and most runs in the measured range. */
export const CHECK_RUNS = { min: 4, max: CUP_BATCH_RUNS } as const;
/** Keep the fewest workers within this share of the best throughput (S). */
export const WORKER_SHARE = 0.95;
/** Highest load factor the check reports; a busier PC is clamped to it (S). */
export const MAX_LOAD_FACTOR = 8;

/** Runs in the measured range, so one worker takes about `SOLO_TARGET_MS` at `msPerRun`. */
export function checkRuns(msPerRun: number): number {
  if (!(msPerRun > 0) || !Number.isFinite(msPerRun)) return CHECK_RUNS.min;
  const n = Math.round(SOLO_TARGET_MS / msPerRun);
  return Math.max(CHECK_RUNS.min, Math.min(CHECK_RUNS.max, n));
}

/** Worker counts to measure: all of them and half of them, most first, without repeats. */
export function workerCandidates(max: number): number[] {
  const m = Math.max(1, Math.floor(max));
  const half = Math.max(1, Math.ceil(m / 2));
  return half === m ? [m] : [m, half];
}

/** `parallelMs ÷ soloMs`, at least 1 and at most `MAX_LOAD_FACTOR`, to two decimals. */
export function loadFactor(soloMs: number, parallelMs: number): number {
  if (!(soloMs > 0) || !(parallelMs > 0)) return MAX_LOAD_FACTOR;
  const f = parallelMs / soloMs;
  return Math.round(Math.max(1, Math.min(MAX_LOAD_FACTOR, f)) * 100) / 100;
}

/** One measured worker count: `w` workers each ran the range in `ms`. */
export interface WorkerTiming {
  workers: number;
  ms: number;
}

/**
 * The worker count to use and its load factor: the fewest workers whose throughput
 * (`workers ÷ factor`) is within `WORKER_SHARE` of the best. Null when nothing was measured.
 */
export function chooseWorkers(
  soloMs: number,
  timings: readonly WorkerTiming[],
): { workers: number; cObs: number } | null {
  const rated = timings
    .filter((t) => t.workers >= 1 && t.ms > 0)
    .map((t) => {
      const cObs = loadFactor(soloMs, t.ms);
      return { workers: t.workers, cObs, rate: t.workers / cObs };
    });
  if (rated.length === 0) return null;
  const best = Math.max(...rated.map((r) => r.rate));
  const fit = rated
    .filter((r) => r.rate >= WORKER_SHARE * best)
    .sort((x, y) => x.workers - y.workers)[0];
  return fit ? { workers: fit.workers, cObs: fit.cObs } : null;
}

/** The gate inputs of a live battle that are not measured (src/ui/live.ts's first plan). */
export type GateBase = Omit<GateInput, 'liveSimMs' | 'msPerRun' | 'cObs' | 'batchWorkers'>;

/** How live cards fare in a battle whose live run took `liveSimMs` on this PC. */
export function referenceNote(
  liveSimMs: number,
  cObs: number,
  workers: number,
  base: GateBase,
): CheckNote {
  return planLiveCards({ ...base, liveSimMs, msPerRun: liveSimMs, cObs, batchWorkers: workers })
    .note;
}
