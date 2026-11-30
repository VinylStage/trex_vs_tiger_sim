import { FREE_FRAME_STRIDE, FreeState, type FreeTrace } from './free/engine.ts';

/**
 * "전력 비율" of one frame: side A's share of Σ (HP fraction × mass) over the animals still
 * fighting (not fled, not incapacitated). 0.5 when neither side has any. A strength share, not a
 * probability. The live bar's fallback (`src/ui/live-chance.ts`) and the cup tiebreak
 * (`src/sim/cup/`, RENEWAL-1.0 §4.2) read the same measure.
 */
export function strengthRatio(trace: FreeTrace, frameIndex: number): number {
  const f = trace.frames[frameIndex];
  if (!f) return 0.5;
  const nA = trace.counts[0];
  const n = nA + trace.counts[1];
  const sum = [0, 0];
  for (let i = 0; i < n; i++) {
    const o = i * FREE_FRAME_STRIDE;
    if ((f.agents[o + 4] as number) >= FreeState.Routed) continue;
    const s = i < nA ? 0 : 1;
    sum[s] = (sum[s] as number) + (f.agents[o + 3] as number) * (trace.meta.mass[i] as number);
  }
  const total = (sum[0] as number) + (sum[1] as number);
  return total > 0 ? (sum[0] as number) / total : 0.5;
}
