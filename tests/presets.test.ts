import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../src/i18n/dictionaries';
import { MAX_WORK, defaultConfig } from '../src/sim/config';
import { aggregateFree, routShare } from '../src/sim/free/aggregate';
import { FREE_MODEL_VERSION, freeWorkEstimate, sanitizeFreeConfig } from '../src/sim/free/config';
import { runAllFree } from '../src/sim/free/montecarlo';
import {
  FREE_PRESETS,
  PRESET_LIMITS,
  isCloseShare,
  presetConfig,
  presetProblems,
  readyPresets,
  type FreePreset,
  type PresetMeasure,
} from '../src/sim/free/presets';
import { FREE_SPECIES, FREE_SPECIES_IDS } from '../src/sim/free/species';
import { isHeavySpecies, isPackSpecies } from '../src/sim/species';
import { bannedIn } from './banned-words';

/**
 * Simple-mode presets (docs/PRESETS.md, docs/design/RENEWAL-1.0.md §3.2 and §6): the registry,
 * the measured fixture, the rout check and the banned-words check.
 *
 * Unlike the goldens, the fixture is expected to change with the model: a model change shows up
 * as a fixture diff that the owner reviews. There is one fixture per model version (`mv`,
 * ADR-0008): the presets keep reproducing under every model a link can name, and only the newest
 * model, the one Simple mode runs, must pass the checks. `UPDATE_PRESET_FIXTURE=1` rewrites only
 * the newest model's fixture, together with a change of that model; older ones are never
 * rewritten (`preset-shares.json` is model 1, #169/#197 added `preset-shares-mv2.json`, #230
 * `preset-shares-mv3.json`, #237 `preset-shares-mv4.json`, #167/#72 `preset-shares-mv5.json`).
 */

const FIXTURES: Readonly<Record<number, URL>> = {
  1: new URL('./fixtures/preset-shares.json', import.meta.url),
  2: new URL('./fixtures/preset-shares-mv2.json', import.meta.url),
  3: new URL('./fixtures/preset-shares-mv3.json', import.meta.url),
  4: new URL('./fixtures/preset-shares-mv4.json', import.meta.url),
  5: new URL('./fixtures/preset-shares-mv5.json', import.meta.url),
};
const FIXTURE = FIXTURES[FREE_MODEL_VERSION] as URL;
/** The default seed, and fewer runs than the default 500 so the check stays fast (PRESETS.md). */
const SEED = defaultConfig().seed;
const RUNS = 200;

interface FixtureRow {
  id: string;
  matchup: string;
  wins: [number, number, number];
  share: { a: number; b: number; draw: number };
  medianS: number;
  /** null when no run was decided (JSON has no NaN). */
  rout: number | null;
  close: boolean;
}

interface Fixture {
  seed: number;
  runs: number;
  presets: FixtureRow[];
}

function measure(p: FreePreset, mv = FREE_MODEL_VERSION): FixtureRow {
  const c = sanitizeFreeConfig({ ...presetConfig(p, undefined, mv), seed: SEED, runs: RUNS });
  const { summaries } = runAllFree(c);
  const agg = aggregateFree(c, summaries);
  const rout = routShare(summaries);
  const share = { a: agg.pA.p, b: agg.pB.p, draw: agg.pDraw.p };
  return {
    id: p.id,
    matchup: `${p.a.sp} ${String(p.a.n)} v ${p.b.sp} ${String(p.b.n)}`,
    wins: [agg.aWins, agg.bWins, agg.draws],
    share,
    medianS: agg.duration.p50,
    rout: Number.isNaN(rout) ? null : rout,
    close: isCloseShare(share),
  };
}

const toMeasure = (r: FixtureRow): PresetMeasure => ({
  ...r.share,
  medianS: r.medianS,
  rout: r.rout ?? NaN,
});

if (process.env['UPDATE_PRESET_FIXTURE']) {
  const fixture: Fixture = { seed: SEED, runs: RUNS, presets: FREE_PRESETS.map((p) => measure(p)) };
  writeFileSync(FIXTURE, `${JSON.stringify(fixture, null, 1)}\n`);
}

const fixtureOf = (mv: number): Fixture =>
  JSON.parse(readFileSync(FIXTURES[mv] as URL, 'utf8')) as Fixture;
const fixture = fixtureOf(FREE_MODEL_VERSION);
const rowOf = (p: FreePreset, f: Fixture = fixture): FixtureRow => {
  const r = f.presets.find((x) => x.id === p.id);
  if (!r) throw new Error(`no fixture row for ${p.id}`);
  return r;
};

describe('preset registry', () => {
  it('has unique, stable-looking ids and unique names', () => {
    const ids = FREE_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    for (const lang of ['ko', 'en'] as const) {
      const names = FREE_PRESETS.map((p) => p.name[lang]);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it.each(FREE_PRESETS.map((p) => [p.id, p] as const))(
    '%s survives sanitizeFreeConfig unchanged and fits the work budget',
    (_, p) => {
      const c = presetConfig(p);
      expect(c.sides.map((s) => [s.species, s.count])).toEqual([
        [p.a.sp, p.a.n],
        [p.b.sp, p.b.n],
      ]);
      expect(c.runs).toBe(p.runs ?? defaultConfig().runs);
      expect(freeWorkEstimate(c)).toBeLessThanOrEqual(MAX_WORK);
      expect(presetConfig(p, 7).seed).toBe(7);
    },
  );

  it('keeps a social side within the preset limit', () => {
    for (const p of FREE_PRESETS) {
      for (const s of [p.a, p.b]) {
        if (FREE_SPECIES[s.sp].social) expect(s.n, p.id).toBeLessThanOrEqual(100);
      }
    }
    expect(PRESET_LIMITS.socialCount).toBe(100);
  });

  it('tags mirror matches and every H. erectus preset as such', () => {
    for (const p of FREE_PRESETS) {
      expect(p.tags.includes('mirror'), p.id).toBe(p.a.sp === p.b.sp);
      const erectus = p.a.sp === 'homoErectus' || p.b.sp === 'homoErectus';
      expect(p.tags.includes('thought-experiment'), p.id).toBe(erectus);
    }
  });

  it('documents every override and hold, and an override only loosens a limit', () => {
    for (const p of FREE_PRESETS) {
      if (p.check) {
        expect(p.check.reason.length, p.id).toBeGreaterThan(40);
        expect(p.check.maxRoutShare ?? 1, p.id).toBeGreaterThanOrEqual(PRESET_LIMITS.maxRoutShare);
        expect(p.check.minMedianS ?? 0, p.id).toBeLessThanOrEqual(PRESET_LIMITS.minMedianS);
      }
      if (p.hold !== undefined) expect(p.hold.length, p.id).toBeGreaterThan(40);
    }
  });

  it('shows only presets that are not on hold', () => {
    expect(readyPresets().map((p) => p.id)).toEqual(
      FREE_PRESETS.filter((p) => !p.hold).map((p) => p.id),
    );
    expect(readyPresets().length).toBeGreaterThan(0);
  });

  it('shows at least one preset in Simple mode for every species added after the free model', () => {
    // RENEWAL-1.0 §5.3 step 8: a new species ships with a ready preset (docs/SPECIES.md §11.5).
    const freeOnly = FREE_SPECIES_IDS.filter((id) => !isHeavySpecies(id) && !isPackSpecies(id));
    expect(freeOnly).toEqual(
      expect.arrayContaining([
        'polarBear',
        'hippo',
        'raptor',
        'whiteRhino',
        'spinosaurus',
        'triceratops',
      ]),
    );
    for (const id of freeOnly) {
      expect(
        readyPresets().some((p) => p.a.sp === id || p.b.sp === id),
        id,
      ).toBe(true);
    }
  });
});

describe('preset checks', () => {
  const base: FreePreset = {
    id: 'x',
    name: { ko: 'x', en: 'x' },
    a: { sp: 'tiger', n: 1 },
    b: { sp: 'brownBear', n: 1 },
    tags: [],
    why: { ko: 'x', en: 'x' },
  };
  const ok: PresetMeasure = { a: 0.2, b: 0.8, draw: 0, medianS: 40, rout: 0.5 };

  it('fails a short battle and a rout over the limit, and passes the edges', () => {
    expect(presetProblems(base, ok)).toEqual([]);
    expect(presetProblems(base, { ...ok, medianS: 29.9 })).toEqual(['short']);
    expect(presetProblems(base, { ...ok, medianS: 30 })).toEqual([]);
    expect(presetProblems(base, { ...ok, rout: 0.91 })).toEqual(['rout']);
    expect(presetProblems(base, { ...ok, rout: 0.9 })).toEqual([]);
    expect(presetProblems(base, { ...ok, rout: NaN })).toEqual([]);
  });

  it('accepts what a documented override allows', () => {
    const p = { ...base, check: { maxRoutShare: 1, minMedianS: 20, reason: 'r' } };
    expect(presetProblems(p, { ...ok, medianS: 21, rout: 1 })).toEqual([]);
    expect(presetProblems(p, { ...ok, medianS: 19 })).toEqual(['short']);
  });

  it('assigns close from the measurement, never by hand', () => {
    expect(isCloseShare({ a: 0.35, b: 0.65 })).toBe(true);
    expect(isCloseShare({ a: 0.34, b: 0.66 })).toBe(false);
    const close = { ...ok, a: 0.5, b: 0.5 };
    expect(presetProblems(base, close)).toEqual(['close-tag']);
    expect(presetProblems({ ...base, tags: ['close'] }, close)).toEqual([]);
    expect(presetProblems({ ...base, tags: ['close'] }, ok)).toEqual(['close-tag']);
  });

  it('fails a social side over the preset limit', () => {
    const p = { ...base, b: { sp: 'wolf' as const, n: 101 } };
    expect(presetProblems(p, ok)).toEqual(['social-count']);
    expect(presetProblems({ ...p, b: { sp: 'tiger' as const, n: 1000 } }, ok)).toEqual([]);
  });
});

describe(`preset fixture (seed ${String(fixture.seed)}, ${String(fixture.runs)} runs each)`, () => {
  it('was measured at the documented seed and run count, for every preset in order', () => {
    expect([fixture.seed, fixture.runs]).toEqual([SEED, RUNS]);
    expect(fixture.presets.map((r) => r.id)).toEqual(FREE_PRESETS.map((p) => p.id));
  });

  it.each(FREE_PRESETS.map((p) => [p.id, p] as const))(
    '%s: the free engine reproduces the fixture',
    (_, p) => {
      expect(measure(p)).toEqual(rowOf(p));
    },
    // Model 3 battles run until a side is out (#230): the elephants and the pride take ~1 min.
    300_000,
  );

  it('keeps a fixture for every model version a link can name', () => {
    expect(Object.keys(FIXTURES).map(Number)).toEqual(
      Array.from({ length: FREE_MODEL_VERSION }, (_, i) => i + 1),
    );
  });

  // Older models: every preset still reproduces its row under the model a link names. Presets
  // added later than a model's fixture have no row there and are skipped.
  for (let mv = 1; mv < FREE_MODEL_VERSION; mv++) {
    const old = fixtureOf(mv);
    it.each(
      FREE_PRESETS.filter((p) => old.presets.some((r) => r.id === p.id)).map(
        (p) => [p.id, p] as const,
      ),
    )(
      `%s: model ${String(mv)} still reproduces its fixture`,
      (_, p) => {
        expect(measure(p, mv)).toEqual(rowOf(p, old));
      },
      300_000,
    );
  }

  it.each(FREE_PRESETS.map((p) => [p.id, p] as const))(
    '%s: carries the measured close tag, and passes the rout check or is on hold and still fails it',
    (_, p) => {
      const row = rowOf(p);
      const problems = presetProblems(p, toMeasure(row));
      // The close tag follows the fixture for every preset, held or not: never chosen by hand.
      expect(p.tags.includes('close')).toBe(row.close);
      expect(problems).not.toContain('close-tag');
      if (p.hold === undefined) {
        expect(problems).toEqual([]);
      } else {
        // A hold names the rout check (short or rout), so it must still fail that check, not just
        // any check: a held preset whose median and rout share now pass fails here until released.
        expect(problems.filter((x) => x === 'short' || x === 'rout')).not.toEqual([]);
      }
    },
  );
});

// ---------- banned words (design §1.2, §4.5; CONTRIBUTING.md content framing rules) ----------

const presetTexts = (p: FreePreset): string[] => [
  p.name.ko,
  p.name.en,
  p.why.ko,
  p.why.en,
  ...(p.check ? [p.check.reason] : []),
  ...(p.hold === undefined ? [] : [p.hold]),
];

describe('banned words', () => {
  it.each(FREE_PRESETS.map((p) => [p.id, p] as const))(
    '%s uses no gore, death or betting words, titles, platforms or view counts',
    (_, p) => {
      expect(presetTexts(p).map(bannedIn).filter(Boolean)).toEqual([]);
    },
  );

  it('the free result breakdown and rout notice strings pass the same check', () => {
    for (const lang of ['ko', 'en'] as const) {
      const hits = Object.entries(DICTIONARIES[lang])
        .filter(([k]) => k.startsWith('free.stat.') || k.startsWith('free.rout.'))
        .map(([k, v]) => [k, bannedIn(v)] as const)
        .filter(([, m]) => m !== null);
      expect(hits).toEqual([]);
    }
  });

  it('recognises what it rejects, and allows the common nouns presets use', () => {
    for (const s of [
      '동물 월드컵',
      'Jurassic Park',
      'a Godzilla match',
      'Animal Face-Off',
      'Who Would Win?',
      '피를 보지 않고',
      'a dead tiger',
      '베팅',
      'the odds',
      '57.7M views',
      '조회수',
      '《제목》',
      '치지직',
      'the marble roulette',
    ]) {
      expect(bannedIn(s), s).not.toBeNull();
    }
    for (const s of [
      '쥐라기 후기',
      'Late Jurassic',
      '피로',
      '피해',
      '빙하기',
      'glacial-period steppe',
      '숲',
      'Joubert 2006',
      '50/50',
    ]) {
      expect(bannedIn(s), s).toBeNull();
    }
  });
});
