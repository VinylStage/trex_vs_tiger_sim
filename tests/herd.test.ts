import { describe, expect, it } from 'vitest';
import {
  HERD_EFFECTS,
  HERD_SINCE_MV,
  defaultFreeConfig,
  sanitizeFreeConfig,
  type FreeConfig,
  type HerdSwitches,
} from '../src/sim/free/config';
import { buildFreeDesign } from '../src/sim/free/design';
import { simulateFreeBattle, type FreeRunSummary } from '../src/sim/free/engine';
import { runAllFree } from '../src/sim/free/montecarlo';
import { FREE_SPECIES_IDS, freeSpeciesAt } from '../src/sim/free/species';
import { designRow } from '../src/sim/sampling';
import { herdSides, sideBuffState, withHerdSwitch } from '../src/ui/free-form-model';
import { freeConfigDiff, freeConfigFromHash, hashFromFreeConfig } from '../src/ui/share-free';

/**
 * Free model 5 (#167, #72): the revised free _H. erectus_ and herd defence
 * (docs/design/HERD-DEFENSE.md §3, docs/MODEL.md §3.11).
 */

const OFF: HerdSwitches = { rescue: false, morale: false };

const matchup = (
  mv: number,
  a: string,
  na: number,
  b: string,
  nb: number,
  extra: object = {},
): FreeConfig =>
  sanitizeFreeConfig({
    mv,
    sides: [
      { species: a, count: na },
      { species: b, count: nb },
    ],
    ...extra,
  });

const run = (c: FreeConfig): FreeRunSummary[] => runAllFree(c).summaries;

describe('species under model 5', () => {
  it('gives herd defence to the elephant, buffalo and mammoth only, the mammoth as inferred', () => {
    const herd = FREE_SPECIES_IDS.filter((id) => freeSpeciesAt(id, 5).herd !== null);
    expect(herd).toEqual(['elephant', 'buffalo', 'mammoth']);
    expect(freeSpeciesAt('mammoth', 5).herd?.inferred).toBe(true);
    expect(freeSpeciesAt('elephant', 5).herd?.inferred).toBe(false);
    expect(freeSpeciesAt('buffalo', 5).herd?.traits.rescueRadius.range.mode).toBe(40);
    expect(freeSpeciesAt('buffalo', 5).herd?.traits.herdSupport.range.mode).toBe(0.05);
    for (const id of FREE_SPECIES_IDS) {
      for (let mv = 1; mv < HERD_SINCE_MV; mv++) expect(freeSpeciesAt(id, mv).herd, id).toBeNull();
      const s = freeSpeciesAt(id, 5);
      expect(s.social && s.herd !== null, id).toBe(false);
    }
  });

  it('scales a free H. erectus hit once (intimidation 1) and re-sources its morale', () => {
    expect(freeSpeciesAt('homoErectus', 4).constants.intimidation).toBe(0.02);
    expect(freeSpeciesAt('homoErectus', 5).constants.intimidation).toBe(1);
    expect(freeSpeciesAt('homoErectus', 4).traits.morale.range).toEqual({
      min: 0.3,
      mode: 0.5,
      max: 0.75,
    });
    expect(freeSpeciesAt('homoErectus', 5).traits.morale.range).toEqual({
      min: 0.45,
      mode: 0.65,
      max: 0.85,
    });
    // Strike lethality is re-sourced but unchanged: the evidence does not support raising it.
    expect(freeSpeciesAt('homoErectus', 5).traits.strikeLethality).toEqual(
      freeSpeciesAt('homoErectus', 4).traits.strikeLethality,
    );
    // Every other species keeps its model 4 rows and constants.
    for (const id of FREE_SPECIES_IDS.filter((x) => x !== 'homoErectus')) {
      expect(freeSpeciesAt(id, 5).traits, id).toEqual(freeSpeciesAt(id, 4).traits);
      expect(freeSpeciesAt(id, 5).constants, id).toEqual(freeSpeciesAt(id, 4).constants);
    }
  });
});

describe('herd switches in the config and the link', () => {
  it('are on by default, settable from model 5 and always on below it', () => {
    expect(defaultFreeConfig().herd).toEqual({ rescue: true, morale: true });
    expect(sanitizeFreeConfig({ mv: 5, herd: { rescue: false } }).herd).toEqual({
      rescue: false,
      morale: true,
    });
    for (let mv = 1; mv < HERD_SINCE_MV; mv++) {
      expect(sanitizeFreeConfig({ mv, herd: OFF }).herd).toEqual({ rescue: true, morale: true });
    }
    expect(sanitizeFreeConfig({ mv: 5, herd: { rescue: 'no', morale: 0 } }).herd).toEqual({
      rescue: true,
      morale: true,
    });
  });

  it('are written only when one is off, and round-trip', () => {
    const on = matchup(5, 'buffalo', 3, 'lion', 20);
    expect(freeConfigDiff(on)['herd']).toBeUndefined();
    const off = withHerdSwitch(on, 'rescue', false);
    expect(freeConfigDiff(off)['herd']).toEqual({ rescue: false });
    expect(freeConfigFromHash(hashFromFreeConfig(off))).toEqual(off);
    // A model 4 config never carries them, whatever it is given.
    const old = matchup(4, 'buffalo', 3, 'lion', 20, { herd: OFF });
    expect(freeConfigDiff(old)['herd']).toBeUndefined();
  });
});

describe('badge state', () => {
  it('names herd defence for a herd species of two or more under model 5', () => {
    const c = matchup(5, 'buffalo', 3, 'lion', 20);
    expect(herdSides(c)).toEqual([true, false]);
    expect(sideBuffState(c, 0, false, true)).toBe('herd');
    expect(sideBuffState({ ...c, herd: OFF }, 0, false, true)).toBe('herdOff');
    expect(sideBuffState(matchup(5, 'buffalo', 1, 'lion', 6), 0, false, true)).toBe('single');
    const old = matchup(4, 'buffalo', 3, 'lion', 20);
    expect(herdSides(old)).toEqual([false, false]);
    expect(sideBuffState(old, 0, false, herdSides(old)[0])).toBe('alone');
    expect(herdSides(matchup(5, 'whiteRhino', 3, 'lion', 12))).toEqual([false, false]);
  });
});

describe('herd defence in the engine (guards of HERD-DEFENSE.md §3.6)', () => {
  it('leaves a lone herd animal exactly as under model 4', () => {
    const v4 = run(matchup(4, 'buffalo', 1, 'lion', 6, { runs: 12, maxTime: 600 }));
    const v5 = run(matchup(5, 'buffalo', 1, 'lion', 6, { runs: 12, maxTime: 600 }));
    expect(v5).toEqual(v4);
    expect(v5.every((s) => s.buffA.activeFrac === 0)).toBe(true);
  });

  it('with every switch off runs a herd exactly as model 4', () => {
    const extra = { runs: 8, maxTime: 600 };
    const v4 = run(matchup(4, 'buffalo', 3, 'lion', 20, extra));
    const off = run(matchup(5, 'buffalo', 3, 'lion', 20, { ...extra, herd: OFF }));
    expect(off).toEqual(v4);
    const on = run(matchup(5, 'buffalo', 3, 'lion', 20, extra));
    expect(on).not.toEqual(v4);
  });

  it('switches each effect on its own, and counts what it did', () => {
    const extra = { runs: 8, maxTime: 600 };
    const sum = (rows: FreeRunSummary[], k: 'focus' | 'support' | 'activations'): number =>
      rows.reduce((t, s) => t + s.buffA[k], 0);
    for (const e of HERD_EFFECTS) {
      const rows = run(
        matchup(5, 'buffalo', 3, 'lion', 20, { ...extra, herd: { ...OFF, [e]: true } }),
      );
      expect(sum(rows, 'activations')).toBeGreaterThan(0);
      expect(rows.some((s) => s.buffA.activeFrac > 0)).toBe(true);
      // H2 rescue retargets are counted in `focus`, H3 refreshes in `support`.
      expect(sum(rows, 'focus') > 0).toBe(e === 'rescue');
      expect(sum(rows, 'support') > 0).toBe(e === 'morale');
      // The lions (social) keep their own pack buff; nothing of the herd lands on side B.
      expect(rows.every((s) => s.buffB.activeFrac > 0)).toBe(true);
    }
  });

  it('draws no random numbers: the herd is deterministic and side B streams are untouched', () => {
    const c = matchup(5, 'elephant', 5, 'lion', 30, { runs: 2, maxTime: 300 });
    const design = buildFreeDesign(c);
    const a = simulateFreeBattle(c, designRow(design, 0), 0, true);
    const b = simulateFreeBattle(c, designRow(design, 0), 0, true);
    expect(b.summary).toEqual(a.summary);
    // The trace's ring byte marks herded elephants.
    const herded = a.trace?.frames.some((f) => f.buffed.slice(0, 5).some((v) => v === 1));
    expect(herded).toBe(true);
  });

  it('changes nothing for a species without herd defence', () => {
    const extra = { runs: 6, maxTime: 600 };
    for (const [a, na, b, nb] of [
      ['whiteRhino', 3, 'lion', 12],
      ['trex', 2, 'tiger', 10],
    ] as const) {
      expect(run(matchup(5, a, na, b, nb, extra))).toEqual(run(matchup(4, a, na, b, nb, extra)));
    }
  });
});
