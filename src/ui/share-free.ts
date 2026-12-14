import {
  DEFAULT_FLIGHT_MODE,
  FREE_MODEL_VERSION,
  GLOBALS,
  HERD_EFFECTS,
  PACK_BUFF_EFFECTS,
  defaultFreeConfig,
  globalPresets,
  hasFlightMode,
  hasHerd,
  isFreeModelVersion,
  sanitizeFreeConfig,
  type FreeConfig,
  type SideConfig,
} from '../sim/free/config.ts';
import { buffRanges, traitRanges } from '../sim/free/species.ts';
import { DT } from '../sim/engine.ts';
import {
  MAX_INTERVENTIONS,
  sanitizeInterventions,
  type Intervention,
} from '../sim/free/interventions.ts';
import { BUFF_TRAIT_IDS, TRAIT_IDS } from '../sim/free/traits.ts';
import type { Triangular } from '../sim/params.ts';
import {
  MAX_SHARE_LENGTH,
  SHARE_KEY,
  base64UrlDecode,
  base64UrlEncode,
  payloadFromHash,
  tupleRange,
} from './share.ts';

/*
 * Share payload v3 for free-model configs (docs/design/FREE-MATCHUPS.md §2.4, §2.5): the same
 * `#s=` fragment, base64url JSON, with `v: 3` and the mode marker `m: "free"`. Legacy payloads
 * (v1, v2) never reach this module and keep decoding through src/ui/share.ts unchanged.
 *
 *   {"v":3,"m":"free","a":{"sp":"lion","n":5},"b":{"sp":"tiger","n":5},"runs":1000}
 *
 * Per side: `sp` species, `n` count, `p` edited trait ranges and `bf` edited pack-buff ranges as
 * `[min, mode, max]`, both diffed against the species presets. `buff` holds switches that are
 * off, `g` edited global constants; scalars as in v2, diffed against the free defaults.
 *
 * `mv` is the model version (ADR-0008). Absent means 1, and the encoder writes it only when it is
 * not 1, so every link of model 1 is byte-identical to the links made before `mv` existed.
 *
 * `flight: "realistic"` is the flight mode of `mv` 2 and later (docs/MODEL.md §3.8). Absent means
 * `allIn`, the default, and the encoder writes it only for `realistic`; under `mv` 1 the decoder
 * ignores it, since model 1 has no flight traits.
 *
 * `herd: {"rescue": false}` (`mv` 5 and later, #72) holds the herd-defence switches that are off,
 * like `buff`. Absent means all on; the encoder writes it only when one is off and the model has
 * herd defence, so every link of models 1–4 and every link with the default switches is unchanged.
 *
 * `live: {run, iv: [[tick, card, side], …]}` (#180, RENEWAL-1.0 §10.3) is the live battle of the
 * link: run `run` of the config, under the intervention log `iv`, which that `mv`'s card
 * catalogue defines. It is read only when every entry survives `sanitizeInterventions` unchanged
 * (`freeLiveFromObject`), so a log that is accepted reproduces the battle exactly. It is not part
 * of `FreeConfig`; links without it are unchanged.
 *
 * `ui: "simple"` (#154) marks a link written by Simple mode, appended last. It is not part of the
 * config: the decoder never reads it into `FreeConfig`, so the engine, `mv` and the reproduction
 * check never see it, and builds before #154 ignore it like any unknown key. Only the link
 * routing reads it (`freePayloadSimple`, src/ui/link-route.ts).
 */

export const FREE_SHARE_VERSION = 3;
export const FREE_MODE_MARKER = 'free';
/** Copy/paste code prefix of a free config (`TVT2-` stays the legacy one). */
export const FREE_CODE_PREFIX = `TVT${FREE_SHARE_VERSION}-`;
/** Payload key and value of the Simple-mode marker (#154, docs/SHARING.md#simple-links). */
export const SIMPLE_KEY = 'ui';
export const SIMPLE_MARKER = 'simple';
/**
 * Payload key of the flight mode (owner decision 2026-11-16, docs/SHARING.md#flight-mode-flight).
 * Read only under `mv` 2 or later; absent means `allIn`.
 */
export const FLIGHT_KEY = 'flight';

/** Payload key of the live battle (#180, docs/SHARING.md#live-battle-live). */
export const LIVE_KEY = 'live';

/** The live battle of a link: run `run` of the config under the intervention log `iv`. */
export interface FreeLive {
  run: number;
  iv: Intervention[];
}

/** How a free config is written into a link. */
export interface FreeLinkOptions {
  /** Append the Simple-mode marker (`ui: "simple"`). The caller decides when Simple can show it. */
  simple?: boolean;
  /** The live battle (`live`), written before the Simple marker; null or absent: none. */
  live?: FreeLive | null;
}

const SCALARS = [
  'runs',
  'seed',
  'arenaSize',
  'maxTime',
  'sampling',
  'individualCV',
  'morale',
] as const;

type Tuple = [number, number, number];
const differs = (a: Triangular, b: Triangular): boolean =>
  a.min !== b.min || a.mode !== b.mode || a.max !== b.max;

function diffRanges<K extends string>(
  ids: readonly K[],
  edited: Readonly<Record<K, Triangular>>,
  preset: Readonly<Record<K, Triangular>>,
): Record<string, Tuple> | null {
  const out: Record<string, Tuple> = {};
  for (const k of ids) {
    const a = edited[k];
    if (differs(a, preset[k])) out[k] = [a.min, a.mode, a.max];
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** A side's edits, diffed against the species presets of the config's model version. */
function sideDiff(side: SideConfig, mv: number): Record<string, unknown> {
  const out: Record<string, unknown> = { sp: side.species, n: side.count };
  const p = diffRanges(TRAIT_IDS, side.params, traitRanges(side.species, mv));
  if (p) out['p'] = p;
  const bf = diffRanges(BUFF_TRAIT_IDS, side.buff, buffRanges(side.species, mv));
  if (bf) out['bf'] = bf;
  return out;
}

/**
 * Minimal JSON-able form of a free config (always carries `v`, `m` and both sides), with the
 * Simple-mode marker last when `opts.simple` is set.
 */
export function freeConfigDiff(
  config: FreeConfig,
  opts: FreeLinkOptions = {},
): Record<string, unknown> {
  // The defaults of the config's own model version: the time limit differs from model 3.
  const d = defaultFreeConfig(config.mv);
  const out: Record<string, unknown> = { v: FREE_SHARE_VERSION, m: FREE_MODE_MARKER };
  if (config.mv !== 1) out['mv'] = config.mv;
  out['a'] = sideDiff(config.sides[0], config.mv);
  out['b'] = sideDiff(config.sides[1], config.mv);
  const off = PACK_BUFF_EFFECTS.filter((e) => !config.packBuff[e]);
  if (off.length > 0) out['buff'] = Object.fromEntries(off.map((e) => [e, false]));
  const herdOff = hasHerd(config) ? HERD_EFFECTS.filter((e) => !config.herd[e]) : [];
  if (herdOff.length > 0) out['herd'] = Object.fromEntries(herdOff.map((e) => [e, false]));
  const g = diffRanges(
    GLOBALS.map((x) => x.id),
    config.globals,
    globalPresets(),
  );
  if (g) out['g'] = g;
  for (const k of SCALARS) if (config[k] !== d[k]) out[k] = config[k];
  // Flight mode (mv 2+): written only when it is not the default, so a model 1 link and every
  // `allIn` link stay as they were.
  if (hasFlightMode(config) && config.flight !== DEFAULT_FLIGHT_MODE) {
    out[FLIGHT_KEY] = config.flight;
  }
  if (opts.live) {
    out[LIVE_KEY] = {
      run: opts.live.run,
      iv: opts.live.iv.map((e) => [e.tick, e.card, e.side]),
    };
  }
  if (opts.simple) out[SIMPLE_KEY] = SIMPLE_MARKER;
  return out;
}

export function encodeFreeConfig(config: FreeConfig, opts: FreeLinkOptions = {}): string {
  return base64UrlEncode(JSON.stringify(freeConfigDiff(config, opts)));
}

/** Location hash of a free config; never empty, so a free link always opens in free mode. */
export function hashFromFreeConfig(config: FreeConfig, opts: FreeLinkOptions = {}): string {
  return `#${SHARE_KEY}=${encodeFreeConfig(config, opts)}`;
}

/** Whether a free payload carries the Simple-mode marker (`ui: "simple"`, exactly). */
export const freePayloadSimple = (raw: Record<string, unknown>): boolean =>
  raw[SIMPLE_KEY] === SIMPLE_MARKER;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function expandRanges(raw: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!isObject(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (k === '__proto__') continue;
    out[k] = Array.isArray(v) ? tupleRange(v) : v;
  }
  return out;
}

const sideInput = (raw: unknown): Record<string, unknown> => {
  const o = isObject(raw) ? raw : {};
  return {
    species: o['sp'],
    count: o['n'],
    params: expandRanges(o['p']),
    buff: expandRanges(o['bf']),
  };
};

/** Whether a parsed payload object is a free-model payload (v ≥ 3 with the mode marker). */
export function isFreePayload(raw: unknown): raw is Record<string, unknown> {
  return (
    isObject(raw) &&
    typeof raw['v'] === 'number' &&
    raw['v'] >= FREE_SHARE_VERSION &&
    raw['m'] === FREE_MODE_MARKER
  );
}

/**
 * Model version a free payload names (ADR-0008): 1 when `mv` is absent, the version when this
 * build runs it, null when it does not (a newer model, or anything that is not a version).
 */
export function freeModelVersion(raw: Record<string, unknown>): number | null {
  if (!Object.hasOwn(raw, 'mv')) return 1;
  const mv = raw['mv'];
  return isFreeModelVersion(mv) ? mv : null;
}

/**
 * Whether a free payload names a newer model than this build runs: `mv` is an integer above
 * FREE_MODEL_VERSION. Only such a link can open once the page is reloaded; any other `mv` this
 * build does not run (0, -1, 1.5, "1", null) is malformed, and no build will ever run it.
 */
export function freeModelNewer(raw: Record<string, unknown>): boolean {
  const mv = raw['mv'];
  return typeof mv === 'number' && Number.isInteger(mv) && mv > FREE_MODEL_VERSION;
}

/**
 * Free config from a parsed v3 payload object. Never throws; invalid values fall back. A payload
 * of a model version this build does not run yields the free defaults: none of its values can be
 * read under another model (ADR-0008).
 */
export function freeConfigFromObject(raw: Record<string, unknown>): FreeConfig {
  const mv = freeModelVersion(raw);
  if (mv === null) return defaultFreeConfig();
  const input: Record<string, unknown> = {
    mv,
    sides: [sideInput(raw['a']), sideInput(raw['b'])],
    packBuff: isObject(raw['buff']) ? raw['buff'] : {},
    herd: isObject(raw['herd']) ? raw['herd'] : {},
    globals: expandRanges(raw['g']),
  };
  for (const k of SCALARS) if (Object.hasOwn(raw, k)) input[k] = raw[k];
  if (Object.hasOwn(raw, FLIGHT_KEY)) input['flight'] = raw[FLIGHT_KEY];
  return sanitizeFreeConfig(input);
}

/**
 * The live battle of a free payload (`live`), checked against the config the payload decodes to:
 * `run` an integer in [0, config.runs), `iv` an array of at most MAX_INTERVENTIONS
 * `[tick, card, side]` tuples that `sanitizeInterventions` keeps whole and in order under the
 * config's `mv`, `maxTime` and `morale`. Null when `live` is absent or anything about it is off:
 * a log that would lose or reorder an entry would replay another battle, so it is refused whole
 * rather than repaired. Other keys inside `live` are ignored.
 */
export function freeLiveFromObject(
  raw: Record<string, unknown>,
  config: FreeConfig,
): FreeLive | null {
  if (!Object.hasOwn(raw, LIVE_KEY) || freeModelVersion(raw) === null) return null;
  const live = raw[LIVE_KEY];
  if (!isObject(live)) return null;
  const run = live['run'];
  const iv = live['iv'];
  if (typeof run !== 'number' || !Number.isInteger(run) || run < 0 || run >= config.runs) {
    return null;
  }
  if (!Array.isArray(iv) || iv.length > MAX_INTERVENTIONS) return null;
  if (!iv.every((e) => Array.isArray(e) && e.length === 3)) return null;
  const log = sanitizeInterventions(iv, Math.round(config.maxTime / DT), config.mv, config);
  if (log.length !== iv.length) return null;
  const same = log.every((e, i) => {
    const r = iv[i] as unknown[];
    return e.tick === r[0] && e.card === r[1] && e.side === r[2];
  });
  return same ? { run, iv: log } : null;
}

/** Decoded payload object, or null for anything malformed. */
export function parsePayloadObject(payload: string): unknown {
  if (payload.length === 0 || payload.length > MAX_SHARE_LENGTH) return null;
  if (!/^[A-Za-z0-9_-]*$/.test(payload)) return null;
  try {
    return JSON.parse(base64UrlDecode(payload));
  } catch {
    return null;
  }
}

/** The free (v3) payload object of a `#s=` hash, or null when the hash holds none. */
export function freePayloadFromHash(hash: string): Record<string, unknown> | null {
  const payload = payloadFromHash(hash);
  if (payload === null) return null;
  const raw = parsePayloadObject(payload);
  return isFreePayload(raw) ? raw : null;
}

/** Free config of a `#s=` hash, or null when the hash holds no free (v3) payload. */
export function freeConfigFromHash(hash: string): FreeConfig | null {
  const raw = freePayloadFromHash(hash);
  return raw === null ? null : freeConfigFromObject(raw);
}

/**
 * Whether a `#s=` hash holds a free payload of a newer model (`freeModelNewer`). Such a link opens
 * at the free defaults, and the app keeps the address as it came, so a reload or a copied address
 * still carries the link (ADR-0008 §6). A malformed `mv` also opens the defaults, but the app
 * rewrites that address like any other.
 */
export function freeHashModelNewer(hash: string): boolean {
  const raw = freePayloadFromHash(hash);
  return raw !== null && freeModelNewer(raw);
}

/** The copy/paste settings code of a free config. */
export function freeConfigCode(config: FreeConfig): string {
  return FREE_CODE_PREFIX + encodeFreeConfig(config);
}

/** The free (v3) payload object of pasted text, or null when the text holds none. */
function freePayloadFromInput(input: string): Record<string, unknown> | null {
  const text = input.trim();
  if (text === '' || text.length > MAX_SHARE_LENGTH + 2048) return null;
  let payload: string | null = text;
  if (text.slice(0, FREE_CODE_PREFIX.length).toUpperCase() === FREE_CODE_PREFIX) {
    payload = text.slice(FREE_CODE_PREFIX.length);
  } else if (/^https?:\/\//i.test(text) || text.includes('#')) {
    const at = text.indexOf('#');
    payload = at < 0 ? null : payloadFromHash(text.slice(at));
  }
  if (payload === null) return null;
  const raw = parsePayloadObject(payload);
  return isFreePayload(raw) ? raw : null;
}

/**
 * Free config from pasted text: a `TVT3-` code (any case), a link whose `#s=` holds a v3 payload,
 * or a bare v3 payload. Null when the text is not a free config (it may still be a legacy one).
 * Text of a newer model yields the free defaults like a link does; the import field refuses it
 * first (`freeInputModelNewer`).
 */
export function parseFreeConfigInput(input: string): FreeConfig | null {
  const raw = freePayloadFromInput(input);
  return raw === null ? null : freeConfigFromObject(raw);
}

/**
 * Whether pasted text is a free config of a newer model (`freeModelNewer`). The import field
 * refuses such text with a note instead of applying the defaults in its place (ADR-0008 §6).
 */
export function freeInputModelNewer(input: string): boolean {
  const raw = freePayloadFromInput(input);
  return raw !== null && freeModelNewer(raw);
}
