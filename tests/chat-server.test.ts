import { describe, expect, it } from 'vitest';
import {
  cookieKey,
  readCookie,
  sameText,
  seal,
  setCookie,
  unseal,
} from '../src/chat-server/sealed-cookie';
import {
  STATE_COOKIE,
  TOKEN_COOKIE,
  createChzzkHandler,
  socketUrlOf,
  type ChzzkEnv,
} from '../src/chat-server/chzzk-function';

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

const KEY_B64 = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i)));
const OTHER_B64 = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => 255 - i)));

describe('sealed cookies', () => {
  it('needs a 32-byte base64 key', async () => {
    expect(await cookieKey(undefined)).toBeNull();
    expect(await cookieKey('')).toBeNull();
    expect(await cookieKey(btoa('short'))).toBeNull();
    expect(await cookieKey('not base64 !!')).toBeNull();
    expect(await cookieKey(KEY_B64)).not.toBeNull();
  });

  it('round-trips a value and refuses tampering, another key or another name', async () => {
    const key = must(await cookieKey(KEY_B64));
    const other = must(await cookieKey(OTHER_B64));
    const v = { a: 'acc', r: 'ref', e: 123 };
    const s = await seal(key, 'tvt_chzzk', v);
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await unseal(key, 'tvt_chzzk', s)).toEqual(v);
    expect(await unseal(other, 'tvt_chzzk', s)).toBeNull();
    expect(await unseal(key, 'tvt_soop', s)).toBeNull();
    const flipped = s.slice(0, 20) + (s[20] === 'A' ? 'B' : 'A') + s.slice(21);
    expect(await unseal(key, 'tvt_chzzk', flipped)).toBeNull();
    expect(await unseal(key, 'tvt_chzzk', 'short')).toBeNull();
    expect(await unseal(key, 'tvt_chzzk', '***')).toBeNull();
    expect(await seal(key, 'tvt_chzzk', v)).not.toBe(s);
  });

  it('reads and writes cookie headers', () => {
    expect(readCookie('a=1; tvt_chzzk=xyz; b=2', 'tvt_chzzk')).toBe('xyz');
    expect(readCookie('xtvt_chzzk=1', 'tvt_chzzk')).toBeNull();
    expect(readCookie(null, 'a')).toBeNull();
    expect(setCookie('n', 'v', { path: '/p', maxAge: 5, sameSite: 'Strict' })).toBe(
      'n=v; Path=/p; Max-Age=5; HttpOnly; Secure; SameSite=Strict',
    );
    expect(sameText('abc', 'abc')).toBe(true);
    expect(sameText('abc', 'abd')).toBe(false);
    expect(sameText('abc', 'ab')).toBe(false);
  });
});

// ---------------------------------------------------------------- Chzzk Function

const ORIGIN = 'https://feat-x.trex-vs-tiger-sim.pages.dev';
const ENV: ChzzkEnv = {
  CHZZK_CLIENT_ID: 'client-id',
  CHZZK_CLIENT_SECRET: 'client-secret',
  CHAT_COOKIE_KEY: KEY_B64,
};

interface Call {
  url: string;
  init: RequestInit | undefined;
}

function bodyText(call: Call | undefined): string {
  const b = call?.init?.body;
  return typeof b === 'string' ? b : '';
}

function upstream(responses: { status: number; body?: unknown }[]) {
  const calls: Call[] = [];
  const fetchFn = ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      init,
    });
    const r = responses.shift();
    if (!r) return Promise.reject(new Error('no more responses'));
    return Promise.resolve(
      new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status }),
    );
  }) as typeof fetch;
  return { calls, fetchFn };
}

function handler(responses: { status: number; body?: unknown }[], now = 1_000_000) {
  const up = upstream(responses);
  const h = createChzzkHandler({ fetch: up.fetchFn, now: () => now, state: () => 'STATE123' });
  return { ...up, h };
}

const req = (path: string, init: RequestInit = {}): Request =>
  new Request(`${ORIGIN}${path}`, init);
const post = (path: string, cookie?: string, origin = ORIGIN): Request =>
  req(path, {
    method: 'POST',
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
  });
const setCookies = (res: Response): string[] => res.headers.getSetCookie();
const tokenCookieOf = (res: Response): string | null => {
  const c = setCookies(res).find((x) => x.startsWith(`${TOKEN_COOKIE}=`));
  return c ? c.slice(TOKEN_COOKIE.length + 1, c.indexOf(';')) : null;
};
const tokenBody = (accessToken: string, refreshToken: string, expiresIn = '86400') => ({
  code: 200,
  message: null,
  content: { accessToken, refreshToken, tokenType: 'Bearer', expiresIn },
});

async function signedIn(e: number): Promise<string> {
  const key = must(await cookieKey(KEY_B64));
  return `${TOKEN_COOKIE}=${await seal(key, TOKEN_COOKIE, { a: 'acc', r: 'ref', e })}`;
}

describe('Chzzk Function', () => {
  it('answers 503 and calls nothing without its environment variables', async () => {
    for (const env of [{}, { ...ENV, CHZZK_CLIENT_SECRET: '' }, { ...ENV, CHAT_COOKIE_KEY: 'x' }]) {
      const { h, calls } = handler([]);
      const res = await h({ request: req('/api/chat/chzzk/login'), env });
      expect(res.status).toBe(503);
      expect(calls).toEqual([]);
    }
  });

  it('login sends the streamer to Chzzk with the fixed redirect URI and a state cookie', async () => {
    const { h } = handler([]);
    const res = await h({ request: req('/api/chat/chzzk/login?lang=en'), env: ENV });
    expect(res.status).toBe(302);
    const to = new URL(must(res.headers.get('Location')));
    expect(to.origin + to.pathname).toBe('https://chzzk.naver.com/account-interlock');
    expect(to.searchParams.get('clientId')).toBe('client-id');
    expect(to.searchParams.get('redirectUri')).toBe(`${ORIGIN}/api/chat/chzzk/callback`);
    expect(to.searchParams.get('state')).toBe('STATE123');
    expect(to.searchParams.has('clientSecret')).toBe(false);
    expect(setCookies(res)).toEqual([
      `${STATE_COOKIE}=STATE123.en; Path=/api/chat/chzzk/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
    ]);
  });

  it('callback exchanges the code and keeps the tokens only in the sealed cookie', async () => {
    const { h, calls } = handler([{ status: 200, body: tokenBody('A1', 'R1') }]);
    const res = await h({
      request: req('/api/chat/chzzk/callback?code=C1&state=STATE123', {
        headers: { Cookie: `${STATE_COOKIE}=STATE123.en` },
      }),
      env: ENV,
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/en/studio/?chat=chzzk');
    expect(calls[0]?.url).toBe('https://openapi.chzzk.naver.com/auth/v1/token');
    expect(JSON.parse(bodyText(calls[0]))).toEqual({
      grantType: 'authorization_code',
      code: 'C1',
      state: 'STATE123',
      clientId: 'client-id',
      clientSecret: 'client-secret',
    });
    const sealed = must(tokenCookieOf(res));
    expect(sealed).not.toContain('A1');
    const key = must(await cookieKey(KEY_B64));
    expect(await unseal(key, TOKEN_COOKIE, sealed)).toEqual({
      a: 'A1',
      r: 'R1',
      e: 1_000_000 + 86_400_000,
    });
    const tokenCookie = must(setCookies(res).find((c) => c.startsWith(`${TOKEN_COOKIE}=`)));
    expect(tokenCookie).toContain('Path=/api/chat/chzzk;');
    expect(tokenCookie).toContain('HttpOnly; Secure; SameSite=Strict');
    expect(setCookies(res).some((c) => c.startsWith(`${STATE_COOKIE}=;`))).toBe(true);
  });

  it('callback refuses a wrong or missing state without calling Chzzk', async () => {
    for (const cookie of [`${STATE_COOKIE}=OTHER.ko`, '', `${STATE_COOKIE}=.ko`]) {
      const { h, calls } = handler([]);
      const res = await h({
        request: req('/api/chat/chzzk/callback?code=C1&state=STATE123', {
          headers: cookie ? { Cookie: cookie } : {},
        }),
        env: ENV,
      });
      expect(res.headers.get('Location')).toBe('/studio/?chat=chzzk-denied');
      expect(calls).toEqual([]);
      expect(tokenCookieOf(res)).toBeNull();
    }
  });

  it('callback reports a failed exchange', async () => {
    const { h } = handler([{ status: 401, body: { code: 401, message: 'INVALID_CLIENT' } }]);
    const res = await h({
      request: req('/api/chat/chzzk/callback?code=C1&state=STATE123', {
        headers: { Cookie: `${STATE_COOKIE}=STATE123.ko` },
      }),
      env: ENV,
    });
    expect(res.headers.get('Location')).toBe('/studio/?chat=chzzk-failed');
  });

  it('refuses POSTs from another origin and other methods', async () => {
    const { h } = handler([]);
    const cookie = await signedIn(9e12);
    expect(
      (
        await h({
          request: post('/api/chat/chzzk/session', cookie, 'https://evil.example'),
          env: ENV,
        })
      ).status,
    ).toBe(403);
    expect((await h({ request: req('/api/chat/chzzk/session'), env: ENV })).status).toBe(405);
    expect((await h({ request: post('/api/chat/chzzk/nope', cookie), env: ENV })).status).toBe(404);
  });

  it('session asks for login without a valid cookie', async () => {
    const { h, calls } = handler([]);
    const none = await h({ request: post('/api/chat/chzzk/session'), env: ENV });
    expect(none.status).toBe(401);
    expect(await none.json()).toEqual({ error: 'login' });
    const bad = await h({
      request: post('/api/chat/chzzk/session', `${TOKEN_COOKIE}=garbage`),
      env: ENV,
    });
    expect(bad.status).toBe(401);
    expect(setCookies(bad)[0]).toMatch(/^tvt_chzzk=; .*Max-Age=0/);
    expect(calls).toEqual([]);
  });

  it('session returns a checked socket URL and never a token', async () => {
    const { h, calls } = handler([
      {
        status: 200,
        body: { code: 200, content: { url: 'https://ssio08.nchat.naver.com:443?auth=T' } },
      },
    ]);
    const res = await h({
      request: post('/api/chat/chzzk/session', await signedIn(9e12)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: 'https://ssio08.nchat.naver.com/?auth=T' });
    expect(calls[0]?.url).toBe('https://openapi.chzzk.naver.com/open/v1/sessions/auth');
    expect(new Headers(calls[0]?.init?.headers).get('Authorization')).toBe('Bearer acc');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(setCookies(res)).toEqual([]);
  });

  it('session refuses a socket URL on another host', async () => {
    const { h } = handler([
      { status: 200, body: { code: 200, content: { url: 'https://evil.example/?auth=T' } } },
    ]);
    const res = await h({
      request: post('/api/chat/chzzk/session', await signedIn(9e12)),
      env: ENV,
    });
    expect(res.status).toBe(502);
  });

  it('refreshes an access token that is about to expire and rotates the cookie', async () => {
    const { h, calls } = handler(
      [
        { status: 200, body: tokenBody('A2', 'R2') },
        {
          status: 200,
          body: { code: 200, content: { url: 'https://ssio01.nchat.naver.com/?auth=T' } },
        },
      ],
      2_000_000,
    );
    const res = await h({
      request: post('/api/chat/chzzk/session', await signedIn(2_000_000 + 60_000)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    expect(JSON.parse(bodyText(calls[0]))).toEqual({
      grantType: 'refresh_token',
      refreshToken: 'ref',
      clientId: 'client-id',
      clientSecret: 'client-secret',
    });
    expect(new Headers(calls[1]?.init?.headers).get('Authorization')).toBe('Bearer A2');
    const key = must(await cookieKey(KEY_B64));
    expect(await unseal(key, TOKEN_COOKIE, must(tokenCookieOf(res)))).toEqual({
      a: 'A2',
      r: 'R2',
      e: 2_000_000 + 86_400_000,
    });
  });

  it('refreshes once after a 401 and asks for login when the refresh token is gone', async () => {
    const ok = handler([
      { status: 401, body: { code: 401, message: 'INVALID_TOKEN' } },
      { status: 200, body: tokenBody('A3', 'R3') },
      {
        status: 200,
        body: { code: 200, content: { url: 'https://ssio01.nchat.naver.com/?auth=T' } },
      },
    ]);
    const res = await ok.h({
      request: post('/api/chat/chzzk/session', await signedIn(9e12)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    expect(ok.calls).toHaveLength(3);

    const gone = handler([
      { status: 401, body: { code: 401 } },
      { status: 401, body: { code: 401, message: 'INVALID_TOKEN' } },
    ]);
    const res2 = await gone.h({
      request: post('/api/chat/chzzk/session', await signedIn(9e12)),
      env: ENV,
    });
    expect(res2.status).toBe(401);
    expect(await res2.json()).toEqual({ error: 'login' });
    expect(setCookies(res2).some((c) => /^tvt_chzzk=; .*Max-Age=0/.test(c))).toBe(true);
  });

  it('maps scope, quota and server errors', async () => {
    for (const [status, code, error] of [
      [403, 403, 'scope'],
      [429, 429, 'quota'],
      [500, 502, 'upstream'],
    ] as const) {
      const { h } = handler([{ status, body: { code: status } }]);
      const res = await h({
        request: post('/api/chat/chzzk/session', await signedIn(9e12)),
        env: ENV,
      });
      expect(res.status).toBe(code);
      expect(await res.json()).toEqual({ error });
    }
  });

  it('subscribes a valid session key to chat', async () => {
    const { h, calls } = handler([{ status: 200, body: { code: 200, content: {} } }]);
    const res = await h({
      request: post('/api/chat/chzzk/subscribe?sessionKey=abc-DEF_1', await signedIn(9e12)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    expect(calls[0]?.url).toBe(
      'https://openapi.chzzk.naver.com/open/v1/sessions/events/subscribe/chat?sessionKey=abc-DEF_1',
    );
    expect(calls[0]?.init?.method).toBe('POST');

    const bad = handler([]);
    for (const k of ['', 'a b', 'a/b', 'x'.repeat(300)]) {
      const r = await bad.h({
        request: post(
          `/api/chat/chzzk/subscribe?sessionKey=${encodeURIComponent(k)}`,
          await signedIn(9e12),
        ),
        env: ENV,
      });
      expect(r.status).toBe(400);
    }
    expect(bad.calls).toEqual([]);
  });

  it('logout revokes the refresh token and clears the cookie', async () => {
    const { h, calls } = handler([{ status: 200, body: { code: 200 } }]);
    const res = await h({
      request: post('/api/chat/chzzk/logout', await signedIn(9e12)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    expect(calls[0]?.url).toBe('https://openapi.chzzk.naver.com/auth/v1/token/revoke');
    expect(JSON.parse(bodyText(calls[0]))).toMatchObject({
      token: 'ref',
      tokenTypeHint: 'refresh_token',
    });
    expect(setCookies(res)[0]).toMatch(/^tvt_chzzk=; .*Max-Age=0/);
  });
});

describe('socketUrlOf (Function side)', () => {
  it('accepts only https on *.nchat.naver.com', () => {
    expect(socketUrlOf('https://ssio08.nchat.naver.com:443?auth=T')).toBe(
      'https://ssio08.nchat.naver.com/?auth=T',
    );
    for (const v of [
      'http://ssio08.nchat.naver.com/',
      'https://nchat.naver.com.evil.example/',
      'https://evil.example/ssio08.nchat.naver.com',
      'nope',
      42,
    ]) {
      expect(socketUrlOf(v)).toBeNull();
    }
  });
});
