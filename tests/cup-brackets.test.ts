import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../src/sim/config';
import { BRACKETS, CUP_FORMATS, bracketMatches } from '../src/sim/cup/bracket';
import { createCup, type CupBattleSlot, type CupEntry } from '../src/sim/cup/cup';
import {
  CURATED_BRACKETS,
  FIRST_ROUND_LIMIT,
  GROUP_ROUT,
  cupPairOverride,
  cupPairProblems,
  curatedBracket,
  curatedEntries,
  entryPairs,
  favouriteShare,
  firstRoundPairs,
  meetingRound,
  type CuratedBracket,
} from '../src/sim/cup/curated';
import { cupFreeConfig, freeCupRunner } from '../src/sim/cup/free-runner';
import { CUP_BATCH_RUNS } from '../src/sim/cup/seeds';
import { aggregateFree, routShare } from '../src/sim/free/aggregate';
import { FREE_LIMITS } from '../src/sim/free/config';
import { runAllFree } from '../src/sim/free/montecarlo';
import { ONE_ON_ONE, PRESET_LIMITS } from '../src/sim/free/presets';
import { FREE_SPECIES } from '../src/sim/free/species';
import { FREE_MODEL_VERSION } from '../src/sim/free/version';
import { RESIM_FACTOR, RESIM_LIMIT_MS, resimGate } from '../src/ui/live-gates';
import { bannedIn } from './banned-words';

/**
 * The curated Animal Cup brackets and their all-pairs test (#272; docs/CUP.md §11, RENEWAL-1.0
 * §4.2 and §12). In single elimination any two entrants can meet, so every unordered pair of a
 * list is a match that can occur. For each one:
 *
 * - the pair fits the total count (5,500) and the work budget at the cup batch size;
 * - its live battle passes gate (a), `resimGate` (`liveSimMs × 1.5 ≤ 500 ms`);
 * - it passes the preset rout check (median duration, rout share, a documented override);
 * - in the first round, the favourite wins less than `FIRST_ROUND_LIMIT` (95 %) of the runs.
 *
 * **The measurement is cached per model version.** Every pair runs `CUP_BATCH_RUNS` (100, the
 * cup's own pre-match batch) at the preset seed; the rows live in
 * `tests/fixtures/cup-pairs-mv<mv>.json`. A model version is frozen by its goldens (ADR-0008), so
 * its rows cannot drift: the default suite checks every row, recomputes only the first-round
 * pairs, and times every pair's longest run. `CUP_PAIRS=all` recomputes every pair (about 75 s on
 * one core); `UPDATE_CUP_FIXTURE=1` rewrites the newest model's file, and is needed when a model
 * version ships or a curated list changes. Quick 8 is a sub-list of Standard 16 in the same order,
 * so each distinct pair is measured once.
 */

const SEED = defaultConfig().seed;
const RUNS = CUP_BATCH_RUNS;
const FIXTURE = new URL(
  `./fixtures/cup-pairs-mv${String(FREE_MODEL_VERSION)}.json`,
  import.meta.url,
);

interface PairRow {
  /** `"<species> <count>"` of side A (the lower entry index) and side B. */
  a: string;
  b: string;
  wins: [number, number, number];
  share: { a: number; b: number; draw: number };
  medianS: number;
  /** null when no run was decided (JSON has no NaN). */
  rout: number | null;
  /** The longest run of the batch and its duration (s): the live battle gate (a) is timed on. */
  longest: { run: number; s: number };
}

interface Fixture {
  mv: number;
  seed: number;
  runs: number;
  pairs: PairRow[];
}

const label = (x: CupEntry): string => `${x.sp} ${String(x.n)}`;
const key = (a: CupEntry, b: CupEntry): string => `${label(a)} | ${label(b)}`;

const slotOf = (a: CupEntry, b: CupEntry, run = 0): CupBattleSlot => ({
  battleIndex: 0,
  matchIndex: 0,
  round: 0,
  game: 0,
  entrants: [0, 1],
  sides: [a, b],
  mv: FREE_MODEL_VERSION,
  seed: SEED,
  runs: RUNS,
  run,
});

/** The cup's own match config (`cupFreeConfig`) at the preset seed, measured like a preset. */
function measure(a: CupEntry, b: CupEntry): PairRow {
  const c = cupFreeConfig(slotOf(a, b));
  const { summaries } = runAllFree(c);
  const agg = aggregateFree(c, summaries);
  const rout = routShare(summaries);
  let longest = { run: 0, s: -1 };
  for (const s of summaries) if (s.duration > longest.s) longest = { run: s.run, s: s.duration };
  return {
    a: label(a),
    b: label(b),
    wins: [agg.aWins, agg.bWins, agg.draws],
    share: { a: agg.pA.p, b: agg.pB.p, draw: agg.pDraw.p },
    medianS: agg.duration.p50,
    rout: Number.isNaN(rout) ? null : rout,
    longest,
  };
}

const brackets: readonly CuratedBracket[] = Object.values(CURATED_BRACKETS);

/** Every distinct pair over both brackets, in bracket order (side A = the lower entry index). */
function allPairs(): [CupEntry, CupEntry][] {
  const seen = new Map<string, [CupEntry, CupEntry]>();
  for (const br of brackets) {
    for (const [i, j] of entryPairs(br.entries.length)) {
      const a = br.entries[i] as CupEntry;
      const b = br.entries[j] as CupEntry;
      if (!seen.has(key(a, b))) seen.set(key(a, b), [a, b]);
    }
  }
  return [...seen.values()];
}

if (process.env['UPDATE_CUP_FIXTURE']) {
  const fixture: Fixture = {
    mv: FREE_MODEL_VERSION,
    seed: SEED,
    runs: RUNS,
    pairs: allPairs().map(([a, b]) => measure(a, b)),
  };
  writeFileSync(FIXTURE, `${JSON.stringify(fixture, null, 1)}\n`);
}

const fixture: Fixture | null = existsSync(FIXTURE)
  ? (JSON.parse(readFileSync(FIXTURE, 'utf8')) as Fixture)
  : null;

const rowOf = (a: CupEntry, b: CupEntry): PairRow => {
  const r = fixture?.pairs.find((x) => x.a === label(a) && x.b === label(b));
  if (!r) throw new Error(`no fixture row for ${key(a, b)}`);
  return r;
};

const pairsOf = (br: CuratedBracket): [CupEntry, CupEntry, number, number][] =>
  entryPairs(br.entries.length).map(([i, j]) => [
    br.entries[i] as CupEntry,
    br.entries[j] as CupEntry,
    i,
    j,
  ]);

/** Round-robin strength: an entry's mean win share (draws half) over every other entry. */
function strengths(br: CuratedBracket): number[] {
  const sum = br.entries.map(() => 0);
  for (const [a, b, i, j] of pairsOf(br)) {
    const r = rowOf(a, b);
    sum[i] = (sum[i] ?? 0) + r.share.a + r.share.draw / 2;
    sum[j] = (sum[j] ?? 0) + r.share.b + r.share.draw / 2;
  }
  return sum.map((s) => s / (br.entries.length - 1));
}

/** Entry indices from the strongest down. */
const ranking = (br: CuratedBracket): number[] => {
  const s = strengths(br);
  return br.entries.map((_, i) => i).sort((x, y) => (s[y] ?? 0) - (s[x] ?? 0));
};

describe('curated brackets', () => {
  it('give every format a list of the right size that makes a valid cup', () => {
    for (const f of CUP_FORMATS) {
      const entries = curatedEntries(f);
      expect(entries, f).toHaveLength(BRACKETS[f].entrants);
      expect(createCup({ format: f, entries, seed: 1 }).spec.entries).toEqual(entries);
      expect(curatedBracket(f).formats).toContain(f);
    }
    expect(brackets.flatMap((b) => b.formats).sort()).toEqual([...CUP_FORMATS].sort());
  });

  it('use each species and count once per list, and keep social groups within the preset limit', () => {
    for (const br of brackets) {
      const labels = br.entries.map(label);
      expect(new Set(labels).size, br.id).toBe(labels.length);
      for (const x of br.entries) {
        expect(Number.isInteger(x.n) && x.n >= 1, label(x)).toBe(true);
        if (FREE_SPECIES[x.sp].social) expect(x.n, label(x)).toBeLessThanOrEqual(100);
      }
    }
    expect(PRESET_LIMITS.socialCount).toBe(100);
  });

  it('list Quick 8 as a sub-list of Standard 16 in the same order', () => {
    const std = CURATED_BRACKETS.std16.entries.map(label);
    const q8 = CURATED_BRACKETS.q8.entries.map(label);
    const at = q8.map((x) => std.indexOf(x));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((x, y) => x - y));
  });

  it('pairs every two entries, and meets them in the round bracketMatches gives', () => {
    for (const br of brackets) {
      const n = br.entries.length;
      expect(entryPairs(n)).toHaveLength((n * (n - 1)) / 2);
      expect(firstRoundPairs(n)).toEqual(
        bracketMatches(br.formats[0] as (typeof br.formats)[number])
          .filter((m) => m.round === 0)
          .map((m) => m.feeds.map((f) => (f.kind === 'entry' ? f.entry : -1))),
      );
    }
    // Every pair meets exactly in the match where its two entries' feeds first join.
    for (const f of CUP_FORMATS) {
      const reach: number[][] = [];
      const met = new Map<string, number>();
      for (const m of bracketMatches(f)) {
        const [x, y] = m.feeds.map((fd) =>
          fd.kind === 'entry' ? [fd.entry] : (reach[fd.match] ?? []),
        ) as [number[], number[]];
        for (const i of x) for (const j of y) met.set(`${String(i)},${String(j)}`, m.round);
        reach[m.matchIndex] = [...x, ...y];
      }
      const pairs = entryPairs(BRACKETS[f].entrants);
      expect(met.size, f).toBe(pairs.length);
      for (const [i, j] of pairs)
        expect(met.get(`${String(i)},${String(j)}`)).toBe(meetingRound(i, j));
    }
    expect([
      meetingRound(0, 1),
      meetingRound(0, 2),
      meetingRound(3, 4),
      meetingRound(0, 15),
    ]).toEqual([0, 1, 2, 3]);
  });

  it('carries names that use no banned words', () => {
    for (const br of brackets) {
      expect([br.name.ko, br.name.en].map(bannedIn).filter(Boolean), br.id).toEqual([]);
    }
    expect([ONE_ON_ONE, GROUP_ROUT].map(bannedIn).filter(Boolean)).toEqual([]);
  });
});

describe('rout-check overrides', () => {
  it('loosen only the rout limit: one on one, or a group on either side', () => {
    expect(cupPairOverride({ sp: 'lion', n: 1 }, { sp: 'tiger', n: 1 }).reason).toBe(ONE_ON_ONE);
    expect(cupPairOverride({ sp: 'trex', n: 1 }, { sp: 'raptor', n: 12 }).reason).toBe(GROUP_ROUT);
    expect(cupPairOverride({ sp: 'buffalo', n: 4 }, { sp: 'trex', n: 1 }).reason).toBe(GROUP_ROUT);
    for (const [a, b] of allPairs()) {
      const o = cupPairOverride(a, b);
      expect(o.minMedianS, key(a, b)).toBeUndefined();
      expect(o.reason.length).toBeGreaterThan(40);
    }
  });

  it('fail a short battle at the preset limit, whatever the override', () => {
    const a: CupEntry = { sp: 'trex', n: 1 };
    const b: CupEntry = { sp: 'tiger', n: 1 };
    expect(cupPairProblems(a, b, { medianS: 29.9, rout: 1 })).toEqual(['short']);
    expect(cupPairProblems(a, b, { medianS: 30, rout: 1 })).toEqual([]);
    expect(cupPairProblems(a, b, { medianS: 30, rout: NaN })).toEqual([]);
  });
});

describe.skipIf(fixture === null)(
  `all pairs (model ${String(FREE_MODEL_VERSION)}, seed ${String(SEED)}, ${String(RUNS)} runs each)`,
  () => {
    const f = fixture as Fixture;

    it('was measured at the documented model, seed and run count, for exactly the pairs that can occur', () => {
      expect([f.mv, f.seed, f.runs]).toEqual([FREE_MODEL_VERSION, SEED, RUNS]);
      expect(f.pairs.map((r) => `${r.a} | ${r.b}`)).toEqual(allPairs().map(([a, b]) => key(a, b)));
    });

    const recompute = process.env['CUP_PAIRS'] === 'all';
    const spot = recompute
      ? allPairs()
      : allPairs().filter(([a, b]) =>
          brackets.some((br) =>
            firstRoundPairs(br.entries.length).some(
              ([i, j]) => key(br.entries[i] as CupEntry, br.entries[j] as CupEntry) === key(a, b),
            ),
          ),
        );
    it.each(spot.map(([a, b]) => [key(a, b), a, b] as const))(
      '%s: the free engine reproduces the row',
      (_, a, b) => {
        expect(measure(a, b)).toEqual(rowOf(a, b));
      },
      120_000,
    );

    it('fits every pair in the total count and the work budget at the cup batch size', () => {
      for (const [a, b] of allPairs()) {
        expect(a.n + b.n, key(a, b)).toBeLessThanOrEqual(FREE_LIMITS.totalCount);
        expect(() => cupFreeConfig(slotOf(a, b)), key(a, b)).not.toThrow();
        expect(cupFreeConfig(slotOf(a, b)).runs, key(a, b)).toBe(RUNS);
      }
    });

    it('passes gate (a) for every pair: the longest run of its batch, timed as a live battle', () => {
      // The cup's live battle is one run of the batch, with a trace, exactly as freeCupRunner
      // plays it. Each pair's longest run is the costliest one the cup can draw. Best of three,
      // after a warm-up, so a scheduler hiccup does not fail a pair that is far inside the limit.
      const runner = freeCupRunner();
      const timed = (a: CupEntry, b: CupEntry, run: number): number => {
        const t0 = performance.now();
        runner.battle({ ...slotOf(a, b, run), iv: [] });
        return performance.now() - t0;
      };
      const [wa, wb] = allPairs()[0] as [CupEntry, CupEntry];
      for (let i = 0; i < 3; i++) timed(wa, wb, i);
      const over: string[] = [];
      for (const [a, b] of allPairs()) {
        const { run } = rowOf(a, b).longest;
        const ms = Math.min(timed(a, b, run), timed(a, b, run), timed(a, b, run));
        if (!resimGate(ms)) over.push(`${key(a, b)}: ${ms.toFixed(0)} ms`);
      }
      expect(over, `limit ${String(RESIM_LIMIT_MS / RESIM_FACTOR)} ms`).toEqual([]);
    }, 120_000);

    for (const br of brackets) {
      it(`${br.id}: every pair passes the preset rout check with its override`, () => {
        const failing = pairsOf(br)
          .map(([a, b]) => {
            const r = rowOf(a, b);
            const p = cupPairProblems(a, b, { medianS: r.medianS, rout: r.rout ?? NaN });
            return p.length > 0 ? `${key(a, b)}: ${p.join(', ')}` : null;
          })
          .filter(Boolean);
        expect(failing).toEqual([]);
      });

      it(`${br.id}: every first-round favourite wins less than ${String(FIRST_ROUND_LIMIT * 100)} %`, () => {
        for (const [i, j] of firstRoundPairs(br.entries.length)) {
          const r = rowOf(br.entries[i] as CupEntry, br.entries[j] as CupEntry);
          expect(favouriteShare(r.share), `${r.a} | ${r.b}`).toBeLessThan(FIRST_ROUND_LIMIT);
        }
      });

      it(`${br.id}: the two strongest entries lead opposite halves`, () => {
        // Strength is the round-robin mean win share over the whole list (docs/CUP.md §11.3).
        const [first, second] = ranking(br) as [number, number];
        const half = (i: number): number => Math.floor(i / (br.entries.length / 2));
        expect(half(first)).not.toBe(half(second));
        // Each is listed first in its quarter, so it plays the quarter's first match.
        for (const i of [first, second]) expect(i % (br.entries.length / 4)).toBe(0);
      });
    }
  },
);

it('has a measured fixture for the newest model, the one a new cup runs', () => {
  expect(
    fixture,
    `run UPDATE_CUP_FIXTURE=1 npx vitest run tests/cup-brackets.test.ts`,
  ).not.toBeNull();
});
