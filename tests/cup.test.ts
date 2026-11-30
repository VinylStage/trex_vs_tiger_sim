import { describe, expect, it } from 'vitest';
import { EndReason } from '../src/sim/engine';
import { FreeOutcome } from '../src/sim/free/engine';
import { FREE_SPECIES_IDS } from '../src/sim/free/species';
import { FREE_MODEL_VERSION } from '../src/sim/free/version';
import { deriveSeed, Rng } from '../src/sim/rng';
import {
  BRACKETS,
  CUP_FORMATS,
  battleRange,
  bracketMatches,
  winsNeeded,
  type CupFormat,
} from '../src/sim/cup/bracket';
import {
  NO_INPUT,
  battleRequest,
  createCup,
  cupInputs,
  cupWinners,
  isBattleInput,
  nextBattle,
  parseCupState,
  playCup,
  recordBattle,
  replayCup,
  serializeCup,
  viewCup,
  type BattleInput,
  type CupBattleRequest,
  type CupEntry,
  type CupRunner,
  type CupSpec,
} from '../src/sim/cup/cup';
import {
  STRENGTH_TIE,
  decideBattle,
  isWinOnDecision,
  needsBatch,
  type BatchCounts,
  type CupBattleResult,
} from '../src/sim/cup/decide';
import { freeCupRunner } from '../src/sim/cup/free-runner';
import {
  CUP_BATCH_RUNS,
  TIEBREAK_SALT,
  cupCardDraw,
  liveRunIndex,
  matchSeed,
  tiebreakCoin,
} from '../src/sim/cup/seeds';

/** Animal Cup model (#266; docs/CUP.md, RENEWAL-1.0 §4.2). */

const entries = (k: number): CupEntry[] =>
  Array.from({ length: k }, (_, i) => ({
    sp: FREE_SPECIES_IDS[i % FREE_SPECIES_IDS.length] as CupEntry['sp'],
    n: 1 + (i % 3),
  }));

const spec = (format: CupFormat, over: Partial<CupSpec> = {}): CupSpec => ({
  format,
  decider: 'live',
  entries: entries(BRACKETS[format].entrants),
  seed: 20261130,
  mv: FREE_MODEL_VERSION,
  ...over,
});

const A_WIN: CupBattleResult = {
  outcome: FreeOutcome.A,
  endReason: EndReason.Wipeout,
  strengthA: 1,
};
const B_WIN: CupBattleResult = { outcome: FreeOutcome.B, endReason: EndReason.Rout, strengthA: 0 };
const draw = (strengthA: number, mutual = false): CupBattleResult => ({
  outcome: FreeOutcome.Draw,
  endReason: mutual ? EndReason.Mutual : EndReason.TimeLimit,
  strengthA,
});

/**
 * Deterministic stub: a hash of everything the request carries decides the result, so any change
 * of seed, run, sides or log changes it. About one battle in five is a draw.
 */
function hashRunner(batch: BatchCounts = { a: 40, b: 50, draw: 10 }): CupRunner & {
  calls: CupBattleRequest[];
  batches: number;
} {
  const calls: CupBattleRequest[] = [];
  const self = {
    calls,
    batches: 0,
    battle(req: CupBattleRequest): CupBattleResult {
      calls.push(req);
      let h = deriveSeed(req.seed, req.run, req.sides[0].n * 7 + req.sides[1].n);
      for (const [t, c, s] of req.iv) h = deriveSeed(h, t, c * 3 + s);
      const rng = new Rng(h);
      const u = rng.next();
      if (u < 0.1) return draw(rng.next());
      if (u < 0.2) return draw(0.5, rng.next() < 0.5);
      return u < 0.6 ? A_WIN : B_WIN;
    },
    batch(): BatchCounts {
      self.batches++;
      return batch;
    },
  };
  return self;
}

/** Fixed sequence of results, then side A wins. */
const seqRunner = (results: CupBattleResult[], batch?: BatchCounts): CupRunner => {
  let i = 0;
  return {
    battle: () => results[i++] ?? A_WIN,
    batch: () => {
      if (!batch) throw new Error('batch not expected');
      return batch;
    },
  };
};

describe('bracket shapes', () => {
  it('has the R7 brackets and the R31 long variant', () => {
    expect(CUP_FORMATS).toEqual(['std16', 'q8', 'q8bo3', 'long']);
    expect(BRACKETS.std16.entrants).toBe(16);
    expect(BRACKETS.std16.rounds.map((r) => r.bestOf)).toEqual([1, 1, 1, 3]);
    expect(BRACKETS.q8.rounds.map((r) => r.bestOf)).toEqual([1, 1, 1]);
    expect(BRACKETS.q8bo3.rounds.map((r) => r.bestOf)).toEqual([3, 3, 3]);
    expect(BRACKETS.long.rounds.map((r) => r.bestOf)).toEqual([1, 3, 3, 3]);
  });

  it.each(CUP_FORMATS)('%s: a full single-elimination tree in play order', (f) => {
    const ms = bracketMatches(f);
    const n = BRACKETS[f].entrants;
    expect(ms).toHaveLength(n - 1);
    ms.forEach((m, i) => expect(m.matchIndex).toBe(i));
    // Every entry feeds exactly one first-round match, every non-final match feeds exactly one.
    const entryFeeds = ms.flatMap((m) => m.feeds.filter((f) => f.kind === 'entry'));
    expect(entryFeeds.map((f) => (f.kind === 'entry' ? f.entry : -1))).toEqual(
      Array.from({ length: n }, (_, i) => i),
    );
    const winnerFeeds = ms.flatMap((m) =>
      m.feeds.flatMap((f) => (f.kind === 'winner' ? [f.match] : [])),
    );
    expect([...winnerFeeds].sort((a, b) => a - b)).toEqual(
      Array.from({ length: n - 2 }, (_, i) => i),
    );
    // A match is fed only by earlier matches of the previous round.
    for (const m of ms) {
      for (const f of m.feeds) {
        if (f.kind === 'winner') {
          expect(f.match).toBeLessThan(m.matchIndex);
          expect(ms[f.match]?.round).toBe(m.round - 1);
        }
      }
    }
    expect(ms[ms.length - 1]?.round).toBe(BRACKETS[f].rounds.length - 1);
  });

  it('pairs entries 2s and 2s+1 in the first round', () => {
    const first = bracketMatches('std16').filter((m) => m.round === 0);
    expect(first.map((m) => m.feeds.map((f) => (f.kind === 'entry' ? f.entry : -1)))).toEqual(
      Array.from({ length: 8 }, (_, s) => [2 * s, 2 * s + 1]),
    );
  });

  it('counts battles as in the §4.2 session budget', () => {
    expect(battleRange('std16')).toEqual({ min: 16, max: 17 });
    expect(battleRange('q8')).toEqual({ min: 7, max: 7 });
    expect(battleRange('q8bo3')).toEqual({ min: 14, max: 21 });
    expect(battleRange('long')).toEqual({ min: 22, max: 29 });
    expect(winsNeeded(1)).toBe(1);
    expect(winsNeeded(3)).toBe(2);
  });
});

describe('seeds', () => {
  it('derives the match seed as deriveSeed(cupSeed, matchIndex)', () => {
    expect(matchSeed(7, 3)).toBe(deriveSeed(7, 3));
    expect(matchSeed(7, 3)).not.toBe(matchSeed(8, 3));
  });

  it('draws distinct live runs within the batch for the games of a series', () => {
    for (let m = 0; m < 50; m++) {
      const seed = matchSeed(99, m);
      const runs = [0, 1, 2].map((g) => liveRunIndex(seed, g));
      expect(new Set(runs).size).toBe(3);
      for (const r of runs) expect(r >= 0 && r < CUP_BATCH_RUNS).toBe(true);
      // Game 0 is the first draw of Rng(matchSeed).
      expect(runs[0]).toBe(new Rng(seed).int(CUP_BATCH_RUNS));
    }
    expect(() => liveRunIndex(1, 3, 3)).toThrow(RangeError);
  });

  it('takes the first tiebreak coin from deriveSeed(cupSeed, matchIndex, TIEBREAK_SALT)', () => {
    let heads = 0;
    for (let m = 0; m < 200; m++) {
      const c = tiebreakCoin(5, m, 0);
      expect(c).toBe(new Rng(deriveSeed(5, m, TIEBREAK_SALT)).next() < 0.5 ? 0 : 1);
      heads += c === 0 ? 1 : 0;
    }
    expect(heads).toBeGreaterThan(70);
    expect(heads).toBeLessThan(130);
    // Games of a series have their own coin.
    const coins = Array.from({ length: 16 }, (_, g) => tiebreakCoin(5, 0, g));
    expect(new Set(coins).size).toBe(2);
  });

  it('keys card draws by match seed and game', () => {
    expect(cupCardDraw(11, 2, 0, 1)).toEqual({
      seed: 11,
      matchIndex: 2,
      pauseIndex: 0,
      rerollCount: 1,
    });
  });
});

describe('tiebreak', () => {
  const coin = (m: number, g = 0): 0 | 1 => tiebreakCoin(1, m, g);

  it('a decisive battle wins outright', () => {
    expect(decideBattle(A_WIN, undefined, 1, 0, 0)).toEqual({ winner: 0, by: 'battle' });
    expect(decideBattle(B_WIN, undefined, 1, 0, 0)).toEqual({ winner: 1, by: 'battle' });
  });

  it('step 1: a time-limit draw goes to the higher remaining-strength share', () => {
    expect(decideBattle(draw(0.7), undefined, 1, 0, 0)).toEqual({ winner: 0, by: 'strength' });
    expect(decideBattle(draw(0.3), undefined, 1, 0, 0)).toEqual({ winner: 1, by: 'strength' });
    // Just outside the 1% margin: shares 50.6 : 49.4.
    expect(decideBattle(draw(0.506), undefined, 1, 0, 0).by).toBe('strength');
  });

  it('step 2: shares within 1% go to the pre-match batch', () => {
    const half = 0.5 + STRENGTH_TIE / 4;
    expect(needsBatch(draw(half))).toBe(true);
    expect(() => decideBattle(draw(half), undefined, 1, 0, 0)).toThrow();
    expect(decideBattle(draw(half), { a: 30, b: 60, draw: 10 }, 1, 0, 0)).toEqual({
      winner: 1,
      by: 'batch',
    });
    expect(decideBattle(draw(0.5), { a: 61, b: 39, draw: 0 }, 1, 0, 0)).toEqual({
      winner: 0,
      by: 'batch',
    });
  });

  it('a both-out draw has nobody left, so it skips to the batch', () => {
    const mutual = draw(0.5, true);
    expect(needsBatch(mutual)).toBe(true);
    expect(decideBattle(mutual, { a: 2, b: 1, draw: 97 }, 1, 0, 0).by).toBe('batch');
  });

  it('step 3: an exact 50/50 batch goes to the seeded coin', () => {
    for (let m = 0; m < 8; m++) {
      const d = decideBattle(draw(0.5), { a: 45, b: 45, draw: 10 }, 1, m, 0);
      expect(d).toEqual({ winner: coin(m), by: 'coin' });
    }
    expect(isWinOnDecision('coin')).toBe(true);
    expect(isWinOnDecision('strength')).toBe(true);
    expect(isWinOnDecision('batch')).toBe(true);
    expect(isWinOnDecision('battle')).toBe(false);
    expect(isWinOnDecision('pick')).toBe(false);
  });

  it('the cup records the batch only when the tiebreak needed it', () => {
    const c = createCup(spec('q8'));
    expect(() => recordBattle(c, NO_INPUT, draw(0.5))).toThrow(RangeError);
    const withBatch = recordBattle(c, NO_INPUT, draw(0.5), { a: 1, b: 1, draw: 98 });
    expect(withBatch.log[0]?.batch).toEqual({ a: 1, b: 1, draw: 98 });
    const g = viewCup(withBatch).matches[0]?.games[0];
    expect(g?.by).toBe('coin');
    expect(g?.winner).toBe(tiebreakCoin(c.spec.seed, 0, 0));
    const strength = recordBattle(c, NO_INPUT, draw(0.8), { a: 1, b: 1, draw: 98 });
    expect(strength.log[0]?.batch).toBeUndefined();
  });

  it('playCup asks the runner for the batch only on near-even draws', () => {
    const r = hashRunner();
    const s = playCup(createCup(spec('std16')), r);
    const needed = s.log.filter((x) => needsBatch(x.result)).length;
    expect(needed).toBeGreaterThan(0);
    expect(r.batches).toBe(needed);
  });
});

describe('best of 3', () => {
  it('plays to two wins, with each game its own run of the match batch', () => {
    const s = playCup(createCup(spec('q8bo3')), seqRunner([A_WIN, B_WIN, B_WIN]));
    const v = viewCup(s);
    const m0 = v.matches[0];
    expect(m0?.games.map((g) => g.winner)).toEqual([0, 1, 1]);
    expect(m0?.wins).toEqual([1, 2]);
    expect(m0?.winner).toBe(1);
    // Every other match is a 2–0 sweep for side A.
    for (const m of v.matches.slice(1)) expect(m.wins).toEqual([2, 0]);
    expect(s.log).toHaveLength(3 + 2 * 6);
  });

  it('gives the games of a series one match seed and distinct runs', () => {
    const r = hashRunner();
    const s = playCup(createCup(spec('q8bo3')), {
      battle: (req) => {
        r.calls.push(req);
        return req.game === 1 ? B_WIN : A_WIN;
      },
      batch: () => ({ a: 0, b: 0, draw: 0 }),
    });
    const m0 = r.calls.filter((c) => c.matchIndex === 0);
    expect(m0).toHaveLength(3);
    expect(new Set(m0.map((c) => c.seed)).size).toBe(1);
    expect(new Set(m0.map((c) => c.run)).size).toBe(3);
    expect(m0.map((c) => c.battleIndex)).toEqual([0, 1, 2]);
    expect(viewCup(s).champion).toBe(0);
  });

  it('a decision win counts as a series win', () => {
    const s = playCup(createCup(spec('q8bo3')), seqRunner([draw(0.9), draw(0.1), A_WIN]));
    const g = viewCup(s).matches[0]?.games ?? [];
    expect(g.map((x) => [x.winner, x.by])).toEqual([
      [0, 'strength'],
      [1, 'strength'],
      [0, 'battle'],
    ]);
  });

  it('the std16 final is best of 3', () => {
    const v = viewCup(playCup(createCup(spec('std16')), seqRunner([])));
    expect(v.matches.map((m) => m.bestOf)).toEqual([...Array<number>(14).fill(1), 3]);
    expect(v.matches[14]?.games).toHaveLength(2);
  });
});

describe('opinion picks', () => {
  const pickSpec = spec('std16', { decider: 'pick' });

  it('the pick decides; the battle is commentary and feeds the agreement score', () => {
    const picks: (0 | 1)[] = [];
    const s = playCup(createCup(pickSpec), hashRunner(), (slot) => {
      const pick: 0 | 1 = (slot.matchIndex * 7) % 3 === 0 ? 1 : 0;
      picks.push(pick);
      return { iv: [], rr: [], pick };
    });
    const v = viewCup(s);
    // One pick per match, even in the best-of-3 final.
    expect(s.log).toHaveLength(15);
    let agree = 0;
    v.matches.forEach((m, i) => {
      const g = m.games[0];
      expect(m.games).toHaveLength(1);
      expect(g?.by).toBe('pick');
      expect(g?.winner).toBe(picks[i]);
      expect(m.winner).toBe(m.entrants[picks[i] as 0 | 1]);
      if (g?.battleWinner === picks[i]) agree++;
    });
    expect(v.agreement).toEqual({ agree, total: 15 });
  });

  it('a cup completes with streamer picks only', () => {
    const s = playCup(createCup(pickSpec), hashRunner(), () => ({ iv: [], rr: [], pick: 0 }));
    // Side A always picked: entry 0 beats everyone.
    expect(viewCup(s).champion).toBe(0);
  });

  it('a pick is required in the pick format and refused in the live format', () => {
    expect(isBattleInput({ iv: [], rr: [] }, 'pick')).toBe(false);
    expect(isBattleInput({ iv: [], rr: [], pick: 1 }, 'pick')).toBe(true);
    expect(isBattleInput({ iv: [], rr: [], pick: 1 }, 'live')).toBe(false);
    expect(() => recordBattle(createCup(pickSpec), NO_INPUT, A_WIN)).toThrow(RangeError);
  });
});

describe('inputs', () => {
  it('folds a count override into the request and keeps the entry unchanged', () => {
    const c = createCup(spec('q8'));
    const slot = nextBattle(c);
    if (!slot) throw new Error('no slot');
    const req = battleRequest(slot, { iv: [[10, 2, 0]], rr: [1], cnt: [1, 9] });
    expect(req.sides[1].n).toBe(9);
    expect(req.sides[0]).toEqual(c.spec.entries[0]);
    expect(c.spec.entries[1]?.n).not.toBe(9);
    expect(req.iv).toEqual([[10, 2, 0]]);
  });

  it('rejects malformed inputs', () => {
    const bad: unknown[] = [
      null,
      { iv: [], rr: [-1] },
      { iv: [[1, 2]], rr: [] },
      { iv: [[1, 2, 3]], rr: [] },
      { iv: [[1.5, 2, 0]], rr: [] },
      { iv: [], rr: [], cnt: [2, 5] },
      { iv: [], rr: [], cnt: [0, 0] },
      { iv: [], rr: [], cnt: [0, 5001] },
      { iv: Array(65).fill([0, 0, 0]), rr: [] },
    ];
    for (const b of bad) expect(isBattleInput(b, 'live')).toBe(false);
    expect(isBattleInput({ iv: [[0, 13, 2]], rr: [0, 2], cnt: [0, 5000] }, 'live')).toBe(true);
  });

  it('rejects invalid specs and results', () => {
    expect(() => createCup({ ...spec('q8'), entries: entries(7) })).toThrow(RangeError);
    expect(() => createCup({ ...spec('q8'), seed: -1 })).toThrow(RangeError);
    expect(() => createCup({ ...spec('q8'), mv: FREE_MODEL_VERSION + 1 })).toThrow(RangeError);
    expect(() =>
      createCup({
        ...spec('q8'),
        entries: [{ sp: 'dragon' as CupEntry['sp'], n: 1 }, ...entries(7)],
      }),
    ).toThrow(RangeError);
    const c = createCup(spec('q8'));
    expect(() => recordBattle(c, NO_INPUT, { ...A_WIN, strengthA: 2 })).toThrow(RangeError);
    expect(() => recordBattle(c, NO_INPUT, { ...A_WIN, outcome: 5 as never })).toThrow(RangeError);
  });

  it('defaults to the live decider and this build’s model version', () => {
    const { format, entries: e, seed } = spec('q8');
    const c = createCup({ format, entries: e, seed });
    expect(c.spec.decider).toBe('live');
    expect(c.spec.mv).toBe(FREE_MODEL_VERSION);
  });
});

describe('a full cup', () => {
  it('a 16-entrant cup completes with a stub runner', () => {
    const r = hashRunner();
    const s = playCup(createCup(spec('std16')), r);
    const v = viewCup(s);
    expect(v.next).toBeNull();
    expect(v.champion).not.toBeNull();
    expect(s.log.length).toBeGreaterThanOrEqual(16);
    expect(s.log.length).toBeLessThanOrEqual(17);
    // Each entrant loses at most once, and only the champion never loses.
    const losers = v.matches.map((m) =>
      m.entrants[0] === m.winner ? m.entrants[1] : m.entrants[0],
    );
    expect(new Set(losers).size).toBe(15);
    expect(losers).not.toContain(v.champion);
    // Later rounds are fed by the earlier winners.
    for (const m of v.matches.filter((x) => x.round > 0)) {
      const feeders = v.matches.filter((x) => x.round === m.round - 1 && x.slot >> 1 === m.slot);
      expect(m.entrants).toEqual(feeders.map((x) => x.winner));
    }
    expect(() => recordBattle(s, NO_INPUT, A_WIN)).toThrow('the cup is over');
  });

  it('every format completes', () => {
    for (const f of CUP_FORMATS) {
      const s = playCup(createCup(spec(f)), hashRunner());
      const { min, max } = battleRange(f);
      expect(viewCup(s).champion).not.toBeNull();
      expect(s.log.length).toBeGreaterThanOrEqual(min);
      expect(s.log.length).toBeLessThanOrEqual(max);
    }
  });
});

describe('determinism and reproduction', () => {
  const inputsFor = (slot: { battleIndex: number }): BattleInput =>
    slot.battleIndex % 3 === 0
      ? { iv: [[slot.battleIndex * 10, slot.battleIndex % 14, slot.battleIndex % 3]], rr: [1] }
      : NO_INPUT;

  it('the same seed and inputs give the same cup', () => {
    for (const f of CUP_FORMATS) {
      const a = playCup(createCup(spec(f)), hashRunner(), inputsFor);
      const b = playCup(createCup(spec(f)), hashRunner(), inputsFor);
      expect(serializeCup(a)).toBe(serializeCup(b));
    }
  });

  it('a different cup seed gives different match seeds and, here, a different cup', () => {
    const a = hashRunner();
    const b = hashRunner();
    playCup(createCup(spec('std16')), a);
    playCup(createCup(spec('std16', { seed: 1 })), b);
    expect(a.calls[0]?.seed).not.toBe(b.calls[0]?.seed);
    expect(a.calls.map((c) => c.seed)).toEqual(
      a.calls.map((c) => matchSeed(20261130, c.matchIndex)),
    );
  });

  it('replays a cup from its spec and inputs (the cup link contract)', () => {
    for (const f of CUP_FORMATS) {
      for (const decider of ['live', 'pick'] as const) {
        const src = playCup(createCup(spec(f, { decider })), hashRunner(), (slot) => ({
          ...inputsFor(slot),
          ...(decider === 'pick' ? { pick: (slot.battleIndex % 2) as 0 | 1 } : {}),
        }));
        const again = replayCup(src.spec, cupInputs(src), hashRunner());
        expect(again).toEqual(src);
        expect(cupWinners(again)).toEqual(cupWinners(src));
      }
    }
  });

  it('a partial replay is a cup in progress; extra inputs are refused', () => {
    const src = playCup(createCup(spec('q8')), hashRunner());
    const part = replayCup(src.spec, cupInputs(src).slice(0, 3), hashRunner());
    expect(part.log).toEqual(src.log.slice(0, 3));
    expect(nextBattle(part)?.battleIndex).toBe(3);
    expect(() => replayCup(src.spec, [...cupInputs(src), NO_INPUT], hashRunner())).toThrow();
  });
});

describe('state round trip', () => {
  it('serialises to JSON and parses back to an equal state at every step', () => {
    const r = hashRunner();
    let s = createCup(spec('q8bo3', { decider: 'live' }));
    for (;;) {
      const back = parseCupState(serializeCup(s));
      expect(back).toEqual(s);
      expect(back && viewCup(back)).toEqual(viewCup(s));
      const slot = nextBattle(s);
      if (!slot) break;
      const res = r.battle(battleRequest(slot, NO_INPUT));
      s = recordBattle(s, NO_INPUT, res, needsBatch(res) ? r.batch(slot) : undefined);
    }
    expect(viewCup(s).champion).not.toBeNull();
  });

  it('parses only valid states', () => {
    const good = serializeCup(playCup(createCup(spec('q8')), hashRunner()));
    expect(parseCupState(good)).not.toBeNull();
    const o = JSON.parse(good) as { v: number; spec: CupSpec; log: unknown[] };
    const bad = [
      'not json',
      'null',
      JSON.stringify({ ...o, v: 2 }),
      JSON.stringify({ ...o, spec: { ...o.spec, format: 'q4' } }),
      JSON.stringify({ ...o, log: [...o.log, o.log[0]] }),
      JSON.stringify({ ...o, log: [{ input: NO_INPUT, result: { outcome: 9 } }] }),
      JSON.stringify({ ...o, log: [{ input: NO_INPUT, result: draw(0.5) }] }),
    ];
    for (const b of bad) expect(parseCupState(b)).toBeNull();
  });
});

describe('free-engine runner', () => {
  const small: CupEntry[] = [
    { sp: 'trex', n: 1 },
    { sp: 'triceratops', n: 1 },
    { sp: 'tiger', n: 1 },
    { sp: 'brownBear', n: 1 },
    { sp: 'elephant', n: 1 },
    { sp: 'hippo', n: 1 },
    { sp: 'lion', n: 2 },
    { sp: 'polarBear', n: 1 },
  ];

  it('plays a Quick 8 cup on the free engine and reproduces it', () => {
    const src = playCup(createCup({ format: 'q8', entries: small, seed: 42 }), freeCupRunner());
    expect(viewCup(src).champion).not.toBeNull();
    const again = replayCup(src.spec, cupInputs(src), freeCupRunner());
    expect(again).toEqual(src);
  });

  it('applies the intervention log to the battle', () => {
    const c = createCup({ format: 'q8', entries: small, seed: 42 });
    const slot = nextBattle(c);
    if (!slot) throw new Error('no slot');
    const run = freeCupRunner();
    const plain = run.battle(battleRequest(slot, NO_INPUT));
    expect(plain.strengthA).toBeGreaterThanOrEqual(0);
    expect(plain.strengthA).toBeLessThanOrEqual(1);
    // Giant size on side A and Pocket size on side B at tick 0 should move the end strength.
    const tilted = run.battle(
      battleRequest(slot, {
        iv: [
          [0, 12, 0],
          [0, 13, 1],
        ],
        rr: [],
      }),
    );
    expect(tilted).not.toEqual(plain);
  });

  it('refuses a pair over the total count', () => {
    const c = createCup({
      format: 'q8',
      entries: [{ sp: 'wolf', n: 5000 }, { sp: 'wolf', n: 5000 }, ...small.slice(2)],
      seed: 1,
    });
    const slot = nextBattle(c);
    if (!slot) throw new Error('no slot');
    expect(() => freeCupRunner().battle(battleRequest(slot, NO_INPUT))).toThrow(RangeError);
  });
});
