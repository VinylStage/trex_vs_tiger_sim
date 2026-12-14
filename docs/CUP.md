# Animal Cup model (동물 최강전)

The Animal Cup is the flagship streamer format of the 1.0 renewal: a bracket of species × count teams, played as live battles on the free engine ([design/RENEWAL-1.0.md §4.2](design/RENEWAL-1.0.md#42-flagship-format-동물-최강전--animal-cup), owner decisions R7 and R31). This document describes the **cup model** in `src/sim/cup/` (#266): brackets, seeds, deciders, the tiebreak, the cup state and the reproduction contract. It is pure and DOM-free. The curated Standard 16 and Quick 8 brackets (#272) are data in the same folder, with their all-pairs test ([§11](#11-curated-brackets)). The cup runner on `/play/` (#275, [§12](#12-cup-runner-on-play)) plays a cup through Live battle mode with match beats and next-match precompute. Its setup offers the R31 length presets with time estimates (#276, [§13](#13-length-presets)). A cup link reproduces every battle and has a bracket result card (#277, [§14](#14-cup-link-and-bracket-card)). Its banners, late-joiner strip and recap card are rules over reproducible data (#278, [§15](#15-banners-late-joiner-strip-and-recap-card)). A checkpoint in `localStorage` resumes a cup after a reload (#279, [§16](#16-checkpoint-and-resume)). In streamer mode the same runner plays on `/overlay/`, driven by `/studio/` (#313, [§17](#17-streamer-mode)).

The owner accepted the decisions of [§9](#9-decisions-not-in-the-design) and the bracket choices of [§11](#11-curated-brackets) (grouped order, _H. erectus_ left out, the rout-override rule) on 2026-11-30.

## Contents

- [1. Modules](#1-modules)
- [2. Brackets](#2-brackets)
- [3. Seeds](#3-seeds)
- [4. Deciders](#4-deciders)
- [5. Tiebreak](#5-tiebreak)
- [6. Cup state](#6-cup-state)
- [7. Battle runner](#7-battle-runner)
- [8. Reproduction contract](#8-reproduction-contract)
- [9. Decisions not in the design](#9-decisions-not-in-the-design)
- [10. Tests](#10-tests)
- [11. Curated brackets](#11-curated-brackets)
- [12. Cup runner on /play/](#12-cup-runner-on-play)
- [13. Length presets](#13-length-presets)
- [14. Cup link and bracket card](#14-cup-link-and-bracket-card)
- [15. Banners, late-joiner strip and recap card](#15-banners-late-joiner-strip-and-recap-card)
- [16. Checkpoint and resume](#16-checkpoint-and-resume)
- [17. Streamer mode](#17-streamer-mode)

## 1. Modules

| File                         | What                                                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/sim/cup/bracket.ts`     | Formats, `BRACKETS`, `bracketMatches` (play order and feeds), `battleRange`, `winsNeeded`                                     |
| `src/sim/cup/seeds.ts`       | `CUP_BATCH_RUNS`, `TIEBREAK_SALT`, `matchSeed`, `liveRunIndex`, `tiebreakCoin`, `cupCardDraw`                                 |
| `src/sim/cup/decide.ts`      | Deciders, `CupBattleResult`, `BatchCounts`, `needsBatch`, `decideBattle`, `isWinOnDecision`                                   |
| `src/sim/cup/cup.ts`         | `CupSpec`, `BattleInput`, `CupState`, `createCup`, `viewCup`, `recordBattle`, `playCup`, `replayCup`, …                       |
| `src/sim/cup/free-runner.ts` | `freeCupRunner`, `cupFreeConfig`: the real runner on the free engine                                                          |
| `src/sim/cup/curated.ts`     | `CURATED_BRACKETS`, `curatedEntries`, `entryPairs`, `meetingRound`, `FIRST_ROUND_LIMIT`, `cupPairOverride`, `cupPairProblems` |
| `src/sim/cup/event.ts`       | `isEventMatch`, `EVENT_BUFF_CARDS`, `eventCards`, `underdogSide`: event matches ([§12.4](#124-event-matches))                 |
| `src/sim/strength.ts`        | `strengthRatio`, the "전력 비율" of one trace frame, shared with the live bar (`src/ui/live-chance.ts`)                       |

The model imports from `src/sim/free/` and `src/sim/rng.ts` only; nothing in `src/sim/free/` imports the cup.

## 2. Brackets

Every format is single elimination over a power-of-two field, with one `bestOf` per round (the `f` field of the §10.3 cup payload):

| Format  | Name                                      | Entrants | Best of, by round | Battles (live decider) |
| ------- | ----------------------------------------- | -------: | ----------------- | ---------------------: |
| `std16` | 16강 기본 / Standard 16 (default, 기본)   |       16 | 1, 1, 1, 3        |                  16–17 |
| `q8`    | 8강 빠른 대진 / Quick 8 (짧게)            |        8 | 1, 1, 1           |                      7 |
| `q8bo3` | Quick 8, best of 3                        |        8 | 3, 3, 3           |                  14–21 |
| `long`  | Standard 16, best of 3 from the QF (길게) |       16 | 1, 3, 3, 3        |                  22–29 |

- Entrants meet in list order: entry `2s` against entry `2s+1` in the first round, and the winners of slots `2s` and `2s+1` in the next. A curated list therefore fixes every first-round pair, which is what the later all-pairs test (gates, rout check, first-round lopsidedness) checks.
- Matches are played strictly in `matchIndex` order: round by round, slot by slot. A best-of series plays its games back to back.
- Side A of a match is its upper feed (the lower entry index, or the winner of the lower slot).

## 3. Seeds

All randomness of a cup comes from the cup seed through `deriveSeed` and `Rng` (`src/sim/rng.ts`). Nothing reads a clock or `Math.random`.

| Value              | Derivation                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| Match seed         | `deriveSeed(cupSeed, matchIndex)` (§4.2). It is also the match config's `seed`.                         |
| Pre-match batch    | `CUP_BATCH_RUNS` = 100 runs of the match config (the "N = 100" of §10.2).                               |
| Live run of game g | The g-th distinct index drawn from `Rng(matchSeed)` over `[0, 100)`. Game 0 is the first draw.          |
| Tiebreak coin      | Draw g of `Rng(deriveSeed(cupSeed, matchIndex, TIEBREAK_SALT))`; below 0.5 is side A. Game 0 is §4.2's. |
| Card draw          | `drawCards(mv, packs, cupCardDraw(matchSeed, game, pauseIndex, rerollCount))`                           |

The live battle is a run of the same batch that gives the pre-match 예상 승률, exactly what Live battle mode replays for that config and run.

## 4. Deciders

The `d` field of the cup payload. This model runs the two deciders of R7:

- **`live`** (default, R7 (a)): one live battle decides each game, with the [tiebreak](#5-tiebreak) for a draw. A best-of-3 round plays to two wins.
- **`pick`** (selectable, R7 (d)): the streamer's or chat's opinion pick (`BattleInput.pick`, 0 or 1) decides the match. The battle still plays as commentary and is decided as in `live`; its winner is the "simulation" side of the running crowd-vs-simulation agreement score (`CupView.agreement`). The simulation never overrules the pick. One pick decides a whole match, so best-of rounds play one game.

The other design options (b) batch decides, (c) batch then live final and (e) picks then live from the semifinals are not implemented; R7 did not choose them.

## 5. Tiebreak

A live battle that ends in a draw (`FreeOutcome.Draw`: the time limit, or both sides out in the same tick, [MODEL.md §2.4](MODEL.md#24-outcomes)) is decided by `decideBattle` in this order (§4.2):

1. A decisive outcome (wipe-out or rout) wins outright (`by: 'battle'`).
2. The higher remaining-strength share at the end wins (`'strength'`): side A's share of Σ (HP fraction × mass) over the animals still fighting, the "전력 비율" of the live bar, read from the battle's last frame. Shares whose difference is at most `STRENGTH_TIE` = 1 point (|2·s_A − 1| ≤ 0.01) are a tie. A both-out draw has nobody fighting, so its share is 0.5 and it always goes on.
3. The side with more wins in the pre-match batch wins (`'batch'`). Batch draws count half to both sides, so comparing wins is the same as comparing the batch win shares.
4. An exact 50/50 batch (equal wins, for example a mirror match) goes to the seeded coin (`'coin'`).

`'strength'`, `'batch'` and `'coin'` are a win on decision, 판정승 (`isWinOnDecision`). The batch is needed only at step 3 (`needsBatch`); the runner is asked for it then, and the record keeps it so a resume or a replay does not have to run it again.

## 6. Cup state

```ts
interface CupState {
  v: 1;
  spec: { format; decider; entries: { sp; n }[]; seed; mv };
  log: { input: BattleInput; result: CupBattleResult; batch?: BatchCounts }[];
}
```

- The state is the spec plus the log of played battles, and is plain JSON (`serializeCup`, `parseCupState`). Everything else, the pairings, series scores, winners, champion, agreement score and the next battle, is derived by `viewCup`. `parseCupState` re-validates a checkpoint by replaying its records through `recordBattle`, so a tampered or truncated checkpoint gives `null`, never a broken cup.
- `mv` is fixed when the cup is created (the newest free model version by default), so a cup keeps reproducing after a newer model ships.
- `BattleInput` is what the streamer adds to a battle, the `x` entry of the §10.3 payload: the intervention log `iv` (`[tick, card, side]`), the reroll counts `rr`, the optional count override `cnt` (`[side, count]`) and, in the pick format, `pick`.
- Step API, for the asynchronous stream runner: `nextBattle(state)` gives the next `CupBattleSlot` (entrants, sides, match seed, runs, live run); `battleRequest(slot, input)` applies the inputs; `recordBattle(state, input, result, batch?)` returns the new state. `playCup(state, runner, inputs)` drives the same steps synchronously.

## 7. Battle runner

The model never runs a battle itself. It takes a `CupRunner`:

```ts
interface CupRunner {
  battle(req: CupBattleRequest): CupBattleResult; // { outcome, endReason, strengthA }
  batch(slot: CupBattleSlot): BatchCounts; // { a, b, draw }, only for step 3
}
```

`freeCupRunner()` is the real one. Its match config is `defaultFreeConfig(mv)` with the two entries as sides (`defaultSide(sp, n, mv)`), the match seed as `seed` and 100 runs, passed through `sanitizeFreeConfig` as the worker does. The battle is `simulateFreeBattle(config, row(run), run, true, { interventions })` with the log sanitized against the config, and `strengthA` is `strengthRatio` of the trace's last frame. It refuses a pair over the total count (5,500) or the work budget. It is synchronous; the stream runner will run the same steps on its workers. Tests use stubs.

## 8. Reproduction contract

The same spec and the same inputs, played by a deterministic runner, give the same log and the same winners: `replayCup(spec, cupInputs(state), runner)` equals `state`. This is what lets a cup link carry only the spec and the inputs (`x`), with the winners (`w`, `cupWinners`) kept only as a checksum (§10.3). Fewer inputs than battles give a cup in progress; more are an error.

## 9. Decisions not in the design

These choices fill gaps in RENEWAL-1.0 and are recorded in [IMPLEMENTATION_AUDIT.md](../IMPLEMENTATION_AUDIT.md) (2026-11-30 rows). The owner accepted them as implemented on 2026-11-30:

- Standard 16 plays its final as best of 3, from the 기본 row of §4.2's session budget; §4.2's bracket list does not say.
- `long` (R31 길게) is a format of its own, as in the §10.3 `f` list.
- The live run is a run of the 100-run pre-match batch; best-of-3 games use distinct runs of it.
- The tiebreak coin of game g of a series is draw g of the §4.2 coin stream.
- "Within 1%" is an absolute difference of 1 point between the two shares.
- Card draws use the match seed and the game index, not the cup seed and the match index.
- In the pick format one pick decides a whole match, even in a best-of round, and the agreement score compares the pick with the commentary battle's winner (with the tiebreak), not with the pre-match favourite.
- The count override is stored as `[side, count]`.
- Entries are placed in list order; the cup seed does not shuffle the bracket.
- Event matches (every 4th match, §4.2) are left to the cup runner item; it gives them a guaranteed buff card and does not double counts ([§12.4](#124-event-matches)).

## 10. Tests

`tests/cup.test.ts`: bracket shapes and battle counts, seeds (match seed, distinct live runs, the coin stream), every tiebreak path, best of 3, opinion picks and the agreement score, input and spec validation, a 16-entrant cup completing with a stub runner, every format completing, determinism, replay from inputs (all formats, both deciders), the JSON round trip at every step and rejected checkpoints, and a Quick 8 cup on the free engine that replays identically.

`tests/cup-brackets.test.ts`: the curated lists and their all-pairs test ([§11.4](#114-all-pairs-test)).

## 11. Curated brackets

R7 ships curated brackets only. `src/sim/cup/curated.ts` (#272) holds two entrant lists as data, each entry a free species and a count (`CupEntry`):

| List        | Formats         | Entrants |
| ----------- | --------------- | -------: |
| Standard 16 | `std16`, `long` |       16 |
| Quick 8     | `q8`, `q8bo3`   |        8 |

`curatedEntries(format)` gives a fresh copy for `createCup`. No UI, runner or link uses the lists yet; those are later M5 items.

### 11.1 Standard 16

Strength is the round-robin mean win share of an entrant against the other fifteen, draws counted half, from the [measurement](#114-all-pairs-test) (model 5).

| #   | Entrant          | Quarter | Strength | First-round match |    Favourite share | Median | Rout share |
| --- | ---------------- | ------: | -------: | ----------------- | -----------------: | -----: | ---------: |
| 0   | _T. rex_ 1       |       1 |   96.1 % | v _Utahraptor_ 12 |      88 % _T. rex_ |  279 s |     70.5 % |
| 1   | _Utahraptor_ 12  |       1 |   65.7 % |                   |                    |        |            |
| 2   | woolly mammoth 1 |       1 |   71.9 % | v buffalo 4       |       71 % buffalo |  194 s |     84.0 % |
| 3   | buffalo 4        |       1 |   70.8 % |                   |                    |        |            |
| 4   | lion 3           |       2 |   25.7 % | v tiger 3         |         51 % lions |   60 s |      100 % |
| 5   | tiger 3          |       2 |   24.3 % |                   |                    |        |            |
| 6   | hippo 1          |       2 |   50.5 % | v lion 6          |         73 % hippo |  386 s |     83.4 % |
| 7   | lion 6           |       2 |   42.1 % |                   |                    |        |            |
| 8   | _Triceratops_ 1  |       3 |   93.6 % | v _Spinosaurus_ 1 | 88 % _Triceratops_ |  211 s |     70.0 % |
| 9   | _Spinosaurus_ 1  |       3 |   81.7 % |                   |                    |        |            |
| 10  | white rhino 1    |       3 |   54.6 % | v elephant 1      |      77 % elephant |  210 s |     95.0 % |
| 11  | elephant 1       |       3 |   68.3 % |                   |                    |        |            |
| 12  | polar bear 1     |       4 |   17.3 % | v brown bear 1    |    71 % polar bear |  106 s |     96.0 % |
| 13  | brown bear 1     |       4 |   10.0 % |                   |                    |        |            |
| 14  | wolf 10          |       4 |   10.3 % | v spotted hyena 8 |        54 % wolves |   46 s |     99.8 % |
| 15  | spotted hyena 8  |       4 |   17.0 % |                   |                    |        |            |

### 11.2 Quick 8

Eight of the Standard 16 entrants in the same relative order: _T. rex_ 1, _Utahraptor_ 12, lion 3, tiger 3, _Triceratops_ 1, _Spinosaurus_ 1, polar bear 1, brown bear 1. Its first round is _T. rex_ v the raptor pack (88 %), lion 3 v tiger 3 (51 %), _Triceratops_ v _Spinosaurus_ (88 %) and polar bear v brown bear (71 %). Because it is a sub-list in the same order, every Quick 8 pair is a Standard 16 pair with the same sides, measured once. Two of its first-round matches are Simple presets (`raptors-trex`, `polar-bear-brown-bear`), and lions v tigers is `pride-five-tigers` at three a side.

### 11.3 Why these entrants and this order

**The hierarchy is steep.** Under model 5 a lone _T. rex_ beats 30 tigers (95 % of 40 runs) and 80 wolves or spotted hyenas (97–100 %; the packs flee in more than 90 % of their losses, [MODEL.md](MODEL.md#24-outcomes)). Trial runs of 40 at the preset seed. No group size within the preset limit makes every entrant even with it. The lists therefore do two things instead:

1. **Size each first-round pair to be a contest.** Counts come from the preset fixture and the CALIBRATION.md sweeps, then were measured as pairs: the raptor pack of `raptors-trex` (12) against _T. rex_; 3 lions v 3 tigers, the smaller form of `pride-five-tigers`, at 51 %; 4 buffalo against a mammoth, where herd defence ([MODEL.md §3.11](MODEL.md#311-hominin-hit-morale-and-herd-defence-free-model-5)) makes the herd the favourite at 71 %; 6 lions against a hippo (73 %); 10 wolves v 8 spotted hyenas (54 %). Lone lions and tigers were tried and dropped: a lone cat against _T. rex_ or _Triceratops_ lasts 26–29 s (median), under the preset limit of 30 s, while three of them last 36 s or more. A pride of 30 lions as _T. rex_'s opponent (72 % _T. rex_) was dropped for cost: one of its live battles took 334 ms in a loaded trial run, at the gate (a) limit.
2. **Split the two titans, group the rest by strength.** _T. rex_ and _Triceratops_ win at least 86 % against every other entrant. They lead opposite halves, so they meet only in the final (62 % _T. rex_, the `trex-triceratops` preset's documented pair), and each opens against the strongest challenger the list has for it: the raptor pack, and _Spinosaurus_ (the third strongest). Everyone else shares a quarter with animals of similar strength: the heavy herbivores and the raptors with _T. rex_, the big cats and the hippo, the rhino and elephant with _Triceratops_, the bears and canids.

The obvious alternative is standard seeding: the four strongest one per quarter and the first and fourth in one half. It was measured on the same pairs and rejected. The table gives, per round, the expected favourite share of a battle and the expected number of **contested** matches (favourite under 80 %), propagating each match's measured shares through the bracket (one battle per match, the final best of 3 as a series; cards and the tiebreak ignored):

| Order                            | Round of 16            | Quarterfinals          | Semifinals              | Final              | Contested, of 15 | Champion                                                   |
| -------------------------------- | ---------------------- | ---------------------- | ----------------------- | ------------------ | ---------------: | ---------------------------------------------------------- |
| **Chosen**                       | 6.0 of 8 · fav. 71.6 % | 1.0 of 4 · fav. 88.9 % | 0.05 of 2 · fav. 98.9 % | 0.76 · fav. 70.0 % |          **7.8** | _T. rex_ 61.9 %, _Triceratops_ 36.2 %, _Spinosaurus_ 1.3 % |
| Standard seeding (same entrants) | 4.0 of 8 · fav. 75 %   | 0.12 of 4 · fav. 97 %  | 0.04 of 2 · fav. 93 %   | 0.70 · fav. 72 %   |              4.9 | _T. rex_ 64 %, _Triceratops_ 33 %, _Spinosaurus_ 2 %       |

Spreading the strong entrants puts each of them against a much weaker quarter, so nearly every quarterfinal is foregone. Grouping by strength keeps three quarters of the round of 16 and the bears-and-canids quarterfinal contested, and still gives the final the closest pair the list has. The semifinals stay foregone either way: a titan against anyone else. A random-restart search over orders with the titans in opposite halves found nothing above 7.8. Quick 8 keeps the same idea; its semifinals are foregone (a titan against a cat or a bear) and its final contested (0.79). Expected champions: Quick 8 _T. rex_ 58.2 %, _Triceratops_ 39.2 %; `q8bo3` 66.2 % / 33.6 %; `long` 62.8 % / 35.6 %.

**One species is listed twice.** There are 16 free species and _H. erectus_ is left out: its presets are tagged thought experiment and carry a disclaimer, which does not suit a bracket of 동물 최강전. That leaves 15 for 16 places, so lions appear as two groups, 3 against 3 tigers and 6 against the hippo. Each list still holds each species and count once.

### 11.4 All-pairs test

In single elimination any two entrants can meet, in the round where their halves of the bracket join (`meetingRound(i, j)`, the highest bit of `i xor j`). `tests/cup-brackets.test.ts` therefore checks every unordered pair of each list: 120 for Standard 16 and 28 for Quick 8, all of them among the 120. Side A is always the lower entry index, as in `bracketMatches`.

**Measurement.** Each pair runs the cup's own match config (`cupFreeConfig`) at the default seed 20261019 with `CUP_BATCH_RUNS` = 100 runs, the size of the pre-match batch, and records the wins, the median duration, the rout share (`routShare`, as for presets) and the longest run. A real cup match uses its match seed instead, so its 예상 승률 differs from this row by sampling noise.

**Cache.** The rows are a committed fixture per model version, `tests/fixtures/cup-pairs-mv5.json`. A model version is frozen by its goldens ([ADR-0008](adr/0008-live-interventions-and-model-version.md)), so its rows cannot drift without a golden failing first. The default suite checks every row, recomputes the 8 first-round pairs (Quick 8's first round is part of Standard 16's) and times every pair; `CUP_PAIRS=all` recomputes all 120. A new model version or a changed list needs a new fixture (below); the test fails until it exists and covers exactly the pairs of the lists.

| Check           | Rule                                                                                                                                                                                                                                                                                                                                                                     | Result (model 5)                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Size and budget | `a.n + b.n ≤ 5,500` and `cupFreeConfig` accepts 100 runs (work budget)                                                                                                                                                                                                                                                                                                   | Largest pairs 18 animals (raptor 12 v lion 6, wolf 10 v spotted hyena 8); every pair keeps 100 runs                                            |
| Live gate (a)   | `resimGate`: the live battle × 1.5 ≤ 500 ms. Each pair's longest run of the batch, the costliest one the cup can draw, is played as `freeCupRunner` plays a live battle (with a trace), after a warm-up, best of three timings                                                                                                                                           | Every pair passes. Node, the 4 vCPU container: median 11 ms, slowest _T. rex_ v raptor 12 at 60 ms (its 817 s run) against the 333 ms limit    |
| Rout check      | As presets ([PRESETS.md](PRESETS.md#checks)): median ≥ 30 s and rout share ≤ 90 %, with a documented override (`cupPairOverride`). A one-on-one pair takes the presets' one-on-one reason; a pair with a group on either side takes the group reason, which extends the owner-accepted pride and herd overrides (2026-11-18, #230; O6, #72). Neither loosens the median. | No pair under 30 s (shortest _T. rex_ v tiger 3, 36 s). 38 of 120 pairs are over 90 % rout and pass by override: 6 one on one, 32 with a group |
| First round     | Favourite share (wins plus half the draws) **below 95 %** (`FIRST_ROUND_LIMIT`, **S**)                                                                                                                                                                                                                                                                                   | Most lopsided 88 % (_T. rex_ v raptor 12, _Triceratops_ v _Spinosaurus_); mean 71.6 % (Standard 16), 74.5 % (Quick 8)                          |
| Spread          | The two strongest entrants lead opposite halves                                                                                                                                                                                                                                                                                                                          | _T. rex_ and _Triceratops_ in both lists                                                                                                       |
| Lists           | Right size for every format, valid `createCup`, each species and count once, social groups ≤ 100 (the preset limit), Quick 8 a same-order sub-list, names free of banned words                                                                                                                                                                                           | Pass                                                                                                                                           |

Later rounds are not bounded: 75 of the 120 pairs are at or above 95/5 and 48 are 100/0 at 100 runs, 70 of them won by a dinosaur, a heavy herbivore or the raptor pack against a smaller animal. No pair is drawn in any run. The longest run of any pair is 1,932 s, under the 3,600 s time limit.

**Runtime** (the 4 vCPU container): the test file takes about 12.5 s in the default suite, about 5.7 s of it recomputing the first round and 6.9 s timing gate (a). `CUP_PAIRS=all` takes about 71 s; rewriting the fixture about 70 s.

**Not covered.** The semifinal count pick of §4.2 (`BattleInput.cnt`, a side's count within a preset range) and the doubled counts of event matches change a pair's counts; the runner items that add them check those counts against the same gates.

### 11.5 Updating the fixture

```bash
UPDATE_CUP_FIXTURE=1 npx vitest run tests/cup-brackets.test.ts
npx prettier --write tests/fixtures/cup-pairs-mv5.json
```

The variable rewrites the newest model's file only. When a model version ships, add its `cup-pairs-mv<mv>.json` and re-read §11.1 to §11.3: a list that no longer passes, or whose order no longer splits the titans, is re-curated in the same change.

## 12. Cup runner on /play/

#275, [RENEWAL-1.0 §4.2](design/RENEWAL-1.0.md#42-flagship-format-동물-최강전--animal-cup) (match beats) and §10.7 (P3 next-match batch). The cup plays on the play page itself, on the streamer's own screen. In streamer mode (M4, epic #127) the same runner plays on `/overlay/`, driven by `/studio/` ([§17](#17-streamer-mode)).

### 12.1 Opening the cup

- **동물 최강전 / Animal Cup** in the play page's header opens it over the other views, and the address becomes `/play/#cup=play` (`cupFragment` in `src/ui/link-route.ts`), so a reload or a copied address opens the cup again. **나가기 / Leave** returns to the simulator. When the page opened the cup itself (from that header link, or by Back / Forward onto a cup entry), Leave steps back in the history to the simulator's entry, so its settings and view come back and the browser's Back then leaves `/play/` instead of showing the same simulator again; the browser's own Back from the cup does the same (#342, audit F-15). When the page was loaded on a cup address, Leave returns to Simple mode and drops the fragment (`cupExitHistory` in `src/ui/link-route.ts`). A fragment holding `cup=` counts as app state, so the lobby forwards `/#cup=play` to the play page like any settings link ([SHARING.md](SHARING.md#link-routing)).
- The cup is a lazy chunk of its own (`src/ui/cup/`: `cup-mode.ts`, `cup-model.ts`, `bracket-view.ts`, `cup-words.ts`, `cup.css`), loaded on the first click (warmed on hover), so the `/play/` startup budget only carries the site nav link (#340). Its words ship in the chunk in both languages (`cup-words.ts`); species and team names still come from the dictionaries.
- **Setup.** The length ([§13](#13-length-presets): 짧게 `q8`, 기본 `std16`, 길게 `long`, or the variant `q8bo3`; each plays its curated list, [§11](#11-curated-brackets)), the decider (`live`, or the opinion pick `pick`, [§4](#4-deciders)) and a fresh cup seed (`crypto.getRandomValues`). The bracket preview shows every entrant with its species icon (#172).

### 12.2 Beats

Every beat runs a countdown on screen and ends by itself, so a cup plays to the end with nothing but the streamer's card picks; **바로 시작 / Start now** and **다음 경기 / Next match** cut a beat short. Lengths are `BEAT_MS` in `cup-model.ts` (**S**, from §4.2's table):

| Beat                 | Default | Shows                                                                                                                                                               | Engine work                                                                    |
| -------------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Prep                 |       – | Only when the match's batch is not ready yet (the first match): a progress bar over the 100 runs                                                                    | This match's batch (P1)                                                        |
| Intro and prediction |    30 s | Round and match, both teams with icons, 예상 승률 from the batch, the event note, in the pick format the two pick buttons, the countdown                            | The live battle on the live worker (P0), its live chance (P2); next batch (P3) |
| Battle               |       – | Live battle mode, embedded: the replay at auto speed, the chance bar, captions                                                                                      | Trace playback; next batch (P3)                                                |
| Card pause           |    20 s | Live battle mode's offer with a countdown; when it runs out the battle goes on without a card                                                                       | What-if shifts (P1), re-simulation (P0)                                        |
| Result               |    15 s | Winner (or the series score), 판정승 and the tiebreak step only for a drawn battle, in the pick format the pick against the battle's winner and the agreement score | –                                                                              |
| Recap                |    10 s | The bracket as it stands and the next match                                                                                                                         | Next batch (P3)                                                                |
| Champion             |       – | The champion, the agreement score (pick format), the bracket, **새 대회 / New cup**                                                                                 | –                                                                              |

In the pick format the intro does not end without a pick: at zero it says so and waits. When the battle is not simulated yet as the intro ends, the cup waits for it (beat `wait`). The root element carries the beat as `data-beat`, which the dry run reads ([§12.5](#125-dry-run)).

### 12.3 Battles through Live battle mode

Each battle is a battle of Live battle mode (`createLiveMode({ embedded: true })`, `LiveMode.cup`), so it is the same replay, card pause, gates and live bar. The cup supplies:

- **The battle.** `cupFreeConfig(battleRequest(slot, input))` and the slot's live run ([§3](#3-seeds)): exactly what `freeCupRunner` plays, on the warm live worker.
- **Cards.** Drawn with the match seed and the game of the match (`cupCardDraw`), the realistic pack only (the what-if pack is not offered in a cup), one card pause per battle as in Live battle mode. An event match uses `eventCards` ([§12.4](#124-event-matches)).
- **The result.** `outcome` and `endReason` of the run's summary, and `strengthA` = `strengthRatio` of the trace's last frame (after a card, the spliced trace ends with the re-simulated frames). The input is the card log as `[tick, card, side]` tuples, `rr` = the reroll count of the one pause when an offer was shown, and the pick. `recordBattle` decides the game, the series and the tiebreak; the runner never decides anything itself.
- **What embedding hides.** Close, New battle, Start (the beats start the battle), the what-if pack switch, the share button and Live battle mode's own banners.

### 12.4 Event matches

§4.2: "every 4th match is an event match with a guaranteed underdog-buff card". `isEventMatch(matchIndex)`: matches 3, 7, 11 of Standard 16, match 3 of Quick 8 (play order from 0). Its offer is the normal draw; if that holds no one-side buff (`EVENT_BUFF_CARDS`: 숨 고르기, 응원 함성, 집중력, 괴력, 아드레날린, 재정비), its last card is replaced by an eligible one drawn from `Rng(deriveSeed(cardDrawSeed(d), 0, EVENT_SALT))`, so a link reproduces the offer from the seed. The intro names the underdog (fewer batch wins). The streamer still chooses the side, as for every one-side card.

**Not applied: doubled counts.** §4.2 doubles the counts of an event match "only when neither side is a social species and the doubled match still passes the work budget and both live gates". The live gates are measured on the viewer's machine, so the doubled match would differ between machines and a cup link could not reproduce it. Every event match therefore keeps the curated counts.

### 12.5 Dry run

The acceptance run of #128: a Standard 16 cup on the live decider, played to the champion in Chromium (Playwright) at the default beat lengths, with only streamer card picks (the first card button of every offer, 5 s into the pause). The script (`m5/drive.cjs` in the agent scratchpad, Playwright only, no project dependency) records every `data-beat` change with its time.

Run on 2026-11-30 against the #275 build served with the production headers (CSP and Trusted Types), Chromium 1366 × 900, the 4 vCPU agent container; other browser checks ran on the same machine during part of it. Cup seed drawn fresh; champion _Triceratops_ 1.

| Measure                         | Value                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Battles / card picks            | 17 / 17 (16 matches, the final went to three games), champion reached, no page errors                                      |
| Session, first prep to champion | **38.8 min** (setup and ceremony not included)                                                                             |
| **Battle share**                | **56.0 %** of the session in battle playback; 60.1 % with the card pauses and re-simulations                               |
| **Longest static stretch**      | **0.42 s** (a re-simulation after a card); no `wait` beat occurred                                                         |
| Intro and prediction            | 510 s in 17 beats (30.0 s each: the live battle was always ready before the countdown ended)                               |
| Battle playback                 | 1,302 s; per battle 62–94 s, mean 77 s                                                                                     |
| Card pause                      | 93 s in 17 pauses (picked 5 s in; at most 5.7 s)                                                                           |
| Result / recap                  | 255 s (15 s each) / 160 s (10 s each, 16 recaps)                                                                           |
| Prep                            | 2.2 s in all: only the first match's batch (2.1 s with a progress bar); every later batch was ready from the P3 precompute |

The longest stretch without a countdown or motion is far under §4.1's 8 s. About 44 % of the session is frozen (intro, result, recap), close to §4.2's "about half". A battle plays for 77 s on average rather than the 45–60 s of §4.4's auto speed: Live battle mode re-paces the rest of the battle after a card (`autoSpeed` of the remaining time), so a battle with a card runs about 20–25 s longer. The length estimates ([§13](#13-length-presets)) take that into account.

`m5/drive.cjs --bracket std16 --format std16 --decider live --pickDelay 5000` reproduces the run; `m5/analyze.py` turns its log into this table.

### 12.6 Decisions

These fill gaps in the design and are recorded in [IMPLEMENTATION_AUDIT.md](../IMPLEMENTATION_AUDIT.md) (2026-11-30, #275):

- The cup runs on `/play/` behind `#cup=play` until the M4 overlay exists.
- Beats end by themselves (countdowns of 30, 20, 15 and 10 s); a card pause that runs out continues without a card. The card pause shows **시간 제한 끄기 / Turn off the timer** next to **카드 없이 계속**: it stops that battle's 20 s countdown, the status line says so (a polite live region), and the pause then waits for a pick or a skip (#345, audit F-19, WCAG 2.2.1). A studio's hold and release do not restart a countdown the viewer turned off.
- One card pause per battle, as in Live battle mode; §4.2's two cards for the quarterfinals and semifinals are not added.
- The realistic pack only; the what-if pack is not offered in a cup.
- The semifinal count pick (`cnt`) has no control yet; the model and the link carry it.
- Event matches guarantee a buff card and keep their counts ([§12.4](#124-event-matches)).
- The next match's batch runs at P3 for both candidate pairs when the match being played decides one of its sides.

## 13. Length presets

#276, owner decision R31 ([RENEWAL-1.0 §4.2](design/RENEWAL-1.0.md#42-flagship-format-동물-최강전--animal-cup) "Session time budget"). The setup's first choice is the length; each preset is one format and plays that format's curated list. The label shows the estimate ("기본 · 약 44분"), never a promise, and a note under the choices says so.

| Preset (`LENGTH_PRESETS`) | Format  | List        | Battles (live) | Live decider | Opinion pick | §4.2 estimate |
| ------------------------- | ------- | ----------- | -------------: | -----------: | -----------: | ------------: |
| 짧게 / Short              | `q8`    | Quick 8     |              7 |   **21 min** |       21 min |        15 min |
| 기본 / Standard (default) | `std16` | Standard 16 |   16–17 (16.4) |   **44 min** |       41 min |     39–41 min |
| 길게 / Long               | `long`  | Standard 16 |   22–29 (23.1) |   **60 min** |       41 min |        60 min |
| 8강 3판 2선승 / variant   | `q8bo3` | Quick 8     |   14–21 (15.8) |   **42 min** |       21 min |        28 min |

**How the estimate is computed** (`estimateCup` in `src/ui/cup/cup-estimate.ts`):

1. **Who plays whom.** Every match's two sides are probabilities over the entries, propagated through the bracket with each pair's measured one-battle share from the all-pairs fixture ([§11.4](#114-all-pairs-test), model 5, 100 runs per pair; draws count half). A best-of-3 series is won with q²(3 − 2q) and lasts 2 + 2q(1 − q) battles. Cards and the tiebreak are ignored.
2. **One battle.** Its pair's **median measured duration**, played as Live battle mode plays a battle with a card: the part before the pause (at 40 % of the battle, `PAUSE_FALLBACK`) at the auto speed of the whole battle (`autoSpeed`: the replay step closest to 52.5 real seconds, 0.5×–16×), the rest at the auto speed picked again for the remaining time after the card, plus the two slow moments (first contact and the decisive moment, +2 s real). That is 60–85 real seconds for most pairs; the dry run measured 62–94 s, mean 77 s ([§12.5](#125-dry-run)).
3. **Beats.** Each battle adds intro 30 s, result 15 s and recap 10 s, and half the card pause's 20 s countdown for a typical pick (**S**; the dry run's picks took 5 s) ([§12.2](#122-beats)). The prep beat and waits are not counted (the dry run had 2 s of them).
4. **Session.** 2 min setup and 2 min for the champion, as in §4.2's table.

The page shows the rounded minutes and the expected battles from the table `CUP_LENGTHS`; `tests/cup-lengths.test.ts` recomputes both from the fixture and fails when a list, a beat length or the measurement changes without the table. A new model version's fixture therefore updates the estimates in the same change.

**Against the dry run and §4.2.** The dry run's Standard 16 cup took 38.8 min for 17 battles without setup and ceremony, 2.3 min per battle; the estimate's 44 min is 16.4 battles at 2.4 min plus 4 min. Standard and Long are close to §4.2's estimates. Short (21 against 15 min) and the variant (42 against 28 min) are longer: §4.2 gave Quick 8 shorter beats (1.4–1.6 min per battle), while the runner uses the same beats for every preset. The expected battle counts are close to the design's (variant 15.8 against 17.5: the measured Quick 8 pairs are lopsided after the first round, so most later series end 2–0). Shorter beats for 짧게 would be a later change of `BEAT_MS`.

## 14. Cup link and bracket card

#277. The payload, its validation and its versioning are in [SHARING.md, Cup links](SHARING.md#cup-links); this section is what it means for the cup.

- **What reproduces.** The [reproduction contract](#8-reproduction-contract) made concrete: the link carries the spec and every battle's inputs (`x`), and the battles are re-simulated from them. The winners `w` are only a checksum, compared after the replay. Anything the runner adds that is not derived from the seed would have to be in `x`; the event-match offer and the live run are derived, so they are not.
- **Rules version `cv`.** The cup reproduces under more than the engine: `CUP_BATCH_RUNS` (the live run is a run of that batch), the derivation of the match seed, the live run and the coin, the tiebreak's order and `STRENGTH_TIE`, the bracket shapes, and the event-match rule. They are cup rules version 1. A change to any of them is a new `cv`, and a build keeps every older `cv` it can replay, as model versions are kept (ADR-0008).
- **Opening a link** re-simulates each battle on the live worker, in order, through `recordBattle`; a drawn battle near even asks for the batch, as in play. The check is the whole bracket at once: every winner equal to `w`, or the "다릅니다" notice.
- **Bracket view** (`src/ui/cup/bracket-view.ts`): one column per round on wide screens, stacked on narrow ones, each match with both teams, their species icons (#172, decorative) and the series score; the winner bold with a check mark. In a link, a played match is a button that replays its battles.
- **Bracket result card** (`src/ui/cup/cup-card.ts`): the result card's sizes, palette, fonts and safe zones; brand, title, the list and format, the champion, then the last rounds that fit (story: the last three, square: the last two) with each winner marked, the disclaimer and the domain. No species icons, like every share card (docs/ICONS.md). It is drawn from `w`, so the result page never simulates.

## 15. Banners, late-joiner strip and recap card

#278, [RENEWAL-1.0 §4.4](design/RENEWAL-1.0.md#44-pacing-upsets-and-comebacks). The cup's banners are rules over data the cup reproduces from its link: the match's pre-match batch, the battle's trace and the same run without its cards. None reads anything timed on the viewer's machine, so a cup link gives the same banners on every machine. Live battle mode's own banners read its live chance bar, whose checkpoints and branches the gates choose per machine; the embedded battle hides them.

### 15.1 Triggers

`src/sim/cup/banners.ts`, thresholds **S**:

| Banner                                | Fires on                        | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UPSET** (이변)                      | the battle that decides a match | The match winner's share of the match's pre-match batch (`CUP_BATCH_RUNS` = 100 runs of the match config; wins plus half the draws, `batchShare`) is **under 30 %** (`UPSET_SHARE`, §4.4's "under 30%"). In the pick format the winner is the picked side.                                                                                                                                                                                                                                                  |
| **COMEBACK** (역전)                   | every battle                    | At one of 7 checkpoints (frames at j/8 of the trace, j = 1…7, the start and the end left out; `COMEBACK_CHECKPOINTS` = 8), the battle winner's **condition** was at least **0.2** (`COMEBACK_GAP`) below the loser's. A side's condition is its fighting strength, Σ (HP fraction × mass) over its animals not fled or incapacitated (`sideStrength`, the two sums of the "전력 비율"), divided by its own in the first frame. The battle winner is the side the battle was decided for, tiebreak included. |
| **CARD SWING** (카드가 판도를 바꿨다) | a battle with at least one card | The same run of the same match config **without its cards** is decided (`decideBattle`, tiebreak included) for the other side.                                                                                                                                                                                                                                                                                                                                                                              |

**Why these and not §4.4's wording.** §4.4 defines COMEBACK on the live win chance ("dropped below 20% at some checkpoint") and CARD SWING on the what-if shift (§4.3: 15 points or more). Both come from batches whose size the gates set from the viewer's machine (the chance bar falls back to the 전력 비율 when they do not fit; the what-if runs shrink), so they would differ between machines and a link could not reproduce them. Condition rather than the strength share, because a small pack beating a giant starts with a small share: that is an upset, not a comeback. PHOTO FINISH is not a cup banner.

**Cost.** UPSET uses the batch the match already has. CARD SWING needs one extra re-simulation on the live worker after a battle with cards (the same cost as the battle). In a link view the banners of a match are computed when the match is selected, before its first battle plays.

### 15.2 Where they show

- **Result beat**: the banners of the battle under the winner line.
- **Recap card** (`recapCard`): "방금 경기 / Just played" with the match, the winner and the battle's length, 판정승 when it was one, its banners, then the next match and its 예상 승률 once its batch (computed ahead at P3) is ready.
- **Link view**: next to each game button of the selected match.

### 15.3 Late-joiner strip

A line under the disclaimer for viewers who join mid-stream, rebuilt on every beat (`renderStrip`): "동물 최강전 · {round and match} · {A} vs {B}" (a best-of series as "{A} 1 : 0 {B}") " · {n}경기 치름 · 직전 승자 {team}". Shown from the first match to the last result; hidden in the setup, the champion beat and a link view.

## 16. Checkpoint and resume

#279, RENEWAL-1.0 §11 M5 ("`localStorage` with try/catch"). `src/ui/cup/cup-store.ts`.

- **What is stored.** One `localStorage` key, `trexsim.cup`: `{"v":1,"state":<CupState>}`, the model's state ([§6](#6-cup-state): the spec and the log of played battles with their inputs and results). Nothing else: batches, banners and the beat are derived again. Viewer names are never stored (none exist yet; R9 keeps them out of links and the checkpoint alike).
- **When.** Written when a cup starts and after every recorded battle; removed when the champion is shown or the streamer picks **새로 시작 / Start over**. **나가기 / Leave** keeps it, so the cup can be resumed later. A cup link (`#cup=<payload>`) never reads or writes it.
- **Resume.** Opening the cup (the site nav link to `#cup=play`, or that address after a reload) reads the key. A valid checkpoint offers **이어하기 / Resume** and **새로 시작 / Start over** with the length, the battles played, the next match and the bracket. Resume continues at the next battle: its batch is computed again, and a battle that was playing when the page went away starts again from its intro. The state is the model's, so the resumed cup reproduces the same results and its link is the same as if it had never stopped.
- **Corrupt or old.** `readCheckpoint` re-validates the stored text: the envelope version, then `parseCupState`, which checks the state version and the spec (a model version this build does not run fails `isCupSpec`) and replays every record through `recordBattle`. Anything that fails is reported as unreadable, never half-loaded: the page says the saved cup cannot be read and offers only **새로 시작**, which removes it. A different envelope version is never migrated in place.
- **Blocked storage.** Every access is inside try/catch (`localStorageOrNull`); with storage blocked or full the cup plays as before and simply cannot be resumed.
- **Tests.** `tests/cup-store.test.ts` (round trip, corrupt JSON, other versions, a record that does not validate, too many battles, a newer model, blocked storage); the browser check in the #279 PR plays part of a cup, reloads, resumes and finishes it.

## 17. Streamer mode

#313, RENEWAL-1.0 §3.3 and §10.7. `src/stream/` and the `remote` option of `src/ui/cup/cup-mode.ts`.

- **Two pages, one runner.** `/overlay/` (`/en/overlay/`) runs the same cup runner as `/play/`, with `remote` set. It is the only page that computes: batches, the live battle, the card what-if numbers and re-simulations all run on its workers (`min(cores − 2, 6)` batch workers, `streamPoolSize`). `/studio/` (#314) holds the cup state, checkpoints it and sends commands; it runs no simulation.
- **Channel.** `BroadcastChannel('tvt-stream')`, typed and versioned in `src/stream/protocol.ts` (#312). The studio sends `session {state}` (the cup as recorded) and `command {battleIndex, cmd}`; the overlay sends `hello` (on load, and when it missed messages), `status` (beat, countdown, hold, the card offer, the opinion pick) and `result` (each finished battle's input, result and the batch when the tiebreak used it). Every message is validated on receipt; a command for another battle is ignored.
- **Session.** On `session` the overlay plays the battle at `state.log.length`. The same cup at the same battle goes on undisturbed, so the studio can resend its state at any time; any other state starts that battle again from its intro, as a resumed checkpoint does ([§16](#16-checkpoint-and-resume)). In remote mode the runner shows no setup and writes no checkpoint of its own.
- **Commands.** `advance` ends the beat now (the intro starts the battle, the result goes to the recap, the recap to the next match, a card pause goes on without a card). `hold` freezes the beat timers until `release`: the running countdown stops, and every countdown or card pause that starts while held waits at its full length. `card {card, side}`, `reroll` and `skip` answer the card offer, the same choices its buttons give; `pick {side}` is the opinion pick (decider `pick`). A command that does not fit the beat on screen does nothing.
- **Broadcast layout** (`src/stream/overlay.css`). A 1920×1080 logical canvas scaled to the window and letterboxed, 5 % safe margins, headlines and win percentages at 64 px, body text at 32 px, the disclaimer at 24 px always on in the bottom margin. During a battle the arena sits on the left at the full height left under the matchup, with the chance bar, caption and the card offer (three cards side by side, each side's what-if shift under it) on the right. The recap and the champion replace the arena with the bracket. The runner's own buttons and toasts are hidden. Background: dark by default, transparent inside OBS (`window.obsstudio`), or `?bg=dark|transparent|chroma`.
- **Studio** (`/studio/`, `/en/studio/`, #314; `src/stream/studio.ts`, state in `studio-model.ts`). The setup offers the same length presets and deciders as `/play/`. "방송 화면 열기" opens `/overlay/` in a popup named `tvt-overlay` (1280×720); a plain link with the same target is the fallback when the browser blocks the popup. The studio sends `session` when a cup starts or resumes, when the overlay says `hello`, and when the inbox asks for a resync. A `result` for the battle at `state.log.length` is recorded through `recordBattle` (`applyResult`); a result for a battle ahead of the state, or one the model rejects, makes the studio send its session again, so the overlay restarts that battle from the studio's state; an already recorded battle is ignored. The buttons send `advance` (labelled for the beat: start the battle, go to the recap, next match), `hold`/`release`, the card offer's choices (`cardSides`: one button for a card on both sides, one per team otherwise), `reroll`, `skip` and, with the opinion-pick decider, `pick` during the intro. Commands carry the battle index of the last status, so `advance` on a result reaches the battle just recorded.
- **Link state.** The overlay repeats its last status every `HEARTBEAT_MS` (2 s), since it only reports changes and a battle can run 30 s without one. The studio shows "connected" while any message arrived within `LINK_TIMEOUT_MS` (5 s), and "not answering" after that; a repeated status only refreshes the link and does not restart the studio's countdown.
- **Session-start check** ("방송 전 점검", #315, RENEWAL-1.0 §10.7; `src/stream/check.ts`, arithmetic in `check-model.ts`). The studio's **점검 시작** sends `check`; it is enabled only while no cup runs and the overlay answers. The overlay runs it only while no battle is on screen (`data-beat` setup, champion, link or error; otherwise it answers `busy`) and reports `running`, then `done` or `failed`. On its own workers, with OBS running:
  - **Warm-up.** Every batch worker runs 2 runs of the typical reference battle, so no cold worker is timed; the warm solo timing sizes the measured range to about 0.6 s on one worker (4–100 runs, **S**).
  - **Load factor.** One worker runs the range alone, then all workers (`streamPoolSize`) and half of them each run the same range at once. `c_obs` = parallel time ÷ solo time, the factor gate (b) multiplies a battle's own run time by ([`live-gates.ts`](../src/ui/live-gates.ts)); clamped to 1–8. Until a check runs, the gates use the default 1.3.
  - **Worker count.** Throughput is workers ÷ factor. The overlay keeps the fewest workers within 95 % of the best measured throughput (**S**), which leaves OBS the most room (`Scheduler.resize`).
  - **Reference battles.** Polar bear v brown bear (run 6), lion 3 v tiger 3 (run 68) and _T. rex_ v raptor 12 (run 72): each pair's longest run in the all-pairs fixture ([§11.4](#114-all-pairs-test)), timed twice on the live worker. Each time goes through `planLiveCards` with the measured factor and worker count.
  - **Verdict.** All three keep their effect numbers (`ok` or `reduced`): "이 PC에서 변수 카드: 모든 대결에서 가능". The light and typical ones: "대부분의 대결에서 가능". Only the light one: "작은 대결에서만 효과 숫자까지 가능". None: "효과 숫자를 계산할 여유가 없음". When the heaviest is cut further, a second line says how (no effect numbers, pre-battle cards only, or no cards). The details line gives the worker count, the factor and the three times.
  - The setting lasts as long as the overlay page; reopening it returns to the defaults, and the studio says so. The check is not logged or stored.
  - **Measured** in the 4 vCPU agent container (Chromium, no OBS, 2 batch workers): 1.2–2.4 s per check, factor 1.49–1.78, reference times 18–23 / 60–95 / 128–165 ms; the verdict was "most" in one run and "small battles only" in two, because the typical battle sits near gate (b)'s limit on that machine.
- **Stored session and log** (`trexsim.stream`). The studio stores `{v: 1, state, log}` after every recorded battle, command, beat change and link change; on load it offers to resume (the overlay restarts the battle in progress from its intro) or start over. The state is re-validated by replay as in [§16](#16-checkpoint-and-resume); a malformed log line is dropped, not the cup. The session log (at most 2,000 lines) holds wall-clock times of beat starts, commands, results, the champion and link changes: the data G1 computes the longest static stretch and the battle share from (RENEWAL-1.0 §4.7). The page shows the last 50 lines; "기록 복사" copies all of them as `HH:MM:SS  text` lines. A finished cup stays stored until a new one starts, so the log can still be copied after the stream. Ending a cup early only returns to the setup; the overlay keeps the old cup on screen until the next `session`.
- **Not yet.** Hotkeys (#316) and the setup guide (#317). One studio per browser: two studio tabs would both answer the overlay. The thought-experiment tag (§3.3) has no case yet: no curated bracket has _H. erectus_ ([§11](#11-curated-brackets)).
- **Tests.** `tests/stream-protocol.test.ts` (messages, sequencing, a real channel round trip), `tests/stream-overlay.test.ts` (background, scale, worker count), `tests/stream-studio.test.ts` (recording results, the stored session, the log, the link state, card sides, countdown) and `tests/stream-check.test.ts` (the check's arithmetic, the reference battles against the fixture, the check messages, the verdict, the runner's sequence on a fake pool). The overlay is a DOM shell: the #313 PR's browser check drove one battle of a Quick 8 cup from a stub studio (hold, advance, a card on one side, the result back to the studio). The #314 PR's browser check ran the real studio with the overlay in its popup: a Quick 8 battle with hold, release, advance and a card on both sides, the result recorded and stored, the next match, a studio reload and resume, and the link reported lost after the overlay window closed. The #315 PR's browser check ran the check from the real studio and overlay, in Korean and English: the button waits for the overlay, the verdict and details appear, the button is off during a cup, and a check with an old battle still on the overlay answers busy.
