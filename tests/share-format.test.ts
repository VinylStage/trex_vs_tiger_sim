import { describe, expect, it } from 'vitest';
import {
  pairPercents,
  pairText,
  runBoundText,
  runShareText,
  shareDigits,
} from '../src/share/share-format';

const EN = 'en-US';

describe('shareDigits', () => {
  it('uses whole percents below 1,000 runs and one decimal from 1,000', () => {
    expect(shareDigits(1)).toBe(0);
    expect(shareDigits(999)).toBe(0);
    expect(shareDigits(1000)).toBe(1);
    expect(shareDigits(100000)).toBe(1);
  });
});

describe('runShareText', () => {
  it('prints an ordinary share with the precision the run count supports', () => {
    expect(runShareText(53, 100, EN)).toBe('53%');
    expect(runShareText(5312, 10000, EN)).toBe('53.1%');
  });

  it('never prints 100% or 0% for all or none of the runs', () => {
    expect(runShareText(100, 100, EN)).toBe('> 99%');
    expect(runShareText(0, 100, EN)).toBe('< 1%');
    expect(runShareText(1000, 1000, EN)).toBe('> 99.9%');
    expect(runShareText(0, 1000, EN)).toBe('< 0.1%');
  });

  it('writes a share that would round to 0% or 100% the same way', () => {
    expect(runShareText(996, 1000, EN)).toBe('99.6%');
    expect(runShareText(9996, 10000, EN)).toBe('> 99.9%');
    expect(runShareText(4, 10000, EN)).toBe('< 0.1%');
    expect(runShareText(1, 300, EN)).toBe('< 1%');
  });

  it('has no share without runs', () => {
    expect(runShareText(0, 0, EN)).toBe('—');
  });

  it('follows the locale', () => {
    expect(runShareText(5312, 10000, 'ko-KR')).toBe('53.1%');
  });
});

describe('runBoundText', () => {
  it('prints exact bounds as 0% and 100%', () => {
    expect(runBoundText(0, 1000, EN)).toBe('0%');
    expect(runBoundText(1e-12, 1000, EN)).toBe('0%');
    expect(runBoundText(1, 1000, EN)).toBe('100%');
  });

  it('adds decimals instead of rounding a bound to 0% or 100%', () => {
    expect(runBoundText(0.5123, 10000, EN)).toBe('51.2%');
    expect(runBoundText(0.0004, 10000, EN)).toBe('0.04%');
    expect(runBoundText(0.9996, 10000, EN)).toBe('99.96%');
    expect(runBoundText(0.00001, 10000, EN)).toBe('< 0.01%');
    expect(runBoundText(0.99999, 10000, EN)).toBe('> 99.99%');
  });
});

describe('pairPercents', () => {
  it('adds up to 100', () => {
    for (let a = 0; a <= 1; a += 0.001) {
      const [pa, pb] = pairPercents(a);
      expect(pa + pb).toBe(100);
    }
  });

  it('never gives an estimate 0 or 100', () => {
    expect(pairPercents(0.004)).toEqual([1, 99]);
    expect(pairPercents(0.996)).toEqual([99, 1]);
    expect(pairPercents(0)).toEqual([1, 99]);
    expect(pairPercents(1)).toEqual([99, 1]);
  });

  it('treats a missing estimate as even', () => {
    expect(pairPercents(Number.NaN)).toEqual([50, 50]);
  });

  it('formats both sides', () => {
    expect(pairText(0.625, EN)).toEqual(['63%', '37%']);
    expect(pairText(0.88, EN)).toEqual(['88%', '12%']);
  });

  it('writes an estimate where all runs went one way as a bound', () => {
    expect(pairText(1, EN)).toEqual(['> 99%', '< 1%']);
    expect(pairText(0.996, EN)).toEqual(['> 99%', '< 1%']);
    expect(pairText(0, EN)).toEqual(['< 1%', '> 99%']);
    expect(pairText(0.993, EN)).toEqual(['99%', '1%']);
  });
});
