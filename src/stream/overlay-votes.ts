import type { Lang } from '../ui/i18n';
import { votePercents } from './chat-panel';
import type { VotesBody } from './protocol';

/*
 * The viewers' chat vote on the broadcast view (#403): one line under the cup, counts and shares
 * only, never names or messages of viewers (ADR-0009 item 1). Pure text, so it is unit-tested
 * (tests/stream-chat-panel.test.ts); src/stream/overlay.ts places it.
 */

const WORDS = {
  ko: {
    lead: '시청자 예측',
    side: '{name} {n}표',
    share: '{p}%',
    left: '{s}초 남음',
    closed: '마감',
    none: '아직 표가 없습니다',
  },
  en: {
    lead: 'Viewer picks',
    side: '{name} {n}',
    share: '{p}%',
    left: '{s} s left',
    closed: 'Closed',
    none: 'No votes yet',
  },
} as const;

const fill = (s: string, vars: Record<string, string | number>): string =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

export interface VotesLine {
  readonly lead: string;
  /** Side A's and side B's text, or null for both when nobody voted yet. */
  readonly sides: readonly [string, string] | null;
  readonly none: string;
  readonly state: string;
}

export function votesLine(
  body: VotesBody,
  names: readonly [string, string],
  lang: Lang,
  locale: string,
): VotesLine {
  const w = WORDS[lang];
  const pct = votePercents(body.counts[0], body.counts[1]);
  const num = (n: number): string => n.toLocaleString(locale);
  const side = (i: 0 | 1): string =>
    `${fill(w.side, { name: names[i], n: num(body.counts[i]) })} · ${fill(w.share, { p: pct?.[i] ?? 0 })}`;
  return {
    lead: w.lead,
    sides: pct ? [side(0), side(1)] : null,
    none: w.none,
    state: body.open ? fill(w.left, { s: Math.ceil((body.endsInMs ?? 0) / 1000) }) : w.closed,
  };
}
