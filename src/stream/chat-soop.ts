import type { ChatMessage } from './chat-tally';

/*
 * SOOP chat in the studio (#402, epic #397, ADR-0009).
 *
 * SOOP's chat speaks a binary protocol that only its Chat SDK documents, so the studio loads the
 * SDK script from SOOP (only after the streamer picks SOOP) instead of reimplementing it. The SDK
 * takes the streamer's access token, looks up the live broadcast's chat server
 * (`openapi.sooplive.com/broad/access/chatinfo`) and opens `wss://chat-….sooplive.com:<port>`.
 * The token comes from the chat Function (src/chat-server/soop-function.ts), which keeps the
 * refresh token to itself.
 *
 * The script is pinned with Subresource Integrity: it runs in our origin, so a changed file is
 * refused rather than run. When SOOP updates the SDK, loading fails with the `sdk` problem until
 * SOOP_SDK_INTEGRITY is updated (docs/DEPLOYMENT.md, "SOOP Chat SDK").
 *
 * One SDK instance connects once (a closed instance refuses `connect()`), so every attempt makes
 * a new one. Message parsing is pure; `createSoopChat` takes the loader, the Function call and the
 * timers as arguments (tests/stream-chat-soop.test.ts).
 */

export const SOOP_SDK_URL = 'https://static.sooplive.com/build/chat-sdk/sooplive-chat-sdk.js';
/** sha384 of the SDK as served on 2026-12-16 (last-modified 2026-11-03, 137,680 bytes). */
export const SOOP_SDK_INTEGRITY =
  'sha384-OUlyrJu25xc6mhxf7RZbUGySJaOCJdY3z7pLqyJ/gGEQ9Ss8B6Z1m7cdzKgndaaK';
/** The Trusted Types policy for the SDK's script URL (`trusted-types … soop-sdk` in _headers). */
export const SOOP_SDK_POLICY = 'soop-sdk';

const MAX_RETRY_MS = 60_000;
const FIRST_RETRY_MS = 2_000;

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

/** A `MESSAGE` action as a chat message, or null when a field is missing. */
export function chatMessageOf(message: unknown, receivedAt: number): ChatMessage | null {
  const m = rec(message);
  const userId = m?.['userId'];
  const text = m?.['message'];
  if (typeof userId !== 'string' || userId === '' || typeof text !== 'string') return null;
  const nickname = m?.['userNickname'];
  return {
    platform: 'soop',
    userId,
    name: typeof nickname === 'string' ? nickname : '',
    text,
    at: receivedAt,
  };
}

/** The SDK's error code: it emits an Error with `code`; its docs show `(code, message)`. */
export function errorCodeOf(arg: unknown): string {
  if (typeof arg === 'string') return arg;
  const code = rec(arg)?.['code'];
  return typeof code === 'string' ? code : '';
}

// ---------------------------------------------------------------- SDK

/** The part of the SDK instance the studio uses. */
export interface SoopSdk {
  handleMessageReceived(cb: (action: string, message: unknown) => void): void;
  handleChatClosed(cb: () => void): void;
  handleError(cb: (...args: unknown[]) => void): void;
  setAuth(accessToken: string): void;
  connect(): Promise<unknown>;
  disconnect(): void;
}

export type SoopSdkFactory = (clientId: string) => SoopSdk;

/** The subset of the Trusted Types API used here (not in TypeScript's DOM lib yet). */
interface TrustedTypesLike {
  createPolicy(
    name: string,
    rules: { createScriptURL(input: string): string },
  ): { createScriptURL(input: string): unknown };
}

export interface ScriptLike {
  src: unknown;
  integrity: string;
  crossOrigin: string | null;
  referrerPolicy: string;
  async: boolean;
  onload: (() => void) | null;
  onerror: (() => void) | null;
}

/** What `loadSoopSdk` needs from the page; `document` and `globalThis` in the studio. */
export interface SdkHost {
  createScript(): ScriptLike;
  append(script: ScriptLike): void;
  readonly trustedTypes?: TrustedTypesLike | undefined;
  /** `globalThis.SOOP?.ChatSDK` once the script ran. */
  sdkGlobal(): unknown;
}

let policy: { createScriptURL(input: string): unknown } | null = null;

/** The SDK's script URL, through the `soop-sdk` policy where Trusted Types are on. */
function trustedSdkUrl(tt: TrustedTypesLike | undefined): unknown {
  if (!tt) return SOOP_SDK_URL;
  policy ??= tt.createPolicy(SOOP_SDK_POLICY, {
    createScriptURL(input) {
      if (input !== SOOP_SDK_URL) throw new TypeError(`${SOOP_SDK_POLICY}: unexpected URL`);
      return input;
    },
  });
  return policy.createScriptURL(SOOP_SDK_URL);
}

let loading: Promise<SoopSdkFactory | null> | null = null;

function factoryOf(ctor: unknown): SoopSdkFactory | null {
  if (typeof ctor !== 'function') return null;
  const make = ctor as new (clientId: string) => SoopSdk;
  return (clientId) => new make(clientId);
}

/**
 * Loads the SDK once per page; null when the script fails to load (network, CSP or a changed file
 * that no longer matches SOOP_SDK_INTEGRITY). A failed load is not cached, so a later try reloads.
 */
export function loadSoopSdk(host: SdkHost): Promise<SoopSdkFactory | null> {
  const ready = factoryOf(host.sdkGlobal());
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<SoopSdkFactory | null>((resolve) => {
    const s = host.createScript();
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.integrity = SOOP_SDK_INTEGRITY;
    s.referrerPolicy = 'no-referrer';
    s.onload = () => resolve(factoryOf(host.sdkGlobal()));
    s.onerror = () => resolve(null);
    try {
      s.src = trustedSdkUrl(host.trustedTypes);
      host.append(s);
    } catch {
      resolve(null);
    }
  }).then((f) => {
    if (!f) loading = null;
    return f;
  });
  return loading;
}

/** For tests: forget the cached load and policy. */
export function resetSoopSdkForTests(): void {
  loading = null;
  policy = null;
}

// ---------------------------------------------------------------- client

/** What the token Function said, as the page sees it. */
export type TokenAnswer =
  | { ok: true; accessToken: string; clientId: string }
  | { ok: false; error: 'login' | 'quota' | 'not-configured' | 'network' | 'other' };

export type SoopProblem = 'login' | 'not-configured' | 'sdk';

export type SoopChatState =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'live' }
  /** `offline`: the streamer is not live on SOOP yet; the client keeps trying. */
  | { kind: 'retrying'; inMs: number; offline: boolean }
  | { kind: 'problem'; problem: SoopProblem };

export interface SoopChatOptions {
  readonly loadSdk: () => Promise<SoopSdkFactory | null>;
  readonly requestToken: () => Promise<TokenAnswer>;
  readonly onMessages: (messages: readonly ChatMessage[]) => void;
  readonly onState: (state: SoopChatState) => void;
  readonly now?: () => number;
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
}

export interface SoopChat {
  start(): void;
  stop(): void;
}

export function createSoopChat(o: SoopChatOptions): SoopChat {
  const now = o.now ?? (() => Date.now());
  const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = o.clearTimer ?? ((h: unknown) => clearTimeout(h as number));
  let running = false;
  let generation = 0;
  let sdk: SoopSdk | null = null;
  let retryTimer: unknown = null;
  let retryMs = FIRST_RETRY_MS;

  const closeSdk = (): void => {
    const s = sdk;
    sdk = null;
    if (!s) return;
    try {
      s.disconnect();
    } catch {
      // Never connected.
    }
  };

  const giveUp = (problem: SoopProblem): void => {
    running = false;
    generation += 1;
    if (retryTimer !== null) clearTimer(retryTimer);
    retryTimer = null;
    closeSdk();
    o.onState({ kind: 'problem', problem });
  };

  const retry = (gen: number, offline = false): void => {
    if (!running || gen !== generation) return;
    generation += 1;
    const next = generation;
    if (retryTimer !== null) clearTimer(retryTimer);
    closeSdk();
    const inMs = retryMs;
    retryMs = Math.min(MAX_RETRY_MS, retryMs * 2);
    o.onState({ kind: 'retrying', inMs, offline });
    retryTimer = setTimer(() => {
      retryTimer = null;
      void connect(next);
    }, inMs);
  };

  async function connect(gen: number): Promise<void> {
    if (!running || gen !== generation) return;
    const make = await o.loadSdk();
    if (!running || gen !== generation) return;
    if (!make) return giveUp('sdk');
    const token = await o.requestToken();
    if (!running || gen !== generation) return;
    if (!token.ok) {
      if (token.error === 'login' || token.error === 'not-configured') return giveUp(token.error);
      return retry(gen);
    }
    let s: SoopSdk;
    try {
      s = make(token.clientId);
      sdk = s;
      s.handleMessageReceived((action, message) => {
        if (sdk !== s || gen !== generation) return;
        if (action === 'MESSAGE') {
          const m = chatMessageOf(message, now());
          if (m) o.onMessages([m]);
        } else if (action === 'LOGIN' || action === 'JOIN') {
          retryMs = FIRST_RETRY_MS;
          o.onState({ kind: 'live' });
        }
      });
      s.handleChatClosed(() => {
        if (sdk === s) retry(gen);
      });
      s.handleError((...args) => {
        if (sdk === s) retry(gen, errorCodeOf(args[0]) === 'broadcast-not-started');
      });
      s.setAuth(token.accessToken);
    } catch {
      return giveUp('sdk');
    }
    try {
      await s.connect();
    } catch (e) {
      if (sdk === s) retry(gen, errorCodeOf(e) === 'broadcast-not-started');
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      generation += 1;
      retryMs = FIRST_RETRY_MS;
      o.onState({ kind: 'connecting' });
      void connect(generation);
    },
    stop() {
      running = false;
      generation += 1;
      if (retryTimer !== null) clearTimer(retryTimer);
      retryTimer = null;
      closeSdk();
      o.onState({ kind: 'idle' });
    },
  };
}

/** The token Function's answer, read from its JSON. */
export async function tokenAnswerOf(res: {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}): Promise<TokenAnswer> {
  let body: Record<string, unknown> | null;
  try {
    body = rec(await res.json());
  } catch {
    body = null;
  }
  if (res.ok) {
    const accessToken = body?.['accessToken'];
    const clientId = body?.['clientId'];
    if (typeof accessToken === 'string' && accessToken !== '' && typeof clientId === 'string') {
      return { ok: true, accessToken, clientId };
    }
    return { ok: false, error: 'other' };
  }
  const e = body?.['error'];
  if (e === 'login' || e === 'quota' || e === 'not-configured') return { ok: false, error: e };
  return { ok: false, error: res.status === 0 ? 'network' : 'other' };
}
