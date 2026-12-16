import { describe, expect, it } from 'vitest';
import {
  MIN_POLL_MS,
  chatPageOf,
  createYouTubeChat,
  liveChatIdOf,
  parseVideoId,
  problemOf,
  quotaHours,
  type FetchLike,
  type YouTubeChatState,
} from '../src/stream/chat-youtube';
import type { ChatMessage } from '../src/stream/chat-tally';

const VID = 'dQw4w9WgXcQ';

describe('parseVideoId', () => {
  it.each([
    [VID, VID],
    [` ${VID} `, VID],
    [`https://www.youtube.com/watch?v=${VID}&t=10`, VID],
    [`youtube.com/watch?v=${VID}`, VID],
    [`https://m.youtube.com/watch?v=${VID}`, VID],
    [`https://youtu.be/${VID}?si=x`, VID],
    [`https://www.youtube.com/live/${VID}`, VID],
    [`https://www.youtube.com/shorts/${VID}`, VID],
    [`https://studio.youtube.com/video/${VID}/livestreaming`, VID],
  ])('%s', (input, id) => {
    expect(parseVideoId(input)).toBe(id);
  });

  it.each([
    '',
    'abc',
    `${VID}x`,
    `https://example.com/watch?v=${VID}`,
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/@channel/live',
    'javascript:alert(1)',
  ])('rejects %s', (input) => {
    expect(parseVideoId(input)).toBeNull();
  });
});

describe('liveChatIdOf', () => {
  it('reads activeLiveChatId', () => {
    expect(liveChatIdOf({ items: [{ liveStreamingDetails: { activeLiveChatId: 'Cg0KC' } }] })).toBe(
      'Cg0KC',
    );
  });

  it('is null for a video that is not live or a malformed body', () => {
    for (const b of [
      null,
      {},
      { items: [] },
      { items: [{}] },
      { items: [{ liveStreamingDetails: { actualEndTime: 'x' } }] },
      { items: [{ liveStreamingDetails: { activeLiveChatId: '' } }] },
      { items: [{ liveStreamingDetails: { activeLiveChatId: 'x'.repeat(300) } }] },
    ]) {
      expect(liveChatIdOf(b)).toBeNull();
    }
  });
});

const item = (
  channelId: string,
  text: string,
  publishedAt = '2026-12-16T08:00:00.000Z',
  type = 'textMessageEvent',
): unknown => ({
  snippet: { type, publishedAt, displayMessage: text, textMessageDetails: { messageText: text } },
  authorDetails: { channelId, displayName: `name-${channelId}` },
});

describe('chatPageOf', () => {
  it('turns text messages into chat messages and keeps the paging fields', () => {
    const page = chatPageOf({
      items: [
        item('UC1', '1'),
        item('UC2', 'super', undefined, 'superChatEvent'),
        item('UC3', '호랑이'),
      ],
      nextPageToken: 'tok',
      pollingIntervalMillis: 7000,
    });
    expect(page).toEqual({
      messages: [
        {
          platform: 'youtube',
          userId: 'UC1',
          name: 'name-UC1',
          text: '1',
          at: Date.parse('2026-12-16T08:00:00.000Z'),
        },
        {
          platform: 'youtube',
          userId: 'UC3',
          name: 'name-UC3',
          text: '호랑이',
          at: Date.parse('2026-12-16T08:00:00.000Z'),
        },
      ],
      nextPageToken: 'tok',
      pollMs: 7000,
      ended: false,
    });
  });

  it('never polls faster than the minimum and reports an ended broadcast', () => {
    const page = chatPageOf({ items: [], pollingIntervalMillis: 100, offlineAt: '2026-12-16' });
    expect(page?.pollMs).toBe(MIN_POLL_MS);
    expect(page?.ended).toBe(true);
    expect(chatPageOf({ items: [] })?.pollMs).toBe(MIN_POLL_MS);
  });

  it('skips items without author, text or a valid time', () => {
    const page = chatPageOf({
      items: [
        { snippet: { type: 'textMessageEvent', publishedAt: '2026-12-16T08:00:00Z' } },
        item('', '1'),
        item('UC1', '1', 'not a date'),
        'junk',
      ],
    });
    expect(page?.messages).toEqual([]);
  });

  it('is null for a body without items', () => {
    expect(chatPageOf(null)).toBeNull();
    expect(chatPageOf({ items: 'x' })).toBeNull();
  });
});

describe('problemOf', () => {
  const err = (reason: string): unknown => ({ error: { errors: [{ reason }] } });
  it.each([
    [403, 'quotaExceeded', 'quota'],
    [403, 'rateLimitExceeded', 'quota'],
    [403, 'liveChatEnded', 'ended'],
    [403, 'liveChatDisabled', 'ended'],
    [404, 'liveChatNotFound', 'not-found'],
    [400, 'keyInvalid', 'key'],
    [403, 'ipRefererBlocked', 'key'],
    [403, 'accessNotConfigured', 'key'],
    [500, 'backendError', 'network'],
  ])('%i %s → %s', (status, reason, problem) => {
    expect(problemOf(status, err(reason))).toBe(problem);
  });

  it('falls back on the status', () => {
    expect(problemOf(404, null)).toBe('not-found');
    expect(problemOf(403, null)).toBe('key');
    expect(problemOf(0, null)).toBe('network');
    expect(problemOf(503, {})).toBe('network');
  });
});

describe('quotaHours', () => {
  it('matches the ADR-0009 estimate of about 2.7 h a day at 5 s', () => {
    expect(quotaHours(5000)).toBeCloseTo(2.78, 2);
    expect(quotaHours(10_000)).toBeCloseTo(5.56, 2);
    expect(quotaHours(1000)).toBe(quotaHours(MIN_POLL_MS));
  });
});

// ---------------------------------------------------------------- client loop

interface Harness {
  urls: string[];
  states: YouTubeChatState[];
  batches: (readonly ChatMessage[])[];
  timers: { fn: () => void; ms: number; cleared: boolean }[];
  responses: { status: number; body: unknown }[];
  flush(): Promise<void>;
  fire(): Promise<void>;
}

function harness(): Harness & { chat: ReturnType<typeof createYouTubeChat> } {
  const h: Harness = {
    urls: [],
    states: [],
    batches: [],
    timers: [],
    responses: [],
    flush: async () => {
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    },
    fire: async () => {
      const t = h.timers.filter((x) => !x.cleared).at(-1);
      if (!t) throw new Error('no timer');
      t.cleared = true;
      t.fn();
      await h.flush();
    },
  };
  const fetch: FetchLike = (url) => {
    h.urls.push(url);
    const r = h.responses.shift();
    if (!r) return Promise.reject(new Error('offline'));
    return Promise.resolve({
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: () => Promise.resolve(r.body),
    });
  };
  const chat = createYouTubeChat({
    key: 'K&1',
    videoId: VID,
    fetch,
    onMessages: (m) => h.batches.push(m),
    onState: (s) => h.states.push(s),
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      h.timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      (t as { cleared: boolean }).cleared = true;
    },
  });
  return { ...h, chat };
}

const LIVE = {
  status: 200,
  body: { items: [{ liveStreamingDetails: { activeLiveChatId: 'C1' } }] },
};

describe('createYouTubeChat', () => {
  it('finds the chat, polls at the API interval and follows the page token', async () => {
    const h = harness();
    h.responses.push(LIVE, {
      status: 200,
      body: { items: [item('UC1', '1')], nextPageToken: 'p1', pollingIntervalMillis: 6000 },
    });
    h.chat.start();
    await h.flush();
    expect(h.urls[0]).toBe(
      `https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${VID}&key=K%261`,
    );
    expect(h.urls[1]).toContain('/liveChat/messages?liveChatId=C1&part=snippet,authorDetails');
    expect(h.urls[1]).not.toContain('pageToken');
    expect(h.batches).toHaveLength(1);
    expect(h.states.at(-1)).toEqual({ kind: 'live', pollMs: 6000 });
    expect(h.timers.at(-1)?.ms).toBe(6000);

    h.responses.push({ status: 200, body: { items: [], nextPageToken: 'p2' } });
    await h.fire();
    expect(h.urls[2]).toContain('&pageToken=p1');
    expect(h.batches).toHaveLength(1);
    expect(h.chat.calls).toBe(2);
  });

  it('stops polling on stop and resumes from the same page token without a new lookup', async () => {
    const h = harness();
    h.responses.push(LIVE, { status: 200, body: { items: [], nextPageToken: 'p1' } });
    h.chat.start();
    await h.flush();
    h.chat.stop();
    expect(h.timers.every((t) => t.cleared)).toBe(true);
    expect(h.states.at(-1)).toEqual({ kind: 'idle' });
    h.responses.push({ status: 200, body: { items: [] } });
    h.chat.start();
    await h.flush();
    expect(h.urls).toHaveLength(3);
    expect(h.urls[2]).toContain('&pageToken=p1');
  });

  it('ignores a response that arrives after stop', async () => {
    const h = harness();
    h.responses.push(LIVE, { status: 200, body: { items: [item('UC1', '1')] } });
    h.chat.start();
    h.chat.stop();
    await h.flush();
    expect(h.batches).toEqual([]);
    expect(h.timers.filter((t) => !t.cleared)).toEqual([]);
  });

  it('reports a video that is not live and stops', async () => {
    const h = harness();
    h.responses.push({ status: 200, body: { items: [{}] } });
    h.chat.start();
    await h.flush();
    expect(h.states.at(-1)).toEqual({ kind: 'problem', problem: 'not-live' });
    expect(h.timers).toEqual([]);
  });

  it('stops on quota and on an ended broadcast', async () => {
    const h = harness();
    h.responses.push(LIVE, {
      status: 403,
      body: { error: { errors: [{ reason: 'quotaExceeded' }] } },
    });
    h.chat.start();
    await h.flush();
    expect(h.states.at(-1)).toEqual({ kind: 'problem', problem: 'quota' });
    expect(h.timers).toEqual([]);

    const e = harness();
    e.responses.push(LIVE, { status: 200, body: { items: [item('UC1', '2')], offlineAt: 'x' } });
    e.chat.start();
    await e.flush();
    expect(e.batches).toHaveLength(1);
    expect(e.states.at(-1)).toEqual({ kind: 'problem', problem: 'ended' });
    expect(e.timers).toEqual([]);
  });

  it('retries a network error with a growing delay', async () => {
    const h = harness();
    h.responses.push(LIVE);
    h.chat.start();
    await h.flush();
    expect(h.states.at(-1)).toEqual({ kind: 'problem', problem: 'network' });
    expect(h.timers.at(-1)?.ms).toBe(MIN_POLL_MS);
    await h.fire();
    expect(h.timers.at(-1)?.ms).toBe(MIN_POLL_MS * 2);
    h.responses.push({ status: 200, body: { items: [] } });
    await h.fire();
    expect(h.states.at(-1)).toEqual({ kind: 'live', pollMs: MIN_POLL_MS });
  });
});
