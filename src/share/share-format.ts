/*
 * One rule set for shares and percentages on every surface (#338, audit F-11): the app, the
 * result page /r/, the result card, the text share, the link preview, the Animal Cup and the live
 * bar. Counts come first; a percentage is only as precise as the run count supports, and a share
 * that is not exactly all or none of the runs never reads 0% or 100%. Pure and DOM-free, so the
 * Pages Function can use it too. `locale` is a BCP 47 tag ("ko-KR", "en-US").
 */

import type { Lang } from '../i18n/lang.ts';

export const LOCALE: Readonly<Record<Lang, string>> = { ko: 'ko-KR', en: 'en-US' };

/** `p` (0–1) as a percentage with exactly `digits` decimals. */
export function pctText(p: number, digits: number, locale: string): string {
  if (!Number.isFinite(p)) return '—';
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(p);
}

/** Decimals a share of `n` runs supports: none below 1,000 runs, one from 1,000. */
export function shareDigits(n: number): number {
  return n >= 1000 ? 1 : 0;
}

/**
 * `k / n` as a percentage with honest precision. All or none of the runs read "> 99%" / "< 1%"
 * (one decimal from 1,000 runs), and a share that would round to 0% or 100% is written the
 * same way instead.
 */
export function runShareText(k: number, n: number, locale: string): string {
  if (!(n > 0)) return '—';
  const digits = shareDigits(n);
  const step = 10 ** -digits / 100;
  const p = k / n;
  const rounded = Math.round(p / step) * step;
  if (k >= n || rounded >= 1) return `> ${pctText(1 - step, digits, locale)}`;
  if (k <= 0 || rounded <= 0) return `< ${pctText(step, digits, locale)}`;
  return pctText(p, digits, locale);
}

/** Wilson bounds of 0/n or n/n land within rounding error of 0 or 1. */
const EDGE = 1e-9;

/**
 * An interval bound with the share's precision. Bounds of 0 or 1 print as 0% / 100%; any other
 * bound gets one or two more decimals rather than rounding to them, and one still within 0.005
 * points of 0% or 100% after two decimals prints as "< 0.01%" / "> 99.99%".
 */
export function runBoundText(x: number, n: number, locale: string): string {
  if (x <= EDGE) return pctText(0, 0, locale);
  if (x >= 1 - EDGE) return pctText(1, 0, locale);
  let digits = shareDigits(n);
  while (digits < 2) {
    const step = 10 ** -digits / 100;
    const rounded = Math.round(x / step) * step;
    if (rounded > 0 && rounded < 1) break;
    digits++;
  }
  const step = 10 ** -digits / 100;
  const rounded = Math.round(x / step) * step;
  if (rounded <= 0) return `< ${pctText(step, digits, locale)}`;
  if (rounded >= 1) return `> ${pctText(1 - step, digits, locale)}`;
  return pctText(x, digits, locale);
}

/**
 * Whole percents for a two-sided estimate `a` : `1 − a` that add up to 100. Both sides are
 * estimates from a finite number of runs, so neither is ever 0 or 100: the result is clamped to
 * 1–99. A missing estimate reads as even.
 */
export function pairPercents(a: number): [number, number] {
  const x = Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 0.5;
  const pa = Math.min(99, Math.max(1, Math.round(x * 100)));
  return [pa, 100 - pa];
}

/**
 * {@link pairPercents} as text ("62%", "38%"). An estimate that rounds to 100% or 0% (all runs
 * went one way) reads "> 99%" / "< 1%", as {@link runShareText} writes it.
 */
export function pairText(a: number, locale: string): [string, string] {
  const [pa, pb] = pairPercents(a);
  const whole = (p: number): string => pctText(p / 100, 0, locale);
  const raw = Number.isFinite(a) ? Math.round(Math.min(1, Math.max(0, a)) * 100) : 50;
  if (raw >= 100) return [`> ${whole(99)}`, `< ${whole(1)}`];
  if (raw <= 0) return [`< ${whole(1)}`, `> ${whole(99)}`];
  return [whole(pa), whole(pb)];
}
