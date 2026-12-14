import { describe, expect, it } from 'vitest';
import { sanitizeFreeConfig } from '../src/sim/free/config';
import { buildFreeDesign } from '../src/sim/free/design';
import { FREE_FRAME_STRIDE, FreeState, simulateFreeBattle } from '../src/sim/free/engine';
import { designRow } from '../src/sim/sampling';
import {
  HP_STAGES,
  HP_STAGE_ALPHA,
  ICON,
  freeIconPx,
  hpStage,
  iconSide,
  rimSegments,
  squareRimEdges,
  shakeOffset,
} from '../src/ui/replay/free-icons';
import { FreeWorld } from '../src/ui/replay/free-world';

/*
 * Species icons on the free replay stage (#323, docs/REPLAY.md §4a): four health stages, the
 * rim segments, the fade, the stage-1 tremble, the fallback rule and the health the world reads
 * from the trace.
 */

describe('health stages', () => {
  it('splits health into four stages at the quarter marks', () => {
    expect(hpStage(1)).toBe(4);
    expect(hpStage(0.76)).toBe(4);
    expect(hpStage(0.75)).toBe(3);
    expect(hpStage(0.51)).toBe(3);
    expect(hpStage(0.5)).toBe(2);
    expect(hpStage(0.26)).toBe(2);
    expect(hpStage(0.25)).toBe(1);
    expect(hpStage(0.01)).toBe(1);
    expect(hpStage(0)).toBe(0);
    expect(hpStage(-0.2)).toBe(0);
    expect(hpStage(Number.NaN)).toBe(0);
  });

  it('fades the icon as health drops', () => {
    for (let k = 2; k <= HP_STAGES; k++) {
      expect(HP_STAGE_ALPHA[k]).toBeGreaterThan(HP_STAGE_ALPHA[k - 1] as number);
    }
    expect(HP_STAGE_ALPHA[4]).toBe(1);
    expect(HP_STAGE_ALPHA[1]).toBeGreaterThan(ICON.fledAlpha);
  });
});

describe('rim segments', () => {
  it('has four equal segments from 12 o’clock, lit up to the stage', () => {
    for (const stage of [0, 1, 2, 3, 4] as const) {
      const segs = rimSegments(stage);
      expect(segs).toHaveLength(HP_STAGES);
      expect(segs.filter((s) => s.lit)).toHaveLength(stage);
      segs.forEach((s, k) => expect(s.lit).toBe(k < stage));
    }
    const segs = rimSegments(4);
    const span = (Math.PI * 2) / HP_STAGES - ICON.segmentGap;
    for (const s of segs) expect(s.end - s.start).toBeCloseTo(span, 9);
    expect((segs[0]?.start ?? 0) - ICON.segmentGap / 2).toBeCloseTo(-Math.PI / 2, 9);
  });
});

describe('tremble', () => {
  it('moves only at stage 1, never under reduced motion, within 2 px', () => {
    expect(shakeOffset(2, 0.3, 1, 40, false)).toEqual([0, 0]);
    expect(shakeOffset(0, 0.3, 1, 40, false)).toEqual([0, 0]);
    expect(shakeOffset(1, 0.3, 1, 40, true)).toEqual([0, 0]);
    let moved = false;
    for (let k = 0; k < 50; k++) {
      const [dx, dy] = shakeOffset(1, k * 0.013, 3, 200, false);
      expect(Math.abs(dx)).toBeLessThanOrEqual(ICON.shakeMaxPx);
      expect(Math.abs(dy)).toBeLessThanOrEqual(ICON.shakeMaxPx);
      if (dx !== 0 || dy !== 0) moved = true;
    }
    expect(moved).toBe(true);
    // Deterministic: the same time and agent give the same offset.
    expect(shakeOffset(1, 1.234, 5, 30, false)).toEqual(shakeOffset(1, 1.234, 5, 30, false));
  });
});

describe('fallback and size', () => {
  it('draws icons for small sides only, and under LOD only for a few animals (#334)', () => {
    expect(iconSide(1, false)).toBe(true);
    expect(iconSide(ICON.maxPerSide, false)).toBe(true);
    expect(iconSide(ICON.maxPerSide + 1, false)).toBe(false);
    expect(iconSide(5, true)).toBe(false);
    expect(iconSide(0, false)).toBe(false);
    expect(iconSide(1, true)).toBe(true);
    expect(iconSide(ICON.fewAtLod, true)).toBe(true);
    expect(iconSide(ICON.fewAtLod + 1, true)).toBe(false);
    expect(iconSide(0, true)).toBe(false);
  });

  it('sizes the icon from the glyph, clamped', () => {
    expect(freeIconPx(false, 0, 1)).toBe(ICON.minPx);
    expect(freeIconPx(false, 0, 10)).toBeCloseTo(10 * ICON.dotScale, 9);
    expect(freeIconPx(true, 30, 12.6)).toBeCloseTo(30 * ICON.triScale, 9);
    expect(freeIconPx(true, 500, 210)).toBe(ICON.maxPx);
  });
});

describe('world health', () => {
  it('reads each agent’s health from the earlier frame', () => {
    const config = sanitizeFreeConfig({
      runs: 4,
      sides: [
        { species: 'wolf', count: 6 },
        { species: 'tiger', count: 1 },
      ],
    });
    const out = simulateFreeBattle(config, designRow(buildFreeDesign(config), 1), 1, true);
    const trace = out.trace;
    if (!trace) throw new Error('no trace');
    const w = new FreeWorld(trace);
    const last = trace.frames.length - 1;
    for (const k of [0, Math.floor(last / 2), last]) {
      const f = trace.frames[k];
      if (!f) continue;
      w.update(f.t);
      for (let i = 0; i < w.n; i++) {
        expect(w.hp[i]).toBeCloseTo(f.agents[i * FREE_FRAME_STRIDE + 3] as number, 6);
      }
    }
    w.update(trace.frames[0]?.t ?? 0);
    for (let i = 0; i < w.n; i++) expect(hpStage(w.hp[i] as number)).toBe(4);
    // A dead agent at the end has no health left.
    w.update(w.duration);
    for (let i = 0; i < w.n; i++) {
      if (w.state[i] === FreeState.Dead) expect(hpStage(w.hp[i] as number)).toBe(0);
    }
  });
});

describe('side B square rim (#329)', () => {
  it('has four edges clockwise from the top, the first `stage` lit', () => {
    const e = squareRimEdges(3, 10, 2);
    expect(e.map((x) => x.lit)).toEqual([true, true, true, false]);
    expect(e[0]).toEqual({ x0: -8, y0: -10, x1: 8, y1: -10, lit: true });
    expect(e[1]).toEqual({ x0: 10, y0: -8, x1: 10, y1: 8, lit: true });
    expect(e[2]).toEqual({ x0: 8, y0: 10, x1: -8, y1: 10, lit: true });
    expect(e[3]).toEqual({ x0: -10, y0: 8, x1: -10, y1: -8, lit: false });
  });

  it('lights none at stage 0 and all at stage 4, and keeps a gap no wider than half an edge', () => {
    expect(squareRimEdges(0, 5, 1).every((x) => !x.lit)).toBe(true);
    expect(squareRimEdges(4, 5, 1).every((x) => x.lit)).toBe(true);
    const [top] = squareRimEdges(4, 1, 5);
    expect(top?.x0).toBeCloseTo(0);
    expect(top?.x1).toBeCloseTo(0);
  });
});
