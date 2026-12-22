# Static content pages

> **한국어 요약**
>
> - `/play/`를 설정 없이 열면 간단 모드(종·수·추천 대결·실행 버튼 하나)가 보이고, "고급 설정" 스위치로 기존 자유 대결 전체 양식과 클래식 시뮬레이터로 갈 수 있습니다. 간단 모드에서 만든 링크는 간단 모드로 다시 열리고, 그 밖에 설정이 담긴 링크는 예전과 똑같은 모드로 열립니다([간단 모드](#simple-mode-and-the-advanced-switch)).
> - 첫 화면 `/`(영어 `/en/`)는 로비입니다. 큰 "시뮬레이터 시작" 버튼과 검색엔진이 읽는 소개 · FAQ가 있습니다. 시뮬레이터 앱은 `/play/`(영어 `/en/play/`)에 있습니다(같은 앱 `src/main.ts`, 페이지마다 그 언어 사전만 포함, 언어는 URL로 결정, 저장하지 않음). `/play/`는 `noindex`이고 사이트맵에 없습니다. 예전 링크(`/#s=…`, `/#s=…&chk=…`, `/?tour=1` 등)는 로비 `<head>`의 인라인 스크립트가 무엇이든 그리기 전에 같은 해시 그대로 `/play/`로 넘깁니다([SHARING.md](SHARING.md#link-routing)). 이 스크립트 하나만 CSP 해시로 허용합니다. 그 밖에 검색엔진이 읽을 수 있는 정적 안내 페이지 9종을 한국어(`/<page>/`)와 영어(`/en/<page>/`)로 제공합니다: 배우기(학습 허브), 사용 방법, 모델 설명, 파라미터 설명, 종 도감, 소개 · 문의, 패치노트, 개인정보처리방침, 라이선스.
> - 상단 메뉴는 **대결하기**(로비), **동물 최강전**(`/play/#cup=play`, #340), **배우기**(`/learn/` 허브, 그 아래 사용 방법 · 모델 설명 · 파라미터 · 종 도감) 순서입니다. `/play/`와 결과 페이지(`/r/`)에서는 대결하기가, 대회가 열려 있으면 동물 최강전이 현재 위치로 표시됩니다. 소개와 패치노트는 푸터로 옮겼습니다. 배우기 아래 페이지의 이동 경로는 "홈 › 배우기 › 페이지"입니다([사이트 헤더](#site-header), #162).
> - 종 도감(`/species/`)은 손으로 쓴 숫자가 없습니다. 빌드할 때 `src/pages/species-page.ts`가 종 등록부와 추천 대결 목록에서 시대, 몸무게, 몸 반경, 무리 생활, 매달리기, 클래식 역할, 추천 대결, 간단 모드로 여는 "해 보기" 링크를 만들고, 테스트가 등록부와 대조합니다([종 도감](#species-guide)).
> - 사용 방법 페이지(`/guide/`)에는 간단 모드 설명과 고급 설정 설명서(`#advanced`와 하위 절)가 있습니다. 앱의 고급 설정 화면과 간단 모드 투어가 이 절로 연결되므로 앵커 id를 바꾸면 안 됩니다(테스트가 확인, #158).
> - 로비에는 정적 소개 · FAQ가 있고, 모든 페이지에 같은 정적 푸터(면책 문구, 소개 · 개인정보처리방침 · 라이선스 · GitHub · 블로그 · Linktree, 버전)가 있습니다. 문구는 `src/i18n/ko.ts` · `src/i18n/en.ts`와 글자 하나까지 같아야 하며 테스트가 확인합니다.
> - 페이지는 손으로 쓴 HTML입니다(`<page>/index.html`, `en/<page>/index.html`). Vite가 저장소 안의 모든 `index.html`을 자동으로 찾아 빌드하므로, 새 페이지는 설정 변경 없이 폴더와 `index.html`만 추가하면 됩니다.
> - 공통 스타일은 `src/pages/site.css`(앱과 같은 색 토큰, 어두운 아레나 테마 하나, 인쇄용), 공통 스크립트는 `src/pages/site.ts`(현재 메뉴 표시, 언어 링크 유지, 푸터 버전 표시, 로비에서는 다 뜬 뒤 시뮬레이터 파일 미리 받기)입니다. 로비는 `src/pages/lobby.css`를 더 씁니다. 인라인 스타일은 쓰지 않고, 인라인 스크립트는 로비의 링크 전달 스크립트 하나뿐입니다(CSP 해시).
> - 글꼴은 앱과 같은 자체 호스팅 Pretendard입니다. `site.ts`가 앱과 같은 `@font-face` 스타일시트를 불러오므로 빌드 결과에서 앱과 페이지가 파일 하나를 함께 씁니다. 웹 글꼴이 오기 전에는 Pretendard와 글자 폭·줄 높이를 맞춘 대체 글꼴(`Pretendard Fallback`)로 그려서, 글꼴이 바뀔 때 레이아웃이 거의 움직이지 않습니다.
> - 접근성: 본문 크기 글자는 양쪽 테마에서 명도 대비 4.5:1 이상([색 대비](#colour-contrast)), 가로로 스크롤되는 표는 키보드로 초점을 옮겨 스크롤할 수 있습니다.
> - 상단 헤더(로고, 사이트 이름, 메뉴, 언어 링크)는 페이지마다 손으로 쓰지 않습니다. 원본에는 `<!-- site-header -->` 한 줄만 두고, 빌드(개발 서버 포함)가 `src/pages/site-header.ts`의 `renderSiteHeader(lang, page)`로 채웁니다. 로고는 모든 페이지와 앱이 같은 `SITE_LOGO`(`/header-logo.svg`)를 씁니다([사이트 헤더](#site-header)).
> - 앱에서 쓸 메뉴는 `src/ui/site-nav.ts`의 `createSiteNav(lang)`이 만듭니다.
> - canonical, hreflang, Open Graph, Twitter 카드, JSON-LD는 손으로 쓰지 않고 빌드할 때 `vite.seo.ts`가 각 페이지의 제목·설명·본문에서 만들어 넣습니다. `sitemap.xml`, `robots.txt`, `llms.txt`도 빌드 때 생성됩니다([SEO.md](SEO.md)). 알 수 없는 주소에는 `404.html`(영어는 `en/404.html`)이 상태 코드 404로 응답합니다.
> - `tests/pages.test.ts`가 파라미터 값, 시나리오 설정, 엔진 상수를 코드와 대조하고, 제목·설명, 메뉴, 링크, CSP, `_headers`, 404 페이지, 색 토큰을 검사합니다. 생성되는 SEO 태그는 `tests/seo.test.ts`가 검사합니다. 코드 값을 바꾸면 이 테스트가 페이지 수정이 필요한 곳을 알려 줍니다.
> - 나중에 Google AdSense를 붙일 때 바꿔야 할 곳은 [AdSense 준비](#adsense-readiness)에 정리했습니다.

## Contents

- [Pages](#pages)
- [URL scheme and languages](#url-scheme-and-languages)
- [Files](#files)
- [How the build finds pages](#how-the-build-finds-pages)
- [Adding a page](#adding-a-page)
- [Writing and markup rules](#writing-and-markup-rules)
- [Site header](#site-header)
- [Patch notes](#patch-notes)
- [Learn hub](#learn-hub)
- [Species guide](#species-guide)
- [The lobby (`/`, `/en/`)](#the-lobby--en)
- [The play pages (`/play/`, `/en/play/`)](#the-play-pages-play-enplay)
  - [Simple mode and the Advanced switch](#simple-mode-and-the-advanced-switch)
  - [The guide's Advanced settings manual](#the-guides-advanced-settings-manual)
- [Footer](#footer)
- [Colour contrast](#colour-contrast)
- [Touch targets and text size](#touch-targets-and-text-size)
- [Fonts](#fonts)
- [SEO](#seo)
- [AdSense readiness](#adsense-readiness)
- [Drift guard](#drift-guard)
- [Mounting the site navigation in the app](#mounting-the-site-navigation-in-the-app)

## Pages

| Page id       | Korean          | English            | Content                                                                                                                                                                                                                                                                                                      |
| ------------- | --------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `simulator`   | `/`             | `/en/`             | The lobby (`index.html`, `en/index.html`): a play-first hero linking the app, the static intro and FAQ, the footer ([The lobby](#the-lobby--en))                                                                                                                                                             |
| `learn`       | `/learn/`       | `/en/learn/`       | The learn hub (`CollectionPage`, #162): where to start, every explanatory page with a one-line description, both FAQs, patch notes, what the simulator teaches, sources ([Learn hub](#learn-hub))                                                                                                            |
| `guide`       | `/guide/`       | `/en/guide/`       | Simple mode, the Advanced settings manual (`#advanced` and its `#advanced-*` subsections, linked from the app), the classic lab step by step, reading results, sharing, a three-experiment tutorial, FAQ, troubleshooting                                                                                    |
| `model`       | `/model/`       | `/en/model/`       | Plain-language model description: Monte Carlo design, agent rules, outcomes, statistics, reproducibility, species and documented match-ups (`#matchup-*` anchors the matchup badge links to), the free model and its calibration status (`#free-model`, linking `docs/research/CALIBRATION.md`), limitations |
| `parameters`  | `/parameters/`  | `/en/parameters/`  | One card per role parameter in `src/sim/params.ts` (default-species values), the species preset tables, every scenario setting, the engine constants, and the free model (`#free-model`)                                                                                                                     |
| `about`       | `/about/`       | `/en/about/`       | Purpose, what it teaches, educational disclaimer, how it is built, open source, contact via GitHub issues                                                                                                                                                                                                    |
| `patch-notes` | `/patch-notes/` | `/en/patch-notes/` | Patch notes board: one card per release, newest first, generated from `src/content/patch-notes.ts` ([Patch notes](#patch-notes))                                                                                                                                                                             |
| `privacy`     | `/privacy/`     | `/en/privacy/`     | Privacy policy (effective 2026-12-22): studio chat sign-in cookies and platform API calls (#414), `trexsim.tour` in localStorage (the v0.1.0 key `trexsim.lang` is deleted on load), Cloudflare cookies and logs                                                                                             |
| `license`     | `/license/`     | `/en/license/`     | MIT License text (identical to `LICENSE`), what it covers, the Pretendard (OFL 1.1) notice and its full license text                                                                                                                                                                                         |
| `species`     | `/species/`     | `/en/species/`     | Species guide, generated from the registries at build time: one section per species with era, mass, size, group living, latching, classic role, presets and a "Try it" Simple link ([Species guide](#species-guide))                                                                                         |

The simulator app itself is the **play page**, `/play/` and `/en/play/` (`play/index.html`, `en/play/index.html`). It is not a `PageId`: it is `noindex` and has no nav item, no canonical, hreflang or JSON-LD, like the `/r/` result pages; the build gives it only the Open Graph and Twitter tags, so shared links unfurl ([The play pages](#the-play-pages-play-enplay)). `playPagePath(lang)` and `playPageLang(path)` in `src/pages/routes.ts` name it.

The registry is `CONTENT_PAGES` in `src/pages/routes.ts`. The header navigation is `NAV_GROUPS` (design §3.1): **Play** = the lobby (`simulator`, labelled 대결하기 / Play) and **Learn** = the learn hub (배우기 / Learn) followed by its children guide · model · parameters · species (`LEARN_CHILDREN`); `NAV_PAGES` is the groups flattened. After the Play group the nav adds **동물 최강전 / Animal Cup** (`NAV_CUP` in `src/pages/site-shell.ts`, #340, audit F-13): not a page but the play page's `#cup=play` (`cupNavHref`), so it is no `PageId` and stays out of the sitemap and breadcrumbs. A page outside the nav marks its section with `aria-current="true"` (`section`: the play page and result pages mark Play, the play page marks the cup while it is open); the page shown keeps `aria-current="page"`. About, patch notes, privacy and license are linked from every footer (`FOOTER_LINKS`).

## URL scheme and languages

- Korean is the default language: `/<page>/`. English lives under `/en/<page>/`. The home page is the lobby, `/` (Korean) and `/en/` (English). The simulator app is `/play/` and `/en/play/`: two static entries, `play/index.html` and `en/play/index.html`, with one script each (`src/main-ko.ts`, `src/main-en.ts`): both start the same app (`src/main.ts`), and each bundles only its own language's words (#79).
- **Old links keep working.** Before #142 the app lived at `/` and `/en/`, so every shared link points there. The lobby forwards any visit whose fragment holds app state, or whose query holds the tour deep link, to the play page of the same language with query and fragment unchanged, before anything renders, and again on `hashchange` when a link is pasted into an open lobby tab ([SHARING.md](SHARING.md#link-routing)).
- **The URL decides the language.** Every page has a static `<html lang>`; the app reads its language with `pageLang(location.pathname, <html lang>)` (`src/pages/routes.ts`). Nothing is stored (there is no language key in `localStorage`), and visitors are never redirected by browser language.
- **In-place switch in the app.** The header language button translates the UI (`applyI18n`, also covering the static intro and footer through their `data-i18n` keys), rebuilds the site nav and the footer links, re-points the intro links (`a[data-page]`, `relocalizeLinks`), sets `<html lang>` and `document.title` (the other language's static `<title>`, `play.documentTitle`) and rewrites the URL with `history.replaceState` to `switchedAppUrl(lang, search, hash)`: `/play/#s=…` ↔ `/en/play/#s=…`, query and fragment kept. Results, the replay and form state stay. Reloading `/en/play/` shows English.
- Every page carries `<link rel="canonical">` to its own URL on the production domain `https://trex-vs-tiger.vinylims.com`, so `*.pages.dev` copies (production alias and previews) consolidate onto it.
- Every page carries `hreflang` alternates `ko`, `en` and `x-default` (= **English**, SEO_GEO §1.4). Canonical, hreflang, Open Graph, Twitter and JSON-LD are generated at build time, not written in the sources ([SEO.md](SEO.md#head-tags)).
- Unknown URLs get `404.html` (Korean) or, under `/en/`, `en/404.html`, with status 404 ([SEO.md](SEO.md#404-pages)).
- The header's language link (`a[data-lang-switch]`) points to the counterpart page. Both languages use the **same section ids**, so `site.ts` can keep the reader's place (`/guide/#share` ↔ `/en/guide/#share`).
- Links from a page to the simulator use the lobby of the page's language (`/` or `/en/`); the tour deep link goes straight to the play page (`/play/?tour=1` or `/en/play/?tour=1`). Links from the app to the static files it needs are root-absolute (`/favicon.svg`, `/version.json`, `/reset/`), and workers load relative to the bundle (`import.meta.url`), so the app works at both `/play/` and `/en/play/`.
- Cloudflare Pages serves `<dir>/index.html` at `/<dir>/` and redirects `/<dir>` and `/<dir>/index.html` there.

## Files

| File                                        | Role                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `<page>/index.html`, `en/<page>/index.html` | The pages: complete, crawlable HTML with their own title, description, icons and manifest link, the `<!-- site-header -->` placeholder (filled by the build), `<main>` article and footer. The build adds the SEO head ([SEO.md](SEO.md))                                                                          |
| `404.html`, `en/404.html`                   | Not-found pages (noindex): site nav, links to the main pages and the other language, shared footer                                                                                                                                                                                                                 |
| `src/pages/site.css`                        | Shared stylesheet. Its `:root` tokens mirror `src/ui/styles.css` (one dark arena theme since #301); responsive; print rules. Imports `src/ui/site-nav.css`                                                                                                                                                         |
| `src/pages/site.ts`                         | Imports the self-hosted Pretendard stylesheet (see [Fonts](#fonts)). Otherwise progressive enhancement only: `aria-current` on the nav, language link keeps the `#hash`, writes `v<version>` into the footer. Stores nothing. Never imports `i18n.ts` at run time (it would pull the dictionaries into every page) |
| `src/pages/routes.ts`                       | DOM-free page registry and path helpers (`pagePath`, `parsePagePath`, `counterpartPath`, `pageLang`, `notFoundLang`, `switchedAppUrl`, `canonicalUrl`), `SITE_ORIGIN`, owner URLs, `NAV_LABEL_KEYS`, `FOOTER_LINKS`                                                                                                |
| `src/pages/site-header.ts`                  | The site header in one place ([Site header](#site-header)): `SITE_LOGO`, `siteNavItems()`, `renderSiteHeader()`, `renderAppLogo()`, `expandSiteHeader()`. DOM-free; used by the build, the app and the tests, never by `site.ts`                                                                                   |
| `src/pages/site-footer.ts`                  | The site footer in one place ([Footer](#footer)): `renderSiteFooter(lang)` from the dictionaries and `FOOTER_LINKS`, filled in for `<!-- site-footer -->` by `expandSiteHeader`                                                                                                                                    |
| `src/ui/site-footer.css`                    | Footer styles shared by the app and the pages (imported by `src/ui/app.ts` and `site.css`)                                                                                                                                                                                                                         |
| `src/ui/site-nav.ts`, `src/ui/site-nav.css` | `createSiteNav(lang, current?)` for the app (its items are `siteNavItems()` from `src/pages/site-header.ts`, re-exported), the pure `footerItems()` the tests compare the generated footers against, `renderFooterLinks()` and `relocalizeLinks()` for the in-place language switch                                |
| `vite.pages.ts`                             | `findHtmlEntries(root)`: the build input map (every `index.html` and `404.html`); `siteHeader()`: the plugin that fills the header and footer placeholders                                                                                                                                                         |
| `vite.seo.ts`, `src/seo/*.ts`               | Build-time SEO: head tags and JSON-LD per page, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, 404 asset URLs ([SEO.md](SEO.md))                                                                                                                                                                        |
| `public/_headers` rule `/*/`                | `Cache-Control: no-cache, no-transform` on every directory-style page (see [DEPLOYMENT.md](DEPLOYMENT.md#rule--content-pages))                                                                                                                                                                                     |

## How the build finds pages

`vite.config.ts` passes `findHtmlEntries(root)` to `build.rolldownOptions.input` (Vite 8's name for `rollupOptions`). It walks the repository and returns every `index.html` and `404.html`, skipping `node_modules`, `dist`, `coverage`, `public` (copied verbatim by Vite) and every dot-directory (`.git`, `.claude`, `.github`, …). The root page keeps the key `index`, so the app's assets stay `assets/index-<hash>.*`; nested pages use their directory with `/` → `-` (`en/guide` → `en-guide`), and a `404.html` its directory plus `404` (`404`, `en-404`); each is emitted at its own path (`dist/en/404.html`).

`base: './'` makes every asset URL relative to its HTML file. Vite rewrites them per page: `./assets/…` for `/`, `../assets/…` for `/guide/`, `../../assets/…` for `/en/guide/`. All pages share one `assets/site-<hash>.js` (about 1 KiB) and one `assets/site-<hash>.css`. Code and styles used by both the app and the pages (the route table in `src/pages/routes.ts` and the Pretendard `@font-face` stylesheet) land in one shared chunk that every page including the app links; the bundler names it after its first module, currently `assets/routes-<hash>.js` and `assets/routes-<hash>.css` (see [Fonts](#fonts)). Internal links between pages are root-relative (`/guide/`), which is correct on production and on every preview, because Pages always serves the site at the root of its hostname.

`build.modulePreload.polyfill` is off: with several entries Vite would otherwise split its preload polyfill into a separate shared chunk, adding a request to the app for code neither entry needs (neither has preloadable chunks).

## Adding a page

**A content page in both languages** (e.g. a FAQ; `license` was added this way):

1. Add its id to `CONTENT_PAGES` and `NAV_LABEL_KEYS` in `src/pages/routes.ts`, a `nav.<id>` key to both dictionaries (`src/i18n/ko.ts`, `src/i18n/en.ts`) (it names the page in breadcrumbs and `llms.txt`), and its schema.org type to `PAGE_TYPE` in `src/seo/site.ts`. If it belongs in the header, also add it to a group of `NAV_GROUPS`; every page's header nav follows, because the header is generated ([Site header](#site-header)). A page added to the Learn group gets the hub level in its breadcrumb trail (`breadcrumbTrail`), so write the visible breadcrumb as home › 배우기 / Learn › page, and list it on the learn hub.
2. Copy an existing pair (for example `about/index.html` and `en/about/index.html`) to `<id>/index.html` and `en/<id>/index.html`. Update `<title>`, the meta description and the content. Keep section ids identical in both languages, keep the `<!-- site-header -->` and `<!-- site-footer -->` lines (the build turns them into this page's header, language link included, and footer). Do not write canonical, hreflang, `og:*`, `twitter:*` or JSON-LD: the build generates them, and the sitemap and `llms.txt` pick the page up from the registry.
3. Run `npm run check`. `tests/pages.test.ts` and `tests/seo.test.ts` list anything missing or inconsistent.

**A utility page** (e.g. a future `reset/index.html`): just create the directory and its `index.html`. The build picks it up, the `/*/` header rule covers it, and the CSP checks in `tests/pages.test.ts` run on it automatically. Add `<meta name="robots" content="noindex" />`; it is not in `CONTENT_PAGES`, so it stays out of the sitemap, `llms.txt` and the generated head tags.

## Writing and markup rules

- **CSP**: no inline `<script>` (every script has `src`; the lobby's link forwarder is the one hashed exception, [The lobby](#the-lobby--en)), no `<style>` blocks, no `style=` attributes, no `on*=` handlers, no `javascript:` URLs. Link the shared files exactly as the existing pages do: `<link rel="stylesheet" href="/src/pages/site.css" />` and `<script type="module" src="/src/pages/site.ts"></script>`.
- **Semantics**: `header` → `nav.site-nav` → `main#main` → `article.page` (`header.page-head` with `nav.breadcrumb` (app short title › the page's nav label, matching the BreadcrumbList JSON-LD), one `h1`, a lead and `p.page-meta` with a `<time datetime="YYYY-MM-DD">`; then `nav.toc`, `div.page-body` of `section`s with `h2`/`h3`) → `footer`. Tables get `thead`/`th scope`.
- **Tables**: every `<table>` sits in `<div class="table-wrap" role="region" tabindex="0" aria-labelledby="caption-<name>">` and has `<caption id="caption-<name>">`. The wrapper scrolls sideways on narrow screens so the page itself never does; `tabindex="0"` lets keyboard users focus the region and scroll it with the arrow keys (Safari never makes scroll containers focusable on its own; WCAG 2.1.1), and the caption gives the region and the table an accessible name. `.table-wrap:focus-visible` draws the focus ring. Use the same caption ids in both languages. The simulator's chart data tables follow the same rule: `.chart-table-wrap` is a focusable `role="region"` named by its chart title (`src/ui/charts.ts`, #68).
- **Numbers that come from code** use `<data data-k="…" value="…">shown</data>`; the test compares both the `value` and the shown text with the code. Parameter cards are `section.param#param-<id>[data-param][data-unit]`, settings `section.setting#setting-<key>[data-setting]`, constants `tr[data-constant]`.
- **Content**: write natural Korean and English (not word-for-word translation), keep claims consistent with `docs/MODEL.md` and `src/sim`, avoid describing UI details that are likely to change, and update the "last updated" date (`p.page-meta <time datetime>`, both languages) when a page changes materially: it is also the page's sitemap `lastmod` and JSON-LD `dateModified`, and the build warns when a page was committed after it ([SEO.md](SEO.md#sitemap-and-lastmod)). Korean uses `word-break: keep-all` so words are not split.
- **Colour**: use the page colour roles for accent text and filled controls, not `--accent` (see [Colour contrast](#colour-contrast)).
- Format with Prettier (`npx prettier --write <file>`); `npm run format:check` covers HTML.

## Site header

The header is not written by hand. Every content page and both 404 pages have one line where the header goes, right after the skip link:

```html
<a class="skip-link" href="#main">…</a>
<!-- site-header -->
<main id="main" class="site-main">…</main>
```

`siteHeader()` in `vite.pages.ts` is a `transformIndexHtml` hook (`order: 'pre'`, so Vite then handles the logo URL like hand-written markup; it runs in `npm run dev` too) that replaces the line with `renderSiteHeader(lang, page)` from `src/pages/site-header.ts`. Language and page come from the source path (`headerRouteOf`: `/en/guide/index.html` → `en`, `guide`; `/404.html` → `ko`, no current page). The built HTML therefore contains the complete static header, for crawlers and readers without JavaScript:

- `a.site-brand` to the simulator of the page's language: the logo `<img>` (`SITE_LOGO`) and the brand text (`app.shortTitle`);
- `nav.site-nav` with `siteNavItems(lang, page)` (the list the app's `createSiteNav` uses), the current page marked `aria-current="page"`. The items are grouped (#162): `ul.site-nav-list` holds one `li.site-nav-group[data-group="play|learn"]` per `NAV_GROUPS` entry, which holds the group's head link (`a.site-nav-link.site-nav-head`, bold: the lobby or the learn hub) and, when the group has children, `ul.site-nav-sub` named by `aria-label` = the head's label. Every link keeps `data-page`, so DOM order is the focus order: skip link → brand → Play → Learn → guide → model → parameters → species → language link. No script, no disclosure widget: the groups are plain nested lists, readable without JavaScript. A head whose child is the current page is styled with `:has()` only; `aria-current` stays on the one current link. Above 560 px a rule separates the groups; below, the groups may wrap onto two rows and the bold head marks each group (320 px: Korean fits one row, English wraps to two);
- `a.lang-switch[data-lang-switch]` to the same page in the other language (the other language's simulator on a 404). `site.ts` adds the `#hash` at run time.

**One logo.** `SITE_LOGO` is the only place the header logo is named: `/header-logo.svg` (the owner's icon, [BRANDING.md](BRANDING.md#assets)), 40 px in the app header and 32 px in the content-page header. The app takes it from the same constant: `src/ui/app.ts` builds its logo with `logoAttrs('app')`, and the static head of `play/index.html` / `en/play/index.html` has an `<!-- app-logo -->` line the same plugin replaces with `renderAppLogo()`. To change the logo or its size, change `SITE_LOGO` and nothing else.

A placeholder on a page whose path the plugin cannot resolve, `<!-- site-header -->` on the simulator or `<!-- app-logo -->` on a content page fails the build. `tests/pages.test.ts` runs the same `expandSiteHeader` over the sources, so every other page test sees the header as built, and fails if a source hand-writes a header or a logo `<img>`, lacks its placeholder, or if any page's header logo (src, size, alt) differs from `SITE_LOGO`.

## Patch notes

`/patch-notes/` and `/en/patch-notes/` are a notice board of releases. The sources (`patch-notes/index.html`, `en/patch-notes/index.html`) hold the head, breadcrumb, `h1`, lead, "last updated" date and footer like any content page, and one `<!-- patch-notes -->` line where the board goes. `patchNotes(version)` in `vite.pages.ts` (`order: 'pre'`, dev and build) replaces it with `renderPatchNotes(lang, version)` from `src/pages/patch-notes-page.ts`:

- `nav.toc.patch-index`: a chip per version linking its card, the newest marked "최신" / "Latest";
- `div.page-body.patch-board`: one `section.patch-card#v<x>-<y>-<z>` per version (`versionAnchor`, e.g. `#v0-2-9`), newest first. Each card shows the version badge (a link to its own anchor), the date, a NEW tag on the newest card, the title (`h2`), the bullets grouped under plain-word category headings (`h3`: 새 기능 / New, 개선 / Improvements, 버그 수정 / Bug fixes, 보안 / Security, 접근성 / Accessibility, 알려진 이슈 / Known issues; titles, bullets and headings carry no emoji since #350, audit F-29, and `tests/patch-notes.test.ts` keeps it so) with their issue links, and the PRs and the GitHub release in its foot.

The words live in `src/content/patch-notes.ts` (`PATCH_NOTES`, typed data, ko and en written separately), never in the HTML. The board shows the entries up to the build's `package.json` version (`releasedNotes`), so an entry written ahead for the next release appears with it. `vite.seo.ts` expands the same placeholder for `llms-full.txt`, and `tests/pages.test.ts` reads the pages expanded. `tests/patch-notes.test.ts` requires an entry, dated as in `CHANGELOG.md`, for every released version, the newest-first order, both languages, 2–6 bullets and the content framing rules (no blood, death or gore words), and a "last updated" date no older than the newest release. Adding an entry is part of every release ([CONTRIBUTING.md](../CONTRIBUTING.md#release-cadence)).

The app's version dialog links "패치노트 보기" / "Patch notes" to the running version's card, and the update banner links "바뀐 점 보기" / "What's new" to the deployed version's card (`src/ui/version.ts`; both follow an in-app language switch through `data-page`).

## Learn hub

`/learn/` and `/en/learn/` (`learn/index.html`, `en/learn/index.html`, #162, design §3.1 and R13 (a)) are the entry to all explanatory content. They are hand-written like any content page, in each language separately, with five sections: `#start` (a five-step reading path from a first Simple run), `#pages` (every page under the hub plus the Advanced manual `/guide/#advanced` and the preliminary results `/model/#results`), `#questions` (the lobby FAQ `/#faq`, the guide FAQ `/guide/#faq`, patch notes, about), `#method` (what the simulator teaches: Monte Carlo, confidence intervals, sensitivity analysis) and `#sources` (the model, species and research documents on GitHub). Each listed page is an `li` of `ul.learn-list` with the link first and a one-line `p` description. Its first step opens the play page itself (`/play/`, `/en/play/`; it used to go to the lobby).

The Learn pages link into the simulator (#348, audit F-26): each observed match-up on the model page (`#matchup-elephants-and-lions`, `-buffalo-and-lions`, `-brown-bears-and-wolves`, `-brown-bears-and-tigers`) ends with "시뮬레이터에서 이 대결 해 보기 / Try this match-up in the simulator", a Simple link of the preset that plays it, and the parameters page's `#how-to-read` points at the play page and the guide's classic lab (`/guide/#advanced-classic`), where those values are changed; a content page hands the play page only Simple links, so classic is reached through the Advanced switch. `tests/learn-play-links.test.ts` rebuilds each preset link from `FREE_PRESETS` and fails after a model bump until the links are rewritten.

The build gives it a `CollectionPage` node whose `hasPart` names the pages under it ([SEO.md](SEO.md#structured-data-json-ld)). Its breadcrumb is home › 배우기 / Learn; the pages under it (`LEARN_CHILDREN`: guide, model, parameters, species) show home › 배우기 › page, as their BreadcrumbList does. `tests/pages.test.ts` requires the hub to link every child, the Advanced manual, both FAQs and the patch notes, each with a description; it has no `<section id="faq">`, so it carries no `FAQPage`.

## Species guide

`/species/` and `/en/species/` (`species/index.html`, `en/species/index.html`, #162) list every species of the free roster, which includes every classic species. The sources hold the head, breadcrumb (home › 배우기 › 종 도감 / Species), `h1`, lead and "last updated" date, and one `<!-- species-guide -->` line. `speciesGuide()` in `vite.pages.ts` (`order: 'pre'`, dev and build) replaces it with `renderSpeciesGuide(lang)` from `src/pages/species-page.ts`, like the patch notes board; `vite.seo.ts` expands it for `llms-full.txt` and `tests/pages.test.ts` reads the page expanded.

**No hand-typed numbers.** Every value comes from the registries at build time: era, mass (min, mode, max and the mass evidence tag), body radius, `social` and `canLatch` from `FREE_SPECIES` (`src/sim/free/species.ts`); the classic roles from `HEAVY_SPECIES_IDS` / `PACK_SPECIES_IDS` (a species with no legacy entry, such as the polar bear, reads "none (free matchups only)"); the presets from `FREE_PRESETS` (held presets are listed with a note that Simple mode does not show them yet); names from the dictionaries (`species.<id>`). Only a scientific name and a one- or two-sentence neutral note per species are curated, in `src/content/species-guide.ts`. Numbers are `<data data-k value>` elements so the test can compare value and shown text.

The page has `nav.toc`, then `div.page-body` with `#overview` (a table: era, mass range, group living, latching), one `section.sp-card#sp-<id>` per species in registry order, and `#about-data` (where the numbers come from, evidence levels, the disclaimer). Each card shows:

- the species' character icon (#172, [ICONS.md](ICONS.md)), 64 px in the card head and 24 px before the name in the overview table: a same-origin `<img>` from `/icons/species/`, `alt=""` and `aria-hidden`, the name stays the text; no other images;
- the replay glyph, small (16 px) in the body-radius fact: an `aria-hidden` inline SVG triangle or dot chosen like the replay chooses it (`freeSideGlyph` of the body-radius mode), still the only SVG on the page;
- the era: 현생 / Living today, or a range in years before present from the `Ma` values;
- a **만약에 / what-if** tag (design R15 (a)) on a species that shared no time with any other species in the roster: `isWhatIf` applies the era rule of `matchupClass` (`erasNeverMet` in `src/sim/species.ts`) to every other species. Today that is _Utahraptor_ and _Spinosaurus_ (_T. rex_ lost it when _Triceratops_, of the same age, joined in #189);
- the _Homo erectus_ card carries the thought-experiment note (`matchup.thoughtExperiment`, [SPECIES.md §9](SPECIES.md#9-content-rules));
- **해 보기 / Try it**: a Simple link ([SHARING.md](SHARING.md#simple-links)) to the play page of the page's language: the species 1 vs 1 against side B of Simple's default preset (the tiger; the lion for the tiger), every other setting at Simple's defaults, written with `hashFromFreeConfig(…, { simple: true })` and checked with `simpleCanShow`, so `routeLink` opens Simple with the species preselected.

`tests/species-page.test.ts` checks that the page lists every registry species in both languages and every preset under both its species, that every `<data>` value and its shown text equal the registry, the flags, the what-if tag (only where `isWhatIf`), the glyph, that every Try-it link routes to Simple with `[species, opponent]` 1 vs 1, that the only images are the species icons (two per species, its own on its card and its overview row, decorative) and the only SVGs the two glyph shapes, and the content framing words. The link checker in `tests/pages.test.ts` accepts a play-page fragment only when it is such a Simple link.

## The lobby (`/`, `/en/`)

`index.html` (Korean) and `en/index.html` (English) are the home page (#142, design R2 in [RENEWAL-1.0.md §3.1](design/RENEWAL-1.0.md#31-surfaces-and-urls)). They keep the title (`app.documentTitle`) and description the simulator ranked with, and the build adds canonical, hreflang, Open Graph and JSON-LD (`WebApplication` and `FAQPage` from the visible FAQ) as before. The body:

```html
<a class="skip-link" href="#main">…</a>
<!-- site-header -->
<main id="main" class="lobby">
  <section class="lobby-hero" id="play">…</section>
  <!-- the arena (two side illustrations), the only <h1> (app.title), a lead, the big play link to /play/, a note -->
  <section class="site-intro" id="intro">…</section>
  <!-- answer-first intro -->
  <section class="site-faq" id="faq">…</section>
  <!-- visible Q&A -->
</main>
<!-- site-footer -->
```

- **Forwarder first.** The first element after `<meta charset>` is the one inline script of the site. It forwards old links to the play page with `location.replace`, before the browser renders anything, so an old link never flashes the lobby and adds no history entry. Its SHA-256 is the only hash in the CSP's `script-src` ([SHARING.md](SHARING.md#link-routing), [DEPLOYMENT.md](DEPLOYMENT.md#rule--every-response)). Both languages carry the identical script, so one hash covers both. When you edit it, recompute the hash, then update `public/_headers` and `RESULT_HEADERS` in `src/share/result-function.ts`; `tests/pages.test.ts` and `tests/seo.test.ts` name the hash they expect.
- **Play first, light.** The hero opens with the arena (#301): `div.lobby-arena` (`aria-hidden`) holds the two approved side illustrations, `src/assets/art/trex.svg` (mirrored by CSS so it faces the tiger) and `src/assets/art/tiger.svg`, each an `<img alt="">` that Vite emits as a hashed `/assets/` file (5 KB and 23 KB), the side names (`lobby.sideA`, `lobby.sideB`) and the word between them (`lobby.versus`: 대 / vs, not a VS badge). Then come the `<h1>`, a one-line lead, one big link to the play page (`a.lobby-play`) and a short note. The lobby's sources link only `site.css`, `src/pages/lobby.css` and `site.ts`. Built, that is the page's own `site-<hash>.js` (about 1 KiB) and CSS, plus the chunk shared by every page, `routes-<hash>.js` and `routes-<hash>.css` (the route table and the Pretendard `@font-face` rules), and the font subsets it uses. It never loads the app bundle, the dictionaries or a worker.
- **Crawlable text kept.** The intro and FAQ that `/` had before #142 are kept word for word, inside `<main>`, with two exceptions: the FAQ answer that pointed at "the simulator above" now says to open the simulator, and the answer to "어떤 동물을 고를 수 있나요? / Which animals can I choose?" (`faq.a5`), which listed only the classic species, names every species of the registry, living before extinct, and ends with a link to the species guide (`faq.a5Link`, #348, audit F-27); `tests/faq-species.test.ts` fails when a new species is missing from it. They count toward AdSense gate G1 and feed `FAQPage` and `llms-full.txt`. The intro says what the simulator is, how it works in four steps and what you learn, and links the Learn pages: the guide, the model's preliminary results (`/model/#results`) and the parameters. It also links the tour on the play page (`/play/?tour=1`). It states no simulation result numbers; the only number (22 parameters) is pinned to `PARAMS.length` by a test.
- **Bound to message keys.** Every text in the hero, intro, FAQ and footer has `data-i18n="<key>"` and repeats `DICTIONARIES[lang][key]` exactly (`lobby.*`, `intro.*`, `faq.*`). The tests compare the ordered key list of the two languages, so ko and en stay in parity. Nothing translates the lobby in place: its language link opens the other lobby.

After the lobby's load event, `site.ts` prefetches the simulator page of the same language, the files it loads and the simulation worker, from the list the build writes into `<meta name="play-prefetch">` (`vite.prefetch.ts`, `src/pages/play-prefetch.ts`). Nothing is prefetched when the browser asks to save data. Why and the measurements: [PERFORMANCE.md](PERFORMANCE.md#lobby-prefetch-332) (#332).

## The play pages (`/play/`, `/en/play/`)

`play/index.html` and `en/play/index.html` hold the app. They carry `<meta name="robots" content="noindex, follow">`, their own title (`play.documentTitle`, which the app also sets as `document.title`) and a description. `parsePagePath` does not know them, so they get no canonical, hreflang or JSON-LD and are not in the sitemap or `llms.txt`. `vite.seo.ts` adds only the social tags (`injectPlayHead`: Open Graph with the language's card and `og:url` = the play page, and the Twitter card), because settings links and **Run it yourself** links point here and should unfurl in chat apps. The app's site nav marks no item as the current page here; it marks Play as the section, or the Animal Cup while the cup is open (`createSiteNav(lang, null, section)`, #340). The body:

```html
<div id="app">
  <header class="app-header app-static-head">…</header>
  <!-- logo, the only <h1>, link to the other language's play page; the app replaces it -->
  <p class="app-load-note" data-nosnippet>…</p>
  <!-- shown after 6 s if the app never starts; the app removes it -->
</div>
<noscript>…</noscript>
<!-- site-footer -->
```

- **Static header and `<h1>`.** `#app` starts with a static header in the app header's classes: the logo (the `<!-- app-logo -->` line, see [Site header](#site-header)), `<h1 data-i18n="app.title">` and `<a data-lang-switch hreflang lang data-i18n="lang.switch">` to the other language's play page. `startApp` moves the `<h1>` into its own header and removes the rest (the language button replaces the link), so the page always has exactly one `<h1>`.
- **App header (#340, audit F-13).** The first Tab stop is the skip link **본문으로 건너뛰기 / Skip to content** (`#main`). Then the brand (logo, the `<h1>`, the version badge, the tagline) and the language button, then one row with the shared site nav and the app's own actions (`div.app-tools`, a labelled group: **설정 링크 복사 / Copy settings link** and **튜토리얼 / Tutorial**). The Animal Cup is a nav link, not a button.
- **Load failures (#350, audit F-28).** If the app's script never runs (a page from before the last deploy asking for files that are gone, or a blocked file), `#app` keeps a static note that a CSS animation reveals after 6 s: the simulator is taking a while, reload the page (`.app-load-note`, `data-nosnippet`, hidden under `@media (scripting: none)` where the noscript text speaks). When a lazily loaded part fails later (replay, tour, cup, live mode, import box), Vite's `vite:preloadError` event shows a banner under the header with a **새로 고침 / Reload** button (`load.chunkFailed`), read out once. A simulation worker that never starts reports "브라우저가 계산 작업자(Web Worker)를 시작하지 못했습니다…" (`run.workerFailed`, `src/ui/worker-error.ts`) instead of the internal "worker failed to start"; an error thrown inside a running worker keeps its message.
- **No layout shift.** `#app` reserves one viewport (`min-height: 100vh` / `100svh` in `src/ui/styles.css`), so the footer starts below the fold before the app mounts and stays there after it. Without JavaScript (`@media (scripting: none)`) `#app` drops the reservation and shows only the static header, followed by the `<noscript>` notice.
- **Translatable in place.** Every static text element has `data-i18n="<key>"`, so the app's `applyI18n` translates it when the language switches. Links that carry `data-page` (plus `data-href-suffix`) are re-pointed by `relocalizeLinks`.

### Simple mode and the Advanced switch

#146, design §3.2 ([RENEWAL-1.0.md](design/RENEWAL-1.0.md#32-simple-mode-and-advanced-mode)), owner decisions R1 (Simple runs on the free engine), R3 (a fresh seed per Run) and R4 (b).

- **When.** A cold play page (no settings in the fragment and no tour deep link, [SHARING.md](SHARING.md#link-routing)) opens Simple mode at preset #1, lion vs tiger 1:1. A link Simple mode wrote (marked `ui: "simple"`, #154) opens Simple again with its config and seed. Every other link that carries settings opens the same mode as before: free links the free form, all other links classic ([Simple links](SHARING.md#simple-links)).
- **Config panel.** The **고급 설정 / Advanced** switch (a checkbox with `role="switch"`), then the match-up as one sentence (#335, audit F-08): "어떤 대결을 500번 돌려 볼까요? / Which match-up should we run 500 times?" with the run count Simple will use, and per side the picked species' icon (32 px, decorative), a species picker grouped extant / extinct and a count field up to the engine caps (labels name the side; Korean reads "사자 1 마리", English "1 Lion"). Run follows the sentence. On a screen 1000 px or wider the Simple config panel does not stick or scroll itself, and Run sticks to the top of the window while the panel is in view; narrower, the panel is a flex column that draws Run last, stuck to the bottom of the screen. Below Run come the preset cards of `readyPresets()` (held presets stay out): name and both teams, the first six plus the picked one until "추천 대결 19개 모두 보기 / Show all 19 presets" (`presetShown` in `simple-model.ts`); the matching card is pressed and its "Why?" line, `FreePreset.why`, is shown. Then the quick counts per side, 1 · 2 · 5 · 10 · 50 · 100 · 1,000, which stop at 100 for a social species (R4). The _H. erectus_ thought-experiment note appears whenever it is picked. A note says when the config holds values changed under Advanced that Simple will not use. Another says before the Run that a large match-up can take a few minutes, and that the progress bar and Cancel are there, when the run count Simple will use times both counts reaches 150,000 (`simpleLongRun`, `SIMPLE_LONG_RUN_WORK`, #347, audit F-22; T. rex 10 vs tiger 1,000 took 91 s on four cores). No preset reaches it.
- **Run.** Every Run draws a fresh seed (`crypto.getRandomValues`) and runs the species and counts with every hidden setting at its default (`simpleRunConfig`); the work budget lowers the run count as usual, and only as far as the current counts need: Simple edits re-apply the requested run count, so shrinking the counts after a large matchup gives the full count back (`withRequestedRuns`). Simple leaves a cold address alone until the first Run, then writes the run's v3 link (seed included, with the Simple-mode marker while the config has no hidden edits). **설정 링크 복사 / Copy settings link** writes it too. A page opened from such a link keeps the link's seed for its first Run, so the link reproduces.
- **Results.** The verdict header (both character icons, 40 px, `aria-hidden`, #172; also in Advanced), the win share bar (side A blue, side B orange, draws grey; a `role="img"` with the shares in its label), the verdict sentence, its 95 % interval with a link to how the model page computes it (`/model/#statistics`, `verdict.precisionLink`, also in Advanced and classic, #348, audit F-26), the rout notice when a group's morale broke, from the second run of a visit the **지난 판과 비교 / Compared with the last run** box (#337, below), and per side the still standing / fled / incapacitated means with their share of the side, the line of how the runs ended and, when flight ended most of them, one line on why (morale broke from wounds or fallen allies, `simple.routWhy`, #328) with a link to the free model's morale and flight rules (`/model/#free-model`, `simple.routWhyLink`, #348), then one row of actions (#346, audit F-21): **다시 실행 / Run again (new seed)** (#339), the share button and result-page link, and **다음 대결 / Next match**, a closed `details` with up to three buttons that set a match-up one step away and run it (`src/ui/next-match.ts`, F-25): the sides swapped (not for a mirror match of equal counts), the side that won fewer runs doubled (B on a tie, within the per-side and total limits), and side B replaced by the species nearest in preset body mass. The flight note above the results (`simple.flightNote`) says that no animal backs off for size alone but one may run when its morale breaks (#328; it used to say every animal fights to the end, which the default lion vs tiger contradicts with over 99 % of runs ended by flight). The basis line and the stat cards sit behind **자세히 / Details**, below the actions row; the basis line says what the seed is for (`simple.basis`, #341, audit F-14); the replay follows as in the free form. On the first Run the actions row is part of the skeleton (#251), its contents invisible until the result.
- **Compared with the last run** (#337, audit F-10, mockup C2). The page keeps the newest three results of the visit in memory (nothing is stored; reopening the page starts empty) and, from the second one, shows a box under the verdict in Simple and Advanced: what changed (a side's team, the run count, or "other settings: n" for everything else; "nothing changed" when only the seed differs), side A's win share in the last run and this one with a short bar each, one sentence on how many points it moved, a note when the gap is within run-to-run noise (two-share check at 95 %), how the battles ended in both, and **최근 기록 / Recent runs** with one line per run. A re-run draws the box at the click with the new settings and invisible placeholders for the new values, so filling them in moves nothing below. Logic: `src/ui/compare-model.ts`; view: `src/ui/compare-view.ts`.
- **Counts changed by the limits** (#345, audit F-20). When a count edit keeps another number than the one typed (below 1, over 5,000 per side, over 5,500 for both sides, or a fraction), a line under the sentence says which side's count was set to what and why ("A 진영 수를 5,000에 맞췄습니다. 한 진영은 최대 5,000입니다."), the field gets `aria-invalid="true"` and points at that line, and the line is read out once. Raising side A over the total lowers side B, and the line names B. The Advanced free form does the same under each count field. The line goes at the next edit. Logic: `countAdjustments` in `src/ui/free-form-model.ts` (`tests/count-adjust.test.ts`); words: `free.countAdjusted.*`.
- **Advanced.** Switching on shows today's full free form with the same config, and below the switch today's classic / free radio group, which reaches the classic simulator. Switching off returns to Simple; from classic it shows Simple with the free config. Next to the switch, Advanced shows a small **? 설명서 / Manual** link (new tab) to the guide's manual: `#advanced` for the free form, `#advanced-classic` for classic (#158).
- **Tours.** In Simple mode the tour button and the first-visit offer start the five-step Simple tour; under Advanced the tour button opens classic and the classic tour (#158, [TUTORIAL.md](TUTORIAL.md#starting-the-tour)).
- **Files.** `src/ui/simple-mode.ts` (view), `src/ui/simple-model.ts` (pure, `tests/simple-mode.test.ts`), `src/ui/simple-mode.css`; `free-mode.ts` holds both views (`setView`), `app.ts` the switch. Words: `view.*` and `simple.*` in both dictionaries.
- **Later (#125).** The Free/Lab split with the trait table, replay autoplay and the R1 banner decision.

### Live battle mode

#183 (with the bar of #222), design §4.3, §4.4 and §10.2; owner decisions R5 (cards 1–14), R6 (adaptive gates) and R8 (the what-if pack off by default).

- **Where.** **실시간 대결 / Live battle** next to **Copy settings code** under the free form of Advanced mode opens a section at the end of the results panel (`src/ui/live.ts`, a lazy chunk with `cards-ui.ts`, `chance-bar.ts`, `live-model.ts`, `what-if.ts` and `live.css`). Simple mode never shows it, and switching to Simple closes it. While it is open, the empty-results prompt above it is hidden (#346, audit F-21). A link that carries a live battle ([SHARING.md](SHARING.md#live-battle-live)) opens the free form with the section open, replays that battle with its cards and, at the end, says whether it matches the shared snapshot exactly. The address keeps that link while the battle is on screen, so a reload reopens it (#239); Close, a new battle, a view or engine switch or an edit writes the plain config again ([SHARING.md](SHARING.md#live-battle-live)).
- **Prepare.** The live run (run 0 of the config; **새 판 / New battle** moves to the next run) is simulated on the warm live worker; when gate (a) fails it is measured once more on the warm worker. The gates (`planLiveCards`, [PERFORMANCE.md](PERFORMANCE.md#live-card-gates-181)) use the live run's `liveSimMs` as the per-run cost, `c_obs` 1.3, the pool's worker count, a 15 s pause and a 30 s prediction window. The live chance is computed for 8 checkpoints × 32 branches within the prediction window, else the bar shows the 전력 비율. The what-if baseline (200 runs, #182) runs alongside at P2.
- **Play.** Auto speed fits the remaining battle into about 52 s on the replay's speed steps (0.5×–16×) and slows to 0.5× for one battle second at first contact and the decisive moment (`live-model.ts`). The pause goes to the checkpoint closest to 50 % within 25–60 % of the battle (`pauseTime`); the replay cannot be played or scrubbed past it until the pause ends (`FreeReplayView.stopAt`).
- **Pause.** Three cards from `drawCards` (seed, run, pause 0, reroll count), one redraw, **카드 없이 계속 / Continue without a card**. Each card shows its name, effect and what-if tag, and a button per side it can be played on; under each button the what-if shift once it is known. The first card button takes the focus. A pick applies at `ceil(T / DT) + 1`, re-simulates on the live worker, splices the fork onto the trace (`spliceForkTrace`) and swaps at the playhead (`load(…, { startAt })`); the live chance after the card is recomputed as the gate plan says (all, the next 2 first, or the strength ratio). Giant and Pocket scale the glyphs of their side (render only).
- **Pre-battle and no cards.** When gate (a) fails, the offer appears before **시작 / Start** with "대결 규모가 커서 출전 전 변수만 씁니다" and the pick applies at tick 0; when not even that fits, the battle runs without cards and says so.
- **End.** Result line, banners (UPSET, COMEBACK, CARD SWING, PHOTO FINISH; `banners` in `live-model.ts`) and **결과 링크 복사 / Copy result link**: a free result link v3 with the card log and the one-run snapshot.
- **Text and accessibility.** Text nodes only; the bar's value is announced politely only when its checkpoint changes; captions (첫 접촉, 포위, 기세, 승부처) and banners are in polite live regions; everything is a native button or checkbox. Words: `live.*` and `whatIf.*` in both dictionaries, checked against the banned-words list.
- **Not yet.** Predictions and votes, names on entities, sound and the stream overlay are M4; the re-simulation p95 on the owner's reference streamer PC is still open (#126).

### Animal Cup

#275, design §4.2; owner decisions R7 and R31. Details in [CUP.md §12](CUP.md#12-cup-runner-on-play).

- **Where.** **동물 최강전 / Animal Cup** in the site nav of every page (after **대결하기**, #340) links `/play/#cup=play`, which opens the cup over the Simple and Advanced views (`src/ui/cup/`, a lazy chunk warmed on hover of the link); the address is `#cup=play` while it is open, so a reload reopens it, and the nav marks the link as the current section. **나가기 / Leave** returns to Simple. The settings-link button is hidden while the cup is shown.
- **Setup.** Length (짧게 · 기본 · 길게 and the Quick 8 best-of-3 variant, each with its estimate, "기본 · 약 44분", #276, [CUP.md §13](CUP.md#13-length-presets)), decider (one live battle, or opinion pick), a fresh seed, and the bracket preview with each entrant's species icon.
- **Play.** Beats with a running countdown: intro and prediction (30 s, 예상 승률 from the 100-run batch), the battle in Live battle mode (embedded: no Close, New battle, Start, what-if pack, share or banners), the card pause (20 s, then no card), result (15 s, 판정승 only for a drawn battle), recap (10 s, the bracket), then the champion. The next match's batch runs on the workers while a match plays.
- **Banners, strip, recap.** UPSET, COMEBACK and CARD SWING under the result line and in the recap card, each a rule over reproducible data ([CUP.md §15](CUP.md#15-banners-late-joiner-strip-and-recap-card), #278); a late-joiner strip under the disclaimer says where the cup is; the recap card looks back on the match just played and ahead to the next one.
- **Resume.** The cup state is checkpointed in `localStorage` (`trexsim.cup`) after every battle; opening the cup again (a reload of `#cup=play`) offers to resume or start over, and a checkpoint that does not validate offers only a restart ([CUP.md §16](CUP.md#16-checkpoint-and-resume), #279). The privacy pages list the key.
- **Links.** The result and champion beats have **대회 링크 복사** and **결과 카드**; `#cup=<payload>` opens a shared cup, re-simulates it and checks it, and `/r/?c=<payload>` is its result page with the bracket card ([SHARING.md, Cup links](SHARING.md#cup-links), #277).
- **Text.** The required "가상 시뮬레이션 · 실제 동물 싸움과 무관 / Simulation only, not real animal fighting" line sits under the title (design §3.3). Words: `nav.cup` (its site nav link, #340) in both dictionaries, the rest in `src/ui/cup/cup-words.ts`, checked against the banned-words list (`tests/cup-runner.test.ts`).

### The guide's Advanced settings manual

The guide (`guide/index.html`, `en/guide/index.html`, written separately in each language) carries the manual the app links (#158). Its anchors are part of the app's contract: `manualHref` in `src/ui/tour-model.ts` links `#advanced`, `#advanced-free` and `#advanced-classic`, and `tests/tour.test.ts` fails if one is missing on either page. The sections, in order: `#simple` (Simple mode), `#advanced` with the subsections `#advanced-free` (form), `#advanced-traits` (min / mode / max), `#advanced-buff` (pack buff), `#advanced-globals`, `#advanced-settings`, `#advanced-budget` (work budget), `#advanced-classic` (the classic lab), `#advanced-results` (result cards and replay), `#advanced-share` (links, codes, result links, reproduction check), `#advanced-live` (Live battle mode and variable cards, #183) and `#advanced-limits` (limits and the provisional calibration), then the classic steps 1–7 (`#presets` … `#share`, ids unchanged), the tutorial, FAQ and troubleshooting. When the free form, its defaults or its result cards change, update these sections in both languages.

## Footer

Every page (the lobbies, both play pages, all content pages including the license pages, the 404 and `/r/` pages) has exactly one static `<footer class="site-footer">`. The sources contain only the `<!-- site-footer -->` line; the build (and the dev server) replaces it with `renderSiteFooter(lang)` from `src/pages/site-footer.ts`, the same plugin pass that fills the header (`expandSiteHeader`, [Site header](#site-header)), so a disclaimer or link change is one edit in the dictionaries or `FOOTER_LINKS` (#64). The footer contains:

1. the educational disclaimer (`footer.disclaimer`, including that the site does not promote or endorse real animal fighting);
2. `ul.footer-links` in the order of `FOOTER_LINKS` (`src/pages/routes.ts`): about · patch notes · privacy · license (site pages of the page's language; patch notes moved here from the header in #162), source code (GitHub repository, `rel="noopener"`), blog `https://vinylims.com` and Linktree `https://link.vinylims.com` (both `rel="me noopener"`, they identify the owner);
3. `p.footer-meta`: "시뮬레이션은 모두 브라우저에서 실행됩니다 / Simulations run in your browser", the copyright line and the version link to the GitHub releases, whose number is filled in by script ([VERSIONING.md](VERSIONING.md#footer-version)).

All links are in the static HTML; nothing a crawler needs is generated at run time. The old app footer claim "서버 전송 · 추적 없음 / No server, no tracking" is gone, because it would become false once ads are added ([ADSENSE.md](ADSENSE.md)). The app no longer renders a footer of its own: it fills the version, and on a language switch rebuilds the links (`renderFooterLinks`) and re-translates the rest. Styles: `src/ui/site-footer.css`.

`/reset/` (the reset confirmation, #333) and `/reset/run/` (the clearing page, about half a second on screen) are utility pages: noindex, no header or footer ([VERSIONING.md](VERSIONING.md#reset-and-reload)). `/bench/`, the live benchmark kit of #191 ([PERFORMANCE.md](PERFORMANCE.md#live-benchmark-191)), is a hidden utility page: noindex, no header or footer, linked from nowhere, ko and en text side by side. `/overlay/` and `/en/overlay/`, the streamer mode broadcast view (#313, [CUP.md §17](CUP.md#17-streamer-mode)), are noindex too and have no header or footer: they are captured into a stream, not read. Each carries a visually hidden `<h1>` with its title, so the page has a heading for screen readers (#350, axe `page-has-heading-one`). `/studio/` and `/en/studio/`, the streamer's control page (#314, [CUP.md §17](CUP.md#17-streamer-mode)), are noindex as well and have no site header or footer, so a click during a stream cannot leave the page; their own `<h1>` names the page. The production build leaves out the overlay and studio pages until the OBS test of #311 passes; only preview deployments serve them (#391, [CUP.md §17](CUP.md#17-streamer-mode)).

## Colour contrast

All page text is normal size, so WCAG 2.x AA needs a contrast ratio of at least **4.5:1**. Since #301 the site has one dark "arena" theme and no light theme: `color-scheme: dark`, one `theme-color` (`#0d0f16`). Both stylesheets define these colour roles in their `:root` blocks (`src/ui/styles.css` is the source, `site.css` mirrors it), so the simulator and the pages use the same colours for links and filled buttons:

| Role                  | Value                            | Used for                                             |
| --------------------- | -------------------------------- | ---------------------------------------------------- |
| `--accent-text`       | `var(--accent-hover)`: `#9fb6ff` | Links, eyebrow, parameter chips, TOC hover           |
| `--accent-fill`       | `#f2f3f7`                        | Background of the button, skip link and step numbers |
| `--accent-fill-hover` | `#ffffff`                        | Button hover                                         |
| `--accent-fill-fg`    | `#0d0f16`                        | Text on the filled controls                          |
| `--control-border`    | `#6b7391`                        | Outline of inputs and selects (≥ 3:1, WCAG 1.4.11)   |

Links inside `.warning` boxes use `--warn-fg` (underlined, thicker underline on hover). Link hover switches to `--fg`. `--accent` (`#5b8bff`) is kept for non-text decoration (formula border, current-nav underline); the focus ring uses `--focus`.

Checked pairs, computed with the WCAG 2.x formula:

| Text on background                          | Where                                       | Ratio   |
| ------------------------------------------- | ------------------------------------------- | ------- |
| `--fg` on `--bg`                            | Body text                                   | 17.26:1 |
| `--muted` on `--surface-2`                  | Tags (lowest muted pair)                    | 7.91:1  |
| `--accent-text` on `--bg`                   | Links, eyebrow                              | 9.67:1  |
| `--accent-text` on `--surface`              | Links in cards and notes, parameter chips   | 8.67:1  |
| `--accent-text` on `--surface-2`            | Code inside links                           | 7.58:1  |
| `--accent-fill-fg` on `--accent-fill`       | Button, skip link, step numbers             | 17.26:1 |
| `--accent-fill-fg` on `--accent-fill-hover` | Button hover                                | 19.14:1 |
| `--warn-fg` on `--warn-bg`                  | Warning text and its links, speculative tag | 10.53:1 |

`tests/pages.test.ts` resolves these pairs from `site.css` (its `:root` tokens plus the `html { }` roles) and fails below 4.5:1, so a token change in the app that breaks contrast on the pages is caught. When you add a rule that puts text on a new background, add the pair to `PAIRS` in that test.

## Touch targets and text size

Since #336 (audit F-09, earlier audit A19), under `@media (pointer: coarse)`:

- Key controls are at least **44 px** high: `.btn` (all sizes and chips), `.btn-icon` (44 × 44), number, text and search inputs, selects and textareas, the replay slider, the site nav links, the brand link and the language switch, the `/r/` format chips and the settings-code field. A checkbox inside a pill label (the Advanced switch) counts as the label's 44 px target.
- Form text is `max(1rem, 16px)`, so iOS Safari does not zoom in when a field gets focus.
- Bare checkboxes and radios are 24 × 24 px.

On every screen, table-of-contents and breadcrumb links and the footer's meta links (version included) are at least **24 px** high (WCAG 2.5.8); links inside running text are exempt. Body text is 1rem (16 px unless the reader changed the default) on phones: the app and the pages no longer shrink it below 560 px. Remaining items under 44 px are 24 px or more and are not key controls: footer links (26 px), the version badge (26 px) and the skip link (40 px, visible on focus only).

The play pages set `viewport-fit=cover`. The run bar adds `env(safe-area-inset-bottom)` to its bottom padding below 1000 px, and the body adds the left and right insets, so on a notched phone Run stays above the home indicator and no content goes under the notch in landscape. On other devices the insets are 0. Not yet checked on a real iPhone.

## Type scale and radii

Since #350 (audit F-29) font sizes and corner radii come from tokens defined in both `:root` blocks (`src/ui/styles.css` and `src/pages/site.css`, same values; `src/reset.css` defines the ones the reset page uses). Before, the stylesheets used 24 different `rem` sizes and 39 hard-coded radii (18 of them `999px`).

| Token            | Value   | Took over                        |
| ---------------- | ------- | -------------------------------- |
| `--text-xs`      | 0.75rem | 0.7, 0.72, 0.75, 0.78rem         |
| `--text-sm`      | 0.85rem | 0.8, 0.8125, 0.82, 0.84, 0.85rem |
| `--text-md`      | 0.9rem  | 0.875, 0.9, 0.92, 0.9375rem      |
| `--text-base`    | 1rem    | 0.95, 1, 1.05rem                 |
| `--text-lg`      | 1.15rem | 1.1, 1.12, 1.15, 1.2, 1.25rem    |
| `--text-xl`      | 1.5rem  | 1.35, 1.5, 1.6rem                |
| `--radius-tiny`  | 4px     | 3px, 4px                         |
| `--radius-small` | 8px     | 6px, 8px                         |
| `--radius`       | 12px    | 10px, 12px                       |
| `--radius-pill`  | 999px   | 999px                            |

What stays literal: sizes relative to the parent (`0.85em`, which took over 0.8125, 0.86 and 0.875em, and `1.15em`), fluid headings (`clamp()`), the form-text floor `max(1rem, 16px)` and the print size (`11pt`); circles (`50%`), `0` and the 1 px hairline. The broadcast overlay (`src/stream/overlay.css`, a fixed 1920 × 1080 canvas in px) and the internal `/bench/` page are outside the scale. `tests/css-tokens.test.ts` fails on any other font size or radius under `src/` and when the two `:root` blocks disagree.

## Fonts

The pages use the same typeface as the app: self-hosted **Pretendard** ([ADR-0005](adr/0005-self-hosted-pretendard.md)). `site.ts` imports `src/assets/fonts/pretendard/pretendard-variable-dynamic-subset.css`, the file `src/main.ts` also imports, and `site.css` mirrors the app's `--font-sans` stack (the token mirror test covers it). Because both entries import the same stylesheet, the build emits it once, in the shared chunk's CSS file (currently `assets/routes-<hash>.css`), and links it from every page's HTML, so it applies without JavaScript and is cached once for the whole site. The font files are same-origin, which `font-src 'self'` allows.

Each `@font-face` rule covers a `unicode-range`, so a browser downloads only the subsets whose characters appear on the page. `font-display: swap` shows text at once in a fallback font and swaps in Pretendard when it arrives; later page views hit the immutable `assets/` cache and render in Pretendard straight away.

To keep that first swap from reflowing the page, `--font-sans` lists a metric-matched local family, `Pretendard Fallback`, right after Pretendard. `src/assets/fonts/pretendard-fallback.css` (imported by `src/main.ts` and `site.ts`, so it lands in the same shared CSS file) maps it to Arial, Helvetica or Liberation Sans for Latin text and to Noto Sans CJK KR, Source Han Sans or WenQuanYi Zen Hei for Hangul, with `size-adjust` and ascent/descent overrides measured against Pretendard Variable, and separate bold faces above weight 550. Where none of those fonts is installed, the face is skipped and the system stack (`-apple-system`, `system-ui`, `Apple SD Gothic Neo`, `Noto Sans KR`, `Malgun Gothic`, …) applies with its own metrics. Measured font-swap CLS: [PERFORMANCE.md](PERFORMANCE.md#font-swap).

Text widths are set in `em`, not `ch`. `ch` is the width of "0" in the font in use, so a `ch` column widens when Pretendard replaces the fallback and its text re-wraps (#138). The prose column (`.page-body p`, `.page-body li`) is `41.7em`, which is 70ch of Pretendard rounded to 0.1em; [PERFORMANCE.md](PERFORMANCE.md#text-widths-in-em-138) lists the other widths. `tests/css-units.test.ts` fails on a `ch` width in any stylesheet under `src/`.

## SEO

- Unique, descriptive `<title>` (`<topic> – <site name>`, at most 60 characters) and meta description (50–165 characters) per page, the lobbies and play pages included; the tests enforce length and uniqueness. Names, titles and descriptions: [SEO.md](SEO.md).
- Canonical + `hreflang` (`ko`, `en`, `x-default` = English) on every page and in the sitemap; `og:locale` / `og:locale:alternate`; the language's 1200×630 card as `og:image` and `summary_large_image`; JSON-LD. All generated at build time from one registry ([SEO.md](SEO.md)).
- `robots.txt` (generated) allows everything except `/reset/` and names the search and AI crawlers and the sitemap. Submitting the sitemap and setting up the webmaster tools are owner actions: [SEO.md](SEO.md#owner-actions).
- Pages are complete HTML without JavaScript (the no-JS render is verified in the browser check), load one small stylesheet, the shared font stylesheet and a 1 KiB script, and reserve image sizes (`width`/`height`). The only possible layout shift is the one-time font swap described in [Fonts](#fonts), which the metric-matched fallback keeps near zero.

## AdSense readiness

No ad code is included yet. The pages were written with an AdSense review in mind: substantial original content on every page, an about/contact page, a privacy policy, clear navigation and no thin or auto-generated pages. When ads are added, change all of the following in the same PR:

1. **Privacy policy** (both languages): name Google as a third-party vendor, describe its cookies and personalised-ads choices, link Google's policy, add a consent mechanism (certified CMP) for EEA/UK/Switzerland visitors, and bump the effective date.
2. **About page**: it already says “currently uses no analytics” / “현재 분석 도구도 쓰지 않습니다” and that the simulator itself depends on no third-party script; recheck both against what the ads add (an analytics product would make the first false). The build regenerates `llms-full.txt` from the page, so no separate copy needs editing.
3. **CSP** in `public/_headers` and [DEPLOYMENT.md](DEPLOYMENT.md): AdSense needs additional `script-src`, `img-src`, `frame-src`, `connect-src` origins; the inline bootstrap snippet AdSense suggests is not allowed under this CSP, so load it from a same-origin file or use a nonce-free integration.
4. **`public/ads.txt`** with the publisher line.
5. **Layout**: reserve fixed-size ad slots in `site.css` so ads cause no layout shift; keep ads out of the navigation and away from the simulator controls.
6. **Tests**: `tests/pages.test.ts` forbids inline scripts; keep it that way and extend the allow-list deliberately.

## Drift guard

`tests/pages.test.ts` reads the HTML sources and fails when:

- a parameter in `src/sim/params.ts` is missing, extra, or its unit, min/mode/max, bounds (of the default species, T. rex and tiger, from `src/sim/species.ts`) or individual-variation flag differ (values and visible numbers); the card heading must contain the app’s i18n label;
- a species preset in `src/sim/species.ts` (every species × role parameter: min/mode/max and evidence tag, `data-k="preset"`), a heavy weapon kind or a `hide`/`radius` constant is missing or differs on the parameters pages;
- in the free-model section (`#free-model`), a trait of `TRAITS`, `BUFF_TRAITS`, `FLIGHT_TRAITS` or a global of `GLOBALS` is missing, extra or out of order, or its unit, bounds, preset range, a species' evidence tag (`data-k="free-ev"`, under `FREE_MODEL_VERSION`), a social species' pack-buff range (`free-buff`) or a species' flight row (`free-flight`) differs from `src/sim/free/`;
- a scenario setting's default, limits or options differ from `defaultConfig()`, `LIMITS`, `SAMPLING_METHODS`, `PACK_TACTICS`, the species id lists, or the work budget from `MAX_WORK`; an engine constant differs from `CONSTANTS`/`DT`;
- any page lacks a title, description, theme-colour, viewport, favicon, apple-touch-icon, manifest link, the shared CSS/JS, one `h1`, `main#main`, footer, or about 2,500 characters of text, or hand-writes a canonical, hreflang, `og:*` or `twitter:*` tag (those are generated); a title is longer than 60 or a description longer than 165 characters; titles or descriptions repeat (across all pages including `/` and `/en/`); ids repeat;
- a content page lacks the visible breadcrumb (`breadcrumbTrail(page)`: app short title → for learn pages 배우기 / Learn → its nav label, `aria-label` = `breadcrumb.label`) that its BreadcrumbList JSON-LD describes;
- the learn hub misses a page under it, the Advanced manual, a FAQ or the patch notes, or a listed page has no description; a play-page link carries a fragment that is not a Simple link Simple can show;
- a lobby's `<title>` differs from `app.documentTitle`, its inline forwarder is not its first script or its hash is not in the CSP, it loads anything but `site.css`, `lobby.css` and `site.ts`, it has not exactly one `<h1>` (`app.title`) in the hero, the hero's play link does not go to the play page of its language, its hero shows any image but the two side illustrations (each `alt=""`, inside the `aria-hidden` arena) or any inline SVG, a text node in the hero, intro, FAQ or footer is not bound to a message key, its ordered `data-i18n*` key list differs from the other language's lobby, a `lobby.*`/`intro.*`/`faq.*` message is missing or repeated, the intro or FAQ is outside `<main>`, the intro has fewer than 3 or more than 4 steps, fewer than 3 or more than 5 FAQ items, or its links differ from guide · model#results · parameters · play-page tour of its language;
- a play page is not `noindex, follow`, its `<title>` differs from `play.documentTitle`, its `#app` holds anything but the static header, it has not exactly one `<h1>` (`app.title`), its language link does not open the other play page, or its static text is unbound or its key list differs from the other language's play page;
- on any page, a `data-i18n` (`-aria`, `-title`) text differs from the dictionary, the footer links differ from `footerItems(lang)` (href, label, rel), the version link does not point at the releases, the header brand differs from `app.shortTitle`, or the footer still claims "no tracking";
- the license pages' MIT text differs from `LICENSE`, or the OFL text from `src/assets/fonts/pretendard/LICENSE.txt`; `package.json` gains runtime `dependencies`;
- a `'trexsim.*'` storage key in `src/` is missing from either privacy page, or a privacy page names a key the code does not use;
- a chat cookie, its retention, a studio CSP host or a chat Function API host differs from what the privacy pages list (`tests/privacy-disclosure.test.ts`);
- a page source hand-writes its header or a logo `<img>` instead of the `<!-- site-header -->` / `<!-- app-logo -->` placeholder, or a page's header logo (src, size, alt) differs from `SITE_LOGO` ([Site header](#site-header));
- a static nav differs from `siteNavItems(lang, page)` (groups and order: `tests/site.test.ts`); the language link is wrong; ko/en section ids differ; an internal link or `#anchor` points nowhere; an external link is not `https`;
- a table is not inside a `.table-wrap` with `role="region"`, `tabindex="0"` and an `aria-labelledby` that names its own `<caption id>`;
- any discovered HTML file (the lobby and play pages included) has inline script, style blocks, style attributes, event handlers or `javascript:` URLs; the lobby's forwarder is the one inline script, allowed only while its SHA-256 is in the CSP;
- `site.css` tokens (colours and `--font-sans`) differ from `src/ui/styles.css`, or a text/background pair from [Colour contrast](#colour-contrast) falls below 4.5:1 in either theme;
- `_headers` does not give every page (the play pages included) exactly one `Cache-Control: no-cache, no-transform` (and the CSP), unknown paths (the 404 pages) get no CSP, or the CSP's `script-src` allows anything inline beyond the forwarder's hash (`'unsafe-inline'`, `'unsafe-eval'`, another hash);
- a 404 page is not noindex, has a canonical, shares a title with a page, has a wrong nav or language link, misses a link to a main page or the other language, or uses a URL that is not root-absolute.

`tests/seo.test.ts` runs the build's generators over the real sources and checks the generated head of every page (canonical, hreflang, OG, Twitter, JSON-LD and `FAQPage` = visible FAQ), the sitemap against the registry and the build entries, `robots.txt`, `llms.txt`, git dates and the IndexNow key ([SEO.md](SEO.md#tests)).

`tests/site.test.ts` covers the header renderer (`renderSiteHeader`, `renderAppLogo`, `headerRouteOf`, `expandSiteHeader` and its errors, the plugin's `pre` order), the path helpers (including `/en/` and the language from the URL, `switchedAppUrl` keeping query and fragment), `siteNavItems`, `FOOTER_LINKS`/`footerItems` (order, hrefs, `rel="me"`), `relocalizeLinks` and `findHtmlEntries` (including the ignored directories, the `en` entry and the 404 entries). `tests/i18n.test.ts` checks that the language state never touches `localStorage`.

## Mounting the site navigation in the app

`src/ui/app.ts` appends `createSiteNav(getLang())` to the app header as a full-width row (`.app-header .site-nav` in `src/ui/styles.css`) and rebuilds it in its `onLangChange` handler, together with the footer links and the URL (see [URL scheme and languages](#url-scheme-and-languages)):

```ts
let siteNav = createSiteNav(getLang());
header.append(siteNav);
onLangChange((lang) => {
  const next = createSiteNav(lang);
  siteNav.replaceWith(next);
  siteNav = next;
});
```

The nav's labels and hrefs depend on the language, so it is rebuilt rather than re-translated. Importing `site-nav.ts` brings `site-nav.css` into the app bundle; it only uses the shared tokens.
