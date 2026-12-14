import { describe, expect, it } from 'vitest';
import { LIMITS } from '../src/sim/config';
import {
  FREE_LIMITS,
  defaultFreeConfig,
  freeMaxRunsFor,
  sanitizeFreeConfig,
} from '../src/sim/free/config';
import { FREE_PRESETS, PRESET_LIMITS, presetConfig, readyPresets } from '../src/sim/free/presets';
import { FREE_SPECIES, FREE_SPECIES_IDS } from '../src/sim/free/species';
import {
  withBuffSwitch,
  withNumber,
  withSideCount,
  withSideSpecies,
} from '../src/ui/free-form-model';
import { freeConfigFromHash, hashFromFreeConfig } from '../src/ui/share-free';
import {
  COUNT_CHIPS,
  armLinkSeed,
  countChips,
  defaultSimpleConfig,
  freshSeed,
  hasHiddenEdits,
  matchingPreset,
  presetShown,
  SIMPLE_PRESETS_SHOWN,
  simpleCanShow,
  simpleKeepsAddress,
  simpleLongRun,
  SIMPLE_LONG_RUN_WORK,
  simpleRunConfig,
  simpleRuns,
  withRequestedRuns,
} from '../src/ui/simple-model';
import { en } from '../src/i18n/en';
import { ko } from '../src/i18n/ko';

/* Simple mode on the play page (docs/design/RENEWAL-1.0.md §3.2, #146): the pure part. */

describe('preset cards (#335)', () => {
  it('show the first six, and all of them once "show all" is on', () => {
    const shown = readyPresets().filter((_, k) => presetShown(k, false, false));
    expect(SIMPLE_PRESETS_SHOWN).toBe(6);
    expect(shown).toHaveLength(Math.min(6, readyPresets().length));
    expect(readyPresets().every((_, k) => presetShown(k, false, true))).toBe(true);
  });

  it('keep the picked preset in view when it is past the first six', () => {
    expect(presetShown(SIMPLE_PRESETS_SHOWN, false, false)).toBe(false);
    expect(presetShown(SIMPLE_PRESETS_SHOWN, true, false)).toBe(true);
  });
});

describe('count chips', () => {
  it('are the design’s 1 · 2 · 5 · 10 · 50 · 100 · 1,000, all within the side cap', () => {
    expect(COUNT_CHIPS).toEqual([1, 2, 5, 10, 50, 100, 1000]);
    for (const n of COUNT_CHIPS) expect(n).toBeLessThanOrEqual(FREE_LIMITS.sideCount[1]);
  });

  it.each(FREE_SPECIES_IDS)('%s: stop at 100 for a social species (R4), else reach 1,000', (sp) => {
    const chips = countChips(sp);
    if (FREE_SPECIES[sp].social) {
      expect(Math.max(...chips)).toBe(PRESET_LIMITS.socialCount);
      expect(chips).not.toContain(1000);
    } else {
      expect(chips).toEqual([...COUNT_CHIPS]);
    }
  });
});

describe('simple run config', () => {
  it('keeps species and counts, takes the seed and resets everything Simple does not show', () => {
    let c = defaultFreeConfig();
    c = withSideSpecies(c, 0, 'wolf');
    c = withSideCount(c, 0, 8);
    c = withSideSpecies(c, 1, 'brownBear');
    c = withBuffSwitch(c, 'relief', false);
    c = withNumber(c, 'runs', 120);
    c = withNumber(c, 'arenaSize', 300);
    const r = simpleRunConfig(c, 12345);
    expect(r.sides.map((s) => [s.species, s.count])).toEqual([
      ['wolf', 8],
      ['brownBear', 1],
    ]);
    expect(r.seed).toBe(12345);
    const expected = sanitizeFreeConfig({
      mv: c.mv,
      sides: [
        { species: 'wolf', count: 8 },
        { species: 'brownBear', count: 1 },
      ],
      seed: 12345,
    });
    expect(r).toEqual(expected);
    expect(r.packBuff.relief).toBe(true);
    expect(r.arenaSize).toBe(defaultFreeConfig().arenaSize);
  });

  it('lets the work budget lower the run count of a large matchup', () => {
    let c = defaultSimpleConfig();
    c = withSideCount(withSideSpecies(c, 0, 'wolf'), 0, 5000);
    c = withSideCount(withSideSpecies(c, 1, 'tiger'), 1, 500);
    const r = simpleRunConfig(c, 1);
    expect(freeMaxRunsFor(r)).toBeLessThan(defaultFreeConfig().runs);
    expect(r.runs).toBe(freeMaxRunsFor(r));
  });

  it('is what a preset opens with that seed, for every shown preset', () => {
    for (const p of readyPresets()) {
      expect(simpleRunConfig(presetConfig(p), 77)).toEqual(presetConfig(p, 77));
    }
  });

  it('survives a v3 link unchanged, seed included (R3: the link reproduces the run)', () => {
    const r = simpleRunConfig(defaultSimpleConfig(), 4_000_000_000);
    expect(freeConfigFromHash(hashFromFreeConfig(r))).toEqual(r);
  });
});

describe('presets in Simple mode', () => {
  it('finds the shown preset a config matches, and none for other counts', () => {
    for (const p of readyPresets()) expect(matchingPreset(presetConfig(p))?.id).toBe(p.id);
    const off = withSideCount(defaultSimpleConfig(), 0, 2);
    expect(matchingPreset(off)).toBeUndefined();
  });

  it('never shows a held preset', () => {
    for (const p of readyPresets()) expect(p.hold).toBeUndefined();
    // Model 3 released every hold (#230); the rule still holds for any preset put on hold later.
    expect(readyPresets().map((p) => p.id)).toEqual(
      FREE_PRESETS.filter((p) => p.hold === undefined).map((p) => p.id),
    );
  });

  it('lands on the lion vs tiger preset', () => {
    expect(matchingPreset(defaultSimpleConfig())?.id).toBe('lion-tiger');
    expect(hasHiddenEdits(defaultSimpleConfig())).toBe(false);
  });
});

describe('hidden edits', () => {
  it('are reported for Advanced edits Simple would not run, never for the seed', () => {
    const c = defaultSimpleConfig();
    expect(hasHiddenEdits(withNumber(c, 'seed', 99))).toBe(false);
    expect(hasHiddenEdits(withSideSpecies(c, 1, 'wolf'))).toBe(false);
    expect(hasHiddenEdits(withNumber(c, 'runs', 50))).toBe(true);
    expect(hasHiddenEdits(withBuffSwitch(withSideSpecies(c, 0, 'wolf'), 'focus', false))).toBe(
      true,
    );
  });

  it('run a preset at its own run count; a link at the earlier 500 opens the free form (#254)', () => {
    const p = FREE_PRESETS.find((q) => q.id === 'trex-erectus-100');
    expect(p?.runs).toBe(300);
    const c = presetConfig(p as (typeof FREE_PRESETS)[number]);
    expect(simpleRuns(c)).toBe(300);
    expect(simpleRunConfig(c, 7).runs).toBe(300);
    expect(simpleCanShow(c)).toBe(true);
    // A Simple link written before #254 carries 500 runs: it reproduces in the free form.
    const old = sanitizeFreeConfig({ ...c, runs: 500 });
    expect(old.runs).toBe(500);
    expect(simpleCanShow(old)).toBe(false);
    expect(freeConfigFromHash(hashFromFreeConfig(old))).toEqual(old);
  });
});

describe('fresh seed', () => {
  it('maps [0, 1) onto the whole seed range', () => {
    expect(freshSeed(() => 0)).toBe(LIMITS.seed[0]);
    expect(freshSeed(() => 0.999_999_999_9)).toBe(LIMITS.seed[1]);
    expect(freshSeed(() => 0.5)).toBe(2 ** 31);
  });

  it('draws from crypto by default, an integer in range', () => {
    const seeds = new Set(Array.from({ length: 20 }, () => freshSeed()));
    for (const s of seeds) {
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(LIMITS.seed[0]);
      expect(s).toBeLessThanOrEqual(LIMITS.seed[1]);
    }
    expect(seeds.size).toBeGreaterThan(1);
  });
});

describe('Simple mode words', () => {
  const keys = (d: Record<string, string>): string[] =>
    Object.keys(d).filter((k) => k.startsWith('simple.') || k.startsWith('view.'));

  it('exist in both languages with the same keys', () => {
    expect(keys(ko).length).toBeGreaterThan(0);
    expect(keys(en)).toEqual(keys(ko));
  });

  it('use neutral words only (CONTRIBUTING.md content framing rules)', () => {
    const banned = /학살|도륙|피|잔혹|죽|사망|massacre|gore|blood|kill|dead|death|die/i;
    for (const d of [ko, en] as Record<string, string>[]) {
      for (const k of keys(d)) expect(d[k], k).not.toMatch(banned);
    }
  });
});

describe('long-run note (#347)', () => {
  const vs = (a: number, b: number) =>
    withSideCount(
      withSideCount(
        withSideSpecies(withSideSpecies(defaultSimpleConfig(), 0, 'trex'), 1, 'tiger'),
        0,
        a,
      ),
      1,
      b,
    );

  it('stays off for small match-ups and the default', () => {
    expect(simpleLongRun(defaultSimpleConfig())).toBe(false);
    expect(simpleLongRun(vs(10, 100))).toBe(false);
  });

  it('appears from 150,000 animal-runs, the audit case included', () => {
    expect(SIMPLE_LONG_RUN_WORK).toBe(150_000);
    expect(simpleLongRun(vs(10, 289))).toBe(false);
    expect(simpleLongRun(vs(10, 290))).toBe(true);
    expect(simpleLongRun(vs(10, 1000))).toBe(true);
  });

  it('counts the runs the budget leaves, which still warn at the largest counts', () => {
    const c = vs(1, 5000);
    expect(simpleRunConfig(c, 1).runs).toBeLessThan(simpleRuns(c));
    expect(simpleLongRun(c)).toBe(true);
  });

  it('has words in both languages', () => {
    expect(ko['simple.longRun']).toContain('취소');
    expect(en['simple.longRun']).toContain('Cancel');
  });
});

describe('run count after the work budget lowered it (#146 review)', () => {
  it('comes back when the counts shrink, with no false hidden-edits note', () => {
    let c = defaultSimpleConfig();
    c = withSideCount(withSideSpecies(c, 0, 'wolf'), 0, 5000);
    c = withSideCount(withSideSpecies(c, 1, 'tiger'), 1, 500);
    const requested = simpleRuns(c);
    const ran = simpleRunConfig(c, 9);
    expect(ran.runs).toBeLessThan(requested);
    // The sanitizer alone keeps the lowered count when the counts shrink…
    const shrunk = withSideCount(withSideCount(ran, 0, 1), 1, 1);
    expect(shrunk.runs).toBe(ran.runs);
    expect(hasHiddenEdits(shrunk)).toBe(true);
    // …Simple edits re-apply the requested count instead.
    const next = withRequestedRuns(shrunk, requested);
    expect(next.runs).toBe(defaultFreeConfig().runs);
    expect(hasHiddenEdits(next)).toBe(false);
    expect(next.seed).toBe(9);
  });

  it('still lowers the requested count as far as large counts need', () => {
    let c = defaultSimpleConfig();
    c = withSideCount(withSideSpecies(c, 0, 'wolf'), 0, 5000);
    c = withSideCount(withSideSpecies(c, 1, 'tiger'), 1, 500);
    const r = withRequestedRuns(c, 500);
    expect(r.runs).toBe(freeMaxRunsFor(r));
  });
});

describe('cold address (#146 review)', () => {
  it.each(['', '#', '#main', '#faq'])('a cold Simple page leaves %j alone until linked', (hash) => {
    expect(simpleKeepsAddress(hash, false)).toBe(true);
    expect(simpleKeepsAddress(hash, true)).toBe(false);
  });

  it('writes an address that already holds app state', () => {
    for (const hash of ['#s=abc', '#chk=x', '#TVT3-abc']) {
      expect(simpleKeepsAddress(hash, false)).toBe(false);
    }
  });
});

describe('which configs a Simple link may mark (#154)', () => {
  it('every Simple run config, for every shown preset and a budget-lowered matchup', () => {
    for (const p of readyPresets())
      expect(simpleCanShow(simpleRunConfig(presetConfig(p), 5)), p.id).toBe(true);
    let big = withSideCount(withSideSpecies(defaultSimpleConfig(), 0, 'wolf'), 0, 5000);
    big = withSideCount(withSideSpecies(big, 1, 'tiger'), 1, 500);
    const ran = simpleRunConfig(big, 77);
    expect(ran.runs).toBeLessThan(defaultFreeConfig().runs);
    expect(simpleCanShow(ran)).toBe(true);
  });

  it('Simple edits (species, counts, presets) and the seed keep it showable', () => {
    const c = defaultSimpleConfig();
    expect(simpleCanShow(withNumber(c, 'seed', 99))).toBe(true);
    expect(simpleCanShow(withSideCount(withSideSpecies(c, 1, 'hyena'), 1, 3))).toBe(true);
  });

  it('any edit only Advanced can make does not: the link then opens the free form', () => {
    const c = simpleRunConfig(defaultSimpleConfig(), 5);
    expect(simpleCanShow(withNumber(c, 'runs', 50))).toBe(false);
    expect(simpleCanShow(withNumber(c, 'maxTime', 30))).toBe(false);
    expect(simpleCanShow(withNumber(c, 'individualCV', 0.3))).toBe(false);
    expect(simpleCanShow(withBuffSwitch(withSideSpecies(c, 0, 'wolf'), 'focus', false))).toBe(
      false,
    );
  });

  it('keeps the link-seed note in both languages, with the seed placeholder', () => {
    expect(ko['simple.linkSeedNote']).toContain('{seed}');
    expect(en['simple.linkSeedNote']).toContain('{seed}');
  });
});

describe('the link seed is armed only on a fresh open (#154 review)', () => {
  it('arms on a navigation (or when the browser does not say), not on reload or back/forward', () => {
    expect(armLinkSeed('navigate', false)).toBe(true);
    expect(armLinkSeed('prerender', false)).toBe(true);
    expect(armLinkSeed(undefined, false)).toBe(true);
    expect(armLinkSeed('reload', false)).toBe(false);
    expect(armLinkSeed('back_forward', false)).toBe(false);
  });

  it('does not arm on the language fallback (opened from a play page)', () => {
    expect(armLinkSeed('navigate', true)).toBe(false);
  });
});
