import { afterEach, describe, expect, it } from 'vitest';
import {
  SOOP_SDK_INTEGRITY,
  SOOP_SDK_POLICY,
  SOOP_SDK_URL,
  chatMessageOf,
  createSoopChat,
  errorCodeOf,
  loadSoopSdk,
  resetSoopSdkForTests,
  tokenAnswerOf,
  type SdkHost,
  type SoopChatState,
  type SoopSdk,
  type SoopSdkFactory,
  type TokenAnswer,
} from '../src/stream/chat-soop';
import type { ChatMessage } from '../src/stream/chat-tally';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('chatMessageOf (SOOP)', () => {
  it('reads a MESSAGE action', () => {
    expect(
      chatMessageOf({ userId: 'u1', userNickname: '닉', message: '!티라노', color: '0' }, 42),
    ).toEqual({ platform: 'soop', userId: 'u1', name: '닉', text: '!티라노', at: 42 });
    expect(chatMessageOf({ userId: 'u1', message: 'x' }, 1)?.name).toBe('');
  });

  it('drops messages without a user id or text', () => {
    for (const m of [
      null,
      'x',
      [],
      { message: 'x' },
      { userId: '', message: 'x' },
      { userId: 'u' },
    ]) {
      expect(chatMessageOf(m, 1)).toBeNull();
    }
  });
});

describe('errorCodeOf', () => {
  it('reads the code from the SDK error object or a plain code string', () => {
    const e = Object.assign(new Error('방송이 시작되지 않았습니다.'), {
      code: 'broadcast-not-started',
    });
    expect(errorCodeOf(e)).toBe('broadcast-not-started');
    expect(errorCodeOf('connection-failed')).toBe('connection-failed');
    expect(errorCodeOf(new Error('x'))).toBe('');
    expect(errorCodeOf(undefined)).toBe('');
  });
});

describe('tokenAnswerOf', () => {
  const res = (status: number, body: unknown) => ({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });

  it('reads the token answer', async () => {
    expect(
      await tokenAnswerOf(res(200, { accessToken: 'A', clientId: 'C', expiresAt: 1 })),
    ).toEqual({
      ok: true,
      accessToken: 'A',
      clientId: 'C',
    });
    expect(await tokenAnswerOf(res(200, { accessToken: '' }))).toEqual({
      ok: false,
      error: 'other',
    });
  });

  it('maps the Function errors', async () => {
    expect(await tokenAnswerOf(res(401, { error: 'login' }))).toEqual({
      ok: false,
      error: 'login',
    });
    expect(await tokenAnswerOf(res(503, { error: 'not-configured' }))).toEqual({
      ok: false,
      error: 'not-configured',
    });
    expect(await tokenAnswerOf(res(429, { error: 'quota' }))).toEqual({
      ok: false,
      error: 'quota',
    });
    expect(await tokenAnswerOf(res(502, { error: 'upstream' }))).toEqual({
      ok: false,
      error: 'other',
    });
    const broken = { ok: false, status: 0, json: () => Promise.reject(new Error('x')) };
    expect(await tokenAnswerOf(broken)).toEqual({ ok: false, error: 'network' });
  });
});

// ---------------------------------------------------------------- loader

interface FakeScript {
  src: unknown;
  integrity: string;
  crossOrigin: string | null;
  referrerPolicy: string;
  async: boolean;
  onload: (() => void) | null;
  onerror: (() => void) | null;
}

function fakeHost(opts: { tt?: boolean; global?: unknown } = {}) {
  const scripts: FakeScript[] = [];
  const policies: { name: string; create: (input: string) => string }[] = [];
  let global: unknown = opts.global;
  const host: SdkHost = {
    createScript: () => ({
      src: '',
      integrity: '',
      crossOrigin: null,
      referrerPolicy: '',
      async: false,
      onload: null,
      onerror: null,
    }),
    append: (s) => scripts.push(s),
    ...(opts.tt
      ? {
          trustedTypes: {
            createPolicy(name, rules) {
              policies.push({ name, create: (i) => rules.createScriptURL(i) });
              return { createScriptURL: (i: string) => ({ trusted: rules.createScriptURL(i) }) };
            },
          },
        }
      : {}),
    sdkGlobal: () => global,
  };
  return {
    host,
    scripts,
    policies,
    setGlobal: (g: unknown) => {
      global = g;
    },
  };
}

class FakeCtor {
  constructor(readonly clientId: string) {}
}

describe('loadSoopSdk', () => {
  afterEach(() => resetSoopSdkForTests());

  it('adds one pinned, anonymous script through the soop-sdk policy', async () => {
    const f = fakeHost({ tt: true });
    const a = loadSoopSdk(f.host);
    const b = loadSoopSdk(f.host);
    expect(f.scripts).toHaveLength(1);
    const s = f.scripts[0];
    expect(s?.src).toEqual({ trusted: SOOP_SDK_URL });
    expect(s?.integrity).toBe(SOOP_SDK_INTEGRITY);
    expect(SOOP_SDK_INTEGRITY).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
    expect(s?.crossOrigin).toBe('anonymous');
    expect(s?.referrerPolicy).toBe('no-referrer');
    expect(f.policies.map((p) => p.name)).toEqual([SOOP_SDK_POLICY]);
    expect(() => f.policies[0]?.create('https://evil.example/x.js')).toThrow(TypeError);
    f.setGlobal(FakeCtor);
    s?.onload?.();
    const make = await a;
    expect(await b).toBe(make);
    expect((make?.('cid') as unknown as FakeCtor).clientId).toBe('cid');
  });

  it('uses the plain URL without Trusted Types and skips the script once the SDK is there', async () => {
    const f = fakeHost();
    const p = loadSoopSdk(f.host);
    expect(f.scripts[0]?.src).toBe(SOOP_SDK_URL);
    f.setGlobal(FakeCtor);
    f.scripts[0]?.onload?.();
    expect(await p).not.toBeNull();
    resetSoopSdkForTests();
    const g = fakeHost({ global: FakeCtor });
    expect(await loadSoopSdk(g.host)).not.toBeNull();
    expect(g.scripts).toHaveLength(0);
  });

  it('answers null on a failed load (network, CSP, changed file) and tries again later', async () => {
    const f = fakeHost();
    const p = loadSoopSdk(f.host);
    f.scripts[0]?.onerror?.();
    expect(await p).toBeNull();
    const q = loadSoopSdk(f.host);
    expect(f.scripts).toHaveLength(2);
    f.scripts[1]?.onload?.();
    expect(await q).toBeNull();
  });
});

// ---------------------------------------------------------------- client

class FakeSdk implements SoopSdk {
  onMessage: ((action: string, message: unknown) => void) | null = null;
  onClosed: (() => void) | null = null;
  onError: ((...args: unknown[]) => void) | null = null;
  token = '';
  connects = 0;
  disconnects = 0;
  connectResult: Promise<unknown> = Promise.resolve();
  constructor(readonly clientId: string) {}
  handleMessageReceived(cb: (action: string, message: unknown) => void): void {
    this.onMessage = cb;
  }
  handleChatClosed(cb: () => void): void {
    this.onClosed = cb;
  }
  handleError(cb: (...args: unknown[]) => void): void {
    this.onError = cb;
  }
  setAuth(t: string): void {
    this.token = t;
  }
  connect(): Promise<unknown> {
    this.connects += 1;
    return this.connectResult;
  }
  disconnect(): void {
    this.disconnects += 1;
  }
}

function harness(
  tokens: TokenAnswer[],
  opts: { sdk?: boolean; connect?: (s: FakeSdk) => Promise<unknown> } = {},
) {
  const sdks: FakeSdk[] = [];
  const states: SoopChatState[] = [];
  const messages: ChatMessage[] = [];
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  const make: SoopSdkFactory = (clientId) => {
    const s = new FakeSdk(clientId);
    if (opts.connect) s.connectResult = opts.connect(s);
    sdks.push(s);
    return s;
  };
  let tokenCalls = 0;
  const chat = createSoopChat({
    loadSdk: () => Promise.resolve(opts.sdk === false ? null : make),
    requestToken: () => {
      tokenCalls += 1;
      return Promise.resolve(tokens.shift() ?? { ok: true, accessToken: 'ACC', clientId: 'CID' });
    },
    onMessages: (m) => messages.push(...m),
    onState: (s) => states.push(s),
    now: () => 77,
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (h) => {
      (h as { cleared: boolean }).cleared = true;
    },
  });
  return { chat, sdks, states, messages, timers, tokenCalls: () => tokenCalls };
}

describe('createSoopChat', () => {
  it('connects with the token, goes live on LOGIN and passes chat messages on', async () => {
    const h = harness([]);
    h.chat.start();
    await flush();
    const s = h.sdks[0];
    expect(s?.clientId).toBe('CID');
    expect(s?.token).toBe('ACC');
    expect(s?.connects).toBe(1);
    s?.onMessage?.('LOGIN', {});
    s?.onMessage?.('MESSAGE', { userId: 'u1', userNickname: 'n', message: '!1' });
    s?.onMessage?.('WHISPER', { userId: 'u2', message: '!2' });
    expect(h.states).toEqual([{ kind: 'connecting' }, { kind: 'live' }]);
    expect(h.messages).toEqual([{ platform: 'soop', userId: 'u1', name: 'n', text: '!1', at: 77 }]);
  });

  it('gives up on a missing SDK, a sign-in problem or a missing configuration', async () => {
    const a = harness([], { sdk: false });
    a.chat.start();
    await flush();
    expect(a.states.at(-1)).toEqual({ kind: 'problem', problem: 'sdk' });
    expect(a.tokenCalls()).toBe(0);
    for (const error of ['login', 'not-configured'] as const) {
      const b = harness([{ ok: false, error }]);
      b.chat.start();
      await flush();
      expect(b.states.at(-1)).toEqual({ kind: 'problem', problem: error });
      expect(b.sdks).toHaveLength(0);
      expect(b.timers).toHaveLength(0);
    }
  });

  it('waits and retries with a new SDK instance while the broadcast has not started', async () => {
    const offline = Object.assign(new Error('x'), { code: 'broadcast-not-started' });
    let first = true;
    const h = harness([], {
      connect: () => {
        if (!first) return Promise.resolve();
        first = false;
        return Promise.reject(offline);
      },
    });
    h.chat.start();
    await flush();
    expect(h.states.at(-1)).toEqual({ kind: 'retrying', inMs: 2_000, offline: true });
    expect(h.sdks[0]?.disconnects).toBe(1);
    h.timers[0]?.fn();
    await flush();
    expect(h.sdks).toHaveLength(2);
    expect(h.tokenCalls()).toBe(2);
    h.sdks[1]?.onMessage?.('JOIN', {});
    expect(h.states.at(-1)).toEqual({ kind: 'live' });
  });

  it('retries once when the error event and the rejected connect report the same failure', async () => {
    const h = harness([], {
      connect: (s) =>
        new Promise((_, reject) => {
          queueMicrotask(() => {
            s.onError?.({ code: 'connection-failed' });
            reject(Object.assign(new Error('x'), { code: 'connection-failed' }));
          });
        }),
    });
    h.chat.start();
    await flush();
    const retrying = h.states.filter((s) => s.kind === 'retrying');
    expect(retrying).toEqual([{ kind: 'retrying', inMs: 2_000, offline: false }]);
    expect(h.timers).toHaveLength(1);
  });

  it('backs off on a closed chat up to a minute and resets once live', async () => {
    const h = harness([]);
    h.chat.start();
    await flush();
    const waits: number[] = [];
    for (let i = 0; i < 7; i += 1) {
      h.sdks.at(-1)?.onClosed?.();
      const st = h.states.at(-1);
      if (st?.kind === 'retrying') waits.push(st.inMs);
      h.timers.at(-1)?.fn();
      await flush();
    }
    expect(waits).toEqual([2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000]);
    h.sdks.at(-1)?.onMessage?.('LOGIN', {});
    h.sdks.at(-1)?.onClosed?.();
    expect(h.states.at(-1)).toEqual({ kind: 'retrying', inMs: 2_000, offline: false });
  });

  it('retries on a token answer that a retry can fix', async () => {
    const h = harness([{ ok: false, error: 'network' }]);
    h.chat.start();
    await flush();
    expect(h.states.at(-1)).toEqual({ kind: 'retrying', inMs: 2_000, offline: false });
    expect(h.sdks).toHaveLength(0);
  });

  it('stop disconnects, cancels the retry and ignores late events', async () => {
    const h = harness([]);
    h.chat.start();
    await flush();
    const s = h.sdks[0];
    s?.onClosed?.();
    h.chat.stop();
    expect(h.timers[0]?.cleared).toBe(true);
    expect(h.states.at(-1)).toEqual({ kind: 'idle' });
    s?.onMessage?.('MESSAGE', { userId: 'u', message: 'late' });
    expect(h.messages).toEqual([]);
  });
});
