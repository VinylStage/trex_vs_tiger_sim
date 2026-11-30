import { FreeOutcome, type FreeRunSummary } from '../../sim/free/engine';
import { BRACKETS, bracketMatches } from '../../sim/cup/bracket';
import {
  matchBestOf,
  type MatchView,
  type CupBattleSlot,
  type CupEntry,
  type CupSpec,
  type CupView,
} from '../../sim/cup/cup';
import type { BatchCounts } from '../../sim/cup/decide';
import { CUP_BATCH_RUNS, liveRunIndex, matchSeed } from '../../sim/cup/seeds';

/*
 * Pure rules of the cup runner on /play/ (#275, docs/CUP.md §12): beat lengths, round names, the
 * pre-match batch of a pair and which batches to compute ahead. The DOM lives in cup-mode.ts.
 */

/**
 * Default beat lengths in ms (S, RENEWAL-1.0 §4.2 "Match beats"): the prediction beat with the
 * intro, the card pause, the result and the recap. Every beat shows a running countdown and ends
 * by itself, so a cup plays to the end with the streamer's picks only.
 */
export const BEAT_MS = {
  intro: 30_000,
  pause: 20_000,
  result: 15_000,
  recap: 10_000,
} as const;

/** Round name key by the number of entrants left in it. */
export type RoundName = 'r16' | 'qf' | 'sf' | 'final';

export function roundName(spec: Pick<CupSpec, 'format'>, round: number): RoundName {
  const left = BRACKETS[spec.format].entrants >> round;
  return left >= 16 ? 'r16' : left === 8 ? 'qf' : left === 4 ? 'sf' : 'final';
}

/** Number of the match within its round, from 1. */
export const matchNumber = (slot: number): number => slot + 1;

/** Games the match plays to under the spec's decider. */
export const seriesLength = (spec: CupSpec, matchIndex: number): number =>
  matchBestOf(spec.decider, bracketMatches(spec.format)[matchIndex]?.bestOf ?? 1);

/**
 * The battle slot of game 0 of match `matchIndex` between two entries: what the pre-match batch
 * of that pair runs (`cupFreeConfig`). Later games of the series run the same config.
 */
export function pairSlot(
  spec: CupSpec,
  matchIndex: number,
  entrants: readonly [number, number],
): CupBattleSlot {
  const seed = matchSeed(spec.seed, matchIndex);
  const m = bracketMatches(spec.format)[matchIndex];
  return {
    battleIndex: -1,
    matchIndex,
    round: m?.round ?? 0,
    game: 0,
    entrants,
    sides: [spec.entries[entrants[0]] as CupEntry, spec.entries[entrants[1]] as CupEntry],
    mv: spec.mv,
    seed,
    runs: CUP_BATCH_RUNS,
    run: liveRunIndex(seed, 0, CUP_BATCH_RUNS),
  };
}

/** Cache key of a batch: everything its config depends on. */
export const batchKey = (slot: Pick<CupBattleSlot, 'mv' | 'seed' | 'sides' | 'runs'>): string =>
  JSON.stringify([slot.mv, slot.seed, slot.runs, slot.sides[0], slot.sides[1]]);

/** Wins of A, wins of B and draws of a batch. */
export function countsOf(summaries: readonly Pick<FreeRunSummary, 'outcome'>[]): BatchCounts {
  let a = 0;
  let b = 0;
  let draw = 0;
  for (const s of summaries) {
    if (s.outcome === FreeOutcome.A) a++;
    else if (s.outcome === FreeOutcome.B) b++;
    else draw++;
  }
  return { a, b, draw };
}

/** Side A's pre-match win chance: wins plus half the draws, over the runs (the 예상 승률). */
export function shareA(batch: BatchCounts): number {
  const n = batch.a + batch.b + batch.draw;
  return n === 0 ? 0.5 : (batch.a + batch.draw / 2) / n;
}

/**
 * The pairs whose batches to compute ahead (P3, §10.7) while match `current` plays: the next
 * match in play order. A side still decided by `current` itself gives both of its entrants, so
 * the batch is ready whichever wins; any other undecided side gives nothing.
 */
export function upcomingPairs(
  spec: Pick<CupSpec, 'format'>,
  view: CupView,
  current: number,
): { matchIndex: number; entrants: [number, number] }[] {
  const next = view.matches[current + 1];
  if (!next) return [];
  const feeds = bracketMatches(spec.format)[next.matchIndex]?.feeds;
  if (!feeds) return [];
  const options = (i: 0 | 1): number[] => {
    const known = next.entrants[i];
    if (known !== null) return [known];
    const f = feeds[i];
    if (f.kind !== 'winner' || f.match !== current) return [];
    const m = view.matches[current];
    return m ? m.entrants.filter((e): e is number => e !== null) : [];
  };
  const out: { matchIndex: number; entrants: [number, number] }[] = [];
  for (const a of options(0)) {
    for (const b of options(1)) out.push({ matchIndex: next.matchIndex, entrants: [a, b] });
  }
  return out;
}

/**
 * A bracket view from a winner checksum alone (a cup link's `w`, the result page): entrants and
 * winners, no games. Enough for `renderBracket`, which shows no score without games.
 */
export function viewFromWinners(spec: CupSpec, w: readonly (number | null)[]): CupView {
  const matches: MatchView[] = [];
  for (const m of bracketMatches(spec.format)) {
    const entrant = (k: 0 | 1): number | null => {
      const f = m.feeds[k];
      return f.kind === 'entry' ? f.entry : (matches[f.match]?.winner ?? null);
    };
    matches.push({
      matchIndex: m.matchIndex,
      round: m.round,
      slot: m.slot,
      bestOf: matchBestOf(spec.decider, m.bestOf),
      entrants: [entrant(0), entrant(1)],
      games: [],
      wins: [0, 0],
      winner: w[m.matchIndex] ?? null,
    });
  }
  return {
    matches,
    next: null,
    champion: matches[matches.length - 1]?.winner ?? null,
    agreement: { agree: 0, total: 0 },
  };
}
