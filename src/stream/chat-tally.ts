/*
 * Chat votes for streamer mode (#399, epic #397, ADR-0009): the platform-neutral chat message, the
 * vote parser and the round tally that counts one broadcast sent to several platforms at once.
 *
 * Pure: no network, timers or DOM, so it is unit-tested (tests/stream-chat-tally.test.ts). The
 * platform adapters (#400–#402) turn their messages into `ChatMessage`; the studio (#403) opens a
 * round, feeds messages in and reads the counts.
 *
 * Fairness rules:
 * - One vote per viewer per platform (`platform:userId`); a later vote replaces an earlier one
 *   while the round is open. The same person on two platforms has two unrelated ids and cannot be
 *   matched, so they count twice: the studio says so.
 * - Each platform reaches viewers with its own delay. A platform's window closes at
 *   `openedAt + windowMs + delay`, so a viewer who sees the prompt late still gets the full window.
 *   The round as a whole ends when the slowest connected platform closes.
 */

export const CHAT_PLATFORMS = ['chzzk', 'youtube', 'soop'] as const;
export type ChatPlatform = (typeof CHAT_PLATFORMS)[number];

/** A chat message from any platform. `at` is the platform's send time in ms (epoch). */
export interface ChatMessage {
  readonly platform: ChatPlatform;
  readonly userId: string;
  readonly name: string;
  readonly text: string;
  readonly at: number;
}

export type Side = 0 | 1;
export type SidePair = readonly [number, number];

/** Vote window bounds and the largest platform delay the studio accepts. */
export const MIN_WINDOW_MS = 5_000;
export const MAX_WINDOW_MS = 600_000;
export const MAX_DELAY_MS = 60_000;
/** Longest message the parser looks at; anything longer is chat, not a vote. */
const MAX_VOTE_TEXT = 40;

export function isChatPlatform(v: unknown): v is ChatPlatform {
  return typeof v === 'string' && (CHAT_PLATFORMS as readonly string[]).includes(v);
}

// ---------------------------------------------------------------- vote parsing

function fold(s: string): string {
  return s.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

/**
 * The side a chat message votes for, or null. A vote is the whole message: `1` or `2` (full-width
 * digits too, with an optional leading `!` or `#`), or exactly one side's name (case, width and
 * spaces ignored). "12", "1등" or a sentence that mentions a name is not a vote. Names are ignored
 * when both sides have the same name (a mirror match), where only the numbers can tell them apart.
 */
export function parseVote(text: string, names: readonly [string, string]): Side | null {
  if (text.length > MAX_VOTE_TEXT) return null;
  const t = fold(text).replace(/^[!#]/, '');
  if (t === '1') return 0;
  if (t === '2') return 1;
  const a = fold(names[0]);
  const b = fold(names[1]);
  if (a === b) return null;
  if (a !== '' && t === a) return 0;
  if (b !== '' && t === b) return 1;
  return null;
}

// ---------------------------------------------------------------- rounds

export interface RoundSpec {
  /** When the prompt went on the overlay (studio clock, ms epoch). */
  readonly openedAt: number;
  readonly windowMs: number;
  /** Measured or estimated stream delay per platform; platforms not listed take 0. */
  readonly delayMs: Readonly<Partial<Record<ChatPlatform, number>>>;
  /** The two sides' display names, for name votes. */
  readonly names: readonly [string, string];
}

interface Vote {
  readonly side: Side;
  readonly at: number;
}

export interface Round {
  readonly spec: RoundSpec;
  /** Key `platform:userId`. */
  readonly votes: ReadonlyMap<string, Vote>;
}

function clamp(v: number, lo: number, hi: number): number {
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
}

/** A new round. Window and delays are clamped to the studio's bounds. */
export function openRound(spec: RoundSpec): Round {
  const delayMs: Partial<Record<ChatPlatform, number>> = {};
  for (const p of CHAT_PLATFORMS) {
    const d = spec.delayMs[p];
    if (d !== undefined) delayMs[p] = clamp(d, 0, MAX_DELAY_MS);
  }
  return {
    spec: {
      openedAt: spec.openedAt,
      windowMs: clamp(spec.windowMs, MIN_WINDOW_MS, MAX_WINDOW_MS),
      delayMs,
      names: spec.names,
    },
    votes: new Map(),
  };
}

/** When `platform`'s window closes. */
export function platformClosesAt(spec: RoundSpec, platform: ChatPlatform): number {
  return spec.openedAt + spec.windowMs + (spec.delayMs[platform] ?? 0);
}

/** When the round ends: the latest close among the platforms in use (the window alone if none). */
export function roundEndsAt(spec: RoundSpec, platforms: readonly ChatPlatform[]): number {
  let end = spec.openedAt + spec.windowMs;
  for (const p of platforms) end = Math.max(end, platformClosesAt(spec, p));
  return end;
}

/**
 * The round with `msg` counted, or the same round when the message is not a vote, has no user id,
 * was sent before the round opened or after its platform's window closed.
 */
export function addMessage(round: Round, msg: ChatMessage): Round {
  if (!isChatPlatform(msg.platform) || msg.userId === '' || !Number.isFinite(msg.at)) return round;
  if (msg.at < round.spec.openedAt || msg.at > platformClosesAt(round.spec, msg.platform)) {
    return round;
  }
  const side = parseVote(msg.text, round.spec.names);
  if (side === null) return round;
  const key = `${msg.platform}:${msg.userId}`;
  const prev = round.votes.get(key);
  if (prev && (prev.at > msg.at || prev.side === side)) return round;
  const votes = new Map(round.votes);
  votes.set(key, { side, at: msg.at });
  return { spec: round.spec, votes };
}

export interface Tally {
  readonly total: SidePair;
  readonly byPlatform: Readonly<Record<ChatPlatform, SidePair>>;
  readonly voters: number;
}

export function tallyRound(round: Round): Tally {
  const counts: Record<ChatPlatform, [number, number]> = {
    chzzk: [0, 0],
    youtube: [0, 0],
    soop: [0, 0],
  };
  const total: [number, number] = [0, 0];
  for (const [key, vote] of round.votes) {
    const platform = key.slice(0, key.indexOf(':'));
    if (!isChatPlatform(platform)) continue;
    counts[platform][vote.side] += 1;
    total[vote.side] += 1;
  }
  return { total, byPlatform: counts, voters: total[0] + total[1] };
}

/**
 * The side the round picks: the one with more votes, or null on a tie or no votes (the streamer
 * decides then).
 */
export function roundWinner(tally: Tally): Side | null {
  const [a, b] = tally.total;
  if (a === b) return null;
  return a > b ? 0 : 1;
}
