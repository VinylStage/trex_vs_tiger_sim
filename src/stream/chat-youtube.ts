import type { ChatMessage } from './chat-tally';

/*
 * YouTube Live chat for streamer mode (#400, epic #397, ADR-0009). No Function: a public live
 * chat is readable with an API key, so `/studio/` calls the YouTube Data API v3 itself with the
 * streamer's own key (kept in their browser, restricted to our pages by referrer).
 *
 * Quota: a Google project gets 10,000 units a day; `videos.list` costs 1 and every
 * `liveChatMessages.list` call 5. The client therefore polls only while the studio runs it (a
 * vote window), never faster than the API's `pollingIntervalMillis` or `MIN_POLL_MS`.
 *
 * The parsing is pure and unit-tested (tests/stream-chat-youtube.test.ts); `createYouTubeChat`
 * takes `fetch` and the timer as arguments, so its loop is tested without a network.
 */

const API = 'https://www.googleapis.com/youtube/v3';
export const MIN_POLL_MS = 5_000;
export const DAILY_UNITS = 10_000;
export const LIST_UNITS = 5;
const MAX_BACKOFF_MS = 60_000;

// ---------------------------------------------------------------- video id

const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The video id in what the streamer pasted: a bare id, a watch, live, shorts or youtu.be link, or
 * a YouTube Studio live-control link. Null for anything else.
 */
export function parseVideoId(input: string): string | null {
  const s = input.trim();
  if (ID.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s.includes('://') ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, '');
  const parts = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined = null;
  if (host === 'youtu.be') id = parts[0];
  else if (host === 'youtube.com') {
    if (parts[0] === 'watch') id = url.searchParams.get('v');
    else if (parts[0] === 'live' || parts[0] === 'shorts' || parts[0] === 'embed') id = parts[1];
  } else if (host === 'studio.youtube.com' && parts[0] === 'video') id = parts[1];
  return id && ID.test(id) ? id : null;
}

// ---------------------------------------------------------------- responses

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

/** `activeLiveChatId` from a `videos.list?part=liveStreamingDetails` response, or null. */
export function liveChatIdOf(body: unknown): string | null {
  const items = rec(body)?.['items'];
  if (!Array.isArray(items)) return null;
  const details = rec(rec(items[0])?.['liveStreamingDetails']);
  const id = str(details?.['activeLiveChatId']);
  return id !== null && id.length > 0 && id.length <= 256 ? id : null;
}

export interface ChatPage {
  readonly messages: readonly ChatMessage[];
  readonly nextPageToken: string | null;
  readonly pollMs: number;
  /** The broadcast has ended (`offlineAt` present). */
  readonly ended: boolean;
}

/** One `liveChatMessages.list` response as chat messages; only text messages are kept. */
export function chatPageOf(body: unknown): ChatPage | null {
  const b = rec(body);
  if (!b || !Array.isArray(b['items'])) return null;
  const messages: ChatMessage[] = [];
  for (const raw of b['items']) {
    const snippet = rec(rec(raw)?.['snippet']);
    const author = rec(rec(raw)?.['authorDetails']);
    if (snippet?.['type'] !== 'textMessageEvent') continue;
    const text =
      str(rec(snippet['textMessageDetails'])?.['messageText']) ?? str(snippet['displayMessage']);
    const userId = str(author?.['channelId']) ?? str(snippet['authorChannelId']);
    const at = Date.parse(str(snippet['publishedAt']) ?? '');
    if (text === null || !userId || !Number.isFinite(at)) continue;
    messages.push({
      platform: 'youtube',
      userId,
      name: str(author?.['displayName']) ?? '',
      text,
      at,
    });
  }
  const poll = b['pollingIntervalMillis'];
  return {
    messages,
    nextPageToken: str(b['nextPageToken']),
    pollMs: Math.max(MIN_POLL_MS, typeof poll === 'number' && Number.isFinite(poll) ? poll : 0),
    ended: typeof b['offlineAt'] === 'string',
  };
}

export type YouTubeProblem = 'key' | 'quota' | 'ended' | 'not-live' | 'not-found' | 'network';

/** What an error response means for the streamer. */
export function problemOf(status: number, body: unknown): YouTubeProblem {
  const errors = rec(rec(body)?.['error'])?.['errors'];
  const reason = Array.isArray(errors) ? str(rec(errors[0])?.['reason']) : null;
  if (
    reason === 'quotaExceeded' ||
    reason === 'rateLimitExceeded' ||
    reason === 'dailyLimitExceeded'
  )
    return 'quota';
  if (reason === 'liveChatEnded' || reason === 'liveChatDisabled') return 'ended';
  if (reason === 'liveChatNotFound' || reason === 'videoNotFound' || status === 404)
    return 'not-found';
  if (
    reason === 'keyInvalid' ||
    reason === 'accessNotConfigured' ||
    reason === 'ipRefererBlocked' ||
    status === 400 ||
    status === 401 ||
    status === 403
  )
    return 'key';
  return 'network';
}

/** Hours of polling a day's quota lasts at `pollMs` (other calls on the same project ignored). */
export function quotaHours(pollMs: number, units = DAILY_UNITS): number {
  const calls = units / LIST_UNITS;
  return (calls * Math.max(MIN_POLL_MS, pollMs)) / 3_600_000;
}

// ---------------------------------------------------------------- client

export interface FetchLike {
  (url: string): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
}

export type YouTubeChatState =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'live'; pollMs: number }
  | { kind: 'problem'; problem: YouTubeProblem };

export interface YouTubeChatOptions {
  readonly key: string;
  readonly videoId: string;
  readonly fetch: FetchLike;
  readonly onMessages: (messages: readonly ChatMessage[]) => void;
  readonly onState: (state: YouTubeChatState) => void;
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
}

export interface YouTubeChat {
  /** Start or resume polling. */
  start(): void;
  /** Stop polling; the page token is kept, so `start` resumes where it left off. */
  stop(): void;
  /** `list` calls made so far (5 units each). */
  readonly calls: number;
}

async function getJson(
  f: FetchLike,
  url: string,
): Promise<{ ok: true; body: unknown } | { ok: false; status: number; body: unknown }> {
  let res;
  try {
    res = await f(url);
  } catch {
    return { ok: false, status: 0, body: null };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return res.ok ? { ok: true, body } : { ok: false, status: res.status, body };
}

export function createYouTubeChat(o: YouTubeChatOptions): YouTubeChat {
  const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = o.clearTimer ?? ((h: unknown) => clearTimeout(h as number));
  const key = encodeURIComponent(o.key);
  let chatId: string | null = null;
  let pageToken: string | null = null;
  let running = false;
  let timer: unknown = null;
  let generation = 0;
  let backoff = MIN_POLL_MS;
  let calls = 0;

  const schedule = (gen: number, ms: number): void => {
    timer = setTimer(() => void tick(gen), ms);
  };

  const fail = (problem: YouTubeProblem, gen: number): void => {
    o.onState({ kind: 'problem', problem });
    if (problem === 'network' && running && gen === generation) {
      schedule(gen, backoff);
      backoff = Math.min(MAX_BACKOFF_MS, backoff * 2);
    } else {
      running = false;
    }
  };

  async function tick(gen: number): Promise<void> {
    if (!running || gen !== generation) return;
    if (chatId === null) {
      const r = await getJson(
        o.fetch,
        `${API}/videos?part=liveStreamingDetails&id=${encodeURIComponent(o.videoId)}&key=${key}`,
      );
      if (!running || gen !== generation) return;
      if (!r.ok) return fail(problemOf(r.status, r.body), gen);
      chatId = liveChatIdOf(r.body);
      if (chatId === null) return fail('not-live', gen);
    }
    const token = pageToken === null ? '' : `&pageToken=${encodeURIComponent(pageToken)}`;
    calls += 1;
    const r = await getJson(
      o.fetch,
      `${API}/liveChat/messages?liveChatId=${encodeURIComponent(chatId)}&part=snippet,authorDetails&maxResults=2000${token}&key=${key}`,
    );
    if (!running || gen !== generation) return;
    if (!r.ok) {
      const problem = problemOf(r.status, r.body);
      if (problem === 'not-found') chatId = null;
      return fail(problem, gen);
    }
    const page = chatPageOf(r.body);
    if (!page) return fail('network', gen);
    backoff = MIN_POLL_MS;
    if (page.nextPageToken !== null) pageToken = page.nextPageToken;
    if (page.messages.length > 0) o.onMessages(page.messages);
    if (page.ended) return fail('ended', gen);
    o.onState({ kind: 'live', pollMs: page.pollMs });
    schedule(gen, page.pollMs);
  }

  return {
    start() {
      if (running) return;
      running = true;
      generation += 1;
      o.onState({ kind: 'connecting' });
      void tick(generation);
    },
    stop() {
      running = false;
      generation += 1;
      if (timer !== null) clearTimer(timer);
      timer = null;
      o.onState({ kind: 'idle' });
    },
    get calls() {
      return calls;
    },
  };
}
