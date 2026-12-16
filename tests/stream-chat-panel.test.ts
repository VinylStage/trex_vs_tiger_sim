import { describe, expect, it } from 'vitest';
import {
  canLockPick,
  connOfChzzk,
  connOfSoop,
  connOfYouTube,
  delayMsOf,
  feedVote,
  needsLogin,
  startVote,
  viewVote,
  voteEndsAt,
  votePercents,
  votesBody,
  votingPlatforms,
  type Conn,
} from '../src/stream/chat-panel';
import type { ChatMessage, ChatPlatform } from '../src/stream/chat-tally';
import { votesLine } from '../src/stream/overlay-votes';
import { parseEnvelope } from '../src/stream/protocol';
import { STUDIO_WORDS } from '../src/stream/studio-words';

const msg = (platform: ChatPlatform, userId: string, text: string, at: number): ChatMessage => ({
  platform,
  userId,
  name: `n-${userId}`,
  text,
  at,
});

const T0 = 1_700_000_000_000;
const spec = {
  now: T0,
  windowS: 30,
  delayMs: { youtube: 8_000 },
  names: ['티렉스', '호랑이'] as const,
  labels: ['티렉스 1마리', '호랑이 3마리'] as const,
  battleIndex: 4,
  platforms: ['chzzk', 'youtube'] as ChatPlatform[],
};

describe('connections', () => {
  it('maps each adapter state to one panel state', () => {
    expect(connOfChzzk({ kind: 'idle' })).toEqual({ kind: 'off' });
    expect(connOfChzzk({ kind: 'live' })).toEqual({ kind: 'live' });
    expect(connOfChzzk({ kind: 'retrying', inMs: 2_500 })).toEqual({ kind: 'retrying', inS: 3 });
    expect(connOfChzzk({ kind: 'problem', problem: 'scope' })).toEqual({
      kind: 'problem',
      problem: 'scope',
    });
    expect(connOfSoop({ kind: 'retrying', inMs: 4_000, offline: true })).toEqual({
      kind: 'waiting',
    });
    expect(connOfSoop({ kind: 'retrying', inMs: 4_000, offline: false })).toEqual({
      kind: 'retrying',
      inS: 4,
    });
    expect(connOfSoop({ kind: 'problem', problem: 'sdk' })).toEqual({
      kind: 'problem',
      problem: 'sdk',
    });
  });

  it('shows a checked, stopped YouTube chat as standby, and live only while a vote polls', () => {
    expect(connOfYouTube({ kind: 'idle' }, false, false)).toEqual({ kind: 'off' });
    expect(connOfYouTube({ kind: 'idle' }, false, true)).toEqual({ kind: 'standby' });
    expect(connOfYouTube({ kind: 'live', pollMs: 5_000 }, false, true)).toEqual({
      kind: 'standby',
    });
    expect(connOfYouTube({ kind: 'live', pollMs: 5_000 }, true, true)).toEqual({ kind: 'live' });
    expect(connOfYouTube({ kind: 'problem', problem: 'quota' }, true, false)).toEqual({
      kind: 'problem',
      problem: 'quota',
    });
  });

  it('lets live, standby and waiting platforms take votes, and asks for sign-in when needed', () => {
    const conns: Record<ChatPlatform, Conn> = {
      chzzk: { kind: 'live' },
      youtube: { kind: 'problem', problem: 'key' },
      soop: { kind: 'waiting' },
    };
    expect(votingPlatforms(conns)).toEqual(['chzzk', 'soop']);
    expect(votingPlatforms({ ...conns, youtube: { kind: 'standby' } })).toEqual([
      'chzzk',
      'youtube',
      'soop',
    ]);
    expect(needsLogin({ kind: 'problem', problem: 'login' })).toBe(true);
    expect(needsLogin({ kind: 'problem', problem: 'revoked' })).toBe(true);
    expect(needsLogin({ kind: 'problem', problem: 'network' })).toBe(false);
    expect(needsLogin({ kind: 'off' })).toBe(false);
  });
});

describe('delayMsOf', () => {
  it('reads seconds within 0–60', () => {
    expect(delayMsOf('8')).toBe(8_000);
    expect(delayMsOf(' 2,5 ')).toBe(2_500);
    expect(delayMsOf('120')).toBe(60_000);
    for (const bad of ['', '-3', 'abc', 'NaN', 'Infinity']) expect(delayMsOf(bad)).toBe(0);
  });
});

describe('votes', () => {
  it('counts only the platforms connected when the vote opened, with their delays', () => {
    let v = startVote(spec);
    expect(v.round.spec.delayMs).toEqual({ chzzk: 0, youtube: 8_000 });
    expect(voteEndsAt(v)).toBe(T0 + 38_000);
    v = feedVote(v, [
      msg('chzzk', 'a', '1', T0 + 1_000),
      msg('chzzk', 'b', '호랑이', T0 + 2_000),
      msg('youtube', 'c', '!2', T0 + 35_000),
      msg('soop', 'd', '1', T0 + 3_000),
      msg('chzzk', 'e', '1', T0 + 31_000),
    ]);
    const view = viewVote(v, T0 + 10_000);
    expect(view.tally.total).toEqual([1, 2]);
    expect(view.tally.byPlatform.soop).toEqual([0, 0]);
    expect(view).toMatchObject({ open: true, secondsLeft: 28, percents: [33, 67], winner: null });
  });

  it('keeps the same object when nothing counted', () => {
    const v = startVote(spec);
    expect(feedVote(v, [msg('chzzk', 'a', 'hello', T0 + 1)])).toBe(v);
  });

  it('names a winner only after the round ends, none on a tie', () => {
    const v = feedVote(startVote(spec), [
      msg('chzzk', 'a', '1', T0 + 1),
      msg('chzzk', 'b', '1', T0 + 2),
      msg('chzzk', 'c', '2', T0 + 3),
    ]);
    expect(viewVote(v, T0 + 37_999).winner).toBeNull();
    expect(viewVote(v, T0 + 38_000)).toMatchObject({ open: false, secondsLeft: 0, winner: 0 });
    const tie = feedVote(startVote(spec), [
      msg('chzzk', 'a', '1', T0 + 1),
      msg('chzzk', 'b', '2', T0 + 2),
    ]);
    expect(viewVote(tie, T0 + 40_000).winner).toBeNull();
  });

  it('splits percents to 100, with 0 and 100 when everyone agrees', () => {
    expect(votePercents(0, 0)).toBeNull();
    expect(votePercents(1, 2)).toEqual([33, 67]);
    expect(votePercents(2, 1)).toEqual([67, 33]);
    expect(votePercents(1, 1)).toEqual([50, 50]);
    expect(votePercents(5, 0)).toEqual([100, 0]);
    expect(votePercents(1, 7)).toEqual([13, 87]);
    for (let a = 0; a < 30; a += 1) {
      for (let b = 0; b < 30; b += 1) {
        const p = votePercents(a, b);
        if (p) expect(p[0] + p[1]).toBe(100);
      }
    }
  });

  it('sends the overlay labels and counts, and the time left while open', () => {
    const v = feedVote(startVote(spec), [msg('chzzk', 'a', '2', T0 + 1)]);
    expect(votesBody(v, T0 + 10_000)).toEqual({
      battleIndex: 4,
      names: ['티렉스 1마리', '호랑이 3마리'],
      counts: [0, 1],
      open: true,
      endsInMs: 28_000,
    });
    expect(votesBody(v, T0 + 40_000)).toEqual({
      battleIndex: 4,
      names: ['티렉스 1마리', '호랑이 3마리'],
      counts: [0, 1],
      open: false,
    });
  });

  it('locks a pick only in a pick cup, at the same battle’s intro, after the round', () => {
    const v = feedVote(startVote(spec), [msg('chzzk', 'a', '2', T0 + 1)]);
    const at = { decider: 'pick', battleIndex: 4, beat: 'intro' };
    expect(canLockPick(v, T0 + 40_000, at)).toBe(1);
    expect(canLockPick(v, T0 + 10_000, at)).toBeNull();
    expect(canLockPick(v, T0 + 40_000, { ...at, decider: 'live' })).toBeNull();
    expect(canLockPick(v, T0 + 40_000, { ...at, battleIndex: 5 })).toBeNull();
    expect(canLockPick(v, T0 + 40_000, { ...at, beat: 'live' })).toBeNull();
    expect(canLockPick(null, T0 + 40_000, at)).toBeNull();
  });
});

describe('overlay votes line', () => {
  const body = {
    battleIndex: 1,
    names: ['A팀', 'B팀'] as const,
    counts: [1_234, 66] as const,
    open: true,
    endsInMs: 12_100,
  };

  it('shows counts, shares and the time left', () => {
    expect(votesLine(body, body.names, 'ko', 'ko-KR')).toEqual({
      lead: '시청자 예측',
      sides: ['A팀 1,234표 · 95%', 'B팀 66표 · 5%'],
      none: '아직 표가 없습니다',
      state: '13초 남음',
    });
    expect(votesLine({ ...body, open: false }, body.names, 'en', 'en-US')).toMatchObject({
      lead: 'Viewer picks',
      sides: ['A팀 1,234 · 95%', 'B팀 66 · 5%'],
      state: 'Closed',
    });
  });

  it('says so when nobody voted yet', () => {
    const line = votesLine({ ...body, counts: [0, 0] }, body.names, 'ko', 'ko-KR');
    expect(line.sides).toBeNull();
    expect(line.none).toBe('아직 표가 없습니다');
  });

  it('uses no betting words', () => {
    for (const lang of ['ko', 'en'] as const) {
      const l = votesLine(body, body.names, lang, 'en-US');
      expect(`${l.lead} ${l.none} ${l.state}`).not.toMatch(
        /베팅|배팅|도박|배당|\bbets?\b|betting|gambl|odds/i,
      );
    }
  });
});

describe('votes message', () => {
  const env = (body: unknown) => ({
    v: 1,
    from: 'studio',
    sid: 'abcdefgh12345678',
    seq: 1,
    type: 'votes',
    body,
  });
  const ok = { battleIndex: 2, names: ['A', 'B'], counts: [3, 4], open: true, endsInMs: 5_000 };

  it('accepts a valid vote, open or closed', () => {
    expect(parseEnvelope(env(ok), 'studio')).toMatchObject({ type: 'votes', body: ok });
    const closed = { battleIndex: 2, names: ['A', 'B'], counts: [3, 4], open: false };
    expect(parseEnvelope(env(closed), 'studio')).toMatchObject({ type: 'votes', body: closed });
  });

  it('refuses malformed counts, names or times, and votes from the overlay', () => {
    for (const bad of [
      { ...ok, counts: [3] },
      { ...ok, counts: [-1, 4] },
      { ...ok, counts: [1.5, 4] },
      { ...ok, names: ['A'] },
      { ...ok, names: ['A', 'x'.repeat(61)] },
      { ...ok, names: ['A', 'B\n'] },
      { ...ok, endsInMs: undefined },
      { ...ok, endsInMs: 700_000 },
      { ...ok, open: false },
      { ...ok, open: 'yes' },
      { ...ok, battleIndex: -1 },
    ]) {
      expect(parseEnvelope(env(bad), 'studio')).toBeNull();
    }
    expect(parseEnvelope({ ...env(ok), from: 'overlay' }, 'overlay')).toBeNull();
  });
});

describe('chat panel words', () => {
  it('has a label for every connection state and problem', () => {
    const keys = Object.keys(STUDIO_WORDS.ko);
    for (const k of ['off', 'connecting', 'live', 'standby', 'waiting', 'retrying']) {
      expect(keys).toContain(`chat.conn.${k}`);
    }
    for (const p of [
      'login',
      'scope',
      'quota',
      'not-configured',
      'revoked',
      'network',
      'sdk',
      'key',
      'ended',
      'not-live',
      'not-found',
    ]) {
      expect(keys).toContain(`chat.problem.${p}`);
    }
  });
});
