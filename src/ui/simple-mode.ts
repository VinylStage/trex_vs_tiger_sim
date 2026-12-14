import { pagePath } from '../pages/routes';
import type { FreeAggregate } from '../sim/free/aggregate';
import { FREE_LIMITS, hasFlightMode, type FreeConfig } from '../sim/free/config';
import { readyPresets } from '../sim/free/presets';
import { FREE_SPECIES, FREE_SPECIES_IDS } from '../sim/free/species';
import { announce } from './announce';
import { h } from './dom';
import { endReasonBreakdown, endsMostlyInRout } from './end-reason';
import { formatInt, formatNum, formatPct } from './format';
import { getLang, speciesCounter, speciesName, t, teamLabel, type MsgKey } from './i18n';
import {
  countAdjustments,
  withSideCount,
  withSideSpecies,
  type CountAdjust,
  type FreeSideIndex,
} from './free-form-model';
import {
  countChips,
  hasHiddenEdits,
  matchingPreset,
  presetShown,
  SIMPLE_PRESETS_SHOWN,
  simpleLongRun,
  simpleRunConfig,
} from './simple-model';
import { nextMatches, type NextMatch } from './next-match';
import { speciesIconEl } from './species-icons';
import { formatShare } from './verdict';
import './simple-mode.css';

/*
 * Simple mode (docs/design/RENEWAL-1.0.md §3.2, #146): the default view of a cold play page. A
 * thin view over the free mode's config (src/ui/free-mode.ts owns the config, the Run button, the
 * run itself and the results panel): the match-up as one sentence with a species picker and a
 * count per side, then (after the run bar, #335) preset cards from the preset registry and quick
 * count buttons, and in the results a win share bar and the per-side still-standing / fled /
 * incapacitated breakdown. The pure part is src/ui/simple-model.ts.
 */

export interface SimpleView {
  /**
   * The match-up as one sentence (#335, audit F-08): both species pickers and counts. The free
   * mode puts the run bar right after it, so the match-up and Run come first.
   */
  head: HTMLElement;
  /** Preset cards, the quick counts and the notes; shown after the run bar. */
  form: HTMLElement;
  /** Win share bar, shown above the verdict sentence. */
  bar: HTMLElement;
  /** Still standing / fled / incapacitated per side and how the runs ended. */
  breakdown: HTMLElement;
  /**
   * The result actions in one row (#346, audit F-21): "run again", the share box the free mode
   * puts into `shareSlot`, and the next-match suggestions (F-25).
   */
  actions: HTMLElement;
  shareSlot: HTMLElement;
  /** Rebuild the form from the config, keeping focus on the control named `focusKey`. */
  render(c: FreeConfig, focusKey?: string): void;
  /** Show or hide the head and the form together. */
  setHidden(hidden: boolean): void;
  /** Fill the bar and the breakdown from a finished run (empty them for null). */
  renderResult(res: { config: FreeConfig; agg: FreeAggregate } | null): void;
  /**
   * Skeleton of a running first run (#251): the bar and the breakdown of `c` at their final size,
   * values held by same-length placeholders that `.is-pending` keeps invisible.
   */
  renderPending(c: FreeConfig): void;
}

export interface SimpleViewOptions {
  /** A Simple edit: the free mode stores the config, rebuilds and writes the address. */
  update(c: FreeConfig, focusKey: string): void;
  /** Start a run (each Simple run draws a fresh seed). */
  run(): void;
  /** The seed of the Simple link the page opened with while the next Run keeps it (#154), else null. */
  linkSeed(): number | null;
}

const SIDES: readonly FreeSideIndex[] = [0, 1];
const sideKey = (i: FreeSideIndex): MsgKey => (i === 0 ? 'free.sideA' : 'free.sideB');
const FOCUS_ATTR = 'data-simple';

let uid = 0;
const nextId = (base: string): string => `${base}-${++uid}`;

/**
 * The line that says a count was changed and why (#345, audit F-20), e.g. "A 진영 수를 5,000에
 * 맞췄습니다. 한 진영은 최대 5,000입니다." Shared with the free form (src/ui/free-mode.ts).
 */
export function countAdjustText(a: CountAdjust): string {
  return t(`free.countAdjusted.${a.reason}`, {
    side: t(sideKey(a.side)),
    n: formatInt(a.kept),
    max: formatInt(FREE_LIMITS.sideCount[1]),
    total: formatInt(FREE_LIMITS.totalCount),
  });
}

export function createSimpleView(opts: SimpleViewOptions): SimpleView {
  const head = h('section', { class: 'simple-sentence', attrs: { 'data-tour': 'simple-pick' } });
  const form = h('div', { class: 'simple-form' });
  let showAllPresets = false;
  const bar = h('div', { class: 'simple-bar' });
  bar.hidden = true;
  const breakdown = h('div', {
    class: 'simple-breakdown',
    attrs: { 'data-tour': 'simple-result' },
  });
  breakdown.hidden = true;
  let cfg: FreeConfig | null = null;
  /** Counts the last count edit changed (#345); shown under the sentence until the next edit. */
  let countNotes: CountAdjust[] = [];

  /** Set side `i`'s count, and say so when the sanitizer kept another number (#345). */
  function setCount(i: FreeSideIndex, n: number, focusKey: string): void {
    if (!cfg) return;
    const next = withSideCount(cfg, i, n);
    countNotes = countAdjustments(cfg, i, n, next);
    if (countNotes.length > 0) announce(countNotes.map(countAdjustText).join(' '));
    opts.update(next, focusKey);
  }

  const focusable = (el: HTMLElement, key: string): HTMLElement => {
    el.setAttribute(FOCUS_ATTR, key);
    return el;
  };

  function presets(c: FreeConfig): HTMLElement {
    const current = matchingPreset(c);
    const lang = getLang();
    const titleId = nextId('simple-presets-title');
    const all = readyPresets();
    const list = h('div', { class: 'simple-presets' });
    all.forEach((p, k) => {
      const btn = h(
        'button',
        {
          class: 'simple-preset',
          attrs: { type: 'button', 'aria-pressed': String(p === current) },
        },
        h('span', { class: 'simple-preset-name', text: p.name[lang] }),
        h('span', {
          class: 'simple-preset-teams',
          text: `${teamLabel(p.a.sp, p.a.n)} ${t('simple.vs')} ${teamLabel(p.b.sp, p.b.n)}`,
        }),
      );
      btn.hidden = !presetShown(k, p === current, showAllPresets);
      btn.addEventListener('click', () => {
        if (!cfg) return;
        // Species and counts from the preset; the seed and everything else stay as they are, and
        // the run uses the defaults for what Simple does not show (simpleRunConfig).
        let next = withSideSpecies(withSideSpecies(cfg, 0, p.a.sp), 1, p.b.sp);
        next = withSideCount(withSideCount(next, 0, p.a.n), 1, p.b.n);
        countNotes = [];
        opts.update(next, `preset-${p.id}`);
      });
      list.append(focusable(btn, `preset-${p.id}`));
    });
    const more =
      all.length > SIMPLE_PRESETS_SHOWN
        ? h('button', {
            class: 'btn btn-small simple-presets-more',
            text: showAllPresets
              ? t('simple.presetsFewer')
              : t('simple.presetsAll', { n: formatInt(all.length) }),
            attrs: { type: 'button', 'aria-expanded': String(showAllPresets) },
          })
        : null;
    more?.addEventListener('click', () => {
      showAllPresets = !showAllPresets;
      if (cfg) render(cfg, 'presets-more');
    });
    return h(
      'section',
      {
        class: 'simple-section',
        attrs: { 'aria-labelledby': titleId, 'data-tour': 'simple-pick' },
      },
      h('h3', { id: titleId, class: 'simple-heading', text: t('simple.presets') }),
      list,
      more ? focusable(more, 'presets-more') : null,
      current
        ? h(
            'p',
            { class: 'simple-why' },
            h('strong', { text: t('simple.why') }),
            ' ',
            current.why[lang],
          )
        : null,
    );
  }

  /** One side of the sentence: its icon, species picker and count (#335). */
  function pick(c: FreeConfig, i: FreeSideIndex, hintId: string, noteId: string): HTMLElement {
    const s = c.sides[i];
    const sid = nextId(`simple-${i}-species`);
    const select = h('select', { id: sid, class: 'species-select' });
    for (const group of ['extant', 'extinct'] as const) {
      const og = h('optgroup', { attrs: { label: t(`species.group.${group}`) } });
      for (const id of FREE_SPECIES_IDS) {
        if ((FREE_SPECIES[id].era === 'extant') !== (group === 'extant')) continue;
        og.append(h('option', { attrs: { value: id }, text: speciesName(id) }));
      }
      select.append(og);
    }
    select.value = s.species;
    select.addEventListener('change', () => {
      countNotes = [];
      if (cfg) opts.update(withSideSpecies(cfg, i, select.value), `species-${i}`);
    });

    const cid = nextId(`simple-${i}-count`);
    const count = h('input', {
      id: cid,
      class: 'simple-count',
      attrs: {
        type: 'number',
        inputmode: 'numeric',
        min: String(FREE_LIMITS.sideCount[0]),
        max: String(FREE_LIMITS.sideCount[1]),
        step: '1',
        'aria-describedby': hintId,
      },
    });
    count.value = String(s.count);
    // The count typed here was changed (#345): mark the field and point it at the note.
    if (countNotes.some((a) => a.side === i)) {
      count.setAttribute('aria-invalid', 'true');
      count.setAttribute('aria-describedby', `${noteId} ${hintId}`);
    }
    count.addEventListener('change', () => {
      const n = Number(count.value);
      if (!cfg) return;
      if (count.value.trim() === '' || !Number.isFinite(n)) {
        count.value = String(cfg.sides[i].count);
        return;
      }
      setCount(i, n, `count-${i}`);
    });

    const side = t(sideKey(i));
    const speciesPart = h(
      'span',
      { class: 'simple-pick-species' },
      h('label', {
        class: 'visually-hidden',
        attrs: { for: sid },
        text: t('simple.speciesOf', { side }),
      }),
      speciesIconEl(s.species, 32, 'simple-species-icon'),
      focusable(select, `species-${i}`),
    );
    const counter = speciesCounter(s.species);
    const countPart = h(
      'span',
      { class: 'simple-pick-count' },
      h('label', {
        class: 'visually-hidden',
        attrs: { for: cid },
        text: t('simple.countOf', { side }),
      }),
      focusable(count, `count-${i}`),
      counter ? h('span', { class: 'simple-counter', text: counter }) : null,
    );
    // Korean reads "사자 1 마리", English "1 lion".
    return h(
      'span',
      {
        class: `simple-pick simple-pick-${i === 0 ? 'a' : 'b'}`,
        attrs: { role: 'group', 'aria-label': side },
      },
      ...(getLang() === 'ko' ? [speciesPart, countPart] : [countPart, speciesPart]),
    );
  }

  /** The sentence (#335): "Which match-up should we run 500 times? Lion 1 vs Tiger 1". */
  function sentence(c: FreeConfig): HTMLElement[] {
    const titleId = nextId('simple-sentence-title');
    const hintId = nextId('simple-count-hint');
    const noteId = nextId('simple-count-note');
    head.setAttribute('aria-labelledby', titleId);
    return [
      h('h3', {
        id: titleId,
        class: 'simple-heading simple-ask',
        text: t('simple.ask', { runs: formatInt(simpleRunConfig(c, c.seed).runs) }),
      }),
      h(
        'p',
        { class: 'simple-sentence-row' },
        pick(c, 0, hintId, noteId),
        h('span', { class: 'simple-vs', text: t('simple.vs') }),
        pick(c, 1, hintId, noteId),
      ),
      ...(countNotes.length > 0
        ? [
            h('p', {
              class: 'count-note',
              id: noteId,
              text: countNotes.map(countAdjustText).join(' '),
            }),
          ]
        : []),
      h('small', {
        class: 'hint',
        id: hintId,
        text: t('free.countHelp', {
          max: formatInt(FREE_LIMITS.sideCount[1]),
          total: formatInt(FREE_LIMITS.totalCount),
        }),
      }),
    ];
  }

  /** Quick count buttons of one side, under the presets. */
  function quick(c: FreeConfig, i: FreeSideIndex): HTMLElement {
    const s = c.sides[i];
    const labelId = nextId(`simple-${i}-chips`);
    const chips = h('div', {
      class: 'simple-chips',
      attrs: { role: 'group', 'aria-labelledby': labelId },
    });
    for (const n of countChips(s.species)) {
      const chip = h('button', {
        class: 'btn btn-small btn-chip',
        text: formatInt(n),
        attrs: { type: 'button', 'aria-pressed': String(n === s.count) },
      });
      chip.addEventListener('click', () => {
        setCount(i, n, `chip-${i}-${n}`);
      });
      chips.append(focusable(chip, `chip-${i}-${n}`));
    }
    const social = FREE_SPECIES[s.species].social;
    return h(
      'div',
      { class: `simple-quick simple-quick-${i === 0 ? 'a' : 'b'}` },
      h(
        'p',
        { id: labelId, class: 'simple-quick-label' },
        h('span', {
          class: `marker ${i === 0 ? 'mk-heavy' : 'mk-pack'}`,
          attrs: { 'aria-hidden': 'true' },
        }),
        ' ',
        t('simple.quickFor', { side: t(sideKey(i)), name: speciesName(s.species) }),
      ),
      chips,
      social
        ? h('small', {
            class: 'hint',
            text: t('simple.socialChips', { n: formatInt(Math.max(...countChips(s.species))) }),
          })
        : null,
    );
  }

  function notes(c: FreeConfig): HTMLElement[] {
    const [a, b] = c.sides;
    const out: HTMLElement[] = [];
    if (a.species === b.species)
      out.push(h('p', { class: 'free-note', text: t('free.sameSpecies') }));
    // H. erectus carries its thought-experiment note wherever it is shown (docs/SPECIES.md §9).
    if (a.species === 'homoErectus' || b.species === 'homoErectus') {
      out.push(h('p', { class: 'matchup-note', text: t('matchup.thoughtExperiment') }));
    }
    // Spinosaurus carries its "semi-aquatic; land duel" label wherever it is shown (#185).
    if (a.species === 'spinosaurus' || b.species === 'spinosaurus') {
      out.push(h('p', { class: 'free-note', text: t('matchup.landDuel') }));
    }
    // Simple always runs `allIn` (MODEL.md §3.8); its note says so, and where the other mode is.
    if (hasFlightMode(c)) out.push(h('p', { class: 'free-note', text: t('simple.flightNote') }));
    if (hasHiddenEdits(c)) out.push(h('p', { class: 'free-note', text: t('simple.hiddenEdits') }));
    // A large match-up can run for minutes; say so before the Run (#347, audit F-22).
    if (simpleLongRun(c)) out.push(h('p', { class: 'free-note', text: t('simple.longRun') }));
    const seed = opts.linkSeed();
    out.push(
      h('p', {
        class: 'free-note',
        text:
          seed === null ? t('simple.seedNote') : t('simple.linkSeedNote', { seed: String(seed) }),
      }),
    );
    return out;
  }

  function render(c: FreeConfig, focusKey?: string): void {
    cfg = c;
    // A note outlives only the counts it is about: any other change of them lets it go.
    countNotes = countNotes.filter((a) => c.sides[a.side].count === a.kept);
    head.replaceChildren(...sentence(c));
    form.replaceChildren(
      presets(c),
      h(
        'section',
        { class: 'simple-section simple-quicks', attrs: { 'aria-label': t('simple.quickCounts') } },
        quick(c, 0),
        quick(c, 1),
      ),
      ...notes(c),
    );
    if (focusKey) {
      const sel = `[${FOCUS_ATTR}="${focusKey}"]`;
      (head.querySelector<HTMLElement>(sel) ?? form.querySelector<HTMLElement>(sel))?.focus();
    }
  }

  const againBtn = h('button', { class: 'btn btn-small simple-value', attrs: { type: 'button' } });
  againBtn.addEventListener('click', () => opts.run());
  const shareSlot = h('div', { class: 'simple-share-slot' });
  const nextSummary = h('summary', {});
  const nextList = h('ul', { class: 'simple-next-list' });
  const next = h('details', { class: 'simple-next simple-value' }, nextSummary, nextList);
  const actions = h('div', { class: 'result-actions' }, againBtn, shareSlot, next);
  actions.hidden = true;

  /** One step away from the match-up just run (#346): each button sets it and runs it. */
  function renderNext(c: FreeConfig, agg: FreeAggregate | null): void {
    nextSummary.textContent = t('simple.next');
    const team = (m: FreeConfig, i: FreeSideIndex): string =>
      teamLabel(m.sides[i].species, m.sides[i].count);
    const label = (m: NextMatch): string =>
      m.kind === 'swap'
        ? t('simple.next.swap')
        : m.kind === 'double'
          ? t('simple.next.double', { side: t(sideKey(m.side ?? 1)) })
          : t('simple.next.similar', { name: speciesName(m.config.sides[1].species) });
    nextList.replaceChildren(
      ...(agg ? nextMatches(c, agg.aWins, agg.bWins) : []).map((m) => {
        const btn = h(
          'button',
          { class: 'simple-next-btn', attrs: { type: 'button' } },
          h('span', { class: 'simple-next-label', text: label(m) }),
          h('span', {
            class: 'simple-next-teams',
            text: `${team(m.config, 0)} ${t('simple.vs')} ${team(m.config, 1)}`,
          }),
        );
        btn.addEventListener('click', () => {
          next.open = false;
          opts.update(m.config, 'run');
          opts.run();
        });
        return h('li', {}, btn);
      }),
    );
    next.hidden = agg !== null && nextList.childElementCount === 0;
  }

  function renderResult(res: { config: FreeConfig; agg: FreeAggregate } | null): void {
    if (!res) {
      bar.hidden = true;
      breakdown.hidden = true;
      actions.hidden = true;
      bar.replaceChildren();
      breakdown.replaceChildren();
      return;
    }
    draw(res.config, res.agg);
  }

  /** The bar and the breakdown of `c`; same-length placeholders while `agg` is null (#251). */
  function draw(c: FreeConfig, agg: FreeAggregate | null): void {
    bar.hidden = false;
    breakdown.hidden = false;
    const team = (i: FreeSideIndex): string =>
      t('free.sideTeam', {
        side: t(sideKey(i)),
        team: teamLabel(c.sides[i].species, c.sides[i].count),
      });
    const blank = '00%';
    const share = agg
      ? ([formatShare(agg.aWins, agg.n), formatShare(agg.bWins, agg.n)] as const)
      : ([blank, blank] as const);
    const segment = (cls: string, k: number): HTMLElement => {
      const el = h('span', { class: `simple-bar-seg ${cls}` });
      el.style.flexGrow = String(k);
      el.hidden = k === 0;
      return el;
    };
    bar.replaceChildren(
      h(
        'p',
        { class: 'simple-bar-labels' },
        h(
          'span',
          { class: 'simple-bar-a' },
          `${team(0)} `,
          h('span', { class: 'simple-value', text: share[0] }),
        ),
        h(
          'span',
          { class: 'simple-bar-b' },
          h('span', { class: 'simple-value', text: share[1] }),
          ` ${team(1)}`,
        ),
      ),
      agg
        ? h(
            'div',
            {
              class: 'simple-bar-track',
              attrs: {
                role: 'img',
                'aria-label': t('simple.barLabel', {
                  a: team(0),
                  pa: share[0],
                  b: team(1),
                  pb: share[1],
                  pd: formatShare(agg.draws, agg.n),
                }),
              },
            },
            segment('mk-heavy', agg.aWins),
            segment('mk-draw', agg.draws),
            segment('mk-pack', agg.bWins),
          )
        : h('div', { class: 'simple-bar-track' }),
    );
    // Still standing / fled / incapacitated per side (#42): the three add up to the side's count.
    const rows = (i: FreeSideIndex): HTMLElement => {
      const s = agg ? (i === 0 ? agg.a : agg.b) : null;
      const n = c.sides[i].count;
      const row = (key: MsgKey, mean: number | null): HTMLElement =>
        h(
          'li',
          {},
          h('span', { class: 'simple-part-label', text: t(key) }),
          h('span', {
            class: 'simple-part-value simple-value',
            // One animal: only the share of runs, never "0.5 (53% of 1)" (#338, audit F-11).
            text:
              n === 1
                ? t('simple.partOne', {
                    pct:
                      mean === null || !agg ? blank : formatShare(Math.round(mean * agg.n), agg.n),
                  })
                : t('simple.part', {
                    mean: formatNum(mean ?? n, 1),
                    n: formatInt(n),
                    counter: speciesCounter(c.sides[i].species),
                    pct: mean === null ? blank : formatPct(n > 0 ? mean / n : 0, 0),
                  }),
          }),
        );
      return h(
        'div',
        { class: `simple-breakdown-side simple-breakdown-${i === 0 ? 'a' : 'b'}` },
        h(
          'h4',
          {},
          h('span', {
            class: `marker ${i === 0 ? 'mk-heavy' : 'mk-pack'}`,
            attrs: { 'aria-hidden': 'true' },
          }),
          ' ',
          team(i),
        ),
        h(
          'ul',
          {},
          row('simple.standing', s ? s.active : null),
          row('simple.fled', s ? s.routed : null),
          row('simple.out', s ? s.killed : null),
        ),
      );
    };
    againBtn.textContent = t('simple.again');
    againBtn.disabled = agg === null;
    actions.hidden = false;
    renderNext(c, agg);
    breakdown.replaceChildren(
      h('p', { class: 'simple-breakdown-title', text: t('simple.breakdown') }),
      h('div', { class: 'simple-breakdown-sides' }, ...SIDES.map(rows)),
      // How the runs ended (#230): a time limit is a draw, never a win.
      h(
        'p',
        { class: 'simple-end' },
        `${t('end.title')}: `,
        h('span', {
          class: 'simple-value',
          text: agg
            ? endReasonBreakdown(agg.endReasons)
            : t('end.part', { label: t('end.wipeout'), pct: blank }),
        }),
      ),
      // Why a rout happens, where it decided most runs (#328, audit F-01).
      ...(agg && endsMostlyInRout(agg.endReasons)
        ? [
            h(
              'p',
              { class: 'simple-end-why' },
              `${t('simple.routWhy')} `,
              // The model page's account of morale in this model (#348, audit F-26).
              h('a', {
                attrs: { href: `${pagePath('model', getLang())}#free-model` },
                text: t('simple.routWhyLink'),
              }),
            ),
          ]
        : []),
    );
  }

  return {
    head,
    form,
    bar,
    breakdown,
    actions,
    shareSlot,
    render,
    setHidden: (hidden) => {
      head.hidden = hidden;
      form.hidden = hidden;
    },
    renderResult,
    renderPending: (c) => draw(c, null),
  };
}
