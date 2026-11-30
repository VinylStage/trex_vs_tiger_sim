import { FREE_LIMITS } from '../free/config.ts';
import { MAX_INTERVENTIONS } from '../free/interventions.ts';
import { isFreeSpecies, type FreeSpeciesId } from '../free/species.ts';
import { FREE_MODEL_VERSION, isFreeModelVersion } from '../free/version.ts';
import { BRACKETS, bracketMatches, isCupFormat, winsNeeded, type CupFormat } from './bracket.ts';
import {
  decideBattle,
  isBatchCounts,
  isBattleResult,
  isCupDecider,
  needsBatch,
  type BatchCounts,
  type CupBattleResult,
  type CupDecider,
  type DecidedBy,
} from './decide.ts';
import { CUP_BATCH_RUNS, liveRunIndex, matchSeed } from './seeds.ts';

/**
 * The Animal Cup model (RENEWAL-1.0 §4.2, §10.3; owner decisions R7, R31). Pure and DOM-free.
 *
 * A cup is its spec (format, decider, entries, seed, model version) plus a log of played battles.
 * Each log record holds the streamer's inputs for that battle and what the battle runner reported;
 * everything else (pairings, series scores, winners, the champion, the next battle) is derived
 * from the two by `viewCup`. The state is plain JSON, so a later item can checkpoint and resume it.
 *
 * Reproduction contract: the same spec and the same inputs, run by a deterministic runner, give
 * the same log and the same winners (`replayCup`). Inputs are what the §10.3 payload's `x` carries.
 */

/** Version of the serialised state (`CupState.v`). */
export const CUP_STATE_VERSION = 1;

/** One entrant: a species and a count (`e:[[sp, n], …]` of §10.3). */
export interface CupEntry {
  readonly sp: FreeSpeciesId;
  readonly n: number;
}

export interface CupSpec {
  readonly format: CupFormat;
  readonly decider: CupDecider;
  /** Entrants in bracket order; as many as the format has. */
  readonly entries: readonly CupEntry[];
  /** Cup seed, a 32-bit unsigned integer. */
  readonly seed: number;
  /** Free model version every battle of the cup runs under. */
  readonly mv: number;
}

/** One card of a battle's intervention log, `[tick, card, side]` as in the v3 `live.iv` field. */
export type IvTuple = readonly [tick: number, card: number, side: number];

/**
 * The streamer's inputs for one battle (one `x` entry of §10.3, without the battle index, which
 * is the entry's position).
 */
export interface BattleInput {
  /** Intervention log; the engine sanitizes it against the battle's config. */
  readonly iv: readonly IvTuple[];
  /** Reroll count per card pause; reproduces the offered cards. */
  readonly rr: readonly number[];
  /** Chat-picked count override: `[side, count]` replaces that side's count for this battle. */
  readonly cnt?: readonly [side: 0 | 1, count: number];
  /** Opinion pick: the side the streamer or chat picked. Required in the pick format only. */
  readonly pick?: 0 | 1;
}

export const NO_INPUT: BattleInput = { iv: [], rr: [] };

/** One played battle: its inputs, the runner's result and, if the tiebreak needed it, the batch. */
export interface CupRecord {
  readonly input: BattleInput;
  readonly result: CupBattleResult;
  readonly batch?: BatchCounts;
}

export interface CupState {
  readonly v: typeof CUP_STATE_VERSION;
  readonly spec: CupSpec;
  readonly log: readonly CupRecord[];
}

/** The battle to play next: everything a runner needs except the streamer's inputs. */
export interface CupBattleSlot {
  readonly battleIndex: number;
  readonly matchIndex: number;
  readonly round: number;
  /** Game within the match's series, from 0. */
  readonly game: number;
  /** Entry indices of side A and side B. */
  readonly entrants: readonly [number, number];
  readonly sides: readonly [CupEntry, CupEntry];
  readonly mv: number;
  /** Match seed: the battle config's `seed`. */
  readonly seed: number;
  /** Runs of the match config (the pre-match batch). */
  readonly runs: number;
  /** Run index of the live battle within that config. */
  readonly run: number;
}

/** A slot with the streamer's inputs applied (`cnt` already folded into `sides`). */
export interface CupBattleRequest extends CupBattleSlot {
  readonly iv: readonly IvTuple[];
}

/**
 * The battle runner: the model's only way to run a battle. Tests pass a stub; the real one is
 * `freeCupRunner` (`./free-runner.ts`). Both must be deterministic in their arguments.
 */
export interface CupRunner {
  battle(req: CupBattleRequest): CupBattleResult;
  /** The pre-match batch of the slot's config; called only when the tiebreak needs it. */
  batch(slot: CupBattleSlot): BatchCounts;
}

export interface GameView {
  readonly battleIndex: number;
  readonly game: number;
  readonly result: CupBattleResult;
  /** Side the battle itself was decided for (with the tiebreak). */
  readonly battleWinner: 0 | 1;
  readonly battleBy: DecidedBy;
  /** Side that won the game: the battle's, or the pick in the pick format. */
  readonly winner: 0 | 1;
  readonly by: DecidedBy;
}

export interface MatchView {
  readonly matchIndex: number;
  readonly round: number;
  readonly slot: number;
  /** Games this match plays to: the round's `bestOf`, or 1 in the pick format. */
  readonly bestOf: number;
  /** Entry indices, `null` while a feeding match is undecided. */
  readonly entrants: readonly [number | null, number | null];
  readonly games: readonly GameView[];
  readonly wins: readonly [number, number];
  /** Winning entry index, or `null` while undecided. */
  readonly winner: number | null;
}

export interface CupView {
  readonly matches: readonly MatchView[];
  /** The next battle, or `null` when the cup is over. */
  readonly next: CupBattleSlot | null;
  /** Winning entry index, or `null` while the cup runs. */
  readonly champion: number | null;
  /** Pick format: picks that agreed with the battle's own winner, out of all picks. */
  readonly agreement: { readonly agree: number; readonly total: number };
}

/** Games a match of `bestOf` plays to under `decider`: one pick decides a whole match. */
export const matchBestOf = (decider: CupDecider, bestOf: number): number =>
  decider === 'pick' ? 1 : bestOf;

// ---------------------------------------------------------------- validation

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

const isEntry = (v: unknown): v is CupEntry => {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  const [lo, hi] = FREE_LIMITS.sideCount;
  return isFreeSpecies(o['sp']) && isInt(o['n']) && o['n'] >= lo && o['n'] <= hi;
};

/** Longest reroll list accepted (pauses per battle are far fewer). */
export const MAX_PAUSES = 16;

const isSide = (v: unknown): v is 0 | 1 => v === 0 || v === 1;

/** Shape check of one input; the decider decides whether `pick` must be present. */
export function isBattleInput(v: unknown, decider: CupDecider): v is BattleInput {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  const iv = o['iv'];
  const rr = o['rr'];
  if (!Array.isArray(iv) || iv.length > MAX_INTERVENTIONS) return false;
  const tupleOk = (t: unknown): boolean =>
    Array.isArray(t) &&
    t.length === 3 &&
    t.every((x) => isInt(x) && x >= 0) &&
    (t[2] as number) <= 2;
  if (!iv.every(tupleOk)) return false;
  if (!Array.isArray(rr) || rr.length > MAX_PAUSES || !rr.every((x) => isInt(x) && x >= 0)) {
    return false;
  }
  const cnt = o['cnt'];
  if (cnt !== undefined) {
    const [lo, hi] = FREE_LIMITS.sideCount;
    if (!Array.isArray(cnt) || cnt.length !== 2 || !isSide(cnt[0])) return false;
    if (!isInt(cnt[1]) || cnt[1] < lo || cnt[1] > hi) return false;
  }
  const pick = o['pick'];
  return decider === 'pick' ? isSide(pick) : pick === undefined;
}

/** A spec is well formed: known format and decider, the right number of valid entries, mv run. */
export function isCupSpec(v: unknown): v is CupSpec {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  const seed = o['seed'];
  const entries = o['entries'];
  return (
    isCupFormat(o['format']) &&
    isCupDecider(o['decider']) &&
    isInt(seed) &&
    seed >= 0 &&
    seed <= 0xffffffff &&
    isFreeModelVersion(o['mv']) &&
    Array.isArray(entries) &&
    entries.length === BRACKETS[o['format']].entrants &&
    entries.every(isEntry)
  );
}

// ---------------------------------------------------------------- state

/**
 * A new cup. `mv` defaults to this build's newest free model version and is then fixed in the
 * spec, so the cup keeps reproducing after a newer model ships. Throws on an invalid spec.
 */
export function createCup(
  spec: Omit<CupSpec, 'mv' | 'decider'> & Partial<Pick<CupSpec, 'mv' | 'decider'>>,
): CupState {
  const full: CupSpec = {
    format: spec.format,
    decider: spec.decider ?? 'live',
    entries: spec.entries.map((e) => ({ sp: e.sp, n: e.n })),
    seed: spec.seed,
    mv: spec.mv ?? FREE_MODEL_VERSION,
  };
  if (!isCupSpec(full)) throw new RangeError('invalid cup spec');
  return { v: CUP_STATE_VERSION, spec: full, log: [] };
}

const slotFor = (
  spec: CupSpec,
  battleIndex: number,
  m: { matchIndex: number; round: number },
  game: number,
  entrants: readonly [number, number],
): CupBattleSlot => {
  const seed = matchSeed(spec.seed, m.matchIndex);
  return {
    battleIndex,
    matchIndex: m.matchIndex,
    round: m.round,
    game,
    entrants,
    sides: [spec.entries[entrants[0]] as CupEntry, spec.entries[entrants[1]] as CupEntry],
    mv: spec.mv,
    seed,
    runs: CUP_BATCH_RUNS,
    run: liveRunIndex(seed, game, CUP_BATCH_RUNS),
  };
};

/** Pairings, series, winners and the next battle, derived from the spec and the log. */
export function viewCup(state: CupState): CupView {
  const { spec, log } = state;
  const slots = bracketMatches(spec.format);
  const matches: MatchView[] = [];
  let k = 0;
  let next: CupBattleSlot | null = null;
  let agree = 0;
  let total = 0;
  for (const m of slots) {
    const entrant = (i: 0 | 1): number | null => {
      const f = m.feeds[i];
      return f.kind === 'entry' ? f.entry : (matches[f.match]?.winner ?? null);
    };
    const entrants: [number | null, number | null] = [entrant(0), entrant(1)];
    const bestOf = matchBestOf(spec.decider, m.bestOf);
    const need = winsNeeded(bestOf);
    const games: GameView[] = [];
    const wins: [number, number] = [0, 0];
    const [ea, eb] = entrants;
    if (ea !== null && eb !== null) {
      while (wins[0] < need && wins[1] < need) {
        const rec = log[k];
        if (!rec) {
          next ??= slotFor(spec, k, m, games.length, [ea, eb]);
          break;
        }
        const d = decideBattle(rec.result, rec.batch, spec.seed, m.matchIndex, games.length);
        const pick = rec.input.pick;
        const decided = spec.decider === 'pick' && pick !== undefined;
        if (decided) {
          total++;
          if (pick === d.winner) agree++;
        }
        const winner = decided ? pick : d.winner;
        games.push({
          battleIndex: k,
          game: games.length,
          result: rec.result,
          battleWinner: d.winner,
          battleBy: d.by,
          winner,
          by: decided ? 'pick' : d.by,
        });
        wins[winner]++;
        k++;
      }
    }
    const winner = wins[0] >= need ? ea : wins[1] >= need ? eb : null;
    matches.push({
      matchIndex: m.matchIndex,
      round: m.round,
      slot: m.slot,
      bestOf,
      entrants,
      games,
      wins,
      winner,
    });
  }
  if (k < log.length) throw new RangeError('log has more battles than the cup');
  const final = matches[matches.length - 1];
  return { matches, next, champion: final?.winner ?? null, agreement: { agree, total } };
}

/** The battle to play next, or `null` when the cup is over. */
export const nextBattle = (state: CupState): CupBattleSlot | null => viewCup(state).next;

/** The slot with the inputs applied: the count override folded into `sides`, the log attached. */
export function battleRequest(slot: CupBattleSlot, input: BattleInput): CupBattleRequest {
  const sides: [CupEntry, CupEntry] = [slot.sides[0], slot.sides[1]];
  if (input.cnt) {
    const [side, n] = input.cnt;
    sides[side] = { sp: sides[side].sp, n };
  }
  return { ...slot, sides, iv: input.iv };
}

/**
 * Appends the next battle. Throws when the cup is over, the input does not fit the decider, the
 * result is malformed, or the battle is a near-even draw (`needsBatch`) and `batch` is missing.
 * A `batch` the tiebreak does not need is dropped, so equal histories serialise equally.
 */
export function recordBattle(
  state: CupState,
  input: BattleInput,
  result: CupBattleResult,
  batch?: BatchCounts,
): CupState {
  if (viewCup(state).next === null) throw new RangeError('the cup is over');
  if (!isBattleInput(input, state.spec.decider)) throw new RangeError('invalid battle input');
  if (!isBattleResult(result)) throw new RangeError('invalid battle result');
  const base = { input: copyInput(input), result: copyResult(result) };
  let rec: CupRecord = base;
  if (needsBatch(result)) {
    if (!isBatchCounts(batch)) throw new RangeError('this draw needs the pre-match batch');
    rec = { ...base, batch: copyBatch(batch) };
  }
  return { v: state.v, spec: state.spec, log: [...state.log, rec] };
}

const copyInput = (i: BattleInput): BattleInput => ({
  iv: i.iv.map((t) => [t[0], t[1], t[2]] as const),
  rr: [...i.rr],
  ...(i.cnt ? { cnt: [i.cnt[0], i.cnt[1]] as const } : {}),
  ...(i.pick !== undefined ? { pick: i.pick } : {}),
});
const copyResult = (r: CupBattleResult): CupBattleResult => ({
  outcome: r.outcome,
  endReason: r.endReason,
  strengthA: r.strengthA,
});
const copyBatch = (b: BatchCounts): BatchCounts => ({ a: b.a, b: b.b, draw: b.draw });

/** Supplies the streamer's inputs for a battle; the default plays with none (live format). */
export type InputSource = (slot: CupBattleSlot, view: CupView) => BattleInput;

/**
 * Plays every remaining battle with `runner`, asking `inputs` for each battle's inputs, and
 * returns the finished state. Synchronous: the stream runner drives the same steps itself
 * (`nextBattle`, `battleRequest`, `recordBattle`) around its asynchronous workers.
 */
export function playCup(
  state: CupState,
  runner: CupRunner,
  inputs: InputSource = () => NO_INPUT,
): CupState {
  let s = state;
  for (;;) {
    const view = viewCup(s);
    const slot = view.next;
    if (!slot) return s;
    const input = inputs(slot, view);
    const result = runner.battle(battleRequest(slot, input));
    s = recordBattle(s, input, result, needsBatch(result) ? runner.batch(slot) : undefined);
  }
}

/** The inputs of every played battle, in battle order: the `x` list of the cup payload. */
export const cupInputs = (state: CupState): BattleInput[] => state.log.map((r) => r.input);

/** Winning entry index of every match in match order (`null` if undecided): the `w` checksum. */
export const cupWinners = (state: CupState): (number | null)[] =>
  viewCup(state).matches.map((m) => m.winner);

/**
 * Rebuilds a cup from its spec and inputs with `runner` (a cup link). Inputs beyond the end of
 * the cup are an error; fewer inputs give a cup still in progress.
 */
export function replayCup(
  spec: CupSpec,
  inputs: readonly BattleInput[],
  runner: CupRunner,
): CupState {
  let s = createCup(spec);
  for (const input of inputs) {
    const slot = viewCup(s).next;
    if (!slot) throw new RangeError('more inputs than battles');
    const result = runner.battle(battleRequest(slot, input));
    s = recordBattle(s, input, result, needsBatch(result) ? runner.batch(slot) : undefined);
  }
  return s;
}

/** Plain JSON of a state (for a checkpoint). */
export const serializeCup = (state: CupState): string => JSON.stringify(state);

/**
 * A state from untrusted JSON (a checkpoint), or `null` if anything does not validate: the version,
 * the spec, and every record replayed in order through `recordBattle`.
 */
export function parseCupState(json: string): CupState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (o['v'] !== CUP_STATE_VERSION || !isCupSpec(o['spec']) || !Array.isArray(o['log'])) {
    return null;
  }
  try {
    let s = createCup(o['spec']);
    for (const r of o['log'] as unknown[]) {
      if (typeof r !== 'object' || r === null) return null;
      const rec = r as Record<string, unknown>;
      const batch = rec['batch'];
      s = recordBattle(
        s,
        rec['input'] as BattleInput,
        rec['result'] as CupBattleResult,
        isBatchCounts(batch) ? batch : undefined,
      );
    }
    return s;
  } catch {
    return null;
  }
}
