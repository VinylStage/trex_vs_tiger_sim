import { FREE_FRAME_STRIDE, FreeState, type FreeTrace } from './free/engine.ts';

/**
 * "전력 비율" of one frame: side A's share of Σ (HP fraction × mass) over the animals still
 * fighting (not fled, not incapacitated). 0.5 when neither side has any. A strength share, not a
 * probability. The live bar's fallback (`src/ui/live-chance.ts`) and the cup tiebreak
 * (`src/sim/cup/`, RENEWAL-1.0 §4.2) read the same measure.
 */
export function strengthRatio(trace: FreeTrace, frameIndex: number): number {
  const [a, b] = sideStrength(trace, frameIndex);
  const total = a + b;
  return total > 0 ? a / total : 0.5;
}

/**
 * Σ (HP fraction × mass) of each side's animals still fighting in one frame (`strengthRatio`'s
 * two sums), [0, 0] for a frame that does not exist. The cup's COMEBACK banner compares each
 * side's sum with its own at the start (docs/CUP.md §15).
 */
export function sideStrength(trace: FreeTrace, frameIndex: number): [number, number] {
  const f = trace.frames[frameIndex];
  if (!f) return [0, 0];
  const nA = trace.counts[0];
  const n = nA + trace.counts[1];
  let a = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    const o = i * FREE_FRAME_STRIDE;
    if ((f.agents[o + 4] as number) >= FreeState.Routed) continue;
    const s = (f.agents[o + 3] as number) * (trace.meta.mass[i] as number);
    if (i < nA) a += s;
    else b += s;
  }
  return [a, b];
}
