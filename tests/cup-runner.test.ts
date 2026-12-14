import { describe, expect, it } from 'vitest';
import { bracketMatches } from '../src/sim/cup/bracket';
import { createCup, playCup, viewCup, type CupRunner } from '../src/sim/cup/cup';
import { curatedEntries } from '../src/sim/cup/curated';
import {
  EVENT_BUFF_CARDS,
  eventCards,
  isBuffCard,
  isEventMatch,
  underdogSide,
} from '../src/sim/cup/event';
import { CARD_IDS, drawCards } from '../src/sim/free/cards';
import { FreeOutcome } from '../src/sim/free/engine';
import { EndReason } from '../src/sim/engine';
import { FREE_MODEL_VERSION } from '../src/sim/free/version';
import {
  BEAT_MS,
  batchKey,
  countsOf,
  pairSlot,
  roundName,
  seriesLength,
  shareA,
  upcomingPairs,
} from '../src/ui/cup/cup-model';
import { CUP_WORDS } from '../src/ui/cup/cup-words';
import { cupExitHistory, cupFragment } from '../src/ui/link-route';
import { bannedIn } from './banned-words';

/** Side A always wins outright. */
const aWins: CupRunner = {
  battle: () => ({ outcome: FreeOutcome.A, endReason: EndReason.Wipeout, strengthA: 1 }),
  batch: () => ({ a: 60, b: 40, draw: 0 }),
};

describe('event matches (#275)', () => {
  it('are every 4th match in play order', () => {
    const events = bracketMatches('std16')
      .map((m) => m.matchIndex)
      .filter(isEventMatch);
    expect(events).toEqual([3, 7, 11]);
    expect(
      bracketMatches('q8')
        .map((m) => m.matchIndex)
        .filter(isEventMatch),
    ).toEqual([3]);
  });

  it('always offer a buff card, and change nothing when the draw has one', () => {
    let replaced = 0;
    for (let seed = 1; seed <= 400; seed++) {
      for (const morale of [true, false]) {
        const packs = { morale, whatIf: false };
        const d = { seed, matchIndex: 0, pauseIndex: 0, rerollCount: seed % 2 };
        const plain = drawCards(FREE_MODEL_VERSION, packs, d);
        const ev = eventCards(FREE_MODEL_VERSION, packs, d);
        expect(ev).toHaveLength(plain.length);
        expect(new Set(ev).size).toBe(ev.length);
        expect(ev.some(isBuffCard)).toBe(true);
        expect(eventCards(FREE_MODEL_VERSION, packs, d)).toEqual(ev);
        if (plain.some(isBuffCard)) expect(ev).toEqual(plain);
        else {
          replaced++;
          expect(ev.slice(0, -1)).toEqual(plain.slice(0, -1));
          // Morale cards stay out when morale is off.
          if (!morale) expect(ev).not.toContain(CARD_IDS.indexOf('rallying-cry'));
        }
      }
    }
    expect(replaced).toBeGreaterThan(0);
  });

  it('name only one-side buffs', () => {
    expect(EVENT_BUFF_CARDS).not.toContain('shaken');
    expect(EVENT_BUFF_CARDS).not.toContain('agitation');
    expect(
      eventCards(
        999,
        { morale: true, whatIf: false },
        { seed: 1, matchIndex: 0, pauseIndex: 0, rerollCount: 0 },
      ),
    ).toEqual([]);
  });

  it('name the underdog from the batch', () => {
    expect(underdogSide({ a: 30, b: 70, draw: 0 })).toBe(0);
    expect(underdogSide({ a: 70, b: 30, draw: 0 })).toBe(1);
    expect(underdogSide({ a: 50, b: 50, draw: 0 })).toBeNull();
  });
});

describe('cup runner model (#275)', () => {
  const spec = createCup({ format: 'std16', entries: curatedEntries('std16'), seed: 42 }).spec;

  it('keeps every beat with a countdown in the design range', () => {
    expect(BEAT_MS.intro).toBeGreaterThanOrEqual(30_000);
    expect(BEAT_MS.intro).toBeLessThanOrEqual(60_000);
    expect(BEAT_MS.pause).toBeGreaterThanOrEqual(15_000);
    expect(BEAT_MS.pause).toBeLessThanOrEqual(20_000);
  });

  it('names rounds by the teams left', () => {
    expect([0, 1, 2, 3].map((r) => roundName(spec, r))).toEqual(['r16', 'qf', 'sf', 'final']);
    expect([0, 1, 2].map((r) => roundName({ format: 'q8' }, r))).toEqual(['qf', 'sf', 'final']);
  });

  it('plays one game per match in the pick format', () => {
    expect(seriesLength(spec, 14)).toBe(3);
    expect(seriesLength({ ...spec, decider: 'pick' }, 14)).toBe(1);
  });

  it('gives the batch of a pair the slot the model plays', () => {
    const s0 = createCup(spec);
    const next = viewCup(s0).next;
    if (!next) throw new Error('no battle');
    const pair = pairSlot(spec, 0, [0, 1]);
    expect(batchKey(pair)).toBe(batchKey(next));
    expect(pair.run).toBe(next.run);
  });

  it('counts a batch and its share', () => {
    const c = countsOf([
      { outcome: FreeOutcome.A },
      { outcome: FreeOutcome.B },
      { outcome: FreeOutcome.Draw },
      { outcome: FreeOutcome.A },
    ]);
    expect(c).toEqual({ a: 2, b: 1, draw: 1 });
    expect(shareA(c)).toBe(0.625);
    expect(shareA({ a: 0, b: 0, draw: 0 })).toBe(0.5);
  });

  it('computes ahead the next match, or both candidates when this match feeds it', () => {
    let s = createCup(spec);
    // Match 0 playing: the next match is 1 (entries 2 v 3).
    expect(upcomingPairs(spec, viewCup(s), 0)).toEqual([{ matchIndex: 1, entrants: [2, 3] }]);
    s = playCup(s, aWins);
    // The whole cup with A winning: the final is entry 0 v entry 8.
    const done = viewCup(s);
    expect(done.champion).toBe(0);
    // While semifinal 2 (match 13) plays, the final's side B is decided by it: both candidates.
    const atSf2 = {
      ...done,
      matches: done.matches.map((m) =>
        m.matchIndex >= 13
          ? { ...m, winner: null, entrants: m.matchIndex === 14 ? [0, null] : m.entrants }
          : m,
      ),
    } as typeof done;
    expect(upcomingPairs(spec, atSf2, 13)).toEqual([
      { matchIndex: 14, entrants: [0, 8] },
      { matchIndex: 14, entrants: [0, 12] },
    ]);
    expect(upcomingPairs(spec, done, 14)).toEqual([]);
  });
});

describe('cup words (#275)', () => {
  it('have the same keys in both languages and no banned words', () => {
    expect(Object.keys(CUP_WORDS.en).sort()).toEqual(Object.keys(CUP_WORDS.ko).sort());
    for (const lang of ['ko', 'en'] as const) {
      for (const [k, v] of Object.entries(CUP_WORDS[lang])) {
        expect(bannedIn(v), `${lang} ${k}`).toBeNull();
      }
    }
  });
});

describe('cup fragment (#275)', () => {
  it('is read only from a leading cup= part', () => {
    expect(cupFragment('#cup=play')).toBe('play');
    expect(cupFragment('#cup=')).toBe('');
    expect(cupFragment('#s=abc')).toBeNull();
    expect(cupFragment('')).toBeNull();
    expect(cupFragment('#s=abc&cup=play')).toBeNull();
  });

  it('steps back to the simulator on Leave only when the page opened the cup itself (#342)', () => {
    expect(cupExitHistory(true)).toBe('back');
    expect(cupExitHistory(false)).toBe('replace');
  });
});
