// Single source of the brand mark. render.mjs turns these strings into public/favicon.svg,
// public/header-logo.svg and the raster icons. The mark is drawn on a 64-unit grid: 4 units = 1 px
// at 16x16 and 2 units = 1 px at 32x32, so the small variant is snapped to it.
//
// The large mark crops the two lobby illustrations (src/assets/art/, #301): the T. rex head on the
// top half, facing right, and the tiger head on the bottom half, facing left. The art's background
// shapes (the T. rex's pale circles, the tiger's peach blobs) are left out, so each half is one flat
// colour behind one head.

export const COLORS = {
  tile: '#0d0f16',
  trexBg: '#010483',
  tigerBg: '#b74415',
  trex: '#435bfe',
  tiger: '#fc5a20',
};

// Both art files share this viewBox (0 0 5077 3741).
const ART_W = 5077;

// Crop windows in art units, 2:1 like each half of the tile. The T. rex window is in mirrored
// coordinates (the file faces left; the mark mirrors it to face the tiger).
const TREX_CROP = { x: 3250, y: 480, w: 1450 };
const TIGER_CROP = { x: 420, y: 600, w: 2000 };

const TILE_RX = 14;

/** Inner markup of an art SVG with its background shapes removed. */
export function artBody(svgText, { drop = [], idPrefix }) {
  let body = svgText.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  for (const fill of drop) {
    const re = new RegExp(`<path fill="${fill}"[^>]*/>`, 'g');
    body = body.replace(re, '');
  }
  // the two files may reuse short ids such as "a": prefix them so one SVG can hold both
  body = body
    .replace(/id="([^"]+)"/g, `id="${idPrefix}$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${idPrefix}$1)`);
  return body;
}

/** Loads the two art bodies the way the mark uses them. */
export function markArt(trexSvg, tigerSvg) {
  return {
    trex: artBody(trexSvg, { drop: ['#adb8d9'], idPrefix: 'r' }),
    tiger: artBody(tigerSvg, { drop: ['#fab59e'], idPrefix: 't' }),
  };
}

const pad = (lines, n = 2) => lines.map((l) => ' '.repeat(n) + l);

// One half of the mark: a nested SVG whose viewBox is the crop window, grown by `grow` art units
// per mark unit on the given sides (used by the maskable icon to fill past the safe zone).
function half(art, crop, { x, y, w, h, mirror, ext = { l: 0, r: 0, t: 0, b: 0 } }) {
  const s = crop.w / 64;
  const vx = crop.x - ext.l * s;
  const vy = crop.y - ext.t * s;
  const vw = crop.w + (ext.l + ext.r) * s;
  const vh = crop.w / 2 + (ext.t + ext.b) * s;
  const r = (v) => Math.round(v * 100) / 100;
  const body = mirror ? `<g transform="translate(${ART_W} 0) scale(-1 1)">${art}</g>` : art;
  return `<svg x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" viewBox="${r(vx)} ${r(vy)} ${r(vw)} ${r(vh)}" preserveAspectRatio="none">${body}</svg>`;
}

// The large mark on the full 64-unit square: T. rex half on top, tiger half below, a dark seam.
function largeGlyphs(art) {
  return [
    `<rect width="64" height="32" fill="${COLORS.trexBg}"/>`,
    `<rect y="32" width="64" height="32" fill="${COLORS.tigerBg}"/>`,
    half(art.trex, TREX_CROP, { x: 0, y: 0, w: 64, h: 32, mirror: true }),
    half(art.tiger, TIGER_CROP, { x: 0, y: 32, w: 64, h: 32 }),
    `<path d="M0 32H64" stroke="${COLORS.tile}" stroke-width="2"/>`,
  ];
}

// Small variant (40 px and below): the two body colours split by a seam snapped to whole pixels
// (7 / 1 / 8 px at 16 px, 14 / 2 / 16 px at 32 px).
function smallGlyphs() {
  return [
    `<rect width="64" height="28" fill="${COLORS.trex}"/>`,
    `<rect y="28" width="64" height="4" fill="${COLORS.tile}"/>`,
    `<rect y="32" width="64" height="32" fill="${COLORS.tiger}"/>`,
  ];
}

const svg = (body) =>
  ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">', ...pad(body), '</svg>', ''].join(
    '\n',
  );

const tileClip = `<defs><clipPath id="tile"><rect width="64" height="64" rx="${TILE_RX}"/></clipPath></defs>`;

// Favicon / "any" icon: rounded tile. The large variant is the default, so renderers that ignore
// CSS still draw one clean variant; the media query swaps in the small one at 40 px and below.
export function faviconSvg(art) {
  return svg([
    '<title>T-Rex vs Tiger</title>',
    '<style>@media (max-width: 40px) { .lg { display: none } .sm { display: inline } }</style>',
    tileClip,
    '<g class="lg" clip-path="url(#tile)">',
    ...pad(largeGlyphs(art)),
    '</g>',
    '<g class="sm" display="none" clip-path="url(#tile)">',
    ...pad(smallGlyphs()),
    '</g>',
  ]);
}

// Header logo: the large variant only. It is shown at 32 and 40 CSS px, where the favicon's
// media query would switch to the small variant.
export function headerLogoSvg(art) {
  return svg([
    '<title>T-Rex vs Tiger</title>',
    tileClip,
    '<g clip-path="url(#tile)">',
    ...pad(largeGlyphs(art)),
    '</g>',
  ]);
}

// Full-bleed square (apple-touch-icon): the platform applies its own corner mask.
export function squareSvg(art) {
  return svg(largeGlyphs(art));
}

// Maskable: the mark scaled into the 80 % safe zone, with each half's art window grown to fill the
// bleed around it, so the platform's mask never cuts a head.
export const MASKABLE_SCALE = 0.8;
export function maskableSvg(art) {
  const m = (64 * (1 - MASKABLE_SCALE)) / 2;
  const u = 1 / MASKABLE_SCALE;
  return svg([
    `<rect width="64" height="32" fill="${COLORS.trexBg}"/>`,
    `<rect y="32" width="64" height="32" fill="${COLORS.tigerBg}"/>`,
    half(art.trex, TREX_CROP, {
      x: 0,
      y: 0,
      w: 64,
      h: 32,
      mirror: true,
      ext: { l: m * u, r: m * u, t: m * u, b: 0 },
    }),
    half(art.tiger, TIGER_CROP, {
      x: 0,
      y: 32,
      w: 64,
      h: 32,
      ext: { l: m * u, r: m * u, t: 0, b: m * u },
    }),
    `<path d="M0 32H64" stroke="${COLORS.tile}" stroke-width="2"/>`,
  ]);
}
