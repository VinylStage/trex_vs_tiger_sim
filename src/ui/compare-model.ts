import type { EndReasonCounts, FreeAggregate } from '../sim/free/aggregate';
import type { FreeConfig } from '../sim/free/config';
import type { FreeSideIndex } from './free-form-model';

/**
 * Before/after comparison of the last runs (#337, audit F-10). The page keeps the newest
 * `RUN_HISTORY_MAX` results of this visit in memory (nothing is stored), and the result area
 * compares the newest with the one before it: what changed in the settings, how side A's win
 * share moved, and how the battles ended. Pure; unit-tested in tests/compare-model.test.ts.
 */

/** Results kept for the comparison and the history list, newest first. */
export const RUN_HISTORY_MAX = 3;

/** What a result keeps for the comparison: its settings and its counts. */
export interface RunRecord {
  config: FreeConfig;
  n: number;
  aWins: number;
  bWins: number;
  draws: number;
  endReasons: EndReasonCounts;
}

export const runRecord = (config: FreeConfig, agg: FreeAggregate): RunRecord => ({
  config,
  n: agg.n,
  aWins: agg.aWins,
  bWins: agg.bWins,
  draws: agg.draws,
  endReasons: [...agg.endReasons] as EndReasonCounts,
});

/** The history with `rec` as its newest entry, at most `RUN_HISTORY_MAX` long. */
export const pushRunRecord = (list: readonly RunRecord[], rec: RunRecord): RunRecord[] =>
  [rec, ...list].slice(0, RUN_HISTORY_MAX);

/** One setting change between two runs, in the order the result lists them. */
export type ConfigChange =
  /** A side's species or head count. */
  | { kind: 'team'; side: FreeSideIndex; from: FreeConfig['sides'][0]; to: FreeConfig['sides'][0] }
  | { kind: 'runs'; from: number; to: number }
  /** Any other settings (model constants, traits, arena, switches), counted, not named. */
  | { kind: 'other'; n: number };

export interface ConfigDiff {
  changes: ConfigChange[];
  /** Only the seed differs: the same match-up run again as a new batch. */
  seedOnly: boolean;
  /** Nothing differs, the seed included. */
  same: boolean;
}

/** Top-level settings counted under "other settings" (sides, runs and seed are listed apart). */
const OTHER_KEYS = [
  'mv',
  'packBuff',
  'herd',
  'globals',
  'arenaSize',
  'maxTime',
  'sampling',
  'individualCV',
  'morale',
  'flight',
] as const satisfies readonly (keyof FreeConfig)[];

const same = (x: unknown, y: unknown): boolean => JSON.stringify(x) === JSON.stringify(y);

/** Keys of two records whose values differ. */
function differingKeys(x: Record<string, unknown>, y: Record<string, unknown>): number {
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  let n = 0;
  for (const k of keys) if (!same(x[k], y[k])) n++;
  return n;
}

/**
 * What changed from `prev` to `cur`. A species change brings that side's preset traits along, so
 * a side's traits count as "other" only while its species stays the same.
 */
export function configChanges(prev: FreeConfig, cur: FreeConfig): ConfigDiff {
  const changes: ConfigChange[] = [];
  let other = 0;
  for (const side of [0, 1] as const) {
    const from = prev.sides[side];
    const to = cur.sides[side];
    if (from.species !== to.species || from.count !== to.count) {
      changes.push({ kind: 'team', side, from, to });
    }
    if (from.species === to.species) {
      other += differingKeys(from.params, to.params) + differingKeys(from.buff, to.buff);
    }
  }
  if (prev.runs !== cur.runs) changes.push({ kind: 'runs', from: prev.runs, to: cur.runs });
  for (const k of OTHER_KEYS) if (!same(prev[k], cur[k])) other++;
  if (other > 0) changes.push({ kind: 'other', n: other });
  const seedSame = prev.seed === cur.seed;
  return {
    changes,
    seedOnly: changes.length === 0 && !seedSame,
    same: changes.length === 0 && seedSame,
  };
}

/** Points below which a shift reads "about the same" (half a percentage point). */
export const SAME_SHARE = 0.005;

/** z of a two-sided 95% check of the difference between two shares. */
const Z95 = 1.96;

export interface ShareShift {
  /** Side A's win share now minus before (a fraction: 0.36 is 36 points). */
  diff: number;
  /** `up` / `down`, or `same` within `SAME_SHARE`. */
  dir: 'up' | 'down' | 'same';
  /**
   * True when the difference is larger than run-to-run noise at these run counts (two-share
   * normal check at 95%). Below that a re-run of either batch could close the gap.
   */
  beyondNoise: boolean;
}

/** How side A's win share moved from `prev` to `cur`. */
export function shareShift(prev: RunRecord, cur: RunRecord): ShareShift {
  const p1 = prev.n > 0 ? prev.aWins / prev.n : 0;
  const p2 = cur.n > 0 ? cur.aWins / cur.n : 0;
  const diff = p2 - p1;
  const se =
    prev.n > 0 && cur.n > 0
      ? Math.sqrt((p1 * (1 - p1)) / prev.n + (p2 * (1 - p2)) / cur.n)
      : Infinity;
  const dir = Math.abs(diff) < SAME_SHARE ? 'same' : diff > 0 ? 'up' : 'down';
  return { diff, dir, beyondNoise: dir !== 'same' && Math.abs(diff) > Z95 * se };
}
