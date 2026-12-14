import { cupFreeConfig } from '../sim/cup/free-runner';
import type { FreeConfig } from '../sim/free/config';
import { LIVE_PAUSE_MS, LIVE_PREDICTION_MS } from '../ui/live';
import { LIVE_CHANCE_BRANCHES, LIVE_CHANCE_CHECKPOINTS } from '../ui/live-chance';
import { Priority, type SimPool } from '../ui/pool';
import {
  CHECK_REFERENCES_LIST,
  checkRuns,
  chooseWorkers,
  referenceNote,
  referenceSlot,
  workerCandidates,
  type GateBase,
  type WorkerTiming,
} from './check-model';
import type { CheckBody } from './protocol';

/*
 * Runs the session-start check on the overlay's own workers (#315; the arithmetic and the
 * reasons are in src/stream/check-model.ts). Takes a few seconds; the overlay runs it only while
 * no battle is on screen, so nothing else competes for the workers but OBS. On success the pool
 * keeps the chosen worker count and load factor until the page is closed.
 */

/** Gate inputs of a live battle's first plan, as src/ui/live.ts sets them. */
const GATE_BASE: GateBase = {
  pauseMs: LIVE_PAUSE_MS,
  predictionMs: LIVE_PREDICTION_MS,
  checkpointsAfter: Math.ceil(LIVE_CHANCE_CHECKPOINTS * 0.75),
  branches: LIVE_CHANCE_BRANCHES,
};

/** `tasks` workers each run runs `[0, runs)` of `config` at once; resolves with the wall time. */
async function timeRange(
  pool: SimPool,
  config: FreeConfig,
  runs: number,
  tasks: number,
): Promise<number> {
  const started = performance.now();
  const job = pool.scheduler.submit({
    priority: Priority.WhatIf,
    tasks: Array.from({ length: tasks }, () => (jobId: number) => ({
      msg: { type: 'run' as const, jobId, config, start: 0, end: runs },
    })),
  });
  await job.promise;
  return performance.now() - started;
}

/** The fastest of two live re-simulations of `run` (the first also warms the live worker). */
async function liveMs(pool: SimPool, config: FreeConfig, run: number): Promise<number> {
  const first = await pool.replayLive(config, run, []);
  const second = await pool.replayLive(config, run, []);
  return Math.min(first.liveSimMs, second.liveSimMs);
}

export async function runCheck(pool: SimPool): Promise<CheckBody> {
  const max = pool.scheduler.capacity;
  pool.scheduler.resize(max);
  const typical = CHECK_REFERENCES_LIST[1];
  if (!typical) return { phase: 'failed' };
  const batch = cupFreeConfig(referenceSlot(typical));
  // Warm every batch worker: a cold worker runs several times slower (RENEWAL-1.0 §10.2 point 6).
  const warmMs = await timeRange(pool, batch, 2, max);
  // A cold first run overstates the cost: size the range again from a warm solo timing.
  let runs = checkRuns(warmMs / 2);
  let soloMs = await timeRange(pool, batch, runs, 1);
  const warmRuns = checkRuns(soloMs / runs);
  if (warmRuns > runs * 1.5) {
    runs = warmRuns;
    soloMs = await timeRange(pool, batch, runs, 1);
  }
  const timings: WorkerTiming[] = [];
  for (const workers of workerCandidates(max)) {
    timings.push({ workers, ms: await timeRange(pool, batch, runs, workers) });
  }
  const chosen = chooseWorkers(soloMs, timings);
  if (!chosen) return { phase: 'failed' };
  const ms: number[] = [];
  for (const r of CHECK_REFERENCES_LIST) {
    ms.push(Math.round(await liveMs(pool, cupFreeConfig(referenceSlot(r)), r.run)));
  }
  pool.scheduler.resize(chosen.workers);
  pool.loadFactor = chosen.cObs;
  return {
    phase: 'done',
    workers: chosen.workers,
    maxWorkers: max,
    cObs: chosen.cObs,
    ms,
    notes: ms.map((m) => referenceNote(m, chosen.cObs, chosen.workers, GATE_BASE)),
  };
}
