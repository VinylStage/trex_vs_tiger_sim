import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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
