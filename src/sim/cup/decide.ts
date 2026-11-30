import { EndReason, type EndReasonCode } from '../engine.ts';
import { FreeOutcome, type FreeOutcomeCode } from '../free/engine.ts';
import { tiebreakCoin } from './seeds.ts';

/**
 * Who wins a cup game (RENEWAL-1.0 §4.2, owner decision R7). A live battle decides by its outcome;
 * a draw (time limit, or both sides out in the same tick) goes to the §4.2 tiebreak. In the
 * opinion-pick format the pick decides and the battle is commentary.
 */

/** Deciders this model runs: R7 (a) one live battle, the default, and (d) opinion pick. */
export const CUP_DECIDERS = ['live', 'pick'] as const;
export type CupDecider = (typeof CUP_DECIDERS)[number];

export const isCupDecider = (v: unknown): v is CupDecider =>
  typeof v === 'string' && (CUP_DECIDERS as readonly string[]).includes(v);

/** What a battle runner reports for one live battle. */
export interface CupBattleResult {
  /** `FreeOutcome`: 0 side A, 1 side B, 2 draw. */
  readonly outcome: FreeOutcomeCode;
  /** `EndReason`: wipe-out, rout, time limit, both out at once. */
  readonly endReason: EndReasonCode;
  /**
   * Side A's remaining-strength share at the end, the "전력 비율" measure (`strengthRatio` of the
   * last frame, `src/sim/strength.ts`): in [0, 1], 0.5 when neither side has anyone fighting.
   */
  readonly strengthA: number;
}

/** Pre-match batch of the match config (`CUP_BATCH_RUNS` runs): wins of A, wins of B, draws. */
export interface BatchCounts {
  readonly a: number;
  readonly b: number;
  readonly draw: number;
}

/** How a game was decided. `strength`, `batch` and `coin` are a win on decision (판정승). */
export type DecidedBy = 'battle' | 'strength' | 'batch' | 'coin' | 'pick';

export const isWinOnDecision = (by: DecidedBy): boolean =>
  by === 'strength' || by === 'batch' || by === 'coin';

/** Step 1 margin: remaining-strength shares within this (absolute) difference are a tie (S). */
export const STRENGTH_TIE = 0.01;

/** Whether the live battle went to the tiebreak: a draw by outcome. */
export const isDrawn = (r: CupBattleResult): boolean => r.outcome === FreeOutcome.Draw;

/**
 * Whether deciding this battle needs the pre-match batch: a draw whose remaining-strength shares
 * are within `STRENGTH_TIE`. A both-out draw (`Mutual`) always is, since nobody is left (0.5).
 */
export const needsBatch = (r: CupBattleResult): boolean =>
  isDrawn(r) && Math.abs(2 * r.strengthA - 1) <= STRENGTH_TIE;

export interface GameDecision {
  readonly winner: 0 | 1;
  readonly by: DecidedBy;
}

/**
 * The §4.2 decision of one live battle:
 * 1. a decisive outcome wins;
 * 2. a draw goes to the higher remaining-strength share, unless the two shares are within 1%;
 * 3. then to the side with more wins in the pre-match batch (draws count half to both, so they
 *    do not move the comparison);
 * 4. an exact 50/50 batch goes to the seeded coin of this game.
 *
 * Throws when step 3 is reached without `batch`.
 */
export function decideBattle(
  r: CupBattleResult,
  batch: BatchCounts | undefined,
  cupSeed: number,
  matchIndex: number,
  game: number,
): GameDecision {
  if (r.outcome === FreeOutcome.A) return { winner: 0, by: 'battle' };
  if (r.outcome === FreeOutcome.B) return { winner: 1, by: 'battle' };
  if (!needsBatch(r)) return { winner: r.strengthA > 0.5 ? 0 : 1, by: 'strength' };
  if (!batch) throw new Error('tiebreak needs the pre-match batch');
  if (batch.a !== batch.b) return { winner: batch.a > batch.b ? 0 : 1, by: 'batch' };
  return { winner: tiebreakCoin(cupSeed, matchIndex, game), by: 'coin' };
}

/** A battle result is well formed: known outcome and end reason, a share in [0, 1]. */
export function isBattleResult(v: unknown): v is CupBattleResult {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  const reasons: readonly unknown[] = Object.values(EndReason);
  const outcomes: readonly unknown[] = Object.values(FreeOutcome);
  const s = o['strengthA'];
  return (
    outcomes.includes(o['outcome']) &&
    reasons.includes(o['endReason']) &&
    typeof s === 'number' &&
    Number.isFinite(s) &&
    s >= 0 &&
    s <= 1
  );
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

export function isBatchCounts(v: unknown): v is BatchCounts {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return isCount(o['a']) && isCount(o['b']) && isCount(o['draw']);
}
