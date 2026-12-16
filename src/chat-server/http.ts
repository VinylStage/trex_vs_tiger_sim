/*
 * Response helpers shared by the chat Functions (ADR-0009): JSON answers that no cache keeps and
 * no crawler indexes, redirects that set cookies, and the studio page a callback returns to.
 */

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
} as const;

export function json(status: number, body: unknown, cookies: readonly string[] = []): Response {
  const headers = new Headers(JSON_HEADERS);
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(body), { status, headers });
}

export function redirect(location: string, cookies: readonly string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

export const studioPath = (lang: string): string => (lang === 'en' ? '/en/studio/' : '/studio/');
