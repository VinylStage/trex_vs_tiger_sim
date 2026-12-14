# Branding

> **한국어 요약**
>
> - 브랜드 그림은 로비의 두 일러스트(`src/assets/art/`)를 씁니다. 입을 다문 파란 티라노사우루스와 서 있는 호랑이의 옆모습이고, 배경은 사이트의 다크 아레나 색입니다(#301, 2026-12-14 소유자 결정). 이빨, 발톱, 공격 자세, 피, 상처, VS 배지는 쓰지 않습니다.
> - 아이콘은 위쪽 절반에 티라노 머리(오른쪽을 봄), 아래쪽 절반에 호랑이 머리(왼쪽을 봄)를 잘라 넣은 타일입니다. 40px 이하(탭, `favicon.ico` 16/32)에서는 파랑·주황 두 칸만 남깁니다.
> - 글꼴은 **Pretendard 하나만** 씁니다(SIL OFL 1.1). 글꼴 파일은 저장소에 넣지 않고, `node brand/render.mjs`가 처음 실행될 때 받아서 SHA-256을 확인합니다.
> - 모든 에셋(`public/`의 파비콘, 헤더 로고, 앱 아이콘, OG 이미지)은 `node brand/render.mjs` 한 번으로 다시 만들어집니다. 매니페스트 색은 손으로 맞추고 테스트가 확인합니다.
> - 빌드는 글자 하나라도 Pretendard가 아닌 글꼴(예: WenQuanYi, Unifont)로 그려지거나 제목이 칸을 넘치면 실패합니다. `favicon.svg`와 `header-logo.svg`가 생성기 출력과 다르면 테스트가 실패합니다.
> - OG 이미지에는 승률 같은 숫자를 넣지 않습니다. 지어낸 숫자는 교육용 사이트의 신뢰를 떨어뜨리고, 실제 숫자는 모델이 바뀌면 낡기 때문입니다.
> - 아이콘과 매니페스트 링크는 모든 페이지 원본에 있고, `og:image`와 `twitter:image`는 빌드가 언어별 카드로 넣습니다. 카드가 바뀌면 파일 이름도 바꿉니다(카카오, 페이스북 캐시). 자세한 내용은 [연결 방법](#wiring)과 [SEO.md](SEO.md#head-tags)에 있습니다.

## Contents

- [Concept](#concept)
- [Palette](#palette)
- [Typography](#typography)
- [Assets](#assets)
- [Wiring](#wiring)
- [Regenerating](#regenerating)
- [What the build checks](#what-the-build-checks)
- [Do and don't](#do-and-dont)
- [Decisions](#decisions)

## Concept

The brand is the lobby's two illustrations on the site's dark arena (#301, owner decision 2026-12-14): a blue _T. rex_ in side view with its mouth closed, and a standing tiger in side view. They come from Recraft as vectors and live in `src/assets/art/` (`trex.svg`, `tiger.svg`, both facing left; the T. rex is mirrored wherever it appears, so the two face each other). The replay's glyphs (blue triangle = _T. rex_, orange dot = tiger) stay in the app and on the result-link card.

**OG card (1200×630).** The left column holds the title in two lines, set large: `티렉스 / 대 호랑이` on the Korean card and `T-Rex / vs Tiger` on the English one. The connective word (`대`, `vs`) is smaller and muted, so the two names carry the line. Under the title come a blue/orange two-segment rule and the subtitle (`몬테카를로 전투 시뮬레이션` / `Monte Carlo battle simulator`). The domain and the header logo sit at the top. The right column is the art panel: the T. rex on top on its navy ground, the tiger below on its burnt-orange ground, a dark seam between them, and a round `대` / `vs` badge on the seam's right end, clear of both animals. A faint crosshair texture fades in behind the panel. A 1 px hairline frames the card, and a thin blue/orange band runs along the bottom edge, so the team colours still show in a 300 px preview.

**Result-link card.** The same dark ground with the abstract replay panel (five triangles, a group of dots) and a win bar without numbers.

**Icon.** A rounded tile split across the middle. The top half crops the T. rex head (facing right) on navy, the bottom half crops the tiger head and shoulders (facing left) on burnt orange, and a dark seam separates them. The art's background shapes (the T. rex's pale circles, the tiger's peach blobs) are left out of the icon, so each half is one flat colour behind one head. `favicon.svg` holds two drawings and picks one with a media query:

- **40 px and below** (tabs, bookmarks, `favicon.ico` 16/32): the two body colours only, `#435bfe` over `#fc5a20`, with a seam snapped to whole pixels (7 / 1 / 8 px at 16 px).
- **Above 40 px**: the two cropped heads.

`header-logo.svg` is the large drawing alone, because the header shows it at 32 and 40 CSS px, where the media query would pick the small one.

## Palette

The card colours are the site's arena tokens from `src/ui/styles.css`; the art colours are the illustrations' own.

| Role                        | Hex       | Used in                                                              |
| --------------------------- | --------- | -------------------------------------------------------------------- |
| Arena (`--bg`)              | `#0d0f16` | OG backgrounds, icon seam, manifest `background_color`/`theme_color` |
| Surface (`--surface`)       | `#171b28` | Result-link replay panel                                             |
| Ink (`--fg`)                | `#f2f3f7` | OG titles, `대` / `vs` badge ring and text                           |
| Muted (`--muted`)           | `#b7bccb` | Connective `대`/`vs` in the title, domain                            |
| Subtitle                    | `#d9dce6` | OG subtitle (brighter than muted so it reads at 300 px)              |
| Border (`--border`)         | `#2c3349` | OG hairline frame, panel borders                                     |
| Grid (`--grid`)             | `#262c40` | Result-link replay grid and empty bar                                |
| T-Rex (`--replay-heavy`)    | `#5b8bff` | Rule, bottom band, result-link triangles and bar                     |
| Tiger (`--replay-pack`)     | `#ff8a45` | Rule, bottom band, result-link dots and bar                          |
| Draw (`--replay-dead`)      | `#8c92a6` | Result-link draw bar                                                 |
| T. rex ground (art)         | `#010483` | Icon top half, OG panel top                                          |
| Tiger ground (art)          | `#b74415` | Icon bottom half, OG panel bottom                                    |
| T. rex body (art)           | `#435bfe` | Small icon top half                                                  |
| Tiger body (art)            | `#fc5a20` | Small icon bottom half                                               |
| Crosshair dots (OG texture) | `#2a3044` | Faint background grid behind the art panel                           |

## Typography

**Pretendard 1.3.9 is the only typeface** in every asset, for Hangul and Latin alike ([ADR-0005](adr/0005-self-hosted-pretendard.md) makes the same rule for the site).

| Text                   | Weight        | Size / tracking                                                                       |
| ---------------------- | ------------- | ------------------------------------------------------------------------------------- |
| OG title               | Black 900     | 136 px, line-height 1.0, −0.035em (ko) / −0.03em (en); optical kerning on `T-Rex`     |
| Connective `대` / `vs` | ExtraBold 800 | 0.7em of the title, `#b7bccb`, gap after it 0.2em (ko) / 0.14em (en), shared baseline |
| Art panel badge        | Black 900     | 38 px in a 92 px circle with a 4 px `#f2f3f7` ring                                    |
| OG subtitle            | Bold 700      | 40 px, −0.02em                                                                        |
| Domain                 | SemiBold 600  | 24 px                                                                                 |
| Contact sheet captions | Medium 500    | Review sheet only, not shipped                                                        |

The title, subtitle and domain are placed by their **ink edge**, not their em box. The first glyph's side bearing is measured with canvas `measureText`, so every left edge lines up with the 40 px icon at x = 76.

**Licence.** Pretendard is licensed under the [SIL Open Font License 1.1](https://openfontlicense.org/). Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name "Pretendard". The full text ships with the site's font files in `src/assets/fonts/pretendard/LICENSE.txt`. The OFL allows the font to be used in rendered images. The font files are not committed for the brand pipeline; the PNGs contain only rendered pixels.

**Source.** `brand/render.mjs` downloads the static OTFs (Medium, SemiBold, Bold, ExtraBold, Black) into `brand/.cache/fonts/`, which git ignores, and checks each file against a pinned SHA-256:

- Primary: `https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/public/static/Pretendard-<Weight>.otf`
- Fallback: `https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/public/static/Pretendard-<Weight>.otf`
- Project: <https://github.com/orioncactus/pretendard>

`cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/...` without `packages/pretendard/` returns 404.

## Assets

Everything in this table except `site.webmanifest` is generated by `node brand/render.mjs`. Do not edit those files by hand.

The header logo, `public/header-logo.svg`, is generated with the rest (#301; until then it was the hand-written v0.1.0 icon). It is the logo of **every page's header**: the app header (`src/ui/app.ts`, 40 px), the static head of `play/index.html` and `en/play/index.html` (40 px), and the header of the lobby, every content page and both 404 pages (32 px). All of them take it from one constant, `SITE_LOGO` in `src/pages/site-shell.ts`; the page sources only hold placeholders the build fills ([PAGES.md](PAGES.md#site-header)), and `tests/pages.test.ts` fails if any page shows another logo or if `favicon.svg` or `header-logo.svg` differs from what `brand/src/mark.mjs` writes.

| File                            | Size             | What it is                                                                                                                                                                                                                                                                                           | Referenced from                                                                            |
| ------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `public/favicon.svg`            | 26 KB            | Vector icon, 64-unit grid, small/large variants via `@media (max-width: 40px)`; the large one embeds the two art crops                                                                                                                                                                               | `<link rel="icon">` on every page; manifest                                                |
| `public/header-logo.svg`        | 26 KB            | The large variant alone, rounded tile                                                                                                                                                                                                                                                                | Every page header (`SITE_LOGO`), OG brand row                                              |
| `public/favicon.ico`            | 14 KB            | 16, 32 (small variant) and 48 px (large variant) BMP frames, no resampling                                                                                                                                                                                                                           | Requested at `/favicon.ico` by crawlers and browsers that skip SVG icons                   |
| `public/apple-touch-icon.png`   | 180×180, 14 KB   | Full-bleed square, large variant, no rounded corners (iOS applies its own mask)                                                                                                                                                                                                                      | `<link rel="apple-touch-icon">` on every page                                              |
| `public/icon-192.png`           | 192×192, 17 KB   | Rounded tile, transparent corners                                                                                                                                                                                                                                                                    | `site.webmanifest` (`purpose: any`)                                                        |
| `public/icon-512.png`           | 512×512, 50 KB   | Rounded tile, transparent corners                                                                                                                                                                                                                                                                    | `site.webmanifest` (`purpose: any`)                                                        |
| `public/icon-maskable-512.png`  | 512×512, 40 KB   | The mark scaled to 0.8 so both heads stay inside the 80 % safe zone; each half's art window grows to fill the bleed                                                                                                                                                                                  | `site.webmanifest` (`purpose: maskable`)                                                   |
| `public/og-arena-ko.png`        | 1200×630, 103 KB | Korean social card                                                                                                                                                                                                                                                                                   | `og:image`/`twitter:image` of Korean pages (generated)                                     |
| `public/og-arena-en.png`        | 1200×630, 112 KB | English social card                                                                                                                                                                                                                                                                                  | `og:image`/`twitter:image` of English pages (generated)                                    |
| `public/og-result-arena-ko.png` | 1200×630, 52 KB  | Korean result-link card: title 시뮬레이션 / 결과 공유, abstract glyph panel and win bar, no numbers                                                                                                                                                                                                  | `og:image` of `/r/` ([SHARING.md](SHARING.md)); the same for every result link (generated) |
| `public/og-result-arena-en.png` | 1200×630, 56 KB  | English result-link card (Simulation / result)                                                                                                                                                                                                                                                       | `og:image` of `/en/r/` (generated)                                                         |
| `public/site.webmanifest`       | 1 KB             | Name `티렉스 대 호랑이`, short name `티렉스대호랑이`, Korean description (`lang: ko` covers name, short name and description), `start_url: /play/` (an installed app opens the simulator, not the lobby; #142), `standalone`, arena colour `#0d0f16` (hand-edited, checked by `tests/pages.test.ts`) | `<link rel="manifest">` on every page                                                      |

Sources in `brand/`:

| File                       | Role                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `brand/render.mjs`         | Entry point: fonts, icon SVGs, Chromium rasters, checks, packing, contact sheet          |
| `brand/pack.py`            | Pillow: `optimize=True` PNGs, `favicon.ico` from the hand-tuned frames, 300 KB OG limit  |
| `brand/src/mark.mjs`       | Single source of the mark: art crops, favicon, header logo, square and maskable variants |
| `brand/src/og.html`        | OG card (`?lang=ko` / `?lang=en`); the art panel shows `src/assets/art/` as is           |
| `brand/src/og-result.html` | Result-link card (`?lang=ko` / `?lang=en`); static, deterministic glyph panel            |
| `brand/src/fonts.css`      | `@font-face` rules for the downloaded Pretendard files (private family name)             |
| `brand/src/sheet.html`     | Review contact sheet: chat previews at 600/300 px, icons at 16–512 px, tab strips, masks |
| `brand/src/raster.html`    | Blank page used to rasterise SVGs through `<img>`, the same path a favicon takes         |

## Wiring

Every page source (both app entries, all content pages and the 404 pages) has `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`, `<link rel="apple-touch-icon" href="/apple-touch-icon.png">` and `<link rel="manifest" href="/site.webmanifest">` in its static head; `tests/pages.test.ts` checks them. `favicon.ico` is not linked: browsers and crawlers that skip SVG icons request `/favicon.ico` on their own.

The social cards are not hand-written. The build (`vite.seo.ts`) adds `og:image` (absolute URL), `og:image:type`, `og:image:width`/`height` (1200×630), `og:image:alt`, `twitter:card` = `summary_large_image`, `twitter:image` and `twitter:image:alt` to every indexable page and to the play pages (`/play/`, `/en/play/`, which are `noindex` but are what shared settings links open): `og-arena-ko.png` on Korean pages, `og-arena-en.png` on English ones. File names and alt texts live in `OG_IMAGE` in `src/seo/site.ts`; details in [SEO.md](SEO.md#head-tags). If a card changes, give it a new file name, because Facebook and Kakao cache by image URL. The CSP needs no change, because every file is same-origin.

## Regenerating

Requirements: Node 22+, Python 3 with Pillow, and Playwright with its Chromium build. Playwright is deliberately **not** a project dependency, so `npm ci` stays small.

```sh
# once, if Playwright is not installed yet
npm i --no-save playwright && npx playwright install chromium
python3 -m pip install Pillow

# regenerate every file in public/ listed above
node brand/render.mjs

# also copy the review contact sheet somewhere
node brand/render.mjs --preview /tmp/brand-preview.png

# use an existing Playwright install instead
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs node brand/render.mjs
```

`PYTHON` picks another Python interpreter. The contact sheet is always written to `brand/.cache/preview.png`. With the same Chromium build, the output is byte-identical between runs: the art is static and the result-link panel is fixed.

## What the build checks

`node brand/render.mjs` stops with an error when any of these fails:

1. **Font files.** Each OTF must match its pinned SHA-256.
2. **Every glyph is Pretendard.** For every element on the OG cards and the contact sheet, Chrome DevTools Protocol `CSS.getPlatformFontsForNode` must report only the downloaded `Pretendard-{Medium,SemiBold,Bold,ExtraBold,Black}` custom fonts. Elements that contain Hangul are checked again on their own. Known fallback faces such as WenQuanYi Zen Hei, Unifont and Noto are rejected by name. `document.fonts.check` must pass for every loaded weight.
3. **Layout.** The title lines, subtitle, rule and domain must:
   - stay inside the 560 px text column, at least 24 px clear of the art panel and above the bottom band;
   - have their ink start at x = 76 ± 0.75 px.
4. **Packing.** Each OG PNG must be 300 KB or smaller, and `favicon.ico` must have exactly the 16, 32 and 48 px frames.

`npm test` adds: `favicon.svg` and `header-logo.svg` equal the output of `brand/src/mark.mjs` for the committed art, the T. rex is mirrored, neither file carries the art's background shapes, scripts or external references, and the manifest colours equal `--bg`.

## Do and don't

**Do**

- Use the two illustrations in `src/assets/art/` as they are; mirror the T. rex so the two face each other.
- Set every text in Pretendard, using the weights in the typography table.
- Keep the titles exact: `티렉스 대 호랑이` and `T-Rex vs Tiger`.
- Check new artwork at 300 px wide and the icon at 16×16, on both light and dark backgrounds (`brand/.cache/preview.png`).

**Don't**

- No other animal art, and no change to these two without the owner's approval (CONTRIBUTING has the scoped exception).
- No open jaws, teeth, claws, attack or crouching poses, blood, wounds, death markers (the replay's ✕ stays in the app), claw-scratch streaks or weapons.
- No fighting-game or versus-poster language, such as slanted splits, lightning, explosions or "VS" badges; the round `대` / `vs` badge is plain text in the site's ink.
- No made-up statistics: no win probabilities, confidence intervals or rankings on brand assets.
- No other typeface, and no system-font fallback.
- No rounded corners baked into `apple-touch-icon.png`, and nothing important outside the safe zone of the maskable icon.

## Decisions

- **No numbers on the card.** An earlier draft showed a win-probability bar with an invented 50 % estimate and 95 % CI. That bar was removed. A made-up result undermines an educational simulator. A real result depends on the model version and the run count, so it would go stale on a static image. The two-segment rule and the bottom band carry the team colours instead.
- **Calm illustrations, not abstract glyphs (#301).** Until 2026-12-14 the brand used only the replay's glyphs, to keep it clear of violent imagery for Google AdSense. The owner chose the arena renewal with the art redrawn calm and limited to the lobby hero and the brand assets ("순한 아트로 다시 그려 로비에만"). The art keeps the same aim: side views, mouths closed, no claws or attack poses, no VS badge. The replay and the result-link card keep the abstract glyphs.
- **Species icons are UI chrome, not brand (#172).** By owner decision (2026-11-20, go 2026-11-30) the app and the species guide show a friendly character icon per species ([ICONS.md](ICONS.md)): the species guide, the Simple picker and matchup header, the verdict header and the replay legend. The brand assets in this document use the two lobby illustrations (#301), not these icons; the result-link card and the share card keep abstract glyphs. The icons follow their own style sheet and content rules.
- **Small icon variant.** At 16 and 32 px the two heads turn into noise. The small variant keeps only the two body colours, split on whole pixels, so "blue over orange" still reads in a tab.
