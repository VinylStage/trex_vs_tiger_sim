import {
  cookieKey,
  randomToken,
  readCookie,
  sameText,
  seal,
  setCookie,
  unseal,
} from './sealed-cookie.ts';

/*
 * The Chzzk chat Pages Function (functions/api/chat/chzzk/[[path]].ts; ADR-0009, #401).
 *
 * Chzzk chat needs a streamer's OAuth token, and both the token exchange (client secret) and the
 * session API (CORS 403 for our origin) are out of the browser's reach. This Function does those
 * steps and nothing else; the studio opens the chat socket itself with the URL it returns.
 *
 *   GET  login?lang=ko|en   → Chzzk sign-in (state in a short Lax cookie)
 *   GET  callback?code&state → tokens into the sealed `tvt_chzzk` cookie, back to the studio
 *   POST session            → a socket URL (refreshes the access token when due)
 *   POST subscribe?sessionKey → subscribes that session to the streamer's chat
 *   POST logout             → revokes the token and clears the cookie
 *
 * Tokens never reach the page. Nothing is stored or logged. `fetch`, the clock and the state
 * generator are injected so tests/chat-server.test.ts runs it in Node.
 */

export const CHZZK_API = 'https://openapi.chzzk.naver.com';
export const CHZZK_LOGIN = 'https://chzzk.naver.com/account-interlock';
export const BASE = '/api/chat/chzzk';
export const TOKEN_COOKIE = 'tvt_chzzk';
export const STATE_COOKIE = 'tvt_chzzk_state';
const TOKEN_MAX_AGE = 30 * 24 * 3600;
const STATE_MAX_AGE = 600;
/** Refresh this long before the access token expires. */
const REFRESH_EARLY_MS = 5 * 60_000;
const SOCKET_HOST = /^[a-z0-9-]+\.nchat\.naver\.com$/;
const SESSION_KEY = /^[A-Za-z0-9_-]{1,256}$/;

export interface ChzzkEnv {
  readonly CHZZK_CLIENT_ID?: string;
  readonly CHZZK_CLIENT_SECRET?: string;
  readonly CHAT_COOKIE_KEY?: string;
}

/** The subset of a Pages Function's EventContext used here. */
export interface ChzzkContext {
  readonly request: Request;
  readonly env: ChzzkEnv;
}

export interface ChzzkDeps {
  readonly fetch: typeof fetch;
  readonly now: () => number;
  readonly state: () => string;
}

interface Tokens {
  readonly a: string;
  readonly r: string;
  /** Access token expiry, ms epoch. */
  readonly e: number;
}

function isTokens(v: unknown): v is Tokens {
  const t = v as Partial<Tokens> | null;
  return (
    typeof t === 'object' &&
    t !== null &&
    typeof t.a === 'string' &&
    typeof t.r === 'string' &&
    typeof t.e === 'number'
  );
}

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
} as const;

function json(status: number, body: unknown, cookies: readonly string[] = []): Response {
  const headers = new Headers(JSON_HEADERS);
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(body), { status, headers });
}

function redirect(location: string, cookies: readonly string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

const studioPath = (lang: string): string => (lang === 'en' ? '/en/studio/' : '/studio/');

const clearToken = (): string =>
  setCookie(TOKEN_COOKIE, '', { path: BASE, maxAge: 0, sameSite: 'Strict' });

/** Chzzk wraps every answer as `{ code, message, content }`. */
async function chzzkCall(
  deps: ChzzkDeps,
  path: string,
  init: RequestInit,
): Promise<{ status: number; content: Record<string, unknown> | null }> {
  let res: Response;
  try {
    res = await deps.fetch(`${CHZZK_API}${path}`, init);
  } catch {
    return { status: 0, content: null };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // An empty or non-JSON body leaves `content` null.
  }
  const content = (body as { content?: unknown } | null)?.content;
  return {
    status: res.status,
    content:
      typeof content === 'object' && content !== null ? (content as Record<string, unknown>) : null,
  };
}

function tokensOf(content: Record<string, unknown> | null, now: number): Tokens | null {
  const a = content?.['accessToken'];
  const r = content?.['refreshToken'];
  const exp = Number(content?.['expiresIn']);
  if (typeof a !== 'string' || typeof r !== 'string' || a === '' || r === '') return null;
  return { a, r, e: now + (Number.isFinite(exp) && exp > 0 ? exp : 86_400) * 1000 };
}

/** What an upstream failure tells the page. */
function upstreamError(status: number): Response {
  if (status === 401) return json(401, { error: 'login' }, [clearToken()]);
  if (status === 403) return json(403, { error: 'scope' });
  if (status === 429) return json(429, { error: 'quota' });
  return json(502, { error: 'upstream' });
}

export function createChzzkHandler(deps: ChzzkDeps) {
  return async function onChzzkRequest(context: ChzzkContext): Promise<Response> {
    const { request, env } = context;
    const url = new URL(request.url);
    const action = url.pathname.startsWith(`${BASE}/`) ? url.pathname.slice(BASE.length + 1) : '';
    const id = env.CHZZK_CLIENT_ID;
    const secret = env.CHZZK_CLIENT_SECRET;
    const key = await cookieKey(env.CHAT_COOKIE_KEY);
    if (!id || !secret || !key) return json(503, { error: 'not-configured' });

    const redirectUri = `${url.origin}${BASE}/callback`;
    const tokenBody = (extra: Record<string, string>): RequestInit => ({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...extra, clientId: id, clientSecret: secret }),
    });

    if (request.method === 'GET' && action === 'login') {
      const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'ko';
      const state = deps.state();
      const target = new URL(CHZZK_LOGIN);
      target.searchParams.set('clientId', id);
      target.searchParams.set('redirectUri', redirectUri);
      target.searchParams.set('state', state);
      return redirect(target.toString(), [
        setCookie(STATE_COOKIE, `${state}.${lang}`, {
          path: `${BASE}/callback`,
          maxAge: STATE_MAX_AGE,
          sameSite: 'Lax',
        }),
      ]);
    }

    if (request.method === 'GET' && action === 'callback') {
      const stored = readCookie(request.headers.get('Cookie'), STATE_COOKIE) ?? '';
      const [state = '', lang = 'ko'] = stored.split('.');
      const clearState = setCookie(STATE_COOKIE, '', {
        path: `${BASE}/callback`,
        maxAge: 0,
        sameSite: 'Lax',
      });
      const back = (result: string, cookies: string[] = []): Response =>
        redirect(`${studioPath(lang)}?chat=${result}`, [clearState, ...cookies]);
      const code = url.searchParams.get('code');
      const given = url.searchParams.get('state') ?? '';
      if (!code || state === '' || !sameText(state, given)) return back('chzzk-denied');
      const r = await chzzkCall(
        deps,
        '/auth/v1/token',
        tokenBody({ grantType: 'authorization_code', code, state: given }),
      );
      const tokens = r.status === 200 ? tokensOf(r.content, deps.now()) : null;
      if (!tokens) return back('chzzk-failed');
      const sealed = await seal(key, TOKEN_COOKIE, tokens);
      return back('chzzk', [
        setCookie(TOKEN_COOKIE, sealed, { path: BASE, maxAge: TOKEN_MAX_AGE, sameSite: 'Strict' }),
      ]);
    }

    if (request.method !== 'POST') return json(405, { error: 'method' });
    // Same-origin only: the token cookie is SameSite=Strict, and the Origin check refuses any
    // request a third-party page could still make.
    if (request.headers.get('Origin') !== url.origin) return json(403, { error: 'origin' });

    const sealed = readCookie(request.headers.get('Cookie'), TOKEN_COOKIE);
    const opened = sealed ? await unseal(key, TOKEN_COOKIE, sealed) : null;

    if (action === 'logout') {
      if (isTokens(opened)) {
        await chzzkCall(
          deps,
          '/auth/v1/token/revoke',
          tokenBody({ token: opened.r, tokenTypeHint: 'refresh_token' }),
        );
      }
      return json(200, { ok: true }, [clearToken()]);
    }

    if (action !== 'session' && action !== 'subscribe') return json(404, { error: 'not-found' });
    if (!isTokens(opened)) return json(401, { error: 'login' }, sealed ? [clearToken()] : []);

    let tokens = opened;
    const cookies: string[] = [];
    const refresh = async (): Promise<Response | null> => {
      const r = await chzzkCall(
        deps,
        '/auth/v1/token',
        tokenBody({ grantType: 'refresh_token', refreshToken: tokens.r }),
      );
      const next = r.status === 200 ? tokensOf(r.content, deps.now()) : null;
      if (!next)
        return r.status === 401 || r.status === 400 ? upstreamError(401) : upstreamError(r.status);
      tokens = next;
      cookies.length = 0;
      cookies.push(
        setCookie(TOKEN_COOKIE, await seal(key, TOKEN_COOKIE, tokens), {
          path: BASE,
          maxAge: TOKEN_MAX_AGE,
          sameSite: 'Strict',
        }),
      );
      return null;
    };
    if (tokens.e - REFRESH_EARLY_MS <= deps.now()) {
      const failed = await refresh();
      if (failed) return failed;
    }

    let sessionKey = '';
    if (action === 'subscribe') {
      sessionKey = url.searchParams.get('sessionKey') ?? '';
      if (!SESSION_KEY.test(sessionKey)) return json(400, { error: 'session-key' });
    }
    const call = (): Promise<{ status: number; content: Record<string, unknown> | null }> =>
      action === 'session'
        ? chzzkCall(deps, '/open/v1/sessions/auth', {
            headers: { Authorization: `Bearer ${tokens.a}` },
          })
        : chzzkCall(
            deps,
            `/open/v1/sessions/events/subscribe/chat?sessionKey=${encodeURIComponent(sessionKey)}`,
            { method: 'POST', headers: { Authorization: `Bearer ${tokens.a}` } },
          );

    let r = await call();
    if (r.status === 401 && cookies.length === 0) {
      const failed = await refresh();
      if (failed) return failed;
      r = await call();
    }
    if (r.status !== 200) return upstreamError(r.status);
    if (action === 'subscribe') return json(200, { ok: true }, cookies);
    const socket = socketUrlOf(r.content?.['url']);
    if (!socket) return json(502, { error: 'upstream' });
    return json(200, { url: socket }, cookies);
  };
}

/** The session URL if it points at Chzzk's chat servers over https, else null. */
export function socketUrlOf(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && SOCKET_HOST.test(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}

export const onChzzkRequest = createChzzkHandler({
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  state: () => randomToken(),
});
