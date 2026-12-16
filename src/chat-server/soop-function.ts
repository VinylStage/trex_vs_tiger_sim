import { json, redirect, studioPath } from './http.ts';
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
 * The SOOP chat Pages Function (functions/api/chat/soop/[[path]].ts; ADR-0009, #402).
 *
 * SOOP chat runs through SOOP's own Chat SDK in the studio, and the SDK needs the streamer's
 * access token in the page. Only the token exchange needs the client secret, so this Function
 * does that and nothing else:
 *
 *   GET  login?lang=ko|en → SOOP sign-in (a nonce in a short Lax cookie)
 *   GET  callback?code    → tokens into the sealed `tvt_soop` cookie, back to the studio
 *   POST token            → `{ accessToken, clientId }` (refreshes the access token when due)
 *   POST logout           → clears the cookie
 *
 * The refresh token never reaches the page; the access token does, because the SDK sends it from
 * the browser (ADR-0009 item 4). SOOP's sign-in has no documented `state` parameter, so the
 * callback only accepts a code while the login nonce cookie is present, and when SOOP passes our
 * `state` back it must match. Nothing is stored or logged. `fetch`, the clock and the nonce
 * generator are injected so tests/chat-server.test.ts runs it in Node.
 */

export const SOOP_API = 'https://openapi.sooplive.com';
export const SOOP_SCOPE = 'broad_access_chatinfo';
export const BASE = '/api/chat/soop';
export const TOKEN_COOKIE = 'tvt_soop';
export const STATE_COOKIE = 'tvt_soop_state';
const TOKEN_MAX_AGE = 30 * 24 * 3600;
const STATE_MAX_AGE = 600;
/** SOOP documents 28,800 s (8 h); used when an answer leaves `expires_in` out. */
const DEFAULT_EXPIRES_S = 28_800;
/** Refresh this long before the access token expires. */
const REFRESH_EARLY_MS = 5 * 60_000;

export interface SoopEnv {
  readonly SOOP_CLIENT_ID?: string;
  readonly SOOP_CLIENT_SECRET?: string;
  readonly CHAT_COOKIE_KEY?: string;
}

/** The subset of a Pages Function's EventContext used here. */
export interface SoopContext {
  readonly request: Request;
  readonly env: SoopEnv;
}

export interface SoopDeps {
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

const clearToken = (): string =>
  setCookie(TOKEN_COOKIE, '', { path: BASE, maxAge: 0, sameSite: 'Strict' });

/** POST auth/token, form-encoded as SOOP documents it. Answers are plain OAuth JSON. */
async function tokenCall(
  deps: SoopDeps,
  form: Record<string, string>,
): Promise<{ status: number; tokens: Tokens | null }> {
  let res: Response;
  try {
    res = await deps.fetch(`${SOOP_API}/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams(form).toString(),
    });
  } catch {
    return { status: 0, tokens: null };
  }
  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = await res.json();
    if (typeof parsed === 'object' && parsed !== null) body = parsed as Record<string, unknown>;
  } catch {
    // An empty or non-JSON body leaves `tokens` null.
  }
  const a = body?.['access_token'];
  const r = body?.['refresh_token'];
  const exp = Number(body?.['expires_in']);
  const ok = res.status === 200 && typeof a === 'string' && a !== '';
  return {
    status: res.status,
    tokens: ok
      ? {
          a,
          // A refresh answer without a new refresh token keeps the old one (`r === ''`).
          r: typeof r === 'string' ? r : '',
          e: deps.now() + (Number.isFinite(exp) && exp > 0 ? exp : DEFAULT_EXPIRES_S) * 1000,
        }
      : null,
  };
}

export function createSoopHandler(deps: SoopDeps) {
  return async function onSoopRequest(context: SoopContext): Promise<Response> {
    const { request, env } = context;
    const url = new URL(request.url);
    const action = url.pathname.startsWith(`${BASE}/`) ? url.pathname.slice(BASE.length + 1) : '';
    const id = env.SOOP_CLIENT_ID;
    const secret = env.SOOP_CLIENT_SECRET;
    const key = await cookieKey(env.CHAT_COOKIE_KEY);
    if (!id || !secret || !key) return json(503, { error: 'not-configured' });

    const sealTokens = async (t: Tokens): Promise<string> =>
      setCookie(TOKEN_COOKIE, await seal(key, TOKEN_COOKIE, t), {
        path: BASE,
        maxAge: TOKEN_MAX_AGE,
        sameSite: 'Strict',
      });

    if (request.method === 'GET' && action === 'login') {
      const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'ko';
      const state = deps.state();
      const target = new URL(`${SOOP_API}/auth/code`);
      target.searchParams.set('client_id', id);
      target.searchParams.set('scope', SOOP_SCOPE);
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
      const given = url.searchParams.get('state');
      if (!code || state === '') return back('soop-denied');
      if (given !== null && !sameText(state, given)) return back('soop-denied');
      const r = await tokenCall(deps, {
        grant_type: 'authorization_code',
        client_id: id,
        client_secret: secret,
        code,
      });
      if (!r.tokens || r.tokens.r === '') return back('soop-failed');
      return back('soop', [await sealTokens(r.tokens)]);
    }

    if (request.method !== 'POST') return json(405, { error: 'method' });
    // Same-origin only: the token cookie is SameSite=Strict, and the Origin check refuses any
    // request a third-party page could still make.
    if (request.headers.get('Origin') !== url.origin) return json(403, { error: 'origin' });

    if (action === 'logout') return json(200, { ok: true }, [clearToken()]);
    if (action !== 'token') return json(404, { error: 'not-found' });

    const sealed = readCookie(request.headers.get('Cookie'), TOKEN_COOKIE);
    const opened = sealed ? await unseal(key, TOKEN_COOKIE, sealed) : null;
    if (!isTokens(opened)) return json(401, { error: 'login' }, sealed ? [clearToken()] : []);

    let tokens: Tokens = opened;
    const cookies: string[] = [];
    if (tokens.e - REFRESH_EARLY_MS <= deps.now()) {
      const r = await tokenCall(deps, {
        grant_type: 'refresh_token',
        client_id: id,
        client_secret: secret,
        refresh_token: tokens.r,
      });
      if (!r.tokens) {
        if (r.status === 400 || r.status === 401)
          return json(401, { error: 'login' }, [clearToken()]);
        if (r.status === 429) return json(429, { error: 'quota' });
        return json(502, { error: 'upstream' });
      }
      tokens = r.tokens.r === '' ? { ...r.tokens, r: tokens.r } : r.tokens;
      cookies.push(await sealTokens(tokens));
    }
    return json(200, { accessToken: tokens.a, clientId: id, expiresAt: tokens.e }, cookies);
  };
}

export const onSoopRequest = createSoopHandler({
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  state: () => randomToken(),
});
