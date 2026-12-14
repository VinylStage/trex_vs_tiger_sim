import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FREE_SPECIES, FREE_SPECIES_IDS } from '../src/sim/free/species';
import { HEAVY_SPECIES_IDS, PACK_SPECIES_IDS } from '../src/sim/species';
import {
  SPECIES_ICON_DIR,
  SPECIES_ICON_FILES,
  speciesIconAttrs,
  speciesIconHtml,
  speciesIconSrc,
} from '../src/ui/species-icons';

/*
 * Species character icons (#172, docs/ICONS.md): one file per species, inside the style sheet's
 * budget and content rules, used only on the surfaces the owner approved: the UI chrome and, since
 * #323, the free replay stage. The classic replay, the share card, the OG cards, the brand icon
 * and the lobby hero stay abstract.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ICON_DIR = join(ROOT, 'public', SPECIES_ICON_DIR);
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const svgOf = (file: string): string => readFileSync(join(ICON_DIR, file), 'utf8');

/** Every species the UI can name: the free roster and both classic rosters. */
const ALL_SPECIES = [...new Set([...FREE_SPECIES_IDS, ...HEAVY_SPECIES_IDS, ...PACK_SPECIES_IDS])];

/** Style sheet limits (docs/ICONS.md). */
const GZIP_BUDGET = 2048;
const INK = '#1b1b1a';
const CREAM = '#fff3e0';

/** Hue within 12° of red at HSL saturation above 0.4. */
function isRed(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return false;
  const l = (max + min) / 2;
  const sat = d / (1 - Math.abs(2 * l - 1));
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  return sat > 0.4 && (hue < 12 || hue > 348);
}

describe('species icon files', () => {
  it('has an icon file for every species the UI can show, and no other file', () => {
    for (const id of ALL_SPECIES) {
      expect(SPECIES_ICON_FILES[id], id).toBe(`${id}.svg`);
    }
    expect(Object.keys(SPECIES_ICON_FILES).sort()).toEqual([...FREE_SPECIES_IDS].sort());
    const files = readdirSync(ICON_DIR).sort();
    expect(files).toEqual(Object.values(SPECIES_ICON_FILES).sort());
  });

  it.each([...FREE_SPECIES_IDS])('keeps %s within the size budget (2 KB gzip)', (id) => {
    const svg = svgOf(SPECIES_ICON_FILES[id]);
    expect(gzipSync(svg, { level: 9 }).length).toBeLessThanOrEqual(GZIP_BUDGET);
  });

  it.each([...FREE_SPECIES_IDS])(
    'draws %s by the style sheet: 48-unit grid, 3 flat colours',
    (id) => {
      const svg = svgOf(SPECIES_ICON_FILES[id]);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"')).toBe(
        true,
      );
      // Ink outline and the cream sticker border, plus one species colour at most.
      const colours = new Set([...svg.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase()));
      expect(colours.has(INK)).toBe(true);
      expect(colours.has(CREAM)).toBe(true);
      expect(colours.size).toBeLessThanOrEqual(3);
      // The sticker border: the silhouette drawn first in cream with a wide stroke.
      expect(svg).toMatch(/<use href="#s" fill="#fff3e0" stroke="#fff3e0" stroke-width="7"/);
    },
  );

  it.each([...FREE_SPECIES_IDS])('keeps %s static and self-contained', (id) => {
    const svg = svgOf(SPECIES_ICON_FILES[id]);
    // No script, styles, text, embedded or external resources, filters or event handlers: the
    // file fits the CSP as an <img> and needs no Trusted Types change.
    expect(svg).not.toMatch(/<(script|style|foreignObject|image|text|filter|a|iframe)\b/i);
    expect(svg).not.toMatch(/\s(on\w+|style|class)=/i);
    expect(svg).not.toMatch(/url\(|data:|https?:\/\/(?!www\.w3\.org\/2000\/svg")/i);
    for (const m of svg.matchAll(/href="([^"]*)"/g)) expect(m[1]).toMatch(/^#\w+$/);
    // No red: nothing in it reads as blood (docs/ICONS.md, docs/ADSENSE.md). A saturated colour
    // with a hue within 12° of pure red fails; the tiger's orange (17°) is the closest allowed.
    for (const m of svg.matchAll(/#[0-9a-f]{6}\b/gi))
      expect(isRed(m[0]), `${id} ${m[0]}`).toBe(false);
  });

  it('keeps every species ad-safe, icons included', () => {
    for (const id of FREE_SPECIES_IDS) expect(FREE_SPECIES[id].adSafe, id).toBe(true);
  });
});

describe('species icon markup', () => {
  it('is a decorative same-origin <img>', () => {
    expect(speciesIconSrc('tiger')).toBe('/icons/species/tiger.svg');
    expect(speciesIconAttrs('lion', 24)).toMatchObject({
      src: '/icons/species/lion.svg',
      alt: '',
      'aria-hidden': 'true',
      width: '24',
      height: '24',
    });
    expect(speciesIconHtml('wolf', 64, 'sp-icon')).toBe(
      '<img class="species-icon sp-icon" src="/icons/species/wolf.svg" alt="" aria-hidden="true" width="64" height="64" decoding="async" data-species-icon="wolf">',
    );
  });

  it('is used on the approved UI-chrome surfaces', () => {
    expect(read('src/pages/species-page.ts')).toContain('speciesIconHtml(');
    expect(read('src/ui/simple-mode.ts')).toMatch(/speciesIconEl\(s\.species/);
    // The match-up sentence (#335) shows each side's icon next to its picker; no separate header.
    expect(read('src/ui/simple-mode.ts')).not.toContain('matchupIconsEl(');
    expect(read('src/ui/free-mode.ts')).toContain('matchupIconsEl(');
    expect(read('src/ui/free-replay.ts')).toContain(
      "speciesIconEl(it.species, 18, 'legend-species-icon')",
    );
  });

  it('stays out of the classic replay, the share card, the OG cards, the brand and the lobby', () => {
    // The free replay stage draws the icons since #323 (owner decision 2026-12-14, docs/REPLAY.md
    // §4a): only free-replay.ts loads them, through speciesIconSrc, and draws them with
    // drawImage. The replay modules under src/ui/replay/ and the classic replay stay icon-free.
    const replayDir = join(ROOT, 'src/ui/replay');
    for (const f of readdirSync(replayDir)) {
      expect(read(`src/ui/replay/${f}`), f).not.toMatch(/species-icons|icons\/species/);
    }
    expect(read('src/ui/replay.ts')).not.toMatch(/species-icons|icons\/species|drawImage/);
    const free = read('src/ui/free-replay.ts');
    expect(free.match(/speciesIconEl\(/g)).toHaveLength(1);
    expect(free.match(/speciesIconSrc\(/g)).toHaveLength(1);
    expect(free.match(/drawImage\(/g)).toHaveLength(1);
    for (const f of [
      'src/ui/result-card.ts',
      'src/share/result-page.ts',
      'brand/src/mark.mjs',
      'index.html',
      'en/index.html',
      'public/site.webmanifest',
    ]) {
      expect(read(f), f).not.toMatch(/species-icons|icons\/species/);
    }
  });

  it('needs no CSP change: same-origin images are already allowed', () => {
    expect(read('public/_headers')).toMatch(/img-src 'self' data:;/);
  });
});
