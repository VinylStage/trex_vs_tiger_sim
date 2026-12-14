import type { AggregateResult } from '../sim/montecarlo';
import type { Interval } from '../sim/stats';
import { runBoundText, runShareText } from '../share/share-format';
import { formatInt, formatPct } from './format';
import { locale, t, type MsgKey } from './i18n';

/*
 * Headline framing (docs/research/UX_AUDIT.md P0-3): counts first ("498 of 500"), percentages
 * only as precise as the run count supports, and never 100% or 0% for a share that is not
 * exactly all or none of the runs.
 */

/** Decimals a share of `n` runs supports: none below 1,000 runs, one from 1,000. */
export { shareDigits } from '../share/share-format';

/** `k / n` with honest precision (src/share/share-format.ts, shared with /r/ and the card). */
export function formatShare(k: number, n: number): string {
  return runShareText(k, n, locale());
}

/**
 * An observed share in a data table (a histogram bin): exactly none or all of the runs print
 * 0% / 100%, anything else as `formatShare` (never rounded onto 0% or 100%).
 */
export function formatCountShare(k: number, n: number): string {
  if (n <= 0) return '—';
  if (k <= 0) return formatPct(0, 0);
  if (k >= n) return formatPct(1, 0);
  return formatShare(k, n);
}

/** An interval bound with the share's precision (src/share/share-format.ts). */
export function formatBound(x: number, n: number): string {
  return runBoundText(x, n, locale());
}

export type OutcomeKind = 'heavy' | 'pack' | 'draw';

export interface Lead {
  kind: OutcomeKind;
  /** Runs with this outcome. */
  k: number;
  n: number;
  iv: Interval;
}

/** Every outcome with its count, in display order (heavy, pack, draw). */
export function outcomes(agg: AggregateResult): Lead[] {
  return [
    { kind: 'heavy', k: agg.heavyWins, n: agg.n, iv: agg.pHeavy },
    { kind: 'pack', k: agg.packWins, n: agg.n, iv: agg.pPack },
    { kind: 'draw', k: agg.draws, n: agg.n, iv: agg.pDraw },
  ];
}

/** The most frequent outcome (the first one on a tie). */
export function leadingOutcome(agg: AggregateResult): Lead {
  return outcomes(agg).reduce((a, b) => (b.k > a.k ? b : a));
}

const HEADLINE: Readonly<Record<OutcomeKind, MsgKey>> = {
  heavy: 'verdict.heavy',
  pack: 'verdict.pack',
  draw: 'verdict.draw',
};

/** "In 500 simulated battles under this model, the T-Rex side won 498 (> 99%)." */
export function headline(lead: Lead): string {
  return t(HEADLINE[lead.kind], {
    n: formatInt(lead.n),
    k: formatInt(lead.k),
    pct: formatShare(lead.k, lead.n),
  });
}

/** The plain-language precision line under the headline (the 95% Wilson interval). */
export function precisionLine(lead: Lead): string {
  return t('verdict.precision', intervalVars(lead));
}

export function intervalVars(lead: Lead): { lo: string; hi: string } {
  return { lo: formatBound(lead.iv.lo, lead.n), hi: formatBound(lead.iv.hi, lead.n) };
}
