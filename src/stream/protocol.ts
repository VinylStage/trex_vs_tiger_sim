import { isBattleInput, parseCupState, type BattleInput, type CupState } from '../sim/cup/cup.ts';
import {
  isBatchCounts,
  isBattleResult,
  type BatchCounts,
  type CupBattleResult,
} from '../sim/cup/decide.ts';

/*
 * The streamer-mode channel between /studio/ and /overlay/ (#312, RENEWAL-1.0 §3.3 and §10.7).
 *
 * The studio holds the authoritative cup state and runs no simulation; the overlay is the only
 * document that computes. The studio sends the state and the streamer's inputs, the overlay sends
 * back battle results and live status. Traces never cross the channel.
 *
 * Every message carries the protocol version, the sender's role, the sender's session id (new on
 * every page load) and a sequence number. Messages arrive from any same-origin page, so each one
 * is validated as untrusted input; a gap in the sequence or a reloaded peer leads to a full resync
 * (the overlay says `hello`, the studio answers with a `session` snapshot).
 */

/** Name of the BroadcastChannel both surfaces open. */
export const STREAM_CHANNEL = 'tvt-stream';

/** Version of the message format; a peer on another version is ignored. */
export const PROTOCOL_VERSION = 1;

export type Role = 'studio' | 'overlay';

/** The overlay's beats of one battle (docs/CUP.md §12), plus `idle` between cups. */
export const BEATS = ['idle', 'intro', 'live', 'pause', 'result', 'recap', 'champion'] as const;
export type Beat = (typeof BEATS)[number];

/**
 * Studio commands for the battle on the overlay. `advance` ends the current beat now; `hold`
 * freezes its countdown and `release` resumes it; `card` plays an offered card on a side, `reroll`
 * draws the offer again (once per battle), `skip` goes on without a card; `pick` is the opinion
 * pick of a side (decider `pick`).
 */
export const COMMANDS = ['advance', 'hold', 'release', 'card', 'reroll', 'skip', 'pick'] as const;
export type Command = (typeof COMMANDS)[number];

/**
 * The overlay sends its last status again this often, so the studio can tell that it is still
 * there while nothing on screen changes (#314).
 */
export const HEARTBEAT_MS = 2000;

/** The studio reports the overlay as not answering after this long without a message (#314). */
export const LINK_TIMEOUT_MS = 5000;

/**
 * How live cards fare on the overlay's PC (src/ui/live-gates.ts `GateNote`): every effect number,
 * fewer what-if runs, no what-if numbers, pre-battle cards only, no cards.
 */
export const CHECK_NOTES = ['ok', 'reduced', 'noWhatIf', 'preBattle', 'noCards'] as const;
export type CheckNote = (typeof CHECK_NOTES)[number];

/** Reference battles of the session-start check, lightest first (src/stream/check-model.ts). */
export const CHECK_REFERENCES = 3;

/** Highest card code a command or an offer may carry, with room to spare. */
const MAX_CARD = 255;
/** Most cards in one offer. */
const MAX_OFFER = 3;

// ---------------------------------------------------------------- bodies

/**
 * Studio → overlay: the cup as recorded so far. The overlay plays the battle at
 * `state.log.length`; a battle it was playing under another state starts again from its intro.
 */
export interface SessionBody {
  readonly state: CupState;
}

/**
 * Studio → overlay: a command for the battle at `battleIndex` (ignored for any other battle).
 * `card` carries `card` and `side` (0, 1, or 2 for both); `pick` carries `side` (0 or 1).
 */
export interface CommandBody {
  readonly battleIndex: number;
  readonly cmd: Command;
  readonly card?: number;
  readonly side?: 0 | 1 | 2;
}

/** Overlay → studio: the overlay (re)loaded or missed messages, and asks for a snapshot. */
export type HelloBody = Record<string, never>;

/** Overlay → studio: a finished battle, for the studio to record and checkpoint. */
export interface ResultBody {
  readonly battleIndex: number;
  readonly input: BattleInput;
  readonly result: CupBattleResult;
  /** The pre-match batch, when the tiebreak needed it. */
  readonly batch?: BatchCounts;
}

/** Overlay → studio: what the broadcast shows now. */
export interface StatusBody {
  readonly battleIndex: number;
  readonly beat: Beat;
  readonly held: boolean;
  /** Time left in the beat, when it counts down. */
  readonly endsInMs?: number;
  /** Live chance of side A, side B and a draw, each in [0, 1]. */
  readonly chance?: readonly [number, number, number];
  /** The cards on offer during a card pause, and whether a reroll is left. */
  readonly offer?: { readonly cards: readonly number[]; readonly canReroll: boolean };
  /** The opinion pick made for this battle, if any. */
  readonly pick?: 0 | 1;
}

/** Studio → overlay: run the session-start check ("방송 전 점검", #315, RENEWAL-1.0 §10.7). */
export type CheckRequestBody = Record<string, never>;

/**
 * Overlay → studio: the session-start check. `running` while it measures; `busy` when a battle
 * is on screen, so it did not run; `failed` when a measurement failed; `done` with what it set.
 */
export type CheckBody =
  | { readonly phase: 'running' | 'busy' | 'failed' }
  | {
      readonly phase: 'done';
      /** Batch workers the overlay uses from now on, and the most it may use. */
      readonly workers: number;
      readonly maxWorkers: number;
      /** The measured OBS load factor `c_obs`. */
      readonly cObs: number;
      /** Live-battle simulation time of each reference battle, ms, lightest first. */
      readonly ms: readonly number[];
      /** How live cards fare in each reference battle, lightest first. */
      readonly notes: readonly CheckNote[];
    };

export type StudioMessage =
  | { readonly type: 'session'; readonly body: SessionBody }
  | { readonly type: 'command'; readonly body: CommandBody }
  | { readonly type: 'check'; readonly body: CheckRequestBody };

export type OverlayMessage =
  | { readonly type: 'hello'; readonly body: HelloBody }
  | { readonly type: 'result'; readonly body: ResultBody }
  | { readonly type: 'status'; readonly body: StatusBody }
  | { readonly type: 'check'; readonly body: CheckBody };

export type MessageOf<R extends Role> = R extends 'studio' ? StudioMessage : OverlayMessage;

export type Envelope<R extends Role = Role> = {
  readonly v: typeof PROTOCOL_VERSION;
  readonly from: R;
  readonly sid: string;
  readonly seq: number;
} & MessageOf<R>;

// ---------------------------------------------------------------- validation

const SID = /^[0-9a-z]{8,32}$/;
/** Highest battle index any bracket reaches, with room to spare. */
const MAX_BATTLE_INDEX = 1024;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isIndex = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_BATTLE_INDEX;
const isShare = (v: unknown): boolean =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);

function parseSession(b: Record<string, unknown>): SessionBody | null {
  let json: string;
  try {
    json = JSON.stringify(b['state']);
  } catch {
    return null;
  }
  if (typeof json !== 'string') return null;
  const state = parseCupState(json);
  return state ? { state } : null;
}

const isCard = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_CARD;

function parseCommand(b: Record<string, unknown>): CommandBody | null {
  const cmd = b['cmd'];
  const battleIndex = b['battleIndex'];
  const card = b['card'];
  const side = b['side'];
  if (!isIndex(battleIndex) || !oneOf(COMMANDS, cmd)) return null;
  if (cmd === 'card') {
    return isCard(card) && (side === 0 || side === 1 || side === 2)
      ? { battleIndex, cmd, card, side }
      : null;
  }
  if (card !== undefined) return null;
  if (cmd === 'pick') return side === 0 || side === 1 ? { battleIndex, cmd, side } : null;
  return side === undefined ? { battleIndex, cmd } : null;
}

function parseOffer(v: unknown): StatusBody['offer'] | null {
  if (!isObject(v) || typeof v['canReroll'] !== 'boolean') return null;
  const cards = v['cards'];
  if (!Array.isArray(cards) || cards.length > MAX_OFFER || !cards.every(isCard)) return null;
  return { cards: [...cards], canReroll: v['canReroll'] };
}

// The decider is not known here, so a pick is accepted either way; the overlay checks the input
// against its own state before it uses it.
const isAnyInput = (v: unknown): v is BattleInput =>
  isBattleInput(v, 'live') || isBattleInput(v, 'pick');

function parseStudio(type: unknown, b: Record<string, unknown>): StudioMessage | null {
  switch (type) {
    case 'session': {
      const body = parseSession(b);
      return body ? { type, body } : null;
    }
    case 'command': {
      const body = parseCommand(b);
      return body ? { type, body } : null;
    }
    case 'check':
      return Object.keys(b).length === 0 ? { type, body: {} } : null;
    default:
      return null;
  }
}

function parseOverlay(type: unknown, b: Record<string, unknown>): OverlayMessage | null {
  switch (type) {
    case 'hello':
      return Object.keys(b).length === 0 ? { type, body: {} } : null;
    case 'result': {
      const batch = b['batch'];
      if (!isIndex(b['battleIndex']) || !isAnyInput(b['input']) || !isBattleResult(b['result'])) {
        return null;
      }
      if (batch !== undefined && !isBatchCounts(batch)) return null;
      const body: ResultBody = {
        battleIndex: b['battleIndex'],
        input: b['input'],
        result: b['result'],
        ...(batch !== undefined ? { batch } : {}),
      };
      return { type, body };
    }
    case 'status': {
      const ends = b['endsInMs'];
      const chance = b['chance'];
      if (
        !isIndex(b['battleIndex']) ||
        !oneOf(BEATS, b['beat']) ||
        typeof b['held'] !== 'boolean'
      ) {
        return null;
      }
      if (ends !== undefined && !(typeof ends === 'number' && Number.isFinite(ends) && ends >= 0)) {
        return null;
      }
      if (chance !== undefined && !(Array.isArray(chance) && chance.length === 3)) return null;
      if (chance !== undefined && !(chance as unknown[]).every(isShare)) return null;
      const offer = b['offer'] === undefined ? undefined : parseOffer(b['offer']);
      const pick = b['pick'];
      if (offer === null) return null;
      if (pick !== undefined && pick !== 0 && pick !== 1) return null;
      const body: StatusBody = {
        battleIndex: b['battleIndex'],
        beat: b['beat'],
        held: b['held'],
        ...(ends !== undefined ? { endsInMs: ends } : {}),
        ...(chance !== undefined
          ? { chance: [chance[0], chance[1], chance[2]] as [number, number, number] }
          : {}),
        ...(offer !== undefined ? { offer } : {}),
        ...(pick !== undefined ? { pick } : {}),
      };
      return { type, body };
    }
    case 'check': {
      const body = parseCheck(b);
      return body ? { type, body } : null;
    }
    default:
      return null;
  }
}

/** Most batch workers a check may report (`streamPoolSize` allows 6). */
const MAX_WORKERS = 64;
/** Highest load factor or reference time a check may report. */
const MAX_CHECK_VALUE = 60_000;

const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_WORKERS;
const isMeasure = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_CHECK_VALUE;

function parseCheck(b: Record<string, unknown>): CheckBody | null {
  const phase = b['phase'];
  if (phase === 'running' || phase === 'busy' || phase === 'failed') {
    return Object.keys(b).length === 1 ? { phase } : null;
  }
  if (phase !== 'done') return null;
  const { workers, maxWorkers, cObs, ms, notes } = b;
  if (!isCount(workers) || !isCount(maxWorkers) || workers > maxWorkers) return null;
  if (!isMeasure(cObs) || cObs < 1) return null;
  if (!Array.isArray(ms) || ms.length !== CHECK_REFERENCES || !ms.every(isMeasure)) return null;
  if (!Array.isArray(notes) || notes.length !== CHECK_REFERENCES) return null;
  if (!notes.every((n) => oneOf(CHECK_NOTES, n))) return null;
  return {
    phase,
    workers,
    maxWorkers,
    cObs,
    ms: [...ms],
    notes: [...notes],
  };
}

/**
 * A message from `from`, or `null` if `raw` is not one: wrong version, role, session id or
 * sequence number, an unknown type, or a body that does not validate. The result holds only the
 * validated fields, never `raw` itself.
 */
export function parseEnvelope<R extends Role>(raw: unknown, from: R): Envelope<R> | null {
  if (!isObject(raw) || raw['v'] !== PROTOCOL_VERSION || raw['from'] !== from) return null;
  const sid = raw['sid'];
  const seq = raw['seq'];
  if (typeof sid !== 'string' || !SID.test(sid)) return null;
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1) return null;
  const body = raw['body'];
  if (!isObject(body)) return null;
  const msg = from === 'studio' ? parseStudio(raw['type'], body) : parseOverlay(raw['type'], body);
  if (!msg) return null;
  // the branch above matches `msg` to `from`, which TypeScript cannot follow through `R`
  return { v: PROTOCOL_VERSION, from, sid, seq, ...msg } as unknown as Envelope<R>;
}

// ---------------------------------------------------------------- sequencing

/** A new session id: 16 lowercase base-36 characters from `crypto.getRandomValues`. */
export function newSessionId(
  random: (a: Uint8Array<ArrayBuffer>) => Uint8Array = (a) => crypto.getRandomValues(a),
): string {
  const bytes = random(new Uint8Array(16));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

/** Numbers outgoing messages for one sender. */
export class Outbox<R extends Role> {
  private seq = 0;

  constructor(
    readonly from: R,
    readonly sid: string,
    private readonly post: (e: Envelope<R>) => void,
  ) {
    if (!SID.test(sid)) throw new Error(`invalid session id: ${sid}`);
  }

  send(msg: MessageOf<R>): Envelope<R> {
    this.seq += 1;
    const e = { v: PROTOCOL_VERSION, from: this.from, sid: this.sid, seq: this.seq, ...msg };
    this.post(e as Envelope<R>);
    return e as Envelope<R>;
  }
}

/**
 * What to do with an incoming message: `apply` it, `drop` it (a duplicate or an old message), or
 * `resync` (messages were missed, so ask for or send a full snapshot and ignore this one).
 */
export type Verdict = 'apply' | 'drop' | 'resync';

/**
 * Tracks the sequence of the one peer this page talks to. A new session id means the peer
 * reloaded: its first message is applied if it starts the sequence or is a snapshot.
 * `isSnapshot` names the message types that carry the full state (`session`, `hello`).
 */
export class Inbox {
  private sid: string | null = null;
  private last = 0;

  constructor(private readonly isSnapshot: (type: string) => boolean) {}

  accept(e: { readonly sid: string; readonly seq: number; readonly type: string }): Verdict {
    if (e.sid !== this.sid) {
      this.sid = e.sid;
      this.last = e.seq;
      return e.seq === 1 || this.isSnapshot(e.type) ? 'apply' : 'resync';
    }
    if (e.seq <= this.last) return 'drop';
    const gap = e.seq > this.last + 1;
    this.last = e.seq;
    return gap && !this.isSnapshot(e.type) ? 'resync' : 'apply';
  }

  /** The peer's session id, once a message has arrived. */
  get peer(): string | null {
    return this.sid;
  }
}

/** Message types that carry or request a full state. */
export const SNAPSHOT_TYPES: Readonly<Record<Role, readonly string[]>> = {
  studio: ['session'],
  overlay: ['hello'],
};

// ---------------------------------------------------------------- channel

export interface StreamLink<R extends Role> {
  send(msg: MessageOf<R>): void;
  close(): void;
}

/**
 * Opens the channel as `role`. `onMessage` gets each validated message from the other role with
 * the inbox's verdict; anything else on the channel is ignored. `channel` is injectable for tests.
 */
export function openStreamLink<R extends Role>(
  role: R,
  onMessage: (e: Envelope<Exclude<Role, R>>, verdict: Verdict) => void,
  opts: { channel?: BroadcastChannel; sid?: string } = {},
): StreamLink<R> {
  const peer = (role === 'studio' ? 'overlay' : 'studio') as Exclude<Role, R>;
  const channel = opts.channel ?? new BroadcastChannel(STREAM_CHANNEL);
  const inbox = new Inbox((t) => SNAPSHOT_TYPES[peer].includes(t));
  const outbox = new Outbox(role, opts.sid ?? newSessionId(), (e) => channel.postMessage(e));
  channel.onmessage = (ev: MessageEvent) => {
    const e = parseEnvelope(ev.data, peer);
    if (!e) return;
    const verdict = inbox.accept(e);
    if (verdict !== 'drop') onMessage(e, verdict);
  };
  return {
    send: (msg) => {
      outbox.send(msg);
    },
    close: () => {
      channel.onmessage = null;
      channel.close();
    },
  };
}
