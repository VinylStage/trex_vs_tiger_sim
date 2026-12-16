import { describe, expect, it } from 'vitest';
import {
  chatMessageOf,
  createChzzkChat,
  functionAnswerOf,
  parseFrame,
  socketUrlOf,
  systemEventOf,
  type ChzzkChatState,
  type FunctionAnswer,
  type SocketLike,
} from '../src/stream/chat-chzzk';
import type { ChatMessage } from '../src/stream/chat-tally';

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

describe('socketUrlOf (page side)', () => {
  it('turns the session URL into an Engine.IO 3 websocket URL', () => {
    expect(socketUrlOf('https://ssio08.nchat.naver.com/?auth=T%2B1')).toBe(
      'wss://ssio08.nchat.naver.com/socket.io/?auth=T%2B1&EIO=3&transport=websocket',
    );
    expect(socketUrlOf('https://ssio08.nchat.naver.com:8443?auth=T')).toBe(
      'wss://ssio08.nchat.naver.com:8443/socket.io/?auth=T&EIO=3&transport=websocket',
    );
  });

  it('refuses any other host or scheme', () => {
    for (const u of ['http://ssio08.nchat.naver.com/', 'https://evil.example/', 'x', '']) {
      expect(socketUrlOf(u)).toBeNull();
    }
  });
});

describe('parseFrame', () => {
  it('reads the frames Chzzk sends', () => {
    expect(parseFrame('0{"sid":"s","pingInterval":25000,"pingTimeout":60000}')).toEqual({
      kind: 'open',
      pingInterval: 25000,
      pingTimeout: 60000,
    });
    expect(parseFrame('0{}')).toEqual({ kind: 'open', pingInterval: 25000, pingTimeout: 60000 });
    expect(parseFrame('3')).toEqual({ kind: 'pong' });
    expect(parseFrame('40')).toEqual({ kind: 'connect' });
    expect(parseFrame('41')).toEqual({ kind: 'disconnect' });
    expect(parseFrame('1')).toEqual({ kind: 'close' });
    expect(parseFrame('42["CHAT",{"content":"1"}]')).toEqual({
      kind: 'event',
      name: 'CHAT',
      data: { content: '1' },
    });
  });

  it('unwraps event data sent as a JSON string and skips an ack id', () => {
    expect(parseFrame('42["SYSTEM","{\\"type\\":\\"subscribed\\"}"]')).toEqual({
      kind: 'event',
      name: 'SYSTEM',
      data: { type: 'subscribed' },
    });
    expect(parseFrame('4212["CHAT",{}]')).toEqual({ kind: 'event', name: 'CHAT', data: {} });
    expect(parseFrame('42["X","plain"]')).toEqual({ kind: 'event', name: 'X', data: 'plain' });
  });

  it('treats junk as other', () => {
    for (const t of ['', '42', '42{}', '42[1]', '5', 'hello']) {
      expect(parseFrame(t)).toEqual({ kind: 'other' });
    }
  });
});

describe('systemEventOf and chatMessageOf', () => {
  it('reads the session key and the subscription events', () => {
    expect(systemEventOf({ type: 'connected', data: { sessionKey: 'K1' } })).toEqual({
      type: 'connected',
      sessionKey: 'K1',
    });
    expect(systemEventOf({ type: 'connected', data: {} })).toBeNull();
    expect(systemEventOf({ type: 'subscribed', data: { eventType: 'CHAT' } })).toEqual({
      type: 'subscribed',
    });
    expect(systemEventOf({ type: 'revoked' })).toEqual({ type: 'revoked' });
    expect(systemEventOf(null)).toBeNull();
    expect(systemEventOf({ type: 'other' })).toBeNull();
  });

  it('turns a CHAT event into a chat message', () => {
    expect(
      chatMessageOf(
        {
          channelId: 'ch',
          senderChannelId: 'u1',
          profile: { nickname: '닉' },
          content: '호랑이',
          messageTime: 1700000000000,
        },
        5,
      ),
    ).toEqual({ platform: 'chzzk', userId: 'u1', name: '닉', text: '호랑이', at: 1700000000000 });
    expect(chatMessageOf({ senderChannelId: 'u1', content: '1' }, 5)).toEqual({
      platform: 'chzzk',
      userId: 'u1',
      name: '',
      text: '1',
      at: 5,
    });
    expect(chatMessageOf({ content: '1' }, 5)).toBeNull();
    expect(chatMessageOf({ senderChannelId: 'u1' }, 5)).toBeNull();
  });
});

describe('functionAnswerOf', () => {
  const res = (status: number, body: unknown) => ({
    ok: status >= 200 && status < 300,
    status,
    json: () => (body === undefined ? Promise.reject(new Error('x')) : Promise.resolve(body)),
  });
  it('reads the Function JSON', async () => {
    expect(await functionAnswerOf(res(200, { url: 'u' }))).toEqual({ ok: true, url: 'u' });
    expect(await functionAnswerOf(res(200, { ok: true }))).toEqual({ ok: true });
    expect(await functionAnswerOf(res(401, { error: 'login' }))).toEqual({
      ok: false,
      error: 'login',
    });
    expect(await functionAnswerOf(res(503, { error: 'not-configured' }))).toEqual({
      ok: false,
      error: 'not-configured',
    });
    expect(await functionAnswerOf(res(502, undefined))).toEqual({ ok: false, error: 'other' });
    expect(await functionAnswerOf(res(0, undefined))).toEqual({ ok: false, error: 'network' });
  });
});

// ---------------------------------------------------------------- client loop

class FakeSocket implements SocketLike {
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(d: string): void {
    this.sent.push(d);
  }
  close(): void {
    this.closed = true;
  }
  recv(d: string): void {
    this.onmessage?.({ data: d });
  }
}

function harness(sessions: FunctionAnswer[], subs: FunctionAnswer[] = []) {
  const sockets: FakeSocket[] = [];
  const states: ChzzkChatState[] = [];
  const messages: ChatMessage[] = [];
  const subscribed: string[] = [];
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  };
  const chat = createChzzkChat({
    openSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    requestSession: () => Promise.resolve(sessions.shift() ?? { ok: false, error: 'network' }),
    subscribe: (k) => {
      subscribed.push(k);
      return Promise.resolve(subs.shift() ?? { ok: true });
    },
    onMessages: (m) => messages.push(...m),
    onState: (s) => states.push(s),
    now: () => 42,
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      (t as { cleared: boolean }).cleared = true;
    },
  });
  const live = () => timers.filter((t) => !t.cleared);
  const fire = async (ms: number): Promise<void> => {
    const t = live().find((x) => x.ms === ms);
    if (!t) throw new Error(`no timer of ${ms} ms`);
    t.cleared = true;
    t.fn();
    await flush();
  };
  return { chat, sockets, states, messages, subscribed, timers, live, fire, flush };
}

const SESSION: FunctionAnswer = { ok: true, url: 'https://ssio08.nchat.naver.com/?auth=T' };
const CONNECTED = '42["SYSTEM",{"type":"connected","data":{"sessionKey":"K1"}}]';
const SUBSCRIBED = '42["SYSTEM",{"type":"subscribed","data":{"eventType":"CHAT"}}]';

describe('createChzzkChat', () => {
  it('connects, subscribes the session, goes live and passes chat on', async () => {
    const h = harness([SESSION]);
    h.chat.start();
    await h.flush();
    expect(h.sockets[0]?.url).toBe(
      'wss://ssio08.nchat.naver.com/socket.io/?auth=T&EIO=3&transport=websocket',
    );
    const s = must(h.sockets[0]);
    s.recv('0{"sid":"x","pingInterval":20000,"pingTimeout":30000}');
    s.recv('40');
    s.recv(CONNECTED);
    await h.flush();
    expect(h.subscribed).toEqual(['K1']);
    s.recv(SUBSCRIBED);
    expect(h.states.at(-1)).toEqual({ kind: 'live' });
    s.recv('42["CHAT",{"senderChannelId":"u","content":"2","messageTime":7}]');
    expect(h.messages).toEqual([{ platform: 'chzzk', userId: 'u', name: '', text: '2', at: 7 }]);
  });

  it('pings at the server interval and reconnects when no pong comes', async () => {
    const h = harness([SESSION, SESSION]);
    h.chat.start();
    await h.flush();
    const s = must(h.sockets[0]);
    s.recv('0{"pingInterval":20000,"pingTimeout":30000}');
    await h.fire(20000);
    expect(s.sent).toEqual(['2']);
    s.recv('3');
    await h.fire(20000);
    expect(s.sent).toEqual(['2', '2']);
    await h.fire(30000);
    expect(s.closed).toBe(true);
    expect(h.states.at(-1)).toEqual({ kind: 'retrying', inMs: 2000 });
    await h.fire(2000);
    expect(h.sockets).toHaveLength(2);
  });

  it('retries a closed socket with a growing delay', async () => {
    const h = harness([SESSION, SESSION, SESSION]);
    h.chat.start();
    await h.flush();
    must(h.sockets[0]).onclose?.();
    expect(h.states.at(-1)).toEqual({ kind: 'retrying', inMs: 2000 });
    await h.fire(2000);
    must(h.sockets[1]).onerror?.();
    expect(h.states.at(-1)).toEqual({ kind: 'retrying', inMs: 4000 });
  });

  it('gives up when the streamer must sign in or the scope is missing', async () => {
    const h = harness([{ ok: false, error: 'login' }]);
    h.chat.start();
    await h.flush();
    expect(h.states.at(-1)).toEqual({ kind: 'problem', problem: 'login' });
    expect(h.live()).toEqual([]);

    const g = harness([SESSION], [{ ok: false, error: 'scope' }]);
    g.chat.start();
    await g.flush();
    must(g.sockets[0]).recv(CONNECTED);
    await g.flush();
    expect(g.states.at(-1)).toEqual({ kind: 'problem', problem: 'scope' });
    expect(must(g.sockets[0]).closed).toBe(true);
  });

  it('gives up when Chzzk revokes the subscription', async () => {
    const h = harness([SESSION]);
    h.chat.start();
    await h.flush();
    must(h.sockets[0]).recv('42["SYSTEM",{"type":"revoked"}]');
    expect(h.states.at(-1)).toEqual({ kind: 'problem', problem: 'revoked' });
  });

  it('retries a session URL on a foreign host instead of opening it', async () => {
    const h = harness([{ ok: true, url: 'https://evil.example/' }]);
    h.chat.start();
    await h.flush();
    expect(h.sockets).toEqual([]);
    expect(h.states.at(-1)).toEqual({ kind: 'retrying', inMs: 2000 });
  });

  it('stop closes the socket, clears every timer and ignores late events', async () => {
    const h = harness([SESSION]);
    h.chat.start();
    await h.flush();
    const s = must(h.sockets[0]);
    s.recv('0{"pingInterval":20000,"pingTimeout":30000}');
    h.chat.stop();
    expect(s.closed).toBe(true);
    expect(h.live()).toEqual([]);
    expect(h.states.at(-1)).toEqual({ kind: 'idle' });
    s.recv('42["CHAT",{"senderChannelId":"u","content":"1"}]');
    expect(h.messages).toEqual([]);
  });
});
