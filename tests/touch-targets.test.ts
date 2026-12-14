import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/*
 * Touch targets and text size (#336, audit F-09; docs/PAGES.md "Touch targets and text size").
 * The rules live in CSS media blocks, so these checks pin them in the stylesheets.
 */
const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of every `@media (pointer: coarse)` block in `css`. */
function coarseBlocks(css: string): string {
  const out: string[] = [];
  let at = css.indexOf('@media (pointer: coarse)');
  while (at !== -1) {
    let i = css.indexOf('{', at) + 1;
    let depth = 1;
    const start = i;
    while (depth > 0 && i < css.length) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      i++;
    }
    out.push(css.slice(start, i - 1));
    at = css.indexOf('@media (pointer: coarse)', i);
  }
  return out.join('\n');
}

/** The declarations of every rule in `block` whose selector list includes `selector`, joined. */
function ruleFor(block: string, selector: string): string {
  const found: string[] = [];
  for (const m of block.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = (m[1] ?? '').split(',').map((s) => s.trim());
    if (sels.includes(selector)) found.push(m[2] ?? '');
  }
  return found.join('\n');
}

describe('touch targets (#336)', () => {
  it('makes the app’s key controls 44 px and form text 16 px on touch screens', () => {
    const coarse = coarseBlocks(read('src/ui/styles.css'));
    for (const sel of [
      '.btn',
      '.btn-small',
      '.btn-chip',
      '.btn-icon',
      'select',
      '.replay-slider',
    ]) {
      expect(ruleFor(coarse, sel), sel).toMatch(/min-height:\s*44px/);
    }
    expect(ruleFor(coarse, "input[type='number']")).toMatch(/font-size:\s*max\(1rem,\s*16px\)/);
    expect(ruleFor(coarse, "input[type='checkbox']")).toMatch(/width:\s*24px/);
  });

  it('makes nav, language switch and /r/ chips 44 px on touch screens', () => {
    expect(ruleFor(coarseBlocks(read('src/ui/site-nav.css')), '.site-nav-link')).toMatch(
      /min-height:\s*44px/,
    );
    expect(ruleFor(coarseBlocks(read('src/pages/site.css')), '.lang-switch')).toMatch(
      /min-height:\s*44px/,
    );
    expect(ruleFor(coarseBlocks(read('src/share/result-page.css')), '.rp-chip')).toMatch(
      /min-height:\s*44px/,
    );
  });

  it('keeps TOC, breadcrumb and footer meta links at least 24 px everywhere', () => {
    const site = read('src/pages/site.css');
    expect(ruleFor(site, '.toc a') + ruleFor(site, '.breadcrumb a')).toMatch(/min-height:\s*24px/);
    const footer = read('src/ui/site-footer.css');
    expect(
      [...footer.matchAll(/\.footer-meta a\s*\{([^}]*)\}/g)].map((m) => m[1]).join(''),
    ).toMatch(/min-height:\s*24px/);
  });

  it('does not shrink phone body text below the reader’s default', () => {
    expect(read('src/pages/site.css')).not.toMatch(/font-size:\s*0\.96875rem/);
  });

  it('lets the play pages use the safe area and keeps Run above the home indicator', () => {
    for (const page of ['play/index.html', 'en/play/index.html']) {
      expect(read(page), page).toMatch(/name="viewport" content="[^"]*viewport-fit=cover/);
    }
    expect(read('src/ui/styles.css')).toMatch(
      /\.run-bar\s*\{\s*padding-bottom:\s*calc\(var\(--pad\) \+ env\(safe-area-inset-bottom, 0px\)\)/,
    );
  });
});
