# Roadmap

Tracking: GitHub issues. Epic for the MVP: #1.

## v0.1.0 — MVP (released 2026-10-19)

| Item                                                     | Issue | Status |
| -------------------------------------------------------- | ----- | ------ |
| Scaffold, CI, release-please, baseline docs              | #2    | Done   |
| Monte Carlo agent-based engine + MODEL.md                | #3    | Done   |
| Configurable UI, URL sharing, ko/en i18n, charts, replay | #4    | Done   |
| Cloudflare Pages config + DEPLOYMENT.md                  | #5    | Done   |
| Connect Pages Git integration + custom domain (owner)    | #6    | Done   |

## v0.2.0 — content, tutorial, versioning, species, replay, ad readiness (released 2026-10-20)

Epic: #20.

| Item                                                                  | Issue    | Status     |
| --------------------------------------------------------------------- | -------- | ---------- |
| Static guide, model, parameters, about, privacy pages (ko/en)         | #21      | Done (#37) |
| Interactive guided tour                                               | #22      | Done (#38) |
| Release version badge, update detection, cache/storage reset          | #23      | Done (#39) |
| Research records (UX, performance, SEO/GEO, AdSense, species, replay) | #35 (PR) | Done       |
| Brand: title, OG cards, icons                                         | #29      | Done       |
| Pretendard as the single typeface                                     | #31      | Done       |
| Footer, license page, auto-generated sitemap                          | #28      | Done (#43) |
| SEO, AIEO and GEO setup                                               | #30      | Done (#43) |
| UI/UX and performance refactor                                        | #24      | Done (#52) |
| Multi-species roster                                                  | #25      | Done (#45) |
| Replay animation v2 (abstract glyphs, event log)                      | #26      | Done (#44) |
| AdSense readiness plan and content framing rules                      | #27      | Done (#36) |
| Header logo restored to the original icon                             | —        | Done (#41) |

## v0.2.x — patch and feature releases after v0.2.0 (0.2.1–0.2.12 released 2026-10-20, 0.2.13–0.2.14 released 2026-10-23, 0.2.15–0.2.16 released 2026-10-26)

| Item                                                                     | Issue | Status                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX and performance pass, mobile fixes                                    | #24   | Done (#52, v0.2.1)                                                                                                                                                                                                                    |
| Homo erectus and woolly mammoth                                          | #47   | Done (#54, v0.2.2)                                                                                                                                                                                                                    |
| Config export/import, result share links, result card, `/r/` pages       | #51   | Done (#56, v0.2.3)                                                                                                                                                                                                                    |
| Any species on either side (role-free matchups)                          | #50   | Done: design and ADR-0007 (#74), trait presets (#75), free config (#77), free engine (#83), UI (#90, v0.2.9), pack buff (#100, v0.2.12), share links (#104, v0.2.13), replay (#110, v0.2.15)                                          |
| Code audit 2026-10-20: security, accessibility, docs, tests, performance | #82   | In progress (epic open for the #57 owner action): steps 1–6 merged (#85, #88, #91, #92, #95, #99, #102, #106, #109, #112, #114)                                                                                                       |
| Herd group defense for social herbivores                                 | #72   | Done in review (free model 5): elephant, buffalo, mammoth (inferred); rescue and numbers-based morale, no H1 (owner decision 2026-11-20); new preset `buffalo-herd-pride`. [docs/design/HERD-DEFENSE.md](docs/design/HERD-DEFENSE.md) |
| Rout (flee) rate in the results                                          | #42   | Done in review                                                                                                                                                                                                                        |
| Patch notes board (`/patch-notes/`), one playful entry per release       | —     | Done (#98, v0.2.11)                                                                                                                                                                                                                   |

## v1.0.0 — streamer-first renewal (accepted 2026-10-26)

Design for owner review: [docs/design/RENEWAL-1.0.md](docs/design/RENEWAL-1.0.md). It covers the play/learn split, Simple and Advanced modes, the streamer session loop with live variable cards, the new-animal batches, ads readiness and the milestones M1–M8. Live chat is tracked separately in #118 and does not gate 1.0. The owner answered the blocking decisions on 2026-10-26 (§12 decision record); milestone issues track the work.

### M2 — play/learn split, Simple mode, usability (epic #125)

| Item                                                    | Issue     | Status                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lobby `/` and the app at `/play/`, old links forwarded  | #142      | Done (#143, v0.2.18)                                                                                                                                                                                                                                                                                                                           |
| Simple mode with an Advanced switch                     | #146      | Done (#151, v0.2.19)                                                                                                                                                                                                                                                                                                                           |
| Simple links reopen in Simple                           | #154      | Done (#155, v0.2.20)                                                                                                                                                                                                                                                                                                                           |
| Simple tour and the Advanced settings manual            | #158      | Done (#159, v0.2.21)                                                                                                                                                                                                                                                                                                                           |
| `/learn/` hub, Play/Learn nav groups, `/species/` guide | #162      | Done (#163, v0.2.22)                                                                                                                                                                                                                                                                                                                           |
| P8 calibration report and model-page section            | #166      | Done in review: [docs/research/CALIBRATION.md](docs/research/CALIBRATION.md); awaits the owner's sign-off                                                                                                                                                                                                                                      |
| P8 free model on the parameters page                    | #170      | Done in review: `/parameters/#free-model` (ko, en)                                                                                                                                                                                                                                                                                             |
| R1 "provisional model" banner decision                  | #166      | Recommendation: keep until the sign-off, #170 and #169 are done (CALIBRATION.md §10); owner decides                                                                                                                                                                                                                                            |
| Usability test (5–8 people, 18–35) and anonymous survey | #166      | Kit ready in [docs/research/USABILITY.md](docs/research/USABILITY.md); the owner runs it, results not in yet                                                                                                                                                                                                                                   |
| Free-model calibration follow-ups                       | #167–#169 | #169 done in review with #197 (model 2: deterministic math; per-species flight traits in the opt-in `realistic` flight mode, `allIn` "Fight to the end" the default by owner decision 2026-11-16); #167 done in review with #72 (free model 5: hominin hit morale scaled once, morale re-sourced; owner decision 2026-11-20); #168 done (#263) |
| Battle ends only when a side is out (model 3)           | #230      | Done in review: free `mv` 3 and classic model 3; routed animals stay in the battle until they escape (fleeing unchanged; owner decision 2026-11-18), time limit is a 3,600 s cap reported as a draw; end reason shown everywhere. Follow-up: stalemate dance #237                                                                              |
| Species character icons (UI chrome only)                | #172      | Done in review: 16 sticker-head icons ([docs/ICONS.md](docs/ICONS.md)) on the species guide, Simple picker and matchup header, verdict header and replay legend; replay canvas, OG cards and brand stay abstract (owner decision 2026-11-20)                                                                                                   |
| Free stalemates: retreat step (free model 4)            | #237      | Done in review: a latcher closes the step of a retreating target; free time limits 11 → 1 in 594,300 runs; classic keeps its stalemates as draws (owner decision 2026-11-18)                                                                                                                                                                   |
| Hominin hit morale and herd defence (free model 5)      | #167, #72 | Done in review: free _H. erectus_ `intimidation` 1 with re-sourced morale (wins 8.8 % v one wolf); herd defence for elephant, buffalo, mammoth; models 1–4 unchanged ([CALIBRATION.md §22](docs/research/CALIBRATION.md#22-hominin-hit-morale-herd-defence-and-free-model-5-167-72))                                                           |

### M3 — live variable cards (epic #126)

| Item                                                    | Issue | Status                                                                                                 |
| ------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| Variable-card catalogue versioned by `mv`               | #173  | Done (#192)                                                                                            |
| Tick-indexed intervention hook                          | #174  | Done in review                                                                                         |
| Priority scheduler over warm workers                    | #175  | Done (#201)                                                                                            |
| Battle events derived from frames                       | #176  | Done in review                                                                                         |
| Seamless trace swap at the playhead                     | #177  | Done in review                                                                                         |
| Replay with interventions and a warm live worker        | #178  | Done in review                                                                                         |
| Branch hook and live-chance job                         | #179  | Done in review                                                                                         |
| Same link, same battle in every JS engine (model 2)     | #197  | Done in review: deterministic math under free `mv` 2 and classic model 2, Bun cross-engine check in CI |
| `live` log in v3 config and free result link v3         | #180  | Done in review                                                                                         |
| Re-simulation gate, card-pause budget, pre-battle cards | #181  | Done in review                                                                                         |
| What-if shift display                                   | #182  | Done in review                                                                                         |
| Live battle mode                                        | #183  | Done in review (with the live win-chance bar, #222)                                                    |

### M4 core — streamer mode (epic #127)

On hold since 2026-12-15 (#391): the streamer pages are left out of the production build and served only on preview deployments until the OBS test of #311 passes. #315 waits on its branch (PR #392, not merged); #316, #317 and site links wait as well.

| Item                                         | Issue | Status                                                                                                                     |
| -------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------- |
| Capture routes B, C and A spike              | #311  | Open: headless part done in [docs/research/STREAM_SPIKE.md](docs/research/STREAM_SPIKE.md); OBS checks need the owner's PC |
| Typed, versioned channel protocol            | #312  | Done: `src/stream/protocol.ts`                                                                                             |
| `/overlay/` broadcast view                   | #313  | Done: [docs/CUP.md §17](docs/CUP.md#17-streamer-mode)                                                                      |
| `/studio/` control page                      | #314  | Done in review: cup setup and resume, overlay popup, commands, session log in `trexsim.stream`                             |
| Session-start check                          | #315  | On hold: PR #392, not merged                                                                                               |
| Hotkeys with an on-screen legend             | #316  | Not started                                                                                                                |
| STREAMING.md rewrite and `/stream/` kit page | #317  | Not started                                                                                                                |

### M5 — Animal Cup (epic #128)

| Item                                                                 | Issue | Status                                                                                                                                                              |
| -------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pure cup model (seeds, deciders, tiebreak, opinion picks)            | #266  | Done in review: `src/sim/cup/`, [docs/CUP.md](docs/CUP.md); decisions where the design is silent are in IMPLEMENTATION_AUDIT (2026-11-30) for the owner             |
| Cup runner with beats and next-match precompute                      | #275  | Done in review: `/play/#cup=play`, `src/ui/cup/`, [docs/CUP.md §12](docs/CUP.md#12-cup-runner-on-play); dry run in §12.5                                            |
| Curated Standard 16 and Quick 8 brackets, with an all-pairs test     | #272  | Done in review: `src/sim/cup/curated.ts`, [docs/CUP.md §11](docs/CUP.md#11-curated-brackets); order and overrides in IMPLEMENTATION_AUDIT for the owner             |
| Length presets 짧게 / 기본 / 길게 with estimates                     | #276  | Done in review: estimates from measured battles, [docs/CUP.md §13](docs/CUP.md#13-length-presets)                                                                   |
| Full cup link and bracket result card                                | #277  | Done in review: `#cup=` and `/r/?c=`, rules version `cv`, [docs/SHARING.md](docs/SHARING.md#cup-links), [docs/CUP.md §14](docs/CUP.md#14-cup-link-and-bracket-card) |
| Late-joiner strip, recap card, UPSET / COMEBACK / CARD SWING banners | #278  | Done in review: triggers from reproducible data, [docs/CUP.md §15](docs/CUP.md#15-banners-late-joiner-strip-and-recap-card)                                         |
| Bracket checkpoint and resume                                        | #279  | Done in review: `trexsim.cup` in localStorage, [docs/CUP.md §16](docs/CUP.md#16-checkpoint-and-resume)                                                              |

### M6 — animals batch A

| Item                                                                           | Issue | Status                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Polar bear (first free-only species, preset #17)                               | #184  | Done in review: source sheet, plumbing, preset and calibration ([CALIBRATION.md §13](docs/research/CALIBRATION.md#13-polar-bear-184))                                                                                                                                                                           |
| Hippopotamus (new source sheet, preset #16)                                    | #186  | Done in review: source sheet (top speed and bite U → S), plumbing, preset and calibration ([CALIBRATION.md §14](docs/research/CALIBRATION.md#14-hippopotamus-186)); flight re-checked with #169; bite source re-checked, range kept (#210)                                                                      |
| Raptor pack, _Utahraptor_ default (first free-only social species, preset #18) | #188  | Done in review: source sheet (bite D from _Deinonychus_, pack buff S between none and the lion), plumbing, preset (passes the rout check) and calibration ([CALIBRATION.md §15](docs/research/CALIBRATION.md#15-raptor-pack-188)); flight re-checked with #169; _Velociraptor_ and _Deinonychus_ variants later |
| White rhinoceros (new source sheet, presets #14 and #15)                       | #187  | Done in review: source sheet (top speed U → S, horn force S), plumbing, presets and calibration ([CALIBRATION.md §16](docs/research/CALIBRATION.md#16-white-rhinoceros-187)); flight re-checked with #169                                                                                                       |
| _Spinosaurus_, land duel (data table §5.8 completed, preset #12)               | #185  | Done in review: source sheet (mass and bite L, posture and speed S over the contested range), "semi-aquatic; land duel" label, plumbing, preset and calibration ([CALIBRATION.md §17](docs/research/CALIBRATION.md#17-spinosaurus-185)); flight re-checked with #169                                            |
| _Triceratops_ (batch A′, new source sheet, preset #13)                         | #189  | Done in review: source sheet (mass L, speed and horn force S, treated as solitary), plumbing, preset (close, documented) and calibration ([CALIBRATION.md §18](docs/research/CALIBRATION.md#18-triceratops-189)); flight re-checked with #169                                                                   |
| Demand scripts (API-based pulls) and the first demand table                    | #190  | Done: `scripts/demand/`, [docs/research/DEMAND.md](docs/research/DEMAND.md); YouTube published as tiers only (#207); rerun every quarter                                                                                                                                                                        |

### Standing performance checks (#241)

| Phase                                                                                  | Issue | Status                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Bench script: `npm run bench`, fixed matrix `bench/scenarios.json`, first baseline  | #241  | Done in review: [PERFORMANCE.md](docs/PERFORMANCE.md#standing-performance-checks-241), `bench/baseline-v0.2.27.json`                                                                                         |
| 2. Budgets: per-scenario ceilings (baseline × 1.3), per-page JS (gzip + 10%)           | #241  | Done in review: `bench/budgets.json`, `npm run bench:size`                                                                                                                                                   |
| 3. PR gate: `perf` job, base vs head alternating, fails at > 25% slower or over budget | #241  | Done in review: `.github/workflows/perf.yml`                                                                                                                                                                 |
| 4. Release check: full matrix and Chromium checks before each release, History row     | #241  | Done in review: `.github/workflows/release-perf.yml` (`workflow_dispatch` on the release-please branch), `bench/browser.mjs`, History rows from 0.2.28 ([PERFORMANCE.md](docs/PERFORMANCE.md#release-check)) |
| 5. Real devices: `/bench/` page on the owner's PC and a mid-range phone                | #191  | Done in review: `/bench/` ([PERFORMANCE.md](docs/PERFORMANCE.md#live-benchmark-191)), container baseline row; owner rows pending                                                                             |
| 6. Response rules: no silent budget bumps; a Simple batch over 10 s gets fewer runs    | #241  | In force since #251: [PERFORMANCE.md](docs/PERFORMANCE.md#response-rules-phase-6); first application found `trex-erectus-100` at 10.7 s                                                                      |

### Streamer chat (epic #397)

Owner decision 2026-12-16: chat from Chzzk, YouTube Live and SOOP, including a multistream session counted as one, with no always-on server ([ADR-0009](docs/adr/0009-stateless-chat-functions.md)). Ships to preview deployments with the rest of streamer mode.

| Item                                                      | Issue | Status      |
| --------------------------------------------------------- | ----- | ----------- |
| ADR-0009 and docs                                         | #398  | In review   |
| Chat core and multistream tally                           | #399  | Not started |
| YouTube Live adapter                                      | #400  | Not started |
| Chzzk Functions and Socket.IO client                      | #401  | Not started |
| SOOP token Function and Chat SDK                          | #402  | Not started |
| Studio chat panel, counts on the overlay                  | #403  | Not started |
| Owner setup guide (developer apps, environment variables) | #404  | Not started |

## Later (candidates, not committed)

- Sharing P2 (#51): per-bucket pre-generated OG images (species pair × outcome tier; needs a build-time PNG rasterizer, an owner decision on a dev dependency), QR codes, Kakao SDK, compressed links, challenge links

- Terrain / obstacles (currently pure open field)
- Species calibration follow-ups (buffalo vs hyenas, first-heavy-death metric M3)
- Phase-2 species (Giganotosaurus, Allosaurus, dromaeosaurids, African wild dog), see docs/research/SPECIES.md; the polar bear moved to M6 (#184)
- Sobol-index sensitivity analysis (currently Spearman rank correlation)
- Export results as CSV/JSON
- WebAssembly engine if profiling shows JS is the bottleneck for >10k agents
- Playwright end-to-end smoke test in CI
