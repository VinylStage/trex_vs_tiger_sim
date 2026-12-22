import type { FunctionAnswer } from './chat-chzzk';
import type { Conn } from './chat-panel';

/*
 * Signing out of Chzzk and SOOP in the studio (#415, epic #397, ADR-0009).
 *
 * The sign-in is an HttpOnly cookie, so only the chat Function can delete it (`POST logout`) and
 * the page cannot see whether it exists. Pure of the DOM (tests/stream-chat-signout.test.ts);
 * src/stream/studio-chat.ts has the buttons.
 */

export interface SignOut {
  /** Registers a Function call whose answer may still renew the cookie. */
  track<T>(answer: Promise<T>): Promise<T>;
  /** Stops the chat and deletes the sign-in; false when the Function did not confirm it. */
  run(): Promise<boolean>;
}

export function createSignOut(o: {
  readonly stop: () => void;
  readonly logout: () => Promise<FunctionAnswer>;
}): SignOut {
  const inFlight = new Set<Promise<unknown>>();
  return {
    track(answer) {
      const done = (): void => void inFlight.delete(answer);
      inFlight.add(answer);
      answer.then(done, done);
      return answer;
    },
    async run() {
      o.stop();
      // An answer that renews the token sets the cookie again, so logout must come after it.
      await Promise.allSettled([...inFlight]);
      return (await o.logout()).ok;
    },
  };
}

/**
 * Whether to offer signing out. Offered whenever a cookie may exist, so also before the first
 * connection after a reload. The Function deletes the cookie itself when it answers `login`, and
 * without its settings (`not-configured`) it cannot sign anyone in or out.
 */
export function canSignOut(c: Conn, signedOut: boolean): boolean {
  if (c.kind === 'off') return !signedOut;
  return !(c.kind === 'problem' && (c.problem === 'login' || c.problem === 'not-configured'));
}
