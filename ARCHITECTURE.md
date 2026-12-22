# Architecture

> Diagrams use Mermaid syntax supported by GitHub's renderer (Mermaid 11.16.x as of 2026-10): YAML frontmatter `config`, expanded node shapes (`id@{ shape: … }`), edge IDs/animation, `architecture-beta`, typed sequence participants. Mermaid 11.17+/12.x-only features are intentionally avoided.

## 1. System context

Everything runs in the visitor's browser. Cloudflare Pages serves static files built from `main`; the only server code is a tiny Pages Function that rewrites link-preview meta tags on `/r/` result links ([ADR-0006](docs/adr/0006-pages-function-share-previews.md)) and, for streamer chat, stateless Functions under `/api/chat/` that only exchange platform tokens ([ADR-0009](docs/adr/0009-stateless-chat-functions.md), epic #397, in progress).

```mermaid
---
title: System context
---
architecture-beta
    group gh(cloud)[GitHub]
    service repo(disk)[Repository] in gh
    service ci(server)[Actions CI] in gh

    group cf(cloud)[Cloudflare Pages Free]
    service build(server)[Pages build] in cf
    service cdn(internet)[Static CDN] in cf
    service fn(server)[Function r only] in cf

    group client(internet)[Visitor browser]
    service ui(server)[UI main thread] in client
    service workers(server)[Web Worker pool] in client

    repo:R --> L:ci
    repo:B --> T:build
    build:R --> L:cdn
    cdn:R --> L:ui
    cdn:T --> B:fn
    ui:B --> T:workers
```

| Concern         | Where                              | Why                                                                                                                                     |
| --------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Compute         | Browser Web Workers                | Workers Free = 10 ms CPU/request; infeasible server-side ([ADR-0001](docs/adr/0001-client-side-compute.md))                             |
| Hosting         | Cloudflare Pages (Git integration) | Free, unlimited static requests ([ADR-0002](docs/adr/0002-cloudflare-pages-git-integration.md))                                         |
| State / sharing | URL fragment `#s=` on `/play/`     | No backend ([ADR-0003](docs/adr/0003-no-backend-url-sharing.md)); old `/#s=` links forward ([SHARING.md](docs/SHARING.md#link-routing)) |
| Result previews | Pages Function on `/r/*` only      | Meta rewrite for crawlers, no storage ([ADR-0006](docs/adr/0006-pages-function-share-previews.md))                                      |
| Streamer chat   | Pages Functions on `/api/chat/*`   | Chzzk and SOOP token exchange only; chat and tally stay in `/studio/` ([ADR-0009](docs/adr/0009-stateless-chat-functions.md))           |
| Runtime deps    | None                               | [ADR-0004](docs/adr/0004-no-runtime-dependencies.md)                                                                                    |

## 2. Module structure

```mermaid
---
title: Source modules (src/)
config:
  flowchart:
    curve: basis
---
flowchart LR
    subgraph UI["src/ui (main thread)"]
        app@{ shape: rect, label: "app.ts<br/>wiring" }
        form@{ shape: rect, label: "form.ts<br/>config editor" }
        share@{ shape: rect, label: "share.ts · link-route.ts<br/>URL codec, link routing" }
        i18n@{ shape: rect, label: "i18n.ts<br/>runtime: t(), setLang" }
        charts@{ shape: rect, label: "charts.ts<br/>canvas charts" }
        replay@{ shape: rect, label: "replay.ts + replay/* (lazy)<br/>v2 renderer (prepare, world,<br/>draw, camera, timeline)" }
        pool@{ shape: rect, label: "pool.ts · scheduler.ts<br/>warm workers, priority queue" }
        helpers@{ shape: rect, label: "chunks.ts · cost.ts<br/>dom.ts · format.ts<br/>run-bar-focus.ts" }
        nav@{ shape: rect, label: "site-nav.ts<br/>header nav" }
        tour@{ shape: rect, label: "tour.ts (lazy) · tour-offer.ts · tour-model.ts<br/>guided tour" }
        version@{ shape: rect, label: "version.ts · version-model.ts<br/>badge, update check" }
        sitedata@{ shape: rect, label: "site-data.ts<br/>cache / storage reset" }
        xfer@{ shape: rect, label: "config-transfer.ts · result-share.ts<br/>export/import, share result" }
        card@{ shape: rect, label: "result-card.ts<br/>canvas result card" }
    end
    subgraph SHARE["src/share (sharing, DOM-free core)"]
        codec@{ shape: doc, label: "config-code.ts · result-codec.ts<br/>TVT2- codes, ?r= validator" }
        rtext@{ shape: rect, label: "result-text.ts · messages.ts · share-format.ts<br/>tiers, text share, meta, number format" }
        rpage@{ shape: rect, label: "result-page.ts<br/>/r/ page" }
        rfn@{ shape: rect, label: "result-function.ts<br/>HTMLRewriter glue" }
        shareui@{ shape: rect, label: "share-ui.ts<br/>clipboard, save, overlay" }
    end
    subgraph WORDS["src/i18n (language layer, no DOM)"]
        words@{ shape: doc, label: "ko.ts · en.ts<br/>dictionaries" }
        reg@{ shape: rect, label: "lang.ts · registry.ts · load.ts<br/>loaded words, import() on switch" }
    end
    subgraph FN["functions/ (Cloudflare Pages)"]
        fnr@{ shape: hex, label: "r/[[path]].ts · en/r/[[path]].ts" }
    end
    subgraph SEO["src/seo (build time)"]
        seo@{ shape: rect, label: "head · sitemap · robots<br/>llms · JSON-LD" }
    end
    subgraph PAGES["src/pages (static content pages)"]
        site@{ shape: rect, label: "site.ts · site.css<br/>progressive enhancement" }
        routes@{ shape: doc, label: "routes.ts<br/>page registry" }
    end
    subgraph STREAM["src/stream (streamer mode)"]
        sproto@{ shape: doc, label: "protocol.ts<br/>studio ↔ overlay channel" }
        overlay@{ shape: rect, label: "overlay.ts · overlay-model.ts<br/>/overlay/ broadcast view" }
        studio@{ shape: rect, label: "studio.ts · studio-model.ts<br/>/studio/ control page" }
    end
    subgraph W["src/workers"]
        worker@{ shape: hex, label: "sim.worker.ts" }
        protocol@{ shape: doc, label: "protocol.ts<br/>message types" }
    end
    subgraph SIM["src/sim (pure, DOM-free)"]
        config@{ shape: doc, label: "config.ts<br/>schema + clamp" }
        params@{ shape: doc, label: "params.ts<br/>heavy.* / pack.* table" }
        species@{ shape: doc, label: "species.ts<br/>roster: 6 heavy, 5 pack" }
        events@{ shape: rect, label: "events.ts<br/>replay event log" }
        rng@{ shape: rect, label: "rng.ts<br/>sfc32 + splitmix" }
        detmath@{ shape: rect, label: "detmath.ts<br/>deterministic sin/cos/atan2/log" }
        sampling@{ shape: rect, label: "sampling.ts<br/>LHS / MC design" }
        engine@{ shape: rect, label: "engine.ts<br/>agent battle" }
        spatial@{ shape: rect, label: "spatial.ts<br/>uniform grid" }
        mc@{ shape: rect, label: "montecarlo.ts<br/>batch + aggregate" }
        stats@{ shape: rect, label: "stats.ts<br/>Wilson, Spearman" }
        cup@{ shape: rect, label: "cup/* · strength.ts<br/>Animal Cup model" }
    end
    app --> form & charts & replay & pool & share & i18n
    app --> nav & tour & version
    version --> sitedata
    nav & site --> routes
    share --> config
    form --> config & params
    pool e1@--> worker
    app --> helpers
    pool & worker --> protocol
    worker --> mc
    pool --> mc
    mc --> sampling & engine & stats
    sampling --> rng & params
    engine --> spatial & rng & events & detmath
    rng --> detmath
    cup --> rng
    config & engine --> species
    seo --> routes
    app --> xfer
    xfer --> codec & shareui
    rpage --> codec & rtext & card & shareui & routes
    card --> rtext
    rtext --> codec
    codec --> share
    fnr --> rfn
    i18n & rtext --> reg
    seo & site --> words
    rfn --> rtext
    sproto --> cup
    overlay --> sproto & pool
    studio --> sproto & cup
    e1@{ animate: true }
```

Language layer (#67, #79): the words live in `src/i18n/ko.ts`, `src/i18n/en.ts` and `src/share/messages-<lang>.ts`; `src/i18n/lang.ts` (`Lang`, `interpolate`, `otherLang`) and `src/i18n/registry.ts` (the loaded words) import nothing from `src/ui`, so `src/seo`, `src/pages` and `src/share` depend on `src/i18n` instead of the app's runtime `src/ui/i18n.ts`. Browser code reads words only through the registry; a page entry registers its own language before it starts (`src/main-ko.ts`, `src/main-en.ts`, `src/share/result-page-ko.ts`, `-en.ts`), and the language switch loads the other one with `import()`. Build-time code (`src/seo`, `src/pages/site-header.ts`, `site-footer.ts`) and the tests use `src/i18n/dictionaries.ts` with both languages; the app's logo and nav items come from `src/pages/site-shell.ts`, which holds no words. Remaining cross-directory edges: `src/share` uses the config URL codec `src/ui/share.ts` and the canvas card `src/ui/result-card.ts`, and `src/ui` uses the sharing core; no module import cycle runs between `src/share` and `src/ui`.

Rule: `src/sim` has no DOM access, so it can be unit-tested in Node and run inside workers. The same holds for the sharing core (`src/share/config-code.ts`, `result-codec.ts`, `result-text.ts`, `share-format.ts`), which the app, the `/r/` page and the Pages Function all import, so they accept exactly the same links ([SHARING.md](docs/SHARING.md)). `share-format.ts` holds the one percentage rule every surface uses, the app's verdict and Animal Cup included (#338; [SHARING.md § Number format](docs/SHARING.md#number-format)).

Streamer mode channel (#312): `src/stream/protocol.ts` defines the messages between `/studio/` (owns the session state, runs no simulation) and `/overlay/` (the only page that computes) on `BroadcastChannel('tvt-stream')`. Every message carries a protocol version, the sender role, a session id and a sequence number; `parseEnvelope` checks all of them and validates the cup state and battle input with the `src/sim/cup` validators, so a malformed or foreign message is dropped. `Inbox` drops stale or duplicate messages and asks for a resync when the peer restarts; `openStreamLink` is the only part that touches a browser API. Design: [RENEWAL-1.0.md §3.3, §10.7](docs/design/RENEWAL-1.0.md).

Streamer chat votes (#399, epic #397, [ADR-0009](docs/adr/0009-stateless-chat-functions.md)): `src/stream/chat-tally.ts` is pure. `ChatMessage` is the one message shape every platform adapter produces; `parseVote` takes a whole message that is `1`, `2` or one side's name; a `Round` keeps one vote per `platform:userId` (the latest sent wins), and each platform's window closes at `openedAt + windowMs + delay`, so viewers on a slower platform get the same time to answer. `tallyRound` adds the platforms up for a multistream session. The same person on two platforms has two unrelated ids and counts twice.

YouTube Live chat (#400): `src/stream/chat-youtube.ts` reads a public live chat with the streamer's own API key, straight from `/studio/` (no Function). `parseVideoId` accepts the usual watch, live, youtu.be and Studio links; `createYouTubeChat` looks up `activeLiveChatId` once (1 quota unit), then polls `liveChat/messages` (5 units) no faster than the API's `pollingIntervalMillis` or 5 s, follows `nextPageToken`, keeps the token across `stop`/`start` so the studio polls only while a vote is open, stops on quota, key, ended or not-live problems and backs off on network errors. Only `/studio/` may connect to `www.googleapis.com` (`public/_headers`).

Chzzk chat (#401): the Pages Function `functions/api/chat/chzzk/[[path]].ts` re-exports `onChzzkRequest` from `src/chat-server/chzzk-function.ts`. `login` sends the streamer to Chzzk's sign-in with a state cookie; `callback` checks the state, exchanges the code and seals both tokens into the `tvt_chzzk` cookie (`src/chat-server/sealed-cookie.ts`, AES-256-GCM, cookie name as associated data); `session` refreshes the access token when it is within 5 minutes of expiry (or after a 401) and returns only the socket URL, checked to be `https://*.nchat.naver.com`; `subscribe` subscribes a socket session to the streamer's chat; `logout` revokes and clears. POSTs must carry this origin. In the page, `src/stream/chat-chzzk.ts` speaks Engine.IO 3 / Socket.IO 2 over `WebSocket` (open, ping/pong, `40`, `42[event,data]`), asks the Function to subscribe on `SYSTEM connected`, turns `CHAT` events into `ChatMessage`s, reconnects with a growing delay and stops for good on login, scope, not-configured or revoked. `/studio/` alone may connect to `wss://*.nchat.naver.com`.

SOOP chat (#402): SOOP's chat protocol is documented only through its Chat SDK, so the studio runs the SDK instead of a wire client. The Function `functions/api/chat/soop/[[path]].ts` (`src/chat-server/soop-function.ts`) sends the streamer to SOOP's `auth/code` with the `broad_access_chatinfo` scope, exchanges the code form-encoded, seals both tokens into `tvt_soop`, and on `POST token` refreshes within 5 minutes of expiry and returns the access token and client id; the refresh token stays in the cookie (ADR-0009 item 4). In the page, `src/stream/chat-soop.ts` loads the SDK once, only when asked, through the `soop-sdk` Trusted Types policy with a pinned `integrity`; `createSoopChat` makes a new SDK instance per attempt (a closed instance refuses to reconnect), turns `MESSAGE` actions into `ChatMessage`s, goes live on `LOGIN`/`JOIN`, keeps retrying with a growing delay while the broadcast has not started, and stops for good on login, not-configured or a failed SDK load. `/studio/` alone may load `static.sooplive.com` and connect to `openapi.sooplive.com` and `wss://*.sooplive.com:*`. Shared Function responses live in `src/chat-server/http.ts`.

Studio chat panel (#403): `src/stream/chat-panel.ts` is pure. It maps each adapter's state to one connection line (`connOfChzzk`, `connOfSoop`, `connOfYouTube`), keeps the vote (`startVote` opens a `Round` for the platforms ready at that moment with each platform's own delay; `feedVote` drops messages from other platforms), works out the seconds left, the per-platform and total counts and percentages that add up to 100, the `votes` message for the overlay, and `canLockPick`, which offers the chat result as the `pick` command only in an opinion-pick cup, at the intro beat of the same battle, after the round has closed, and not on a tie. `src/stream/studio-chat.ts` is its DOM shell: it starts the three adapters, sends the streamer to `/api/chat/<platform>/login`, reads `?chat=` on return, keeps the YouTube key in memory only, and polls YouTube only while a vote is open (plus a 10 s grace). The overlay shows one `시청자 예측` line from the `votes` message (`src/stream/overlay-votes.ts`) and only while its battle is on screen.

Testing rule (#61): every module with branching logic has a test that imports it. These modules are intentional **DOM shells**: they wire the DOM, events and timers around logic that lives in a tested module (in brackets), and are checked with Playwright instead of unit tests:

| DOM shell                                                     | Tested logic                                                                                                                          |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `src/ui/app.ts`                                               | `app-model.ts`, `chunks.ts`, `cost.ts`, `verdict.ts`, `share.ts`, `share-free.ts`, `link-route.ts`, the charts' table and hit helpers |
| `src/ui/free-mode.ts`                                         | `src/sim/free/*`, `share-free.ts`                                                                                                     |
| `src/ui/simple-mode.ts`                                       | `simple-model.ts`, `free-form-model.ts`, `src/sim/free/presets.ts`                                                                    |
| `src/ui/replay.ts`, `replay/legend.ts`, `replay/strip.ts`     | `replay/prepare.ts`, `world.ts`, `camera.ts`, `timeline.ts`, `effects.ts`, `glyphs.ts`                                                |
| `src/ui/tour.ts`, `tour-offer.ts`                             | `tour-model.ts`                                                                                                                       |
| `src/ui/version.ts`                                           | `version-model.ts`                                                                                                                    |
| `src/ui/config-transfer.ts`                                   | `src/share/config-code.ts`                                                                                                            |
| `src/ui/tier-chip.ts`                                         | `src/share/result-text.ts` (`outcomeTier`)                                                                                            |
| `src/ui/focus-results.ts`                                     | `resultsNeedScroll` in the same file; `focusResults` serves `app.ts` and `free-mode.ts` (#344)                                        |
| `src/share/result-page.ts`                                    | `result-codec.ts`, `result-text.ts`                                                                                                   |
| `src/stream/overlay.ts`                                       | `overlay-model.ts`, `overlay-votes.ts`, `protocol.ts`                                                                                 |
| `src/stream/studio.ts`                                        | `studio-model.ts` (results, stored session, log, link state), `protocol.ts`                                                           |
| `src/stream/studio-chat.ts`                                   | `chat-panel.ts`, `chat-tally.ts`, the three chat adapters                                                                             |
| `src/ui/dom.ts`, `src/ui/announce.ts`                         | (element factory and live region; no decisions)                                                                                       |
| `src/main*.ts`, `src/share/result-page-*.ts`, `src/reset*.ts` | (entries: register the words, start the page)                                                                                         |

`src/ui/replay/free-events.ts` (battle events derived from free-trace frames: first contact, incapacitation and rout clusters, encirclement, morale break, still standing, the decisive moment; [REPLAY.md §14](docs/REPLAY.md#battle-events-derived-from-frames), #176) is pure and has no DOM shell yet; the live UI (#183) will read it.

### Entry points (multi-page build)

`vite.pages.ts` `findHtmlEntries()` turns every `index.html` in the repository into a build input, so a new page needs no config change ([docs/PAGES.md](docs/PAGES.md)). `entriesForBranch()` then drops `PREVIEW_ONLY_ENTRIES` (the streamer pages `/overlay/` and `/studio/` with their `/en/` twins) when Cloudflare Pages builds the production branch (`CF_PAGES_BRANCH=main`), so they stay on preview deployments until the OBS test passes (#391, #311).

| Entry                                                 | Script                                                                | Purpose                                                                                                                                                                                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.html`, `en/index.html`                         | inline forwarder, then `src/pages/site.ts`                            | The lobby in Korean (`/`) and English (`/en/`): play-first hero, crawlable intro and FAQ; forwards old links to the play page before rendering ([PAGES.md](docs/PAGES.md#the-lobby--en), [SHARING.md](docs/SHARING.md#link-routing)) |
| `play/index.html`, `en/play/index.html`               | `src/main-ko.ts` / `src/main-en.ts` → `src/main.ts` → `src/ui/app.ts` | The simulator app in Korean (`/play/`) and English (`/en/play/`), `noindex`; language comes from the URL ([PAGES.md](docs/PAGES.md#the-play-pages-play-enplay))                                                                      |
| `<page>/index.html`, `en/<page>/index.html`           | `src/pages/site.ts`                                                   | Static, crawlable guide, model, parameters, about and privacy pages in Korean and English ([PAGES.md](docs/PAGES.md))                                                                                                                |
| `patch-notes/index.html`, `en/patch-notes/index.html` | `src/pages/site.ts`                                                   | Patch notes board: one card per release, generated at build time from `src/content/patch-notes.ts` ([PAGES.md](docs/PAGES.md#patch-notes))                                                                                           |
| `reset/index.html`                                    | `src/reset-ask.ts`                                                    | Reset confirmation: lists what is deleted, warns about a saved cup, links to `/reset/run/` or back (#333)                                                                                                                            |
| `reset/run/index.html`                                | `src/reset.ts`                                                        | Cache and storage reset hand-off, the only page served with `Clear-Site-Data` ([VERSIONING.md](docs/VERSIONING.md))                                                                                                                  |
| `bench/index.html`                                    | `src/bench/main.ts`, worker `src/bench/bench.worker.ts`               | Hidden live benchmark kit (#191): live run, re-simulations, gate verdicts, Simple batch and the reduced matrix on the visitor's device; noindex, sends nothing ([PERFORMANCE.md](docs/PERFORMANCE.md#live-benchmark-191))            |
| `license/index.html`, `en/license/index.html`         | `src/pages/site.ts`                                                   | MIT text and third-party notices                                                                                                                                                                                                     |
| `404.html`, `en/404.html`                             | `src/pages/site.ts`                                                   | Real 404 pages (disable the Pages SPA fallback)                                                                                                                                                                                      |
| `r/index.html`, `en/r/index.html`                     | `src/share/result-page.ts`                                            | Shared-result pages (`?r=`): noindex, not in the sitemap, never load the simulator ([SHARING.md](docs/SHARING.md))                                                                                                                   |
| `overlay/index.html`, `en/overlay/index.html`         | `src/stream/overlay-ko.ts` / `-en.ts` → `src/stream/overlay.ts`       | Streamer mode broadcast view (#313): the Animal Cup runner on a 1920×1080 canvas, driven by `/studio/` over the stream channel; noindex, no header or footer ([CUP.md §17](docs/CUP.md#17-streamer-mode))                            |
| `studio/index.html`, `en/studio/index.html`           | `src/stream/studio-ko.ts` / `-en.ts` → `src/stream/studio.ts`         | Streamer mode control page (#314): cup setup and resume, opens the overlay popup, sends commands, records results, session log; noindex, no header or footer ([CUP.md §17](docs/CUP.md#17-streamer-mode))                            |

At build time `vite.seo.ts` (code in `src/seo/`) writes the head tags, JSON-LD, `sitemap.xml`, `robots.txt` and `llms*.txt` from the page registry ([SEO.md](docs/SEO.md)). Species presets and bounds live in `src/sim/species.ts` ([SPECIES.md](docs/SPECIES.md)); the free model's registry, `src/sim/free/species.ts`, reads them and adds the free traits, `era`, `adSafe` and a standalone constructor for species without a legacy entry (SPECIES.md §11), which builds the polar bear (#184), the first free-only species, the hippopotamus (#186) the raptor pack (#188, the first social one), the white rhinoceros (#187), _Spinosaurus_ (#185, land duel) and _Triceratops_ (#189); the replay renderer and its event log are described in [REPLAY.md](docs/REPLAY.md) and MODEL.md §2.6.

The build also emits `version.json` (version, commit SHA, build time), which open tabs poll to detect a newer deployment ([VERSIONING.md](docs/VERSIONING.md)). The guided tour is documented in [TUTORIAL.md](docs/TUTORIAL.md).

## 3. Run sequence

```mermaid
sequenceDiagram
    actor User
    participant UI@{ "type": "boundary" }
    participant Pool@{ "type": "control" }
    participant Worker@{ "type": "entity" }
    User->>UI: Configure counts / ranges, click Run
    UI->>UI: validate + clamp config, write URL #s=
    UI->>Pool: start(config)
    Pool->>Worker: {config, runStart, runEnd} per chunk (≤ 25 runs), most urgent job first
    loop each run in chunk
        Worker->>Worker: design row = LHS(seed)[run]
        Worker->>Worker: simulate battle(seed ⊕ run)
    end
    Worker-->>Pool: progress + RunSummary[]
    Pool-->>UI: progress (%, ETA)
    Pool->>Worker: aggregate(config, packed RunSummary[] as a transferred Float64Array)
    Worker->>Worker: aggregate (win prob + Wilson CI, histograms, Spearman)
    Worker-->>Pool: AggregateResult
    Pool-->>UI: AggregateResult
    UI->>Pool: replay(run k)
    Pool->>Worker: replay(run k, trace=true) on a dedicated replay worker
    Worker-->>Pool: trace + event log (transferred buffers)
    Pool-->>UI: trace
    UI-->>User: charts + animated replay
```

### Determinism

- Master seed `S` (uint32, in the URL).
- Sampling design (LHS permutation matrix) is generated from `S` and rebuilt identically in every worker; run `i` uses row `i`.
- Every random stream is seeded by `deriveSeed(S, stream, salt) = splitmix32(splitmix32(S ⊕ imul(salt + 1, 0x85ebca6b)) ⊕ stream)` (`src/sim/rng.ts`), where `stream` is usually the run index `i` and each purpose has its own salt:

  | Salt     | Purpose                                                                  | Where                                             |
  | -------- | ------------------------------------------------------------------------ | ------------------------------------------------- |
  | 1        | sampling design (`deriveSeed(S, 0, 1)`)                                  | `src/sim/sampling.ts`                             |
  | 2        | classic battle `i` (`deriveSeed(S, i, 2)`)                               | `src/sim/engine.ts`                               |
  | 3, 4     | the free engine's two sides, one stream each (`deriveSeed(S, i, 3)`/`4`) | `src/sim/free/engine.ts`                          |
  | 5        | reserved for randomized card effects (none use it yet)                   |                                                   |
  | 6 and up | live-chance branches (`BRANCH_SALT_MIN`)                                 | `src/sim/free/engine.ts`, `src/ui/live-chance.ts` |
  | `0x0c0f` | cup tiebreak coin (`deriveSeed(cupSeed, matchIndex, TIEBREAK_SALT)`)     | `src/sim/cup/seeds.ts`                            |

  Card draws fold their inputs through `deriveSeed` separately: `cardDrawSeed` is `deriveSeed(deriveSeed(seed, matchIndex, pauseIndex), rerollCount)` (`src/sim/free/cards.ts`, [MODEL.md §3.9](docs/MODEL.md#39-variable-cards-free-model)). A cup match's seed is `deriveSeed(cupSeed, matchIndex)` with salt 0 and is the match config's `seed` `S`; the cup's other draws are listed in [CUP.md §3](docs/CUP.md#3-seeds).

- A run's seed depends only on `(S, i)`, not on which worker runs it, which chunk it falls in or what ran before it on that worker, and the design row `i` is rebuilt from `S` in every worker. Therefore, within one JavaScript engine, results are identical for a given URL regardless of the number of workers or chunk boundaries. The scheduler also returns the summaries in run order, whatever order the chunks finish in. Across engines, only model version 2 and later are bit-identical ([#197](https://github.com/VinylStage/trex_vs_tiger_sim/issues/197), [MODEL.md §2.2](docs/MODEL.md#22-random-numbers-and-determinism)).
- Free-model links also name the model version they run under (`mv`, absent means 1), so a link's results are identical per model version ([ADR-0008](docs/adr/0008-live-interventions-and-model-version.md), [SHARING.md](docs/SHARING.md#model-version-mv)).

### Workers and scheduling

`src/ui/scheduler.ts` (#175, [RENEWAL-1.0 §10.7](docs/design/RENEWAL-1.0.md#107-session-compute-ownership-scheduler-cpu)) owns the run workers: at most `poolSize()` of them (`hardwareConcurrency − 1`, 1–8), spawned on demand and then kept warm.

- **Jobs and priorities.** A job is a list of tasks, one worker message each: the chunks of a batch (`submitRuns`, `splitRuns` in `chunks.ts`, at most `MAX_CHUNK_RUNS` = 25 runs per chunk) or a single aggregate. Each job has a priority from P0 (live re-simulation) through P1 what-if, P2 live chance and P3 next-match batch to P4 speculative work. An idle worker always takes the next task of the most urgent job, the oldest first within a priority.
- **Preemption at chunk boundaries.** Nothing is interrupted. A more urgent job takes each worker as soon as that worker finishes its current chunk.
- **Cancel and supersede.** Cancelling drops the job's queued tasks and discards its in-flight answers when they arrive. No worker is terminated. Workers end only on unload (`dispose()`, or the page going away), after 5 minutes hidden (`setHidden`, wired to `visibilitychange` in `app.ts`; idle workers go at once, busy ones when they run out of work), or when one crashes (`onerror`; its job rejects and the other jobs move to a new worker). An `error` message from a task rejects only that job.
- **`SimPool`** (`pool.ts`) keeps today's interface for the Simple and Advanced batches: `run`/`runFree`/`aggregate` are the foreground job at P1, and a new one supersedes the previous one. With one job at a time this behaves like the old pool. Background jobs go to `pool.scheduler` directly and are not superseded. The replay worker is outside the scheduler and keeps its rule: a newer replay terminates the old replay worker and starts a fresh one, so a long replay never delays the next.
- **Live worker** (#178, [RENEWAL-1.0 §10.2](docs/design/RENEWAL-1.0.md#102-live-step-fork-and-re-simulate-10) points 1 and 6). `pool.live` is a second `Scheduler` of exactly one worker, used only at P0 by `SimPool.replayLive(config, run, interventions)`. It is dedicated, so a live re-simulation never waits behind batch chunks or a replay, and it is warm: a newer `replayLive` cancels the older one (CancelledError, its in-flight answer discarded) but never terminates the worker, which ends under the scheduler's rules (unload, long hide, crash). The answer is `{ trace, liveSimMs }`.
- **Live chance** (#179, §10.2 point 4). `submitLiveChance(pool.scheduler, …)` queues B branches per checkpoint as `branch-free` chunks (at most 25 branches each) at P2 on the batch workers, so a P1 what-if batch takes over within one chunk. `runLiveChance` adds the budget: past it, the job is cancelled and the bar falls back to the labelled 전력 비율 ([MODEL.md §3.9](docs/MODEL.md#39-variable-cards-free-model)).
- **Live battle mode** (#183, [PAGES.md](docs/PAGES.md#live-battle-mode)). `src/ui/live.ts` (a lazy chunk opened from the free form) drives one match: `replayLive` for the live run (its answer also carries the run's `summary`, which the result link shares), the live chance (#179) and what-if baseline (#182) during the prediction beat, the pause at the checkpoint closest to 50 % (`FreeReplayView.stopAt`), the gate plan (#181) for the pause work, and on a pick `replayLive` with the log, `spliceForkTrace` and `load(…, { startAt })`. The pure rules (pause point, auto speed, banners, captions) are `src/ui/live-model.ts`; the bar is `src/ui/chance-bar.ts`, the offer `src/ui/cards-ui.ts`.
- **What-if shift** (#182, §10.2 point 3). `src/ui/what-if.ts` runs each offered card at the pause tick in N fresh battles (`run` chunks with `interventions`, P1) and compares them with the same runs without it (the baseline, one job per match). The runs are 0 … N − 1 of the match's config with a fixed design size of 200, so the comparison is paired and a smaller N after degradation reuses the same runs; a one-side card splits its N between the two sides, so the pause holds 3 × N runs as gate (b) counts them.
- **Live-card gates** (#181, §10.2 point 5). `planLiveCards` in `src/ui/live-gates.ts` turns measured inputs (the live run's `liveSimMs`, the per-run cost, `c_obs`, the batch worker count, the pause and prediction windows) into a plan: live cards with N what-if runs per card and how many checkpoints to recompute, pre-battle cards, or none. It is pure, and the degradation order is in [PERFORMANCE.md](docs/PERFORMANCE.md#live-card-gates-181).

#### Worker messages (`src/workers/protocol.ts`)

| Request                                                                | Answer                                                  | Used by                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------- |
| `run {config, start, end, interventions?}` (classic or `mode: 'free'`) | `progress`…, then `result {summaries}`                  | scheduler chunks; with a log, what-if batches (#182) |
| `aggregate` / `aggregate-free {config, summaries}`                     | `aggregate` / `aggregate-free {agg}`                    | foreground job after a batch                         |
| `replay {config, run}`                                                 | `replay {trace}` (transferred buffers)                  | replay worker                                        |
| `replay-free {config, run, interventions?}`                            | `replay-free {trace, liveSimMs, summary}` (transferred) | replay worker (no log); live worker (with log)       |
| `branch-free {config, run, interventions?, branches}`                  | `branch-free {outcomes}` (one per branch)               | live-chance job (P2, `src/ui/live-chance.ts`)        |

Every request carries a `jobId` that its answer echoes, and a failure answers `error {message}`. The worker sanitizes every payload, because configs and logs can come from a shared link: the config with `sanitizeConfig` or `sanitizeFreeConfig`, the intervention log with `sanitizeInterventions` against the run's `maxSteps`, `mv` and morale switch (the engine sanitizes it again). An absent, empty or fully invalid log gives exactly the replay without interventions. `liveSimMs` is the worker's wall time for the simulation alone, without the message transfer; it feeds the re-simulation gate (a) of §10.2. To keep the frames before a card tick identical to what the viewer was watching even when the engine thinned the fork's frames differently ([REPLAY.md §14](docs/REPLAY.md#14-free-matchups)), the caller splices the fork onto the parent with `spliceForkTrace(parent, fork, tick)` (`src/sim/free/fork.ts`).

## 4. Simulation model (summary)

Full model, parameter ranges and literature: [docs/MODEL.md](docs/MODEL.md).

Two-level uncertainty:

1. **Epistemic (per run):** each species parameter is drawn from a triangular distribution `(min, mode, max)` using Latin Hypercube Sampling across runs.
2. **Aleatory (per individual):** each animal multiplies the run-level value by `N(1, CV)` truncated to `[0.5, 1.5]`.

Fixed time step `dt = 0.1 s`; open square arena; battle ends when one side is eliminated (dead or routed) or at `maxTime` (draw).

The play page opens in **Simple mode** (#146, [PAGES.md](docs/PAGES.md#simple-mode-and-the-advanced-switch)): `src/ui/simple-mode.ts` is a second view of the free mode (`free-mode.ts` keeps the config, the Run button, the run and the results panel) with the match-up as one sentence (a species picker and a count per side) followed by Run, then preset cards and quick counts (#335), and in the results a win share bar and the still-standing / fled / incapacitated breakdown. On the first Simple Run the results panel shows a skeleton of those blocks at their final size, with invisible placeholders for the values, so the result renders without a layout shift (#251, [PERFORMANCE.md](docs/PERFORMANCE.md#layout-shift-when-simple-results-render-251)). Its pure part, `src/ui/simple-model.ts`, builds the config a Simple run uses (species and counts, a fresh seed, every hidden setting at its default). The app (`app.ts`) holds the view (`simple` or `advanced`) next to the engine (`classic` or `free`); one **Advanced** switch at the top of each config panel changes the view, and the existing classic / free radio group appears below it in Advanced mode.

Before/after comparison (#337): `free-mode.ts` keeps the newest three results of the visit in memory as `RunRecord`s (config and counts; nothing is written to storage) and renders `compareElement` from `src/ui/compare-view.ts` under the verdict in both views. The pure part, `src/ui/compare-model.ts`, lists the setting changes (`configChanges`: teams, run count, a count of other settings, seed-only) and the move of side A's win share with a 95 % two-share noise check (`shareShift`); `tests/compare-model.test.ts` covers both. A re-run draws the box at the click with placeholders for the new values, like the #251 skeleton.

Simple result actions (#346): `simple-mode.ts` builds one actions row (run again, a slot the free mode moves its share box into, and the next-match `details`); in Advanced the share box goes back under the details. `src/ui/next-match.ts` (pure, `tests/next-match.test.ts`) builds up to three suggestions from the config and the win counts: swap, double the weaker side, and a similar-weight side B (`similarSpecies`, nearest preset mass mode on a log scale). A CSS `:has` rule in `free-mode.css` hides the empty-results prompt while the Live battle section is open.

Web font on the simulator (#332): `src/main.ts` links Pretendard's stylesheet by URL (`?url`) one frame after `startApp`, so the font subsets do not compete with the app's modules before the first render; `app.ts` redraws canvas text on `document.fonts` `loadingdone`. The content pages keep the static import in `src/pages/site.ts` ([ADR-0005](docs/adr/0005-self-hosted-pretendard.md), [PERFORMANCE.md](docs/PERFORMANCE.md#web-font-after-the-first-paint-on-play-332)).

Lobby prefetch (#332): the build plugin in `vite.prefetch.ts` lists the simulator page of the lobby's language, the files it loads that the lobby does not, and the simulation worker in the lobby's `<meta name="play-prefetch">`; `src/pages/play-prefetch.ts` (from `site.ts`) turns them into `rel="prefetch"` links after the lobby's load event, unless the browser asks to save data ([PERFORMANCE.md](docs/PERFORMANCE.md#lobby-prefetch-332)).

The free model's matchup presets (`src/sim/free/presets.ts`) are pure data. A test measures each one on the free engine and checks it against a committed fixture and the rout check ([PRESETS.md](docs/PRESETS.md)).

**Model versions and deterministic math (#169, #197).** Both engines run every model version a link can name (`mv`, [ADR-0008](docs/adr/0008-live-interventions-and-model-version.md)); new links name version 2. Version 2 takes its `sin`, `cos`, `atan2` and `log` from `src/sim/detmath.ts` (fdlibm's algorithms from basic arithmetic and `Math.sqrt`), so a link gives the same battle in every JavaScript engine; version 1 keeps `Math` so old links reproduce. Each engine picks the set once per battle (`DET_MATH` or `NATIVE_MATH`), and `Rng` takes the same choice for `normal()`. The free species registry keeps version 1 in `FREE_SPECIES` and applies later versions' revisions through `freeSpeciesAt(id, mv)` (`SPECIES_REVISIONS`): version 2 adds per-species flight traits and the polar bear's researched behaviour rows ([SPECIES.md §11.6](docs/SPECIES.md#116-flight-traits-model-2-169)). Goldens pin each version: the older fixtures model 1, `tests/fixtures/mv2-golden.json` model 2, checked under V8 by vitest and under JavaScriptCore by `npm run test:jsc` (Bun, in CI).

**Flight mode (owner decision 2026-11-16).** From model 2 a free config also carries `flight` (`FreeConfig.flight`, `FLIGHT_MODES` in `src/sim/free/config.ts`): `allIn`, the default, or `realistic`. The engine reads the flight traits only when it is `realistic` (and morale is on), so `allIn` is model 2 without flight: deterministic math and the polar bear rows. `sanitizeFreeConfig` accepts the two strings under `mv` 2+ and forces `allIn` under model 1; the v3 payload writes `flight` only for `realistic` (`src/ui/share-free.ts`, [SHARING.md](docs/SHARING.md#flight-mode-flight)), so results, codes, result links and "Run it yourself" carry it through the same encoder. The free form shows it as a select under shared settings (`withFlightMode`, `src/ui/free-form-model.ts`); Simple drops it (`simpleRunConfig`), so every preset and the cold Simple page run `allIn`, and a `realistic` config is a hidden edit that opens in Advanced. The model 2 golden holds cases in both modes.

**Battle end, model 3 (#230).** Both engines' newest version (free `mv` 3, classic 3) ends a run only when one side has nobody left in play: incapacitated, or routed and across the arena edge (`Left`). A routed agent on the field stays in play and can be chased (the free engine's `nearestEnemy` falls back to it once no enemy is fighting); a routed agent keeps its first flight heading until it is across the edge (`escapeH`, `tEscape`), so it cannot be turned back and forth on the spot. The free engine's `steer` caches `cos`/`sin` of the heading an agent last moved along (`stepH`, `stepCos`, `stepSin`, #256) and reuses them while the heading is bit for bit unchanged, so a fleeing agent does not recompute them every tick; the results are identical. Fleeing itself is unchanged (morale rout in both flight modes; owner decision 2026-11-18). The default `maxTime` is per version (`freeDefaultMaxTime`, `classicDefaultMaxTime`): 3,600 s from model 3, 1,200 s before, and both link encoders diff against the defaults of the config's own version (`defaultFreeConfig(mv)`, `defaultConfig(mv)`), so an older link's bytes and results do not move. Each run summary carries `endReason` (`EndReason` in `src/sim/engine.ts`, shared by both engines and packed with the summaries); `aggregateFree` counts them (`endReasons`), the free result snapshot carries them as `e` from model 3, and `src/ui/end-reason.ts` labels them for the result card, Simple's breakdown and the replay. Goldens: `tests/fixtures/mv3-golden.json` (V8 and JavaScriptCore), `preset-shares-mv3.json`; every older fixture is unchanged.

**Retreat step, free model 4 (#237).** The free engine's newest version (`mv` 4, `RETREAT_STEP_SINCE_MV`) lets an agent that wants to latch add its target's cruise step to its own when the target is in Recover, so it reaches contact instead of hovering one step short ([MODEL.md §3.10](docs/MODEL.md#310-retreat-step-free-model-4)). Classic stays at model 3, so from here the two engines' model numbers differ.

**Hominin hit morale and herd defence, free model 5 (#167, #72).** `SPECIES_REVISIONS[5]` sets the free _H. erectus_'s `intimidation` to 1 (the free engine already scales hit morale by damage) with a re-sourced `morale` row, and gives the elephant, buffalo and woolly mammoth a `herd` entry (`FreeSpecies.herd`, traits `HERD_TRAITS` in `src/sim/free/traits.ts`; exclusive with `social`). In the engine (`HERD_SINCE_MV`) a herd side runs its own copy of the pack buff's status block with `R_herd` and writes `herded` instead of `buffed`, so none of the pack-buff effects fire for it; H2 rescue is a grid search among riders on herd-mates at retarget (only while the side has riders) plus a `d − 500` rank in a separate strike visitor (`strikeVisitRescue`), and H3 fills the same `support` array the rout check already reads. The herd's setup, status pass and stats pass are module-level functions (`herdSetup`, `herdStatus`, `herdTicks` on a `HerdLayer` built only for a herd of two or more), and the tick loop tests one boolean (`herdLayer`): reading the herd rows inside `simulateFreeBattle` gave it unstable type feedback and slowed every free battle under Node 24 (PERFORMANCE.md). It draws no random numbers, fills the existing `BuffStats` fields (rescue retargets in `focus`), and writes the trace's ring byte. `FreeConfig.herd` holds the two switches (ignored and never written below model 5). The UI reuses the pack-buff badge, rules disclosure, switches, results line and replay ring (`herdSides`, `sideBuffState` in `src/ui/free-form-model.ts`). Goldens: `tests/fixtures/mv5-golden.json` (V8 and JavaScriptCore), `preset-shares-mv5.json`; every older fixture is unchanged.

**Animal Cup model (#266).** `src/sim/cup/` is the pure model of the 동물 최강전 bracket ([CUP.md](docs/CUP.md), RENEWAL-1.0 §4.2): bracket shapes, seeds from the cup seed, the live and opinion-pick deciders, the §4.2 tiebreak, and a cup state that is the spec plus a log of played battles, plain JSON for a later checkpoint. It never runs a battle itself: it takes a `CupRunner`, which tests stub and `freeCupRunner` (`src/sim/cup/free-runner.ts`) implements on the free engine at the cup's model version. The tiebreak's remaining-strength share is `strengthRatio` (`src/sim/strength.ts`), the same measure the live bar falls back to (`src/ui/live-chance.ts` re-exports it). The same spec and inputs give the same cup (`replayCup`), which the later cup link relies on. The curated Standard 16 and Quick 8 entrant lists (#272) are data in `src/sim/cup/curated.ts`, with the checks every pair of a list must pass; their measured pairs are a per-model fixture (`tests/fixtures/cup-pairs-mv<mv>.json`, [CUP.md §11](docs/CUP.md#11-curated-brackets)).

**Animal Cup runner (#275).** `src/ui/cup/` is the cup on `/play/` ([CUP.md §12](docs/CUP.md#12-cup-runner-on-play)), a lazy chunk the header's **동물 최강전** button loads; the address is `#cup=play` while it is open (`cupFragment`, `src/ui/link-route.ts`). `cup-mode.ts` runs the beats (intro and prediction, battle, card pause, result, recap) as countdowns and plays every battle through Live battle mode embedded (`createLiveMode({ embedded: true })`, `LiveMode.cup` with `LiveCupHooks`): the cup supplies the match config (`cupFreeConfig`), the run, the card draw index (the game) and, in event matches, `eventCards` (`src/sim/cup/event.ts`); Live battle mode reports the summary, the trace and the card log, and the cup records them with `recordBattle`. The pre-match batch of a match is a P1 job on the scheduler the first time and a P3 job ahead of time (`upcomingPairs` in `cup-model.ts`), cached by config. A cup link (#277) is `src/share/cup-codec.ts` (the §10.3 payload with a rules version `cv`); `#cup=<payload>` re-simulates every battle on the live worker and checks the winner checksum, and `/r/?c=` loads `src/ui/cup/cup-result.ts` on the result page, which shows the bracket and the PNG bracket card (`cup-card.ts`) from the checksum without simulating; the Pages Function previews it through `src/share/cup-meta.ts`. The cup's banners (#278) are pure rules in `src/sim/cup/banners.ts` over the batch, the trace (`sideStrength` in `src/sim/strength.ts`) and the same run without cards. The cup state is checkpointed in `localStorage` (`trexsim.cup`, `src/ui/cup/cup-store.ts`, #279) after every battle and re-validated with `parseCupState` before a resume.

The free model's variable cards (`src/sim/free/cards.ts`, #173) are pure data too: append-only card ids whose index is the wire code, a catalogue per model version (`CARDS_BY_MV`, ADR-0008) and a seeded draw of 3 eligible cards per pause. `src/sim/free/interventions.ts` (#174) sanitizes an intervention log (`{tick, card, side}`) and compiles it. `simulateFreeBattle(…, { interventions })` applies it at the top of the tick loop: instant ops once, and trait multipliers recomputed from base copies on every start or expiry. An empty log changes nothing ([MODEL.md §3.9](docs/MODEL.md#39-variable-cards-free-model)). A link carries one live battle as `live: {run, iv}` beside the v3 config, never inside `FreeConfig`, and a free result link of that battle is version 3 (#180, [SHARING.md](docs/SHARING.md#live-battle-live)).

### Pack animal behaviour state machine

Applies to every pack species (tiger, lion, wolf, hyena, Homo erectus); the per-species numbers come from `species.ts`.

```mermaid
---
title: Pack animal states
---
stateDiagram-v2
    [*] --> Approach
    Approach --> Latched: contact + latch roll succeeds
    Approach --> Approach: latch roll fails (retry after cooldown)
    Latched --> Recover: stamina depleted / shaken off
    Approach --> Recover: wounded (bite survived)
    Recover --> Approach: stamina recovered
    Approach --> Routed: morale < threshold
    Latched --> Routed: morale < threshold
    Recover --> Routed: morale < threshold
    Routed --> [*]: leaves arena
    Approach --> Dead: hp <= 0
    Latched --> Dead: hp <= 0
    Recover --> Dead: hp <= 0
    Dead --> [*]
```

### Heavy animal behaviour

Applies to every heavy species (T. rex, elephant, buffalo, brown bear, woolly mammoth, Homo erectus). "Tiger" below stands for any pack animal.

```mermaid
flowchart TD
    tick@{ shape: circle, label: "tick" } --> latched{"tigers latched?"}
    latched -- yes --> shake@{ shape: rect, label: "shake-off roll per latched tiger<br/>(evaluated in the tiger update)" }
    latched -- no --> target
    shake --> target@{ shape: rect, label: "steer toward nearest free tiger<br/>(turn-rate limited)" }
    target --> ready{"bite cooldown ready<br/>and tiger in frontal cone?"}
    ready -- yes --> bite@{ shape: rect, label: "bite roll → damage = force × lethality" }
    ready -- no --> move@{ shape: rect, label: "advance (speed reduced by carried tiger mass)" }
    bite --> move
    move --> done@{ shape: dbl-circ, label: "end tick" }
```

## 5. Delivery pipeline

```mermaid
flowchart LR
    issue@{ shape: doc, label: "Issue" } --> branch@{ shape: rect, label: "branch<br/>type/N-slug" }
    branch --> pr@{ shape: rect, label: "PR (template)" }
    pr --> ci{"CI<br/>typecheck · lint · format · test · build"}
    pr -.->|"src/sim, src/ui, vite.*, bench"| perf{"perf gate<br/>base vs head engine · page JS budgets"}
    pr --> preview@{ shape: rect, label: "Pages preview deploy" }
    ci -- green --> merge@{ shape: rect, label: "squash merge → main" }
    perf -- pass --> merge
    merge p1@--> prod@{ shape: rect, label: "Pages production deploy" }
    merge --> rp@{ shape: rect, label: "release-please PR" }
    rp --> tag@{ shape: flag, label: "tag + GitHub Release + CHANGELOG" }
    p1@{ animate: true }
```

The perf gate (#241, `.github/workflows/perf.yml`) runs only on pull requests that touch the engine, the UI, the Vite config or `bench/`. It bundles the base commit's and the head's free engine with the same harness (`bench/harness.mjs`), runs a reduced fixed matrix on both alternately in one job, and fails when a scenario is more than 25% slower or a page's startup JavaScript is over its budget in `bench/budgets.json`; an intended slowdown passes by raising that budget in the same pull request. `npm run bench` runs the full matrix locally. The matrix and the timing loop are in `bench/matrix.mjs`, which has no Node built-ins, so the hidden `/bench/` page (#191) runs the same code on real devices. See [PERFORMANCE.md](docs/PERFORMANCE.md#standing-performance-checks-241).

The release check (#241, `.github/workflows/release-perf.yml`) is run by hand on the release-please branch before the release pull request is merged (that pull request is opened with `GITHUB_TOKEN`, so no `pull_request` workflow starts for it on its own). It runs the full matrix, the page budgets and Chromium checks against `vite preview` (`bench/browser.mjs`, Playwright installed outside the project), and its job summary carries the version's History rows for [PERFORMANCE.md](docs/PERFORMANCE.md#release-check).

## 6. Security

- Static site; no secrets in the pages. The only cookies of its own are the studio chat sign-in cookies, and the only third-party requests are the studio's chat connections ([ADR-0009](docs/adr/0009-stateless-chat-functions.md)); the privacy pages list both and `tests/privacy-disclosure.test.ts` compares them with the code (#414). `localStorage` holds the tour-seen flag and the cup checkpoints (language comes from the URL); the version check fetches the same-origin `/version.json`.
- CSP in `public/_headers`: `default-src 'self'`; `script-src 'self'` plus the SHA-256 of one inline script, the lobby's link forwarder ([SHARING.md](docs/SHARING.md#link-routing)), and no other inline script; `worker-src 'self'`; `frame-ancestors 'none'`; Trusted Types with the single `sim-worker` policy. HTML responses carry `Cache-Control: no-cache, no-transform` so Cloudflare Bot Fight Mode does not inject an inline script (this also disables Cloudflare's compression of HTML; see [DEPLOYMENT.md](docs/DEPLOYMENT.md)).
- The reset page `/reset/run/` uses `Clear-Site-Data: "cache", "storage"` (only after the confirmation, #333) but never `"cookies"`, which would clear cookies for every `*.vinylims.com` site ([VERSIONING.md](docs/VERSIONING.md)).
- Result links (`/r/?r=`) are untrusted too: length cap 4096, base64url alphabet, `JSON.parse`, then a strict summary validator (integer counts, `h + p + d === n`, finite values in range). The Pages Function on `/r/*` uses the same validator, sets the page's security headers itself and stores and logs nothing ([ADR-0006](docs/adr/0006-pages-function-share-previews.md)).
- URL fragment input is untrusted → `JSON.parse` only, schema check, numeric clamping, unknown keys dropped (`src/sim/config.ts`).
- Resource limits (max agents, runs, time) are clamped to prevent a shared link from freezing a browser.
