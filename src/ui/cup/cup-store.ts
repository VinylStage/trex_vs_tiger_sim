import { parseCupState, serializeCup, type CupState } from '../../sim/cup/cup';

/*
 * The cup checkpoint (#279; RENEWAL-1.0 §11 M5: "localStorage with try/catch"). After every
 * played battle the cup runner stores the cup state (the model's `CupState`: the spec and the log
 * of played battles, docs/CUP.md §6) under one key, so a reload offers to resume at the next
 * battle. A checkpoint is never half-loaded: `readCheckpoint` re-validates it with
 * `parseCupState`, which replays every record through `recordBattle`, and anything that does not
 * validate is reported as unreadable, for the page to offer a restart.
 */

/** The localStorage key (listed on the privacy pages, tests/pages.test.ts). */
export const CUP_STORE_KEY = 'trexsim.cup';
/** Version of the stored envelope; a different one is unreadable, never migrated in place. */
export const CUP_STORE_VERSION = 1;

/** The part of `Storage` the checkpoint uses, so tests can pass a fake. */
export type CupStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type Checkpoint =
  | { kind: 'none' }
  | { kind: 'ok'; state: CupState }
  /** Stored but unreadable: corrupt JSON, another envelope or state version, a failed replay. */
  | { kind: 'unreadable' };

/** The stored text of a state: `{"v":1,"state":{…}}`. */
export const checkpointText = (state: CupState): string =>
  `{"v":${CUP_STORE_VERSION},"state":${serializeCup(state)}}`;

/** Store a state; false when storage is missing, blocked or full. */
export function writeCheckpoint(storage: CupStorage | null, state: CupState): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CUP_STORE_KEY, checkpointText(state));
    return true;
  } catch {
    return false;
  }
}

/** Parse a stored text. */
export function parseCheckpoint(text: string | null): Checkpoint {
  if (text === null) return { kind: 'none' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'unreadable' };
  }
  if (typeof raw !== 'object' || raw === null) return { kind: 'unreadable' };
  const o = raw as Record<string, unknown>;
  if (o['v'] !== CUP_STORE_VERSION) return { kind: 'unreadable' };
  const state = parseCupState(JSON.stringify(o['state'] ?? null));
  return state ? { kind: 'ok', state } : { kind: 'unreadable' };
}

/** Read the checkpoint; blocked storage reads as none. */
export function readCheckpoint(storage: CupStorage | null): Checkpoint {
  if (!storage) return { kind: 'none' };
  let text: string | null;
  try {
    text = storage.getItem(CUP_STORE_KEY);
  } catch {
    return { kind: 'none' };
  }
  return parseCheckpoint(text);
}

/** Remove the checkpoint; never throws. */
export function clearCheckpoint(storage: CupStorage | null): void {
  try {
    storage?.removeItem(CUP_STORE_KEY);
  } catch {
    // Blocked storage: nothing stored.
  }
}
