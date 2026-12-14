import { FREE_LIMITS, type FreeConfig } from '../sim/free/config';
import { FREE_SPECIES_IDS, freeSpeciesAt, type FreeSpeciesId } from '../sim/free/species';
import { withSideCount, withSideSpecies, type FreeSideIndex } from './free-form-model';

/**
 * Next-match suggestions under a Simple result (#346, audit F-25, mockup C2): up to three match-ups
 * one step away from the one just run, so a reader has something to try next without scrolling
 * back to the presets. Pure; unit-tested in tests/next-match.test.ts.
 *
 * - `swap`: the two sides traded (skipped for a mirror match of equal counts).
 * - `double`: the side that won fewer runs (B on a tie) at twice its count, while that fits the
 *   per-side and total limits.
 * - `similar`: side B replaced by the species whose preset body mass (mode, under the config's
 *   model version) is nearest to B's on a log scale, other than the two species on the field.
 */

export type NextMatchKind = 'swap' | 'double' | 'similar';

export interface NextMatch {
  kind: NextMatchKind;
  config: FreeConfig;
  /** The side the suggestion changes (`double`, `similar`). */
  side?: FreeSideIndex;
}

/** Preset body mass (kg, mode) of a species under model version `mv`. */
export const presetMass = (id: FreeSpeciesId, mv: number): number =>
  freeSpeciesAt(id, mv).traits.mass.range.mode;

/** The species nearest to `id` in preset body mass, other than those in `exclude`. */
export function similarSpecies(
  id: FreeSpeciesId,
  mv: number,
  exclude: readonly FreeSpeciesId[],
): FreeSpeciesId | null {
  const target = Math.log(presetMass(id, mv));
  let best: FreeSpeciesId | null = null;
  let bestD = Infinity;
  for (const s of FREE_SPECIES_IDS) {
    if (s === id || exclude.includes(s)) continue;
    const d = Math.abs(Math.log(presetMass(s, mv)) - target);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** The suggestions for a result of `c` with side A and side B win counts `aWins`, `bWins`. */
export function nextMatches(c: FreeConfig, aWins: number, bWins: number): NextMatch[] {
  const [a, b] = c.sides;
  const out: NextMatch[] = [];
  if (a.species !== b.species || a.count !== b.count) {
    const swapped = withSideCount(
      withSideCount(withSideSpecies(withSideSpecies(c, 0, b.species), 1, a.species), 0, b.count),
      1,
      a.count,
    );
    out.push({ kind: 'swap', config: swapped });
  }
  const weak: FreeSideIndex = aWins < bWins ? 0 : 1;
  const n = c.sides[weak].count * 2;
  const other = c.sides[weak === 0 ? 1 : 0].count;
  if (n <= FREE_LIMITS.sideCount[1] && n + other <= FREE_LIMITS.totalCount) {
    out.push({ kind: 'double', config: withSideCount(c, weak, n), side: weak });
  }
  const similar = similarSpecies(b.species, c.mv, [a.species]);
  if (similar) out.push({ kind: 'similar', config: withSideSpecies(c, 1, similar), side: 1 });
  return out;
}
