import { ONE_ON_ONE, PRESET_LIMITS, type PresetCheckOverride } from '../free/presets.ts';
import type { CupFormat } from './bracket.ts';
import type { CupEntry } from './cup.ts';

/**
 * The curated brackets of the Animal Cup (RENEWAL-1.0 §4.2; owner decision R7: curated brackets
 * only in 1.0). Pure data and the checks every pair of a bracket must pass; nothing here runs the
 * engine. The measured win shares, durations and rout shares of every pair that can occur live in
 * `tests/fixtures/cup-pairs-mv<mv>.json`, which `tests/cup-brackets.test.ts` checks and partly
 * recomputes. docs/CUP.md §11 gives the measured tables and the reasoning behind every choice.
 *
 * Entrants meet in list order (`bracketMatches`): entry 2s against entry 2s+1 in the first round.
 * In single elimination any two entrants can meet, in the round where their halves of the bracket
 * join (`meetingRound`), so the all-pairs test covers every unordered pair of a list.
 */

export type CuratedBracketId = 'std16' | 'q8';

export interface CuratedBracket {
  readonly id: CuratedBracketId;
  /** Common nouns only (design §1.2). */
  readonly name: { readonly ko: string; readonly en: string };
  /** Formats that play this list (same number of entrants). */
  readonly formats: readonly CupFormat[];
  /** Entrants in bracket order. */
  readonly entries: readonly CupEntry[];
}

const e = (sp: CupEntry['sp'], n: number): CupEntry => ({ sp, n });

/**
 * **Standard 16** (16강 기본, also the 길게 `long` format). Four quarters of four:
 *
 * 1. _T. rex_ 1 v _Utahraptor_ 12; woolly mammoth 1 v buffalo 4.
 * 2. Lion 3 v tiger 3; hippo 1 v lion 6.
 * 3. _Triceratops_ 1 v _Spinosaurus_ 1; white rhino 1 v elephant 1.
 * 4. Polar bear 1 v brown bear 1; wolf 10 v spotted hyena 8.
 *
 * The two strongest entrants, _T. rex_ and _Triceratops_, win at least 86 % against every other
 * one. They lead opposite halves, so they can only meet in the final, and each opens against the
 * strongest challenger the list has for it. Everyone else is grouped with animals of similar
 * strength, so first-round matches (and the bears-and-canids quarterfinal) are contests. Spreading
 * the next four strongest one per quarter, as standard seeding does, was measured and rejected: it
 * leaves nearly every quarterfinal to a foregone favourite (docs/CUP.md §11.3).
 */
const STD16: readonly CupEntry[] = [
  e('trex', 1),
  e('raptor', 12),
  e('mammoth', 1),
  e('buffalo', 4),
  e('lion', 3),
  e('tiger', 3),
  e('hippo', 1),
  e('lion', 6),
  e('triceratops', 1),
  e('spinosaurus', 1),
  e('whiteRhino', 1),
  e('elephant', 1),
  e('polarBear', 1),
  e('brownBear', 1),
  e('wolf', 10),
  e('hyena', 8),
];

/**
 * **Quick 8** (8강 빠른 대진, also `q8bo3`): eight of the Standard 16 entrants in the same relative
 * order, so every Quick 8 pair is a Standard 16 pair with the same sides and is measured once.
 * _T. rex_ and _Triceratops_ again lead opposite halves; the first round is _T. rex_ v the raptor
 * pack, lion 3 v tiger 3, _Triceratops_ v _Spinosaurus_ and polar bear v brown bear.
 */
const Q8: readonly CupEntry[] = [
  e('trex', 1),
  e('raptor', 12),
  e('lion', 3),
  e('tiger', 3),
  e('triceratops', 1),
  e('spinosaurus', 1),
  e('polarBear', 1),
  e('brownBear', 1),
];

export const CURATED_BRACKETS: Readonly<Record<CuratedBracketId, CuratedBracket>> = {
  std16: {
    id: 'std16',
    name: { ko: '16강 기본 대진', en: 'Standard 16' },
    formats: ['std16', 'long'],
    entries: STD16,
  },
  q8: {
    id: 'q8',
    name: { ko: '8강 빠른 대진', en: 'Quick 8' },
    formats: ['q8', 'q8bo3'],
    entries: Q8,
  },
};

/** The curated bracket a format plays. */
export function curatedBracket(format: CupFormat): CuratedBracket {
  const b = Object.values(CURATED_BRACKETS).find((x) => x.formats.includes(format));
  if (!b) throw new RangeError(`no curated bracket for ${format}`);
  return b;
}

/** A fresh copy of a format's curated entries, ready for `createCup`. */
export const curatedEntries = (format: CupFormat): CupEntry[] =>
  curatedBracket(format).entries.map((x) => ({ sp: x.sp, n: x.n }));

// ---------------------------------------------------------------- pairs

/** Round (0 = first) in which entries `i` and `j` meet if both keep winning. */
export const meetingRound = (i: number, j: number): number => 31 - Math.clz32(i ^ j);

/** Every pair of entry indices that can meet, `i < j`; entry `i` is side A in that match. */
export function entryPairs(count: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) out.push([i, j]);
  return out;
}

/** The first-round pairs: entry 2s against entry 2s+1. */
export const firstRoundPairs = (count: number): [number, number][] =>
  entryPairs(count).filter(([i, j]) => meetingRound(i, j) === 0);

/**
 * First-round lopsidedness limit (**S**): a first-round favourite must win less than 95 % of the
 * measured runs, draws counted half. Later rounds are not bounded; a favourite that keeps winning
 * is what a bracket is for.
 */
export const FIRST_ROUND_LIMIT = 0.95;

/** Win share of side A and side B of a measured pair, draws counted half. */
export interface PairShare {
  a: number;
  b: number;
  draw: number;
}

/** The favourite's share: the larger side's wins plus half the draws. */
export const favouriteShare = (m: PairShare): number => Math.max(m.a, m.b) + m.draw / 2;

/**
 * Reason for the group override: a pair with a group on either side. It extends the owner-accepted
 * overrides of the pride, pack and herd presets (2026-11-18, #230; rule O6, #72) to every group
 * pair of a curated bracket.
 */
export const GROUP_ROUT =
  'A group that loses flees once its morale breaks (FREE-MATCHUPS.md §4.5): through contagion in a social group, through herd morale in a herd (MODEL.md §3.11), and a lone animal facing a group backs off as in the bear and wolf pack records. From model 3 a battle runs until the fleeing animals have left the field, so the replay shows a rout rather than a sudden stop, as in the pride and herd presets the owner accepted (2026-11-18, #230; O6, #72).';

/**
 * The documented exception to the rout check for a pair, as presets carry one (docs/PRESETS.md).
 * Only the rout limit is loosened; the median-duration limit applies to every pair unchanged.
 */
export const cupPairOverride = (a: CupEntry, b: CupEntry): PresetCheckOverride =>
  a.n === 1 && b.n === 1
    ? { maxRoutShare: 1, reason: ONE_ON_ONE }
    : { maxRoutShare: 1, reason: GROUP_ROUT };

export type CupPairProblem = 'short' | 'rout';

/** The preset rout check (median duration and rout share, `PRESET_LIMITS`) with the pair's override. */
export function cupPairProblems(
  a: CupEntry,
  b: CupEntry,
  m: { medianS: number; rout: number },
): CupPairProblem[] {
  const o = cupPairOverride(a, b);
  const out: CupPairProblem[] = [];
  if (m.medianS < (o.minMedianS ?? PRESET_LIMITS.minMedianS)) out.push('short');
  if (m.rout > (o.maxRoutShare ?? PRESET_LIMITS.maxRoutShare)) out.push('rout');
  return out;
}
