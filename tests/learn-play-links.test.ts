import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playPagePath } from '../src/pages/routes';
import { FREE_PRESETS } from '../src/sim/free/presets';
import { withSideCount, withSideSpecies } from '../src/ui/free-form-model';
import { routeLink } from '../src/ui/link-route';
import { hashFromFreeConfig } from '../src/ui/share-free';
import { defaultSimpleConfig } from '../src/ui/simple-model';

/*
 * Links from the Learn pages into the simulator (#348, audit F-26). The model page's observed
 * match-ups each link the preset that plays them, as a Simple link of the current model (so a
 * model bump fails here until the links are rewritten); the parameters page links the play page
 * and the guide's classic-lab section (content pages hand the play page only Simple links, see
 * tests/pages.test.ts); the Learn hub's first step opens the play page.
 */

const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

/** The Simple link of a preset: its species and counts on the Simple defaults, no seed. */
function presetHash(id: string): string {
  const p = FREE_PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`no preset ${id}`);
  let c = withSideSpecies(withSideSpecies(defaultSimpleConfig(), 0, p.a.sp), 1, p.b.sp);
  c = withSideCount(withSideCount(c, 0, p.a.n), 1, p.b.n);
  return hashFromFreeConfig(c, { simple: true });
}

/** Model page section → the preset its "try" link opens. */
const MATCHUPS: Readonly<Record<string, string>> = {
  'matchup-elephants-and-lions': 'elephants-pride',
  'matchup-buffalo-and-lions': 'buffalo-pride',
  'matchup-brown-bears-and-wolves': 'bear-wolf-pack',
  'matchup-brown-bears-and-tigers': 'tiger-bear',
};

/** The hrefs inside `<section id="…">` up to its closing tag (sections there do not nest). */
function sectionHrefs(html: string, id: string): string[] {
  const start = html.indexOf(`<section id="${id}">`);
  expect(start, id).toBeGreaterThanOrEqual(0);
  const body = html.slice(start, html.indexOf('</section>', start));
  return [...body.matchAll(/href="([^"]+)"/g)].map((m) => m[1] ?? '');
}

describe.each(['ko', 'en'] as const)('Learn pages link into the simulator (%s)', (lang) => {
  const prefix = lang === 'en' ? 'en/' : '';
  const play = playPagePath(lang);

  it('links each observed match-up on the model page to its preset in Simple mode', () => {
    const html = read(`${prefix}model/index.html`);
    for (const [section, preset] of Object.entries(MATCHUPS)) {
      const href = `${play}${presetHash(preset)}`;
      expect(sectionHrefs(html, section), section).toContain(href);
      const route = routeLink(presetHash(preset), '');
      const p = FREE_PRESETS.find((x) => x.id === preset);
      if (route.mode !== 'simple') throw new Error(`${section}: not a Simple link`);
      expect(route.config.sides.map((s) => [s.species, s.count])).toEqual([
        [p?.a.sp, p?.a.n],
        [p?.b.sp, p?.b.n],
      ]);
    }
  });

  it('points the parameters page at the play page and the classic lab of the guide', () => {
    const hrefs = sectionHrefs(read(`${prefix}parameters/index.html`), 'how-to-read');
    expect(hrefs).toContain(play);
    expect(hrefs).toContain(`${lang === 'en' ? '/en' : ''}/guide/#advanced-classic`);
  });

  it('opens the play page from the first step of the Learn hub', () => {
    expect(sectionHrefs(read(`${prefix}learn/index.html`), 'start')).toContain(play);
  });
});
