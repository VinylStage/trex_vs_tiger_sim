import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CUP_FORMATS } from '../src/sim/cup/bracket';
import { curatedEntries } from '../src/sim/cup/curated';
import { CUP_DECIDERS } from '../src/sim/cup/decide';
import type { CupEntry } from '../src/sim/cup/cup';
import { FREE_MODEL_VERSION } from '../src/sim/free/version';
import {
  CUP_LENGTHS,
  LENGTH_PRESETS,
  battleRealSeconds,
  estimateCup,
  type PairMeasure,
} from '../src/ui/cup/cup-estimate';

/*
 * The length presets' estimates (#276) come from the committed all-pairs measurement
 * (docs/CUP.md §11.4, §13): this test recomputes them and holds the table the page shows to it.
 */

interface Row {
  a: string;
  b: string;
  share: { a: number; b: number; draw: number };
  medianS: number;
}
const fixture = JSON.parse(
  readFileSync(
    new URL(`./fixtures/cup-pairs-mv${FREE_MODEL_VERSION}.json`, import.meta.url),
    'utf8',
  ),
) as { mv: number; pairs: Row[] };
const label = (e: CupEntry): string => `${e.sp} ${e.n}`;
const byPair = new Map(fixture.pairs.map((r) => [`${r.a}|${r.b}`, r]));
const pair = (a: CupEntry, b: CupEntry): PairMeasure => {
  const r = byPair.get(`${label(a)}|${label(b)}`);
  if (!r) throw new Error(`no measurement for ${label(a)} v ${label(b)}`);
  return { shareA: r.share.a + r.share.draw / 2, medianS: r.medianS };
};

const computed = () =>
  Object.fromEntries(
    CUP_FORMATS.map((f) => [
      f,
      Object.fromEntries(
        CUP_DECIDERS.map((d) => {
          const e = estimateCup(f, d, curatedEntries(f), pair);
          return [
            d,
            { battles: Math.round(e.battles * 10) / 10, minutes: Math.round(e.seconds / 60) },
          ];
        }),
      ),
    ]),
  );

describe('cup length presets (#276)', () => {
  it('cover the R31 presets and the variant, one format each', () => {
    expect(LENGTH_PRESETS.map((p) => p.format).sort()).toEqual([...CUP_FORMATS].sort());
  });

  it('show the estimate computed from the measured battles', () => {
    if (process.env['PRINT_CUP_LENGTHS']) console.log(JSON.stringify(computed(), null, 1));
    expect(CUP_LENGTHS).toEqual(computed());
  });

  it('stay within the battle range of each format', () => {
    for (const f of CUP_FORMATS) {
      const e = estimateCup(f, 'live', curatedEntries(f), pair);
      expect(e.battles).toBeGreaterThanOrEqual(e.minBattles - 1e-9);
      expect(e.battles).toBeLessThanOrEqual(e.maxBattles + 1e-9);
    }
  });

  it('plays a battle with a card in about the dry run time (62-94 s)', () => {
    expect(battleRealSeconds(46)).toBeGreaterThan(40);
    for (const d of [60, 279, 800]) {
      expect(battleRealSeconds(d)).toBeGreaterThan(40);
      expect(battleRealSeconds(d)).toBeLessThan(110);
    }
    // The longest measured run plays at the 16× cap on both sides of the card.
    expect(battleRealSeconds(1932)).toBeLessThan(1932 / 16 + 5);
  });
});
