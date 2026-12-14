import { describe, expect, it } from 'vitest';
import { createCup, NO_INPUT, recordBattle, type CupState } from '../src/sim/cup/cup';
import { curatedEntries } from '../src/sim/cup/curated';
import { EndReason } from '../src/sim/engine';
import { FreeOutcome } from '../src/sim/free/engine';
import {
  Inbox,
  newSessionId,
  openStreamLink,
  Outbox,
  parseEnvelope,
  PROTOCOL_VERSION,
  SNAPSHOT_TYPES,
  STREAM_CHANNEL,
  type Envelope,
  type Verdict,
} from '../src/stream/protocol';

const SID = 'abcdefgh12345678';
const WIN_A = { outcome: FreeOutcome.A, endReason: EndReason.Wipeout, strengthA: 0.9 };

const cup = (): CupState => createCup({ format: 'q8', entries: curatedEntries('q8'), seed: 7 });
const env = (from: string, type: string, body: unknown, extra: Record<string, unknown> = {}) => ({
  v: PROTOCOL_VERSION,
  from,
  sid: SID,
  seq: 1,
  type,
  body,
  ...extra,
});

describe('parseEnvelope: studio messages', () => {
  it('accepts a session snapshot and returns the replayed state', () => {
    const state = recordBattle(cup(), NO_INPUT, WIN_A);
    const e = parseEnvelope(env('studio', 'session', { state }), 'studio');
    expect(e?.type).toBe('session');
    if (e?.type !== 'session') return;
    expect(e.body).toEqual({ state });
  });

  it('rejects a session whose state does not replay', () => {
    const state = cup();
    const badSpec = { ...state, spec: { ...state.spec, seed: -1 } };
    const badLog = { ...state, log: [{ input: NO_INPUT, result: { outcome: 9 } }] };
    for (const s of [badSpec, badLog, null, 'x', { ...state, v: 2 }]) {
      expect(parseEnvelope(env('studio', 'session', { state: s }), 'studio')).toBeNull();
    }
  });

  it('accepts commands, and keeps only the known fields', () => {
    const e = parseEnvelope(
      env(
        'studio',
        'command',
        { battleIndex: 2, cmd: 'card', card: 3, side: 2, junk: 1 },
        { extra: 'x' },
      ),
      'studio',
    );
    expect(e).toEqual({
      v: 1,
      from: 'studio',
      sid: SID,
      seq: 1,
      type: 'command',
      body: { battleIndex: 2, cmd: 'card', card: 3, side: 2 },
    });
    for (const cmd of ['advance', 'hold', 'release', 'reroll', 'skip']) {
      expect(
        parseEnvelope(env('studio', 'command', { battleIndex: 0, cmd }), 'studio')?.body,
      ).toEqual({ battleIndex: 0, cmd });
    }
    expect(
      parseEnvelope(env('studio', 'command', { battleIndex: 0, cmd: 'pick', side: 1 }), 'studio')
        ?.body,
    ).toEqual({ battleIndex: 0, cmd: 'pick', side: 1 });
  });

  it('rejects malformed studio bodies', () => {
    const bad: [string, unknown][] = [
      ['command', { battleIndex: -1, cmd: 'hold' }],
      ['command', { battleIndex: 1.5, cmd: 'hold' }],
      ['command', { battleIndex: 0, cmd: 'jump' }],
      ['command', { battleIndex: 0, cmd: 'card', card: 3 }],
      ['command', { battleIndex: 0, cmd: 'card', card: -1, side: 0 }],
      ['command', { battleIndex: 0, cmd: 'card', card: 1.5, side: 0 }],
      ['command', { battleIndex: 0, cmd: 'card', card: 3, side: 3 }],
      ['command', { battleIndex: 0, cmd: 'pick', side: 2 }],
      ['command', { battleIndex: 0, cmd: 'pick' }],
      ['command', { battleIndex: 0, cmd: 'hold', side: 0 }],
      ['command', { battleIndex: 0, cmd: 'skip', card: 1 }],
      ['input', { battleIndex: 0, input: NO_INPUT }],
      ['hello', {}],
      ['unknown', {}],
    ];
    for (const [type, body] of bad) {
      expect(parseEnvelope(env('studio', type, body), 'studio'), type).toBeNull();
    }
  });
});

describe('parseEnvelope: overlay messages', () => {
  it('accepts hello, result and status', () => {
    expect(parseEnvelope(env('overlay', 'hello', {}), 'overlay')?.type).toBe('hello');
    const result = parseEnvelope(
      env('overlay', 'result', { battleIndex: 0, input: NO_INPUT, result: WIN_A }),
      'overlay',
    );
    expect(result?.body).toEqual({ battleIndex: 0, input: NO_INPUT, result: WIN_A });
    const draw = {
      battleIndex: 3,
      input: NO_INPUT,
      result: { outcome: FreeOutcome.Draw, endReason: EndReason.TimeLimit, strengthA: 0.5 },
      batch: { a: 10, b: 12, draw: 2 },
    };
    expect(parseEnvelope(env('overlay', 'result', draw), 'overlay')?.body).toEqual(draw);
    const status = {
      battleIndex: 1,
      beat: 'live',
      held: false,
      endsInMs: 0,
      chance: [0.5, 0.4, 0.1],
    };
    expect(parseEnvelope(env('overlay', 'status', status), 'overlay')?.body).toEqual(status);
    const pause = {
      battleIndex: 1,
      beat: 'pause',
      held: true,
      offer: { cards: [1, 4, 7], canReroll: true },
      pick: 0,
    };
    expect(parseEnvelope(env('overlay', 'status', pause), 'overlay')?.body).toEqual(pause);
    expect(
      parseEnvelope(
        env('overlay', 'status', { battleIndex: 1, beat: 'idle', held: true }),
        'overlay',
      )?.body,
    ).toEqual({ battleIndex: 1, beat: 'idle', held: true });
  });

  it('rejects malformed overlay bodies', () => {
    const bad: [string, unknown][] = [
      ['hello', { x: 1 }],
      ['result', { battleIndex: 0, input: NO_INPUT, result: { ...WIN_A, outcome: 7 } }],
      [
        'result',
        { battleIndex: 0, input: NO_INPUT, result: WIN_A, batch: { a: -1, b: 0, draw: 0 } },
      ],
      ['status', { battleIndex: 0, beat: 'fight', held: false }],
      ['status', { battleIndex: 0, beat: 'live', held: 'no' }],
      ['status', { battleIndex: 0, beat: 'live', held: false, endsInMs: -5 }],
      ['status', { battleIndex: 0, beat: 'live', held: false, chance: [0.5, 0.5] }],
      ['status', { battleIndex: 0, beat: 'live', held: false, chance: [2, 0, 0] }],
      ['status', { battleIndex: 0, beat: 'live', held: false, chance: [NaN, 0, 0] }],
      [
        'status',
        {
          battleIndex: 0,
          beat: 'pause',
          held: false,
          offer: { cards: [1, 2, 3, 4], canReroll: true },
        },
      ],
      [
        'status',
        { battleIndex: 0, beat: 'pause', held: false, offer: { cards: [1], canReroll: 1 } },
      ],
      [
        'status',
        { battleIndex: 0, beat: 'pause', held: false, offer: { cards: [-1], canReroll: true } },
      ],
      ['status', { battleIndex: 0, beat: 'live', held: false, pick: 2 }],
      ['session', { state: cup() }],
    ];
    for (const [type, body] of bad) {
      expect(parseEnvelope(env('overlay', type, body), 'overlay'), type).toBeNull();
    }
  });
});

describe('parseEnvelope: envelope', () => {
  it('rejects the wrong version, role, session id or sequence number', () => {
    const ok = env('overlay', 'hello', {});
    expect(parseEnvelope(ok, 'overlay')).not.toBeNull();
    const bad: unknown[] = [
      null,
      [],
      'hello',
      { ...ok, v: 2 },
      { ...ok, from: 'studio' },
      { ...ok, sid: 'short' },
      { ...ok, sid: 'ABCDEFGH12345678' },
      { ...ok, sid: 'abcdefgh-2345678' },
      { ...ok, seq: 0 },
      { ...ok, seq: 1.5 },
      { ...ok, seq: '1' },
      { ...ok, body: null },
      { ...ok, body: [] },
    ];
    for (const raw of bad) expect(parseEnvelope(raw, 'overlay')).toBeNull();
    expect(parseEnvelope(ok, 'studio')).toBeNull();
  });
});

describe('Inbox', () => {
  const studioInbox = (): Inbox => new Inbox((t) => SNAPSHOT_TYPES.studio.includes(t));
  const m = (sid: string, seq: number, type = 'command') => ({ sid, seq, type }) as const;

  it('applies an in-order sequence and drops duplicates and old messages', () => {
    const inbox = studioInbox();
    expect(inbox.accept(m(SID, 1))).toBe('apply');
    expect(inbox.accept(m(SID, 2))).toBe('apply');
    expect(inbox.accept(m(SID, 2))).toBe('drop');
    expect(inbox.accept(m(SID, 1))).toBe('drop');
    expect(inbox.accept(m(SID, 3))).toBe('apply');
    expect(inbox.peer).toBe(SID);
  });

  it('asks for a resync on a gap, unless the message is a snapshot', () => {
    const inbox = studioInbox();
    inbox.accept(m(SID, 1));
    expect(inbox.accept(m(SID, 3))).toBe('resync');
    expect(inbox.accept(m(SID, 4))).toBe('apply');
    expect(inbox.accept(m(SID, 9, 'session'))).toBe('apply');
  });

  it('treats a new session id as a reloaded peer', () => {
    const inbox = studioInbox();
    inbox.accept(m(SID, 5));
    const other = 'zzzzzzzz00000000';
    expect(inbox.accept(m(other, 1))).toBe('apply');
    expect(inbox.peer).toBe(other);
    // joining a running peer mid-sequence: only a snapshot can be applied
    expect(studioInbox().accept(m(SID, 40))).toBe('resync');
    expect(studioInbox().accept(m(SID, 40, 'session'))).toBe('apply');
  });
});

describe('Outbox and session ids', () => {
  it('numbers messages from 1', () => {
    const sent: Envelope<'overlay'>[] = [];
    const out = new Outbox('overlay', SID, (e) => sent.push(e));
    out.send({ type: 'hello', body: {} });
    out.send({ type: 'status', body: { battleIndex: 0, beat: 'idle', held: false } });
    expect(sent.map((e) => [e.seq, e.type, e.sid, e.from, e.v])).toEqual([
      [1, 'hello', SID, 'overlay', 1],
      [2, 'status', SID, 'overlay', 1],
    ]);
    for (const e of sent) expect(parseEnvelope(e, 'overlay')).toEqual(e);
  });

  it('refuses an invalid session id', () => {
    expect(() => new Outbox('studio', 'bad', () => undefined)).toThrow();
  });

  it('makes 16-character lowercase base-36 ids', () => {
    expect(newSessionId((a) => a.fill(255))).toBe('3'.repeat(16));
    const id = newSessionId();
    expect(id).toMatch(/^[0-9a-z]{16}$/);
    expect(newSessionId()).not.toBe(id);
  });
});

describe('openStreamLink', () => {
  const next = <T>(list: T[], n: number): Promise<T[]> =>
    new Promise((resolve, reject) => {
      const start = Date.now();
      const tick = (): void => {
        if (list.length >= n) resolve(list.slice(0, n));
        else if (Date.now() - start > 2000) reject(new Error(`got ${list.length} of ${n}`));
        else setTimeout(tick, 5);
      };
      tick();
    });

  it('carries a resync round trip between a studio and an overlay', async () => {
    const atStudio: [string, Verdict][] = [];
    const atOverlay: [string, Verdict][] = [];
    const state = cup();
    const studio = openStreamLink(
      'studio',
      (e, verdict) => {
        atStudio.push([e.type, verdict]);
        if (e.type === 'hello') studio.send({ type: 'session', body: { state } });
      },
      { channel: new BroadcastChannel(STREAM_CHANNEL) },
    );
    const overlay = openStreamLink(
      'overlay',
      (e, verdict) => {
        atOverlay.push([e.type, verdict]);
      },
      { channel: new BroadcastChannel(STREAM_CHANNEL) },
    );
    // a stranger on the same channel is ignored by both
    const stranger = new BroadcastChannel(STREAM_CHANNEL);
    stranger.postMessage({ v: 1, from: 'studio', sid: 'x', seq: 1, type: 'session', body: {} });
    stranger.postMessage('hello');
    try {
      overlay.send({ type: 'hello', body: {} });
      expect(await next(atStudio, 1)).toEqual([['hello', 'apply']]);
      expect(await next(atOverlay, 1)).toEqual([['session', 'apply']]);
      studio.send({ type: 'command', body: { battleIndex: 0, cmd: 'hold' } });
      expect(await next(atOverlay, 2)).toEqual([
        ['session', 'apply'],
        ['command', 'apply'],
      ]);
    } finally {
      stranger.close();
      studio.close();
      overlay.close();
    }
  });
});
