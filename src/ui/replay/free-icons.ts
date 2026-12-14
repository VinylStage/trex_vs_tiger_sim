/*
 * Species icons on the free replay stage (owner decision 2026-12-14, #323; docs/REPLAY.md §4a).
 * Each agent is drawn as its species' character icon (docs/ICONS.md) inside a side-coloured rim
 * split into four segments: the lit segments are the health left, in four stages. Lower stages
 * also fade the icon, and the last stage adds a small tremble (none under reduced motion). No
 * blood, wounds or damaged variants: the stage shows only through the rim, the fade and the
 * tremble. Incapacitated agents keep the grey cross, fled agents are drawn faint.
 *
 * A side falls back to the abstract glyphs when it has more than ICON.maxPerSide agents, while its
 * icon has not loaded, or when the stage is zoomed out to LOD and the side has more than
 * ICON.fewAtLod agents (a duel keeps its icons while the two are still far apart, #334). Pure and DOM-free
 * (tests/free-icons.test.ts); src/ui/free-replay.ts draws it.
 */

/** Health stages: 4 (more than 75 % left) … 1 (25 % or less), 0 for none left. */
export type HpStage = 0 | 1 | 2 | 3 | 4;

/** Number of rim segments, one per stage. */
export const HP_STAGES = 4;

/** Stage of a health fraction (1 = full). Non-finite or ≤ 0 is stage 0. */
export function hpStage(hp: number): HpStage {
  if (!(hp > 0)) return 0;
  if (hp > 0.75) return 4;
  if (hp > 0.5) return 3;
  if (hp > 0.25) return 2;
  return 1;
}

/** Icon opacity per stage (index = stage); fled agents use ICON.fledAlpha instead. */
export const HP_STAGE_ALPHA: readonly [number, number, number, number, number] = [
  0, 0.55, 0.7, 0.85, 1,
];

/** Sizes in CSS px, or as multiples of the glyph size from freeGlyphPx. */
export const ICON = {
  /** Above this many agents on a side, the side keeps the abstract glyphs. */
  maxPerSide: 40,
  /** A side of at most this many agents keeps its icons at LOD too (#334, audit F-07). */
  fewAtLod: 3,
  /** Icon diameter: dot radius × dotScale or triangle length × triScale, clamped. */
  dotScale: 2.6,
  triScale: 1,
  minPx: 16,
  maxPx: 96,
  /** Rim: gap outside the icon, stroke width, and the gap between segments (radians). */
  rimGap: 1.5,
  rimWidth: 2.5,
  segmentGap: 0.22,
  /** Side B's square rim (#329): gap at each corner between its edges, in px. */
  cornerGap: 2,
  /** Heading tick outside the rim. */
  tick: 5,
  /** Icon opacity of a fled agent. */
  fledAlpha: 0.35,
  /** Dead cross half-size, as a fraction of the icon diameter. */
  cross: 0.3,
  /** Stage-1 tremble: amplitude as a fraction of the diameter (at most 2 px), in Hz. */
  shake: 0.05,
  shakeMaxPx: 2,
  shakeHz: 7,
} as const;

/** Whether a side with `count` agents is drawn with icons at this zoom. */
export const iconSide = (count: number, lod: boolean): boolean =>
  count > 0 && (count <= ICON.fewAtLod || (!lod && count <= ICON.maxPerSide));

/** Icon diameter in CSS px for a side's glyph size (freeGlyphPx). */
export function freeIconPx(tri: boolean, len: number, r: number): number {
  const d = tri ? len * ICON.triScale : r * ICON.dotScale;
  return Math.min(ICON.maxPx, Math.max(ICON.minPx, d));
}

/**
 * Stage-1 tremble offset for agent `i` at `time` (s): a small deterministic wobble, the phase
 * spread by agent so a pack does not move in step. Zero at any other stage or under reduced
 * motion.
 */
export function shakeOffset(
  stage: HpStage,
  time: number,
  i: number,
  d: number,
  reduced: boolean,
): [number, number] {
  if (stage !== 1 || reduced) return [0, 0];
  const amp = Math.min(ICON.shakeMaxPx, d * ICON.shake);
  const p = time * ICON.shakeHz * Math.PI * 2 + i * 1.7;
  return [amp * Math.sin(p), amp * 0.6 * Math.sin(p * 1.3 + 0.5)];
}

/** One rim segment, clockwise from 12 o'clock; `lit` while that much health is left. */
export interface RimSegment {
  start: number;
  end: number;
  lit: boolean;
}

/** The four rim segments for a stage: the first `stage` of them, from the top, are lit. */
export function rimSegments(stage: HpStage): RimSegment[] {
  const step = (Math.PI * 2) / HP_STAGES;
  const half = ICON.segmentGap / 2;
  const out: RimSegment[] = [];
  for (let k = 0; k < HP_STAGES; k++) {
    const a = -Math.PI / 2 + k * step;
    out.push({ start: a + half, end: a + step - half, lit: k < stage });
  }
  return out;
}

/** One edge of side B's square rim, relative to the icon's centre; `lit` as in `rimSegments`. */
export interface RimEdge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  lit: boolean;
}

/**
 * Side B's rim (#329): a square of half-size `h` instead of side A's circle, so the sides differ by
 * shape as well as colour. Its four edges are the four segments, clockwise from the top edge,
 * each shortened by `gap` px at both corners; the first `stage` are lit.
 */
export function squareRimEdges(stage: HpStage, h: number, gap: number): RimEdge[] {
  const c: [number, number][] = [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ];
  const out: RimEdge[] = [];
  for (let k = 0; k < HP_STAGES; k++) {
    const [ax, ay] = c[k] as [number, number];
    const [bx, by] = c[(k + 1) % HP_STAGES] as [number, number];
    const len = Math.hypot(bx - ax, by - ay);
    const g = len > 0 ? Math.min(gap, len / 2) / len : 0;
    out.push({
      x0: ax + (bx - ax) * g,
      y0: ay + (by - ay) * g,
      x1: bx - (bx - ax) * g,
      y1: by - (by - ay) * g,
      lit: k < stage,
    });
  }
  return out;
}
