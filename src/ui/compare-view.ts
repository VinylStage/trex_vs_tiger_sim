import { commonEndReason, endReasonLabel } from './end-reason';
import { configChanges, shareShift, type ConfigChange, type RunRecord } from './compare-model';
import { h } from './dom';
import { formatInt, formatNum } from './format';
import { t, teamLabel } from './i18n';
import { shareDigits, formatShare } from './verdict';
import type { FreeConfig } from '../sim/free/config';

/**
 * The "compared with the last run" box of the result area (#337, audit F-10, mockup C2): the
 * setting changes, side A's win share before and after with a short bar each, one sentence on
 * the move (and a noise note where a re-run could close the gap), how the battles ended, and the
 * newest runs as one line each. The logic is in compare-model.ts.
 */

const sideA = (): string => t('free.sideA');

const matchup = (c: FreeConfig): string =>
  t('compare.matchup', {
    a: teamLabel(c.sides[0].species, c.sides[0].count),
    b: teamLabel(c.sides[1].species, c.sides[1].count),
  });

function changeText(ch: ConfigChange): string {
  switch (ch.kind) {
    case 'team':
      return t('compare.team', {
        side: t(ch.side === 0 ? 'free.sideA' : 'free.sideB'),
        from: teamLabel(ch.from.species, ch.from.count),
        to: teamLabel(ch.to.species, ch.to.count),
      });
    case 'runs':
      return t('compare.runs', { from: formatInt(ch.from), to: formatInt(ch.to) });
    case 'other':
      return t('compare.other', { n: formatInt(ch.n) });
  }
}

function endText(r: RunRecord): string {
  const code = commonEndReason(r.endReasons);
  return t('end.part', { label: endReasonLabel(code), pct: formatShare(r.endReasons[code], r.n) });
}

function column(
  r: RunRecord,
  labelKey: 'compare.prev' | 'compare.now',
  cls: string,
  waiting: boolean,
): HTMLElement {
  const fill = h('span', { class: 'compare-fill mk-heavy' });
  fill.style.width = `${!waiting && r.n > 0 ? (100 * r.aWins) / r.n : 0}%`;
  return h(
    'div',
    { class: `compare-col ${cls}` },
    h('p', { class: 'compare-col-label', text: t(labelKey) }),
    h('p', {
      class: `compare-value${waiting ? ' compare-wait' : ''}`,
      text: waiting ? '00%' : formatShare(r.aWins, r.n),
    }),
    h('span', { class: 'compare-track', attrs: { 'aria-hidden': 'true' } }, fill),
    h('p', { class: 'compare-matchup', text: matchup(r.config) }),
  );
}

/**
 * The box for `records` (newest first), or null while there is no earlier run to compare. With
 * `waiting`, `records[0]` is the run that has just started (its counts are not known yet): the
 * box shows the setting changes and the last run at once, inside the Run click's input window,
 * and keeps invisible placeholders where the new values will appear, so filling them in moves
 * nothing below (the #251 skeleton rule).
 */
export function compareElement(
  records: readonly RunRecord[],
  titleId: string,
  waiting = false,
): HTMLElement | null {
  const [cur, prev] = records;
  if (!cur || !prev) return null;
  const diff = configChanges(prev.config, cur.config);
  const shift = shareShift(prev, cur);
  const changed = diff.same
    ? t('compare.same')
    : diff.seedOnly
      ? t('compare.seedOnly')
      : t('compare.changed', { list: diff.changes.map(changeText).join(', ') });
  const pp = formatNum(Math.abs(shift.diff) * 100, shareDigits(Math.min(prev.n, cur.n)));
  const moveKey =
    shift.dir === 'up' ? 'compare.up' : shift.dir === 'down' ? 'compare.down' : 'compare.flat';
  const rows = records.map((r, i) => {
    const row = t('compare.row', {
      matchup: matchup(r.config),
      runs: formatInt(r.n),
      side: sideA(),
      pct: formatShare(r.aWins, r.n),
    });
    return h('li', {
      class: i === 0 && waiting ? 'compare-wait' : '',
      text: i === 0 ? t('compare.rowNow', { row }) : row,
    });
  });
  // The noise note always holds its place (hidden where it does not apply): a run that needs it
  // then adds no line after the box was drawn.
  const noise = h('span', { class: 'compare-noise', text: t('compare.noise') });
  noise.classList.toggle(
    'is-off',
    waiting || diff.same || shift.dir === 'same' || shift.beyondNoise,
  );
  return h(
    'section',
    {
      class: `compare-box${waiting ? ' is-waiting' : ''}`,
      attrs: { 'aria-labelledby': titleId, 'aria-busy': String(waiting) },
    },
    h('h3', { id: titleId, class: 'compare-title', text: t('compare.title') }),
    h('p', { class: 'compare-changed', text: changed }),
    h('p', { class: 'compare-share-label', text: t('compare.share', { side: sideA() }) }),
    h(
      'div',
      { class: 'compare-cols' },
      column(prev, 'compare.prev', 'is-prev', false),
      column(cur, 'compare.now', 'is-now', waiting),
    ),
    h(
      'p',
      { class: 'compare-shift' },
      h('span', {
        class: waiting ? 'compare-wait' : '',
        text: waiting
          ? t('compare.down', { side: sideA(), pp: '00' })
          : t(moveKey, { side: sideA(), pp }),
      }),
      ' ',
      noise,
    ),
    h(
      'p',
      { class: 'compare-end' },
      t('compare.end', { from: endText(prev), to: '' }),
      h('span', {
        class: waiting ? 'compare-wait' : '',
        text: waiting ? endText(prev) : endText(cur),
      }),
    ),
    h(
      'details',
      { class: 'compare-history' },
      h('summary', { text: t('compare.history', { n: formatInt(records.length) }) }),
      h('ol', {}, ...rows),
    ),
  );
}
