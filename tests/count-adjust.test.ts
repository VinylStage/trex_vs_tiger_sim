import { describe, expect, it } from 'vitest';
import { FREE_LIMITS, defaultFreeConfig, type FreeConfig } from '../src/sim/free/config';
import { countAdjustments, withSideCount, type FreeSideIndex } from '../src/ui/free-form-model';

/*
 * What a count edit changed besides the typed number (#345, audit F-20): the form says so and marks
 * the field instead of changing the value without a word.
 */

const [LO, HI] = FREE_LIMITS.sideCount;
const TOTAL = FREE_LIMITS.totalCount;

const at = (a: number, b: number): FreeConfig =>
  withSideCount(withSideCount(defaultFreeConfig(), 0, a), 1, b);

const edit = (prev: FreeConfig, i: FreeSideIndex, typed: number) =>
  countAdjustments(prev, i, typed, withSideCount(prev, i, typed));

describe('countAdjustments', () => {
  it('is empty when the count is what was typed', () => {
    expect(edit(at(1, 1), 0, 12)).toEqual([]);
    expect(edit(at(1, 1), 1, HI)).toEqual([]);
    expect(edit(at(10, 10), 0, 10)).toEqual([]);
  });

  it('names the per-side maximum for 99999 (the audit case)', () => {
    expect(edit(at(1, 1), 0, 99999)).toEqual([{ side: 0, kept: HI, reason: 'max' }]);
  });

  it('names the minimum for 0 and negative counts', () => {
    expect(edit(at(5, 5), 0, 0)).toEqual([{ side: 0, kept: LO, reason: 'min' }]);
    expect(edit(at(5, 5), 1, -3)).toEqual([{ side: 1, kept: LO, reason: 'min' }]);
  });

  it('names rounding for a fraction', () => {
    expect(edit(at(5, 5), 0, 2.4)).toEqual([{ side: 0, kept: 2, reason: 'whole' }]);
  });

  it('names the total when side B gives way to side A', () => {
    // B typed within the per-side range but over what the total leaves it.
    expect(edit(at(HI, 1), 1, 1000)).toEqual([{ side: 1, kept: TOTAL - HI, reason: 'total' }]);
    // B typed over the per-side maximum, and the total leaves it even less.
    expect(edit(at(HI, 1), 1, 99999)).toEqual([{ side: 1, kept: TOTAL - HI, reason: 'total' }]);
  });

  it('reports side B when an edit of side A lowers it', () => {
    expect(edit(at(10, 1000), 0, HI)).toEqual([{ side: 1, kept: TOTAL - HI, reason: 'total' }]);
    expect(edit(at(10, 1000), 0, 99999)).toEqual([
      { side: 0, kept: HI, reason: 'max' },
      { side: 1, kept: TOTAL - HI, reason: 'total' },
    ]);
  });
});
