import { describe, expect, it } from 'vitest';
import type { EndReasonCounts } from '../src/sim/free/aggregate';
import { endsMostlyInRout } from '../src/ui/end-reason';
import { words } from '../src/ui/i18n';

describe('endsMostlyInRout (#328)', () => {
  it('is true only when rout is the most common end reason', () => {
    const c = (...k: EndReasonCounts): EndReasonCounts => k;
    expect(endsMostlyInRout(c(1, 499, 0, 0))).toBe(true);
    expect(endsMostlyInRout(c(0, 3, 2, 0))).toBe(true);
    expect(endsMostlyInRout(c(300, 200, 0, 0))).toBe(false);
    // A tie goes to the lower code (wipeout), as in commonEndReason.
    expect(endsMostlyInRout(c(5, 5, 0, 0))).toBe(false);
    expect(endsMostlyInRout(c(0, 0, 0, 0))).toBe(false);
  });
});

describe('Simple flight note (#328, audit F-01)', () => {
  it('no longer promises that every animal fights to the end, and names morale', () => {
    const ko = words('ko');
    const en = words('en');
    expect(ko['simple.flightNote']).not.toContain('끝까지 싸우는');
    expect(ko['simple.flightNote']).toContain('사기');
    expect(ko['simple.routWhy']).toContain('사기');
    expect(en['simple.flightNote']).not.toMatch(/fights to the end/i);
    expect(en['simple.flightNote']).toContain('morale');
    expect(en['simple.routWhy']).toContain('morale');
  });
});
