# Species icons

One small character icon per species, so the species are easy to tell apart in the UI (#172). They appear in the UI chrome and, since #323 (owner decision 2026-12-14), on the free replay stage, where health is shown by a rim around the unchanged icon. The classic replay, the share card, the OG cards, the brand icon and the favicon stay abstract ([REPLAY.md](REPLAY.md), [BRANDING.md](BRANDING.md)).

## Scope (owner decision, 2026-11-20 and 2026-11-30)

| Surface                                                    | Icon                                                        |
| ---------------------------------------------------------- | ----------------------------------------------------------- |
| Species guide `/species/`: each card and each overview row | Yes (64 px on the card, 24 px in the table)                 |
| Simple mode: species pickers in the match-up sentence      | Yes (32 px next to each picker, #335)                       |
| Verdict header (results panel, Simple and Advanced)        | Yes (40 px, both sides)                                     |
| Free replay legend                                         | Yes, small (18 px), after each side's abstract glyph        |
| Free replay stage (agents)                                 | Yes (16–96 px, in a health rim; REPLAY.md §14, #323)        |
| Classic replay canvas                                      | **No**: abstract glyphs only (REPLAY.md hard rule)          |
| Share card (canvas PNG), `/r/` result page, OG cards       | No (images that travel outside the site; separate decision) |
| Brand icon, favicon, app icons, header logo, lobby hero    | No                                                          |

## Files and loading

- One hand-written SVG per species: `public/icons/species/<id>.svg`, served at `/icons/species/<id>.svg`. The file name is the species id (`brownBear.svg`, `homoErectus.svg`).
- `src/ui/species-icons.ts` maps every species id to its file (`SPECIES_ICON_FILES`, a full `Record` over `FreeSpeciesId`, so a species without an icon fails the type check) and builds the markup: `speciesIconHtml` for pages rendered at build time, `speciesIconEl` and `matchupIconsEl` in the app. The icon data stays out of the species registry (`src/sim/free/species.ts`).
- Always a plain same-origin `<img>` with `width` and `height`, so the box is reserved before the file loads (no layout shift). It fits the CSP as it is (`img-src 'self'`): no inline SVG, no script, no style, no Trusted Types change, no runtime dependency.
- Always decorative: `alt=""` and `aria-hidden="true"`. The species name next to it stays the text label. The matchup header is `aria-hidden` as a whole; its text comes from the side names.
- The files are not hashed, so a changed icon reaches returning visitors after revalidation, not instantly. The page JavaScript only grows by the id-to-file map.

## Style sheet: "sticker head" (style A)

- **Grid.** `viewBox="0 0 48 48"`, `width="48" height="48"`. Shapes stay at least 3.5 units inside the edge, so the sticker border is never cut.
- **View.** Head only. Mammals face the front; T. rex and the other dinosaurs, and the white rhinoceros, are head and shoulders in profile, facing right. Mixed views are fine.
- **Construction.** The silhouette is one `<g id="s">` in `<defs>`, drawn twice with `<use href="#s">`: first in cream with a 7-unit cream stroke (the die-cut sticker border), then in the species colour with a 2.5-unit ink outline. Details (eyes, nose, stripes, inner ears) go on top. Shapes that stick out of the silhouette as strokes (tusks, buffalo horns) get the same three layers: cream at 11, ink at 6.5–7, cream at 4–4.5.
- **Colours.** At most three flat colours per icon: the species colour, ink and cream. No gradients, filters, opacity or text.

| Role                  | Hex       | Note                                                                        |
| --------------------- | --------- | --------------------------------------------------------------------------- |
| Ink                   | `#1b1b1a` | Outline, eyes, nose, stripes, spots. Brand `--fg`                           |
| Cream                 | `#fff3e0` | Sticker border, muzzle, inner ears, catchlights, horns and tusks            |
| _Tyrannosaurus rex_   | `#4e9f5d` | Natural green, **not** the brand blue `--c-heavy`                           |
| _Spinosaurus_         | `#3f8fa3` | Teal                                                                        |
| _Triceratops_         | `#a7a33c` | Olive                                                                       |
| _Utahraptor_          | `#b4603c` | Rust                                                                        |
| Tiger                 | `#eb6834` | Brand `--c-pack` orange                                                     |
| Lion                  | `#e0a23a` | Mane; the face is cream                                                     |
| Spotted hyena         | `#c8a878` | Sand, ink spots                                                             |
| _Homo erectus_        | `#c58b5c` | Warm tan; ink hair tuft                                                     |
| Brown bear            | `#7a5132` |                                                                             |
| Woolly mammoth        | `#8f5b3e` |                                                                             |
| African buffalo       | `#6a625b` | Cream horns and muzzle, cream catchlights so the eyes read on the dark fill |
| African bush elephant | `#9aa5af` | Blue-grey                                                                   |
| White rhinoceros      | `#aaa69c` | Warm grey                                                                   |
| Gray wolf             | `#8d9399` | Neutral grey, cream face mask                                               |
| Polar bear            | `#eef2f4` | Cool white; the ink outline carries it on the light page                    |
| Hippopotamus          | `#a28ca6` | Mauve grey                                                                  |

**Told apart by shape at 24 px.** Several species share browns and greys, so each has one shape cue that survives at 24 px: elephant big ears and trunk; mammoth domed head, small ears and curved tusks; buffalo horns over a boss; brown and polar bear round ears and muzzle (told apart by colour); wolf pointed ears; hyena tall oval ears and spots; lion mane ring; tiger stripes; hippo wide muzzle and eye bumps; rhinoceros profile with two horns; _T. rex_ big head; _Utahraptor_ feather crest; _Spinosaurus_ sail; _Triceratops_ frill and brow horn.

**Size budget.** About 2 KB gzip per file, at most (`tests/species-icons.test.ts`); the current files are 0.3–0.5 KB.

## Do and don't

Do:

- Friendly faces: round eyes with a catchlight, a small closed smile or none.
- Keep the silhouette simple enough to read at 24 px, and check it on the light page and on the dark background.
- Keep every species `adSafe: true` ([ADSENSE.md](ADSENSE.md)).

Don't:

- No teeth, open jaws, claws, attack poses, blood, wounds or weapons. Horns and tusks are body shapes, drawn rounded and calm.
- No red (the test rejects a saturated colour within 12° of pure red).
- _Homo erectus_: a simple friendly face, no tools, no weapons, no caricature (no exaggerated brow or features, [SPECIES.md §9](SPECIES.md#9-content-rules)).
- No script, `style`, `class`, event handler, `<image>`, `<text>`, `<foreignObject>`, filter, `url()`, data URL or external reference. The only `href` is the internal `#s`.

## Adding a species

A new species ships with its icon (RENEWAL-1.0 §5.3, the add-a-species definition of done):

1. Draw `public/icons/species/<id>.svg` by this style sheet, with a shape cue that separates it from the species of a similar colour.
2. Add the file to `SPECIES_ICON_FILES` (the type check fails until you do).
3. Add its colour to the table above.
4. Render the contact sheet (24, 48 and 96 px, light and dark) and look at it at 24 px. `npm test` runs `tests/species-icons.test.ts` (file present, budget, colours, static content).
