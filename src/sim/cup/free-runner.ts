import { DT } from '../engine.ts';
import {
  FREE_LIMITS,
  defaultFreeConfig,
  defaultSide,
  freeMaxRunsFor,
  sanitizeFreeConfig,
  type FreeConfig,
} from '../free/config.ts';
import { buildFreeDesign } from '../free/design.ts';
import { FreeOutcome, simulateFreeBattle } from '../free/engine.ts';
import { sanitizeInterventions, type Intervention } from '../free/interventions.ts';
import { runFreeChunk } from '../free/montecarlo.ts';
import { designRow } from '../sampling.ts';
import { strengthRatio } from '../strength.ts';
import type { CupBattleRequest, CupBattleSlot, CupRunner } from './cup.ts';
import type { BatchCounts, CupBattleResult } from './decide.ts';

/**
 * The real battle runner: the free engine under the cup's model version. A cup battle is the
 * free default config of that version with the two entries as sides, the match seed as `seed` and
 * `runs` runs; the live battle is run `run` of it, exactly what Live battle mode replays for that
 * config and run (`replay-free` in `src/workers/sim.worker.ts`). Synchronous, for tests, scripts
 * and a worker; the stream runner calls the worker instead.
 */

/** The match config of a slot. Throws if the pair is over the total count or the work budget. */
export function cupFreeConfig(slot: CupBattleSlot): FreeConfig {
  const [a, b] = slot.sides;
  if (a.n + b.n > FREE_LIMITS.totalCount) throw new RangeError('pair over the total count');
  const c: FreeConfig = {
    ...defaultFreeConfig(slot.mv),
    sides: [defaultSide(a.sp, a.n, slot.mv), defaultSide(b.sp, b.n, slot.mv)],
    seed: slot.seed,
    runs: slot.runs,
  };
  if (freeMaxRunsFor(c) < slot.runs) throw new RangeError('pair over the work budget');
  return sanitizeFreeConfig(c);
}

const toInterventions = (req: CupBattleRequest, config: FreeConfig): Intervention[] =>
  sanitizeInterventions(req.iv, Math.round(config.maxTime / DT), config.mv, config);

export function freeCupRunner(): CupRunner {
  return {
    battle(req: CupBattleRequest): CupBattleResult {
      const config = cupFreeConfig(req);
      const row = designRow(buildFreeDesign(config), req.run);
      const interventions = toInterventions(req, config);
      const { summary, trace } = simulateFreeBattle(config, row, req.run, true, { interventions });
      if (!trace) throw new Error('engine returned no trace');
      return {
        outcome: summary.outcome,
        endReason: summary.endReason,
        strengthA: strengthRatio(trace, trace.frames.length - 1),
      };
    },
    batch(slot: CupBattleSlot): BatchCounts {
      const config = cupFreeConfig(slot);
      const counts = { a: 0, b: 0, draw: 0 };
      for (const s of runFreeChunk(config, buildFreeDesign(config), 0, config.runs)) {
        if (s.outcome === FreeOutcome.A) counts.a++;
        else if (s.outcome === FreeOutcome.B) counts.b++;
        else counts.draw++;
      }
      return counts;
    },
  };
}
