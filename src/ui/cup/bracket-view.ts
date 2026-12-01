import type { CupSpec, CupView, MatchView } from '../../sim/cup/cup';
import { h } from '../dom';
import { teamLabel } from '../i18n';
import { speciesIconEl } from '../species-icons';
import { roundName } from './cup-model';
import { ct } from './cup-words';

/*
 * The site's own bracket view (#275): one column per round, one box per match with both teams,
 * their species icons (#172, decorative: the team name is the text) and the series score. The
 * winner is marked by weight and a check, not by colour alone. Read-only DOM, rebuilt on every
 * change; a cup has at most 15 matches.
 */

export interface BracketOptions {
  /** Match to highlight (the one on screen), or null. */
  current: number | null;
  /** Called with a match index when its box is activated (link viewer), or omitted. */
  onMatch?: (matchIndex: number) => void;
}

/** A team's label: icon and name, or "TBD". */
function team(spec: CupSpec, entry: number | null): HTMLElement {
  if (entry === null) return h('span', { class: 'cup-team cup-team-tbd', text: ct('cup.tbd') });
  const e = spec.entries[entry];
  if (!e) return h('span', { class: 'cup-team', text: '?' });
  return h(
    'span',
    { class: 'cup-team' },
    speciesIconEl(e.sp, 24, 'cup-team-icon'),
    h('span', { class: 'cup-team-name', text: teamLabel(e.sp, e.n) }),
  );
}

function matchBox(spec: CupSpec, m: MatchView, opts: BracketOptions): HTMLElement {
  const rows = ([0, 1] as const).map((side) => {
    const entry = m.entrants[side];
    const won = m.winner !== null && entry !== null && m.winner === entry;
    return h(
      'li',
      { class: won ? 'cup-row cup-row-won' : 'cup-row' },
      team(spec, entry),
      h('span', {
        class: 'cup-score',
        text: m.games.length > 0 ? String(m.wins[side]) : '',
      }),
      won ? h('span', { class: 'cup-check', text: '✓', attrs: { 'aria-hidden': 'true' } }) : null,
    );
  });
  const cls = ['cup-match'];
  if (opts.current === m.matchIndex) cls.push('cup-match-current');
  if (m.winner !== null) cls.push('cup-match-done');
  const list = h('ul', { class: 'cup-match-rows' }, ...rows);
  if (opts.onMatch && m.games.length > 0) {
    const btn = h(
      'button',
      {
        class: cls.join(' ') + ' cup-match-button',
        attrs: { type: 'button', 'data-match': String(m.matchIndex) },
      },
      list,
    );
    const go = opts.onMatch;
    btn.addEventListener('click', () => go(m.matchIndex));
    return btn;
  }
  return h('div', { class: cls.join(' '), attrs: { 'data-match': String(m.matchIndex) } }, list);
}

/** The whole bracket of a cup as it stands. */
export function renderBracket(spec: CupSpec, view: CupView, opts: BracketOptions): HTMLElement {
  const rounds = new Map<number, MatchView[]>();
  for (const m of view.matches) {
    const list = rounds.get(m.round) ?? [];
    list.push(m);
    rounds.set(m.round, list);
  }
  const cols = [...rounds.entries()].map(([round, list]) =>
    h(
      'section',
      { class: 'cup-round' },
      h('h4', { class: 'cup-round-name', text: ct(`cup.round.${roundName(spec, round)}`) }),
      ...list.map((m) => matchBox(spec, m, opts)),
    ),
  );
  return h('div', { class: `cup-bracket cup-bracket-${cols.length}` }, ...cols);
}
