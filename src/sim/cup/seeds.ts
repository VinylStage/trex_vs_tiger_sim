import type { CardDraw } from '../free/cards.ts';
import { Rng, deriveSeed } from '../rng.ts';

/**
 * Every random choice of a cup, derived from the cup seed (RENEWAL-1.0 §4.2 "Seeds and
 * reproduction"). Nothing here reads a clock or `Math.random`, so a cup link reproduces.
 */

/**
 * Pre-match batch size of a cup match (the "N = 100" of RENEWAL-1.0 §10.2). The match config runs
 * this many runs; its live battles are runs of that same batch, so changing it changes every cup
 * battle and needs a cup payload version.
 */
export const CUP_BATCH_RUNS = 100;

/**
 * Salt of the tiebreak coin, `deriveSeed(cupSeed, matchIndex, TIEBREAK_SALT)` (§4.2 step 3). The
 * engine's salts are 1–5 and the branch salts start at 6, but those take a config seed as master,
 * never the cup seed, so the value only has to differ from the match seed's salt 0.
 */
export const TIEBREAK_SALT = 0x0c0f;

/** The seed of match `matchIndex`: `deriveSeed(cupSeed, matchIndex)`, also its config's `seed`. */
export const matchSeed = (cupSeed: number, matchIndex: number): number =>
  deriveSeed(cupSeed >>> 0, matchIndex);

/**
 * Live run of game `game` of a match: the `game`-th distinct index drawn from `Rng(matchSeed)` over
 * `[0, runs)`. Distinct, so the games of a best-of-3 series are different battles of the same
 * batch. Requires `runs > game`.
 */
export function liveRunIndex(seed: number, game: number, runs: number = CUP_BATCH_RUNS): number {
  if (!Number.isInteger(game) || game < 0 || game >= runs) {
    throw new RangeError('game out of range');
  }
  const rng = new Rng(seed);
  const taken: number[] = [];
  while (taken.length <= game) {
    const r = rng.int(runs);
    if (!taken.includes(r)) taken.push(r);
  }
  return taken[game] as number;
}

/**
 * Tiebreak coin of game `game` of match `matchIndex`: 0 (side A) or 1 (side B). Game 0 takes the
 * first draw of `Rng(deriveSeed(cupSeed, matchIndex, TIEBREAK_SALT))`, as §4.2 states it; later
 * games of a series take the following draws, so each game has its own coin.
 */
export function tiebreakCoin(cupSeed: number, matchIndex: number, game: number): 0 | 1 {
  const rng = new Rng(deriveSeed(cupSeed >>> 0, matchIndex, TIEBREAK_SALT));
  let v = 0;
  for (let g = 0; g <= game; g++) v = rng.next();
  return v < 0.5 ? 0 : 1;
}

/**
 * Card draw of a cup battle (`drawCards`, MODEL.md §3.9): keyed by the match seed and the game
 * within the match, so the offered cards of a match do not depend on how long earlier series ran.
 */
export const cupCardDraw = (
  seed: number,
  game: number,
  pauseIndex: number,
  rerollCount: number,
): CardDraw => ({ seed, matchIndex: game, pauseIndex, rerollCount });
