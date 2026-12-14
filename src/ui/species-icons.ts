import type { FreeSpeciesId } from '../sim/free/species.ts';

/*
 * Species character icons (#172, docs/ICONS.md): one hand-written "sticker head" SVG per species,
 * served as a same-origin static file from `public/icons/species/<file>` and shown with a plain
 * `<img>` (CSP `img-src 'self'`, no inline SVG, no script). UI chrome: the species guide, the
 * Simple picker and matchup header, the verdict header and the replay legend; since #323 also the
 * free replay stage, which draws them from `speciesIconSrc`. The classic replay, the OG cards,
 * the share card, the brand icon and the favicon stay abstract (docs/REPLAY.md,
 * docs/BRANDING.md).
 *
 * The map is keyed by species id and typed as a full `Record`, so a species added to
 * `FREE_SPECIES_IDS` without an icon fails the type check; tests/species-icons.test.ts checks that
 * every file exists and stays inside the style sheet's budget. The icon is always decorative: it
 * sits next to the species name, which stays the text label, so it gets `alt=""` and
 * `aria-hidden`. This module is DOM-free at import time; the species guide imports it in Node.
 */

/** Public URL path of the icon directory (root-absolute, like `/favicon.svg`). */
export const SPECIES_ICON_DIR = '/icons/species/';

/** File name of every species' icon, in registry order. */
export const SPECIES_ICON_FILES: Readonly<Record<FreeSpeciesId, string>> = {
  trex: 'trex.svg',
  elephant: 'elephant.svg',
  buffalo: 'buffalo.svg',
  brownBear: 'brownBear.svg',
  mammoth: 'mammoth.svg',
  homoErectus: 'homoErectus.svg',
  tiger: 'tiger.svg',
  lion: 'lion.svg',
  wolf: 'wolf.svg',
  hyena: 'hyena.svg',
  polarBear: 'polarBear.svg',
  hippo: 'hippo.svg',
  raptor: 'raptor.svg',
  whiteRhino: 'whiteRhino.svg',
  spinosaurus: 'spinosaurus.svg',
  triceratops: 'triceratops.svg',
};

/** URL of a species' icon: `/icons/species/tiger.svg`. */
export const speciesIconSrc = (id: FreeSpeciesId): string =>
  `${SPECIES_ICON_DIR}${SPECIES_ICON_FILES[id]}`;

/** Attributes of a decorative icon `<img>` of `size` CSS px. */
export function speciesIconAttrs(id: FreeSpeciesId, size: number): Record<string, string> {
  return {
    src: speciesIconSrc(id),
    alt: '',
    'aria-hidden': 'true',
    width: String(size),
    height: String(size),
    decoding: 'async',
    'data-species-icon': id,
  };
}

/** The icon as an HTML string, for pages rendered at build time (the species guide). */
export function speciesIconHtml(id: FreeSpeciesId, size: number, cls: string): string {
  const attrs = Object.entries(speciesIconAttrs(id, size))
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');
  return `<img class="species-icon ${cls}" ${attrs}>`;
}

/** The icon as an element (browser only). */
export function speciesIconEl(id: FreeSpeciesId, size: number, cls = ''): HTMLImageElement {
  const img = document.createElement('img');
  img.className = cls ? `species-icon ${cls}` : 'species-icon';
  for (const [k, v] of Object.entries(speciesIconAttrs(id, size))) img.setAttribute(k, v);
  return img;
}

/**
 * A decorative matchup header (browser only): side A's icon, "vs", side B's icon. Hidden from
 * assistive tech as a whole; the side names next to it are the text.
 */
export function matchupIconsEl(
  a: FreeSpeciesId,
  b: FreeSpeciesId,
  size: number,
  cls = '',
): HTMLElement {
  const box = document.createElement('span');
  box.className = cls ? `matchup-icons ${cls}` : 'matchup-icons';
  box.setAttribute('aria-hidden', 'true');
  const vs = document.createElement('span');
  vs.className = 'matchup-icons-vs';
  vs.textContent = 'vs';
  box.append(speciesIconEl(a, size), vs, speciesIconEl(b, size));
  return box;
}
