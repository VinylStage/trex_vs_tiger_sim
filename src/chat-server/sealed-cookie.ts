/*
 * Encrypted cookies for the chat Functions (ADR-0009): a platform token lives only in the
 * streamer's own HttpOnly cookie, sealed with AES-256-GCM under `CHAT_COOKIE_KEY` (32 random bytes,
 * base64). The cookie name is the additional authenticated data, so a value sealed for one cookie
 * does not open as another. Runs on Cloudflare and in Node (Web Crypto), unit-tested in
 * tests/chat-server.test.ts.
 */

const IV_BYTES = 12;

function b64urlEncode(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64Decode(text: string): Uint8Array<ArrayBuffer> | null {
  const t = text.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t)) return null;
  try {
    const s = atob(t.padEnd(Math.ceil(t.length / 4) * 4, '='));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** The AES key from `CHAT_COOKIE_KEY`, or null when it is missing or not 32 bytes. */
export async function cookieKey(secret: string | undefined): Promise<CryptoKey | null> {
  if (!secret) return null;
  const raw = b64Decode(secret.trim());
  if (!raw || raw.length !== 32) return null;
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(key: CryptoKey, name: string, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) },
      key,
      data,
    ),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64urlEncode(out);
}

/** The sealed value, or null when it was tampered with, sealed under another key or name. */
export async function unseal(key: CryptoKey, name: string, sealed: string): Promise<unknown> {
  const bytes = b64Decode(sealed);
  if (!bytes || bytes.length <= IV_BYTES + 16) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: bytes.slice(0, IV_BYTES),
        additionalData: new TextEncoder().encode(name),
      },
      key,
      bytes.slice(IV_BYTES),
    );
    return JSON.parse(new TextDecoder().decode(plain)) as unknown;
  } catch {
    return null;
  }
}

/** A random URL-safe token (OAuth state). */
export function randomToken(bytes = 16): string {
  return b64urlEncode(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** The value of cookie `name` in a `Cookie` header, or null. */
export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export interface CookieOptions {
  readonly path: string;
  readonly maxAge: number;
  readonly sameSite: 'Strict' | 'Lax';
}

/** A `Set-Cookie` value; always HttpOnly and Secure. `maxAge` 0 deletes the cookie. */
export function setCookie(name: string, value: string, o: CookieOptions): string {
  return `${name}=${value}; Path=${o.path}; Max-Age=${o.maxAge}; HttpOnly; Secure; SameSite=${o.sameSite}`;
}

/** Constant-time comparison of two short strings (OAuth state). */
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
