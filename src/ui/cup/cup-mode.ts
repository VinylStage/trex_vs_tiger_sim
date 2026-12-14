import { battleRange, bracketMatches, type CupFormat } from '../../sim/cup/bracket';
import {
  NO_INPUT,
  battleRequest,
  createCup,
  recordBattle,
  viewCup,
  type BattleInput,
  type CupBattleSlot,
  type CupState,
  type CupView,
  type IvTuple,
} from '../../sim/cup/cup';
import { curatedBracket, curatedEntries } from '../../sim/cup/curated';
import { cupBanners, type CupBanner } from '../../sim/cup/banners';
import type { FreeTrace } from '../../sim/free/engine';
import {
  decideBattle,
  isWinOnDecision,
  needsBatch,
  type BatchCounts,
  type CupBattleResult,
  type CupDecider,
} from '../../sim/cup/decide';
import { eventCards, isEventMatch, underdogSide } from '../../sim/cup/event';
import { cupFreeConfig } from '../../sim/cup/free-runner';
import type { Intervention } from '../../sim/free/interventions';
import { playPagePath, resultPagePath } from '../../pages/routes';
import {
  CUP_FRAGMENT_KEY,
  CUP_QUERY_KEY,
  decodeCup,
  encodeCup,
  sameWinners,
} from '../../share/cup-codec';
import { copyText } from '../../share/share-ui';
import { strengthRatio } from '../../sim/strength';
import { h, uniqueId, type Child } from '../dom';
import { formatDuration } from '../format';
import { pairText } from '../../share/share-format';
import { getLang, locale, onLangChange, t, teamLabel } from '../i18n';
import { BANNER_KEYS } from '../live-model';
import { createLiveMode, type LiveEnd, type LiveMode } from '../live';
import { Priority, type SimPool } from '../pool';
import { matchupIconsEl, speciesIconEl } from '../species-icons';
import { localStorageOrNull } from '../../pages/legacy-storage';
import { renderBracket } from './bracket-view';
import { clearCheckpoint, readCheckpoint, writeCheckpoint } from './cup-store';
import { CUP_LENGTHS, DEFAULT_LENGTH, LENGTH_PRESETS } from './cup-estimate';
import {
  BEAT_MS,
  batchKey,
  countsOf,
  matchNumber,
  pairSlot,
  roundName,
  seriesLength,
  shareA,
  upcomingPairs,
} from './cup-model';
import { ct, type CupKey } from './cup-words';
import type {
  Beat as StreamBeat,
  CommandBody,
  ResultBody,
  StatusBody,
} from '../../stream/protocol';
import './cup.css';

/*
 * The Animal Cup on /play/ (#275, docs/CUP.md §12; RENEWAL-1.0 §4.2). The streamer picks a
 * bracket, a format and the decider; every battle then plays through Live battle mode
 * (src/ui/live.ts, embedded) on the cup's own config and run, between beats that each run a
 * countdown and end by themselves: the prediction beat with the intro, the battle (with its card
 * pause), the result and the recap. The next match's 100-run batch is computed on the workers at
 * P3 while the current match plays. All results go through the cup model (src/sim/cup/), which
 * decides every match and the tiebreak.
 */

export interface CupModeOptions {
  pool: SimPool;
  showToast: (text: string) => void;
  /** The streamer left the cup. */
  onExit: () => void;
  /** Sets the page fragment: `#cup=play`, or a cup link while it is shown. */
  setAddress: (hash: string) => void;
  /**
   * Streamer mode (#313): the cup runs on /overlay/ for a studio, which holds the state. The cup
   * then shows no setup and writes no checkpoint; it reports its status and every result here and
   * takes the studio's commands (`session`, `command`).
   */
  remote?: CupRemote;
}

/** Where a remote-run cup reports (#313, src/stream/protocol.ts). */
export interface CupRemote {
  onStatus(status: StatusBody): void;
  onResult(result: ResultBody): void;
}

export interface CupMode {
  readonly el: HTMLElement;
  /** Show the cup: the setup, or the cup in progress. */
  open(): void;
  /** Open a cup link (#277): replay every battle, check the winners, show the bracket. */
  openLink(text: string): void;
  /**
   * Streamer mode: play `s` from the battle at `s.log.length`. The same cup at the same battle
   * goes on undisturbed; anything else starts that battle again from its intro.
   */
  session(s: CupState): void;
  /** Streamer mode: a studio command for the battle on screen. */
  command(c: CommandBody): void;
}

/**
 * What the cup shows: the root's `data-beat`, which the dry run reads (docs/CUP.md §12.5).
 * `wait` (the battle is still being simulated after the intro ran out) and `resim` (a card is
 * being applied) are the only beats without a countdown or motion.
 */
type Beat =
  | 'setup'
  | 'prep'
  | 'intro'
  | 'wait'
  | 'battle'
  | 'pause'
  | 'resim'
  | 'result'
  | 'recap'
  | 'champion'
  | 'replaying'
  | 'link'
  | 'error';

const newSeed = (): number => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] as number;
};

/** Both sides of a two-sided estimate, adding up to 100% (src/share/share-format.ts, #338). */
const pair = (a: number): { a: string; b: string } => {
  const [pa, pb] = pairText(a, locale());
  return { a: pa, b: pb };
};

/** A cup input's card log as the engine's intervention objects. */
const ivOf = (iv: readonly IvTuple[]): Intervention[] =>
  iv.map(([tick, card, side]) => ({ tick, card, side: side as Intervention['side'] }));

/** The slot of every played battle of a state, in battle order. */
function replayCupSlots(s: CupState): CupBattleSlot[] {
  const out: CupBattleSlot[] = [];
  let t = createCup(s.spec);
  for (const rec of s.log) {
    const next = viewCup(t).next;
    if (!next) break;
    out.push(next);
    t = recordBattle(t, rec.input, rec.result, rec.batch);
  }
  return out;
}

/** Battles a format plays: a range for the live decider, one per match for opinion picks. */
function battlesText(format: CupFormat, decider: CupDecider): string {
  if (decider === 'pick') return String(bracketMatches(format).length);
  const r = battleRange(format);
  return r.min === r.max ? String(r.min) : `${r.min}–${r.max}`;
}

/** The stream protocol's beat of a cup beat. */
const STREAM_BEAT: Readonly<Record<Beat, StreamBeat>> = {
  setup: 'idle',
  prep: 'intro',
  intro: 'intro',
  wait: 'intro',
  battle: 'live',
  pause: 'pause',
  resim: 'live',
  result: 'result',
  recap: 'recap',
  champion: 'champion',
  replaying: 'idle',
  link: 'idle',
  error: 'idle',
};

export function createCupMode(opts: CupModeOptions): CupMode {
  const { pool, remote } = opts;
  // A remote cup's state lives in the studio, which checkpoints it.
  const storage = remote ? null : localStorageOrNull();
  let format: CupFormat = LENGTH_PRESETS.find((p) => p.id === DEFAULT_LENGTH)?.format ?? 'std16';
  let decider: CupDecider = 'live';
  let seed = newSeed();
  let state: CupState | null = null;
  let beat: Beat = 'setup';
  let slot: CupBattleSlot | null = null;
  let batch: BatchCounts | null = null;
  let pick: 0 | 1 | null = null;
  let liveReady = false;
  let startWanted = false;
  let token = 0;
  let timer = 0;
  let prepProgress: { done: number; total: number } | null = null;
  let lastError = '';
  /** `replaceChildren` without the holes `h` children may have. */
  const show = (...children: Child[]): void =>
    stage.replaceChildren(...children.filter((c): c is Node | string => !!c));
  /** Redraws the beat on screen in the current language (`relocalize`). */
  let redraw: (() => void) | null = null;
  /** Batches by config (`batchKey`): computed once, for the current match or ahead of it. */
  const batches = new Map<string, Promise<BatchCounts>>();
  /** Finished batches by the same key, for the recap's next-match chance. */
  const resolved = new Map<string, BatchCounts>();
  /** Banners and battle durations of the played battles, by battle index (#278). */
  const banners = new Map<number, CupBanner[]>();
  const durations = new Map<number, number>();
  /** The battle the recap looks back on. */
  let recapSlot: CupBattleSlot | null = null;
  /** The match picked last in a link view. */
  let linkToken = 0;

  const titleEl = h('h2', { id: uniqueId('cup-title') });
  const exitBtn = h('button', { class: 'btn btn-small', attrs: { type: 'button' } });
  const disclaimer = h('p', { class: 'cup-disclaimer' });
  /** Late-joiner strip (#278): where the cup is, for viewers who join mid-stream. */
  const strip = h('p', { class: 'cup-strip' });
  const stage = h('div', { class: 'cup-stage', attrs: { 'aria-live': 'polite' } });
  const liveSlot = h('div', { class: 'cup-live' });
  const bracketBox = h('details', { class: 'cup-bracket-box' });
  const bracketSummary = h('summary', {});
  const bracketSlot = h('div', {});
  bracketBox.append(bracketSummary, bracketSlot);
  const el = h(
    'section',
    {
      class: 'panel cup-section',
      attrs: { 'aria-labelledby': titleEl.id, 'data-beat': beat },
    },
    h('div', { class: 'cup-head' }, titleEl, exitBtn),
    disclaimer,
    strip,
    stage,
    liveSlot,
    bracketBox,
  );

  let live: LiveMode | null = null;
  const ensureLive = (): LiveMode => {
    if (live) return live;
    live = createLiveMode({ pool, showToast: opts.showToast, embedded: true });
    liveSlot.replaceChildren(live.el);
    return live;
  };

  function setBeat(next: Beat): void {
    beat = next;
    el.setAttribute('data-beat', next);
    renderStrip();
    emitStatus();
  }

  // ------------------------------------------------------------------ streamer mode (#313)

  /**
   * A studio froze the beat timers: the running countdown stops, and every countdown or card pause
   * that starts while held waits at its full length, until the studio releases.
   */
  let held = false;
  /** The countdown's ms left while held. */
  let heldLeft = 0;
  /** End of the running countdown (performance.now), and what it does at zero. */
  let countUntil = 0;
  let countTick: ((s: number) => void) | null = null;
  let countDone: (() => void) | null = null;
  /** The card offer on screen, for the studio. */
  let offerNow: { cards: number[]; canReroll: boolean } | null = null;
  let lastStatus = '';

  /** The battle on screen, or the next one. */
  const battleIndex = (): number => slot?.battleIndex ?? state?.log.length ?? 0;

  function emitStatus(): void {
    if (!remote) return;
    const ends =
      beat === 'pause' || countDone === null
        ? undefined
        : held
          ? heldLeft
          : Math.max(0, countUntil - performance.now());
    const status: StatusBody = {
      battleIndex: battleIndex(),
      beat: STREAM_BEAT[beat],
      held,
      ...(ends !== undefined ? { endsInMs: Math.round(ends) } : {}),
      ...(offerNow && (beat === 'pause' || beat === 'intro' || beat === 'wait')
        ? { offer: offerNow }
        : {}),
      ...(pick !== null ? { pick } : {}),
    };
    // Countdowns tick four times a second; the studio needs whole seconds.
    const key = JSON.stringify({
      ...status,
      endsInMs: ends === undefined ? -1 : Math.ceil(ends / 1000),
    });
    if (key === lastStatus) return;
    lastStatus = key;
    remote.onStatus(status);
  }

  function hold(on: boolean): void {
    if (on === held) return;
    held = on;
    if (beat === 'pause') {
      live?.holdPause(on);
    } else if (countDone !== null) {
      if (on) {
        heldLeft = Math.max(0, countUntil - performance.now());
        clearInterval(timer);
        timer = 0;
      } else {
        runCountdown(heldLeft);
      }
    }
    emitStatus();
  }

  /** End the beat now: what its countdown does at zero, or no card in a card pause. */
  function advance(): void {
    if (beat === 'pause') {
      live?.skipCard();
      return;
    }
    const done = countDone;
    if (!done || (beat !== 'intro' && beat !== 'result' && beat !== 'recap')) return;
    stopTimer();
    done();
  }

  function setPick(side: 0 | 1): void {
    pick = side;
    if (startWanted) requestStart();
    else rerenderIntro();
    emitStatus();
  }

  function command(c: CommandBody): void {
    if (c.battleIndex !== battleIndex() || !state) return;
    switch (c.cmd) {
      case 'advance':
        return advance();
      case 'hold':
        return hold(true);
      case 'release':
        return hold(false);
      case 'card':
        if (c.card !== undefined && c.side !== undefined) live?.choose(c.card, c.side);
        return;
      case 'reroll':
        live?.reroll();
        return;
      case 'skip':
        live?.skipCard();
        return;
      case 'pick':
        if (
          state.spec.decider === 'pick' &&
          (c.side === 0 || c.side === 1) &&
          (beat === 'intro' || beat === 'wait')
        ) {
          setPick(c.side);
        }
        return;
    }
  }

  /** Streamer mode, before the studio sends a cup. */
  function renderWaiting(): void {
    setBeat('setup');
    bracketBox.hidden = true;
    show(h('p', { class: 'cup-status', text: ct('cup.remote.waiting') }));
    redraw = renderWaiting;
  }

  function session(s: CupState): void {
    const cur = state;
    if (
      cur &&
      beat !== 'setup' &&
      beat !== 'error' &&
      s.log.length === cur.log.length &&
      JSON.stringify(s) === JSON.stringify(cur)
    ) {
      return;
    }
    live?.close();
    resumeCup(s);
  }

  /**
   * The strip: the round and match on screen with its teams and the series score, how many
   * battles are played, and the last result. Hidden in the setup, a link and the champion beat.
   */
  function renderStrip(): void {
    const s = state;
    const show = s !== null && !['setup', 'link', 'replaying', 'champion', 'error'].includes(beat);
    strip.hidden = !show;
    if (!show || !s) return;
    const view = viewCup(s);
    const parts: string[] = [ct('cup.title')];
    const sl = slot ?? view.next;
    if (sl) {
      const m = view.matches[sl.matchIndex];
      parts.push(matchTitle(s, sl.matchIndex));
      if (m) {
        const a = nameOf(s, m.entrants[0]);
        const b = nameOf(s, m.entrants[1]);
        parts.push(m.bestOf > 1 ? `${a} ${m.wins[0]} : ${m.wins[1]} ${b}` : `${a} vs ${b}`);
      }
    }
    parts.push(ct('cup.strip.played', { n: s.log.length }));
    const last = [...view.matches]
      .reverse()
      .find((m) => m.winner !== null && m.matchIndex !== sl?.matchIndex);
    if (last && last.winner !== null) {
      parts.push(ct('cup.strip.last', { name: nameOf(s, last.winner) }));
    }
    strip.textContent = parts.join(' · ');
  }

  function stopTimer(): void {
    clearInterval(timer);
    timer = 0;
    countTick = null;
    countDone = null;
  }

  /**
   * A beat countdown of `ms`: `onTick` gets the seconds left about four times a second, `onDone`
   * runs once at zero.
   */
  function countdown(ms: number, onTick: (s: number) => void, onDone: () => void): void {
    stopTimer();
    countTick = onTick;
    countDone = onDone;
    if (!held) return runCountdown(ms);
    heldLeft = ms;
    onTick(Math.ceil(ms / 1000));
    emitStatus();
  }

  function runCountdown(ms: number): void {
    clearInterval(timer);
    countUntil = performance.now() + ms;
    const my = token;
    const tick = (): void => {
      if (my !== token) return stopTimer();
      const left = Math.max(0, Math.ceil((countUntil - performance.now()) / 1000));
      countTick?.(left);
      emitStatus();
      if (left <= 0) {
        const done = countDone;
        stopTimer();
        done?.();
      }
    };
    tick();
    timer = window.setInterval(tick, 250);
  }

  const nameOf = (s: CupState, entry: number | null): string => {
    const e = entry === null ? undefined : s.spec.entries[entry];
    return e ? teamLabel(e.sp, e.n) : ct('cup.tbd');
  };

  /** The cup link of a state on this page's play path (#277). */
  const cupUrl = (s: CupState): string =>
    `${location.origin}${playPagePath(getLang())}#${CUP_FRAGMENT_KEY}=${encodeCup(s)}`;
  const resultUrl = (s: CupState): string =>
    `${location.origin}${resultPagePath(getLang())}?${CUP_QUERY_KEY}=${encodeCup(s)}`;

  /** Copy the cup link, and open the bracket result card (#277). */
  function shareRow(s: CupState): HTMLElement {
    const copy = h('button', {
      class: 'btn btn-small',
      text: ct('cup.share.copy'),
      attrs: { type: 'button' },
    });
    copy.addEventListener('click', () => {
      void copyText(cupUrl(s), getLang()).then(
        (ok) => ok && opts.showToast(ct('cup.share.copied')),
      );
    });
    const card = h('a', {
      class: 'btn btn-small',
      text: ct('cup.share.card'),
      attrs: { href: resultUrl(s), target: '_blank', rel: 'noopener' },
    });
    return h('div', { class: 'cup-actions cup-share' }, copy, card);
  }

  function matchTitle(s: CupState, matchIndex: number): string {
    const view = viewCup(s);
    const m = view.matches[matchIndex];
    if (!m) return '';
    const round = roundName(s.spec, m.round);
    if (round === 'final') return ct('cup.matchFinal');
    return ct('cup.match', { round: ct(`cup.round.${round}`), n: matchNumber(m.slot) });
  }

  function renderBracketBox(): void {
    if (!state) {
      bracketBox.hidden = true;
      return;
    }
    bracketBox.hidden = false;
    bracketSummary.textContent = ct('cup.bracket');
    bracketSlot.replaceChildren(
      renderBracket(state.spec, viewCup(state), { current: slot?.matchIndex ?? null }),
    );
  }

  // ------------------------------------------------------------------ setup

  function radioGroup<T extends string>(
    legend: CupKey,
    name: string,
    options: readonly { value: T; label: string; hint?: string }[],
    current: T,
    onPick: (v: T) => void,
  ): HTMLElement {
    const group = h('fieldset', { class: 'cup-choice' }, h('legend', { text: ct(legend) }));
    for (const o of options) {
      const input = h('input', { attrs: { type: 'radio', name, value: o.value } });
      input.checked = o.value === current;
      input.addEventListener('change', () => input.checked && onPick(o.value));
      group.append(
        h(
          'label',
          { class: 'cup-option' },
          input,
          h(
            'span',
            {},
            h('span', { class: 'cup-option-label', text: o.label }),
            o.hint ? h('small', { class: 'hint', text: o.hint }) : null,
          ),
        ),
      );
    }
    return group;
  }

  function renderSetup(): void {
    setBeat('setup');
    redraw = null;
    slot = null;
    const lang = getLang();
    const preview = createCup({ format, decider, entries: curatedEntries(format), seed });
    const startBtn = h('button', {
      class: 'btn btn-primary',
      text: ct('cup.start'),
      attrs: { type: 'button' },
    });
    startBtn.addEventListener('click', () => startCup());
    show(
      h('p', { class: 'cup-intro', text: ct('cup.intro') }),
      h(
        'div',
        { class: 'cup-setup' },
        radioGroup(
          'cup.setup.length',
          'cup-length',
          LENGTH_PRESETS.map((p) => ({
            value: p.format,
            label: `${ct(`cup.length.${p.id}`)} · ${ct('cup.length.estimate', {
              min: CUP_LENGTHS[p.format][decider].minutes,
            })}`,
            hint: ct('cup.length.detail', {
              bracket: curatedBracket(p.format).name[lang],
              format: ct(`cup.format.${p.format}`),
              battles: battlesText(p.format, decider),
            }),
          })),
          format,
          (v) => {
            format = v;
            renderSetup();
          },
        ),
        radioGroup(
          'cup.setup.decider',
          'cup-decider',
          [
            { value: 'live', label: ct('cup.decider.live'), hint: ct('cup.decider.liveHint') },
            { value: 'pick', label: ct('cup.decider.pick'), hint: ct('cup.decider.pickHint') },
          ],
          decider,
          (v) => {
            decider = v;
            renderSetup();
          },
        ),
      ),
      h('p', { class: 'cup-basis hint', text: ct('cup.length.note') }),
      h('p', { class: 'cup-seed', text: ct('cup.setup.seed', { seed }) }),
      h('div', { class: 'cup-actions' }, startBtn),
      renderBracket(preview.spec, viewCup(preview), { current: null }),
    );
    bracketBox.hidden = true;
  }

  function startCup(): void {
    opts.setAddress('#cup=play');
    banners.clear();
    durations.clear();
    recapSlot = null;
    state = createCup({ format, decider, entries: curatedEntries(format), seed });
    writeCheckpoint(storage, state);
    nextBattle();
  }

  // ------------------------------------------------------------------ checkpoint (#279)

  /**
   * The setup, or first the saved cup: resume it at its next battle or start over. A checkpoint
   * that does not validate is never half-loaded; the page says so and offers to start over.
   */
  function renderEntry(): void {
    const cp = readCheckpoint(storage);
    if (cp.kind === 'none') {
      renderSetup();
      return;
    }
    setBeat('setup');
    bracketBox.hidden = true;
    const restart = h('button', {
      class: cp.kind === 'ok' ? 'btn' : 'btn btn-primary',
      text: ct('cup.resume.restart'),
      attrs: { type: 'button', 'data-cup-restart': '' },
    });
    restart.addEventListener('click', () => {
      clearCheckpoint(storage);
      renderSetup();
    });
    if (cp.kind === 'unreadable') {
      show(
        h('p', { class: 'cup-status cup-error', text: ct('cup.resume.unreadable') }),
        h('div', { class: 'cup-actions' }, restart),
      );
      redraw = renderEntry;
      return;
    }
    const s = cp.state;
    const view = viewCup(s);
    const preset = LENGTH_PRESETS.find((p) => p.format === s.spec.format);
    const resume = h('button', {
      class: 'btn btn-primary',
      text: ct('cup.resume.go'),
      attrs: { type: 'button', 'data-cup-resume': '' },
    });
    resume.addEventListener('click', () => resumeCup(s));
    show(
      h('p', {
        class: 'cup-status',
        text: ct('cup.resume.found', {
          length: preset ? ct(`cup.length.${preset.id}`) : s.spec.format,
          done: s.log.length,
        }),
      }),
      view.next
        ? h('p', {
            class: 'cup-next-match',
            text: ct('cup.resume.next', {
              match: matchTitle(s, view.next.matchIndex),
              a: nameOf(s, view.next.entrants[0]),
              b: nameOf(s, view.next.entrants[1]),
            }),
          })
        : null,
      h('p', { class: 'cup-basis', text: ct('cup.resume.note') }),
      h('div', { class: 'cup-actions' }, resume, restart),
      renderBracket(s.spec, view, { current: view.next?.matchIndex ?? null }),
    );
    redraw = renderEntry;
  }

  function resumeCup(s: CupState): void {
    if (!remote) opts.setAddress('#cup=play');
    held = false;
    banners.clear();
    durations.clear();
    recapSlot = null;
    format = s.spec.format;
    decider = s.spec.decider;
    seed = s.spec.seed;
    state = s;
    nextBattle();
  }

  // ------------------------------------------------------------------ batches

  function batchFor(
    s: CupBattleSlot,
    priority: Priority,
    onProgress?: (done: number, total: number) => void,
  ): Promise<BatchCounts> {
    const key = batchKey(s);
    const known = batches.get(key);
    if (known) return known;
    const job = pool.scheduler.submitRuns(cupFreeConfig(s), priority, (p) =>
      onProgress?.(p.done, p.total),
    );
    const promise = job.promise.then((summaries) => {
      const c = countsOf(summaries);
      resolved.set(key, c);
      return c;
    });
    batches.set(key, promise);
    promise.catch(() => batches.delete(key));
    return promise;
  }

  /** The next match's batch, at P3 while this match plays (RENEWAL-1.0 §10.7). */
  function precompute(s: CupState, matchIndex: number): void {
    for (const p of upcomingPairs(s.spec, viewCup(s), matchIndex)) {
      void batchFor(pairSlot(s.spec, p.matchIndex, p.entrants), Priority.NextMatch).catch(
        () => undefined,
      );
    }
  }

  // ------------------------------------------------------------------ beats

  function nextBattle(): void {
    const s = state;
    if (!s) return renderSetup();
    token++;
    stopTimer();
    const view = viewCup(s);
    if (!view.next) return showChampion(s, view);
    const next = view.next;
    slot = next;
    batch = null;
    pick = null;
    offerNow = null;
    liveReady = false;
    startWanted = false;
    prepProgress = null;
    setBeat('prep');
    renderBracketBox();
    renderPrep();
    const my = token;
    batchFor(next, Priority.WhatIf, (done, total) => {
      if (my !== token) return;
      prepProgress = { done, total };
      renderPrep();
    }).then(
      (b) => {
        if (my !== token) return;
        batch = b;
        showIntro(s, next, b);
      },
      (err: unknown) => fail(err),
    );
  }

  function renderPrep(): void {
    const p = prepProgress;
    const bar = h('progress', { class: 'cup-progress' });
    if (p && p.total > 0) {
      bar.max = p.total;
      bar.value = p.done;
    }
    show(
      h('p', {
        class: 'cup-status',
        text: ct('cup.prep', { done: p?.done ?? 0, total: p?.total ?? 100 }),
      }),
      bar,
    );
  }

  function fail(err: unknown): void {
    stopTimer();
    lastError = err instanceof Error ? err.message : String(err);
    setBeat('error');
    renderError();
  }

  function renderError(): void {
    const retry = h('button', {
      class: 'btn',
      text: ct('cup.retry'),
      attrs: { type: 'button' },
    });
    retry.addEventListener('click', () => nextBattle());
    show(
      h('p', { class: 'cup-status cup-error', text: ct('cup.failed', { msg: lastError }) }),
      retry,
    );
  }

  /** The intro and prediction beat: matchup, 예상 승률, countdown; the battle is simulated now. */
  function showIntro(s: CupState, sl: CupBattleSlot, b: BatchCounts): void {
    setBeat('intro');
    const lv = ensureLive();
    const config = cupFreeConfig(battleRequest(sl, NO_INPUT));
    const event = isEventMatch(sl.matchIndex);
    const my = token;
    lv.cup(config, sl.run, {
      drawIndex: sl.game,
      pauseMs: BEAT_MS.pause,
      pauseText: (sec) => ct('cup.pauseLeft', { s: sec }),
      ...(event ? { drawOffer: eventCards } : {}),
      onOffer: (o) => {
        if (my !== token) return;
        offerNow = o;
        emitStatus();
      },
      onReady: () => {
        if (my !== token) return;
        liveReady = true;
        if (startWanted) begin();
      },
      onPhase: (phase) => {
        if (my !== token) return;
        if (phase === 'pause' && held) lv.holdPause(true);
        setBeat(phase === 'playing' ? 'battle' : phase);
      },
      onEnd: (end) => {
        if (my === token) onBattleEnd(s, sl, b, end);
      },
      onError: (msg) => {
        if (my === token) fail(new Error(msg));
      },
    });
    precompute(s, sl.matchIndex);
    renderIntro(s, sl, b, BEAT_MS.intro / 1000);
    countdown(
      BEAT_MS.intro,
      (sec) => renderIntro(s, sl, b, sec),
      () => requestStart(),
    );
  }

  function renderIntro(s: CupState, sl: CupBattleSlot, b: BatchCounts, sec: number): void {
    introLeft = sec;
    const [ea, eb] = sl.sides;
    const names: [string, string] = [teamLabel(ea.sp, ea.n), teamLabel(eb.sp, eb.n)];
    const a = shareA(b);
    const view = viewCup(s);
    const m = view.matches[sl.matchIndex];
    const series = seriesLength(s.spec, sl.matchIndex);
    const parts: HTMLElement[] = [
      h('p', { class: 'cup-round-label', text: matchTitle(s, sl.matchIndex) }),
      h(
        'p',
        { class: 'cup-matchup' },
        matchupIconsEl(ea.sp, eb.sp, 48, 'cup-matchup-icons'),
        h('span', { class: 'cup-matchup-names', text: `${names[0]} vs ${names[1]}` }),
      ),
    ];
    if (series > 1 && m) {
      parts.push(
        h('p', {
          class: 'cup-series',
          text: ct('cup.game', { game: sl.game + 1, a: m.wins[0], b: m.wins[1] }),
        }),
      );
    }
    parts.push(
      h('p', { class: 'cup-chance', text: ct('cup.chance', pair(a)) }),
      h('p', { class: 'cup-basis hint', text: ct('cup.chanceBasis') }),
    );
    if (isEventMatch(sl.matchIndex)) {
      const under = underdogSide(b);
      parts.push(
        h(
          'p',
          { class: 'cup-event' },
          ct('cup.event'),
          under === null ? '' : ` · ${ct('cup.underdog', { name: names[under] })}`,
        ),
      );
    }
    if (s.spec.decider === 'pick') parts.push(pickBox(names));
    const startNow = h('button', {
      class: 'btn btn-primary',
      text: ct('cup.startNow'),
      attrs: { type: 'button' },
    });
    startNow.addEventListener('click', () => requestStart());
    const waiting = beat === 'wait';
    parts.push(
      h(
        'div',
        { class: 'cup-actions' },
        h('span', {
          class: 'cup-countdown',
          text: waiting
            ? ct('cup.waiting')
            : s.spec.decider === 'pick' && pick === null && sec <= 0
              ? ct('cup.pick.need')
              : ct('cup.countdown', { s: sec }),
        }),
        waiting ? null : startNow,
      ),
    );
    show(...parts);
  }

  function pickBox(names: [string, string]): HTMLElement {
    const box = h(
      'div',
      { class: 'cup-pick', attrs: { role: 'group' } },
      h('span', { class: 'cup-pick-lead', text: ct('cup.pick.lead') }),
    );
    ([0, 1] as const).forEach((side) => {
      const b = h('button', {
        class: pick === side ? 'btn btn-primary' : 'btn',
        text: ct('cup.pick.side', { name: names[side] }),
        attrs: { type: 'button', 'aria-pressed': String(pick === side) },
      });
      b.addEventListener('click', () => {
        b.setAttribute('aria-pressed', 'true');
        setPick(side);
      });
      box.append(b);
    });
    return box;
  }

  let introLeft = 0;
  function rerenderIntro(): void {
    if (!state || !slot || !batch || (beat !== 'intro' && beat !== 'wait')) return;
    renderIntro(state, slot, batch, introLeft);
  }

  /** The intro ended or the streamer started: play as soon as the battle (and a pick) is ready. */
  function requestStart(): void {
    if (!state || (beat !== 'intro' && beat !== 'wait')) return;
    startWanted = true;
    if (state.spec.decider === 'pick' && pick === null) {
      stopTimer();
      rerenderIntro();
      return;
    }
    if (!liveReady) {
      stopTimer();
      setBeat('wait');
      rerenderIntro();
      return;
    }
    begin();
  }

  function begin(): void {
    if (!state || (state.spec.decider === 'pick' && pick === null)) return;
    stopTimer();
    if (!live?.play()) return;
    setBeat('battle');
    renderBattle();
  }

  /** The battle's header while it plays: round, matchup, the pre-match chance and the pick. */
  function renderBattle(): void {
    const s = state;
    const sl = slot;
    if (!s || !sl || !batch) return;
    const [ea, eb] = sl.sides;
    const names: [string, string] = [teamLabel(ea.sp, ea.n), teamLabel(eb.sp, eb.n)];
    const a = shareA(batch);
    show(
      h('p', { class: 'cup-round-label', text: matchTitle(s, sl.matchIndex) }),
      h(
        'p',
        { class: 'cup-matchup cup-matchup-small' },
        matchupIconsEl(ea.sp, eb.sp, 32, 'cup-matchup-icons'),
        h('span', { text: `${names[0]} vs ${names[1]}` }),
        h('span', { class: 'cup-basis', text: ct('cup.chance', pair(a)) }),
      ),
      pick !== null
        ? h('p', { class: 'cup-basis', text: ct('cup.pick.chosen', { name: names[pick] }) })
        : null,
    );
  }

  function onBattleEnd(s: CupState, sl: CupBattleSlot, b: BatchCounts, end: LiveEnd): void {
    const result: CupBattleResult = {
      outcome: end.summary.outcome,
      endReason: end.summary.endReason,
      strengthA: strengthRatio(end.trace, end.trace.frames.length - 1),
    };
    const iv: IvTuple[] = end.log.map((x) => [x.tick, x.card, x.side] as const);
    const input: BattleInput = {
      iv,
      rr: end.rerolls,
      ...(s.spec.decider === 'pick' && pick !== null ? { pick } : {}),
    };
    let next: CupState;
    try {
      next = recordBattle(s, input, result, needsBatch(result) ? b : undefined);
    } catch (err) {
      fail(err);
      return;
    }
    state = next;
    writeCheckpoint(storage, next);
    remote?.onResult({
      battleIndex: sl.battleIndex,
      input,
      result,
      ...(needsBatch(result) ? { batch: b } : {}),
    });
    const my = token;
    void bannersOf(next, sl, b, end.trace, end.log).then(
      (list) => {
        if (my !== token) return;
        banners.set(sl.battleIndex, list);
        durations.set(sl.battleIndex, end.summary.duration);
        showResult(next, sl, b);
      },
      (err: unknown) => {
        if (my === token) fail(err);
      },
    );
  }

  /**
   * The banners of a recorded battle (docs/CUP.md §15): UPSET from the match batch when the battle
   * decided the match, COMEBACK from its trace, CARD SWING from the same run without its cards.
   */
  async function bannersOf(
    s: CupState,
    sl: CupBattleSlot,
    b: BatchCounts,
    trace: FreeTrace,
    log: readonly Intervention[],
  ): Promise<CupBanner[]> {
    const m = viewCup(s).matches[sl.matchIndex];
    const g = m?.games[sl.game];
    if (!m || !g) return [];
    let withoutCards = g.battleWinner;
    if (log.length > 0) {
      const config = cupFreeConfig(battleRequest(sl, NO_INPUT));
      const rep = await pool.replayLive(config, sl.run, []);
      if (!rep.summary) throw new Error('no summary');
      const plain: CupBattleResult = {
        outcome: rep.summary.outcome,
        endReason: rep.summary.endReason,
        strengthA: strengthRatio(rep.trace, rep.trace.frames.length - 1),
      };
      withoutCards = decideBattle(plain, b, s.spec.seed, sl.matchIndex, sl.game).winner;
    }
    const decided = m.winner !== null && m.games.length === sl.game + 1;
    return cupBanners({
      batch: b,
      trace,
      battleWinner: g.battleWinner,
      cards: log.length,
      withoutCards,
      matchWinner: decided ? (m.winner === m.entrants[0] ? 0 : 1) : null,
    });
  }

  function bannerList(list: readonly CupBanner[] | undefined): HTMLElement | null {
    if (!list || list.length === 0) return null;
    return h(
      'ul',
      { class: 'live-banners cup-banners' },
      ...list.map((k) =>
        h('li', { class: `live-banner live-banner-${k}`, text: t(BANNER_KEYS[k]) }),
      ),
    );
  }

  /** The result beat: winner, the series, and how a drawn battle was decided (only then). */
  function showResult(s: CupState, sl: CupBattleSlot, b: BatchCounts): void {
    token++;
    setBeat('result');
    renderBracketBox();
    let left = BEAT_MS.result / 1000;
    const render = (sec: number): void => {
      left = sec;
      renderResult(s, sl, b, sec);
    };
    redraw = () => renderResult(s, sl, b, left);
    render(left);
    countdown(BEAT_MS.result, render, () => showRecap(s, sl));
  }

  function resultLines(s: CupState, sl: CupBattleSlot, b: BatchCounts): HTMLElement[] {
    const view = viewCup(s);
    const m = view.matches[sl.matchIndex];
    const g = m?.games[sl.game];
    if (!m || !g) return [];
    const names: [string, string] = [nameOf(s, m.entrants[0]), nameOf(s, m.entrants[1])];
    const out: HTMLElement[] = [];
    const done = m.winner !== null;
    const head =
      done && m.bestOf > 1
        ? ct('cup.result.series', { name: names[g.winner], a: m.wins[0], b: m.wins[1] })
        : ct('cup.result.win', { name: names[g.winner] });
    out.push(h('p', { class: 'cup-winner', text: head }));
    const list = bannerList(banners.get(sl.battleIndex));
    if (list) out.push(list);
    if (!done) {
      out.push(
        h('p', {
          class: 'cup-series',
          text: ct('cup.result.seriesOn', { a: m.wins[0], b: m.wins[1] }),
        }),
      );
    }
    if (isWinOnDecision(g.battleBy)) {
      out.push(h('p', { class: 'cup-decision', text: ct('cup.result.decision') }));
      const detail =
        g.battleBy === 'strength'
          ? ct('cup.by.strength', pair(g.result.strengthA))
          : g.battleBy === 'batch'
            ? ct('cup.by.batch', { a: b.a, b: b.b })
            : ct('cup.by.coin');
      out.push(h('p', { class: 'cup-decision-detail', text: detail }));
    }
    if (g.by === 'pick') {
      out.push(
        h('p', {
          class: 'cup-pick-result',
          text: ct('cup.by.pick', { pick: names[g.winner], battle: names[g.battleWinner] }),
        }),
        h('p', {
          class: 'cup-agreement',
          text: ct('cup.agreement', {
            agree: view.agreement.agree,
            total: view.agreement.total,
          }),
        }),
      );
    }
    return out;
  }

  function renderResult(s: CupState, sl: CupBattleSlot, b: BatchCounts, sec: number): void {
    const next = h('button', { class: 'btn', text: ct('cup.next'), attrs: { type: 'button' } });
    next.addEventListener('click', () => showRecap(s, sl));
    show(
      h('p', { class: 'cup-round-label', text: matchTitle(s, sl.matchIndex) }),
      ...resultLines(s, sl, b),
      h(
        'div',
        { class: 'cup-actions' },
        h('span', { class: 'cup-countdown', text: ct('cup.nextIn', { s: sec }) }),
        next,
      ),
      shareRow(s),
    );
  }

  /** The recap beat: the bracket as it stands and the next match. */
  function showRecap(s: CupState, sl: CupBattleSlot): void {
    token++;
    setBeat('recap');
    const view = viewCup(s);
    if (!view.next) {
      showChampion(s, view);
      return;
    }
    precompute(s, sl.matchIndex);
    recapSlot = sl;
    let left = BEAT_MS.recap / 1000;
    const render = (sec: number): void => {
      left = sec;
      renderRecap(s, view, sec);
    };
    redraw = () => renderRecap(s, view, left);
    render(left);
    countdown(BEAT_MS.recap, render, () => nextBattle());
  }

  /** The recap card: the match just played, how it went, and the next match (#278). */
  function recapCard(s: CupState, view: CupView, sl: CupBattleSlot): HTMLElement {
    const m = view.matches[sl.matchIndex];
    const g = m?.games[sl.game];
    const n = view.next;
    const parts: (HTMLElement | null)[] = [
      h('p', {
        class: 'cup-round-label',
        text: `${ct('cup.recap.last')} · ${matchTitle(s, sl.matchIndex)}`,
      }),
    ];
    if (m && g) {
      const names: [string, string] = [nameOf(s, m.entrants[0]), nameOf(s, m.entrants[1])];
      const d = durations.get(sl.battleIndex);
      parts.push(
        h('p', {
          class: 'cup-recap-line',
          text: ct('cup.recap.result', {
            a: names[0],
            b: names[1],
            winner: names[g.winner],
            time: d === undefined ? '–' : formatDuration(d),
          }),
        }),
      );
      if (isWinOnDecision(g.battleBy)) {
        parts.push(h('p', { class: 'cup-decision', text: ct('cup.result.decision') }));
      }
      parts.push(bannerList(banners.get(sl.battleIndex)));
    }
    if (n) {
      const key = batchKey(n);
      const known = resolved.get(key);
      parts.push(
        h('p', {
          class: 'cup-next-match',
          text: ct('cup.nextMatch', { a: nameOf(s, n.entrants[0]), b: nameOf(s, n.entrants[1]) }),
        }),
        known
          ? h('p', {
              class: 'cup-basis',
              text: ct('cup.chance', pair(shareA(known))),
            })
          : null,
      );
    }
    return h('section', { class: 'cup-recap-card' }, ...parts);
  }

  function renderRecap(s: CupState, view: CupView, sec: number): void {
    const n = view.next;
    const lastSlot = recapSlot;
    const next = h('button', {
      class: 'btn btn-primary',
      text: ct('cup.next'),
      attrs: { type: 'button' },
    });
    next.addEventListener('click', () => nextBattle());
    show(
      h('h3', { class: 'cup-recap-title', text: ct('cup.recap') }),
      lastSlot ? recapCard(s, view, lastSlot) : null,
      h(
        'div',
        { class: 'cup-actions' },
        h('span', { class: 'cup-countdown', text: ct('cup.nextIn', { s: sec }) }),
        next,
      ),
      renderBracket(s.spec, view, { current: n?.matchIndex ?? null }),
    );
    bracketBox.hidden = true;
  }

  function showChampion(s: CupState, view: CupView): void {
    token++;
    stopTimer();
    // A finished cup is not resumed; its link keeps it.
    clearCheckpoint(storage);
    slot = null;
    setBeat('champion');
    bracketBox.hidden = true;
    const champ = view.champion;
    const again = h('button', {
      class: 'btn btn-primary',
      text: ct('cup.newCup'),
      attrs: { type: 'button' },
    });
    again.addEventListener('click', () => {
      state = null;
      seed = newSeed();
      live?.close();
      (remote ? renderWaiting : renderSetup)();
    });
    const e = champ === null ? undefined : s.spec.entries[champ];
    show(
      h(
        'p',
        { class: 'cup-champion' },
        e ? speciesIconEl(e.sp, 64, 'cup-champion-icon') : null,
        ct('cup.champion', { name: nameOf(s, champ) }),
      ),
      s.spec.decider === 'pick'
        ? h('p', {
            class: 'cup-agreement',
            text: ct('cup.agreement', { agree: view.agreement.agree, total: view.agreement.total }),
          })
        : null,
      h('div', { class: 'cup-actions' }, again),
      shareRow(s),
      renderBracket(s.spec, view, { current: null }),
    );
  }

  // ------------------------------------------------------------------ cup link (#277)

  /** Every battle of a link, re-simulated on the workers in order, then the link view. */
  async function openLink(text: string): Promise<void> {
    token++;
    const my = token;
    stopTimer();
    live?.close();
    slot = null;
    state = null;
    const decoded = decodeCup(text);
    if (!decoded.ok) {
      setBeat('error');
      lastError = '';
      show(
        h('p', {
          class: 'cup-status cup-error',
          text: ct(decoded.error === 'newer' ? 'cup.link.newer' : 'cup.link.invalid'),
        }),
        newCupButton(),
      );
      return;
    }
    const { spec, inputs, w } = decoded.payload;
    banners.clear();
    durations.clear();
    setBeat('replaying');
    bracketBox.hidden = true;
    const progress = (done: number): void => {
      const bar = h('progress', { class: 'cup-progress' });
      bar.max = Math.max(1, inputs.length);
      bar.value = done;
      show(
        h('p', {
          class: 'cup-status',
          text: ct('cup.link.replaying', { done, total: inputs.length }),
        }),
        bar,
      );
    };
    progress(0);
    try {
      let s = createCup(spec);
      for (const input of inputs) {
        const next = viewCup(s).next;
        if (!next) throw new RangeError('more inputs than battles');
        const config = cupFreeConfig(battleRequest(next, input));
        const rep = await pool.replayLive(config, next.run, ivOf(input.iv));
        if (my !== token) return;
        if (!rep.summary) throw new Error('no summary');
        const result: CupBattleResult = {
          outcome: rep.summary.outcome,
          endReason: rep.summary.endReason,
          strengthA: strengthRatio(rep.trace, rep.trace.frames.length - 1),
        };
        const b = needsBatch(result) ? await batchFor(next, Priority.WhatIf) : undefined;
        if (my !== token) return;
        s = recordBattle(s, input, result, b);
        progress(s.log.length);
      }
      state = s;
      showLink(s, text, sameWinners(s, w));
    } catch (err) {
      if (my === token) fail(err);
    }
  }

  function newCupButton(): HTMLElement {
    const b = h('button', {
      class: 'btn btn-primary',
      text: ct('cup.newCup'),
      attrs: { type: 'button' },
    });
    b.addEventListener('click', () => {
      state = null;
      seed = newSeed();
      live?.close();
      opts.setAddress('#cup=play');
      renderEntry();
    });
    return h('div', { class: 'cup-actions' }, b);
  }

  /** The link view: the check, the champion, the bracket; a match replays its battles. */
  function showLink(s: CupState, text: string, same: boolean): void {
    setBeat('link');
    const view = viewCup(s);
    const games = h('div', { class: 'cup-actions cup-games' });
    const pickMatch = (matchIndex: number): void => {
      const m = viewCup(s).matches[matchIndex];
      if (!m) return;
      const my = ++linkToken;
      const draw = (): void => {
        games.replaceChildren(
          h('span', { class: 'cup-round-label', text: matchTitle(s, matchIndex) }),
          ...m.games.map((g) => {
            const b = h('button', {
              class: 'btn btn-small',
              text: ct('cup.link.game', { n: g.game + 1 }),
              attrs: { type: 'button' },
            });
            b.addEventListener('click', () => watch(s, g.battleIndex));
            return h('span', { class: 'cup-game' }, b, bannerList(banners.get(g.battleIndex)));
          }),
        );
      };
      draw();
      // The banners of the match's battles (#278), one after another on the live worker, then the
      // first battle plays; a newer pick drops this one.
      void (async () => {
        const slots = replayCupSlots(s);
        for (const g of m.games) {
          const sl = slots[g.battleIndex];
          const rec = s.log[g.battleIndex];
          if (!sl || !rec || banners.has(g.battleIndex)) continue;
          const b = await batchFor(sl, Priority.WhatIf);
          if (my !== linkToken) return;
          const config = cupFreeConfig(battleRequest(sl, rec.input));
          const rep = await pool.replayLive(config, sl.run, ivOf(rec.input.iv));
          if (my !== linkToken) return;
          const list = await bannersOf(s, sl, b, rep.trace, ivOf(rec.input.iv));
          if (my !== linkToken) return;
          banners.set(g.battleIndex, list);
        }
        draw();
        const first = m.games[0];
        if (first) watch(s, first.battleIndex);
      })().catch(() => undefined);
    };
    const champ = view.champion;
    show(
      h('h3', { class: 'cup-recap-title', text: ct('cup.link.title') }),
      h('p', {
        class: same ? 'cup-status' : 'cup-status cup-error',
        text: ct(same ? 'cup.link.same' : 'cup.link.differs'),
      }),
      champ !== null
        ? h('p', { class: 'cup-champion' }, ct('cup.champion', { name: nameOf(s, champ) }))
        : h('p', { class: 'cup-basis', text: ct('cup.link.inProgress', { done: s.log.length }) }),
      h('p', { class: 'cup-basis', text: ct('cup.link.pickMatch') }),
      games,
      h(
        'div',
        { class: 'cup-actions' },
        h('a', {
          class: 'btn btn-small',
          text: ct('cup.share.card'),
          attrs: { href: resultUrl(s), target: '_blank', rel: 'noopener' },
        }),
      ),
      newCupButton(),
      renderBracket(s.spec, view, { current: null, onMatch: pickMatch }),
    );
    redraw = () => showLink(s, text, same);
  }

  /** Replays one battle of a shared cup in Live battle mode, under its recorded cards. */
  function watch(s: CupState, battleIndex: number): void {
    const rec = s.log[battleIndex];
    const replayed = replayCupSlots(s)[battleIndex];
    if (!rec || !replayed) return;
    const lv = ensureLive();
    const config = cupFreeConfig(battleRequest(replayed, rec.input));
    lv.cup(
      config,
      replayed.run,
      {
        drawIndex: replayed.game,
        onReady: () => void lv.play(),
        onEnd: () => undefined,
      },
      ivOf(rec.input.iv),
    );
    lv.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // ------------------------------------------------------------------ chrome

  function relocalize(): void {
    titleEl.textContent = ct('cup.title');
    exitBtn.textContent = ct('cup.exit');
    disclaimer.textContent = ct('cup.disclaimer');
    if (beat === 'setup' && remote) renderWaiting();
    else if (beat === 'setup') (redraw === renderEntry ? renderEntry : renderSetup)();
    else if (beat === 'prep') renderPrep();
    else if (beat === 'error') renderError();
    else if (beat === 'intro' || beat === 'wait') rerenderIntro();
    else if (beat === 'champion' && state) showChampion(state, viewCup(state));
    else if (beat === 'result' || beat === 'recap' || beat === 'link') redraw?.();
    else if (beat === 'replaying') return;
    else renderBattle();
    renderBracketBox();
  }

  exitBtn.addEventListener('click', () => {
    token++;
    stopTimer();
    live?.close();
    state = null;
    slot = null;
    seed = newSeed();
    renderSetup();
    opts.onExit();
  });
  onLangChange(() => relocalize());
  relocalize();

  return {
    el,
    open() {
      if (beat === 'setup') (remote ? renderWaiting : renderEntry)();
      el.scrollIntoView({ block: 'start' });
    },
    session,
    command,
    openLink(text) {
      void openLink(text);
      el.scrollIntoView({ block: 'start' });
    },
  };
}
