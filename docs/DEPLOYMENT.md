# Deployment (Cloudflare Pages)

> **한국어 요약**
>
> - 이 사이트는 정적 파일을 배포합니다. 시뮬레이션은 방문자 브라우저의 Web Worker에서 실행됩니다. 서버 코드는 `/r/`·`/en/r/` 결과 링크의 미리보기 메타 태그를 고쳐 쓰는 Pages Function 하나뿐입니다([ADR-0006](adr/0006-pages-function-share-previews.md)).
> - Cloudflare Pages **Git 연동**으로 `main` 브랜치에 push하면 프로덕션이, 그 외 브랜치/PR에 push하면 프리뷰가 자동 배포됩니다.
> - 프로덕션 주소: **<https://trex-vs-tiger.vinylims.com/>** (커스텀 도메인, Cloudflare 관리 TLS). `https://trex-vs-tiger-sim.pages.dev`도 같은 배포를 제공합니다.
> - 빌드 설정: 프레임워크 프리셋 `None`, 빌드 명령 `npm run build`, 출력 디렉터리 `dist`, 루트 디렉터리 비움. Node 버전은 `.node-version`(24)에서 읽습니다.
> - 보안/캐시 헤더는 `public/_headers`에 있습니다. 이 파일에는 주석을 넣지 않으므로 각 줄의 의미는 [아래 표](#_headers-explained)에서 설명합니다.
> - `vinylims.com` 존의 Bot Fight Mode가 HTML에 인라인 스크립트(JavaScript Detections)를 주입하면 엄격한 CSP와 충돌합니다. 그래서 HTML 응답에 `Cache-Control: no-cache, no-transform`을 지정해 주입을 끕니다([설명](#bot-fight-mode-and-javascript-detections)).
> - 무료 플랜 한도(월 500회 빌드, 파일 20,000개, 파일당 25 MiB) 대비 사용량은 매우 작습니다. `/r/`·`/en/r/` 요청만 Workers 요청 한도(하루 100,000회)를 소비하며, 한도를 넘으면 Fail open 설정일 때 정적 `/r/` 페이지가 응답합니다([아래](#pages-function-r-previews)).
> - 배포 확인: `curl -sI https://trex-vs-tiger.vinylims.com/ | grep -i content-security`. 롤백: 대시보드 → Deployments → 이전 배포 → **Rollback to this deployment**.

## Contents

- [Production URLs](#production-urls)
- [Architecture](#architecture)
- [One-time setup (owner)](#one-time-setup-owner)
- [Deploy pipeline](#deploy-pipeline)
- [Node.js version](#nodejs-version)
- [`_headers` explained](#_headers-explained)
- [CSP and the Vite dev server](#csp-and-the-vite-dev-server)
- [Bot Fight Mode and JavaScript Detections](#bot-fight-mode-and-javascript-detections)
- [Free-plan budget](#free-plan-budget)
- [Verify a deployment](#verify-a-deployment)
- [Rollback](#rollback)
- [Custom domain](#custom-domain)
- [Troubleshooting](#troubleshooting)
- [Sources](#sources)

## Production URLs

| URL                                            | Role                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------- |
| **<https://trex-vs-tiger.vinylims.com/>**      | **Production** (custom domain on the `vinylims.com` zone, Cloudflare-managed TLS) |
| <https://trex-vs-tiger-sim.pages.dev>          | Same production deployment on the project's `pages.dev` subdomain                 |
| `https://<branch>.trex-vs-tiger-sim.pages.dev` | Preview deployments (see [below](#one-time-setup-owner))                          |

## Architecture

The deployed site is static. Cloudflare Pages only serves the files Vite writes to `dist/`:

| File                                                                                 | Origin                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`, `en/index.html`                                                        | The lobby in Korean (`/`) and English (`/en/`): hero, intro, FAQ and footer, plus the inline forwarder that sends old links to the play page ([PAGES.md](PAGES.md#the-lobby--en))                                                                                     |
| `play/index.html`, `en/play/index.html`                                              | The simulator app in Korean (`/play/`) and English (`/en/play/`): two Vite entries (`src/main-ko.ts`, `src/main-en.ts`) that start the same app with only their own language's words; `noindex`                                                                       |
| `assets/main-<hash>.js`                                                              | Main-thread bundle (UI), shared by both app entries (the bundler names the shared chunk after `src/main.ts`); the words are separate chunks (`ko-<hash>.js`, `en-<hash>.js`, `messages-<lang>-<hash>.js`), one loaded at startup and the other on the language switch |
| `assets/main-<hash>.css`                                                             | Extracted stylesheet (emitted as a file, never inlined)                                                                                                                                                                                                               |
| `assets/*-<hash>.js`                                                                 | Module Web Worker bundle(s), same origin, loaded with `{ type: 'module' }`                                                                                                                                                                                            |
| `_headers`                                                                           | Copied verbatim from `public/_headers`                                                                                                                                                                                                                                |
| `<page>/index.html`, `en/<page>/index.html`                                          | Static content pages (guide, model, parameters, about, privacy, license), see [PAGES.md](PAGES.md)                                                                                                                                                                    |
| `assets/site-<hash>.js`, `assets/site-<hash>.css`                                    | Shared script and stylesheet of the content pages                                                                                                                                                                                                                     |
| `assets/routes-<hash>.{js,css}`, `assets/PretendardVariable.subset.<n>-<hash>.woff2` | Shared chunk of the app and the content pages: the route table and the self-hosted Pretendard `@font-face` stylesheet ([ADR-0005](adr/0005-self-hosted-pretendard.md)), plus the subset font files. The chunk name comes from the bundler and may change.             |
| `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`                             | Generated at build time by `vite.seo.ts` from the route registry and the pages ([SEO.md](SEO.md)): crawler rules, the URL list with hreflang alternates and `lastmod`, and the llms.txt index and full text                                                           |
| `404.html`, `en/404.html`                                                            | Not-found pages; Pages serves the nearest one with status 404 for every unknown URL ([SEO.md](SEO.md#404-pages)). Their asset URLs are root-absolute                                                                                                                  |
| `<32 hex>.txt`                                                                       | IndexNow key file, copied from `public/` ([SEO.md](SEO.md#indexnow))                                                                                                                                                                                                  |
| `version.json`                                                                       | Deployed version and commit, polled by open tabs (see [VERSIONING.md](VERSIONING.md))                                                                                                                                                                                 |
| `bench/index.html`                                                                   | Hidden live benchmark kit, noindex (see [PERFORMANCE.md](PERFORMANCE.md#live-benchmark-191))                                                                                                                                                                          |
| `reset/index.html`, `reset/run/index.html`                                           | Cache and storage reset: confirmation and clearing page (see [VERSIONING.md](VERSIONING.md))                                                                                                                                                                          |

Nothing else is deployed:

- The server-side code is the result-preview Pages Function in `functions/`, which `_routes.json` limits to `/r/*` and `/en/r/*` ([below](#pages-function-r-previews)), and the streamer chat Functions under `/api/chat/*` ([below](#pages-functions-apichat-streamer-chat)). There is no `_worker.js`; every other request is a static asset.
- There are no API calls, cookies, analytics or third-party origins.
- All Monte Carlo compute happens in the visitor's browser. [ADR-0001](adr/0001-client-side-compute.md) explains why: Workers Free allows 10 ms of CPU per request, and one battle takes longer than that.
- The hosting choice is in [ADR-0002](adr/0002-cloudflare-pages-git-integration.md). It also covers Cloudflare's 2026 advice to start new projects on Workers static assets. Pages keeps working and has no announced end-of-life, so this project stays on Pages.

## One-time setup (owner)

This is tracked in issue #6. You need a Cloudflare account and admin rights on the GitHub repository.

1. In the Cloudflare dashboard, open **Workers & Pages**.
2. Select **Create application** → **Pages** → **Connect to Git**.
3. When prompted, install and authorize the **Cloudflare Workers and Pages** GitHub app. Grant it access to `VinylStage/trex_vs_tiger_sim`. Granting access to only this repository is enough.
4. Select the repository `trex_vs_tiger_sim` and continue to **Set up builds and deployments**.
5. Enter these settings:

   | Setting                   | Value                                                                        |
   | ------------------------- | ---------------------------------------------------------------------------- |
   | Project name              | `trex-vs-tiger-sim` (gives `https://trex-vs-tiger-sim.pages.dev`)            |
   | Production branch         | `main`                                                                       |
   | Framework preset          | `None`                                                                       |
   | Build command             | `npm run build`                                                              |
   | Build output directory    | `dist`                                                                       |
   | Root directory (advanced) | _(empty, the repository root)_                                               |
   | Environment variables     | none required. Node comes from `.node-version`, see [below](#nodejs-version) |

6. Select **Save and Deploy**. The first production build starts immediately from `main`.

Pages installs dependencies itself from `package-lock.json`, so there is no separate install step. The build command `npm run build` runs `tsc --noEmit && vite build`, which means a type error fails the Pages build as well as CI.

> **First build on an empty `main`.** If the project is connected while `main` has no `package.json`, the first build fails because `npm run build` has nothing to run. That is no longer the case: the scaffold (#2, merged as #7) put `package.json`, `.node-version` and the Vite config on `main`. If a build failed earlier for this reason, select **Retry deployment** on it, or push any commit to `main`.

After setup:

- **Preview deployments.** Every push to a branch other than `main` gets its own preview deployment. Each preview has a permanent hash URL `https://<hash>.trex-vs-tiger-sim.pages.dev` and a moving branch alias `https://<branch>.trex-vs-tiger-sim.pages.dev`. In the alias, the branch name is lowercased and `/` and other non-alphanumerics become `-`, so `docs/5-deploy-model` becomes `docs-5-deploy-model`. Pages adds `X-Robots-Tag: noindex` to preview URLs. The streamer pages (`/overlay/`, `/studio/`) exist only on previews for now: the build reads `CF_PAGES_BRANCH` and leaves them out on `main` (#391).
- **Pull requests.** For PRs opened from this repository (not from forks), Cloudflare posts the preview URL as a PR comment and reports the build as a GitHub check run.
- **Production.** Every push to `main` (the squash merge of a PR) builds and deploys to production. Production is served at `https://trex-vs-tiger.vinylims.com/` and at `https://trex-vs-tiger-sim.pages.dev`.
- **Skipping a build.** Start the commit message with `[CI Skip]`, `[CI-Skip]`, `[Skip CI]`, `[Skip-CI]` or `[CF-Pages-Skip]`; the match is case-insensitive. Use this only on intermediate branch commits. The squash-merge title on `main` must stay a Conventional Commit so that release-please can parse it.
- **CI and the Pages build.** Pages builds independently of GitHub Actions, so CI does not gate it. `main` is still protected because every change arrives through a PR, and CI must be green before squash-merge.

## Deploy pipeline

```mermaid
---
title: From pull request to production
---
sequenceDiagram
    actor Dev as Contributor
    participant GitHub@{ "type": "boundary" }
    participant CI@{ "type": "control" }
    participant Pages@{ "type": "control" }
    participant CDN@{ "type": "entity" }
    actor Visitor

    Dev->>GitHub: push branch, open PR
    par GitHub Actions
        GitHub->>CI: pull_request event
        CI->>CI: npm ci, typecheck, lint, format, test, build
        CI-->>GitHub: status check
    and Cloudflare Pages
        GitHub->>Pages: push webhook (Cloudflare Workers and Pages app)
        Pages->>Pages: clone, Node from .node-version, install, npm run build
        Pages->>CDN: upload dist/ as preview deployment
        Pages-->>GitHub: check run + PR comment with preview URL
    end
    Dev->>GitHub: squash-merge (CI green)
    GitHub->>Pages: push to main
    Pages->>Pages: npm run build
    Pages->>CDN: publish production deployment
    Visitor->>CDN: GET https://trex-vs-tiger.vinylims.com/
    CDN-->>Visitor: index.html + hashed assets, headers from _headers
    Visitor->>Visitor: run Monte Carlo in Web Workers (no server calls)
```

## Node.js version

- The Pages **v3 build image** picks the Node.js version from a `.node-version` or `.nvmrc` file in the repository root, or from a `NODE_VERSION` environment variable set in the project. Without one of these it uses the image default, which is Node 22.16.0 at the time of writing.
- The v3 image does **not** read `package.json` `engines`.
- This repository pins `.node-version` to `24`, and CI reads the same file (`actions/setup-node` `node-version-file`). That makes it the single source of truth.
- To test another version without a commit, set `NODE_VERSION` under **Settings → Environment variables** for the Preview environment and retry a preview build. Remove the override afterwards so `.node-version` stays authoritative.
- `package.json` `engines` (`>=22.12.0`) documents the floor that Vite 8, Vitest 5 and ESLint 10 need for local development.

## `_headers` explained

`public/_headers` is copied to `dist/_headers`, and Pages applies it to every response. Project rule: config files carry no comments, so the explanation lives here.

Syntax: a path pattern starts at column 0, followed by indented `Name: value` lines. A `*` splat matches any characters. When several rules match a request, all of them apply. If the same header is set by two matching rules, the values are joined with a comma. `! Name` removes a header. Limits: 100 rules, 2,000 characters per line. This file uses 9 rules, and its longest line is about 320 characters.

### Rule `/*` (every response)

| Header                                                 | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy: default-src 'self'`          | Fallback for every fetch directive that is not listed: only this origin.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `script-src 'self' 'sha256-…'`                         | Only same-origin script files, plus one inline script named by its SHA-256: the lobby's link forwarder (`index.html`, `en/index.html`, [SHARING.md](SHARING.md#link-routing)). It must run before the lobby renders, so it cannot be a file; the hash is the hash-based approach of design decision R21. No other inline `<script>`, no `'unsafe-inline'`, no `eval` / `new Function`, no CDNs. Vite emits every other script as a file under `assets/`. Changing the forwarder changes its hash: update this line and `RESULT_HEADERS` in `src/share/result-function.ts` (the tests name the expected hash). |
| `style-src 'self'`                                     | Only same-origin stylesheets. `<style>` blocks, `style="…"` attributes and `setAttribute('style', …)` are blocked. Setting individual properties through the CSSOM (`el.style.width = …`) is allowed.                                                                                                                                                                                                                                                                                                                                                                                                         |
| `img-src 'self' data:`                                 | Same-origin images plus `data:` URIs (inline SVG icons or a canvas snapshot shown as an `<img>`). Canvas drawing itself needs no permission.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `font-src 'self'`                                      | Only self-hosted fonts: Pretendard from `assets/` ([ADR-0005](adr/0005-self-hosted-pretendard.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `connect-src 'self'`                                   | `fetch` / XHR / WebSocket only to this origin. The app's only fetch is the same-origin `/version.json` ([VERSIONING.md](VERSIONING.md)), so this is defence in depth against exfiltration.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `worker-src 'self'`                                    | Web Workers may only load from this origin. Vite's `?worker&url` import (`src/ui/pool.ts`) emits a same-origin file under `assets/`. `blob:` workers (Vite `?worker&inline`) would be blocked, so do not use them.                                                                                                                                                                                                                                                                                                                                                                                            |
| `object-src 'none'`                                    | No `<object>` / `<embed>` plugins.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `base-uri 'self'`                                      | A `<base>` tag cannot point relative URLs at another origin.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `form-action 'self'`                                   | Forms cannot submit to another origin. The UI's forms are never submitted, because the config lives in the URL fragment.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `frame-ancestors 'none'`                               | The site cannot be embedded in any frame (clickjacking).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `upgrade-insecure-requests`                            | Any accidental `http:` sub-resource URL is upgraded to `https:`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `require-trusted-types-for 'script'`                   | Trusted Types ([#59](https://github.com/VinylStage/trex_vs_tiger_sim/issues/59)): DOM-XSS sinks (`innerHTML`, `eval`, script URLs, …) refuse plain strings in browsers that support it. The code has no HTML sinks (`src/ui/dom.ts` uses `createElement` and `textContent`), so any sink a future change or dependency adds fails closed.                                                                                                                                                                                                                                                                     |
| `trusted-types sim-worker`                             | The only policy that may exist. The Worker constructor is a script-URL sink, so `src/ui/pool.ts` passes the bundled worker URL (`?worker&url`) through this policy, which accepts that one URL and throws on anything else. `trusted-types 'none'` would block the workers, and no run would ever start.                                                                                                                                                                                                                                                                                                      |
| `X-Content-Type-Options: nosniff`                      | Browsers must honour `Content-Type`; this matters for module scripts and workers. Pages already sends it by default, and setting it here keeps it independent of the platform default.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `Referrer-Policy: strict-origin-when-cross-origin`     | Only the origin, never the path or `#s=` fragment, is sent cross-origin. Fragments are never sent in `Referer` anyway. This value is also the Pages default.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `Permissions-Policy: accelerometer=(), autoplay=(), …` | Disables powerful features the app never uses: sensors, autoplay, the Topics API (`browsing-topics`), camera, screen capture, geolocation, HID, microphone, MIDI, payment, serial, USB and XR. The list only names features Chromium recognises, to avoid console warnings. Fullscreen is not restricted, so a replay could go fullscreen.                                                                                                                                                                                                                                                                    |
| `Cross-Origin-Opener-Policy: same-origin`              | Puts the page in its own browsing-context group, so cross-origin windows it opens, or that open it, cannot script it. `Cross-Origin-Embedder-Policy` is not set because the app does not need `SharedArrayBuffer`.                                                                                                                                                                                                                                                                                                                                                                                            |
| `X-Frame-Options: DENY`                                | Legacy equivalent of `frame-ancestors 'none'` for old browsers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `Strict-Transport-Security: max-age=31536000`          | HSTS ([#58](https://github.com/VinylStage/trex_vs_tiger_sim/issues/58)): after one HTTPS visit, the browser uses HTTPS for this host for a year, so a later `http://` request cannot be intercepted before the 301. It is deliberately scoped to `trex-vs-tiger.vinylims.com`: no `preload`, and no `includeSubDomains` (no subdomains of this host exist). The apex `vinylims.com` is a separate site and is not affected.                                                                                                                                                                                   |

The CSP on `/*` also applies to the worker script responses under `/assets/`. A dedicated worker's own CSP comes from its script response, so workers run under the same policy as the page.

Pages also adds `Access-Control-Allow-Origin: *` by default. It is harmless here because every file is public. If needed it could be removed with `! Access-Control-Allow-Origin` under `/*`.

### Rule `/assets/*`

| Header                                               | Why                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cache-Control: public, max-age=31536000, immutable` | Vite puts a content hash in every file name under `assets/`, so a file at a given URL never changes. Browsers may keep these files for one year without revalidating. A new build produces new names, and the uncached `index.html` points at them. Old deployments keep their own files, because every Pages deployment is atomic. |

### Rules `/` and `/index.html`

| Directive      | Why                                                                                                                                                                                                                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no-cache`     | The HTML entry point must always be revalidated (`ETag` → `304`) so visitors pick up a new deployment immediately. Pages already defaults to `public, max-age=0, must-revalidate`, which behaves the same; the explicit rule documents the intent.                                                                                                                              |
| `no-transform` | Tells Cloudflare not to modify the HTML body. On the custom domain this stops Bot Fight Mode from injecting its inline JavaScript Detections script, which the strict CSP would block. See [Bot Fight Mode and JavaScript Detections](#bot-fight-mode-and-javascript-detections). It also stops other edge rewrites of the HTML, which do not matter for a file of under 1 KiB. |

Pages redirects `/index.html` to `/`, so the `/` rule is the one that applies in practice. The `/index.html` rule is a guard. The English lobby `/en/` and the play pages `/play/` and `/en/play/` are covered by the `/*/` rule below.

### Rule `/*/` (content pages)

| Directive                               | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cache-Control: no-cache, no-transform` | The same policy as `/` for every directory-style HTML page (`/guide/`, `/en/guide/`, a future `/reset/` and so on), so new deployments show up at once and Bot Fight Mode never injects its inline script into them. The splat matches any characters, so `/*/` matches every path that ends in `/` except `/` itself, which keeps exactly one `Cache-Control` per page. Hashed files under `/assets/` never end in `/`. Pages redirects `/guide` and `/guide/index.html` to `/guide/`. New pages need no extra rule; `tests/pages.test.ts` checks each page gets exactly this header. |

### Rules `/version.json`, `/reset/*` and `/reset/run/*`

| Rule            | Headers                               | Why                                                                                                                                                                                                                                                                                                                         |
| --------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/version.json` | `Cache-Control: no-store`             | Open tabs poll it to detect a newer deployment, so it must never be cached.                                                                                                                                                                                                                                                 |
| `/reset/*`      | `Cache-Control: no-store`             | The reset confirmation `/reset/` and the clearing page `/reset/run/`. The `/*/` rule also matches them, so the response carries `Cache-Control: no-cache, no-transform, no-store` (Pages joins duplicate headers with a comma); `no-store` wins and `no-transform` keeps JavaScript Detections out of these HTML pages too. |
| `/reset/run/*`  | `Clear-Site-Data: "cache", "storage"` | Only the clearing page, so opening `/reset/` asks first and clears nothing (#333). `"cookies"` is deliberately omitted because it would clear cookies for all of `*.vinylims.com`.                                                                                                                                          |

Details, browser support and the cookie decision are in [VERSIONING.md](VERSIONING.md#response-headers).

### Rules `/r/*` and `/en/r/*` (shared-result pages)

| Header                  | Why                                                                                                                                                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `X-Robots-Tag: noindex` | Result pages are per-link snapshots and must not be indexed (the HTML also carries `<meta name="robots" content="noindex">`, and they are not in the sitemap). `/r/` and `/en/r/` also match `/*/`, so they get `no-cache, no-transform` like every other page. |

These paths run the result-preview Pages Function ([below](#pages-function-r-previews)). Because Cloudflare does not promise to apply `_headers` to responses that pass through a Function, the Function sets the same headers itself (`RESULT_HEADERS` in `src/share/result-function.ts`); `tests/result-share.test.ts` fails when the two drift apart.

### Rule `/bench/*` (live benchmark kit)

| Header                  | Why                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `X-Robots-Tag: noindex` | `/bench/` is a measuring tool for the owner's devices (#191, [PERFORMANCE.md](PERFORMANCE.md#live-benchmark-191)), linked from nowhere. The HTML also carries `noindex, nofollow` and the page is not in the sitemap; it gets `/*/`'s `no-cache, no-transform` like every page. |

### Rules `/studio/*` and `/en/studio/*` (streamer control page)

| Header                                                                                                                     | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `X-Robots-Tag: noindex`                                                                                                    | A tool page, linked from nowhere yet; `/overlay/*` carries the same.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `! Content-Security-Policy`                                                                                                | Detaches the `/*` policy. Without it the page would get two CSP headers and the browser would enforce both, so the stricter `connect-src 'self'` would still win.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `Content-Security-Policy:` the `/*` policy with more `connect-src`, one more script host and one more Trusted Types policy | `connect-src 'self' https://www.googleapis.com wss://*.nchat.naver.com https://openapi.sooplive.com wss://*.sooplive.com:*`: the studio reads YouTube Live chat with the streamer's API key (#400), opens Chzzk's chat socket (#401), and SOOP's Chat SDK looks up the chat server and opens its socket on a per-broadcast port (#402). `script-src … https://static.sooplive.com` and `trusted-types sim-worker soop-sdk` let the studio load that SDK, pinned by Subresource Integrity ([ADR-0009](adr/0009-stateless-chat-functions.md)). Every other directive is identical to `/*`; `tests/pages.test.ts` checks that. |

All other paths keep the Pages default `public, max-age=0, must-revalidate`. That includes the files in `public/` (icons, OG images, the manifest) and the generated `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, which Pages already serves as `text/plain; charset=utf-8` and `application/xml` (checked on the branch preview), so no `Content-Type` rule is needed.

Unknown paths: the build has a top-level `404.html`, so Pages no longer falls back to `index.html`. It serves the nearest `404.html` (`/en/…` → `en/404.html`) with status 404 and its own `Cache-Control: no-store`. Every 404 response carries only that `no-store` (measured on production on 2026-10-26 for `/nope` and `/a/b/c/`), so it has no `no-transform`, even when the path ends in a slash and matches `/*/`. On the custom domain Bot Fight Mode then injects its inline JavaScript Detections script and the CSP blocks it: one console error on a noindex page, nothing else breaks. Since at least 2026-12-14 (audit F-24, #349) the custom domain's 404 also gets the Cloudflare Web Analytics beacon (`static.cloudflareinsights.com/beacon.min.js`), which the CSP refuses to load: a second console error, and no analytics data. `pages.dev` 404s and every 200 page stay clean. Pages replaces any `_headers` `Cache-Control` on a 404 with `no-store` (measured again on 2026-12-14: `/overlay/nope/` gets `/overlay/*`'s `X-Robots-Tag` but not `/*/`'s `Cache-Control`), so the repository cannot add `no-transform` there. Removing both injections is an owner action in the Cloudflare dashboard: turn off Web Analytics' automatic setup for the `vinylims.com` site, and turn off Bot Fight Mode (on the Free plan its JavaScript Detections cannot be switched off separately). The privacy page discloses the injection (`#analytics`). A blanket `/*` `no-transform` is deliberately not added, because it would also switch off Cloudflare compression for every asset. Measurements and options: [SEO.md](SEO.md#404-pages).

```mermaid
---
title: Which _headers rules apply to a request
config:
  flowchart:
    curve: basis
---
flowchart LR
    req@{ shape: rect, label: "GET path" } --> all@{ shape: rect, label: "/* → CSP, nosniff, Referrer-Policy,<br/>Permissions-Policy, COOP, X-Frame-Options, HSTS" }
    all --> q{"path?"}
    q -- "/assets/*" --> imm@{ shape: rect, label: "Cache-Control: public, max-age=31536000, immutable" }
    q -- "/ or /index.html or /*/" --> nc@{ shape: rect, label: "Cache-Control: no-cache, no-transform" }
    q -- "/r/* or /en/r/* (also /*/)" --> rp@{ shape: rect, label: "no-cache, no-transform + X-Robots-Tag: noindex<br/>(Pages Function sets them too)" }
    q -- "/version.json" --> vj@{ shape: rect, label: "Cache-Control: no-store" }
    q -- "/reset/* (also matches /*/)" --> rs@{ shape: rect, label: "Cache-Control: no-cache, no-transform, no-store<br/>+ Clear-Site-Data: cache, storage on /reset/run/* only" }
    q -- "other existing file" --> def@{ shape: rect, label: "Pages default:<br/>public, max-age=0, must-revalidate" }
    q -- "unknown path" --> nf@{ shape: rect, label: "nearest 404.html, status 404<br/>Pages sets Cache-Control: no-store" }
    imm e1@--> resp@{ shape: dbl-circ, label: "response" }
    nc --> resp
    vj --> resp
    rp --> resp
    rs --> resp
    def --> resp
    nf --> resp
    e1@{ animate: true }
```

## Pages Function (`/r/` previews)

One Pages Function rewrites the link-preview meta tags of shared-result links ([ADR-0006](adr/0006-pages-function-share-previews.md), [SHARING.md](SHARING.md)).

- Source: `functions/r/[[path]].ts` and `functions/en/r/[[path]].ts`, two one-line files that re-export `onResultRequest` from `src/share/result-function.ts`. Pages finds `functions/` in the project root directory and bundles it (relative imports into `src/` included) during the Cloudflare build; the build command (`npm run build`) and output directory (`dist`) stay the same. Keep the Pages **root directory** at the repository root, otherwise `functions/` is not found.
- `public/_routes.json` (copied to `dist/_routes.json`) limits invocation to `/r`, `/r/*`, `/en/r`, `/en/r/*` and the chat Functions under `/api/chat/*` ([below](#pages-functions-apichat-streamer-chat)). Every other request is a free static-asset request. When `dist/_routes.json` exists Pages uses it instead of generating one.
- Owner action: in the Pages project, **Settings → Runtime → Fail open / closed** must be **Fail open**, so that if the 100,000 requests/day free quota ever runs out, `/r/` is served as a plain static page instead of error 1027.
- Local runs: `npm run preview` serves `/r/` without the Function (the page itself works; previews keep the static title). The rewrite logic is unit-tested in Node with a fake `HTMLRewriter`; Wrangler is not needed.
- Verify after deploy: `curl -s 'https://<host>/r/?r=<link>' | grep og:title` shows the result title; an invalid `r` shows the static title.

## Pages Functions `/api/chat/*` (streamer chat)

Token exchange for streamer chat ([ADR-0009](adr/0009-stateless-chat-functions.md), epic #397). Owner steps (developer apps, keys, secrets, test order): [STREAM_CHAT_SETUP.md](STREAM_CHAT_SETUP.md). They store and log nothing; the streamer's platform tokens live only in their own sealed HttpOnly cookie.

- Chzzk (#401): `functions/api/chat/chzzk/[[path]].ts` re-exports `onChzzkRequest` from `src/chat-server/chzzk-function.ts`. Routes: `GET login`, `GET callback`, `POST session`, `POST subscribe`, `POST logout`.
- SOOP (#402): `functions/api/chat/soop/[[path]].ts` re-exports `onSoopRequest` from `src/chat-server/soop-function.ts`. Routes: `GET login`, `GET callback`, `POST token`, `POST logout`.
- Environment variables (Pages project → **Settings → Variables and Secrets**, type Secret, **Preview** environment only while streamer mode is off production):

  | Variable              | Value                                                         |
  | --------------------- | ------------------------------------------------------------- |
  | `CHAT_COOKIE_KEY`     | 32 random bytes, base64 (`openssl rand -base64 32`)           |
  | `CHZZK_CLIENT_ID`     | Client ID of the app registered in the Chzzk developer center |
  | `CHZZK_CLIENT_SECRET` | Client Secret of the same app                                 |
  | `SOOP_CLIENT_ID`      | Client ID of the app registered in SOOP Developers            |
  | `SOOP_CLIENT_SECRET`  | Client Secret of the same app                                 |

  Without them every chat route answers 503 `not-configured` and calls nothing.

- The Chzzk app's login redirect URL must be exactly `<origin>/api/chat/chzzk/callback` for each host that is used (for example the `test-311-obs-stream` preview alias).
- The SOOP app's Redirect URI (SOOP Developers → 내 계정) must be exactly `<origin>/api/chat/soop/callback`. SOOP's `auth/code` takes no redirect parameter, so one app serves one host; a second host needs a second app or a changed Redirect URI.
- Requests: a few per streaming session (sign-in, a token refresh about once a day, one session URL per connect or reconnect), from the same 100,000/day quota as `/r/`.
- Verify after deploy: `curl -s -X POST -H 'Origin: https://<host>' https://<host>/api/chat/chzzk/session` (and `/api/chat/soop/token`) answers `{"error":"login"}` (401) when configured and `{"error":"not-configured"}` (503) when not.

### SOOP Chat SDK

The studio loads `https://static.sooplive.com/build/chat-sdk/sooplive-chat-sdk.js` with `integrity` set to `SOOP_SDK_INTEGRITY` (`src/stream/chat-soop.ts`) and `crossorigin="anonymous"` (the file is served with `Access-Control-Allow-Origin: *`). It runs in our origin, so a file that changed upstream is refused instead of run, and SOOP chat shows the `sdk` problem until the hash is updated. To update after checking SOOP's changes:

```sh
curl -s https://static.sooplive.com/build/chat-sdk/sooplive-chat-sdk.js | openssl dgst -sha384 -binary | openssl base64 -A
```

Prefix the output with `sha384-`. The pinned file was served on 2026-12-16 (last-modified 2026-11-03, 137,680 bytes). The SDK connects only to `https://openapi.sooplive.com` and `wss://chat-<ip>.sooplive.com:<port>`; a new version that reaches other hosts also needs the studio CSP changed.

## CSP and the Vite dev server

- `_headers` is only applied by Cloudflare Pages. `npm run dev` and `npm run preview` do not apply it.
- In **dev mode** Vite injects CSS through `<style>` tags created by its HMR client. This would violate `style-src 'self'`, but it is harmless because the dev server never sends this CSP.
- The **production build** must not depend on inline code. Vite extracts CSS to `assets/*.css`, bundles its module-preload helper into the entry chunk, and emits workers as separate files. Contributors must keep it that way:
  - no inline `<script>` or `<style>` in any page. There are two exceptions. The JSON-LD data block `<script type="application/ld+json">` that `vite.seo.ts` adds at build time is one: browsers never execute a data block, so `script-src` does not apply to it ([SEO.md](SEO.md#structured-data-json-ld)). The lobby's link forwarder is the other, allowed by its hash in `script-src`. Vite leaves that classic inline script byte for byte as written, so the hash of the source is the hash of the build. `tests/seo.test.ts` and `tests/pages.test.ts` allow no other inline script;
  - no `style="…"` in HTML strings and no `setAttribute('style', …)`. Use classes, or CSSOM properties such as `el.style.setProperty(…)`;
  - no `eval`, `new Function` or string `setTimeout`;
  - no `?worker&inline` or `blob:` workers;
  - no third-party CDN scripts, styles or fonts.
- To test the real headers locally, run `npm run build && npx wrangler pages dev dist`. Wrangler serves `dist/` with `_headers` applied. Wrangler is not a project dependency; `npx` downloads it on demand. Then open the browser DevTools console and confirm there are no CSP violation messages.

## Bot Fight Mode and JavaScript Detections

**What happens.**

- The `vinylims.com` zone, which hosts the custom domain, has **Bot Fight Mode** enabled.
- For Bot Fight Mode, Cloudflare force-enables **JavaScript Detections** (JSD). It cannot be disabled separately.
- JSD injects an **inline** `<script>` bootstrap into HTML responses. The bootstrap loads `/cdn-cgi/challenge-platform/scripts/jsd/main.js`.
- This only affects the custom domain. `*.pages.dev` is not in the `vinylims.com` zone.

**Why it conflicts with our CSP.**

- The external script under `/cdn-cgi/challenge-platform/` is same-origin, so `script-src 'self'` already allows it.
- The problem is the inline bootstrap. `script-src 'self'` has no `'unsafe-inline'` and no nonce, so the browser blocks it with `Refused to execute inline script …`.
- Cloudflare can add a nonce to its injected script only if our CSP header carries one. A per-request nonce is impossible with static `_headers`, and a fixed nonce would defeat the purpose of a nonce.

**What we do.**

- `_headers` sends `Cache-Control: no-cache, no-transform` on the HTML entry points (`/`, `/index.html`) and on every content page (`/*/`, for example `/guide/` and `/en/guide/`).
- Cloudflare does not inject the JSD script when the origin response has `Cache-Control: no-transform`.
- The strict CSP stays intact. The site has no forms, logins or APIs that would benefit from JSD.
- Side effect: for these requests the WAF field `cf.bot_management.js_detection.passed` reads `missing`, so do not write WAF rules that require it on this hostname.

**Alternative.** Turn off Bot Fight Mode for the zone under **Security → Settings** in the `vinylims.com` dashboard. This affects every hostname in the zone, so the `no-transform` opt-out is the narrower fix.

**Post-deploy check.** The command must print `0`:

```bash
curl -s https://trex-vs-tiger.vinylims.com/ | grep -c challenge-platform
curl -s https://trex-vs-tiger.vinylims.com/guide/ | grep -c challenge-platform
```

## Free-plan budget

Limits are from the Cloudflare Pages and Workers limits pages (see [Sources](#sources)) as of 2026-10.

| Resource                     | Free limit                                                     | This project                                                                                                              | Headroom                                        |
| ---------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Builds                       | 500 / month                                                    | ~100–150 in a busy month (see the estimate below)                                                                         | ≥ 3×                                            |
| Concurrent builds            | 1                                                              | Builds queue. Pages skips a queued build that a newer push to the same branch supersedes (changelog 2026-08-11)           | n/a                                             |
| Build timeout                | 20 min                                                         | Install + `tsc` + `vite build`, typically 1–2 min                                                                         | ~10×                                            |
| Files per site               | 20,000                                                         | < 150 (19 HTML pages, `_headers`, `_routes.json`, generated text files, icons, OG images, hashed JS/CSS and font subsets) | ~100×                                           |
| Max file size                | 25 MiB                                                         | Largest file is the JS bundle, tens to hundreds of KiB                                                                    | ≫ 100×                                          |
| Custom domains               | 100 / project                                                  | 1 (`trex-vs-tiger.vinylims.com`)                                                                                          | n/a                                             |
| Preview deployments          | Unlimited                                                      | One per branch push                                                                                                       | n/a                                             |
| Static requests & bandwidth  | Free, unlimited                                                | All traffic                                                                                                               | n/a                                             |
| Workers requests (Functions) | 100,000 / day, 10 ms CPU per request (only if Functions exist) | Only `/r/` and `/en/r/` page views and crawler fetches (`_routes.json`); text work under 1 ms each                        | Shared with any Worker; fail open on exhaustion |

**Build estimate for a busy month.** Every push to any branch triggers a build.

| Source                                                        | Assumption                   | Builds       |
| ------------------------------------------------------------- | ---------------------------- | ------------ |
| Feature / fix PR branches                                     | 20 PRs × ~3 pushes           | ~60          |
| Squash merges to `main` (production)                          | 20 merges                    | ~20          |
| release-please PR branch (updated after each merge to `main`) | ~20 updates                  | ~20          |
| Dependabot (npm + github-actions, weekly, grouped)            | ~8 PRs × 1–2 pushes + merges | ~15–25       |
| **Total**                                                     |                              | **~115–125** |

Even three times this activity stays under 500. If the budget ever gets tight:

- **Settings → Builds → Branch control.** Set preview branches to custom and exclude `dependabot/*` and `release-please--*`, so those branches stop building previews. Their CI still runs on GitHub.
- Prefix intermediate WIP commits with `[CI Skip]`.

## Verify a deployment

Run these against production. You can also replace the host with `trex-vs-tiger-sim.pages.dev` or a preview alias:

```bash
# CSP present on the HTML
curl -sI https://trex-vs-tiger.vinylims.com/ | grep -i content-security

# All security headers + caching on the HTML
curl -sI https://trex-vs-tiger.vinylims.com/ | grep -iE '^(content-security-policy|x-content-type-options|referrer-policy|permissions-policy|cross-origin-opener-policy|x-frame-options|cache-control):'

# Long-lived caching on a hashed asset
asset=$(curl -s https://trex-vs-tiger.vinylims.com/ | grep -oE 'assets/[^"]+\.js' | head -n1)
curl -sI "https://trex-vs-tiger.vinylims.com/$asset" | grep -i cache-control

# No JavaScript Detections injection (each must print 0)
curl -s https://trex-vs-tiger.vinylims.com/ | grep -c challenge-platform
curl -s https://trex-vs-tiger.vinylims.com/en/model/ | grep -c challenge-platform

# Real 404s, text files as text (status and content type)
for p in /nope /en/nope /robots.txt /sitemap.xml /llms.txt; do
  curl -s -o /dev/null -w "$p %{http_code} %{content_type}\n" "https://trex-vs-tiger.vinylims.com$p"
done
```

The SEO checks (sitemap, JSON-LD, hreflang, IndexNow) are in [SEO.md](SEO.md#validation-checklist).

Expected results:

- The first command prints the full `content-security-policy:` line.
- The HTML has `cache-control: no-cache, no-transform`.
- The asset has `cache-control: public, max-age=31536000, immutable`.
- The `challenge-platform` count is `0`.
- Each header appears once.

Then open the site and check:

- The DevTools console shows no CSP violation messages.
- A simulation run starts its workers. In DevTools, the worker scripts load from `/assets/`.
- The run completes and the replay plays.

## Rollback

- **Instant (dashboard).** Open **Workers & Pages** → `trex-vs-tiger-sim` → **Deployments**. Find the last good **Production** deployment, open its `⋯` menu and select **Rollback to this deployment**. This switches traffic to that existing build without rebuilding.
- **Permanent (Git).** Revert the bad commit on `main` through a normal PR (`git revert <sha>`). The merge triggers a fresh production build.
- After a dashboard rollback, the next push to `main` deploys again, so land the Git revert or a fix before merging anything else.

## Custom domain

**Configured.** **<https://trex-vs-tiger.vinylims.com/>** is attached under Pages project → **Custom domains** → `trex-vs-tiger.vinylims.com`.

- It is served over Cloudflare-managed TLS; Pages issues and renews the certificate.
- The `vinylims.com` zone is on Cloudflare, so Pages created the DNS record itself.
- It serves the same production deployment as `https://trex-vs-tiger-sim.pages.dev`.
- Zone-level settings of `vinylims.com` apply to this hostname only, not to `pages.dev`. In particular, Bot Fight Mode applies; see [above](#bot-fight-mode-and-javascript-detections).
- Nothing in the app or `_headers` is domain-specific. Every CSP source is `'self'`, and Vite's `base: './'` makes asset URLs relative.

To add another hostname later:

1. Open **Custom domains** → **Set up a custom domain**, enter the hostname, and select **Continue**.
2. If the zone is on Cloudflare, Pages creates the DNS record. An apex domain requires the zone to be on Cloudflare.
3. On external DNS (subdomains only), create a `CNAME` to `trex-vs-tiger-sim.pages.dev` **after** adding the domain in Pages. A CNAME to `pages.dev` without that association does not serve the site.
4. Wait for the status to become **Active**.

## Troubleshooting

| Symptom                                                                                                                 | Cause / fix                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build log shows Node 22.x instead of 24.x                                                                               | `.node-version` is missing from the build root, or the **Root directory** setting is not empty. Check the setting, or set `NODE_VERSION=24` as an override.                                                                                                                     |
| `npm ERR! Missing script: "build"`                                                                                      | The commit being built has no `package.json` or no `build` script (see "First build on an empty `main`").                                                                                                                                                                       |
| Page blank, console shows `Refused to execute inline script` / `Refused to apply inline style`                          | On `pages.dev`: inline code got into the build. Look in `dist/index.html` for `<script>` tags without `src`, `<style>` blocks or `style=` attributes, and move them to files. On the custom domain, see the next row first.                                                     |
| Console shows `Refused to create a worker from 'blob:…'`                                                                | A worker is being inlined (`?worker&inline`). Use `new Worker(new URL('./x.ts', import.meta.url), { type: 'module' })`.                                                                                                                                                         |
| Console on the custom domain shows `Refused to execute inline script` and the page source contains `challenge-platform` | JavaScript Detections was injected, which means `no-transform` is missing from the HTML response. Check `curl -sI https://trex-vs-tiger.vinylims.com/ \| grep -i cache-control`, and see [Bot Fight Mode and JavaScript Detections](#bot-fight-mode-and-javascript-detections). |
| Old UI after a deploy                                                                                                   | The HTML must revalidate. Confirm `cache-control: no-cache, no-transform` on `/`. Hashed assets never go stale by design.                                                                                                                                                       |
| Preview URL not posted on a PR                                                                                          | PRs from forks do not get previews. Otherwise check the GitHub app installation: **Settings → Builds → Git repository → Manage**.                                                                                                                                               |

## Sources

- Pages limits: <https://developers.cloudflare.com/pages/platform/limits/>
- `_headers` syntax and limits: <https://developers.cloudflare.com/pages/configuration/headers/>
- Default response headers: <https://developers.cloudflare.com/pages/configuration/serving-pages/>
- Build image and Node.js version selection: <https://developers.cloudflare.com/pages/configuration/build-image/>
- GitHub integration, preview URLs, check runs, skipping builds: <https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/>
- Preview deployments and branch aliases: <https://developers.cloudflare.com/pages/configuration/preview-deployments/>
- Branch build controls: <https://developers.cloudflare.com/pages/configuration/branch-build-controls/>
- Rollbacks: <https://developers.cloudflare.com/pages/configuration/rollbacks/>
- Custom domains: <https://developers.cloudflare.com/pages/configuration/custom-domains/>
- JavaScript Detections (CSP, `no-transform` opt-out): <https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/>
- Bot Fight Mode (JSD always on): <https://developers.cloudflare.com/bots/get-started/bot-fight-mode/>
- Workers limits (Free CPU time, request quota): <https://developers.cloudflare.com/workers/platform/limits/>
- Pages skips superseded queued builds (2026-08-11): <https://developers.cloudflare.com/changelog/post/2026-08-11-skip-superseded-builds/>
- Migrating Pages to Workers static assets: <https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/>
