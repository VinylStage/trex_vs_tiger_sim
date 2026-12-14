import {
  defaultSide,
  FREE_LIMITS,
  hasHerd,
  sanitizeFreeConfig,
  type FreeConfig,
  type HerdEffect,
  type PackBuffEffect,
  type SideConfig,
} from '../sim/free/config';
import { FREE_SPECIES_IDS, freeSpeciesAt, type FreeSpeciesId } from '../sim/free/species';

/*
 * The edits the free-mode form makes (src/ui/free-mode.ts), as pure functions: every edit returns
 * a sanitized config, so what the form shows, what the URL carries and what the workers run are
 * the same object. DOM-free, so it is unit-tested (tests/free-ui-plumbing.test.ts).
 */

export type FreeSideIndex = 0 | 1;
export type FreeNumberSetting = 'runs' | 'seed' | 'arenaSize' | 'maxTime' | 'individualCV';

const withSide = (c: FreeConfig, i: FreeSideIndex, side: SideConfig): FreeConfig => {
  const sides = [...c.sides] as [SideConfig, SideConfig];
  sides[i] = side;
  return sanitizeFreeConfig({ ...c, sides });
};

/** Pick a species for a side: its presets replace the side's ranges; the count stays. */
export function withSideSpecies(c: FreeConfig, i: FreeSideIndex, species: string): FreeConfig {
  if (!(FREE_SPECIES_IDS as readonly string[]).includes(species)) return c;
  return withSide(c, i, defaultSide(species as FreeSpeciesId, c.sides[i].count, c.mv));
}

/** Set a side's head count (clamped per side and to the total by the sanitizer). */
export function withSideCount(c: FreeConfig, i: FreeSideIndex, n: number): FreeConfig {
  if (!Number.isFinite(n)) return c;
  return withSide(c, i, { ...c.sides[i], count: n });
}

/** Why a count edit kept another number than the one typed (#345, audit F-20). */
export type CountAdjustReason = 'min' | 'max' | 'total' | 'whole';

/** A count the sanitizer changed: the side, the count it kept and why. */
export interface CountAdjust {
  side: FreeSideIndex;
  kept: number;
  reason: CountAdjustReason;
}

/**
 * What a count edit changed besides the typed number (#345, audit F-20): the edited side when it
 * kept another count (below the minimum, above the per-side maximum, over the total, or a fraction
 * rounded), and the other side when the total cap lowered it (only side B gives way, so typing a
 * large count for side A can lower B). Empty when every count is what was asked for. `next` is
 * `withSideCount(prev, i, typed)`.
 */
export function countAdjustments(
  prev: FreeConfig,
  i: FreeSideIndex,
  typed: number,
  next: FreeConfig,
): CountAdjust[] {
  const out: CountAdjust[] = [];
  const [lo, hi] = FREE_LIMITS.sideCount;
  const kept = next.sides[i].count;
  if (kept !== typed) {
    const r = Math.round(typed);
    const reason: CountAdjustReason =
      r < lo ? 'min' : kept < Math.min(r, hi) ? 'total' : r > hi ? 'max' : 'whole';
    out.push({ side: i, kept, reason });
  }
  const o: FreeSideIndex = i === 0 ? 1 : 0;
  if (next.sides[o].count !== prev.sides[o].count) {
    out.push({ side: o, kept: next.sides[o].count, reason: 'total' });
  }
  return out;
}

/** Set one of the shared numeric settings (clamped by the sanitizer). */
export function withNumber(c: FreeConfig, key: FreeNumberSetting, n: number): FreeConfig {
  if (!Number.isFinite(n)) return c;
  return sanitizeFreeConfig({ ...c, [key]: n });
}

export function withSampling(c: FreeConfig, sampling: string): FreeConfig {
  return sanitizeFreeConfig({ ...c, sampling });
}

export function withMorale(c: FreeConfig, morale: boolean): FreeConfig {
  return sanitizeFreeConfig({ ...c, morale });
}

/** Set the flight mode (`allIn` or `realistic`, mv 2+); anything else keeps the default. */
export function withFlightMode(c: FreeConfig, flight: string): FreeConfig {
  return sanitizeFreeConfig({ ...c, flight });
}

/** Switch one pack-buff effect on or off (design §5.5). */
export function withBuffSwitch(c: FreeConfig, effect: PackBuffEffect, on: boolean): FreeConfig {
  return sanitizeFreeConfig({ ...c, packBuff: { ...c.packBuff, [effect]: on } });
}

/** Switch one herd-defence effect on or off (model 5, docs/design/HERD-DEFENSE.md §6). */
export function withHerdSwitch(c: FreeConfig, effect: HerdEffect, on: boolean): FreeConfig {
  return sanitizeFreeConfig({ ...c, herd: { ...c.herd, [effect]: on } });
}

/** Whether each side's species has herd defence under the config's model version (5+). */
export function herdSides(c: FreeConfig): [boolean, boolean] {
  const on = (i: FreeSideIndex): boolean =>
    hasHerd(c) && freeSpeciesAt(c.sides[i].species, c.mv).herd !== null;
  return [on(0), on(1)];
}

/**
 * What the badge of a side says about the pack buff (design §6), or about herd defence for a
 * herd species under model 5 (HERD-DEFENSE.md §6): `herd` while any herd switch is on, `herdOff`
 * with every one off.
 */
export type SideBuffState = 'active' | 'off' | 'alone' | 'single' | 'herd' | 'herdOff';

export function sideBuffState(
  c: FreeConfig,
  i: FreeSideIndex,
  social: boolean,
  herd = false,
): SideBuffState {
  if (c.sides[i].count < 2) return 'single';
  if (!social && herd && hasHerd(c)) {
    return Object.values(c.herd).some(Boolean) ? 'herd' : 'herdOff';
  }
  if (!social) return 'alone';
  return Object.values(c.packBuff).some(Boolean) ? 'active' : 'off';
}
