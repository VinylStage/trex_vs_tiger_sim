import { describe, expect, it } from 'vitest';
import {
  COMEBACK_GAP,
  UPSET_SHARE,
  batchShare,
  conditions,
  cupBanners,
  isCardSwing,
  isComeback,
  isUpset,
} from '../src/sim/cup/banners';
import { battleRequest, createCup, NO_INPUT, viewCup } from '../src/sim/cup/cup';
import { curatedEntries } from '../src/sim/cup/curated';
import { cupFreeConfig } from '../src/sim/cup/free-runner';
import { FREE_FRAME_STRIDE, simulateFreeBattle, type FreeTrace } from '../src/sim/free/engine';
import { buildFreeDesign } from '../src/sim/free/design';
import { designRow } from '../src/sim/sampling';
import { sideStrength, strengthRatio } from '../src/sim/strength';

/*
 * The cup banners (#278, docs/CUP.md §15): each a rule over reproducible model data.
 */

/** A trace of two animals (one a side, mass 1) whose HP fractions follow `hp`. */
function fakeTrace(hp: [number, number][]): FreeTrace {
  return {
    counts: [1, 1],
    meta: { mass: [1, 1] },
    frames: hp.map(([a, b], k) => {
      const agents = new Float32Array(2 * FREE_FRAME_STRIDE);
      agents[3] = a;
      agents[FREE_FRAME_STRIDE + 3] = b;
      return { t: k, agents };
    }),
  } as unknown as FreeTrace;
}

describe('cup banners (#278)', () => {
  it('UPSET: the match winner had under 30 % before the match', () => {
    expect(batchShare({ a: 29, b: 71, draw: 0 }, 0)).toBeCloseTo(0.29);
    expect(batchShare({ a: 28, b: 70, draw: 2 }, 0)).toBeCloseTo(0.29);
    expect(isUpset({ a: 29, b: 71, draw: 0 }, 0)).toBe(true);
    expect(isUpset({ a: 30, b: 70, draw: 0 }, 0)).toBe(false);
    expect(isUpset({ a: 29, b: 71, draw: 0 }, 1)).toBe(false);
    expect(UPSET_SHARE).toBe(0.3);
  });

  it('COMEBACK: the winner trailed on condition, not on size', () => {
    // A trails 0.5 v 0.9 mid-battle, then wins.
    const back = fakeTrace([
      [1, 1],
      [0.8, 1],
      [0.6, 0.95],
      [0.5, 0.9],
      [0.5, 0.6],
      [0.45, 0.3],
      [0.4, 0.1],
      [0.4, 0.05],
      [0.4, 0],
    ]);
    expect(isComeback(back, 0)).toBe(true);
    // Level all the way: no comeback for either.
    const level = fakeTrace(Array.from({ length: 9 }, (_, k) => [1 - k / 10, 1 - k / 10]));
    expect(isComeback(level, 0)).toBe(false);
    expect(conditions(level)).toHaveLength(7);
    expect(COMEBACK_GAP).toBe(0.2);
  });

  it('CARD SWING: the cards flipped the battle', () => {
    expect(isCardSwing(1, 0, 1)).toBe(true);
    expect(isCardSwing(1, 0, 0)).toBe(false);
    expect(isCardSwing(0, 0, 1)).toBe(false);
  });

  it('lists the banners in a fixed order', () => {
    const back = fakeTrace([
      [1, 1],
      [0.5, 1],
      [0.5, 1],
      [0.5, 1],
      [0.5, 0.2],
      [0.5, 0],
      [0.5, 0],
      [0.5, 0],
      [0.5, 0],
    ]);
    expect(
      cupBanners({
        batch: { a: 10, b: 90, draw: 0 },
        trace: back,
        battleWinner: 0,
        cards: 1,
        withoutCards: 1,
        matchWinner: 0,
      }),
    ).toEqual(['upset', 'comeback', 'cardSwing']);
    expect(
      cupBanners({
        batch: { a: 10, b: 90, draw: 0 },
        trace: back,
        battleWinner: 0,
        cards: 0,
        withoutCards: 0,
        matchWinner: null,
      }),
    ).toEqual(['comeback']);
  });

  it('reads the same strength the tiebreak reads, on a real battle', () => {
    const s = createCup({ format: 'q8', entries: curatedEntries('q8'), seed: 3 });
    const slot = viewCup(s).next;
    if (!slot) throw new Error('no battle');
    const config = cupFreeConfig(battleRequest(slot, NO_INPUT));
    const { trace } = simulateFreeBattle(
      config,
      designRow(buildFreeDesign(config), slot.run),
      slot.run,
      true,
    );
    if (!trace) throw new Error('no trace');
    for (const k of [0, Math.floor(trace.frames.length / 2), trace.frames.length - 1]) {
      const [a, b] = sideStrength(trace, k);
      expect(strengthRatio(trace, k)).toBe(a + b > 0 ? a / (a + b) : 0.5);
    }
    for (const c of conditions(trace)) {
      expect(c[0]).toBeGreaterThanOrEqual(0);
      expect(c[0]).toBeLessThanOrEqual(1.5);
    }
  });
});
