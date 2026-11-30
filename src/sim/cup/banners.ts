import type { FreeTrace } from '../free/engine.ts';
import { sideStrength } from '../strength.ts';
import type { BatchCounts } from './decide.ts';

/*
 * The cup's banners (RENEWAL-1.0 §4.4; #278, docs/CUP.md §15): UPSET, COMEBACK and CARD SWING,
 * each a rule over data the cup reproduces from its link (the pre-match batch, the battle's trace,
 * the same run without cards), never over anything timed on the viewer's machine. Live battle
 * mode's own banners read its live chance bar, whose resolution the gates set per machine, so the
 * cup does not reuse them. Thresholds are S.
 */

export type CupBanner = 'upset' | 'comeback' | 'cardSwing';

/** UPSET: the match winner's pre-match share is under this (§4.4: "under 30%"). */
export const UPSET_SHARE = 0.3;

/** COMEBACK: the winner's condition trailed the loser's by at least this much. */
export const COMEBACK_GAP = 0.2;

/** COMEBACK checkpoints: evenly spaced frames, the start and the end left out. */
export const COMEBACK_CHECKPOINTS = 8;

/** A side's share of one battle in a batch: wins plus half the draws. */
export function batchShare(batch: BatchCounts, side: 0 | 1): number {
  const n = batch.a + batch.b + batch.draw;
  if (n === 0) return 0.5;
  return ((side === 0 ? batch.a : batch.b) + batch.draw / 2) / n;
}

/** UPSET of a decided match: its winner (side) had under `UPSET_SHARE` in the batch. */
export const isUpset = (batch: BatchCounts, winner: 0 | 1): boolean =>
  batchShare(batch, winner) < UPSET_SHARE;

/**
 * Each side's condition at the COMEBACK checkpoints: its fighting strength (Σ HP fraction × mass,
 * `sideStrength`) over its own strength in the first frame. Comparing conditions, not the
 * strength share, means a small pack that beats a giant is an upset, not a comeback.
 */
export function conditions(trace: FreeTrace): [number, number][] {
  const last = trace.frames.length - 1;
  if (last < 2) return [];
  const [a0, b0] = sideStrength(trace, 0);
  const out: [number, number][] = [];
  for (let j = 1; j < COMEBACK_CHECKPOINTS; j++) {
    const [a, b] = sideStrength(trace, Math.round((last * j) / COMEBACK_CHECKPOINTS));
    out.push([a0 > 0 ? a / a0 : 0, b0 > 0 ? b / b0 : 0]);
  }
  return out;
}

/** COMEBACK of a battle: at some checkpoint its winner's condition was `COMEBACK_GAP` behind. */
export function isComeback(trace: FreeTrace, winner: 0 | 1): boolean {
  const loser = winner === 0 ? 1 : 0;
  return conditions(trace).some((c) => c[winner] <= c[loser] - COMEBACK_GAP + 1e-12);
}

/** CARD SWING of a battle: the same run without its cards is decided for the other side. */
export const isCardSwing = (cards: number, winner: 0 | 1, withoutCards: 0 | 1): boolean =>
  cards > 0 && winner !== withoutCards;

export interface BannerInput {
  /** The match's pre-match batch. */
  batch: BatchCounts;
  /** The battle's trace and the side the battle was decided for (tiebreak included). */
  trace: FreeTrace;
  battleWinner: 0 | 1;
  /** Cards played in the battle, and the side the same run is decided for without them. */
  cards: number;
  withoutCards: 0 | 1;
  /** The side that won the match, if this battle decided it. */
  matchWinner: 0 | 1 | null;
}

/** The banners of one battle, in a fixed order: UPSET, COMEBACK, CARD SWING. */
export function cupBanners(i: BannerInput): CupBanner[] {
  const out: CupBanner[] = [];
  if (i.matchWinner !== null && isUpset(i.batch, i.matchWinner)) out.push('upset');
  if (isComeback(i.trace, i.battleWinner)) out.push('comeback');
  if (isCardSwing(i.cards, i.battleWinner, i.withoutCards)) out.push('cardSwing');
  return out;
}
