import { describe, expect, it } from 'vitest';
import { configCode } from '../src/share/config-code';
import { sm } from '../src/share/messages';
import { defaultConfig } from '../src/sim/config';
import { FREE_MODEL_VERSION, defaultFreeConfig } from '../src/sim/free/config';
import { importErrorText, readImport } from '../src/ui/config-import';
import { withSideCount, withSideSpecies } from '../src/ui/free-form-model';
import { hashFromConfig } from '../src/ui/share';
import { freeConfigCode, hashFromFreeConfig } from '../src/ui/share-free';

/*
 * "설정 불러오기" of the free form (#348, audit F-23): what pasted text loads, and errors that say
 * which format to paste.
 */

const FREE = withSideCount(withSideSpecies(defaultFreeConfig(), 1, 'wolf'), 1, 6);
const CLASSIC = { ...defaultConfig(), heavyCount: 2, packCount: 30, seed: 9 };
const b64 = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url');

describe('readImport', () => {
  it('reads a TVT3- code and a v3 link as a free config', () => {
    for (const text of [
      freeConfigCode(FREE),
      freeConfigCode(FREE).replace('TVT3-', 'tvt3-'),
      `https://trex-vs-tiger.vinylims.com/play/${hashFromFreeConfig(FREE)}`,
    ]) {
      expect(readImport(text)).toEqual({ kind: 'free', config: FREE });
    }
  });

  it('reads a TVT2- code and a v2 link as a classic config', () => {
    for (const text of [
      configCode(CLASSIC),
      `https://trex-vs-tiger.vinylims.com/play/${hashFromConfig(CLASSIC)}`,
    ]) {
      expect(readImport(text)).toEqual({ kind: 'classic', config: CLASSIC });
    }
  });

  it('refuses a newer model instead of loading its defaults', () => {
    const newer = `TVT3-${b64({ v: 3, m: 'free', mv: FREE_MODEL_VERSION + 1 })}`;
    expect(readImport(newer)).toEqual({ kind: 'error', error: 'newerModel' });
  });

  it('names what is wrong with other text', () => {
    expect(readImport('')).toEqual({ kind: 'error', error: 'empty' });
    expect(readImport('TVT2-@@@')).toEqual({ kind: 'error', error: 'alphabet' });
    expect(readImport('TVT2-abc')).toEqual({ kind: 'error', error: 'json' });
    expect(readImport(`TVT2-${b64([1])}`)).toEqual({ kind: 'error', error: 'shape' });
    expect(readImport('https://example.com/play/#main')).toEqual({
      kind: 'error',
      error: 'noPayload',
    });
  });
});

describe('importErrorText', () => {
  it.each(['ko', 'en'] as const)('adds the format to paste to shape errors (%s)', (lang) => {
    const format = sm(lang, 'xfer.err.format');
    for (const e of ['alphabet', 'json', 'shape', 'noPayload'] as const) {
      expect(importErrorText(e, lang)).toBe(`${sm(lang, `xfer.err.${e}`)} ${format}`);
    }
    for (const e of ['empty', 'length', 'app', 'newerModel'] as const) {
      expect(importErrorText(e, lang)).toBe(sm(lang, `xfer.err.${e}`));
    }
    expect(format).toContain('TVT3-');
    expect(format).toContain('#s=');
  });
});
