import { describe, expect, it } from 'vitest';
import { defaultFreeConfig } from '../src/sim/free/config';
import { FREE_SPECIES_IDS } from '../src/sim/free/species';
import { withSideCount, withSideSpecies } from '../src/ui/free-form-model';
import { nextMatches, presetMass, similarSpecies } from '../src/ui/next-match';

const lionTiger = withSideSpecies(withSideSpecies(defaultFreeConfig(), 0, 'lion'), 1, 'tiger');

describe('nextMatches', () => {
  it('offers the swapped sides, the weaker side doubled and a similar-weight side B', () => {
    const c = withSideCount(lionTiger, 1, 3);
    const out = nextMatches(c, 10, 490);
    expect(out.map((m) => m.kind)).toEqual(['swap', 'double', 'similar']);
    const [swap, double, similar] = out;
    expect(swap?.config.sides.map((s) => [s.species, s.count])).toEqual([
      ['tiger', 3],
      ['lion', 1],
    ]);
    expect(double?.side).toBe(0);
    expect(double?.config.sides[0].count).toBe(2);
    expect(double?.config.sides[1]).toEqual(c.sides[1]);
    expect(similar?.side).toBe(1);
    expect(similar?.config.sides[0]).toEqual(c.sides[0]);
    expect(similar?.config.sides[1].count).toBe(3);
    expect(['lion', 'tiger']).not.toContain(similar?.config.sides[1].species);
  });

  it('doubles side B on a tie', () => {
    expect(nextMatches(lionTiger, 250, 250).find((m) => m.kind === 'double')?.side).toBe(1);
  });

  it('skips the swap for a mirror match of equal counts', () => {
    const mirror = withSideSpecies(lionTiger, 1, 'lion');
    expect(nextMatches(mirror, 1, 2).map((m) => m.kind)).not.toContain('swap');
  });

  it('skips doubling past the per-side or total limit', () => {
    const big = withSideCount(withSideCount(lionTiger, 0, 3000), 1, 2000);
    expect(nextMatches(big, 0, 10).map((m) => m.kind)).not.toContain('double');
  });
});

describe('similarSpecies', () => {
  it('picks the nearest preset mass, never the species itself or an excluded one', () => {
    const mv = lionTiger.mv;
    for (const id of FREE_SPECIES_IDS) {
      const s = similarSpecies(id, mv, ['lion']);
      expect(s).not.toBe(id);
      expect(s).not.toBe('lion');
      if (!s) continue;
      const d = Math.abs(Math.log(presetMass(s, mv) / presetMass(id, mv)));
      for (const o of FREE_SPECIES_IDS) {
        if (o === id || o === 'lion') continue;
        expect(Math.abs(Math.log(presetMass(o, mv) / presetMass(id, mv)))).toBeGreaterThanOrEqual(
          d,
        );
      }
    }
  });
});
