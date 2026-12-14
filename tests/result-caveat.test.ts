import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sm } from '../src/share/messages';

/*
 * The /r/ page states the model's caveat right under the win share, with a link to the model page
 * (#343, audit F-16), instead of a footnote below the card.
 */
describe('result page caveat', () => {
  it('says the result is a toy model and not a prediction, in both languages', () => {
    expect(sm('ko', 'result.disclaimer')).toBe(
      '교육용 장난감 모델입니다. 실제 싸움의 예측이 아닙니다.',
    );
    expect(sm('en', 'result.disclaimer')).toBe(
      'Educational toy model. Not a prediction of a real fight.',
    );
    expect(sm('ko', 'result.disclaimerLink')).toBe('모델의 가정 보기');
    expect(sm('en', 'result.disclaimerLink')).toBe('See the model’s assumptions');
  });

  it('renders the caveat before the matchup and links it to the model page', () => {
    const src = readFileSync(new URL('../src/share/result-page.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/link\(t\('result\.disclaimerLink'\), pagePath\('model', lang\)/);
    expect(src).toMatch(/root\.replaceChildren\(\s*tags,\s*disclaimer,\s*matchup/);
    expect(src).not.toContain("'rp-disclaimer', t('result.disclaimer')");
  });
});
