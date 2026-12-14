import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ko } from '../src/i18n/ko';
import { FREE_SPECIES, FREE_SPECIES_IDS } from '../src/sim/free/species';

/*
 * The lobby FAQ "Which animals can I choose?" (#348, audit F-27) listed only the classic species.
 * It names every species of the registry now, living ones before extinct ones, so a species added
 * to the registry fails here until the answer names it too.
 */

const extant = FREE_SPECIES_IDS.filter((id) => FREE_SPECIES[id].era === 'extant');
const extinct = FREE_SPECIES_IDS.filter((id) => FREE_SPECIES[id].era !== 'extant');

describe.each([
  ['ko', ko],
  ['en', en],
] as const)('faq.a5 (%s)', (_lang, d) => {
  const answer = d['faq.a5'].toLowerCase();
  const at = (id: (typeof FREE_SPECIES_IDS)[number]): number =>
    answer.indexOf(d[`species.${id}`].toLowerCase());

  it('names every species of the registry', () => {
    for (const id of FREE_SPECIES_IDS) expect(at(id), id).toBeGreaterThanOrEqual(0);
  });

  it('names the living species before the extinct ones', () => {
    const lastExtant = Math.max(...extant.map(at));
    const firstExtinct = Math.min(...extinct.map(at));
    expect(lastExtant).toBeLessThan(firstExtinct);
  });
});
