import type { ChzzkChatState } from './chat-chzzk';
import type { SoopChatState } from './chat-soop';
import {
  CHAT_PLATFORMS,
  MAX_DELAY_MS,
  addMessage,
  openRound,
  roundEndsAt,
  roundWinner,
  tallyRound,
  type ChatMessage,
  type ChatPlatform,
  type Round,
  type Side,
  type SidePair,
  type Tally,
} from './chat-tally';
import type { YouTubeChatState } from './chat-youtube';
import type { VotesBody } from './protocol';

/*
 * The studio's chat panel without the DOM (#403, epic #397): one connection state for the three
 * adapters, the vote window, and what the panel and the overlay show. Pure, so it is unit-tested
 * (tests/stream-chat-panel.test.ts); src/stream/studio-chat.ts is the DOM.
 */

// ---------------------------------------------------------------- connections

/**
 * A platform's connection as the panel shows it. `standby`: YouTube is checked and polls only
 * while a vote is open (quota); `waiting`: SOOP is signed in but the broadcast has not started.
 */
export type Conn =
  | { readonly kind: 'off' | 'connecting' | 'live' | 'standby' | 'waiting' }
  | { readonly kind: 'retrying'; readonly inS: number }
  | { readonly kind: 'problem'; readonly problem: ConnProblem };

export type ConnProblem =
  | 'login'
  | 'scope'
  | 'quota'
  | 'not-configured'
  | 'revoked'
  | 'network'
  | 'sdk'
  | 'key'
  | 'ended'
  | 'not-live'
  | 'not-found';

const OFF: Conn = { kind: 'off' };

export function connOfChzzk(s: ChzzkChatState): Conn {
  switch (s.kind) {
    case 'idle':
      return OFF;
    case 'connecting':
    case 'live':
      return { kind: s.kind };
    case 'retrying':
      return { kind: 'retrying', inS: Math.ceil(s.inMs / 1000) };
    case 'problem':
      return { kind: 'problem', problem: s.problem };
  }
}

export function connOfSoop(s: SoopChatState): Conn {
  switch (s.kind) {
    case 'idle':
      return OFF;
    case 'connecting':
    case 'live':
      return { kind: s.kind };
    case 'retrying':
      return s.offline ? { kind: 'waiting' } : { kind: 'retrying', inS: Math.ceil(s.inMs / 1000) };
    case 'problem':
      return { kind: 'problem', problem: s.problem };
  }
}

/**
 * `polling`: a vote has YouTube running; `checked`: the key and the broadcast passed a first read,
 * so a stopped client waits for the next vote (standby) instead of reading as off.
 */
export function connOfYouTube(s: YouTubeChatState, polling: boolean, checked: boolean): Conn {
  switch (s.kind) {
    case 'idle':
      return checked ? { kind: 'standby' } : OFF;
    case 'connecting':
      return { kind: 'connecting' };
    case 'live':
      return { kind: polling ? 'live' : 'standby' };
    case 'problem':
      return { kind: 'problem', problem: s.problem };
  }
}

/** Platforms that can take votes now. */
export const votingPlatforms = (conns: Readonly<Record<ChatPlatform, Conn>>): ChatPlatform[] =>
  CHAT_PLATFORMS.filter((p) => {
    const k = conns[p].kind;
    return k === 'live' || k === 'standby' || k === 'waiting';
  });

/** A platform where signing in again is what fixes the problem. */
export const needsLogin = (c: Conn): boolean =>
  c.kind === 'problem' && (c.problem === 'login' || c.problem === 'revoked');

// ---------------------------------------------------------------- settings

export const VOTE_WINDOWS_S = [15, 30, 60, 120] as const;
export const DEFAULT_WINDOW_S = 30;

/** A delay typed in seconds, as milliseconds within the tally's bounds; anything else is 0. */
export function delayMsOf(input: string): number {
  const s = Number(input.trim().replace(',', '.'));
  if (!Number.isFinite(s) || s <= 0) return 0;
  return Math.min(MAX_DELAY_MS, Math.round(s * 1000));
}

/** YouTube keeps polling this long after the round ends, for votes sent just before it. */
export const YOUTUBE_GRACE_MS = 10_000;

// ---------------------------------------------------------------- votes

export interface Vote {
  readonly round: Round;
  readonly battleIndex: number;
  /** The sides' display names (team labels) for the panel and the overlay. */
  readonly labels: readonly [string, string];
  /** The platforms that were connected when the vote opened; only they count. */
  readonly platforms: readonly ChatPlatform[];
}

export interface VoteSpec {
  readonly now: number;
  readonly windowS: number;
  readonly delayMs: Readonly<Partial<Record<ChatPlatform, number>>>;
  /** What a viewer may type instead of 1 or 2 (species names). */
  readonly names: readonly [string, string];
  readonly labels: readonly [string, string];
  readonly battleIndex: number;
  readonly platforms: readonly ChatPlatform[];
}

export function startVote(o: VoteSpec): Vote {
  const delayMs: Partial<Record<ChatPlatform, number>> = {};
  for (const p of o.platforms) delayMs[p] = o.delayMs[p] ?? 0;
  return {
    round: openRound({ openedAt: o.now, windowMs: o.windowS * 1000, delayMs, names: o.names }),
    battleIndex: o.battleIndex,
    labels: o.labels,
    platforms: [...o.platforms],
  };
}

/** The vote with `messages` counted; messages from a platform outside the vote are ignored. */
export function feedVote(v: Vote, messages: readonly ChatMessage[]): Vote {
  let round = v.round;
  for (const m of messages) if (v.platforms.includes(m.platform)) round = addMessage(round, m);
  return round === v.round ? v : { ...v, round };
}

export const voteEndsAt = (v: Vote): number => roundEndsAt(v.round.spec, v.platforms);

/**
 * Whole percents of two counts that add up to 100 (the larger remainder takes the odd point; a
 * tie of remainders goes to side A), or null without votes. Counts are exact, so 0 % and 100 % are
 * real results, unlike the simulator's estimates (src/share/share-format.ts `pairPercents`).
 */
export function votePercents(a: number, b: number): [number, number] | null {
  const n = a + b;
  if (!(n > 0)) return null;
  const pa = Math.floor((a * 100) / n);
  const pb = Math.floor((b * 100) / n);
  if (pa + pb === 100) return [pa, pb];
  const ra = (a * 100) % n;
  const rb = (b * 100) % n;
  return ra >= rb ? [pa + 1, pb] : [pa, pb + 1];
}

export interface VoteView {
  readonly open: boolean;
  /** Whole seconds until the round ends, 0 once it has. */
  readonly secondsLeft: number;
  readonly tally: Tally;
  readonly percents: [number, number] | null;
  /** The side with more votes once the round has ended; null while open, on a tie or no votes. */
  readonly winner: Side | null;
}

export function viewVote(v: Vote, now: number): VoteView {
  const left = voteEndsAt(v) - now;
  const tally = tallyRound(v.round);
  const open = left > 0;
  return {
    open,
    secondsLeft: open ? Math.ceil(left / 1000) : 0,
    tally,
    percents: votePercents(tally.total[0], tally.total[1]),
    winner: open ? null : roundWinner(tally),
  };
}

/** What the overlay gets: the sides' names and counts, never a viewer's name or message. */
export function votesBody(v: Vote, now: number): VotesBody {
  const view = viewVote(v, now);
  const counts: SidePair = [view.tally.total[0], view.tally.total[1]];
  const base = { battleIndex: v.battleIndex, names: v.labels, counts };
  return view.open
    ? { ...base, open: true, endsInMs: voteEndsAt(v) - now }
    : { ...base, open: false };
}

/**
 * Whether the vote's winner can be sent as the battle's pick: a pick cup, the vote's battle still
 * waiting at its intro, the round over and one side ahead.
 */
export function canLockPick(
  v: Vote | null,
  now: number,
  o: { decider: string; battleIndex: number | null; beat: string | null },
): Side | null {
  if (!v || o.decider !== 'pick' || o.beat !== 'intro' || o.battleIndex !== v.battleIndex) {
    return null;
  }
  return viewVote(v, now).winner;
}
