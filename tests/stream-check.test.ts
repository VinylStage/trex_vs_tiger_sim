import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cupFreeConfig } from '../src/sim/cup/free-runner';
import { FREE_MODEL_VERSION } from '../src/sim/free/version';
import { runCheck } from '../src/stream/check';
import {
  CHECK_REFERENCES_LIST,
  CHECK_RUNS,
  CHECK_SEED,
  MAX_LOAD_FACTOR,
  checkRuns,
  chooseWorkers,
  loadFactor,
  referenceNote,
  referenceSlot,
  workerCandidates,
  type GateBase,
} from '../src/stream/check-model';
import { CHECK_BEATS, checkAllowed } from '../src/stream/overlay-model';
import { CHECK_REFERENCES, PROTOCOL_VERSION, parseEnvelope } from '../src/stream/protocol';
import { checkVerdict } from '../src/stream/studio-model';
import { LIVE_PAUSE_MS, LIVE_PREDICTION_MS } from '../src/ui/live';
import { LIVE_CHANCE_BRANCHES, LIVE_CHANCE_CHECKPOINTS } from '../src/ui/live-chance';
import { DEFAULT_C_OBS } from '../src/ui/live-gates';
import type { SimPool } from '../src/ui/pool';
import type { JobSpec } from '../src/ui/scheduler';

/*
 * The session-start check (#315, RENEWAL-1.0 §10.7): its arithmetic, the reference battles
 * against the all-pairs fixture, the check messages on the channel, the studio's verdict, and the
 * runner's sequence against a fake pool with a scripted clock.
 */

const BASE: GateBase = {
  pauseMs: LIVE_PAUSE_MS,
  predictionMs: LIVE_PREDICTION_MS,
  checkpointsAfter: Math.ceil(LIVE_CHANCE_CHECKPOINTS * 0.75),
  branches: LIVE_CHANCE_BRANCHES,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('check arithmetic', () => {
  it('sizes the measured range to about the target time, within bounds', () => {
    expect(checkRuns(20)).toBe(30);
    expect(checkRuns(1)).toBe(CHECK_RUNS.max);
    expect(checkRuns(1000)).toBe(CHECK_RUNS.min);
    expect(checkRuns(0)).toBe(CHECK_RUNS.min);
    expect(checkRuns(Number.NaN)).toBe(CHECK_RUNS.min);
  });

  it('measures all workers and half of them', () => {
    expect(workerCandidates(6)).toEqual([6, 3]);
    expect(workerCandidates(3)).toEqual([3, 2]);
    expect(workerCandidates(2)).toEqual([2, 1]);
    expect(workerCandidates(1)).toEqual([1]);
    expect(workerCandidates(0)).toEqual([1]);
  });

  it('the load factor is parallel ÷ solo, at least 1, clamped, two decimals', () => {
    expect(loadFactor(100, 142.345)).toBe(1.42);
    expect(loadFactor(100, 80)).toBe(1);
    expect(loadFactor(100, 5000)).toBe(MAX_LOAD_FACTOR);
    expect(loadFactor(0, 100)).toBe(MAX_LOAD_FACTOR);
  });

  it('keeps the fewest workers within 95 % of the best throughput', () => {
    // 4 workers at factor 2 (rate 2) against 2 at 1.05 (rate 1.90): within 95 %, so 2.
    expect(
      chooseWorkers(100, [
        { workers: 4, ms: 200 },
        { workers: 2, ms: 105 },
      ]),
    ).toEqual({ workers: 2, cObs: 1.05 });
    // 2 at 1.2 (rate 1.67) is not: keep 4.
    expect(
      chooseWorkers(100, [
        { workers: 4, ms: 200 },
        { workers: 2, ms: 120 },
      ]),
    ).toEqual({ workers: 4, cObs: 2 });
    expect(chooseWorkers(100, [])).toBeNull();
    expect(chooseWorkers(100, [{ workers: 2, ms: 0 }])).toBeNull();
  });

  it('a measured factor changes the gates only through c_obs', () => {
    // 60 ms live battle on 2 workers: the default factor cuts the what-if runs, 1 keeps them all.
    expect(referenceNote(10, 1, 2, BASE)).toBe('ok');
    expect(referenceNote(60, DEFAULT_C_OBS, 2, BASE)).not.toBe('ok');
    expect(referenceNote(400, 1, 6, BASE)).toBe('preBattle');
  });
});

describe('reference battles', () => {
  const fixture = JSON.parse(
    readFileSync(new URL(`./fixtures/cup-pairs-mv${FREE_MODEL_VERSION}.json`, import.meta.url), {
      encoding: 'utf8',
    }),
  ) as {
    seed: number;
    runs: number;
    pairs: { a: string; b: string; longest: { run: number } }[];
  };

  it('are cup pairs at the all-pairs seed and their longest run, lightest first', () => {
    expect(CHECK_REFERENCES_LIST).toHaveLength(CHECK_REFERENCES);
    expect(CHECK_SEED).toBe(fixture.seed);
    let animals = 0;
    for (const r of CHECK_REFERENCES_LIST) {
      const row = fixture.pairs.find(
        (p) => p.a === `${r.a.sp} ${r.a.n}` && p.b === `${r.b.sp} ${r.b.n}`,
      );
      expect(row?.longest.run).toBe(r.run);
      const slot = referenceSlot(r);
      expect(slot.runs).toBe(fixture.runs);
      expect(() => cupFreeConfig(slot)).not.toThrow();
      expect(r.a.n + r.b.n).toBeGreaterThan(animals);
      animals = r.a.n + r.b.n;
    }
  });
});

describe('check messages', () => {
  const env = (from: string, body: unknown) => ({
    v: PROTOCOL_VERSION,
    from,
    sid: 'abcdefgh12345678',
    seq: 1,
    type: 'check',
    body,
  });
  const done = {
    phase: 'done',
    workers: 2,
    maxWorkers: 4,
    cObs: 1.3,
    ms: [5, 12, 60],
    notes: ['ok', 'ok', 'reduced'],
  };

  it('the studio asks with an empty body', () => {
    expect(parseEnvelope(env('studio', {}), 'studio')).toMatchObject({ body: {} });
    expect(parseEnvelope(env('studio', { go: 1 }), 'studio')).toBeNull();
  });

  it('the overlay reports a phase, and the result with what it set', () => {
    for (const phase of ['running', 'busy', 'failed']) {
      expect(parseEnvelope(env('overlay', { phase }), 'overlay')?.body).toEqual({ phase });
    }
    expect(parseEnvelope(env('overlay', done), 'overlay')?.body).toEqual(done);
  });

  it('rejects malformed results', () => {
    const bad = [
      { phase: 'running', extra: 1 },
      { phase: 'later' },
      { ...done, workers: 5 },
      { ...done, workers: 0 },
      { ...done, cObs: 0.5 },
      { ...done, cObs: Number.POSITIVE_INFINITY },
      { ...done, ms: [1, 2] },
      { ...done, ms: [1, 2, -3] },
      { ...done, notes: ['ok', 'ok'] },
      { ...done, notes: ['ok', 'ok', 'fast'] },
    ];
    for (const b of bad) expect(parseEnvelope(env('overlay', b), 'overlay')).toBeNull();
  });
});

describe('the studio verdict', () => {
  it('names the level and how the heaviest battle fares', () => {
    expect(checkVerdict(['ok', 'ok', 'reduced'])).toEqual({ level: 'all', big: null });
    expect(checkVerdict(['ok', 'reduced', 'noWhatIf'])).toEqual({ level: 'most', big: 'noWhatIf' });
    expect(checkVerdict(['ok', 'noWhatIf', 'preBattle'])).toEqual({
      level: 'some',
      big: 'preBattle',
    });
    expect(checkVerdict(['noWhatIf', 'noWhatIf', 'noCards'])).toEqual({
      level: 'none',
      big: 'noCards',
    });
  });
});

describe('the overlay runs the check only without a battle on screen', () => {
  it('allows the idle beats only', () => {
    for (const b of CHECK_BEATS) expect(checkAllowed(b)).toBe(true);
    for (const b of ['intro', 'battle', 'pause', 'resim', 'result', 'recap', 'prep', 'wait']) {
      expect(checkAllowed(b)).toBe(false);
    }
    expect(checkAllowed(undefined)).toBe(false);
  });
});

describe('runCheck', () => {
  /**
   * A pool whose batch jobs take `perWorkerMs(tasks)` × runs on a scripted clock, and whose live
   * re-simulations report the reference times in order (twice each).
   */
  function fakePool(capacity: number, perRunMs: (tasks: number) => number, live: number[]) {
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const sizes: number[] = [];
    const submitted: number[] = [];
    const liveQueue = live.flatMap((ms) => [ms * 2, ms]);
    const pool = {
      loadFactor: undefined as number | undefined,
      scheduler: {
        capacity,
        resize: (n: number) => sizes.push(n),
        submit: (spec: JobSpec) => {
          const first = spec.tasks[0]?.(1).msg;
          const runs = first?.type === 'run' ? first.end - first.start : 0;
          submitted.push(spec.tasks.length);
          clock += perRunMs(spec.tasks.length) * runs;
          return { promise: Promise.resolve([]) };
        },
      },
      replayLive: () => Promise.resolve({ liveSimMs: liveQueue.shift() ?? 0 }),
    };
    return { pool: pool as unknown as SimPool, sizes, submitted };
  }

  it('warms, times solo and each worker count, then sets the count and the factor', async () => {
    // 20 ms a run alone; 4 workers at once 40 ms (factor 2), 2 workers 21 ms (factor 1.05).
    const { pool, sizes, submitted } = fakePool(
      4,
      (tasks) => (tasks === 4 ? 40 : tasks === 2 ? 21 : 20),
      [5, 12, 300],
    );
    const body = await runCheck(pool);
    // Warm-up at 40 ms a run sizes 15 runs; the warm solo (20 ms) resizes to 30 and times again.
    expect(submitted).toEqual([4, 1, 1, 4, 2]);
    expect(body).toEqual({
      phase: 'done',
      workers: 2,
      maxWorkers: 4,
      cObs: 1.05,
      ms: [5, 12, 300],
      notes: [
        referenceNote(5, 1.05, 2, BASE),
        referenceNote(12, 1.05, 2, BASE),
        referenceNote(300, 1.05, 2, BASE),
      ],
    });
    expect(sizes).toEqual([4, 2]);
    expect(pool.loadFactor).toBe(1.05);
  });
});
