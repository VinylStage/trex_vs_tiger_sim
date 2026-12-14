import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * The simulator loads Pretendard after its first paint (#332). A static import puts the
 * @font-face rules in the page's render CSS, and the Hangul subsets then compete with the
 * app's JavaScript for bandwidth, which delayed the first render of /play/ (docs/PERFORMANCE.md).
 */

const main = readFileSync(fileURLToPath(new URL('../src/main.ts', import.meta.url)), 'utf8');
const app = readFileSync(fileURLToPath(new URL('../src/ui/app.ts', import.meta.url)), 'utf8');
const FONT_CSS = './assets/fonts/pretendard/pretendard-variable-dynamic-subset.css';

describe('web font loading on /play/ (#332)', () => {
  it('does not import Pretendard statically', () => {
    expect(main).not.toMatch(/^import\s+['"][^'"]*pretendard-variable-dynamic-subset\.css['"]/m);
  });

  it('links Pretendard by URL after the first paint', () => {
    // `?url` keeps the stylesheet out of the module graph: a dynamic import() split it into a
    // JavaScript chunk that every content page then loaded as well.
    expect(main).toContain(`from '${FONT_CSS}?url';`);
    expect(main).toMatch(/requestAnimationFrame\(/);
  });

  it('keeps the size-adjusted fallback face static', () => {
    expect(main).toMatch(/^import\s+'\.\/assets\/fonts\/pretendard-fallback\.css';/m);
  });

  it('redraws canvas text when the late faces finish loading', () => {
    // `document.fonts.ready` can settle before the stylesheet is linked.
    expect(app).toContain("document.fonts?.addEventListener('loadingdone', redrawCanvasText)");
  });
});
