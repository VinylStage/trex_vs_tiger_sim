import { checkFromHash, type ResultSummary } from '../share/result-codec';
import { freeCheckFromHash, type FreeResultSummary } from '../share/free-result-codec';
import { defaultConfig, type ScenarioConfig } from '../sim/config';
import type { FreeConfig } from '../sim/free/config';
import { isFreeSpecies } from '../sim/free/species';
import { HEAVY_SPECIES_IDS, PACK_SPECIES_IDS } from '../sim/species';
import { hasTourParam, hashHasAppState } from '../pages/routes';
import { configFromHash, payloadFromHash } from './share';
import {
  FREE_MODE_MARKER,
  freeConfigFromHash,
  freeHashModelNewer,
  freeLiveFromObject,
  freeModelVersion,
  freePayloadFromHash,
  freePayloadSimple,
  isFreePayload,
  parsePayloadObject,
  type FreeLive,
} from './share-free';
import { defaultSimpleConfig, simpleCanShow } from './simple-model';

/*
 * Link routing (docs/SHARING.md#link-routing): what a simulator fragment opens. The app reads its
 * starting fragment through `routeLink`, so the tests that run every old link type through it
 * (tests/link-routing.test.ts) check what the play page actually opens. A link that reaches the
 * lobby (`/`, `/en/`) is first forwarded to the play page with its fragment unchanged
 * (`playForwardUrl` in src/pages/routes.ts), so it opens exactly as it did on `/` before.
 * A cold play page, with no app state to open, shows Simple mode (#146): no link the lobby
 * forwards is cold, so every old link opens as before. A link written by Simple mode carries the
 * marker `ui: "simple"` (#154) and opens Simple again; no link made before #154 carries it.
 */

/** What a fragment opens: the mode, its config and the shared snapshot of a "Run it yourself" link. */
export type LinkRoute =
  | {
      mode: 'free';
      config: FreeConfig;
      /** The payload names a newer model: the defaults open and the address is kept (ADR-0008). */
      newerModel: boolean;
      check: FreeResultSummary | null;
      /**
       * The link's live battle (`live`, #180); absent without one, so every other link routes
       * exactly as before. Its snapshot (`chk=`) is of that one battle, so `check` is then null:
       * a batch can neither reproduce nor contradict it.
       */
      live?: FreeLive;
    }
  | { mode: 'classic'; config: ScenarioConfig; check: ResultSummary | null }
  /**
   * Simple mode on the free engine: a cold play page (the default preset, no check), a link
   * Simple mode wrote (its config, and the free reproduction check when `chk=` validates), or a
   * link whose settings cannot be read (`unreadable`, the default preset, #345).
   */
  | { mode: 'simple'; config: FreeConfig; check: FreeResultSummary | null; unreadable?: true };

/**
 * Route a location hash and query. A cold page (a fragment without app state, `hashHasAppState`,
 * and no `tour` parameter, `hasTourParam`) opens Simple mode, and so does a payload this build
 * cannot read (`linkUnreadable`, #345), at the Simple defaults. Otherwise a v3 payload
 * (`m: "free"`) opens Simple mode when it carries the Simple marker, names a model this build
 * runs and Simple can show its config (`simpleCanShow`, #154), else free mode. Anything else (v1
 * and v2 payloads, a bare `#chk=`, a settings code in the fragment, the tour deep link without a
 * fragment) opens classic, with the defaults where the fragment holds no config.
 */
export function routeLink(hash: string, search: string): LinkRoute {
  if (!hashHasAppState(hash) && !hasTourParam(search)) {
    return { mode: 'simple', config: defaultSimpleConfig(), check: null };
  }
  if (linkUnreadable(hash)) {
    return { mode: 'simple', config: defaultSimpleConfig(), check: null, unreadable: true };
  }
  const free = freeConfigFromHash(hash);
  if (free) {
    const newerModel = freeHashModelNewer(hash);
    const check = freeCheckFromHash(hash, free);
    // Only a model this build runs: a newer or malformed `mv` opens the free defaults as before,
    // marker or not (ADR-0008 §6).
    const raw = freePayloadFromHash(hash);
    const runsHere = raw !== null && freeModelVersion(raw) !== null;
    // A live battle opens the free form (Simple mode never plays cards, RENEWAL-1.0 §3.2).
    const live = raw !== null && runsHere ? freeLiveFromObject(raw, free) : null;
    if (live === null && runsHere && freePayloadSimple(raw) && simpleCanShow(free)) {
      return { mode: 'simple', config: free, check };
    }
    if (live !== null) return { mode: 'free', config: free, newerModel, check: null, live };
    return {
      mode: 'free',
      config: free,
      newerModel,
      check,
    };
  }
  const config = configFromHash(hash) ?? fragmentDefaults(hash);
  return { mode: 'classic', config, check: checkFromHash(hash, config) };
}

/**
 * Whether a fragment's `s=` payload cannot be read (#345, audit F-20): it is not base64url JSON of
 * an object, it carries the free mode marker under a version below 3 (no build wrote that), or it
 * names a species this build does not have (a free side's `sp`, a v2 classic `heavy` or `pack`).
 * Such a link used to open the classic defaults without a word; it now opens the Simple defaults
 * with a note. Valid old links (v1, v2) read as before. A free link of a newer model is not
 * unreadable: it has its own note and keeps its address (ADR-0008 §6), and its species are left
 * unchecked because a newer model may add some.
 */
export function linkUnreadable(hash: string): boolean {
  const payload = payloadFromHash(hash);
  if (payload === null) return false;
  const raw = parsePayloadObject(payload);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return true;
  const o = raw as Record<string, unknown>;
  if (isFreePayload(o)) {
    if (freeModelVersion(o) === null) return false;
    return [o['a'], o['b']].some((s) => unknownId(s, 'sp', isFreeSpecies));
  }
  if (o['m'] === FREE_MODE_MARKER) return true;
  // v1 links (any `v` that is not a number ≥ 2) had no species keys; the decoder drops them.
  if (!(typeof o['v'] === 'number' && o['v'] >= 2)) return false;
  return (
    unknownId(o, 'heavy', (v) => (HEAVY_SPECIES_IDS as readonly unknown[]).includes(v)) ||
    unknownId(o, 'pack', (v) => (PACK_SPECIES_IDS as readonly unknown[]).includes(v))
  );
}

/** Whether object `o` has `key` set to a value `known` rejects. */
function unknownId(o: unknown, key: string, known: (v: unknown) => boolean): boolean {
  if (typeof o !== 'object' || o === null || !Object.hasOwn(o, key)) return false;
  return !known((o as Record<string, unknown>)[key]);
}

/**
 * The address the play page holds while the live battle its link opened is on screen (#239): the
 * link as it came, with its `live` log and its `chk=` snapshot, so a reload or a copied address
 * reopens the same battle under the same check. Null for a link that opened no live battle. The
 * app lets it go once the viewer leaves that battle (Close, a new live battle, Simple mode, the
 * classic engine), edits the config or opens another link; from then on it writes the config as
 * before, without `live`.
 */
export function liveLinkHash(route: LinkRoute, hash: string): string | null {
  return route.mode === 'free' && route.live !== undefined ? hash : null;
}

/**
 * The classic config of a fragment without a settings payload. A bare `#chk=` is a "Run it
 * yourself" link of the defaults made before classic model 2 (#197), when the defaults encoded as
 * no `s=` at all, so it keeps model 1; every other such fragment opens the current defaults.
 */
function fragmentDefaults(hash: string): ScenarioConfig {
  const h = hash.startsWith('#') ? hash.slice(1) : hash;
  return h.split('&').some((part) => part.startsWith('chk=')) ? defaultConfig(1) : defaultConfig();
}

/**
 * The Animal Cup's fragment (#275, docs/CUP.md §12): `#cup=play` while a cup is set up or played
 * on this page, or null. The cup opens over the Simple view; every other fragment routes as above.
 */
export function cupFragment(hash: string): string | null {
  const m = /^#?cup=([^&]*)/.exec(hash);
  return m ? (m[1] ?? '') : null;
}

/**
 * How the cup's own Exit button treats the history (#342, audit F-15). A cup the page opened on a
 * fragment change (the site nav's cup link, or Back / Forward onto a cup entry) has the simulator's
 * entry right before its own, so Exit steps back to it (`'back'`) and the browser's Back then
 * leaves the page instead of landing on the same simulator a second time. A cup the page loaded
 * with (`/play/#cup=…`) has no such entry, so Exit only rewrites the address (`'replace'`).
 */
export const cupExitHistory = (openedInPage: boolean): 'back' | 'replace' =>
  openedInPage ? 'back' : 'replace';

/** What a fragment pasted into an open play page (`hashchange`) opens, if anything. */
export type HashChangeRoute =
  | { mode: 'simple'; config: FreeConfig }
  | { mode: 'free'; config: FreeConfig }
  | { mode: 'classic'; config: ScenarioConfig }
  | null;

/**
 * The open page's answer to a changed fragment (#154 review): a Simple link opens Simple, as on
 * load (`routeLink`); any other free link the free form; a classic payload classic. A payload the
 * page cannot read (`linkUnreadable`) opens the Simple defaults, as on load (#345). A fragment
 * without a payload (a plain anchor, a bare `#chk=`, a settings code) changes nothing, as before.
 */
export function routeHashChange(hash: string, search: string): HashChangeRoute {
  if (!hashHasAppState(hash)) return null;
  const route = routeLink(hash, search);
  if (route.mode === 'simple') return { mode: 'simple', config: route.config };
  if (route.mode === 'free') return { mode: 'free', config: route.config };
  const c = configFromHash(hash);
  return c ? { mode: 'classic', config: c } : null;
}
