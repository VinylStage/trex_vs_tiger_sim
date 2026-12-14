import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../src/i18n/dictionaries';
import { sm } from '../src/share/messages';

/*
 * A seed is never shown bare on a general screen (#341, audit F-14): Simple and /r/ say what it
 * is for, and the result page keeps it out of the headline line.
 */
describe('seed wording', () => {
  it('keeps the seed out of the /r/ run line and explains it in the snapshot note', () => {
    for (const lang of ['ko', 'en'] as const) {
      expect(sm(lang, 'result.runs', { n: '500' })).not.toMatch(/seed|시드/i);
      const note = sm(lang, 'result.snapshot', { seed: '42' });
      expect(note).toContain('42');
      expect(note).toMatch(lang === 'ko' ? /다시 만드는 번호/ : /reproduces/);
    }
  });

  it('explains the seed in the Simple details line', () => {
    expect(DICTIONARIES.ko['simple.basis']).toMatch(/시드 \{seed\}\(같은 결과를 다시 만드는 번호/);
    expect(DICTIONARIES.en['simple.basis']).toMatch(/Seed \{seed\} is the number that reproduces/);
  });
});
