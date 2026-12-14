import { describe, expect, it } from 'vitest';
import { createCup, playCup, viewCup, type CupRunner, type CupState } from '../src/sim/cup/cup';
import { curatedEntries } from '../src/sim/cup/curated';
import { CARD_IDS, cardDef } from '../src/sim/free/cards';
import { FreeOutcome } from '../src/sim/free/engine';
import { FREE_MODEL_VERSION } from '../src/sim/free/version';
import { EndReason } from '../src/sim/engine';
import type { CupStorage } from '../src/ui/cup/cup-store';
import { LINK_TIMEOUT_MS, type ResultBody, type StatusBody } from '../src/stream/protocol';
import {
  MAX_LOG,
  STREAM_STORE_KEY,
  appendLog,
  applyResult,
  battleOutcome,
  battleTeams,
  beatChanged,
  cardSides,
  clearSession,
  clockText,
  isLogEntry,
  linkState,
  parseSession,
  readSession,
  secondsLeft,
  sessionText,
  writeSession,
  type LogEntry,
} from '../src/stream/studio-model';
import { STUDIO_WORDS } from '../src/stream/studio-words';

/* The studio's state without the DOM (#314, docs/CUP.md §17). */

const runner: CupRunner = {
  battle: (r) => ({
    outcome: r.battleIndex % 3 === 0 ? FreeOutcome.B : FreeOutcome.A,
    endReason: EndReason.Wipeout,
    strengthA: 0.7,
  }),
  batch: () => ({ a: 50, b: 50, draw: 0 }),
};

const full = playCup(createCup({ format: 'q8', entries: curatedEntries('q8'), seed: 9 }), runner);
const upTo = (n: number): CupState => ({ ...full, log: full.log.slice(0, n) });
const resultOf = (i: number): ResultBody => {
  const rec = full.log[i];
  if (!rec) throw new Error('no record');
  return {
    battleIndex: i,
    input: rec.input,
    result: rec.result,
    ...(rec.batch ? { batch: rec.batch } : {}),
  };
};

class MemoryStorage implements CupStorage {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const throwing: CupStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

describe('linkState', () => {
  it('waits for a first message, then times out after LINK_TIMEOUT_MS', () => {
    expect(linkState(null, 10_000)).toBe('waiting');
    expect(linkState(10_000, 10_000)).toBe('ok');
    expect(linkState(10_000, 10_000 + LINK_TIMEOUT_MS - 1)).toBe('ok');
    expect(linkState(10_000, 10_000 + LINK_TIMEOUT_MS)).toBe('lost');
  });
});

describe('applyResult', () => {
  it('records the next battle exactly as the cup model does', () => {
    let s = upTo(0);
    for (let i = 0; i < full.log.length; i++) {
      const v = applyResult(s, resultOf(i));
      expect(v.kind).toBe('recorded');
      if (v.kind === 'recorded') s = v.state;
    }
    expect(s).toEqual(full);
  });

  it('ignores a battle already recorded', () => {
    expect(applyResult(upTo(3), resultOf(1))).toEqual({ kind: 'old' });
  });

  it('asks for a resend for a battle ahead of the state', () => {
    expect(applyResult(upTo(2), resultOf(3))).toEqual({ kind: 'resend' });
  });

  it('asks for a resend when the cup model rejects the result', () => {
    const body = { ...resultOf(2), result: { ...resultOf(2).result, strengthA: 2 } };
    expect(applyResult(upTo(2), body)).toEqual({ kind: 'resend' });
  });
});

describe('battleOutcome and battleTeams', () => {
  it('names the battle winner, and the champion once the cup is over', () => {
    const s = upTo(1);
    const out = battleOutcome(s, 0);
    const m = viewCup(s).matches.find((x) => x.games.some((g) => g.battleIndex === 0));
    expect(out.winner).toBe(m?.winner);
    expect(out.champion).toBeNull();
    expect(battleOutcome(full, full.log.length - 1).champion).toBe(viewCup(full).champion);
    expect(battleOutcome(s, 5)).toEqual({ winner: null, champion: null });
  });

  it('finds the teams of the next battle and of a recorded one, nothing else', () => {
    const s = upTo(2);
    const next = viewCup(s).next;
    expect(battleTeams(s, 2)).toEqual({ matchIndex: next?.matchIndex, entrants: next?.entrants });
    const first = viewCup(s).matches.find((x) => x.games.some((g) => g.battleIndex === 0));
    expect(battleTeams(s, 0)).toEqual({ matchIndex: first?.matchIndex, entrants: first?.entrants });
    expect(battleTeams(s, 5)).toBeNull();
  });
});

describe('cardSides', () => {
  it('offers both sides at once for a card on both, else one button per side', () => {
    CARD_IDS.forEach((_, card) => {
      const def = cardDef(FREE_MODEL_VERSION, card);
      if (!def) return;
      expect(cardSides(FREE_MODEL_VERSION, card)).toEqual(def.target === 'both' ? [2] : [0, 1]);
    });
    expect(cardSides(FREE_MODEL_VERSION, 999)).toEqual([]);
  });
});

describe('status helpers', () => {
  const st = (o: Partial<StatusBody>): StatusBody => ({
    battleIndex: 0,
    beat: 'intro',
    held: false,
    ...o,
  });

  it('logs a beat when the beat or the battle changes', () => {
    expect(beatChanged(null, st({}))).toBe(true);
    expect(beatChanged(st({}), st({ endsInMs: 3000 }))).toBe(false);
    expect(beatChanged(st({}), st({ beat: 'live' }))).toBe(true);
    expect(beatChanged(st({}), st({ battleIndex: 1 }))).toBe(true);
  });

  it('counts the seconds down from the status, frozen while held', () => {
    expect(secondsLeft(null, 0, 0)).toBeNull();
    expect(secondsLeft(st({}), 0, 0)).toBeNull();
    expect(secondsLeft(st({ endsInMs: 10_000 }), 1000, 1000)).toBe(10);
    expect(secondsLeft(st({ endsInMs: 10_000 }), 1000, 4500)).toBe(7);
    expect(secondsLeft(st({ endsInMs: 10_000 }), 1000, 99_000)).toBe(0);
    expect(secondsLeft(st({ endsInMs: 10_000, held: true }), 1000, 9000)).toBe(10);
  });
});

describe('session log', () => {
  const lines: LogEntry[] = [
    { t: 1, k: 'start', battle: 0 },
    { t: 2, k: 'beat', battle: 0, beat: 'intro' },
    { t: 3, k: 'cmd', battle: 0, cmd: 'card', card: 4, side: 1 },
    { t: 4, k: 'cmd', battle: 0, cmd: 'hold' },
    { t: 5, k: 'result', battle: 0, winner: 3 },
    { t: 6, k: 'champion', entry: 3 },
    { t: 7, k: 'link', on: false },
  ];

  it('accepts every kind of line and rejects malformed ones', () => {
    for (const e of lines) expect(isLogEntry(e), e.k).toBe(true);
    expect(isLogEntry({ t: 1, k: 'beat', battle: 0, beat: 'dance' })).toBe(false);
    expect(isLogEntry({ t: 1, k: 'cmd', battle: 0, cmd: 'jump' })).toBe(false);
    expect(isLogEntry({ t: 1, k: 'cmd', battle: 0, cmd: 'card', side: 3 })).toBe(false);
    expect(isLogEntry({ t: -1, k: 'start', battle: 0 })).toBe(false);
    expect(isLogEntry({ t: 1, k: 'nope' })).toBe(false);
    expect(isLogEntry(null)).toBe(false);
  });

  it('keeps the last MAX_LOG lines', () => {
    let log: LogEntry[] = [];
    for (let i = 0; i < MAX_LOG + 5; i++) log = appendLog(log, { t: i, k: 'start', battle: 0 });
    expect(log).toHaveLength(MAX_LOG);
    expect(log[0]?.t).toBe(5);
  });

  it('formats the wall-clock time as HH:MM:SS', () => {
    expect(clockText(new Date(2026, 11, 14, 9, 5, 7).getTime())).toBe('09:05:07');
  });
});

describe('stored session', () => {
  const session = { state: upTo(3), log: [{ t: 1, k: 'start', battle: 0 } as const] };

  it('round-trips a cup and its log under trexsim.stream', () => {
    const store = new MemoryStorage();
    expect(STREAM_STORE_KEY).toBe('trexsim.stream');
    expect(writeSession(store, session)).toBe(true);
    expect([...store.map.keys()]).toEqual(['trexsim.stream']);
    expect(readSession(store)).toEqual({ kind: 'ok', session });
    clearSession(store);
    expect(readSession(store)).toEqual({ kind: 'none' });
  });

  it('reports a damaged or foreign record as unreadable', () => {
    expect(parseSession('{')).toEqual({ kind: 'unreadable' });
    expect(parseSession('null')).toEqual({ kind: 'unreadable' });
    expect(parseSession(sessionText(session).replace('"v":1', '"v":2'))).toEqual({
      kind: 'unreadable',
    });
    const bad = JSON.parse(sessionText(session)) as { state: { spec: { seed: number } } };
    bad.state.spec.seed = -1;
    expect(parseSession(JSON.stringify(bad))).toEqual({ kind: 'unreadable' });
  });

  it('drops malformed log lines but keeps the cup', () => {
    const raw = JSON.parse(sessionText(session)) as { log: unknown[] };
    raw.log.push({ t: 2, k: 'nope' }, 'x');
    expect(parseSession(JSON.stringify(raw))).toEqual({ kind: 'ok', session });
    delete (raw as { log?: unknown }).log;
    expect(parseSession(JSON.stringify(raw))).toEqual({
      kind: 'ok',
      session: { state: session.state, log: [] },
    });
  });

  it('never throws on blocked or full storage', () => {
    expect(writeSession(throwing, session)).toBe(false);
    expect(writeSession(null, session)).toBe(false);
    expect(readSession(throwing)).toEqual({ kind: 'none' });
    expect(readSession(null)).toEqual({ kind: 'none' });
    expect(() => clearSession(throwing)).not.toThrow();
  });
});

describe('studio words', () => {
  it('has the same keys in both languages, none empty, no betting words', () => {
    expect(Object.keys(STUDIO_WORDS.en).sort()).toEqual(Object.keys(STUDIO_WORDS.ko).sort());
    for (const lang of ['ko', 'en'] as const) {
      for (const [k, v] of Object.entries(STUDIO_WORDS[lang])) {
        expect(v.trim(), `${lang} ${k}`).not.toBe('');
        expect(v, `${lang} ${k}`).not.toMatch(/베팅|배팅|도박|\bbet\b|betting|gambl|odds/i);
      }
    }
  });
});
