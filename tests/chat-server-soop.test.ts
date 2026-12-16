import { describe, expect, it } from 'vitest';
import { cookieKey, seal, unseal } from '../src/chat-server/sealed-cookie';
import {
  STATE_COOKIE,
  TOKEN_COOKIE,
  createSoopHandler,
  type SoopEnv,
} from '../src/chat-server/soop-function';

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

const KEY_B64 = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i)));
const ORIGIN = 'https://feat-x.trex-vs-tiger-sim.pages.dev';
const ENV: SoopEnv = {
  SOOP_CLIENT_ID: 'soop-id',
  SOOP_CLIENT_SECRET: 'soop-secret',
  CHAT_COOKIE_KEY: KEY_B64,
};
const NOW = 1_000_000;

interface Call {
  url: string;
  init: RequestInit | undefined;
}

function formOf(call: Call | undefined): Record<string, string> {
  const b = call?.init?.body;
  return Object.fromEntries(new URLSearchParams(typeof b === 'string' ? b : ''));
}

function handler(responses: { status: number; body?: unknown }[], now = NOW) {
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
  const h = createSoopHandler({ fetch: fetchFn, now: () => now, state: () => 'NONCE123' });
  return { calls, h };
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
const oauth = (access: string, refresh?: string, expiresIn: number = 28_800) => ({
  access_token: access,
  expires_in: expiresIn,
  token_type: 'Bearer',
  scope: null,
  ...(refresh === undefined ? {} : { refresh_token: refresh }),
});

async function signedIn(e: number): Promise<string> {
  const key = must(await cookieKey(KEY_B64));
  return `${TOKEN_COOKIE}=${await seal(key, TOKEN_COOKIE, { a: 'acc', r: 'ref', e })}`;
}

async function opened(res: Response): Promise<unknown> {
  const key = must(await cookieKey(KEY_B64));
  return unseal(key, TOKEN_COOKIE, must(tokenCookieOf(res)));
}

describe('SOOP Function', () => {
  it('answers 503 and calls nothing without its environment variables', async () => {
    for (const env of [{}, { ...ENV, SOOP_CLIENT_SECRET: '' }, { ...ENV, CHAT_COOKIE_KEY: 'x' }]) {
      const { h, calls } = handler([]);
      const res = await h({ request: req('/api/chat/soop/login'), env });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: 'not-configured' });
      expect(calls).toEqual([]);
    }
  });

  it('login sends the streamer to SOOP with the chat scope and a nonce cookie', async () => {
    const { h } = handler([]);
    const res = await h({ request: req('/api/chat/soop/login?lang=en'), env: ENV });
    expect(res.status).toBe(302);
    const to = new URL(must(res.headers.get('Location')));
    expect(to.origin + to.pathname).toBe('https://openapi.sooplive.com/auth/code');
    expect(to.searchParams.get('client_id')).toBe('soop-id');
    expect(to.searchParams.get('scope')).toBe('broad_access_chatinfo');
    expect(to.searchParams.get('state')).toBe('NONCE123');
    expect(to.search).not.toContain('secret');
    expect(setCookies(res)).toEqual([
      `${STATE_COOKIE}=NONCE123.en; Path=/api/chat/soop/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
    ]);
  });

  it('callback exchanges the code (form-encoded) and seals both tokens', async () => {
    const { h, calls } = handler([{ status: 200, body: oauth('A1', 'R1') }]);
    const res = await h({
      request: req('/api/chat/soop/callback?code=C1', {
        headers: { Cookie: `${STATE_COOKIE}=NONCE123.en` },
      }),
      env: ENV,
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/en/studio/?chat=soop');
    expect(calls[0]?.url).toBe('https://openapi.sooplive.com/auth/token');
    expect(new Headers(calls[0]?.init?.headers).get('Content-Type')).toBe(
      'application/x-www-form-urlencoded',
    );
    expect(formOf(calls[0])).toEqual({
      grant_type: 'authorization_code',
      client_id: 'soop-id',
      client_secret: 'soop-secret',
      code: 'C1',
    });
    expect(must(tokenCookieOf(res))).not.toContain('A1');
    expect(await opened(res)).toEqual({ a: 'A1', r: 'R1', e: NOW + 28_800_000 });
    const c = must(setCookies(res).find((x) => x.startsWith(`${TOKEN_COOKIE}=`)));
    expect(c).toContain('Path=/api/chat/soop;');
    expect(c).toContain('HttpOnly; Secure; SameSite=Strict');
    expect(setCookies(res).some((x) => x.startsWith(`${STATE_COOKIE}=;`))).toBe(true);
  });

  it('callback accepts a passed-back state only when it matches', async () => {
    const ok = handler([{ status: 200, body: oauth('A1', 'R1') }]);
    const good = await ok.h({
      request: req('/api/chat/soop/callback?code=C1&state=NONCE123', {
        headers: { Cookie: `${STATE_COOKIE}=NONCE123.ko` },
      }),
      env: ENV,
    });
    expect(good.headers.get('Location')).toBe('/studio/?chat=soop');

    const bad = handler([]);
    const res = await bad.h({
      request: req('/api/chat/soop/callback?code=C1&state=OTHER', {
        headers: { Cookie: `${STATE_COOKIE}=NONCE123.ko` },
      }),
      env: ENV,
    });
    expect(res.headers.get('Location')).toBe('/studio/?chat=soop-denied');
    expect(bad.calls).toEqual([]);
  });

  it('callback refuses a code without the nonce cookie or without a code', async () => {
    for (const [path, cookie] of [
      ['/api/chat/soop/callback?code=C1', ''],
      ['/api/chat/soop/callback?code=C1', `${STATE_COOKIE}=.ko`],
      ['/api/chat/soop/callback', `${STATE_COOKIE}=NONCE123.ko`],
    ] as const) {
      const { h, calls } = handler([]);
      const res = await h({
        request: req(path, { headers: cookie ? { Cookie: cookie } : {} }),
        env: ENV,
      });
      expect(res.headers.get('Location')).toBe('/studio/?chat=soop-denied');
      expect(calls).toEqual([]);
      expect(tokenCookieOf(res)).toBeNull();
    }
  });

  it('callback reports a failed exchange or an answer without a refresh token', async () => {
    for (const r of [
      { status: 400, body: { error: 'invalid_grant' } },
      { status: 200, body: oauth('A1') },
      { status: 200, body: { nope: true } },
    ]) {
      const { h } = handler([r]);
      const res = await h({
        request: req('/api/chat/soop/callback?code=C1', {
          headers: { Cookie: `${STATE_COOKIE}=NONCE123.ko` },
        }),
        env: ENV,
      });
      expect(res.headers.get('Location')).toBe('/studio/?chat=soop-failed');
      expect(tokenCookieOf(res)).toBeNull();
    }
  });

  it('token refuses other origins, other methods and a missing cookie', async () => {
    const { h, calls } = handler([]);
    expect(
      (
        await h({
          request: post('/api/chat/soop/token', undefined, 'https://evil.example'),
          env: ENV,
        })
      ).status,
    ).toBe(403);
    expect((await h({ request: req('/api/chat/soop/token'), env: ENV })).status).toBe(405);
    const none = await h({ request: post('/api/chat/soop/token'), env: ENV });
    expect(none.status).toBe(401);
    expect(await none.json()).toEqual({ error: 'login' });
    const junk = await h({
      request: post('/api/chat/soop/token', `${TOKEN_COOKIE}=junk`),
      env: ENV,
    });
    expect(junk.status).toBe(401);
    expect(setCookies(junk).some((c) => c.startsWith(`${TOKEN_COOKIE}=;`))).toBe(true);
    expect((await h({ request: post('/api/chat/soop/other'), env: ENV })).status).toBe(404);
    expect(calls).toEqual([]);
  });

  it('token hands the page the access token and client id, never the refresh token', async () => {
    const { h, calls } = handler([]);
    const res = await h({
      request: post('/api/chat/soop/token', await signedIn(NOW + 3_600_000)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ accessToken: 'acc', clientId: 'soop-id', expiresAt: NOW + 3_600_000 });
    expect(JSON.stringify(body)).not.toContain('ref');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(setCookies(res)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('token refreshes an access token that expires within five minutes', async () => {
    const { h, calls } = handler([{ status: 200, body: oauth('A2', 'R2') }]);
    const res = await h({
      request: post('/api/chat/soop/token', await signedIn(NOW + 60_000)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    expect(formOf(calls[0])).toEqual({
      grant_type: 'refresh_token',
      client_id: 'soop-id',
      client_secret: 'soop-secret',
      refresh_token: 'ref',
    });
    expect(((await res.json()) as { accessToken: string }).accessToken).toBe('A2');
    expect(await opened(res)).toEqual({ a: 'A2', r: 'R2', e: NOW + 28_800_000 });
  });

  it('a refresh answer without a refresh token keeps the old one', async () => {
    const { h } = handler([{ status: 200, body: oauth('A2') }]);
    const res = await h({ request: post('/api/chat/soop/token', await signedIn(NOW)), env: ENV });
    expect(await opened(res)).toEqual({ a: 'A2', r: 'ref', e: NOW + 28_800_000 });
  });

  it('a refused refresh signs the streamer out; other failures keep the cookie', async () => {
    for (const [status, code, error, clears] of [
      [400, 401, 'login', true],
      [401, 401, 'login', true],
      [429, 429, 'quota', false],
      [500, 502, 'upstream', false],
    ] as const) {
      const { h } = handler([{ status, body: { error: 'x' } }]);
      const res = await h({ request: post('/api/chat/soop/token', await signedIn(NOW)), env: ENV });
      expect(res.status).toBe(code);
      expect(await res.json()).toEqual({ error });
      expect(setCookies(res).some((c) => c.startsWith(`${TOKEN_COOKIE}=;`))).toBe(clears);
    }
  });

  it('logout clears the cookie without calling SOOP', async () => {
    const { h, calls } = handler([]);
    const res = await h({
      request: post('/api/chat/soop/logout', await signedIn(NOW + 3_600_000)),
      env: ENV,
    });
    expect(res.status).toBe(200);
    expect(setCookies(res)).toEqual([
      `${TOKEN_COOKIE}=; Path=/api/chat/soop; Max-Age=0; HttpOnly; Secure; SameSite=Strict`,
    ]);
    expect(calls).toEqual([]);
  });
});
