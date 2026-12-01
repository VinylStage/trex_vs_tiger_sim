import { bracketMatches } from '../sim/cup/bracket.ts';
import {
  cupInputs,
  cupWinners,
  isBattleInput,
  isCupSpec,
  type BattleInput,
  type CupSpec,
  type CupState,
} from '../sim/cup/cup.ts';
import { FREE_MODEL_VERSION } from '../sim/free/version.ts';
import { MAX_SHARE_LENGTH, base64UrlDecode, base64UrlEncode } from '../ui/share.ts';

/*
 * The full cup link (#277; RENEWAL-1.0 §10.3, docs/SHARING.md#cup-links): one payload that
 * reproduces every battle of a cup from its spec and the streamer's inputs, with the winners only
 * as a checksum.
 *
 *   {"v":3,"m":"cup","cv":1,"mv":5,"f":"std16","d":"live","e":[["trex",1],…],"seed":123,
 *    "x":[[0,[[812,8,0]],[0]],[1,[],[]],…],"w":[0,3,…,null]}
 *
 * `cv` is the cup rules version: the rules a cup link replays under beyond the engine (`mv`) and
 * the entries (`e`): the bracket shape of each format, the seeds (`CUP_BATCH_RUNS`, the match
 * seed, the live run, the coin salt), the tiebreak and the event-match offer. A change to any of
 * them bumps `CUP_RULES_VERSION`; a link of a higher `cv` (or `mv`) than this build runs is
 * refused with its own error, never replayed under the wrong rules.
 */

/** The `v` of the §10.3 payloads. */
export const CUP_PAYLOAD_VERSION = 3;
/** Cup rules this build replays: 1 is the rules of #266, #272 and #275. */
export const CUP_RULES_VERSION = 1;
/** The page fragment key (`/play/#cup=<payload>`) and the result page query key (`/r/?c=`). */
export const CUP_FRAGMENT_KEY = 'cup';
export const CUP_QUERY_KEY = 'c';

/** One `x` entry: battle index, intervention log, reroll counts, count override, pick. */
type XEntry =
  | [number, BattleInput['iv'], BattleInput['rr']]
  | [number, BattleInput['iv'], BattleInput['rr'], readonly [0 | 1, number] | null]
  | [number, BattleInput['iv'], BattleInput['rr'], readonly [0 | 1, number] | null, 0 | 1];

export interface CupPayload {
  readonly spec: CupSpec;
  readonly inputs: readonly BattleInput[];
  /** Winner checksum: the winning entry of every match, `null` while undecided. */
  readonly w: readonly (number | null)[];
}

export type CupLinkError =
  'length' | 'alphabet' | 'json' | 'shape' | 'newer' | 'spec' | 'inputs' | 'winners';

export type CupDecoded = { ok: true; payload: CupPayload } | { ok: false; error: CupLinkError };

const xEntry = (k: number, i: BattleInput): XEntry => {
  const iv = i.iv.map((t) => [t[0], t[1], t[2]] as const);
  const rr = [...i.rr];
  if (i.pick !== undefined) return [k, iv, rr, i.cnt ?? null, i.pick];
  if (i.cnt) return [k, iv, rr, i.cnt];
  return [k, iv, rr];
};

/** The payload object of a cup state. */
export function cupPayloadObject(state: CupState): Record<string, unknown> {
  const { spec } = state;
  return {
    v: CUP_PAYLOAD_VERSION,
    m: 'cup',
    cv: CUP_RULES_VERSION,
    mv: spec.mv,
    f: spec.format,
    d: spec.decider,
    e: spec.entries.map((e) => [e.sp, e.n]),
    seed: spec.seed,
    x: cupInputs(state).map((input, k) => xEntry(k, input)),
    w: cupWinners(state),
  };
}

/** The base64url payload of a cup state. */
export const encodeCup = (state: CupState): string =>
  base64UrlEncode(JSON.stringify(cupPayloadObject(state)));

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

function inputOf(raw: unknown, k: number, spec: CupSpec): BattleInput | null {
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > 5 || raw[0] !== k) return null;
  const [, iv, rr, cnt, pick] = raw as unknown[];
  const input: Record<string, unknown> = { iv, rr };
  if (cnt !== undefined && cnt !== null) input['cnt'] = cnt;
  if (raw.length === 5) input['pick'] = pick;
  return isBattleInput(input, spec.decider) ? input : null;
}

/**
 * The winners a checksum can hold: each one an entrant of its match as the earlier winners
 * place them, or null, and no decided match after an undecided one (play order).
 */
export function winnersConsistent(spec: CupSpec, w: readonly unknown[]): boolean {
  const slots = bracketMatches(spec.format);
  if (w.length !== slots.length) return false;
  const won: (number | null)[] = [];
  let open = false;
  for (const m of slots) {
    const entrant = (i: 0 | 1): number | null => {
      const f = m.feeds[i];
      return f.kind === 'entry' ? f.entry : (won[f.match] ?? null);
    };
    const x = w[m.matchIndex];
    const a = entrant(0);
    const b = entrant(1);
    if (x === null) {
      open = true;
      won.push(null);
      continue;
    }
    // Matches are played in order: nothing is decided after an undecided match.
    if (open || a === null || b === null || !isInt(x) || (x !== a && x !== b)) return false;
    won.push(x);
  }
  return true;
}

/** Reads a payload object (already parsed JSON). */
export function cupPayloadFrom(raw: unknown): CupDecoded {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'shape' };
  }
  const o = raw as Record<string, unknown>;
  if (o['v'] !== CUP_PAYLOAD_VERSION || o['m'] !== 'cup') return { ok: false, error: 'shape' };
  const cv = o['cv'];
  const mv = o['mv'];
  if (!isInt(cv) || cv < 1 || !isInt(mv) || mv < 1) return { ok: false, error: 'shape' };
  if (cv > CUP_RULES_VERSION || mv > FREE_MODEL_VERSION) return { ok: false, error: 'newer' };
  const e = o['e'];
  const spec = {
    format: o['f'],
    decider: o['d'],
    entries: Array.isArray(e)
      ? e.map((x: unknown) => (Array.isArray(x) ? { sp: x[0] as unknown, n: x[1] as unknown } : x))
      : e,
    seed: o['seed'],
    mv,
  };
  if (!isCupSpec(spec)) return { ok: false, error: 'spec' };
  const x = o['x'];
  if (!Array.isArray(x) || x.length > bracketMatches(spec.format).length * 3) {
    return { ok: false, error: 'inputs' };
  }
  const inputs: BattleInput[] = [];
  for (let k = 0; k < x.length; k++) {
    const input = inputOf(x[k], k, spec);
    if (!input) return { ok: false, error: 'inputs' };
    inputs.push(input);
  }
  const w = o['w'];
  if (!Array.isArray(w) || !winnersConsistent(spec, w)) return { ok: false, error: 'winners' };
  return { ok: true, payload: { spec, inputs, w: w as (number | null)[] } };
}

/** Decodes a base64url payload (the `#cup=` value or the `?c=` value). */
export function decodeCup(text: string): CupDecoded {
  if (text.length === 0 || text.length > MAX_SHARE_LENGTH) return { ok: false, error: 'length' };
  let json: string;
  try {
    json = base64UrlDecode(text);
  } catch {
    return { ok: false, error: 'alphabet' };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'json' };
  }
  return cupPayloadFrom(raw);
}

/** The `c` value of a result page query, or null. */
export function cupFromQuery(search: string): string | null {
  return new URLSearchParams(search).get(CUP_QUERY_KEY);
}

/** Whether a replayed cup's winners equal the link's checksum. */
export const sameWinners = (state: CupState, w: readonly (number | null)[]): boolean =>
  JSON.stringify(cupWinners(state)) === JSON.stringify(w);
