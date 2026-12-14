# Contributing

## Workflow (GitHub Flow, issue-driven)

1. Open or pick an issue. Every change is tracked by an issue.
2. Branch from `main`: `<type>/<issue-number>-<slug>` (e.g. `feat/3-sim-engine`), with the same `<type>` as the PR title. Changes that need no issue (a docs-only fix, the patch notes entry before a release) use `<type>/<slug>` (e.g. `docs/patch-notes-0.2.14`) and say why in the PR description.
3. Commit using [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `test:`, `refactor:`). Breaking changes use `!` or a `BREAKING CHANGE:` footer.
4. Open a PR against `main` using the PR template and reference the issue (`Closes #N`).
5. CI must be green. PRs are **squash-merged**; the PR title becomes the commit subject, so it must be a valid conventional commit.
6. [release-please](https://github.com/googleapis/release-please) opens a release PR from the commit history; merging it tags a release and updates `CHANGELOG.md`.

## Release cadence

Every work cycle includes a release:

1. After each merged `feat` or `fix` PR (or a small batch merged together), check the open release-please PR.
2. Make sure `main` has the patch notes entry for the version it proposes (see below); add it in a small PR first if it is missing, so the release PR picks it up.
3. Validate it: the diff touches only `package.json`, `package-lock.json`, `.release-please-manifest.json` and `CHANGELOG.md`; run `npm run check` and `npm run build` on its head and confirm `dist/version.json` shows the new version. Its own CI does not run, because release-please creates it with `GITHUB_TOKEN`.
4. Run the release check on its branch and wait for it to pass: `gh workflow run release-perf.yml --ref release-please--branches--main--components--trex-vs-tiger-sim` (or Actions → Release perf → Run workflow on that branch). It measures the full benchmark matrix, page JavaScript and the Chromium checks, and its job summary ends with the two History rows for the version ([PERFORMANCE.md](docs/PERFORMANCE.md#release-check)). Paste the rows into the History tables of `docs/PERFORMANCE.md` and commit them, with `baseline-v<version>.json` from the run's artifact as `bench/baseline-v<version>.json`, in a small `docs(perf)` PR (before or after the merge). Open an issue for anything the check finds; only a page over its JavaScript budget fails it. Under the [response rules](docs/PERFORMANCE.md#response-rules-phase-6), a preset whose Simple batch takes more than 10 s on the reference machine also gets fewer runs or an optimisation before the release.
5. Squash-merge it. release-please then creates the tag (`trex-vs-tiger-sim-vX.Y.Z`) and the GitHub Release, and the IndexNow job submits the sitemap once production serves the new version.
6. Confirm the GitHub Release exists and that `https://trex-vs-tiger.vinylims.com/version.json` reports the new version; the site's version badge then offers the update to open tabs.

**Every release adds a patch notes entry.** The [patch notes page](https://trex-vs-tiger.vinylims.com/patch-notes/) (`/patch-notes/`, `/en/patch-notes/`) is generated from `PATCH_NOTES` in `src/content/patch-notes.ts`: one entry per version, newest first, with the version, the `CHANGELOG.md` date, a catchy ko and en title, 2–6 bullets in the categories new, improved, fixed, security, accessibility and known issues (plain words, no emoji since #350), and the PR and issue numbers. Write it for visitors, playful but true: describe only what the release shipped, write Korean and English separately (not word for word) and follow the [content framing rules](#content-framing-rules). An entry for the next version can be written ahead; it stays hidden until `package.json` reaches that version, so it lands with the release. Also bump the "last updated" `<time>` in `patch-notes/index.html` and `en/patch-notes/index.html`. `tests/patch-notes.test.ts` fails, with instructions, when a version in `.release-please-manifest.json` or `CHANGELOG.md` has no entry, so the release PR's `npm run check` (step 3) catches a missing one.

While the version is below 1.0.0, every routine release bumps the **patch** version (`feat` and `fix` alike, `bump-patch-for-minor-pre-major`), and a breaking change (`feat!`) bumps the minor version (`bump-minor-pre-major`). A minor release for a large planned batch (an epic such as v0.2.0) is requested explicitly with a `Release-As: 0.X.0` footer in the commit that completes it.

## Local development

```bash
npm ci
npm run dev       # Vite dev server
npm run check     # typecheck + lint + format check + unit tests
npm run build     # production build into dist/
npm run test:coverage  # unit tests with a v8 coverage report in coverage/
npm run bench     # engine benchmark over the fixed matrix (about 1 min)
npm run bench:size  # startup JS per page against bench/budgets.json (after a build)
```

`npm run test:coverage` prints a text summary and writes an HTML report (`coverage/index.html`) and `coverage/lcov.info`. It covers `src/**/*.ts` and has no thresholds; the baseline is recorded in `IMPLEMENTATION_AUDIT.md`. It is not part of `npm run check` or CI because instrumentation makes the suite several times slower.

Node version: see `.node-version`.

## Rules

- Logic changes require unit tests (`tests/`).
- Declarative config (JSON, YAML, `_headers`, `_routes.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`) carries no comments; document it in `docs/CONFIGURATION.md`. The only exception is the `# vX.Y.Z` after a SHA-pinned action, which Dependabot maintains. Build code such as the Vite plugins (`vite.pages.ts`, `vite.seo.ts`) is code and is documented in place, like `src/`.
- Model or parameter changes must cite sources in `docs/MODEL.md`.
- Keep diffs minimal; no drive-by refactors.
- This is a public repository: keep screenshots, recordings, logs and scratch files outside the working tree, stage files by path (never `git add -A` / `git add .`), and check `git status --short` before each commit. Images live only in `public/` and `docs/audit/evidence/<date>/`; `tests/repo-hygiene.test.ts` checks it, and `.gitignore` ignores images, videos and archives at the repository root.
- A pull request touching `src/sim/**`, `src/ui/**`, `vite.*` or `bench/**` also runs the `perf` job: it fails when the engine is more than 25% slower than the base on any benchmark scenario or a page's startup JavaScript is over budget. An intended slowdown raises the affected budgets in `bench/budgets.json` in the same PR and says why in `docs/PERFORMANCE.md` ([how](docs/PERFORMANCE.md#updating-budgets)).
- Documentation (`ARCHITECTURE.md`, `ROADMAP.md`, `IMPLEMENTATION_AUDIT.md`) is updated in the same PR as the code.

## Content framing rules

The site is an educational Monte Carlo model and is being prepared for Google AdSense ([docs/ADSENSE.md](docs/ADSENSE.md)). Every PR that changes text, visuals or the animal roster follows these rules; the reasoning and sources are in [docs/research/ADSENSE.md §3.3](docs/research/ADSENSE.md#33-content-framing-rules-apply-now-also-guide-the-animation-and-new-animal-work).

Do:

- Present the method as the subject and the matchup as a toy scenario: Monte Carlo sampling, confidence intervals, sensitivity analysis, numbers effects and parameter uncertainty.
- Keep the educational disclaimer, including that the site does not promote or endorse real animal fighting.
- Use neutral, technical words: 전투 불능 / incapacitated, 이탈 / fled, 교전 / engagement, 물기 판정 / bite check.
- Draw agents as abstract glyphs (dots, triangles, diamonds, rings, arrows, lines, squares), or, on the free replay stage, as their species character icon inside a side-coloured rim (owner decision 2026-12-14, #323, [docs/REPLAY.md §14](docs/REPLAY.md#14-free-matchups)). Mark incapacitated agents with a grey cross or a fade. Health is shown only by the rim's lit segments, the icon's fade and a small tremble: never by wounds, bandages, blood or damaged variants of an icon.
- Species character icons appear in the UI chrome (species guide, Simple picker and matchup header, verdict header, replay legend) and on the free replay stage, and follow [docs/ICONS.md](docs/ICONS.md): friendly faces, no teeth, claws, attack poses, blood or weapons.
- The two side illustrations in `src/assets/art/` (owner decision, #301) may appear only in the lobby hero and the brand assets ([docs/BRANDING.md](docs/BRANDING.md)). They show one calm animal each, in side profile, mouth closed: no teeth, claws, attack or crouching poses, blood or wounds. The two sides are set apart by the word 대 / vs, never a "VS" badge, lightning or a slanted split. A new or changed illustration needs the owner's approval and the same rules.

Do not:

- Draw animal or character shapes, silhouettes, faces, blood, wounds, splatter or corpses, in the replay, charts, result cards or tutorial art (the two approved side illustrations above, in the lobby hero and brand assets, and the species icons on the free replay stage are the only exceptions). Blood, wounds, splatter and corpses are banned everywhere. Hit effects are not red.
- Model domestic animals or pets (dogs, cats, roosters, horses), living humans (_Homo sapiens_), real named individuals or specific zoo animals. The extinct hominin _Homo erectus_ is the one exception: it is modelled unclothed, without tools, weapons, fire or trained skill, and every place that shows it carries the physical-capability thought-experiment note ([docs/SPECIES.md §9](docs/SPECIES.md#9-content-rules)).
- Use words such as 학살, 도륙, 피, 잔혹, massacre, gore or "kill count" in UI, titles, alt text or share text.
- Link to or embed real animal-fight media, or promote products made from endangered species.
