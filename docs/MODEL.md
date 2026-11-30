# Simulation Model

> **한국어 요약**
>
> - 이 문서는 `src/sim/`의 시뮬레이션 엔진이 **실제로 하는 일**을 그대로 설명합니다. 이 모델은 교육용 장난감 모델입니다. 티라노사우루스와 호랑이는 같은 시대에 살지 않았고, 상호작용 규칙은 모두 가정입니다.
> - 엔진은 대형 동물(`heavy.*`)과 무리 동물(`pack.*`) 두 역할로 여러 종을 다룹니다(§2.7). 아래 설명과 표는 기본 종인 티라노사우루스와 호랑이 기준이고, 다른 종의 값과 근거는 SPECIES.md에 있습니다.
> - 몬테카를로 설계는 두 층의 불확실성을 씁니다. 실행(run)마다 각 파라미터를 삼각분포 `(min, mode, max)`에서 LHS 또는 단순 무작위로 뽑고, 개체마다 `N(1, CV)`(구간 `[0.5, 1.5]`로 절단) 배율을 곱합니다.
> - 체력(HP)은 두 종 모두 체중 1 kg당 1 HP입니다. T-Rex 한 번의 물기 피해는 `교합력(kN) × 치명도(HP/kN) × U(0.7, 1.3)`입니다. 호랑이는 T-Rex에 매달린(latched) 동안 초당 `dps`의 피해를 주고, 누적 상처에 비례해 T-Rex가 출혈합니다.
> - 기본 가정(T-Rex 10 vs 호랑이 100, 사기 ON)에서는 T-Rex가 사실상 100% 이깁니다(전투 시간 중앙값 약 26초). 호랑이 약 14마리가 죽고 약 86마리가 도주합니다. 사기를 끄면(죽을 때까지 싸움) 전투가 140–330초로 길어지지만 T-Rex 승률은 여전히 약 99–100%입니다.
> - 호랑이가 이기려면 사기를 끈 상태에서 dps를 기본값의 수 배로 올리거나, 출혈 계수를 크게 하거나, T-Rex 한 마리당 호랑이 수를 30마리 이상으로 늘려야 합니다. 이 결과는 **불확실한 가정에 대한 민감도**를 보여 줍니다. 가정을 바꾸면 결과도 바뀌니 UI에서 직접 범위를 바꿔 보세요.

Source of truth: `src/sim/engine.ts`, `params.ts`, `species.ts`, `config.ts`, `sampling.ts`, `distributions.ts`, `montecarlo.ts`, `stats.ts` and `rng.ts`. If this document and the code disagree, the code wins. Please open an issue in that case.

This document describes the classic engine. The free model, which Simple mode runs (`src/sim/free/`), is specified in [design/FREE-MATCHUPS.md](design/FREE-MATCHUPS.md) with its traits in [SPECIES.md §11](SPECIES.md#11-free-model-traits-50). How it compares with the classic engine, and what still looks miscalibrated, is in the calibration report [research/CALIBRATION.md](research/CALIBRATION.md); the model page summarises it under `#free-model`.

## Contents

1. [Purpose and disclaimer](#1-purpose-and-disclaimer)
2. [Monte Carlo design](#2-monte-carlo-design)
3. [Battle model](#3-battle-model)
4. [Constants](#4-constants)
5. [Parameters](#5-parameters)
6. [Preliminary results](#6-preliminary-results)
7. [What would make the tigers win?](#7-what-would-make-the-tigers-win)
8. [Limitations and future work](#8-limitations-and-future-work)
9. [References](#9-references)

## 1. Purpose and disclaimer

The simulator asks a playground question: _N_ _Tyrannosaurus rex_ against _M_ tigers on an open field, who wins? It answers with a Monte Carlo, agent-based model. The goal is to make every assumption explicit and show **how the outcome depends on uncertain inputs**. It is not a prediction.

- _T. rex_ (Late Cretaceous, about 68–66 Ma) and tigers (Pleistocene to present) **never coexisted**. No fight between them has ever happened.
- Every interaction rule is an assumption: latching, shake-off, bleeding, morale and group tactics. Section 5 marks each parameter as sourced or **[speculative]**.
- Tigers are solitary ambush predators. **Coordinated attacks by many adult tigers are not documented**, so both tiger tactics in the model (`flank`, `direct`) are hypothetical.
- Match-ups with _Homo erectus_, an extinct human species, are a **thought experiment on physical capability**: unclothed, no tools, weapons, fire or trained skill. They do not depict or endorse real violence; no modern humans are modelled.
- Treat the win probabilities as statements about the model under its assumptions. Changing the assumptions changes the answer, and the UI exists to explore exactly that.

## 2. Monte Carlo design

```mermaid
---
title: Monte Carlo pipeline
config:
  flowchart:
    curve: basis
---
flowchart LR
    cfg@{ shape: doc, label: "ScenarioConfig<br/>(sanitized, clamped)" } --> design@{ shape: rect, label: "buildDesign<br/>LHS or random<br/>seed = deriveSeed(S, 0, 1)" }
    design --> row@{ shape: rect, label: "row i<br/>22 run-level values" }
    row --> battle@{ shape: rect, label: "simulateBattle(i)<br/>seed = deriveSeed(S, i, 2)<br/>individual variation per animal" }
    battle e1@--> sums@{ shape: docs, label: "RunSummary × runs" }
    sums --> agg@{ shape: rect, label: "aggregate<br/>Wilson CI · quantiles · histograms<br/>Spearman ρ · representative run" }
    agg --> replay@{ shape: rect, label: "replay run k<br/>(trace = true, same seed)" }
    e1@{ animate: true }
```

### 2.1 Two-level uncertainty

**Level 1, run-level (epistemic).** We do not know the true value of, for example, _T. rex_ bite force. Each of the 22 parameters therefore has a triangular distribution `(min, mode, max)`, and each run draws one value per parameter. `buildDesign` produces a `runs × 22` matrix:

- **`lhs` (default): Latin Hypercube Sampling.** For each parameter column, the strata `0 … runs−1` are shuffled with Fisher–Yates. Run `i` then gets `u = (perm[i] + U(0,1)) / runs`. Columns are permuted independently, so there is no correlation control between parameters.
- **`random`:** `u = U(0,1)` independently for every cell.
- In both cases `u` is mapped through the triangular inverse CDF, with `a = min`, `c = mode`, `b = max`:
  - `x = a + √(u·(b−a)·(c−a))` if `u < (c−a)/(b−a)`
  - `x = b − √((1−u)·(b−a)·(b−c))` otherwise
  - If `max ≤ min`, the value is `min`.

**Level 2, individual (aleatory).** Animals differ. For every parameter flagged `individual` (see §5), each animal gets its own multiplier, drawn independently per parameter and per animal at spawn:

```text
f ~ N(1, CV), resampled until 0.5 ≤ f ≤ 1.5 (at most 16 tries, else f = 1)
value = clamp(runValue × f, bounds)
```

- `CV` is `individualCV` (default 0.08, allowed range 0–0.3). With `CV = 0`, every animal uses the run value exactly.
- Three parameters are **run-level only** (`individual = false`): `heavy.biteLethality`, `heavy.bodyRadius` and `pack.bleed`. All animals in a run share them.
- For tigers, `cruiseSpeed` is additionally capped at the same tiger's `sprintSpeed`.

### 2.2 Random numbers and determinism

- **PRNG:** `sfc32`, seeded by chaining `splitmix32` four times, followed by 12 warm-up draws. Normal deviates come from Box–Muller, with the spare value cached.
- **Seed derivation:** `deriveSeed(master, stream, salt) = splitmix32(splitmix32(master ⊕ imul(salt + 1, 0x85ebca6b)) ⊕ stream)`.
  - Design matrix: `deriveSeed(seed, 0, 1)`.
  - Battle `i`: `deriveSeed(seed, i, 2)`. All in-battle randomness comes from this stream: spawn positions, individual factors, initial timers, flank side, latch and shake-off rolls, bite hits and damage.
  - The other salts belong to the free model: 3 and 4 to its two sides, 5 is reserved for randomized card effects, and 6 and up to live-chance branches (§3.9). Card draws fold their inputs through `deriveSeed` separately (§3.9).
- **Consequences:**
  - A run's result depends only on `(config, i)`. Splitting runs across any number of Web Workers gives identical results.
  - **Model version 2 and later (#197): bit-identical in every JavaScript engine.** A classic config carries a model version `mv` like a free one ([SHARING.md](SHARING.md#model-version-mv)); new links name version 2. Version 2 computes every `sin`, `cos`, `atan2`, `log` and `exp` with its own deterministic implementations (`src/sim/detmath.ts`): fdlibm's algorithms, built only from `+ − × ÷`, `Math.sqrt`, `Math.floor` and exact reads of IEEE 754 bit patterns, all of which ECMAScript specifies exactly. `Rng.normal()` uses them too, and the free engine's `focusTarget` uses `Math.sqrt` instead of `Math.hypot`. They agree with V8's `Math` within 1 unit in the last place. `tests/fixtures/mv2-golden.json` is checked under V8 (`tests/mv2-golden.test.ts`) and under JavaScriptCore (`npm run test:jsc`, Bun, also in CI), and both match bit for bit. The cost: 4–7 % more time per agent-step in the free engine (morale off) and 9–12 % in the classic one ([PERFORMANCE.md](PERFORMANCE.md#deterministic-math-197)). Real browsers (Safari, Chrome) were not run; their engines are the ones checked, and nothing in version 2 depends on the platform math library any more.
  - **Model version 1 (every link made before #197): bit-identical within one JavaScript engine only.** Across engines (e.g. V8 vs JavaScriptCore) results agree statistically but may differ run by run, because `Math.atan2/sin/cos/log` are not required to be correctly rounded (ECMAScript §21.3.2). Measured for #197 on V8 (Node 22.22.0) and JavaScriptCore (Bun 1.4.2): integer streams identical, 60,178 of 1,000,000 `Rng.normal()` values different (by at most 5.2e-16 relative), and the free and classic golden summaries matching only partly. Version 1 keeps the engine's own `Math` so its links reproduce as they always did. The engine this document describes (`src/sim/engine.ts`) computes distances with `Math.sqrt` in both versions. Under version 1 the free engine's `focusTarget`, the shared-target choice of the pack buff (E2), measures the distance to the nearest enemy with `Math.hypot`, whose rounding ECMAScript also leaves to the implementation ([#135](https://github.com/VinylStage/trex_vs_tiger_sim/issues/135)).
  - Re-running battle `i` with `trace = true` (the replay) reproduces the same battle, because tracing, including the event log (§2.6), consumes no random numbers.
  - The design depends on `runs`. Changing the run count changes every row, so run 7 of a 100-run batch is not run 7 of a 500-run batch.

### 2.3 Scenario settings

Untrusted input, such as the URL fragment, goes through `sanitizeConfig`:

- unknown keys are dropped;
- only JSON numbers are accepted (numeric strings fall back to the default); numbers are clamped to the limits below, counts and the seed are rounded to integers, and `maxTime` is snapped to the 0.1 s step;
- each triangular `(min, mode, max)` must supply all three numbers (a partial range falls back to the default triangle); values are clamped to the parameter's bounds and sorted so that `min ≤ mode ≤ max`;
- **work budget:** `runs × (maxTime / 0.1) × (heavyCount + packCount)` must not exceed `MAX_WORK = 5·10¹⁰` agent-steps; otherwise `runs` is lowered to fit. This stops a shared link from requesting an effectively unbounded amount of CPU.

| Setting        | Default        | Allowed                                                                     |
| -------------- | -------------- | --------------------------------------------------------------------------- |
| `heavySpecies` | `trex`         | `trex`, `elephant`, `buffalo`, `brownBear`, `mammoth`, `homoErectus` (§2.7) |
| `packSpecies`  | `tiger`        | `tiger`, `lion`, `wolf`, `hyena`, `homoErectus` (§2.7)                      |
| `heavyCount`   | 10             | 1–500                                                                       |
| `packCount`    | 100            | 1–5,000                                                                     |
| `runs`         | 500            | 1–20,000, and within the work budget                                        |
| `seed`         | 20261019       | 0–2³²−1                                                                     |
| `arenaSize`    | 600 m (square) | 100–5,000 m                                                                 |
| `maxTime`      | 1,200 s        | 30–3,600 s                                                                  |
| `sampling`     | `lhs`          | `lhs`, `random`                                                             |
| `individualCV` | 0.08           | 0–0.3                                                                       |
| `packTactic`   | `flank`        | `flank`, `direct` (§3.6)                                                    |
| `morale`       | `true`         | `true` / `false` (§3.8)                                                     |
| `params`       | §5 table       | each `(min, mode, max)` within the listed bounds                            |

Species fall back to `trex`/`tiger` when unknown. Missing parameters take the **selected species'** presets, and parameter values are clamped with that species' bounds (§2.7). Share links store the species as `heavy`/`pack` in a `v: 2` payload; `v: 1` links (`trexCount`, `trex.*`, …) are upgraded through an alias map and reproduce bit-identically (`tests/v1-golden.test.ts`).

### 2.4 Outcomes

A battle ends at the end of the first tick in which one of these holds. The checks run in this order:

1. **Tigers win:** every T-Rex is dead (HP ≤ 0). If the last T-Rex and the last active tiger fall in the same tick, the tigers win.
2. **T-Rex win:** no tiger is _in play_. From model 3 (#230) in play means any state but Dead or Left: a Routed tiger still inside the arena stays in play (and the T-Rex can chase and bite it) until it escapes across the edge. Up to model 2 a tiger was out as soon as it was no longer _active_ (Approach, Latched or Recover), so the battle ended the tick the last tiger routed, with the fleeing tigers still on the field. Either way a T-Rex win includes battles that end because the tigers fled.
3. **Draw:** `maxTime` is reached (`maxTime / 0.1` ticks; `maxTime` is already on the 0.1 s grid).

**Battle end (model 3, #230; owner report 2026-11-17).** A shared Simple result of 100 _H. erectus_ against one _T. rex_ under model 2 "ended" after a median of 47 s with 97 % of the humans routed but still on screen: the run stopped on the last rout, not on a time limit. From model 3, in both engines:

- A side is out only when nobody of it is in play: every member incapacitated, or routed **and** escaped across the arena edge (the existing `Left` state, `x` or `y` outside `[0, arenaSize]`). A routed animal still on the field stays in play. In the free engine an agent with no enemy left fighting targets the nearest routed one (`nearestEnemy`), so a fleeing group can be caught; the classic heavy targeted routed animals all along. A routed animal keeps the heading of its first flight tick (away from the nearest enemy then) until it is across the edge: re-aiming every tick, as up to model 2, let an animal ringed by enemies or overtaken by a pursuer turn back and forth on the spot and never escape. Nobody rallies (the model has no rally rule).
- Morale rout works as before in both flight modes (owner decision 2026-11-18): `allIn` only leaves out the #169 flight traits. Switching `morale` off is the way to a battle without fleeing; it then runs until one side is incapacitated.
- `maxTime` is only a safety cap: its default is 3,600 s, the top of its range (`freeDefaultMaxTime`, `classicDefaultMaxTime`), above every battle measured for the presets and the large match-ups ([research/CALIBRATION.md §20](research/CALIBRATION.md#20-battle-end-and-model-3-230)). A run that reaches it is a draw whose end reason is "time limit", never a win. Models 1 and 2 keep their 1,200 s default, so their links reproduce.

Every run records how it ended (`endReason`, `EndReason` in `src/sim/engine.ts`, for every model version):

| Code | Reason      | When                                                                   | Shown as (ko / en)                        |
| ---: | ----------- | ---------------------------------------------------------------------- | ----------------------------------------- |
|    0 | `Wipeout`   | the losing side is out and none of it fled                             | 모두 전투 불능 / All incapacitated        |
|    1 | `Rout`      | the losing side is out and at least one of it fled                     | 도주로 끝남 / Ended in flight             |
|    2 | `TimeLimit` | `maxTime` reached with both sides in play; always a draw               | 시간 초과 무승부 / Draw: time limit       |
|    3 | `Mutual`    | both sides out in the same tick; a draw (free engine only, see rule 1) | 동시 종료 무승부 / Draw: both out at once |

In the Animal Cup a drawn live battle (time limit or both out) goes to the §4.2 tiebreak: remaining strength, then the pre-match batch, then a seeded coin ([CUP.md §5](CUP.md#5-tiebreak)).

The free results show the share of runs per reason (a "How runs ended" card in Advanced, a line under Simple's breakdown, a line on the result page from the link's `e` key), and the replay names the shown run's reason in its info line and, once playback reaches the last frame, over the arena. The classic replay's info line names it too. Remaining time-limit draws come from a slow attrition the model allows: two tired animals that keep backing off from each other while they recover (#237).

Each run returns a `RunSummary`:

- `outcome` and `duration` (ticks × 0.1 s);
- `heavyAlive`;
- `packKilled`;
- `packRouted`, which counts Routed plus Left;
- `packActive`;
- `heavyHpFrac`: the summed HP of surviving T-Rex divided by the summed max HP of all T-Rex;
- `heavyAdvantage = heavyHpFrac − packActive / packCount`, which lies in [−1, 1].

### 2.5 Aggregate metrics

| Metric                              | Definition (`montecarlo.ts`, `stats.ts`)                                                                                                                                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P(T-Rex), P(tigers), P(draw)        | Proportion of runs, with a **Wilson score 95% interval** (`z = 1.95996`).                                                                                                                                                    |
| Duration, T-Rex survivors           | Mean, p5, p50 and p95, using linearly interpolated quantiles. Histograms: duration in ≤ 30 bins over `[0, maxTime]`, each bin a whole number of 0.1 s steps (no aliasing); survivors in `heavyCount + 1` integer bins.       |
| Tigers incapacitated, tigers routed | Mean, p5, p50 and p95; tigers still standing (`packActive`, #42) too. The three add up to `packCount` per run, so the results show each mean as a share of `packCount` (`packShares`, summing to 1) with the count's p5–p95. |
| Exchange ratio                      | Σ tigers incapacitated ÷ Σ T-Rex lost over all runs (a ratio of totals). `Infinity` if tigers were incapacitated but no T-Rex was; `NaN` if nobody was.                                                                      |
| Sensitivity                         | For each parameter, the **Spearman rank correlation ρ** (average ranks for ties) between its _run-level_ design value and `heavyAdvantage`. Sorted by \|ρ\|; a non-finite ρ becomes 0.                                       |
| Representative run                  | The run whose `heavyAdvantage` is closest to the median `heavyAdvantage`, with ties going to the lowest run index. The UI replays this run.                                                                                  |

How to read the sensitivity:

- When the T-Rex win every run, `packActive = 0` at the end, so `heavyAdvantage` equals `heavyHpFrac`. ρ then measures what drives the HP the T-Rex lose.
- Spearman ρ captures monotonic one-at-a-time association only. Interactions are not captured; Sobol indices are on the roadmap.
- As a rough guide, the standard error is about `1/√(runs−1)`, which is ≈ 0.045 at 500 runs. Treat \|ρ\| ≲ 0.1 as noise.

**Where it runs.** In the app, `aggregate` runs in one of the run workers, not on the main thread: the pool packs the summaries into one `Float64Array` (`packSummaries`, 9 numbers per run), transfers it and receives the `AggregateResult`. The sensitivity loop ranks `heavyAdvantage` once and each parameter column once, then takes Pearson's r on the ranks, which gives the same doubles as `spearman()` (tested). Timings: [PERFORMANCE.md](PERFORMANCE.md).

### 2.6 Replay trace and event log

The UI replays the representative run (§2.5) by simulating it again with `trace = true` in a Web Worker. Only that run records a trace. Monte Carlo runs use `trace = false` and record nothing.

**Trace contents** (`BattleTrace` in `engine.ts`, `version: 2`):

| Field                                  | Content                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `frames`                               | State samples `{ t, heavy, pack }`. Per T-Rex: x, y, heading and HP fraction (0 = dead) as `Float32Array`. Per tiger: x, y and state code. One frame at t = 0, then one every `traceMinEvery` ticks (0.5 s), plus a final frame at the end of the battle. When the frames would exceed `traceFloatBudget` floats, every other frame is dropped and the interval doubles. |
| `events`                               | The event log described below (`Uint16Array`).                                                                                                                                                                                                                                                                                                                           |
| `eventsCompleteUntilStep`              | Every event with stamp ≤ this value is in `events`. It equals the battle's tick count (`duration / 0.1`) unless the budget stopped the log.                                                                                                                                                                                                                              |
| `eventStats`                           | Stored P0 and P1 counts, plus P1 events coalesced or dropped and P0 events dropped.                                                                                                                                                                                                                                                                                      |
| `meta`                                 | `dt`, `bodyRadius`, `packRadius`, and per-T-Rex `reach` (m) and `arc` (bite half-angle, rad) as `Float32Array`. This is what a renderer needs to draw bite cones and to place latched tigers.                                                                                                                                                                            |
| `arenaSize`, `heavyCount`, `packCount` | Scenario geometry.                                                                                                                                                                                                                                                                                                                                                       |

**Event format.** Each event is four unsigned 16-bit integers (8 bytes): `[stamp, type << 8 | v, a, b]`.

- `stamp` is the tick that produced the event, counted from 1. The update from t = (s − 1) × 0.1 s to t = s × 0.1 s has stamp s, the same index as a frame recorded at s × 0.1 s. Event time = stamp × `DT`.
- `a` and `b` are agent indices; `0xFFFF` means "none". `v` is a type-specific byte.
- Events are stored in emission order, which is the engine's tick order (§3.2): T-Rex bites, then each tiger's update in index order, then T-Rex deaths. The log is therefore sorted by stamp and can be binary-searched by time.

| Code | Event        | a     | b                                 | v                                                          | Class | Tiger state afterwards                      |
| ---- | ------------ | ----- | --------------------------------- | ---------------------------------------------------------- | ----- | ------------------------------------------- |
| 1    | `BiteHit`    | T-Rex | tiger                             | damage ÷ tiger max HP × 255, clamped to 255                | P0    | Recover (Dead if a `PackDeath` follows)     |
| 2    | `BiteMiss`   | T-Rex | tiger                             | 0                                                          | P1    | unchanged                                   |
| 3    | `Latch`      | tiger | host T-Rex                        | latch angle relative to the host's heading, 256 steps/turn | P0    | Latched                                     |
| 4    | `LatchFail`  | tiger | T-Rex                             | 0                                                          | P1    | unchanged                                   |
| 5    | `Throw`      | tiger | host                              | 0                                                          | P0    | Recover (Dead if a `PackDeath` follows)     |
| 6    | `Release`    | tiger | host, or none                     | 0 = stamina ran out, 1 = host died                         | P0    | Recover                                     |
| 7    | `PackDeath`  | tiger | killer T-Rex                      | 0 = bite, 1 = throw                                        | P0    | Dead                                        |
| 8    | `Rout`       | tiger | host if it was latched, else none | 0                                                          | P0    | Routed                                      |
| 9    | `Exit`       | tiger | none                              | 0                                                          | P0    | Left                                        |
| 10   | `HeavyDeath` | T-Rex | none                              | 0                                                          | P0    | — (the T-Rex is dead from this stamp on)    |
| 11   | `Exhausted`  | tiger | target T-Rex                      | 0                                                          | P0    | Recover (stamina ran out while approaching) |
| 12   | `Resume`     | tiger | none                              | 0                                                          | P0    | Approach                                    |

**Reconstruction.** P0 events cover every tiger state change and every T-Rex death; P1 events are cosmetic.

- Start from "every tiger in Approach, every T-Rex alive" and apply the events with stamp ≤ s in log order. The result is exactly the state stored in a frame at s × 0.1 s (`packStateAfter` and `eventTiger` in `events.ts`).
- Several events of one tiger in one tick stay in order. For example, a bitten Routed tiger gets `BiteHit` (→ Recover) and then `Rout` (→ Routed) in its own update. A `PackDeath` always directly follows the `BiteHit` or `Throw` that caused it.
- A latched tiger sits at `bodyRadius + packRadius` from its host's centre, at the latch angle relative to the host's heading. Its position is recomputed from the host's pose every tick and is then clamped to the arena like every non-routed tiger, so next to a wall it can sit closer than that distance. On the tick it latches it is still at its contact position: on the same bearing, but anywhere within `bodyRadius + packRadius + 0.5` m of the host's centre (the flank tactic can bring it nearer than the ride distance). The first pinned position is the next tick's.
- Leaving the host: a `Throw` and a stamina `Release` come after the latched position update of their tick, so at the event's stamp the tiger is still on its host (a thrown tiger is then moved 3 m farther out on the same bearing). A `Rout`, a `BiteHit` and a `Release` because the host died come before that update, so the tiger was last pinned one tick earlier; a routed or bitten tiger also takes its first fleeing or recovering step in the event's tick. The replay uses these rules for its ride timing ([REPLAY.md §3](REPLAY.md#3-world-states-and-motion)).

**Budget.**

- **P0 (state-changing):** at most `eventP0Cap` = 262,144 events (2 MiB). When the cap is reached the log **stops**. The events of the current tick are discarded, so the log ends on a tick boundary, and `eventsCompleteUntilStep` is set to the last complete tick. Later events are only counted (`p0Dropped`).
- **P1 (cosmetic: `BiteMiss`, `LatchFail`):** at most `eventP1Cap` = 32,768 events (256 KiB); later ones are dropped and counted. Before that, at most one `BiteMiss` per T-Rex per `biteMissCoalesce` (1 s) and one `LatchFail` per tiger per `latchFailCoalesce` (2 s) are stored; the rest are counted in `p1Coalesced`.
- The worst case is therefore 2.25 MiB of events, next to at most 24 MB of frames (`traceFloatBudget`).
- **Fallback:** a renderer uses event-exact states up to `eventsCompleteUntilStep × DT` and frame-sampled states after it (the last frame at or before t, as the version 1 replay did). It should tell the viewer that detail is reduced after that time.
- `eventsCompleteUntilStep` is 0 when the log is turned off (`TraceOptions.events = false`, used by tests). The log also stops itself if a stamp or an agent index would not fit in 16 bits. The limits in §2.3 keep both out of reach: at most 36,000 ticks and 5,000 agents.

**Observed volumes.** Default parameters with the agent counts shown, runs 0 … n−1 of an n-run batch:

| Scenario                                    | Runs | Events (mean / max) | Largest log | P0 dropped |
| ------------------------------------------- | ---- | ------------------- | ----------- | ---------- |
| 1 vs 1                                      | 100  | 16 / 47             | 0.4 KiB     | 0          |
| 1 vs 10                                     | 100  | 229 / 686           | 5.4 KiB     | 0          |
| 1 vs 100                                    | 100  | 712 / 1,622         | 12.7 KiB    | 0          |
| 10 vs 100 (default scenario)                | 100  | 303 / 1,120         | 8.8 KiB     | 0          |
| 10 vs 1,000                                 | 2    | 2,445 / 3,394       | 26.5 KiB    | 0          |
| 50 vs 1,000                                 | 2    | 2,638 / 3,808       | 29.8 KiB    | 0          |
| 500 vs 5,000                                | 2    | 6,149 / 6,921       | 54.1 KiB    | 0          |
| 1 vs 5,000, `maxTime` 3,600 s               | 2    | 2,394 / 4,004       | 31.3 KiB    | 0          |
| Stress: 1 vs 5,000, 3,600 s, latch chance 0 | 1    | 294,900             | 2,304 KiB   | 291,241    |

The stress case is a 3,600 s draw in which no tiger can ever latch, so tigers cycle through approach, failed latch and exhaustion. It produces about 2.85 million events. The log keeps 262,132 P0 and 32,768 P1 events (2.25 MiB) and stops at tick 17,227 (t = 1,722.7 s). By the end of the battle the frames are 16 s apart, so the fallback is coarse there.

**Determinism guarantees.**

- The log exists only when `trace = true`. Otherwise it is `null`, and each of the 12 emission points costs one null check; argument expressions are not evaluated.
- Emission code only reads state. It never draws a random number, never reorders a loop and never changes control flow.
- Tests (`tests/events.test.ts`, `tests/events-determinism.test.ts`) check, over a scaled-down scenario matrix:
  - summaries and frames are bit-identical with the log on, with it off, and against golden values captured from the engine before the log existed;
  - the number of random draws is identical with and without the log;
  - the reconstructed states equal every frame sample, latched tigers sit on their hosts, and T-Rex deaths agree with frame HP;
  - stamps and indices fit in 16 bits for every value `LIMITS` allows;
  - a log stopped by the budget holds exactly the uncapped log's P0 events up to `eventsCompleteUntilStep`.

**Transport.** The worker transfers every buffer of the trace (frames, events and meta) to the main thread without copying (`traceTransferList` in `src/workers/protocol.ts`).

### 2.7 Species and roles

The engine has two roles. The **heavy** side (`heavy.*` parameters) is the large animal that fights alone: turn-limited, with a frontal attack cone, shake-off and carry slowdown. The **pack** side (`pack.*`) attacks in numbers: sprint and cruise, stamina, latching with damage per second, morale and rout. The rest of this document describes the rules with the default species, _T. rex_ and the tiger; the rules are the same for every species.

`src/sim/species.ts` registers the phase-1 catalog (heavy `trex`, `elephant`, `buffalo`, `brownBear`; pack `tiger`, `lion`, `wolf`, `hyena`) plus the woolly mammoth (heavy `mammoth`) and _Homo erectus_ on both sides (`homoErectus`, [#47](https://github.com/VinylStage/trex_vs_tiger_sim/issues/47)). Each species carries:

- preset triangles for its role's eleven parameters, each with an evidence tag (L literature, D derived, S speculative, U unverified);
- its own **hard bounds**. _T. rex_ and the tiger keep exactly the v1 bounds of §5; the other species widen heavy mass to 100 kg, heavy weapon force to 0.1 kN and pack mass to 5–1,000 kg; the heavy _Homo erectus_ alone widens further (mass from 20 kg, reach from 0.3 m, body radius from 0.1 m). The per-animal clamp in the engine uses the selected species' bounds;
- an era (for the matchup badge) and, for heavies, a weapon kind that only relabels the `biteForce` family (tusk/trample, horn, bite/paw, bare hands);
- two flags: `adSafe` (read through `matchupAdSafe`, see [ADSENSE.md](ADSENSE.md)) and `hominin`, which adds the thought-experiment note to the matchup badge;
- non-sampled constants: `intimidation` for heavies (multiplier on the morale a pack animal loses to the heavy's hits and throws, and on the minimum recovery after a hit, not after a throw: 1 for every species except _H. erectus_, 0.02; `x × 1` is exact, so earlier results do not change), `hide` for heavies (multiplier on pack damage taken: woolly mammoth 0.25, elephant 0.3, buffalo 0.5, brown bear 0.5, _T. rex_ and _H. erectus_ 1) and `radius` for packs (body contact radius: tiger and lion 0.8 m, hyena 0.6 m, wolf 0.5 m, _H. erectus_ 0.3 m). `radius` replaces the former engine constant `tigerRadius` wherever it was used (contact distance, bite reach padding, latched offset, trace `meta.packRadius`).

The constants draw no random numbers, and their _T. rex_/tiger values are exact identities (`x × 1`, 0.8 m), so every run with the default species is bit-identical to the engine before species existed. The values, sources and calibration notes are in [SPECIES.md](SPECIES.md).

## 3. Battle model

### 3.1 Arena and spawn

- The arena is an open square of side `L = arenaSize`. Both species are clamped to `[0, L]`, except Routed tigers, which may leave.
- `sep = min(200, 0.4 L)`.
- **T-Rex** stand in a vertical line at `x = L/2 − sep/2`, spaced `min(15, 0.8 L / N)` m apart and centred on `y = L/2`. All face +x, toward the tigers.
- **Tigers** are placed uniformly in a disc of radius `min(0.2 L, 3 √M)` centred at `(L/2 + sep/2, L/2)`. Each tiger gets a random flank side ±1.
- Defaults (L = 600, N = 10, M = 100): T-Rex at x = 200 m, y = 232.5…367.5 m; tigers within 30 m of (400, 300). The lines start about 200 m apart.
- Initial bite cooldowns are `U(0, biteInterval)`. Initial retarget timers are `U(0, 0.5 s)` for T-Rex and `U(0, 1 s)` for tigers.

### 3.2 Time step and tick order

The engine uses a fixed step `DT = 0.1 s` with explicit (Euler) updates. T-Rex and tigers are updated sequentially in index order within a tick.

```mermaid
flowchart TD
    tick@{ shape: circle, label: "tick" } --> grid@{ shape: rect, label: "rebuild spatial grid<br/>(tigers not Dead/Left, ~10 m cells)" }
    grid --> carry@{ shape: rect, label: "per T-Rex: count latched tigers<br/>and their total mass" }
    carry --> rex@{ shape: subproc, label: "each live T-Rex:<br/>retarget · turn · move · bite · bleed" }
    rex --> tig@{ shape: subproc, label: "each present tiger:<br/>rout check · state update · clamp" }
    tig --> death@{ shape: rect, label: "T-Rex with HP ≤ 0 die" }
    death --> q1{"all T-Rex dead?"}
    q1 -- yes --> tw@{ shape: stadium, label: "Tigers win" }
    q1 -- no --> q2{"no active tiger?"}
    q2 -- yes --> rw@{ shape: stadium, label: "T-Rex win" }
    q2 -- no --> q3{"t ≥ maxTime?"}
    q3 -- yes --> dr@{ shape: stadium, label: "Draw" }
    q3 -- no --> tick
```

When a tiger dies it is removed immediately. A T-Rex whose HP drops to 0 or below is only marked dead at the end of the tick.

### 3.3 Health and damage

- **HP = body mass in kg (1 HP/kg) for both species.** A tiger's HP equals its individual mass, and so does a T-Rex's. Damage is expressed in the same "kg-equivalent" units, so the bite and claw rates below are calibrated against body mass.
- **T-Rex bite damage per hit:** `biteForce (kN) × biteLethality (HP/kN) × U(0.7, 1.3)`.
- **Tiger damage:** `dps × DT × hide` per tick while latched, where `hide` is the heavy species constant (§2.7; 1 for T. rex, an exact identity). It is applied to the host's HP and also added to the host's accumulated **wound** total.
- **Bleeding:** each tick, every live T-Rex loses `wound × pack.bleed × DT` HP. The bleed loss rate grows with the total tiger damage the T-Rex has ever received. Wounds never close, and bleeding does not add to `wound`.

Example: with `bleed = 0.002 /s`, a T-Rex that has taken 1,000 HP of tiger damage bleeds 2 HP/s from then on.

### 3.4 T-Rex behaviour

```mermaid
flowchart TD
    s@{ shape: circle, label: "T-Rex i" } --> rt{"retarget timer ≤ 0,<br/>or target Latched / Dead / Left?"}
    rt -- yes --> pick@{ shape: rect, label: "target = nearest tiger that is not<br/>Latched, Dead or Left · timer = 0.5 s" }
    rt -- no --> turn
    pick --> turn@{ shape: rect, label: "turn toward target<br/>|Δheading| ≤ turnRate × DT" }
    turn --> far{"distance > 0.8 × biteReach?"}
    far -- yes --> mv@{ shape: rect, label: "advance: speed × max(0.3, 1 − carried/mass)<br/>× 0.5 if |Δheading| > 60°" }
    far -- no --> cd
    mv --> cd{"bite cooldown ≤ 0?"}
    cd -- no --> bl
    cd -- yes --> find@{ shape: rect, label: "candidates: tigers within biteReach + 0.8 m<br/>and |bearing − heading| ≤ biteArc<br/>own latched tigers first, then nearest" }
    find --> any{"candidate?"}
    any -- no --> bl
    any -- yes --> roll@{ shape: rect, label: "cooldown = biteInterval<br/>hit if U < accuracy<br/>(× 1.5, max 0.95, if target is Latched)" }
    roll --> hit{"hit?"}
    hit -- no --> bl
    hit -- yes --> dmg@{ shape: rect, label: "damage = force × lethality × U(0.7, 1.3)" }
    dmg --> dead{"tiger HP ≤ 0?"}
    dead -- yes --> kill@{ shape: rect, label: "tiger Dead · morale shock (§3.8)" }
    dead -- no --> wound@{ shape: rect, label: "tiger → Recover · morale − 0.25" }
    kill --> bl
    wound --> bl@{ shape: rect, label: "bleed: HP −= wound × bleed × DT" }
```

**Targeting.**

- A T-Rex steers toward the nearest tiger that is not latched onto anyone and not Dead or Left. Routed and recovering tigers can be targets.
- It re-evaluates every 0.5 s, and immediately when its target latches onto someone or dies.

**Turning and movement.**

- Heading changes by at most `turnRate × DT` per tick.
- The T-Rex advances only while the target is farther than `0.8 × biteReach`.
- Speed is multiplied by a **carried-mass factor** `max(0.3, 1 − Σ latched tiger mass / own mass)`. Example: five 180 kg tigers on an 8,000 kg T-Rex give 0.89. The 0.3 floor is reached at 70% of own mass.
- Speed is halved while the heading error exceeds 60° (the **turn penalty**).

**Bite.** When the cooldown has expired, the T-Rex looks for a target inside a **frontal cone**:

- distance ≤ `biteReach + 0.8 m` (tiger radius);
- \|bearing − heading\| ≤ `biteArc`. `biteArc` is the cone's **half-angle**, so the full cone is `2 × biteArc`.

Tigers latched onto **this** T-Rex get top priority; otherwise the nearest candidate is chosen. If there is no candidate, the cooldown stays expired and the search repeats next tick.

An attempt resets the cooldown to `biteInterval` and hits with probability `biteAccuracy`. Against any latched tiger, accuracy is `min(0.95, 1.5 × biteAccuracy)` (the **latched accuracy bonus**).

A tiger that survives a hit goes to Recover and loses 0.25 morale.

**Geometric consequence.** A latched tiger keeps a fixed position relative to its host's heading. A tiger latched outside its host's frontal cone, for example on the flank or rear, **cannot be bitten by its host**. It can only be removed by shake-off, by its own stamina running out, or by a bite from another T-Rex whose cone covers it.

**Shake-off.**

- Each latched tiger independently rolls `P = host.shakeRate × DT` per tick, so the expected time to being thrown is `1/shakeRate`.
- A thrown tiger loses 10% of its own max HP. If it survives, it goes to Recover with −0.1 morale and is pushed 3 m outward.
- The roll is evaluated in the tiger update.

The T-Rex has no stamina, no morale and no arm attack. The arms are about 1 m long and judged useless in combat [Padian 2022; Carpenter & Smith 2001].

### 3.5 Tiger behaviour

```mermaid
---
title: Tiger states (engine.ts PackState)
---
stateDiagram-v2
    [*] --> Approach
    Approach --> Latched: contact, latch cooldown ready, U < latchChance
    Approach --> Approach: latch roll failed (retry after 1 s)
    Approach --> Recover: stamina ≤ 0, or bitten and survived (morale −0.25)
    Latched --> Recover: stamina ≤ 0, host died, or shaken off and survived (morale −0.1)
    Recover --> Approach: stamina ≥ 0.8
    Approach --> Routed: morale < 0.2 (morale on)
    Latched --> Routed: morale < 0.2 (morale on)
    Recover --> Routed: morale < 0.2 (morale on)
    Routed --> Left: leaves the arena
    Approach --> Dead: bitten, HP ≤ 0
    Latched --> Dead: bitten or thrown, HP ≤ 0
    Recover --> Dead: bitten, HP ≤ 0
    Routed --> Dead: bitten, HP ≤ 0
    Dead --> [*]
    Left --> [*]
```

A Routed tiger that is bitten and survives is set to Recover. Its morale is already below 0.2, so it routs again in the same tick.

**Approach.**

- Retarget every 1 s, or immediately if the target T-Rex died. `direct` picks the nearest live T-Rex; `flank` uses the score described in §3.6.
- **Speed and stamina:**
  - Farther than 60 m from the target, the tiger **cruises** at `cruiseSpeed` and regains stamina at `0.25 × DT / recoveryTime`.
  - Within 60 m it **sprints** at `sprintSpeed` and loses `DT / sprintEndurance` stamina per tick.
  - At stamina ≤ 0 it goes to Recover, with no morale loss.
- **Contact** means centre distance ≤ `bodyRadius + 0.8 + 0.5` m (3.8 m at the default radius). On contact, with the latch cooldown expired, the tiger latches with probability `latchChance`. If the roll fails, it retries after 1 s.

**Latched.**

- The tiger is pinned to the host at distance `bodyRadius + 0.8` m and a fixed angle relative to the host's heading, so it rotates with the host.
- It deals `dps × DT` per tick (see §3.3) and loses `DT / latchEndurance` stamina per tick.
- It leaves the Latched state when stamina runs out, when the host dies, on shake-off (§3.4), on rout, or on death.

**Recover.**

- Stamina regenerates at `DT / recoveryTime` per tick, four times the cruise rate.
- If the tiger is within 40 m of the nearest T-Rex, it moves directly away at cruise speed.
- It returns to Approach with no target when stamina ≥ 0.8 **and** its minimum recovery time has elapsed.
- A tiger that is bitten and survives, or shaken off, must stay in Recover for at least `recoverMinTime` (5 s) whatever its stamina, so it actually disengages before re-latching. Recover entered because stamina ran out has no minimum time.

**Routed.**

- The tiger flees directly away from the nearest T-Rex. It sprints while stamina > 0 (draining it) and then cruises. Stamina does not regenerate while routed.
- A routed tiger is not clamped to the arena. Once outside, it becomes **Left** and plays no further part.
- Routed tigers can still be bitten if they are inside a T-Rex's cone and reach.

### 3.6 Tiger tactics

| Tactic            | Target choice                                                                                                      | Movement                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `direct`          | Nearest live T-Rex.                                                                                                | Straight at the T-Rex centre. The step is limited so that the tiger stops at contact distance.                                                                                                                                                                                                                                                                                                                                                    |
| `flank` (default) | Live T-Rex minimising `distance + 20 m × (tigers already latched on it)`. This spreads the attackers across T-Rex. | Aim point: on the T-Rex body circle, behind it, offset by ±0.6 rad (≈ 34°) to the tiger's own side. Danger zone: closer than `biteReach + 4 m` **and** within `biteArc + 20°` of the T-Rex heading. Inside the danger zone the tiger moves perpendicular to the T-Rex heading, toward the side of the T-Rex it is already on, to get out of the cone; otherwise it heads for the aim point. The step is limited to the distance to the aim point. |

Both tactics are **hypothetical**. Adult tigers hunt alone, and no coordinated multi-tiger attack on large prey is documented [Schaller 1967].

### 3.7 Bleeding

See §3.3. `pack.bleed` is a run-level constant in `1/s`. The default mode `0.002` means 0.2% of accumulated wound HP is lost per second.

Bleeding matters most in long, no-morale battles, where wounds accumulate for minutes. Over T seconds after accumulating wound W, bleeding removes about `W × bleed × T` HP. For example, W = 1,000 HP, bleed = 0.002 /s and T = 300 s gives about 600 HP.

### 3.8 Morale and rout

Morale applies to tigers only and starts at the individual `pack.morale`.

| Event                                   | Morale change                                                           | Applies when `morale = false`? |
| --------------------------------------- | ----------------------------------------------------------------------- | ------------------------------ |
| Bitten and survived                     | −0.25                                                                   | Yes, but has no effect         |
| Shaken off and survived                 | −0.10                                                                   | Yes, but has no effect         |
| Another tiger dies within 40 m          | −`moraleLoss` (each tiger's own value) for every present tiger in range | No (no shock)                  |
| Morale < 0.2 at the start of its update | → Routed (detaches if latched)                                          | No (never routs)               |

Examples with defaults:

- A tiger with morale 0.6 routs after two survived bites (0.6 → 0.35 → 0.10).
- One survived bite plus two nearby deaths at 0.08 each also routs it (0.6 → 0.35 → 0.19).

This models the observation that tigers avoid injurious fights. The thresholds are **[speculative]**.

**Flight in the free model from version 2 (#169).** Each species has three flight traits ([SPECIES.md §11.6](SPECIES.md#116-flight-traits-model-2-169)): within the strike reach of an active enemy at least `threatRatio` times its mass (or riding one), an agent's morale falls linearly from its starting value to 0.2 over `threatTime` seconds; and a member of a non-social species loses `soloShock` for each ally incapacitated within 40 m, a weak, unbuffed version of the classic shock above. They act only in the `realistic` flight mode, below.

**Flight mode (model 2; owner decision 2026-11-16).** Every free match under model 2 has a flight mode, a setting of the free form (Advanced) carried in the share link ([SHARING.md](SHARING.md#flight-mode-flight)):

| Mode                                          | Flight traits | When                                                                           | What it answers                                                        |
| --------------------------------------------- | ------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `allIn` ("끝까지 싸우기", "Fight to the end") | inactive      | the default: new links, every Simple preset, the cold Simple page, Simple runs | the thought experiment: who wins if neither side backs off for size    |
| `realistic` ("현실 모드", "Realistic")        | active        | chosen under Advanced                                                          | what the animals would most likely do: the far smaller side breaks off |

In `allIn` an animal flees only on wounds and, in a social species, on fallen or fleeing allies, as in model 1; the rest of model 2 (deterministic math, the polar bear's researched rows) applies in both modes. The decision followed the first model 2 calibration: with the flight traits always on, every predator group fled a much larger animal (tigers never beat one _T. rex_ at any count up to 50; lions and raptors never beat a _T. rex_, an elephant, a hippo or a rhino), and 10 _T. rex_ against 100 tigers ended in a median of 27 s with about 86 tigers fled. Under `allIn` the same flagship ends as in model 1, with about 97 tigers incapacitated and 3 fled after a median of 134 s, and tigers beat one _T. rex_ again (11.8 % at 30, 61.1 % at 50) ([research/CALIBRATION.md §19](research/CALIBRATION.md#19-flight-traits-and-model-2-169-197) gives both modes). Model 1 has no flight traits, so it has no flight mode.

**Model 3 and fleeing (#230; owner decisions 2026-11-17 and 2026-11-18).** Model 3 changes when a rout ends a battle, not whether animals rout: in both flight modes an animal still flees once its morale breaks, and the battle goes on until every fleeing animal has run off the field or been caught ([§2.4](#24-outcomes)). The replay therefore shows the rout to its end. A first version of model 3 also switched morale rout off in `allIn`; the owner reverted that, since the morale switch already turns fleeing off. The owner's flagship, 100 _H. erectus_ against one _T. rex_, ended under model 2 in a median of 47 s with the humans still on screen; under model 3 they flee and leave the arena. Measured shares and durations: [research/CALIBRATION.md §20](research/CALIBRATION.md#20-battle-end-and-model-3-230).

**Free matchups.** The free model (design: [FREE-MATCHUPS.md §4.5, §5.2](design/FREE-MATCHUPS.md#45-fleeing)) gives both sides morale, so any species can rout. Wounds cost morale in proportion to the damage. In a social species (lion, wolf, spotted hyena, _H. erectus_), a nearby ally that is incapacitated or routs also costs the buffed members morale, so a whole group can break at once. Free results therefore show per side the mean still standing, fled and incapacitated, with each one's share of the side's count. When the side that won fewer runs is a group that shares morale, meaning a social species of two or more with `morale` and the pack buff's morale effect on, and at least 80 % (**[speculative]**) of it fled in the runs it lost, a notice says the group's morale broke at once (`routNotice` in `src/sim/free/aggregate.ts`). The rout share is fled ÷ (fled + incapacitated) of the losing side over decided runs (`routShare`). One on one, the loser flees in practically every run. Solitary animals fielded together also flee, but each on its own morale: 5 tigers against 5 lions lose 210 of 500 runs, and in those runs 99.9 % of the tigers flee rather than being incapacitated (seed 20261019). Neither case has group morale to break, so neither gets the notice. The Simple-mode presets are checked against the same measure ([PRESETS.md](PRESETS.md)).

### 3.9 Variable cards (free model)

The free model has a catalogue of variable cards for the live battle (design: [RENEWAL-1.0.md §4.3, §10.1 and Appendix B](design/RENEWAL-1.0.md#appendix-b-variable-card-specification); [ADR-0008](adr/0008-live-interventions-and-model-version.md)). The catalogue is pure data in `src/sim/free/cards.ts`. The engine applies an intervention log through a tick-indexed hook (#174, below). With an empty log nothing changes, so every golden is bit-identical and `mv` stays 1.

- **Codes and versions.** `CARD_IDS` is append-only, and a card's index is its wire code: an intervention log stores `[tick, card, side]`, never the effects. `CARDS_BY_MV` holds one catalogue per model version. Retuning a card is a new `mv`, with the old catalogue kept, so old links keep their cards.
- **Ops.** `mul` multiplies a trait (speed, accuracy, power, turn) for the card's duration and is recomputed from the base value on every start or expiry. `scale`, `add`, `addFracMax` and `setMax` change a state value (HP, max HP, stamina, morale) once, with clamps, and are never undone. A card with a finite duration holds only `mul` ops (catalogue test), so nothing ever needs undoing. An instant card has `durationS: null`, like a rest-of-battle card, because it has nothing that stays active.
- **Packs.** The realistic pack is on by default; the what-if pack (Giant size, Pocket size) is opt-in, and those cards carry the "만약에 / what-if" label in their names (owner decision R8). The morale cards (Rallying cry, Shaken) need morale on.
- **Draw.** `drawCards` offers 3 distinct eligible cards per pause, by a partial Fisher–Yates shuffle over the eligible codes in code order, with an sfc32 stream seeded by `deriveSeed(deriveSeed(seed, matchIndex, pauseIndex), rerollCount)`. `seed` is the cup seed or the match seed. The four inputs are folded in two steps because `deriveSeed` takes one stream and one salt. The same inputs always offer the same cards, so the offer reproduces from a link; changing the draw would change what a link offers and is therefore a new `mv`.
- **Magnitudes** are **[speculative]** game assumptions, not biology:

| #   | Card (ko / en)                 | Side | Ops                                                     | Duration | Needs   |
| --- | ------------------------------ | ---- | ------------------------------------------------------- | -------- | ------- |
| 0   | 폭우 / Downpour                | both | speed ×0.8, accuracy ×0.85                              | rest     | –       |
| 1   | 한밤중 / Pitch dark            | both | accuracy ×0.8                                           | rest     | –       |
| 2   | 진흙탕 / Mud field             | both | speed ×0.7, turn ×0.8                                   | rest     | –       |
| 3   | 폭염 / Heatwave                | both | stamina ×0.5                                            | instant  | –       |
| 4   | 숨 고르기 / Second wind        | one  | stamina set to max                                      | instant  | –       |
| 5   | 응원 함성 / Rallying cry       | one  | morale +0.2                                             | instant  | morale  |
| 6   | 기세 꺾임 / Shaken             | one  | morale −0.2                                             | instant  | morale  |
| 7   | 집중력 / Focus                 | one  | accuracy ×1.2 (capped at `maxAccuracy`)                 | 20 s     | –       |
| 8   | 괴력 / Power surge             | one  | power ×1.3                                              | 20 s     | –       |
| 9   | 아드레날린 / Adrenaline        | one  | speed ×1.25                                             | 15 s     | –       |
| 10  | 재정비 / Regroup               | one  | HP + 0.15 × max HP, active agents only                  | instant  | –       |
| 11  | 흥분 / Agitation               | one  | speed ×1.15, accuracy ×0.9                              | rest     | –       |
| 12  | 거대화 / Giant size (what-if)  | one  | max HP ×1.5, HP ×1.5 (instant); power ×1.5, speed ×0.85 | rest     | what-if |
| 13  | 꼬마화 / Pocket size (what-if) | one  | max HP ×0.6, HP ×0.6 (instant); speed ×1.3              | rest     | what-if |

The # column is the wire code (zero-based), not the design's 1-based row number. Card text is in `src/i18n/ko.ts` and `en.ts` under `card.<id>.name` and `card.<id>.effect`, and `tests/free-cards.test.ts` runs it through the same banned-words check as the presets.

**Intervention hook (#174).** `simulateFreeBattle(config, row, run, trace, { interventions })` applies a log of `{tick, card, side}` entries (`src/sim/free/interventions.ts`; side 2 = both).

- **Sanitizing.** `sanitizeInterventions(raw, maxSteps, mv, config)` keeps an entry only if its tick is an integer in [0, maxSteps), its card exists in the catalogue of `mv`, and its side matches the card's target (`both` → 2, `one` → 0 or 1). Morale cards are dropped when morale is off. The kept entries are sorted stably by tick, and at most 64 remain (the earliest). It accepts `[tick, card, side]` tuples (the link format) and objects. A raw log longer than 4,096 entries (`MAX_INTERVENTION_INPUT`) is rejected whole, and a missing or `null` log counts as empty. The engine runs every log through it against `config.mv` and `config.morale`, so an out-of-bounds entry never reaches the tick loop.
- **Empty log.** The hook is one integer comparison at the top of the tick loop, `step === ivDue`, with `ivDue = −1` when there is nothing to apply. With an empty or absent log the comparison never passes: no branch is taken, no random number is drawn, nothing is allocated, and no arithmetic changes. All existing goldens (free, free social, v2, v1, species, free-buff, free-replay) pass unchanged.
- **Order at a tick.** The hook runs before anything else of the tick. First the instant ops of every entry due at that tick, in log order, each card's ops in their listed order. Then every (side, field) pair with a `mul` op that starts or expires at that tick is recomputed.
- **Instant ops** change active agents only (not routed, fallen or departed ones) and are never undone: stamina × k clamped to [0, 1], stamina set to 1, morale + k clamped to [0, 1], HP + k × max HP, max HP × k, HP × k. After a card's ops, HP is capped at max HP. That is why Giant and Pocket scale max HP before HP: the cap never cuts the new HP.
- **Trait multipliers are recomputed, never reverted.** An op is active while `start ≤ step < end`, with `end = start + round(durationS / dt)`; a rest-of-battle op never ends. The effective value is `clampField(base × clamp(∏ k, 0.5, 2))`. The product runs over the active ops of that side and field in (start tick, log index) order. When no op of the pair is active, the base value is restored exactly. Field clamps are the trait bounds (`TRAIT_BOUNDS`): sprint 0.5–35 m/s, cruise 0.5–20 m/s and at most the sprint speed, turn 5–360°/s, strike damage `strikeForce` 0.1–150 × the side's lethality, and accuracy 0–1 capped at `maxAccuracy` (0.95). Speed covers sprint and cruise. Multipliers reach every agent still in the arena, routed ones included, because routed agents still move. Fallen agents and agents that left the arena are never changed.
- **Base copies** of a trait's arrays are taken on the first `mul` op of that trait in a run, so an empty or instant-only log allocates none. This is exact because the arrays of every `mul` target (sprint, cruise, `acc`, `hitDmg`, `turn`) are written only at spawn. #174 checked this, so no read site needed a per-side factor. Any future write to one of them during the tick loop must move that field to a per-side factor at its read sites.
- **Worked example** (`tests/free-interventions.test.ts`). Focus (accuracy ×1.2, 20 s) at tick 100 and Pitch dark (accuracy ×0.8, rest) at tick 150 give side A `base × 1.2` on [100, 150), `base × 1.2 × 0.8` on [150, 300) and `base × 0.8` from tick 300. Side B gets `base × 0.8` from tick 150. Adrenaline then Mud behaves the same way for speed. The test checks every agent's value before, inside and after each overlap. A fixture pins the summaries of fixed logs (`tests/fixtures/free-v3-interventions-golden.json`).
- **No randomness.** No card draws random numbers, so a run with a log is as reproducible as one without, and every trace frame up to a card's tick equals the frame of the run without the card (frame thinning aside: [REPLAY.md §14](REPLAY.md#14-free-matchups)).

**Branch hook and live win chance (#179).** `simulateFreeBattle(…, { branch: { tick, salt } })` replays a run up to the start of `tick` and lets it diverge from there ([RENEWAL-1.0 §10.1, §10.2 point 4](design/RENEWAL-1.0.md#102-live-step-fork-and-re-simulate-10)).

- **Reseeding.** At the start of tick `tick`, before that tick's interventions, both side RNGs are replaced. The branch seed is `deriveSeed(seed, run, salt)`. Side A's new stream is `deriveSeed(branchSeed, 0, 3)` and side B's is `deriveSeed(branchSeed, 0, 4)`, the same split the run seed uses at spawn, so the two sides never share a stream. Nothing else changes: the spawn, the design row, the intervention log and the state at the branch tick are the parent's.
- **Salts.** 3 and 4 belong to the sides and 5 is reserved for card RNG, so a branch salt is an integer of at least 6 (`BRANCH_SALT_MIN`). The live-chance job gives branch j salt 6 + j at every checkpoint.
- **Unset changes nothing.** The hook is one integer comparison per tick, `step === branchTick`, with `branchTick = −1` unless a branch is set with an integer tick in [0, maxSteps) and an integer salt ≥ 6. An absent or invalid branch draws no random number and allocates nothing, so every golden is unchanged (`tests/free-branch.test.ts` also compares runs with invalid branches to the plain run).
- **Prefix.** Every trace frame at a time ≤ `tick × dt` equals the parent's, with or without an intervention log. The same branch on the same inputs reproduces exactly.
- **Live win chance, "실시간 예상 승률"** (`src/ui/live-chance.ts`).
  - At k = 8 checkpoints, spread evenly over the live battle with `checkpointTicks`, B = 32 branches each run as one P2 job on the batch workers. Both numbers are **S**.
  - Side A's chance at a checkpoint is `(A wins + draws / 2) / B`.
  - After a card at tick T, the checkpoints before T keep their values, because they show what was known before the card. The checkpoints at or after T are placed again over the re-simulated battle and recomputed with the new log (`ticksAfterCard`, `mergeAfterCard`).
  - Using the same salts at every checkpoint gives common random numbers, which steadies the timeline from one checkpoint to the next.
  - The cost is k × B full runs, because each branch replays from tick 0. That is the fork-and-re-simulate design, and there is no stepper.
- **Fallback, "전력 비율".** If the branches miss their budget (`runLiveChance(…, budgetMs)`), the bar shows side A's share of Σ (HP fraction × mass) over the animals still fighting, read from the live trace at the same times (never from a later frame). This is a strength share, not a probability. It is a separate type, `{ kind: 'strength', points: { t, ratio }[] }`, which has no `chance` field, so it cannot be passed where a win chance is expected (e.g. `decisiveMoment`). The UI labels it as 전력 비율 (#222, #183).

### 3.10 Retreat step (free model 4)

**Free model 4 (#237; owner decision 2026-11-18).** In the free engine every agent moves from the same snapshot of the tick (its move phase), and an agent in Approach steps at most up to its stop distance, measured from where its target stood at the start of the tick. For an agent that wants to latch, the stop distance is its contact distance (both body radii + 0.5 m). A target in Recover backs off at cruise speed in the same phase whenever an enemy is within `recoverDistance`. Up to model 3 the pursuer therefore ended every tick exactly one target step (`cruise × dt`) outside contact, the latch check failed every tick, and it hovered beside the target (about 3.9 m from a _T. rex_) until its stamina ran out. Then the roles swapped. With one animal left per side this could go on to the 3,600 s cap: 11 of 594,300 calibration runs in model 3 `allIn` ([research/CALIBRATION.md §20.4](research/CALIBRATION.md#204-durations-and-the-time-limit)).

From free model 4 (`RETREAT_STEP_SINCE_MV` in `src/sim/free/config.ts`), when the target of an agent that wants to latch is in Recover, the agent's gap includes the target's cruise step of that tick. It ends the tick at contact distance from where the target is now, so it can roll its latch chance. Only latching is changed: a striker still stops at `0.8 × reach` from the target's old position, because extending the same rule to strikes moved close fights by up to 29 pp (buffalo v 6 lions) where the latch rule moves them by about 4 pp at most ([research/CALIBRATION.md §21](research/CALIBRATION.md#21-retreat-step-and-free-model-4-237)). The coordinated rear approach of a buffed pack (E1) sets its own gap and is unchanged.

**Classic stays as it is.** The classic engine's stalemates have another cause: with the `flank` tactic the pack animal sidesteps at the heavy's heading ± 90° inside the heavy's front cone. At 60–75° off the heavy's nose that step points mostly outward, so it never gets round, and a recovering animal then circles at the heavy's half-speed turning threshold. Most such runs (brown bear v tiger, 6.9 %) never see a single bite or latch. A fix (circling round after 5 s in the danger zone) removed them but moved the slow classic 1 v 1 duels by up to 42 pp, so the owner kept classic at model 3 with these runs as time-limit draws (2026-11-18).

### 3.11 Hominin hit morale and herd defence (free model 5)

**Free model 5 (#167, #72; owner decision 2026-11-20, "1번만 B안으로 가고 나머지는 권장으로 진행해", go-ahead 2026-11-30).** Two changes, both gated on `HERD_SINCE_MV` = 5 in `src/sim/free/config.ts`. Models 1–4 and the classic engine are unchanged, bit for bit.

**Hominin hit morale (#167).** The free engine already scales the morale a hit costs by its damage (`woundMoraleLoss × intimidation × min(1, damage / (woundRef × max HP))`, [design/FREE-MATCHUPS.md §4.3](design/FREE-MATCHUPS.md#43-strikes)). Up to model 4 the free _H. erectus_ also carried the classic engine's `intimidation` 0.02, so its bare-hand blows were scaled down twice: a wolf lost about 0.001 morale per blow, and two hominins could never break each other. From model 5 the free hominin's `intimidation` is 1, as the design intended. In the free engine that changes only hit morale: a hominin rarely weighs twice its target (knock-back) and is never latched onto by a rider it could throw. The classic engine keeps 0.02, because it has no damage scaling. The hominin's `morale` row is re-sourced at the same time (0.3 / 0.5 / 0.75 → 0.45 / 0.65 / 0.85, **S**, [SPECIES.md §4.10](SPECIES.md#410-homo-erectus-heavy-and-pack)); its `strikeLethality` row (0.2 / 0.5 / 1) stays, because no source found supports a higher value. A lone hominin now wins 8.8 % against one wolf and 3.2 % against one hyena, and still none against a tiger or a lion ([research/CALIBRATION.md §22](research/CALIBRATION.md#22-hominin-hit-morale-herd-defence-and-free-model-5-167-72)).

**Herd defence (#72).** The herd layer of [design/HERD-DEFENSE.md](design/HERD-DEFENSE.md), in its recommended set:

- **Species.** Elephant, buffalo and woolly mammoth (marked "inferred from elephants") have `herd` traits from model 5 (`freeSpeciesAt(id, 5).herd`, [SPECIES.md §11.7](SPECIES.md#117-herd-traits-model-5-72)). White rhino, hippo and _Triceratops_ get none. `herd` and `social` are exclusive.
- **Activation.** The pack buff's status block runs for a herd side too, with `R_herd` (30 m) in place of the cohesion radius: an agent is herded while it is not routed and a present, non-routed ally is within `R_herd`, plus the `T_grace` hysteresis (`buffGrace`, 2 s). It is refreshed every 5 ticks, staggered, as the pack buff is. A side of one never activates it.
- **H2 rescue.** On each retarget (0.5 s), a herded agent with rescue on targets the nearest enemy latched onto a herd-mate within `R_rescue` (40 m), and its nearest enemy if there is none. Its strike search scores a rider on itself `d − 1000` (as before), a rider on any herd-mate `d − 500`, every other enemy `d`. The search runs only while some enemy is latched onto the side. Targeting only: no damage, accuracy or reach bonus.
- **H3 morale support.** Pack-buff E4a with `k_h` 0.05: `c = clamp(k_h × ln((a + 1) / (e + 1)), −0.1, +0.1)`, `a` herded allies and `e` active enemies within 40 m, both capped at 16, refreshed every 2 s. It counts both ways, so a herd facing a much larger group loses up to 0.1.
- **Not shipped.** H1 (close ranks; owner decision O8), stampede or flight contagion (O4), and shielding the young (O5).
- **Both flight modes.** The layer is active in `allIn` and `realistic` alike (O3).
- **Switches.** `config.herd` = `{ rescue, morale }`, both on by default; with both off a herd side runs exactly as under model 4. Below model 5 the switches are always read as on and never written to a link ([SHARING.md](SHARING.md#model-version-mv)).
- **Random numbers.** None: the layer changes only targets and the rout threshold.
- **Stats and replay.** A herd side fills the pack buff's `BuffStats` (`activeFrac`, `anyTime`, `activations`, `support`; H2 rescue retargets are counted in `focus`), so the summary shape of every model stays as it was, and the trace's ring byte marks a herded agent.

The layer moves only fights where a small herd is close to even with a large group: 3 buffalo v 20 lions 47.0 → 54.0 % herd wins, 2 buffalo v 12 lions 37.0 → 46.0 % (`allIn`; `realistic` alike). Every Simple preset keeps its winner, checks and close tag ([research/CALIBRATION.md §22](research/CALIBRATION.md#22-hominin-hit-morale-herd-defence-and-free-model-5-167-72)).

## 4. Constants

These are fixed in `engine.ts`. They are not sampled and not editable in the UI. The pack contact radius is a species constant (§2.7; 0.8 m for the tiger).

| Constant                          | Value           | Meaning                                                                                                                              |
| --------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `DT`                              | 0.1 s           | Integration time step                                                                                                                |
| `latchRetry`                      | 1 s             | Latch cooldown after a failed latch roll                                                                                             |
| `moraleRadius`                    | 40 m            | Morale-shock radius around a killed tiger                                                                                            |
| `routThreshold`                   | 0.2             | Morale below which a tiger routs (morale on)                                                                                         |
| `woundMoraleLoss`                 | 0.25            | Morale lost when bitten and surviving                                                                                                |
| `throwMoraleLoss`                 | 0.1             | Morale lost when shaken off and surviving                                                                                            |
| `throwDamageFrac`                 | 0.1             | Fraction of own max HP a tiger loses when shaken off                                                                                 |
| `throwDistance`                   | 3 m             | Outward displacement when shaken off                                                                                                 |
| `recoverDistance`                 | 40 m            | Recovering tigers closer than this to a T-Rex move away at cruise speed                                                              |
| `resumeStamina`                   | 0.8             | Stamina at which a recovering tiger re-engages                                                                                       |
| `sprintTriggerDistance`           | 60 m            | Tigers sprint (and drain stamina) within this distance of their target                                                               |
| `cruiseRegenFactor`               | 0.25            | Stamina regeneration while cruising, relative to resting                                                                             |
| `heavyRetarget`                   | 0.5 s           | T-Rex retarget interval                                                                                                              |
| `packRetarget`                    | 1 s             | Tiger retarget interval                                                                                                              |
| `minCarrySpeedFactor`             | 0.3             | Floor of the carried-mass speed factor                                                                                               |
| `latchedAccuracyBonus`            | 1.5             | Bite-accuracy multiplier against latched tigers                                                                                      |
| `maxAccuracy`                     | 0.95            | Cap on the boosted accuracy                                                                                                          |
| `dangerMargin`                    | 4 m             | Flank: distance beyond `biteReach` treated as dangerous                                                                              |
| `dangerArcPad`                    | 20°             | Flank: angle beyond `biteArc` treated as dangerous                                                                                   |
| `flankOffset`                     | 0.6 rad (≈ 34°) | Flank: aim-point offset from directly behind                                                                                         |
| `biteDamageMin`, `biteDamageSpan` | 0.7, 0.6        | Bite damage multiplier `U(0.7, 1.3)`                                                                                                 |
| `flankLoadPenalty`                | 20 m            | Flank: target-score penalty per tiger already latched                                                                                |
| `traceFloatBudget`                | 6,000,000       | Replay: when a trace would exceed this many floats, every other frame is dropped and the interval doubles                            |
| `traceMinEvery`                   | 5 ticks (0.5 s) | Replay: starting interval between recorded frames                                                                                    |
| `eventP0Cap`                      | 262,144         | Replay: most state-changing events in the log (2 MiB); reaching it stops the log (§2.6)                                              |
| `eventP1Cap`                      | 32,768          | Replay: most cosmetic events (bite misses, failed latches) in the log (256 KiB)                                                      |
| `biteMissCoalesce`                | 1 s             | Replay: at most one logged bite miss per T-Rex per interval                                                                          |
| `latchFailCoalesce`               | 2 s             | Replay: at most one logged failed latch per tiger per interval                                                                       |
| `recoverMinTime`                  | 5 s             | Minimum time in Recover after a wound or a throw                                                                                     |
| `shockPad`                        | 6.5 m           | Morale-shock grid query padding (max per-tick displacement: 35 m/s × 0.1 s + 3 m throw); the exact 40 m distance check still applies |

Hard-coded values in the code that are not in `CONSTANTS`:

- contact margin 0.5 m;
- T-Rex movement threshold `0.8 × biteReach`;
- turn penalty ×0.5 above 60°;
- flank sidestep ±90°;
- spawn geometry (§3.1);
- individual factor bounds [0.5, 1.5] with 16 tries;
- spatial-grid cell size `L / min(128, ceil(L/10))`.

## 5. Parameters

Columns:

- **min / mode / max:** the default triangular distribution of the default species (_T. rex_, tiger); other species: [SPECIES.md](SPECIES.md).
- **Bounds:** the _T. rex_/tiger hard limits (identical to v1) enforced by `sanitizeConfig` and by the clamping of individual values.
- **Ind.:** whether per-animal variation applies.

**[speculative]** means no direct data exists, and the range is the author's judgement, chosen to be wide.

### 5.1 _Tyrannosaurus rex_

| Parameter             | Unit  | min  | mode | max  | Bounds     | Ind. | Source / rationale                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ----- | ---- | ---- | ---- | ---------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `heavy.mass`          | kg    | 5650 | 8000 | 9500 | 1000–20000 | yes  | Min ≈ Sue, 5,654 kg [Erickson 2004]. Scotty ≈ 8,870 kg [Persons 2019]. Volumetric models of large adults exceed 9 t [Hutchinson 2011]. The mode of 8 t is a central adult value. It also sets HP.                                                                                                                                                            |
| `heavy.speed`         | m/s   | 3.4  | 5.5  | 8    | 0.5–25     | yes  | Fast running is ruled out [Hutchinson & Garcia 2002]. Stress-constrained models allow walking gaits only, about 5 m/s maximum [Sellers 2017], which motivates the mode. Preferred walking is 1.28 m/s [van Bijlert 2021], so the minimum is a brisk walk. The maximum of 8 m/s leaves room for less conservative estimates. The exact numbers are judgement. |
| `heavy.turnRate`      | deg/s | 22   | 30   | 45   | 5–360      | yes  | Large rotational inertia means slow turning, about 1–2 s per 45° [Hutchinson, Ng-Thow-Hing & Anderson 2007], i.e. 22.5–45 °/s.                                                                                                                                                                                                                               |
| `heavy.biteForce`     | kN    | 8.5  | 35   | 57   | 1–150      | yes  | 8,526–34,522 N [Gignac & Erickson 2017]; 35–57 kN maximum [Bates & Falkingham 2012]. The minimum and mode follow the first study, and the maximum follows the second.                                                                                                                                                                                        |
| `heavy.biteLethality` | HP/kN | 4    | 8    | 12   | 0.1–100    | no   | **[speculative]** No data maps bite force to damage. See the calibration in §5.3.                                                                                                                                                                                                                                                                            |
| `heavy.biteInterval`  | s     | 1.5  | 2.5  | 4    | 0.2–30     | yes  | **[speculative]** Time between bite attempts: jaw cycle plus repositioning the head.                                                                                                                                                                                                                                                                         |
| `heavy.biteReach`     | m     | 4.5  | 5.5  | 6.5  | 1–15       | yes  | **[speculative geometry]** Distance from the body centre to the jaws. The skull is about 1.5 m long [Padian 2022; Carpenter & Smith 2001]. With a 2.5 m body radius, the default puts the jaws about 3 m beyond the body circle, covering skull and neck.                                                                                                    |
| `heavy.biteArc`       | deg   | 30   | 45   | 70   | 5–180      | yes  | **[speculative]** Half-angle of the frontal bite cone (§3.4). The bite is the only modelled weapon. Fossil evidence of tyrannosaur attacks is bite evidence: a healed bite on a hadrosaur [DePalma 2013] and face-biting between tyrannosaurs [Peterson 2009].                                                                                               |
| `heavy.biteAccuracy`  | p     | 0.3  | 0.5  | 0.7  | 0–1        | yes  | **[speculative]** Chance an attempt connects with a small, agile target.                                                                                                                                                                                                                                                                                     |
| `heavy.shakeRate`     | 1/s   | 0.05 | 0.12 | 0.25 | 0–10       | yes  | **[speculative]** Rate of throwing off each latched tiger; mean hold time `1/rate` is 4–20 s. There are no skin-thickness data: preserved skin shows only small scales [Bell 2017].                                                                                                                                                                          |
| `heavy.bodyRadius`    | m     | 2    | 2.5  | 3    | 0.5–8      | no   | **[speculative geometry]** The roughly 12 m long animal is modelled as a contact circle. The radius sets contact distance, the latched offset and the flank aim point.                                                                                                                                                                                       |

### 5.2 Tiger (_Panthera tigris_)

| Parameter              | Unit | min  | mode  | max   | Bounds | Ind. | Source / rationale                                                                                                                                                                                                                                  |
| ---------------------- | ---- | ---- | ----- | ----- | ------ | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pack.mass`            | kg   | 100  | 180   | 260   | 30–500 | yes  | Bengal males are about 167–261 kg and females about 116–164 kg (Chitwan data of Sunquist and Smith, via [Wikipedia: Bengal tiger], a secondary source). Wild Amur males average 176 kg [Slaght 2005]. The range covers both sexes. It also sets HP. |
| `pack.sprintSpeed`     | m/s  | 11   | 14    | 18    | 2–35   | yes  | **[speculative]** There is no peer-reviewed measurement of tiger sprint speed. Popular figures of 48–65 km/h (13–18 m/s) are unsourced. The range is set by analogy with measured wild lion locomotion [Wilson 2018].                               |
| `pack.cruiseSpeed`     | m/s  | 4    | 6     | 8     | 0.5–20 | yes  | **[speculative]** Trot or canter used beyond 60 m. It is capped at the individual's sprint speed.                                                                                                                                                   |
| `pack.sprintEndurance` | s    | 10   | 20    | 40    | 1–600  | yes  | **[speculative]** Tigers are ambush predators that make short charges [Schaller 1967]. This is the time from full stamina to exhaustion at sprint speed.                                                                                            |
| `pack.latchEndurance`  | s    | 15   | 30    | 60    | 1–1200 | yes  | **[speculative]** How long a tiger can hold on to a moving animal 20–95× its mass.                                                                                                                                                                  |
| `pack.recoveryTime`    | s    | 30   | 60    | 120   | 1–3600 | yes  | **[speculative]** Time to regain full stamina while resting. Re-engaging needs 80% of it.                                                                                                                                                           |
| `pack.latchChance`     | p    | 0.15 | 0.35  | 0.6   | 0–1    | yes  | **[speculative]** Chance a contact becomes a hold. Tiger hunting success of about 5–50% [Schaller 1967] is only a loose analogue.                                                                                                                   |
| `pack.dps`             | HP/s | 2    | 6     | 12    | 0–200  | yes  | **[speculative]** Damage rate while latched. See the calibration in §5.3.                                                                                                                                                                           |
| `pack.bleed`           | 1/s  | 0    | 0.002 | 0.005 | 0–0.1  | no   | **[speculative]** Fraction of accumulated wound HP lost per second (§3.3). Canines of about 5–7.5 cm and claws of about 8–10 cm [SDZWA] make shallow wounds relative to an animal of several tonnes, so the range starts at 0 (no bleeding).        |
| `pack.morale`          | 0–1  | 0.4  | 0.6   | 0.85  | 0–1    | yes  | **[speculative]** Initial morale. Tigers avoid injurious fights, and their usual prey is about 60–250 kg, occasionally gaur of about 1 t [Hayward 2012]. An 8 t animal is far outside that range.                                                   |
| `pack.moraleLoss`      | 0–1  | 0.03 | 0.08  | 0.15  | 0–1    | yes  | **[speculative]** Morale lost per tiger death within 40 m.                                                                                                                                                                                          |

### 5.3 Calibration notes

**Bite lethality (`heavy.biteLethality`, 4–12 HP/kN).**

- With the mode values, one bite deals `35 kN × 8 HP/kN × U(0.7, 1.3)` = 196–364 HP. A 180 kg tiger has 180 HP, so a typical hit at typical force is lethal.
- At the low end, `8.5 kN × 4 HP/kN` = 24–44 HP per hit, so several hits are needed.
- The range deliberately spans "one bite kills" to "one bite wounds". The mapping itself is **[speculative]**.

**Tiger damage rate (`pack.dps`, 2–12 HP/s).**

- Tiger bite force is about 1.2–1.5 kN [Wroe 2005; Christiansen & Wroe 2007]. Using the same lethality mapping as the T-Rex (4–12 HP/kN), one tiger bite is worth about 5–18 HP.
- At roughly one bite or claw strike every 1–2 s, that gives about 2.4–18 HP/s.
- The default triangle 2/6/12 puts the mode at a mid-lethality bite (about 11 HP) every ~1.8 s. It trims the upper tail because the wounds are shallow relative to a T-Rex.
- **[speculative]**

**Time to kill, for intuition.**

- An 8,000 HP T-Rex needs about 1,330 s of latched time from one tiger at 6 HP/s.
- With 10 tigers latched at once, that drops to about 133 s, ignoring bleeding and shake-off.
- Most tigers never achieve sustained holds, which is why tiger damage is so sensitive to `dps`, `latchChance` and `shakeRate`.

## 6. Preliminary results

These results are **indicative only**. They come from a local check of the engine (`src/sim`, `feat/3-sim-engine` at `c4d55a8`) with all defaults: seed 20261019, 500 runs, LHS, 10 T-Rex vs 100 tigers, arena 600 m, maxTime 1,200 s and CV 0.08. Different seeds or run counts will move the numbers slightly.

| Scenario                   | T-Rex win (Wilson 95%) | Tigers win | Draw | Duration p5 / p50 / p95 (s) | Tigers killed (mean) | Tigers routed (mean) | T-Rex survivors (mean) |
| -------------------------- | ---------------------- | ---------- | ---- | --------------------------- | -------------------- | -------------------- | ---------------------- |
| Morale on, flank (default) | 100% (99.2–100%)       | 0%         | 0%   | 19 / 26 / 130               | 14.1                 | 85.9                 | 10.0                   |
| Morale on, direct          | 100% (99.2–100%)       | 0%         | 0%   | 18 / 23 / 89                | 14.8                 | 85.2                 | 10.0                   |
| Morale off, flank          | 100% (99.2–100%)       | 0%         | 0%   | 155 / 332 / 672             | 100                  | 0                    | 9.99                   |
| Morale off, direct         | 100% (99.2–100%)       | 0%         | 0%   | 79 / 139 / 248              | 100                  | 0                    | 10.0                   |

- **With morale on (default)**, the T-Rex win every run, with a median battle of about 26 s. About 14 tigers are killed. The other ~86 are routed (morale shock from nearby kills plus survived bites) and leave the field. No T-Rex dies.
- **With morale off**, the tigers fight to the death and battles last a median of 140–330 s, depending on tactic. All 100 tigers die. Across 500 runs only 6 T-Rex (flank) or 2 T-Rex (direct) died in total, out of 5,000.
- `flank` lasts longer than `direct` without morale. Flankers spend more time out of bite cones, which also means more time not being killed.

Top Spearman ρ against `heavyAdvantage` (flank, 500 runs):

| Rank | Morale on (default)         | Morale off                 |
| ---- | --------------------------- | -------------------------- |
| 1    | `heavy.biteForce` +0.43     | `pack.dps` −0.50           |
| 2    | `pack.moraleLoss` +0.36     | `heavy.biteAccuracy` +0.33 |
| 3    | `heavy.biteAccuracy` +0.29  | `heavy.biteForce` +0.26    |
| 4    | `pack.dps` −0.27            | `pack.cruiseSpeed` −0.22   |
| 5    | `heavy.biteLethality` +0.26 | `pack.bleed` −0.22         |
| 6    | `pack.morale` −0.18         | `heavy.shakeRate` +0.21    |
| 7    | `pack.mass` −0.15           | `heavy.biteInterval` −0.18 |

With morale on, the remaining T-Rex HP is driven by how fast tigers are killed (bite force, accuracy, lethality) and how quickly the rest break (morale parameters). With morale off, the tiger damage rate dominates (ρ ≈ −0.5), followed by T-Rex killing efficiency. In a separate 100-run check, `pack.dps` reached ρ ≈ −0.6.

**Under the default assumptions, 10 T-Rex beat 100 tigers essentially every time.** This follows from the assumptions in §5, mainly the large mass and HP gap, a lethal bite and a modest tiger damage rate. It is not a forecast.

## 7. What would make the tigers win?

Single-change what-if checks used 100 runs each, seed 20261019, the flank tactic and otherwise default settings. They are indicative only, with confidence intervals of about ±10 percentage points.

| Change from defaults            | Morale | T-Rex win | Tigers win | Draw | Median duration | T-Rex survivors (mean) |
| ------------------------------- | ------ | --------- | ---------- | ---- | --------------- | ---------------------- |
| none                            | off    | 99%       | 0%         | 1%   | 333 s           | 9.97                   |
| `pack.dps` 10 / 20 / 40         | off    | 92%       | 8%         | 0%   | 326 s           | 8.4                    |
| `pack.dps` 20 / 40 / 80         | off    | 54%       | 46%        | 0%   | 241 s           | 4.1                    |
| `pack.bleed` 0.01 / 0.02 / 0.04 | off    | 84%       | 16%        | 0%   | 322 s           | 7.1                    |
| 300 tigers                      | off    | 78%       | 21%        | 1%   | 419 s           | 7.1                    |
| 1,000 tigers                    | off    | 0%        | 100%       | 0%   | 106 s           | 0                      |
| 1,000 tigers                    | on     | 97%       | 3%         | 0%   | 50 s            | 9.7                    |
| `pack.dps` 20 / 40 / 80         | on     | 100%      | 0%         | 0%   | 28 s            | 9.9                    |

For the tigers to have a real chance, **several** assumptions have to move together:

1. **No morale.** The tigers must fight to the death. With morale on, even 1,000 tigers rout and lose 97% of the time.
2. **And** one of the following:
   - a **much higher damage rate**, roughly 3–7× the default `dps`. That gave 8–46% tiger wins in the checks above;
   - **much stronger bleeding**, about 10× the default `bleed`;
   - **many more tigers per T-Rex**. The tigers start winning some battles at about 30 per T-Rex, and won every check run at 100 per T-Rex.
3. Lower T-Rex killing power helps the tigers as well: lower `biteForce`, `biteLethality` or `biteAccuracy`, or a longer `biteInterval`.

Everything in this section can be explored in the UI. Edit any `(min, mode, max)`, switch tactic and morale, and look at the tornado chart to see which assumption your result hinges on.

## 8. Limitations and future work

**Geometry and physics**

- 2D open field with no terrain, obstacles or vertical dimension. Tigers cannot climb or target the neck specifically.
- Bodies are circles. There is no collision between animals, so tigers can overlap each other, and so can T-Rex.
- Tigers have no facing direction. The T-Rex tail and arms play no role.

**Damage model**

- HP is a single pool per animal. Damage has no location and does not cripple: a wounded T-Rex does not slow down, and a wounded tiger fights at full strength once recovered.
- 1 HP/kg makes damage scale with mass for both species. This is a modelling convention, not a physiological law.
- Bleeding is linear in accumulated wound and never clots.

**Behaviour**

- The T-Rex has no stamina, fatigue or morale, and never flees.
- Tiger tactics are scripted heuristics with no communication or learning. Group hunting by tigers is undocumented.
- Bite accuracy, cone and interval are constant over the battle.

**Statistics**

- Individual multipliers are independent across parameters: a heavier tiger is not automatically stronger.
- LHS columns are independent. There is no correlation between, for example, T-Rex mass and bite force.
- Spearman ρ is a marginal, monotonic measure and misses interactions.
- Results for the speculative parameters (lethality, accuracy, `dps`, bleed, morale) are only as good as those guesses.

**Numerics**

- Explicit 0.1 s steps.
- Agents are updated sequentially within a tick, so index order can matter slightly.
- Nearest-neighbour searches (T-Rex → nearest free tiger, tiger → nearest T-Rex) use an expanding-ring search on uniform grids sized by area and population. Flank-mode target scoring is still a linear scan over T-Rex, once per tiger per second.
- A latched tiger's position for the bite-cone test is derived from its host's current pose, so a host that turns this tick sees its riders where they are now.

**Future work** (see also [ROADMAP.md](../ROADMAP.md))

- Sobol variance-based sensitivity indices.
- Terrain and obstacles.
- Injury effects on speed and bite.
- T-Rex fatigue.
- Correlated parameter sampling.
- Juvenile T-Rex and other predator presets.
- Calibrating `dps` and `latchChance` against documented big-cat attacks on large prey.
- A WebAssembly engine if very large battles become a bottleneck.

## 9. References

_T. rex_

- **[Erickson 2004]** Erickson G.M. et al. (2004). Gigantism and comparative life-history parameters of tyrannosaurid dinosaurs. _Nature_ 430, 772–775. <https://doi.org/10.1038/nature02699>
- **[Persons 2019]** Persons W.S., Currie P.J., Erickson G.M. (2019). An older and exceptionally large adult specimen of _Tyrannosaurus rex_. _The Anatomical Record_. <https://doi.org/10.1002/ar.24118>
- **[Hutchinson 2011]** Hutchinson J.R. et al. (2011). A computational analysis of limb and body dimensions in _Tyrannosaurus rex_ with implications for locomotion, ontogeny, and growth. _PLoS ONE_ 6(10), e26037. <https://doi.org/10.1371/journal.pone.0026037>
- **[Hutchinson & Garcia 2002]** Hutchinson J.R., Garcia M. (2002). _Tyrannosaurus_ was not a fast runner. _Nature_ 415, 1018–1021. <https://doi.org/10.1038/4151018a>
- **[Sellers 2017]** Sellers W.I. et al. (2017). Investigating the running abilities of _Tyrannosaurus rex_ using stress-constrained multibody dynamic analysis. _PeerJ_ 5, e3420. <https://peerj.com/articles/3420/>
- **[van Bijlert 2021]** van Bijlert P.A., van Soest A.J.K., Schulp A.S. (2021). Natural frequency method: estimating the preferred walking speed of _Tyrannosaurus rex_ based on tail natural frequency. _Royal Society Open Science_ 8, 201441. <https://doi.org/10.1098/rsos.201441>
- **[Hutchinson, Ng-Thow-Hing & Anderson 2007]** Hutchinson J.R., Ng-Thow-Hing V., Anderson F.C. (2007). A 3D interactive method for estimating body segmental parameters in animals: application to the turning and running performance of _Tyrannosaurus rex_. _Journal of Theoretical Biology_ 246, 660–680. <https://doi.org/10.1016/j.jtbi.2007.01.023>
- **[Gignac & Erickson 2017]** Gignac P.M., Erickson G.M. (2017). The biomechanics behind extreme osteophagy in _Tyrannosaurus rex_. _Scientific Reports_ 7, 2012. <https://doi.org/10.1038/s41598-017-02161-w>
- **[Bates & Falkingham 2012]** Bates K.T., Falkingham P.L. (2012). Estimating maximum bite performance in _Tyrannosaurus rex_ using multi-body dynamics. _Biology Letters_ 8, 660–664. <https://doi.org/10.1098/rsbl.2012.0056>
- **[Padian 2022]** Padian K. (2022). Why tyrannosaurid forelimbs were so short: An integrative hypothesis. _Acta Palaeontologica Polonica_ 67(1). <https://www.app.pan.pl/archive/published/app67/app009212021.html>
- **[Carpenter & Smith 2001]** Carpenter K., Smith M. (2001). Forelimb osteology and biomechanics of _Tyrannosaurus rex_. In Tanke D.H., Carpenter K. (eds), _Mesozoic Vertebrate Life_, Indiana University Press.
- **[Bell 2017]** Bell P.R. et al. (2017). Tyrannosauroid integument reveals conflicting patterns of gigantism and feather evolution. _Biology Letters_ 13, 20170092. <https://doi.org/10.1098/rsbl.2017.0092>
- **[DePalma 2013]** DePalma R.A. et al. (2013). Physical evidence of predatory behavior in _Tyrannosaurus rex_. _PNAS_ 110(31), 12560–12564. <https://doi.org/10.1073/pnas.1216534110>
- **[Peterson 2009]** Peterson J.E. et al. (2009). Face biting on a juvenile tyrannosaurid and behavioral implications. _PALAIOS_ 24, 780–784. <https://doi.org/10.2110/palo.2009.p09-056r>

Tiger

- **[Wikipedia: Bengal tiger]** Secondary compilation of Chitwan body-mass data (Sunquist; Smith). <https://en.wikipedia.org/wiki/Bengal_tiger>
- **[Slaght 2005]** Slaght J.C. et al. (2005). Who's king of the beasts? Historical and recent body weights of wild and captive Amur tigers, with comparisons to other subspecies. In _Tigers of Sikhote-Alin Zapovednik: Ecology and Conservation_.
- **[Wilson 2018]** Wilson A.M. et al. (2018). Biomechanics of predator–prey arms race in lion, zebra, cheetah and impala. _Nature_ 554, 183–188. <https://doi.org/10.1038/nature25479>
- **[Schaller 1967]** Schaller G.B. (1967). _The Deer and the Tiger: A Study of Wildlife in India_. University of Chicago Press.
- **[Wroe 2005]** Wroe S., McHenry C., Thomason J. (2005). Bite club: comparative bite force in big biting mammals and the prediction of predatory behaviour in fossil taxa. _Proc. R. Soc. B_ 272, 619–625. <https://doi.org/10.1098/rspb.2004.2986>
- **[Christiansen & Wroe 2007]** Christiansen P., Wroe S. (2007). Bite forces and evolutionary adaptations to feeding ecology in carnivores. _Ecology_ 88(2), 347–358.
- **[SDZWA]** San Diego Zoo Wildlife Alliance Library. Tiger fact sheet: characteristics. <https://ielc.libguides.com/sdzg/factsheets/tiger/characteristics>
- **[Hayward 2012]** Hayward M.W., Jędrzejewski W., Jędrzejewska B. (2012). Prey preferences of the tiger _Panthera tigris_. _Journal of Zoology_ 286, 221–231. <https://doi.org/10.1111/j.1469-7998.2011.00871.x>
