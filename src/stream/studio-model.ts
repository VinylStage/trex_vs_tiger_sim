import { parseCupState, recordBattle, serializeCup, viewCup, type CupState } from '../sim/cup/cup';
import { CARD_IDS, cardDef, type CardId } from '../sim/free/cards';
import { STREAM_STORE_KEY } from '../ui/cup/cup-key';
import type { CupStorage } from '../ui/cup/cup-store';
import { BEATS, COMMANDS, LINK_TIMEOUT_MS, type Beat, type Command } from './protocol';
import type { CheckNote, ResultBody, StatusBody } from './protocol';

/*
 * The studio's state, without the DOM (#314, RENEWAL-1.0 §3.3 and §4.7 "Clips and VODs"): recording
 * the overlay's results into the authoritative cup state, the session log, the stored session and
 * the link state. Pure, so it is unit-tested (tests/stream-studio.test.ts); src/stream/studio.ts
 * is the page.
 */

export { STREAM_STORE_KEY };

// ---------------------------------------------------------------- link

/**
 * `waiting`: no message from an overlay yet; `ok`: one arrived within `LINK_TIMEOUT_MS`;
 * `lost`: an overlay answered before and has gone quiet.
 */
export type LinkState = 'waiting' | 'ok' | 'lost';

export function linkState(lastSeen: number | null, now: number): LinkState {
  if (lastSeen === null) return 'waiting';
  return now - lastSeen < LINK_TIMEOUT_MS ? 'ok' : 'lost';
}

// ---------------------------------------------------------------- session-start check

/** The studio gives up on a check the overlay has not answered after this long (#315). */
export const CHECK_TIMEOUT_MS = 60_000;

/**
 * The check's verdict for the streamer (#315): `all` when every reference battle keeps its effect
 * numbers (`ok` or `reduced`), `most` when the light and typical ones do, `some` when only the
 * light one does, `none` otherwise. `big` is how the heaviest reference fares when it is cut back
 * further, for the second sentence.
 */
export function checkVerdict(notes: readonly CheckNote[]): {
  level: 'all' | 'most' | 'some' | 'none';
  big: Exclude<CheckNote, 'ok' | 'reduced'> | null;
} {
  const full = (n: CheckNote | undefined): n is 'ok' | 'reduced' => n === 'ok' || n === 'reduced';
  const level = notes.every(full)
    ? 'all'
    : full(notes[0]) && full(notes[1])
      ? 'most'
      : full(notes[0])
        ? 'some'
        : 'none';
  const last = notes[notes.length - 1];
  if (last === undefined || full(last)) return { level, big: null };
  return { level, big: last };
}

// ---------------------------------------------------------------- results

/**
 * What a result from the overlay does to the state. `recorded`: it was the next battle and the
 * cup model accepted it. `old`: a battle already recorded (nothing to do). `resend`: a battle
 * ahead of the state, or one the model rejects: the overlay plays another state than the
 * studio's, so the studio sends its session again and the overlay restarts that battle.
 */
export type ResultVerdict =
  { kind: 'recorded'; state: CupState } | { kind: 'old' } | { kind: 'resend' };

export function applyResult(state: CupState, body: ResultBody): ResultVerdict {
  if (body.battleIndex < state.log.length) return { kind: 'old' };
  if (body.battleIndex > state.log.length) return { kind: 'resend' };
  try {
    return { kind: 'recorded', state: recordBattle(state, body.input, body.result, body.batch) };
  } catch {
    return { kind: 'resend' };
  }
}

/** The entry that won the battle at `battleIndex`, and the champion once the cup is over. */
export function battleOutcome(
  state: CupState,
  battleIndex: number,
): { winner: number | null; champion: number | null } {
  const view = viewCup(state);
  for (const m of view.matches) {
    const g = m.games.find((x) => x.battleIndex === battleIndex);
    if (g) return { winner: m.entrants[g.winner] ?? null, champion: view.champion };
  }
  return { winner: null, champion: view.champion };
}

/**
 * The match and teams of the battle at `battleIndex`: the next battle, or one already recorded
 * (the overlay still shows its result or recap). Null for any other index.
 */
export function battleTeams(
  state: CupState,
  battleIndex: number,
): { matchIndex: number; entrants: readonly [number, number] } | null {
  const view = viewCup(state);
  if (view.next && view.next.battleIndex === battleIndex) {
    return { matchIndex: view.next.matchIndex, entrants: view.next.entrants };
  }
  for (const m of view.matches) {
    const [a, b] = m.entrants;
    if (a !== null && b !== null && m.games.some((g) => g.battleIndex === battleIndex)) {
      return { matchIndex: m.matchIndex, entrants: [a, b] };
    }
  }
  return null;
}

// ---------------------------------------------------------------- cards

/**
 * The sides an offered card can be played on, as the overlay's card buttons offer them
 * (`choicesOf` in src/ui/cards-ui.ts): both (2) for a card on both sides, else each side.
 */
export function cardSides(mv: number, card: number): (0 | 1 | 2)[] {
  const def = cardDef(mv, card);
  if (!def) return [];
  return def.target === 'both' ? [2] : [0, 1];
}

/** A card's id, for its `card.<id>.name` message. */
export const cardId = (card: number): CardId | null => CARD_IDS[card] ?? null;

/** True when a status shows another beat or battle than the one before (a log line). */
export const beatChanged = (prev: StatusBody | null, next: StatusBody): boolean =>
  prev === null || prev.beat !== next.beat || prev.battleIndex !== next.battleIndex;

// ---------------------------------------------------------------- session log

/**
 * One line of the session log, with its wall-clock time (ms since the epoch). The log records
 * beat starts (G1 computes the longest static stretch and the battle share from them), the
 * streamer's commands, results, the champion and the overlay link going up or down.
 */
export type LogEntry =
  | { readonly t: number; readonly k: 'start'; readonly battle: number }
  | { readonly t: number; readonly k: 'beat'; readonly battle: number; readonly beat: Beat }
  | {
      readonly t: number;
      readonly k: 'cmd';
      readonly battle: number;
      readonly cmd: Command;
      readonly card?: number;
      readonly side?: 0 | 1 | 2;
    }
  | { readonly t: number; readonly k: 'result'; readonly battle: number; readonly winner: number }
  | { readonly t: number; readonly k: 'champion'; readonly entry: number }
  | { readonly t: number; readonly k: 'link'; readonly on: boolean };

/** Most lines kept; the oldest go first. A Standard 16 cup writes a few hundred. */
export const MAX_LOG = 2000;

export const appendLog = (log: readonly LogEntry[], e: LogEntry): LogEntry[] =>
  [...log, e].slice(-MAX_LOG);

const isInt = (v: unknown, max = 2 ** 53): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);

export function isLogEntry(v: unknown): v is LogEntry {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  if (!isInt(o['t'])) return false;
  switch (o['k']) {
    case 'start':
      return isInt(o['battle'], 1024);
    case 'beat':
      return isInt(o['battle'], 1024) && oneOf(BEATS, o['beat']);
    case 'cmd':
      return (
        isInt(o['battle'], 1024) &&
        oneOf(COMMANDS, o['cmd']) &&
        (o['card'] === undefined || isInt(o['card'], 255)) &&
        (o['side'] === undefined || o['side'] === 0 || o['side'] === 1 || o['side'] === 2)
      );
    case 'result':
      return isInt(o['battle'], 1024) && isInt(o['winner'], 64);
    case 'champion':
      return isInt(o['entry'], 64);
    case 'link':
      return typeof o['on'] === 'boolean';
    default:
      return false;
  }
}

/** Local wall-clock time of a log line, `HH:MM:SS`. */
export function clockText(t: number): string {
  const d = new Date(t);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// ---------------------------------------------------------------- stored session

/** Version of the stored envelope; a different one is unreadable, never migrated in place. */
export const STUDIO_STORE_VERSION = 1;

export interface StudioSession {
  readonly state: CupState;
  readonly log: readonly LogEntry[];
}

export type StoredSession =
  { kind: 'none' } | { kind: 'ok'; session: StudioSession } | { kind: 'unreadable' };

export const sessionText = (s: StudioSession): string =>
  `{"v":${STUDIO_STORE_VERSION},"state":${serializeCup(s.state)},"log":${JSON.stringify(s.log)}}`;

/**
 * Parse a stored session. The cup state is re-validated by replaying it (`parseCupState`); a log
 * line that does not validate is dropped rather than losing the cup.
 */
export function parseSession(text: string | null): StoredSession {
  if (text === null) return { kind: 'none' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'unreadable' };
  }
  if (typeof raw !== 'object' || raw === null) return { kind: 'unreadable' };
  const o = raw as Record<string, unknown>;
  if (o['v'] !== STUDIO_STORE_VERSION) return { kind: 'unreadable' };
  const state = parseCupState(JSON.stringify(o['state'] ?? null));
  if (!state) return { kind: 'unreadable' };
  const log = Array.isArray(o['log']) ? o['log'].filter(isLogEntry).slice(-MAX_LOG) : [];
  return { kind: 'ok', session: { state, log } };
}

/** Store a session; false when storage is missing, blocked or full. */
export function writeSession(storage: CupStorage | null, s: StudioSession): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STREAM_STORE_KEY, sessionText(s));
    return true;
  } catch {
    return false;
  }
}

/** Read the stored session; blocked storage reads as none. */
export function readSession(storage: CupStorage | null): StoredSession {
  if (!storage) return { kind: 'none' };
  try {
    return parseSession(storage.getItem(STREAM_STORE_KEY));
  } catch {
    return { kind: 'none' };
  }
}

/** Remove the stored session; never throws. */
export function clearSession(storage: CupStorage | null): void {
  try {
    storage?.removeItem(STREAM_STORE_KEY);
  } catch {
    // Blocked storage: nothing stored.
  }
}

// ---------------------------------------------------------------- countdown

/**
 * Seconds left in the overlay's beat, counted on from the status that carried them: `endsInMs`
 * as of `receivedAt`, frozen while held. Null when the beat has no countdown.
 */
export function secondsLeft(
  status: StatusBody | null,
  receivedAt: number,
  now: number,
): number | null {
  if (!status || status.endsInMs === undefined) return null;
  const left = status.held ? status.endsInMs : status.endsInMs - (now - receivedAt);
  return Math.max(0, Math.ceil(left / 1000));
}
