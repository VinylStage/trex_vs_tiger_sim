import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * Type sizes and corner radii come from tokens (#350, audit F-29; docs/BRANDING.md#type-and-radius).
 * Absolute font sizes are `var(--text-*)`; what stays literal is relative (em), fluid (clamp),
 * the 16 px input floor (max) and print (pt). Radii are `var(--radius*)`, a circle (50%), none (0)
 * or the 1 px hairline. The broadcast overlay (fixed 1920 × 1080 canvas in px) and the internal
 * benchmark page are outside the scale.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const EXEMPT = new Set(['src/stream/overlay.css', 'src/bench/bench.css']);

function stylesheets(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return rel.includes('/fonts') ? [] : stylesheets(rel);
    return e.name.endsWith('.css') && !EXEMPT.has(rel) ? [rel] : [];
  });
}

/** `property: value` declarations of a stylesheet, comments removed. */
function declarations(css: string, property: string): string[] {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = new RegExp(`(?:^|[;{\\s])${property}\\s*:\\s*([^;{}]*)`, 'g');
  return [...code.matchAll(re)].map((m) => (m[1] ?? '').trim());
}

const FONT_SIZE_OK =
  /^(?:var\(--text-(?:xs|sm|md|base|lg|xl)\)|[\d.]+em|clamp\(.+\)|max\(1rem, 16px\)|\d+pt)$/;
const RADIUS_OK = /^(?:(?:var\(--radius(?:-small|-tiny|-pill)?\)|0|50%|1px)\s*)+$/;

const TOKENS = [
  '--radius',
  '--radius-small',
  '--radius-pill',
  '--radius-tiny',
  '--text-xs',
  '--text-sm',
  '--text-md',
  '--text-base',
  '--text-lg',
  '--text-xl',
];

function rootTokens(file: string): Record<string, string> {
  const css = readFileSync(join(ROOT, file), 'utf8');
  const root = /^:root\s*\{([^}]*)\}/m.exec(css)?.[1] ?? '';
  const out: Record<string, string> = {};
  for (const m of root.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
    out[m[1] ?? ''] = (m[2] ?? '').trim();
  return out;
}

describe('type and radius tokens', () => {
  const files = stylesheets('src');

  it('finds the stylesheets', () => {
    expect(files).toContain('src/ui/styles.css');
    expect(files).toContain('src/pages/site.css');
    expect(files.length).toBeGreaterThan(10);
  });

  it('sets every absolute font size from the type scale', () => {
    const bad = files.flatMap((f) =>
      declarations(readFileSync(join(ROOT, f), 'utf8'), 'font-size')
        .filter((v) => !FONT_SIZE_OK.test(v))
        .map((v) => `${f}: ${v}`),
    );
    expect(bad).toEqual([]);
  });

  it('sets every corner radius from a radius token', () => {
    const bad = files.flatMap((f) =>
      declarations(readFileSync(join(ROOT, f), 'utf8'), 'border-radius')
        .filter((v) => !RADIUS_OK.test(v))
        .map((v) => `${f}: ${v}`),
    );
    expect(bad).toEqual([]);
  });

  it('defines the same tokens on the simulator and the content pages', () => {
    const app = rootTokens('src/ui/styles.css');
    const site = rootTokens('src/pages/site.css');
    for (const t of TOKENS) {
      expect(app[t], t).toBeTruthy();
      expect(site[t], t).toBe(app[t]);
    }
  });

  it('defines on the reset page every token it uses', () => {
    const css = readFileSync(join(ROOT, 'src/reset.css'), 'utf8');
    const defined = rootTokens('src/reset.css');
    const used = new Set([...css.matchAll(/var\((--(?:text|radius)[\w-]*)\)/g)].map((m) => m[1]));
    for (const t of used) expect(defined[t ?? ''], t).toBeTruthy();
  });

  it('rejects literal sizes and radii', () => {
    expect(FONT_SIZE_OK.test('0.85rem')).toBe(false);
    expect(FONT_SIZE_OK.test('14px')).toBe(false);
    expect(FONT_SIZE_OK.test('var(--text-sm)')).toBe(true);
    expect(RADIUS_OK.test('6px')).toBe(false);
    expect(RADIUS_OK.test('0 var(--radius-small) var(--radius-small) 0')).toBe(true);
  });
});
