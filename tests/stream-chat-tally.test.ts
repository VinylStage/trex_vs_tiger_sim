import { describe, expect, it } from 'vitest';
import {
  CHAT_PLATFORMS,
  MAX_DELAY_MS,
  MAX_WINDOW_MS,
  MIN_WINDOW_MS,
  addMessage,
  isChatPlatform,
  openRound,
  parseVote,
  platformClosesAt,
  roundEndsAt,
  roundWinner,
  tallyRound,
  type ChatMessage,
  type ChatPlatform,
  type Round,
} from '../src/stream/chat-tally';

const NAMES = ['티라노', '호랑이'] as const;
const T0 = 1_000_000;

function round(delayMs: Partial<Record<ChatPlatform, number>> = {}, windowMs = 30_000): Round {
  return openRound({ openedAt: T0, windowMs, delayMs, names: NAMES });
}

function msg(platform: ChatPlatform, userId: string, text: string, at = T0 + 1_000): ChatMessage {
  return { platform, userId, name: userId, text, at };
}

function feed(r: Round, ...ms: ChatMessage[]): Round {
  return ms.reduce(addMessage, r);
}

describe('parseVote', () => {
  it('reads 1 and 2, full-width digits and a leading ! or #', () => {
    expect(parseVote('1', NAMES)).toBe(0);
    expect(parseVote(' 2 ', NAMES)).toBe(1);
    expect(parseVote('１', NAMES)).toBe(0);
    expect(parseVote('２', NAMES)).toBe(1);
    expect(parseVote('!1', NAMES)).toBe(0);
    expect(parseVote('#2', NAMES)).toBe(1);
  });

  it('reads a side name as the whole message, ignoring case, width and spaces', () => {
    expect(parseVote('티라노', NAMES)).toBe(0);
    expect(parseVote(' 호 랑 이 ', NAMES)).toBe(1);
    expect(parseVote('T-REX', ['t-rex', 'tiger'])).toBe(0);
    expect(parseVote('ＴＩＧＥＲ', ['t-rex', 'tiger'])).toBe(1);
  });

  it('rejects anything that is not exactly a vote', () => {
    for (const t of ['', '12', '3', '0', '1등', '1 2', '티라노 이겨라', '!!1', 'ㅋㅋ', '1!']) {
      expect(parseVote(t, NAMES), t).toBeNull();
    }
    expect(parseVote('1'.padEnd(41, ' '), NAMES)).toBeNull();
  });

  it('ignores names in a mirror match but still reads numbers', () => {
    const mirror = ['티라노', '티라노'] as const;
    expect(parseVote('티라노', mirror)).toBeNull();
    expect(parseVote('2', mirror)).toBe(1);
  });

  it('never matches an empty name', () => {
    expect(parseVote('', ['', '호랑이'])).toBeNull();
    expect(parseVote(' ', ['', '호랑이'])).toBeNull();
  });
});

describe('openRound', () => {
  it('clamps the window and the delays', () => {
    expect(round({}, 1).spec.windowMs).toBe(MIN_WINDOW_MS);
    expect(round({}, 1e9).spec.windowMs).toBe(MAX_WINDOW_MS);
    expect(round({}, Number.NaN).spec.windowMs).toBe(MIN_WINDOW_MS);
    const r = round({ chzzk: -5, youtube: 1e9, soop: Number.NaN });
    expect(r.spec.delayMs).toEqual({ chzzk: 0, youtube: MAX_DELAY_MS, soop: 0 });
  });

  it('starts empty', () => {
    expect(tallyRound(round())).toEqual({
      total: [0, 0],
      byPlatform: { chzzk: [0, 0], youtube: [0, 0], soop: [0, 0] },
      voters: 0,
    });
    expect(roundWinner(tallyRound(round()))).toBeNull();
  });
});

describe('windows per platform', () => {
  const r = round({ chzzk: 2_000, youtube: 8_000 });

  it('closes each platform after its own delay', () => {
    expect(platformClosesAt(r.spec, 'chzzk')).toBe(T0 + 32_000);
    expect(platformClosesAt(r.spec, 'youtube')).toBe(T0 + 38_000);
    expect(platformClosesAt(r.spec, 'soop')).toBe(T0 + 30_000);
  });

  it('ends the round with the slowest platform in use', () => {
    expect(roundEndsAt(r.spec, [])).toBe(T0 + 30_000);
    expect(roundEndsAt(r.spec, ['chzzk', 'soop'])).toBe(T0 + 32_000);
    expect(roundEndsAt(r.spec, CHAT_PLATFORMS)).toBe(T0 + 38_000);
  });

  it('counts a late viewer on a slow platform and drops the same time on a fast one', () => {
    const at = T0 + 35_000;
    const t = tallyRound(feed(r, msg('youtube', 'a', '1', at), msg('chzzk', 'b', '1', at)));
    expect(t.byPlatform.youtube).toEqual([1, 0]);
    expect(t.byPlatform.chzzk).toEqual([0, 0]);
  });

  it('drops votes sent before the round opened', () => {
    expect(tallyRound(feed(r, msg('soop', 'a', '1', T0 - 1))).voters).toBe(0);
    expect(tallyRound(feed(r, msg('soop', 'a', '1', T0))).voters).toBe(1);
  });

  it('counts a vote at the exact close and drops one a millisecond later', () => {
    expect(tallyRound(feed(r, msg('soop', 'a', '2', T0 + 30_000))).voters).toBe(1);
    expect(tallyRound(feed(r, msg('soop', 'a', '2', T0 + 30_001))).voters).toBe(0);
  });
});

describe('one vote per viewer per platform', () => {
  it('keeps the latest vote of a viewer', () => {
    const r = feed(round(), msg('chzzk', 'u', '1', T0 + 1_000), msg('chzzk', 'u', '2', T0 + 2_000));
    expect(tallyRound(r).total).toEqual([0, 1]);
  });

  it('keeps the latest sent vote when messages arrive out of order', () => {
    const r = feed(
      round(),
      msg('youtube', 'u', '2', T0 + 2_000),
      msg('youtube', 'u', '1', T0 + 1_000),
    );
    expect(tallyRound(r).total).toEqual([0, 1]);
  });

  it('returns the same round for a repeated vote or a non-vote', () => {
    const r1 = feed(round(), msg('soop', 'u', '1'));
    expect(addMessage(r1, msg('soop', 'u', '1', T0 + 5_000))).toBe(r1);
    expect(addMessage(r1, msg('soop', 'v', 'hello'))).toBe(r1);
    expect(addMessage(r1, msg('soop', '', '2'))).toBe(r1);
    expect(addMessage(r1, { ...msg('soop', 'w', '2'), at: Number.NaN })).toBe(r1);
    expect(addMessage(r1, { ...msg('soop', 'w', '2'), platform: 'twitch' as ChatPlatform })).toBe(
      r1,
    );
  });

  it('does not change the round it was given', () => {
    const r0 = round();
    const r1 = addMessage(r0, msg('chzzk', 'u', '1'));
    expect(r0.votes.size).toBe(0);
    expect(r1.votes.size).toBe(1);
  });

  it('counts the same user id on two platforms as two viewers', () => {
    const r = feed(round(), msg('chzzk', 'same', '1'), msg('youtube', 'same', '1'));
    expect(tallyRound(r).voters).toBe(2);
  });
});

describe('multistream tally', () => {
  it('adds up the platforms and reports each one', () => {
    const r = feed(
      round({ youtube: 6_000 }),
      msg('chzzk', 'a', '1'),
      msg('chzzk', 'b', '티라노'),
      msg('chzzk', 'c', '2'),
      msg('youtube', 'a', '호랑이'),
      msg('youtube', 'd', '2', T0 + 34_000),
      msg('soop', 'e', '!1'),
      msg('soop', 'f', 'ㅋㅋ'),
    );
    const t = tallyRound(r);
    expect(t.byPlatform).toEqual({ chzzk: [2, 1], youtube: [0, 2], soop: [1, 0] });
    expect(t.total).toEqual([3, 3]);
    expect(t.voters).toBe(6);
    expect(roundWinner(t)).toBeNull();
    expect(roundWinner(tallyRound(addMessage(r, msg('soop', 'g', '2'))))).toBe(1);
    expect(roundWinner(tallyRound(addMessage(r, msg('soop', 'g', '1'))))).toBe(0);
  });
});

describe('isChatPlatform', () => {
  it('accepts the three platforms only', () => {
    for (const p of CHAT_PLATFORMS) expect(isChatPlatform(p)).toBe(true);
    for (const v of ['twitch', '', null, 1, 'CHZZK']) expect(isChatPlatform(v)).toBe(false);
  });
});
