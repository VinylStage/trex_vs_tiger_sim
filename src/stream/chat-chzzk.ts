import type { ChatMessage } from './chat-tally';

/*
 * Chzzk chat in the studio (#401, epic #397, ADR-0009).
 *
 * The chat Function (src/chat-server/chzzk-function.ts) holds the streamer's token and hands the
 * page a session URL; the page opens the socket itself. Chzzk speaks Socket.IO 2.x (Engine.IO
 * protocol 3) and its guide connects with `transports: ['websocket']`, so a few lines over the
 * browser's `WebSocket` replace the Socket.IO client (ADR-0004: no runtime dependency):
 *
 *   server → `0{"sid":…,"pingInterval":…,"pingTimeout":…}` open, then `40` namespace connect
 *   client → `2` ping every pingInterval, server → `3` pong
 *   server → `42["SYSTEM",{type:"connected",data:{sessionKey}}]` → the page asks the Function to
 *            subscribe that session to chat
 *   server → `42["CHAT",{senderChannelId,profile:{nickname},content,messageTime}]`
 *
 * Parsing is pure; `createChzzkChat` takes the socket, the Function calls and the timers as
 * arguments (tests/stream-chat-chzzk.test.ts).
 */

const SOCKET_HOST = /^[a-z0-9-]+\.nchat\.naver\.com$/;
const MAX_RETRY_MS = 60_000;
const FIRST_RETRY_MS = 2_000;

/** The `wss://…/socket.io/` URL for a session URL from the Function, or null for a foreign host. */
export function socketUrlOf(sessionUrl: string): string | null {
  let u: URL;
  try {
    u = new URL(sessionUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !SOCKET_HOST.test(u.hostname)) return null;
  const ws = new URL(`wss://${u.host}/socket.io/`);
  for (const [k, v] of u.searchParams) ws.searchParams.set(k, v);
  ws.searchParams.set('EIO', '3');
  ws.searchParams.set('transport', 'websocket');
  return ws.toString();
}

export type Frame =
  | { kind: 'open'; pingInterval: number; pingTimeout: number }
  | { kind: 'pong' }
  | { kind: 'connect' }
  | { kind: 'disconnect' }
  | { kind: 'event'; name: string; data: unknown }
  | { kind: 'close' }
  | { kind: 'other' };

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** One Engine.IO 3 / Socket.IO 2 text frame. */
export function parseFrame(text: string): Frame {
  if (text.startsWith('0')) {
    const o = parseJson(text.slice(1)) as { pingInterval?: unknown; pingTimeout?: unknown } | null;
    const pi = Number(o?.pingInterval);
    const pt = Number(o?.pingTimeout);
    return {
      kind: 'open',
      pingInterval: Number.isFinite(pi) && pi > 0 ? pi : 25_000,
      pingTimeout: Number.isFinite(pt) && pt > 0 ? pt : 60_000,
    };
  }
  if (text === '1') return { kind: 'close' };
  if (text.startsWith('3')) return { kind: 'pong' };
  if (text.startsWith('40')) return { kind: 'connect' };
  if (text.startsWith('41')) return { kind: 'disconnect' };
  if (text.startsWith('42')) {
    const body = text.slice(2).replace(/^\d+/, '');
    const arr = parseJson(body);
    if (Array.isArray(arr) && typeof arr[0] === 'string') {
      const raw: unknown = arr[1];
      const data = typeof raw === 'string' ? (parseJson(raw) ?? raw) : raw;
      return { kind: 'event', name: arr[0], data };
    }
  }
  return { kind: 'other' };
}

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

export type SystemEvent =
  | { type: 'connected'; sessionKey: string }
  | { type: 'subscribed' | 'unsubscribed' | 'revoked' }
  | null;

export function systemEventOf(data: unknown): SystemEvent {
  const d = rec(data);
  const type = d?.['type'];
  if (type === 'connected') {
    const key = rec(d?.['data'])?.['sessionKey'];
    return typeof key === 'string' && key !== '' ? { type, sessionKey: key } : null;
  }
  if (type === 'subscribed' || type === 'unsubscribed' || type === 'revoked') return { type };
  return null;
}

/** A `CHAT` event as a chat message, or null when a field is missing. */
export function chatMessageOf(data: unknown, receivedAt: number): ChatMessage | null {
  const d = rec(data);
  const userId = d?.['senderChannelId'];
  const text = d?.['content'];
  if (typeof userId !== 'string' || userId === '' || typeof text !== 'string') return null;
  const nickname = rec(d?.['profile'])?.['nickname'];
  const t = Number(d?.['messageTime']);
  return {
    platform: 'chzzk',
    userId,
    name: typeof nickname === 'string' ? nickname : '',
    text,
    at: Number.isFinite(t) && t > 0 ? t : receivedAt,
  };
}

// ---------------------------------------------------------------- client

export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}

/** What the Function said, as the page sees it. */
export type FunctionAnswer =
  | { ok: true; url?: string }
  | { ok: false; error: 'login' | 'scope' | 'quota' | 'not-configured' | 'network' | 'other' };

export type ChzzkProblem = 'login' | 'scope' | 'quota' | 'not-configured' | 'revoked' | 'network';

export type ChzzkChatState =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'live' }
  | { kind: 'retrying'; inMs: number }
  | { kind: 'problem'; problem: ChzzkProblem };

export interface ChzzkChatOptions {
  readonly openSocket: (url: string) => SocketLike;
  readonly requestSession: () => Promise<FunctionAnswer>;
  readonly subscribe: (sessionKey: string) => Promise<FunctionAnswer>;
  readonly onMessages: (messages: readonly ChatMessage[]) => void;
  readonly onState: (state: ChzzkChatState) => void;
  readonly now?: () => number;
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
}

export interface ChzzkChat {
  start(): void;
  stop(): void;
}

/** Errors that a retry cannot fix. */
const FATAL = new Set(['login', 'scope', 'not-configured']);

export function createChzzkChat(o: ChzzkChatOptions): ChzzkChat {
  const now = o.now ?? (() => Date.now());
  const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = o.clearTimer ?? ((h: unknown) => clearTimeout(h as number));
  let running = false;
  let generation = 0;
  let socket: SocketLike | null = null;
  let pingTimer: unknown = null;
  let pongTimer: unknown = null;
  let retryTimer: unknown = null;
  let retryMs = FIRST_RETRY_MS;

  const clearTimers = (): void => {
    for (const t of [pingTimer, pongTimer, retryTimer]) if (t !== null) clearTimer(t);
    pingTimer = pongTimer = retryTimer = null;
  };

  const closeSocket = (): void => {
    const s = socket;
    socket = null;
    if (!s) return;
    s.onopen = s.onmessage = s.onclose = s.onerror = null;
    try {
      s.close();
    } catch {
      // Already closed.
    }
  };

  const giveUp = (problem: ChzzkProblem): void => {
    running = false;
    generation += 1;
    clearTimers();
    closeSocket();
    o.onState({ kind: 'problem', problem });
  };

  const retry = (gen: number): void => {
    if (!running || gen !== generation) return;
    clearTimers();
    closeSocket();
    const inMs = retryMs;
    retryMs = Math.min(MAX_RETRY_MS, retryMs * 2);
    o.onState({ kind: 'retrying', inMs });
    retryTimer = setTimer(() => void connect(gen), inMs);
  };

  async function connect(gen: number): Promise<void> {
    if (!running || gen !== generation) return;
    const session = await o.requestSession();
    if (!running || gen !== generation) return;
    if (!session.ok) {
      if (FATAL.has(session.error)) return giveUp(session.error as ChzzkProblem);
      return retry(gen);
    }
    const url = socketUrlOf(session.url ?? '');
    if (!url) return retry(gen);
    let s: SocketLike;
    try {
      s = o.openSocket(url);
    } catch {
      return retry(gen);
    }
    socket = s;
    let pingTimeout = 60_000;
    const ping = (interval: number): void => {
      pingTimer = setTimer(() => {
        if (socket !== s) return;
        s.send('2');
        pongTimer = setTimer(() => retry(gen), pingTimeout);
        ping(interval);
      }, interval);
    };
    s.onclose = () => retry(gen);
    s.onerror = () => retry(gen);
    s.onmessage = (ev) => {
      if (socket !== s || typeof ev.data !== 'string') return;
      const f = parseFrame(ev.data);
      if (f.kind === 'open') {
        pingTimeout = f.pingTimeout;
        ping(f.pingInterval);
      } else if (f.kind === 'pong') {
        if (pongTimer !== null) clearTimer(pongTimer);
        pongTimer = null;
      } else if (f.kind === 'close' || f.kind === 'disconnect') {
        retry(gen);
      } else if (f.kind === 'event' && f.name === 'SYSTEM') {
        const e = systemEventOf(f.data);
        if (e?.type === 'connected') {
          void o.subscribe(e.sessionKey).then((r) => {
            if (!running || gen !== generation || socket !== s) return;
            if (r.ok) return;
            if (FATAL.has(r.error)) giveUp(r.error as ChzzkProblem);
            else retry(gen);
          });
        } else if (e?.type === 'subscribed') {
          retryMs = FIRST_RETRY_MS;
          o.onState({ kind: 'live' });
        } else if (e?.type === 'revoked') {
          giveUp('revoked');
        }
      } else if (f.kind === 'event' && f.name === 'CHAT') {
        const m = chatMessageOf(f.data, now());
        if (m) o.onMessages([m]);
      }
    };
  }

  return {
    start() {
      if (running) return;
      running = true;
      generation += 1;
      retryMs = FIRST_RETRY_MS;
      o.onState({ kind: 'connecting' });
      void connect(generation);
    },
    stop() {
      running = false;
      generation += 1;
      clearTimers();
      closeSocket();
      o.onState({ kind: 'idle' });
    },
  };
}

/** The Function's answer to a page request, read from its JSON. */
export async function functionAnswerOf(res: {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}): Promise<FunctionAnswer> {
  let body: Record<string, unknown> | null;
  try {
    body = rec(await res.json());
  } catch {
    body = null;
  }
  if (res.ok) {
    const url = body?.['url'];
    return typeof url === 'string' ? { ok: true, url } : { ok: true };
  }
  const e = body?.['error'];
  if (e === 'login' || e === 'scope' || e === 'quota' || e === 'not-configured') {
    return { ok: false, error: e };
  }
  return { ok: false, error: res.status === 0 ? 'network' : 'other' };
}
