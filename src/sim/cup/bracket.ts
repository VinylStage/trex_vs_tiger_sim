/**
 * Bracket shapes of the Animal Cup (동물 최강전; RENEWAL-1.0 §4.2, owner decisions R7 and R31).
 * Pure data: single elimination over a power-of-two field, one `bestOf` per round. Entrants meet
 * in the order the curated list gives them (entry 2s against entry 2s+1 in the first round), and
 * the winners of slots 2s and 2s+1 meet in the next round, so a curated list fixes every
 * first-round pair.
 */

/** Cup formats, the `f` field of the §10.3 cup payload. */
export const CUP_FORMATS = ['std16', 'q8', 'q8bo3', 'long'] as const;
export type CupFormat = (typeof CUP_FORMATS)[number];

export interface CupRound {
  /** Battles in a series: 1, or 3 for best of 3. Always odd. */
  readonly bestOf: number;
}

export interface BracketShape {
  readonly format: CupFormat;
  /** Number of entrants, a power of two. */
  readonly entrants: number;
  /** Rounds from the first to the final; round r has `entrants / 2^(r+1)` matches. */
  readonly rounds: readonly CupRound[];
}

const rounds = (...bestOf: number[]): CupRound[] => bestOf.map((b) => ({ bestOf: b }));

/**
 * - `std16` 16강 기본 / Standard 16, the default: single battles to the semifinals, the final best
 *   of 3 (the 기본 preset of §4.2's session budget, 16–17 battles).
 * - `q8` 8강 빠른 대진 / Quick 8: single elimination, 7 battles (the 짧게 preset).
 * - `q8bo3` Quick 8, best of 3 in every round (14–21 battles).
 * - `long` Standard 16 with best of 3 from the quarterfinals (the 길게 preset, 22–29 battles).
 */
export const BRACKETS: Readonly<Record<CupFormat, BracketShape>> = {
  std16: { format: 'std16', entrants: 16, rounds: rounds(1, 1, 1, 3) },
  q8: { format: 'q8', entrants: 8, rounds: rounds(1, 1, 1) },
  q8bo3: { format: 'q8bo3', entrants: 8, rounds: rounds(3, 3, 3) },
  long: { format: 'long', entrants: 16, rounds: rounds(1, 3, 3, 3) },
};

export const isCupFormat = (v: unknown): v is CupFormat =>
  typeof v === 'string' && (CUP_FORMATS as readonly string[]).includes(v);

/** Wins that take a best-of-`bestOf` series. */
export const winsNeeded = (bestOf: number): number => (bestOf + 1) / 2;

/** Where a match's side comes from: an entry of the list, or the winner of an earlier match. */
export type CupFeed =
  | { readonly kind: 'entry'; readonly entry: number }
  | { readonly kind: 'winner'; readonly match: number };

export interface MatchSlot {
  /** Index in play order: round by round, slot by slot within a round. */
  readonly matchIndex: number;
  readonly round: number;
  /** Position within the round, from 0. */
  readonly slot: number;
  readonly bestOf: number;
  readonly feeds: readonly [CupFeed, CupFeed];
}

/** Every match of a format in play order. Matches are played strictly in this order. */
export function bracketMatches(format: CupFormat): MatchSlot[] {
  const shape = BRACKETS[format];
  const out: MatchSlot[] = [];
  let size = shape.entrants;
  let prevStart = 0;
  shape.rounds.forEach((r, round) => {
    const start = out.length;
    for (let slot = 0; slot < size / 2; slot++) {
      const feed = (k: number): CupFeed =>
        round === 0 ? { kind: 'entry', entry: k } : { kind: 'winner', match: prevStart + k };
      out.push({
        matchIndex: out.length,
        round,
        slot,
        bestOf: r.bestOf,
        feeds: [feed(2 * slot), feed(2 * slot + 1)],
      });
    }
    prevStart = start;
    size /= 2;
  });
  return out;
}

/** Fewest and most battles a format can take with one live battle per game. */
export function battleRange(format: CupFormat): { min: number; max: number } {
  let min = 0;
  let max = 0;
  let size = BRACKETS[format].entrants;
  for (const r of BRACKETS[format].rounds) {
    const matches = size / 2;
    min += matches * winsNeeded(r.bestOf);
    max += matches * r.bestOf;
    size = matches;
  }
  return { min, max };
}
