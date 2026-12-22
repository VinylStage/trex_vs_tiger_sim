import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as chzzk from '../src/chat-server/chzzk-function.ts';
import * as soop from '../src/chat-server/soop-function.ts';

/*
 * The privacy page's analytics section (#349, audit F-24) says Cloudflare may add its Web
 * Analytics beacon and a bot check script to 404 responses and that the CSP stops both. These
 * checks keep that sentence true: it is there in both languages, and the CSP still allows no
 * other script origin and no inline script but the one hashed theme script.
 */

const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}">`);
  expect(start, id).toBeGreaterThanOrEqual(0);
  return html.slice(start, html.indexOf('</section>', start));
}

describe('privacy page discloses the 404 injection', () => {
  it.each(['privacy/index.html', 'en/privacy/index.html'])('%s names Web Analytics', (rel) => {
    const text = section(read(rel), 'analytics').replace(/\s+/g, ' ');
    expect(text).toContain('Cloudflare Web Analytics');
    expect(text).toContain('404');
  });

  it('keeps a CSP that blocks other script origins and unhashed inline scripts', () => {
    const csp = /Content-Security-Policy: (.*)/.exec(read('public/_headers'))?.[1] ?? '';
    const scriptSrc = /script-src ([^;]*)/.exec(csp)?.[1]?.trim().split(/\s+/) ?? [];
    expect(scriptSrc[0]).toBe("'self'");
    expect(scriptSrc.slice(1).every((s) => /^'sha256-[A-Za-z0-9+/=]+'$/.test(s))).toBe(true);
    expect(csp).not.toMatch(/cloudflareinsights|unsafe-inline/);
  });
});

/*
 * The chat section (#414) lists the cookies the chat Functions set and the hosts the studio and the
 * Functions talk to. The names, retention and hosts come from the code, so a new cookie or a new
 * CSP host fails here until both privacy pages name it.
 */
describe('privacy page discloses the studio chat connection', () => {
  const PAGES = ['privacy/index.html', 'en/privacy/index.html'];
  const names = [chzzk.TOKEN_COOKIE, chzzk.STATE_COOKIE, soop.TOKEN_COOKIE, soop.STATE_COOKIE];
  const env = { CHAT_COOKIE_KEY: btoa('k'.repeat(32)) };
  const deps = {
    now: () => 0,
    state: () => 'nonce',
    fetch: (() =>
      Promise.resolve(
        Response.json({
          access_token: 'a',
          refresh_token: 'r',
          content: { accessToken: 'a', refreshToken: 'r' },
        }),
      )) as typeof fetch,
  };

  /** Every cookie a full sign-in sets, name to Max-Age (deletions left out). */
  async function cookiesOf(
    handle: (request: Request) => Promise<Response>,
    base: string,
    stateCookie: string,
  ): Promise<[string, number][]> {
    const origin = 'https://example.test';
    const login = await handle(new Request(`${origin}${base}/login`));
    const callback = await handle(
      new Request(`${origin}${base}/callback?code=c&state=nonce`, {
        headers: { Cookie: `${stateCookie}=nonce.ko` },
      }),
    );
    return [login, callback]
      .flatMap((r) => r.headers.getSetCookie())
      .map((c): [string, number] => [
        c.slice(0, c.indexOf('=')),
        Number(/Max-Age=(\d+)/.exec(c)?.[1]),
      ])
      .filter(([, age]) => age > 0);
  }

  it('sets the listed cookies for 10 minutes and 30 days', async () => {
    const onChzzk = chzzk.createChzzkHandler(deps);
    const onSoop = soop.createSoopHandler(deps);
    const set = [
      ...(await cookiesOf(
        (request) =>
          onChzzk({ request, env: { ...env, CHZZK_CLIENT_ID: 'i', CHZZK_CLIENT_SECRET: 's' } }),
        chzzk.BASE,
        chzzk.STATE_COOKIE,
      )),
      ...(await cookiesOf(
        (request) =>
          onSoop({ request, env: { ...env, SOOP_CLIENT_ID: 'i', SOOP_CLIENT_SECRET: 's' } }),
        soop.BASE,
        soop.STATE_COOKIE,
      )),
    ];
    expect(Object.fromEntries(set)).toEqual({
      tvt_chzzk_state: 600,
      tvt_chzzk: 30 * 24 * 3600,
      tvt_soop_state: 600,
      tvt_soop: 30 * 24 * 3600,
    });
  });

  it.each(PAGES)('%s names every chat cookie and no other', (rel) => {
    const named = [...read(rel).matchAll(/<code>(tvt_\w+)<\/code>/g)].map((m) => m[1]);
    expect(named.sort()).toEqual([...names].sort());
  });

  it.each(PAGES)('%s names every outside host of the studio CSP and the Functions', (rel) => {
    const csp =
      /\n\/studio\/\*\n[\s\S]*?Content-Security-Policy: (.*)/.exec(read('public/_headers'))?.[1] ??
      '';
    const hosts = [...csp.matchAll(/(?:https|wss):\/\/(?:\*\.)?([a-z0-9.-]+)/g)].map((m) => m[1]);
    expect(hosts).toContain('www.googleapis.com');
    const text = section(read(rel), 'chat');
    for (const host of [
      ...hosts,
      new URL(chzzk.CHZZK_API).hostname,
      new URL(soop.SOOP_API).hostname,
    ]) {
      expect(text, host).toContain(host);
    }
  });
});
