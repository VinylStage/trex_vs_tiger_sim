import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * The simulator loads Pretendard after its first paint (#332). A static import puts the
 * @font-face rules in the page's render CSS, and the Hangul subsets then compete with the
 * app's JavaScript for bandwidth, which delayed the first render of /play/ (docs/PERFORMANCE.md).
 */

const main = readFileSync(fileURLToPath(new URL('../src/main.ts', import.meta.url)), 'utf8');
const FONT_CSS = './assets/fonts/pretendard/pretendard-variable-dynamic-subset.css';

describe('web font loading on /play/ (#332)', () => {
  it('does not import Pretendard statically', () => {
    expect(main).not.toMatch(/^import\s+['"][^'"]*pretendard-variable-dynamic-subset\.css['"]/m);
  });

  it('imports Pretendard dynamically', () => {
    expect(main).toContain(`import('${FONT_CSS}')`);
  });

  it('keeps the size-adjusted fallback face static', () => {
    expect(main).toMatch(/^import\s+'\.\/assets\/fonts\/pretendard-fallback\.css';/m);
  });
});
