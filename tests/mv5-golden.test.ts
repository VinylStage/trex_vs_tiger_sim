import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FREE_CASES_MV5, captureFree, captureMath, type Mv2Golden } from './mv2-golden-capture';

/**
 * Golden fixture of free `mv` 5 (#167, #72): the free _H. erectus_ hit scales its morale effect
 * once, with re-sourced morale (docs/SPECIES.md §4.10), and elephants, buffalo and woolly mammoths
 * get herd defence (docs/MODEL.md §3.11). Classic stays at model 3, pinned by
 * tests/mv3-golden.test.ts, so this golden has free cases only. Like every golden it must never be
 * regenerated. The same fixture is checked under JavaScriptCore by `npm run test:jsc`
 * (scripts/cross-engine/check-goldens.mjs).
 *
 * The fixture is written only when it does not exist yet (`CAPTURE_MV5_GOLDEN=<label>`).
 */

const FIXTURE = new URL('./fixtures/mv5-golden.json', import.meta.url);

if (process.env['CAPTURE_MV5_GOLDEN'] && !existsSync(FIXTURE)) {
  const { captureAllMv5 } = await import('./mv2-golden-capture');
  writeFileSync(
    FIXTURE,
    `${JSON.stringify(captureAllMv5(process.env['CAPTURE_MV5_GOLDEN']), null, 1)}\n`,
  );
}

const golden = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Mv2Golden;

describe(`free model 5 reproduces bit-identically (golden from ${golden.capturedFrom})`, () => {
  it('has every case, and no classic case', () => {
    expect(golden.free.map((c) => c.name)).toEqual(FREE_CASES_MV5.map((c) => c.name));
    expect(golden.classic).toEqual([]);
  });

  it('deterministic math and Rng.normal()', () => {
    expect(captureMath()).toEqual(golden.math);
  });

  it.each(golden.free.map((g, i) => [g.name, g, FREE_CASES_MV5[i]] as const))(
    'free: %s',
    (_, g, c) => {
      expect(captureFree(g.name, g.input, c?.opts, 5)).toEqual(g);
    },
    120_000,
  );

  it('equals model 4 wherever neither the hominin nor a herd is involved', async () => {
    const { FREE_CASES_MV4 } = await import('./mv2-golden-capture');
    const mv4 = JSON.parse(
      readFileSync(new URL('./fixtures/mv4-golden.json', import.meta.url), 'utf8'),
    ) as Mv2Golden;
    expect(FREE_CASES_MV4.length).toBe(mv4.free.length);
    const involved = (input: Record<string, unknown>): boolean =>
      JSON.stringify(input['sides']).match(/homoErectus|elephant|buffalo|mammoth/) !== null;
    mv4.free.forEach((g, i) => {
      const now = golden.free[i];
      if (involved(g.input)) return;
      expect(now?.summaries, g.name).toEqual(g.summaries);
      expect(now?.traceHash, g.name).toBe(g.traceHash);
    });
    // The hominin cases of model 3 and 4 do change.
    const changed = mv4.free.filter(
      (g, i) =>
        JSON.stringify(g.input).includes('homoErectus') &&
        JSON.stringify(g.summaries) !== JSON.stringify(golden.free[i]?.summaries),
    );
    expect(changed.length).toBeGreaterThan(0);
  });
});
