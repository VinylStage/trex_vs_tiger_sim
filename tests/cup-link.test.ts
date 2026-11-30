import { describe, expect, it } from 'vitest';
import {
  CUP_RULES_VERSION,
  cupPayloadObject,
  decodeCup,
  encodeCup,
  sameWinners,
  winnersConsistent,
} from '../src/share/cup-codec';
import {
  createCup,
  cupWinners,
  playCup,
  replayCup,
  viewCup,
  type BattleInput,
  type CupBattleSlot,
  type CupState,
} from '../src/sim/cup/cup';
import { curatedEntries } from '../src/sim/cup/curated';
import { freeCupRunner } from '../src/sim/cup/free-runner';
import type { CupFormat } from '../src/sim/cup/bracket';
import type { CupDecider } from '../src/sim/cup/decide';
import { CARD_IDS } from '../src/sim/free/cards';
import { FREE_MODEL_VERSION } from '../src/sim/free/version';
import { MAX_SHARE_LENGTH, base64UrlEncode } from '../src/ui/share';
import { cupMetaOf } from '../src/share/cup-meta';
import { cupTeamName } from '../src/share/result-text';
import { cardRounds, cupCardModel, cupCardTexts } from '../src/ui/cup/cup-card';
import { viewFromWinners } from '../src/ui/cup/cup-model';
import { bannedIn } from './banned-words';
import '../src/i18n/boot-all';

/*
 * The full cup link (#277, docs/SHARING.md#cup-links): a link reproduces every match. Each cup
 * here is played on the free engine with streamer inputs (a card in every battle, rerolls, picks,
 * a count override), encoded, decoded and replayed from the link alone.
 */

const POWER = CARD_IDS.indexOf('power-surge');
const MUD = CARD_IDS.indexOf('mud');

/** Deterministic streamer inputs: a card in every battle, alternating sides, some rerolls. */
const inputsFor =
  (decider: CupDecider, cnt = false) =>
  (slot: CupBattleSlot): BattleInput => ({
    iv:
      slot.battleIndex % 3 === 2
        ? [[1, MUD, 2]]
        : [[150 + 40 * slot.battleIndex, POWER, slot.battleIndex % 2]],
    rr: [slot.battleIndex % 2],
    ...(cnt && slot.round === 1 && slot.matchIndex === 4 ? { cnt: [1, 2] as const } : {}),
    ...(decider === 'pick' ? { pick: (slot.battleIndex % 2) as 0 | 1 } : {}),
  });

function played(format: CupFormat, decider: CupDecider, seed: number, cnt = false): CupState {
  const state = createCup({ format, decider, entries: curatedEntries(format), seed });
  return playCup(state, freeCupRunner(), inputsFor(decider, cnt));
}

describe('cup link reproduces every match (#277)', () => {
  const cases: [CupFormat, CupDecider, number, boolean][] = [
    ['std16', 'live', 20261130, false],
    ['q8bo3', 'live', 7, false],
    ['q8', 'pick', 99, true],
  ];
  it.each(cases)('%s / %s', (format, decider, seed, cnt) => {
    const state = played(format, decider, seed, cnt);
    expect(viewCup(state).champion).not.toBeNull();
    const text = encodeCup(state);
    expect(text.length).toBeLessThan(MAX_SHARE_LENGTH);
    const decoded = decodeCup(text);
    if (!decoded.ok) throw new Error(decoded.error);
    const { spec, inputs, w } = decoded.payload;
    expect(spec).toEqual(state.spec);
    expect(w).toEqual(cupWinners(state));
    // Rebuilt from the link alone, on the engine: the same battles, results and winners.
    const again = replayCup(spec, inputs, freeCupRunner());
    expect(again.log).toEqual(state.log);
    expect(sameWinners(again, w)).toBe(true);
    // Every match, game by game.
    const a = viewCup(again).matches;
    const b = viewCup(state).matches;
    expect(a).toEqual(b);
  });

  it('reproduces a cup in progress', () => {
    const full = played('q8', 'live', 3);
    const part = { ...full, log: full.log.slice(0, 4) };
    const decoded = decodeCup(encodeCup(part));
    if (!decoded.ok) throw new Error(decoded.error);
    expect(decoded.payload.w.filter((x) => x !== null)).toHaveLength(4);
    const again = replayCup(decoded.payload.spec, decoded.payload.inputs, freeCupRunner());
    expect(again.log).toEqual(part.log);
    expect(viewCup(again).next?.battleIndex).toBe(4);
  });
});

describe('cup payload (#277)', () => {
  const state = played('q8', 'pick', 5, true);

  it('follows the §10.3 shape with the rules version', () => {
    const o = cupPayloadObject(state);
    expect(Object.keys(o)).toEqual(['v', 'm', 'cv', 'mv', 'f', 'd', 'e', 'seed', 'x', 'w']);
    expect(o['v']).toBe(3);
    expect(o['m']).toBe('cup');
    expect(o['cv']).toBe(CUP_RULES_VERSION);
    expect(o['mv']).toBe(FREE_MODEL_VERSION);
    const x = o['x'] as unknown[][];
    expect(x[0]?.[0]).toBe(0);
    // Pick format: the fifth field is the pick, the fourth the count override or null.
    expect(x.every((e) => e.length === 5)).toBe(true);
    expect(x.some((e) => Array.isArray(e[3]))).toBe(true);
  });

  it('stays well under the share limit for the longest cup', () => {
    // `long` at its most battles (29), each with a full 64-card log.
    const s = createCup({ format: 'long', entries: curatedEntries('long'), seed: 1 });
    const o = cupPayloadObject(s);
    o['x'] = Array.from({ length: 29 }, (_, k) => [
      k,
      Array.from({ length: 4 }, (_, i) => [1000 + i, POWER, 1]),
      [1],
    ]);
    expect(base64UrlEncode(JSON.stringify(o)).length).toBeLessThan(MAX_SHARE_LENGTH / 2);
  });

  const mutate = (f: (o: Record<string, unknown>) => void): string => {
    const o = cupPayloadObject(state);
    f(o);
    return base64UrlEncode(JSON.stringify(o));
  };

  it('refuses a newer rules or model version', () => {
    expect(decodeCup(mutate((o) => (o['cv'] = CUP_RULES_VERSION + 1)))).toEqual({
      ok: false,
      error: 'newer',
    });
    expect(decodeCup(mutate((o) => (o['mv'] = FREE_MODEL_VERSION + 1)))).toEqual({
      ok: false,
      error: 'newer',
    });
    expect(decodeCup(mutate((o) => delete o['cv']))).toEqual({ ok: false, error: 'shape' });
  });

  it('refuses malformed parts', () => {
    expect(decodeCup('')).toEqual({ ok: false, error: 'length' });
    expect(decodeCup('a'.repeat(MAX_SHARE_LENGTH + 1))).toEqual({ ok: false, error: 'length' });
    expect(decodeCup('%%%')).toEqual({ ok: false, error: 'alphabet' });
    expect(decodeCup(base64UrlEncode('{'))).toEqual({ ok: false, error: 'json' });
    expect(decodeCup(mutate((o) => (o['m'] = 'free')))).toEqual({ ok: false, error: 'shape' });
    expect(decodeCup(mutate((o) => (o['f'] = 'std16')))).toEqual({ ok: false, error: 'spec' });
    expect(decodeCup(mutate((o) => (((o['x'] as number[][])[1] ?? [])[0] = 5)))).toEqual({
      ok: false,
      error: 'inputs',
    });
    // The pick format needs every pick.
    expect(
      decodeCup(mutate((o) => (o['x'] = (o['x'] as unknown[][]).map((e) => e.slice(0, 3))))),
    ).toEqual({ ok: false, error: 'inputs' });
    expect(decodeCup(mutate((o) => ((o['w'] as unknown[])[0] = 7)))).toEqual({
      ok: false,
      error: 'winners',
    });
  });

  it('checks winners against the bracket', () => {
    const spec = state.spec;
    expect(winnersConsistent(spec, cupWinners(state))).toBe(true);
    expect(winnersConsistent(spec, Array(7).fill(null))).toBe(true);
    // A quarterfinal decided before its feeding match.
    const w = cupWinners(state);
    expect(winnersConsistent(spec, [null, ...w.slice(1)])).toBe(false);
    expect(winnersConsistent(spec, w.slice(0, 6))).toBe(false);
  });
});

describe('cup result page and card (#277)', () => {
  const state = played('q8', 'live', 11);
  const text = encodeCup(state);
  const w = cupWinners(state);
  const champ = viewCup(state).champion ?? -1;
  const e = state.spec.entries[champ];

  it('previews the champion in the link meta', () => {
    for (const lang of ['ko', 'en'] as const) {
      const meta = cupMetaOf(`?c=${text}`, lang);
      expect(meta?.title).toContain(e ? cupTeamName(e.sp, e.n, lang) : '?');
      expect(meta?.description).toContain(String(state.log.length));
    }
    expect(cupMetaOf('?c=xyz', 'ko')).toBeNull();
    expect(cupMetaOf('?r=xyz', 'ko')).toBeNull();
  });

  it('draws the bracket from the winners alone', () => {
    const view = viewFromWinners(state.spec, w);
    expect(view.matches.map((m) => m.winner)).toEqual(w);
    expect(view.matches.map((m) => m.entrants)).toEqual(
      viewCup(state).matches.map((m) => m.entrants),
    );
    const m = cupCardModel(state.spec, w, state.log.length, 'en', 'example.org');
    expect(m.rounds.map((r) => r.round)).toEqual(['qf', 'sf', 'final']);
    expect(m.rounds.map((r) => r.matches.length)).toEqual([4, 2, 1]);
    expect(m.champion).toBe(e ? cupTeamName(e.sp, e.n, 'en') : '');
    expect(cardRounds(m, 'square').map((r) => r.round)).toEqual(['sf', 'final']);
    for (const s of cupCardTexts(m)) expect(bannedIn(s)).toBeNull();
    const open = cupCardModel(state.spec, Array(7).fill(null), 0, 'ko', 'example.org');
    expect(open.championLabel).toBe('진행 중');
  });
});
