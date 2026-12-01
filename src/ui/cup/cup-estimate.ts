import { BRACKETS, bracketMatches, type CupFormat } from '../../sim/cup/bracket';
import { matchBestOf, type CupEntry } from '../../sim/cup/cup';
import type { CupDecider } from '../../sim/cup/decide';
import { PAUSE_FALLBACK, SLOW_SPAN_S, SLOW_SPEED, autoSpeed } from '../live-model';
import { BEAT_MS } from './cup-model';

/*
 * Length presets of the Animal Cup (#276; RENEWAL-1.0 §4.2 "Session time budget", owner decision
 * R31: 짧게 / 기본 / 길게) and the time estimate each one shows. The estimate is computed from
 * measured battle durations: the committed all-pairs measurement of the curated lists
 * (`tests/fixtures/cup-pairs-mv<mv>.json`, docs/CUP.md §11.4), played back at Live battle mode's
 * auto speed, plus the beat lengths. The page shows the rounded result (`CUP_LENGTHS`), and
 * tests/cup-lengths.test.ts recomputes it from the fixture, so the two cannot drift apart.
 */

/** The R31 presets in the order the setup lists them, and the format each plays. */
export const LENGTH_PRESETS = [
  { id: 'short', format: 'q8' },
  { id: 'standard', format: 'std16' },
  { id: 'long', format: 'long' },
  { id: 'variant', format: 'q8bo3' },
] as const satisfies readonly { id: string; format: CupFormat }[];
export type LengthPresetId = (typeof LENGTH_PRESETS)[number]['id'];

/** The default preset (R31: 기본). */
export const DEFAULT_LENGTH: LengthPresetId = 'standard';

/** Setup before the first match and the champion beat after the final (S, as in §4.2's table). */
export const SETUP_S = 120;
export const CEREMONY_S = 120;

/**
 * Real seconds of the beats around one battle: intro, result and recap in full, and half the card
 * pause's countdown for a typical pick (S; the dry run's picks took 5 s of the 20).
 */
export const BEATS_PER_BATTLE_S =
  (BEAT_MS.intro + BEAT_MS.pause / 2 + BEAT_MS.result + BEAT_MS.recap) / 1000;

/** Two slow moments per battle (first contact, the decisive moment) at `SLOW_SPEED`. */
const SLOW_EXTRA_S = 2 * SLOW_SPAN_S * (1 / SLOW_SPEED - 1);

/**
 * Real seconds a battle of `durationS` battle seconds takes in Live battle mode with a card: the
 * part before the card pause (at `PAUSE_FALLBACK` of the battle) at the auto speed of the whole
 * battle, the rest at the auto speed Live battle mode picks again for the remaining time after the
 * card (`autoSpeed`), plus the two slow moments. The card is assumed not to change the length.
 * The dry run measured 62–94 s per battle, mean 77 s (docs/CUP.md §12.5).
 */
export function battleRealSeconds(durationS: number): number {
  const before = PAUSE_FALLBACK * durationS;
  const after = durationS - before;
  return before / autoSpeed(durationS) + after / autoSpeed(after) + SLOW_EXTRA_S;
}

/** What the measurement says about one pair, side A the lower entry index. */
export interface PairMeasure {
  /** Side A's share of one battle: wins plus half the draws. */
  shareA: number;
  /** Median battle duration in battle seconds. */
  medianS: number;
}

export interface CupEstimate {
  /** Expected number of battles. */
  battles: number;
  /** Fewest and most battles. */
  minBattles: number;
  maxBattles: number;
  /** Expected session length in seconds, setup and ceremony included. */
  seconds: number;
}

/** Wins needed, the chance A takes the series and its expected length, for one-game share q. */
function series(bestOf: number, q: number): { win: number; games: number } {
  if (bestOf === 1) return { win: q, games: 1 };
  if (bestOf === 3) return { win: q * q * (3 - 2 * q), games: 2 + 2 * q * (1 - q) };
  throw new RangeError('best of 1 or 3 only');
}

/**
 * The expected length of a cup: every match's entrants as probabilities over the entries,
 * propagated through the bracket with each pair's measured share (cards and the tiebreak
 * ignored), each battle costing the beats plus its median duration at auto speed.
 */
export function estimateCup(
  format: CupFormat,
  decider: CupDecider,
  entries: readonly CupEntry[],
  pair: (a: CupEntry, b: CupEntry) => PairMeasure,
): CupEstimate {
  const winners: Map<number, number>[] = [];
  let battles = 0;
  let seconds = SETUP_S + CEREMONY_S;
  let minBattles = 0;
  let maxBattles = 0;
  for (const m of bracketMatches(format)) {
    const bestOf = matchBestOf(decider, m.bestOf);
    minBattles += (bestOf + 1) / 2;
    maxBattles += bestOf;
    const side = (k: 0 | 1): Map<number, number> => {
      const f = m.feeds[k];
      return f.kind === 'entry'
        ? new Map<number, number>([[f.entry, 1]])
        : (winners[f.match] ?? new Map<number, number>());
    };
    const out = new Map<number, number>();
    for (const [i, pi] of side(0)) {
      for (const [j, pj] of side(1)) {
        const [lo, hi] = i < j ? [i, j] : [j, i];
        const ea = entries[lo];
        const eb = entries[hi];
        if (!ea || !eb) throw new RangeError('entry out of range');
        const meas = pair(ea, eb);
        const q = i < j ? meas.shareA : 1 - meas.shareA;
        const p = pi * pj;
        const s = series(bestOf, q);
        battles += p * s.games;
        seconds += p * s.games * (BEATS_PER_BATTLE_S + battleRealSeconds(meas.medianS));
        out.set(i, (out.get(i) ?? 0) + p * s.win);
        out.set(j, (out.get(j) ?? 0) + p * (1 - s.win));
      }
    }
    winners.push(out);
  }
  if (BRACKETS[format].entrants !== entries.length) throw new RangeError('wrong entry count');
  return { battles, minBattles, maxBattles, seconds };
}

/**
 * What the setup shows per format and decider: expected battles (one decimal) and minutes
 * (rounded), from `estimateCup` over the model 5 measurement. tests/cup-lengths.test.ts fails
 * when a list, a beat length or the measurement changes without this table.
 */
export const CUP_LENGTHS: Readonly<
  Record<CupFormat, Readonly<Record<CupDecider, { battles: number; minutes: number }>>>
> = {
  std16: { live: { battles: 16.4, minutes: 44 }, pick: { battles: 15, minutes: 41 } },
  q8: { live: { battles: 7, minutes: 21 }, pick: { battles: 7, minutes: 21 } },
  q8bo3: { live: { battles: 15.8, minutes: 42 }, pick: { battles: 7, minutes: 21 } },
  long: { live: { battles: 23.1, minutes: 60 }, pick: { battles: 15, minutes: 41 } },
};
