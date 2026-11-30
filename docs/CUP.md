# Animal Cup model (동물 최강전)

The Animal Cup is the flagship streamer format of the 1.0 renewal: a bracket of species × count teams, played as live battles on the free engine ([design/RENEWAL-1.0.md §4.2](design/RENEWAL-1.0.md#42-flagship-format-동물-최강전--animal-cup), owner decisions R7 and R31). This document describes the **cup model** in `src/sim/cup/` (#266): brackets, seeds, deciders, the tiebreak, the cup state and the reproduction contract. It is pure and DOM-free. The cup runner with match beats, the curated brackets, the length presets, the cup link, the banners and checkpoint storage are later M5 items (epic #128) that build on it.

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

## 1. Modules

| File                         | What                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `src/sim/cup/bracket.ts`     | Formats, `BRACKETS`, `bracketMatches` (play order and feeds), `battleRange`, `winsNeeded`               |
| `src/sim/cup/seeds.ts`       | `CUP_BATCH_RUNS`, `TIEBREAK_SALT`, `matchSeed`, `liveRunIndex`, `tiebreakCoin`, `cupCardDraw`           |
| `src/sim/cup/decide.ts`      | Deciders, `CupBattleResult`, `BatchCounts`, `needsBatch`, `decideBattle`, `isWinOnDecision`             |
| `src/sim/cup/cup.ts`         | `CupSpec`, `BattleInput`, `CupState`, `createCup`, `viewCup`, `recordBattle`, `playCup`, `replayCup`, … |
| `src/sim/cup/free-runner.ts` | `freeCupRunner`, `cupFreeConfig`: the real runner on the free engine                                    |
| `src/sim/strength.ts`        | `strengthRatio`, the "전력 비율" of one trace frame, shared with the live bar (`src/ui/live-chance.ts`) |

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

These choices fill gaps in RENEWAL-1.0 and are recorded for the owner in [IMPLEMENTATION_AUDIT.md](../IMPLEMENTATION_AUDIT.md) (2026-11-30 rows):

- Standard 16 plays its final as best of 3, from the 기본 row of §4.2's session budget; §4.2's bracket list does not say.
- `long` (R31 길게) is a format of its own, as in the §10.3 `f` list.
- The live run is a run of the 100-run pre-match batch; best-of-3 games use distinct runs of it.
- The tiebreak coin of game g of a series is draw g of the §4.2 coin stream.
- "Within 1%" is an absolute difference of 1 point between the two shares.
- Card draws use the match seed and the game index, not the cup seed and the match index.
- In the pick format one pick decides a whole match, even in a best-of round, and the agreement score compares the pick with the commentary battle's winner (with the tiebreak), not with the pre-match favourite.
- The count override is stored as `[side, count]`.
- Entries are placed in list order; the cup seed does not shuffle the bracket.
- Event matches (every 4th match, §4.2) are left to the cup runner item.

## 10. Tests

`tests/cup.test.ts`: bracket shapes and battle counts, seeds (match seed, distinct live runs, the coin stream), every tiebreak path, best of 3, opinion picks and the agreement score, input and spec validation, a 16-entrant cup completing with a stub runner, every format completing, determinism, replay from inputs (all formats, both deciders), the JSON round trip at every step and rejected checkpoints, and a Quick 8 cup on the free engine that replays identically.
