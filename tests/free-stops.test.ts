import { describe, expect, it } from 'vitest';
import type { FreeEvents } from '../src/ui/replay/free-events';
import {
  APPROACH_BOOST,
  advancePlayhead,
  freeStopsFromEvents,
  inApproach,
  tickAtStop,
} from '../src/ui/replay/free-stops';
import { CONTACT_LEAD_S, EVENT_LEAD_S } from '../src/ui/replay/timeline';

/* Event stepping of the free replay (#330, audit F-03): the classic stops from derived events. */

const base: FreeEvents = {
  duration: 60,
  firstContact: null,
  lastIncapacitation: null,
  events: [],
  stillStanding: [[], []],
};

const cluster = (kind: 'incapacitated' | 'fled', side: 0 | 1, t: number, count = 1) => ({
  kind,
  side,
  t,
  end: t,
  count,
  agents: [],
});

describe('free replay stops (#330)', () => {
  it('has no stops and no contact when nothing happens', () => {
    const s = freeStopsFromEvents(base);
    expect(s.ticks).toEqual([]);
    expect(Array.from(s.stops)).toEqual([]);
    expect(s.contact).toBeNull();
  });

  it('marks contact, incapacitations and flights, not morale breaks or encirclement', () => {
    const s = freeStopsFromEvents({
      ...base,
      firstContact: 19,
      events: [
        { kind: 'contact', t: 19 },
        cluster('incapacitated', 1, 65 / 2, 2),
        { kind: 'moraleBreak', side: 0, t: 40, from: 0, to: 0.5 },
        cluster('fled', 0, 41),
        { kind: 'encircle', side: 1, t: 44, end: 50, target: 3, attackers: 4 },
      ],
    });
    expect(s.ticks).toEqual([
      { t: 19, kind: 'contact', side: null, count: 1 },
      { t: 32.5, kind: 'incapacitated', side: 1, count: 2 },
      { t: 41, kind: 'fled', side: 0, count: 1 },
    ]);
    expect(Array.from(s.stops)).toEqual([19, 32.5, 41].map((t) => t - EVENT_LEAD_S));
    expect(s.contact).toBe(19 - CONTACT_LEAD_S);
  });

  it('clamps an early contact to 0 and merges stops closer than 0.05 s', () => {
    const s = freeStopsFromEvents({
      ...base,
      firstContact: 0.5,
      events: [
        { kind: 'contact', t: 0.5 },
        cluster('incapacitated', 0, 0.52),
        cluster('fled', 1, 9),
      ],
    });
    expect(s.contact).toBe(0);
    expect(Array.from(s.stops)).toEqual([0, 9 - EVENT_LEAD_S]);
  });

  it('finds the event a stop was made for', () => {
    const s = freeStopsFromEvents({
      ...base,
      firstContact: 10,
      events: [{ kind: 'contact', t: 10 }, cluster('fled', 1, 20, 3)],
    });
    expect(tickAtStop(s, 20 - EVENT_LEAD_S)).toEqual({ t: 20, kind: 'fled', side: 1, count: 3 });
    expect(tickAtStop(s, 10 - EVENT_LEAD_S)?.kind).toBe('contact');
    expect(tickAtStop(s, 15)).toBeNull();
  });
});

describe('approach fast-forward (#334, audit F-07)', () => {
  it('runs APPROACH_BOOST times the speed before first contact', () => {
    expect(advancePlayhead(0, 0.5, 2, 10)).toBeCloseTo(0.5 * 2 * APPROACH_BOOST);
    expect(inApproach(0, 10)).toBe(true);
    expect(inApproach(10, 10)).toBe(false);
  });

  it('switches to the chosen speed inside the step that reaches contact', () => {
    // 9 → 10 takes 1 / (2 × boost) s; the rest of the 0.5 s step runs at 2×.
    const reach = 1 / (2 * APPROACH_BOOST);
    expect(advancePlayhead(9, 0.5, 2, 10)).toBeCloseTo(10 + (0.5 - reach) * 2);
  });

  it('plays at the chosen speed after contact, without contact or with events off', () => {
    expect(advancePlayhead(12, 0.5, 2, 10)).toBeCloseTo(13);
    expect(advancePlayhead(0, 0.5, 2, null)).toBeCloseTo(1);
    expect(inApproach(0, null)).toBe(false);
  });

  it('turns a long approach into a short one at the default speed', () => {
    // A 14 s approach at 2× took 7 s of real time; with the boost it takes under 3 s (GX-08).
    let t = 0;
    let real = 0;
    while (t < 14) {
      t = advancePlayhead(t, 1 / 60, 2, 14);
      real += 1 / 60;
    }
    expect(real).toBeLessThan(3);
  });
});
