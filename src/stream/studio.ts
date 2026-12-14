import '../assets/fonts/pretendard/pretendard-variable-dynamic-subset.css';
import '../assets/fonts/pretendard-fallback.css';
import '../ui/styles.css';
import '../ui/cup/cup.css';
import './studio.css';
import { localStorageOrNull } from '../pages/legacy-storage';
import { pageLang } from '../pages/routes';
import type { CupFormat } from '../sim/cup/bracket';
import { createCup, viewCup, type CupState } from '../sim/cup/cup';
import { curatedBracket, curatedEntries } from '../sim/cup/curated';
import type { CupDecider } from '../sim/cup/decide';
import { renderBracket } from '../ui/cup/bracket-view';
import { CUP_LENGTHS, DEFAULT_LENGTH, LENGTH_PRESETS } from '../ui/cup/cup-estimate';
import { matchNumber, roundName } from '../ui/cup/cup-model';
import { ct, type CupKey } from '../ui/cup/cup-words';
import { h, uniqueId } from '../ui/dom';
import { getLang, initLang, t, teamLabel, type MsgKey } from '../ui/i18n';
import {
  openStreamLink,
  type Beat,
  type CheckBody,
  type CommandBody,
  type ResultBody,
  type StatusBody,
  type StreamLink,
} from './protocol';
import {
  appendLog,
  applyResult,
  battleOutcome,
  battleTeams,
  beatChanged,
  CHECK_TIMEOUT_MS,
  checkVerdict,
  cardId,
  cardSides,
  clockText,
  linkState,
  readSession,
  secondsLeft,
  writeSession,
  type LinkState,
  type LogEntry,
  type StudioSession,
} from './studio-model';
import { st, type StudioKey } from './studio-words';

/*
 * The streamer's control page /studio/ (#314, RENEWAL-1.0 §3.3; docs/CUP.md §17). It holds the
 * authoritative cup state and stores it with the session log in this browser, opens the broadcast
 * view /overlay/ as a popup, sends the streamer's commands and shows what the overlay reports. It
 * runs no simulation: the overlay plays the battle the state is at and sends each result back,
 * and the studio records it through the cup model (`applyResult`).
 */

/** Log lines shown on the page; "Copy the log" copies all of them. */
const LOG_SHOWN = 50;

const newSeed = (): number => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] as number;
};

const overlayPath = (): string => (getLang() === 'en' ? '/en/overlay/' : '/overlay/');

export function startStudio(): void {
  const root = document.getElementById('studio');
  if (!root) return;
  initLang(pageLang(location.pathname, document.documentElement.lang));
  const storage = localStorageOrNull();

  let session: StudioSession | null = null;
  let format: CupFormat = LENGTH_PRESETS.find((p) => p.id === DEFAULT_LENGTH)?.format ?? 'std16';
  let decider: CupDecider = 'live';
  let seed = newSeed();
  let status: StatusBody | null = null;
  let statusText = '';
  let statusAt = 0;
  let lastSeen: number | null = null;
  let link: LinkState = 'waiting';
  let saved = true;
  let offerKey = '';
  let pickKey = '';

  // ---------------------------------------------------------------- head

  const openBtn = h('button', {
    class: 'btn btn-primary',
    text: st('studio.open'),
    attrs: { type: 'button', 'data-studio': 'open' },
  });
  const openLink = h('a', {
    text: st('studio.openLink'),
    attrs: { href: overlayPath(), target: 'tvt-overlay', 'data-studio': 'open-link' },
  });
  const openNote = h('p', { class: 'hint studio-open-note' });
  {
    const [before, after] = st('studio.openNote', { link: '\u0000' }).split('\u0000');
    openNote.append(before ?? '', openLink, after ?? '');
  }
  const blocked = h('p', { class: 'studio-warn', text: st('studio.openBlocked') });
  blocked.hidden = true;
  openBtn.addEventListener('click', () => {
    const w = window.open(overlayPath(), 'tvt-overlay', 'popup,width=1280,height=720');
    blocked.hidden = w !== null;
  });
  const linkEl = h('p', {
    class: 'studio-link',
    attrs: { role: 'status', 'data-link': link },
    text: st('studio.link.waiting'),
  });
  const savedEl = h('p', { class: 'studio-warn', text: st('studio.notSaved') });
  savedEl.hidden = true;

  // ---------------------------------------------------------------- session-start check

  const checkBtn = h('button', {
    class: 'btn',
    text: st('studio.check.run'),
    attrs: { type: 'button', 'data-studio': 'check' },
  });
  const checkWhy = h('p', { class: 'hint studio-check-why' });
  const checkOut = h('p', { class: 'studio-check-out', attrs: { role: 'status' } });
  const checkMore = h('p', { class: 'hint studio-check-more' });
  let checking = false;
  let checkTimer: ReturnType<typeof setTimeout> | null = null;
  checkBtn.addEventListener('click', () => {
    checking = true;
    checkOut.textContent = st('studio.check.running');
    checkMore.textContent = '';
    if (checkTimer !== null) clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      checkTimer = null;
      checking = false;
      checkOut.textContent = st('studio.check.noAnswer');
      updateCheck();
    }, CHECK_TIMEOUT_MS);
    updateCheck();
    stream.send({ type: 'check', body: {} });
  });

  /** The button only while no cup runs and an overlay answers; the hint says why not. */
  function updateCheck(): void {
    const why =
      run !== null
        ? st('studio.check.duringCup')
        : link !== 'ok'
          ? st('studio.check.needOverlay')
          : '';
    checkBtn.disabled = checking || why !== '';
    checkWhy.textContent = why;
    checkWhy.hidden = why === '';
  }

  function onCheck(body: CheckBody): void {
    if (body.phase === 'running') {
      checkOut.textContent = st('studio.check.running');
      return;
    }
    if (checkTimer !== null) clearTimeout(checkTimer);
    checkTimer = null;
    checking = false;
    if (body.phase === 'done') {
      const v = checkVerdict(body.notes);
      checkOut.replaceChildren(
        st(`studio.check.level.${v.level}`),
        ...(v.big ? [h('br'), st(`studio.check.big.${v.big}`)] : []),
      );
      checkMore.replaceChildren(
        st('studio.check.detail', {
          workers: body.workers,
          max: body.maxWorkers,
          factor: body.cObs.toFixed(2),
          ms: body.ms.join(' / '),
        }),
        h('br'),
        st('studio.check.reload'),
      );
    } else {
      checkOut.textContent = st(`studio.check.${body.phase}`);
      checkMore.textContent = '';
    }
    updateCheck();
  }

  const stage = h('div', { class: 'studio-stage' });
  root.append(
    h(
      'header',
      { class: 'studio-head' },
      h('h1', { text: `${st('studio.title')} · ${ct('cup.title')}` }),
      h('p', { class: 'studio-lead', text: st('studio.lead') }),
      h('div', { class: 'studio-open' }, openBtn, linkEl),
      openNote,
      blocked,
      savedEl,
      h(
        'section',
        { class: 'studio-check', attrs: { 'aria-labelledby': 'studio-check-title' } },
        h('h2', { text: st('studio.check'), attrs: { id: 'studio-check-title' } }),
        h('p', { class: 'hint', text: st('studio.check.note') }),
        h('div', { class: 'studio-check-row' }, checkBtn, checkWhy),
        checkOut,
        checkMore,
      ),
    ),
    stage,
  );

  // ---------------------------------------------------------------- channel

  const stream: StreamLink<'studio'> = openStreamLink('studio', (e, verdict) => {
    lastSeen = Date.now();
    updateLink();
    if (verdict === 'resync' || e.type === 'hello') {
      sendSession();
      return;
    }
    if (e.type === 'status') onStatus(e.body);
    else if (e.type === 'check') onCheck(e.body);
    else onResult(e.body);
  });

  function sendSession(): void {
    if (session) stream.send({ type: 'session', body: { state: session.state } });
  }

  function save(next: StudioSession): void {
    session = next;
    saved = writeSession(storage, next);
    savedEl.hidden = saved;
  }

  function log(e: LogEntry): void {
    if (!session) return;
    save({ state: session.state, log: appendLog(session.log, e) });
    run?.refreshLog();
  }

  function updateLink(): void {
    const next = linkState(lastSeen, Date.now());
    if (next === link) return;
    if (session && (next === 'ok' || link === 'ok'))
      log({ t: Date.now(), k: 'link', on: next === 'ok' });
    link = next;
    linkEl.dataset['link'] = next;
    linkEl.textContent = st(`studio.link.${next}`);
    updateCheck();
    run?.update();
  }

  function onStatus(body: StatusBody): void {
    const text = JSON.stringify(body);
    // The overlay's heartbeat repeats its last status; it only proves the overlay is there.
    if (text === statusText) return;
    if (session && beatChanged(status, body)) {
      log({ t: Date.now(), k: 'beat', battle: body.battleIndex, beat: body.beat });
    }
    status = body;
    statusText = text;
    statusAt = Date.now();
    run?.update();
  }

  function onResult(body: ResultBody): void {
    if (!session) return;
    const v = applyResult(session.state, body);
    if (v.kind === 'old') return;
    if (v.kind === 'resend') {
      sendSession();
      return;
    }
    const now = Date.now();
    const out = battleOutcome(v.state, body.battleIndex);
    let lines = session.log;
    if (out.winner !== null) {
      lines = appendLog(lines, {
        t: now,
        k: 'result',
        battle: body.battleIndex,
        winner: out.winner,
      });
    }
    if (out.champion !== null)
      lines = appendLog(lines, { t: now, k: 'champion', entry: out.champion });
    save({ state: v.state, log: lines });
    run?.refresh();
  }

  function command(cmd: CommandBody['cmd'], extra: Pick<CommandBody, 'card' | 'side'> = {}): void {
    if (!session) return;
    const battleIndex = status?.battleIndex ?? session.state.log.length;
    stream.send({ type: 'command', body: { battleIndex, cmd, ...extra } });
    log({ t: Date.now(), k: 'cmd', battle: battleIndex, cmd, ...extra });
  }

  setInterval(() => {
    updateLink();
    run?.tick();
  }, 500);

  // ---------------------------------------------------------------- names

  const nameOf = (s: CupState, entry: number | null): string => {
    const e = entry === null ? undefined : s.spec.entries[entry];
    return e ? teamLabel(e.sp, e.n) : ct('cup.tbd');
  };

  function matchTitle(s: CupState, matchIndex: number): string {
    const m = viewCup(s).matches[matchIndex];
    if (!m) return '';
    const round = roundName(s.spec, m.round);
    if (round === 'final') return ct('cup.matchFinal');
    return ct('cup.match', { round: ct(`cup.round.${round}` as CupKey), n: matchNumber(m.slot) });
  }

  const cardName = (card: number): string => {
    const id = cardId(card);
    return id ? t(`card.${id}.name` as MsgKey) : String(card);
  };
  const cardEffect = (card: number): string => {
    const id = cardId(card);
    return id ? t(`card.${id}.effect` as MsgKey) : '';
  };

  function logLine(s: CupState, e: LogEntry): string {
    switch (e.k) {
      case 'start':
        return st('studio.log.start', { n: e.battle + 1 });
      case 'beat':
        return st('studio.log.beat', { n: e.battle + 1, beat: st(`studio.beat.${e.beat}`) });
      case 'result':
        return st('studio.log.result', { n: e.battle + 1, name: nameOf(s, e.winner) });
      case 'champion':
        return st('studio.log.champion', { name: nameOf(s, e.entry) });
      case 'link':
        return st(e.on ? 'studio.log.linkOn' : 'studio.log.linkOff');
      case 'cmd': {
        const teams = battleTeams(s, e.battle);
        const side =
          e.side === 2
            ? st('studio.card.both')
            : e.side !== undefined && teams
              ? nameOf(s, teams.entrants[e.side])
              : '';
        const what =
          e.cmd === 'card'
            ? st('studio.cmd.card', { card: `${cardName(e.card ?? -1)} → ${side}` })
            : e.cmd === 'pick'
              ? st('studio.cmd.pick', { name: side })
              : st(`studio.cmd.${e.cmd}` as StudioKey);
        return st('studio.log.cmd', { n: e.battle + 1, cmd: what });
      }
    }
  }

  // ---------------------------------------------------------------- setup and resume

  function radioGroup<T extends string>(
    legend: string,
    name: string,
    options: readonly { value: T; label: string; hint?: string }[],
    current: T,
    onPick: (v: T) => void,
  ): HTMLElement {
    const group = h('fieldset', { class: 'cup-choice' }, h('legend', { text: legend }));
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
    run = null;
    updateCheck();
    const lang = getLang();
    const startBtn = h('button', {
      class: 'btn btn-primary',
      text: st('studio.start'),
      attrs: { type: 'button', 'data-studio': 'start' },
    });
    startBtn.addEventListener('click', startCup);
    const preview = createCup({ format, decider, entries: curatedEntries(format), seed });
    stage.replaceChildren(
      h(
        'section',
        { class: 'panel studio-panel' },
        h('h2', { text: st('studio.setup') }),
        h(
          'div',
          { class: 'cup-setup' },
          radioGroup(
            ct('cup.setup.length'),
            'studio-length',
            LENGTH_PRESETS.map((p) => ({
              value: p.format,
              label: `${ct(`cup.length.${p.id}` as CupKey)} · ${ct('cup.length.estimate', {
                min: CUP_LENGTHS[p.format][decider].minutes,
              })}`,
              hint: `${curatedBracket(p.format).name[lang]} · ${ct(`cup.format.${p.format}` as CupKey)}`,
            })),
            format,
            (v) => {
              format = v;
              renderSetup();
            },
          ),
          radioGroup(
            ct('cup.setup.decider'),
            'studio-decider',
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
      ),
    );
  }

  function startCup(): void {
    const state = createCup({ format, decider, entries: curatedEntries(format), seed });
    seed = newSeed();
    begin({ state, log: [] });
  }

  function begin(s: StudioSession): void {
    status = null;
    statusText = '';
    save({
      state: s.state,
      log: appendLog(s.log, { t: Date.now(), k: 'start', battle: s.state.log.length }),
    });
    renderRun();
    sendSession();
  }

  function renderEntry(): void {
    const stored = readSession(storage);
    if (stored.kind === 'none') {
      renderSetup();
      return;
    }
    run = null;
    updateCheck();
    const restart = h('button', {
      class: stored.kind === 'ok' ? 'btn' : 'btn btn-primary',
      text: ct('cup.resume.restart'),
      attrs: { type: 'button', 'data-studio': 'restart' },
    });
    restart.addEventListener('click', renderSetup);
    if (stored.kind === 'unreadable') {
      stage.replaceChildren(
        h(
          'section',
          { class: 'panel studio-panel' },
          h('p', { class: 'cup-status cup-error', text: ct('cup.resume.unreadable') }),
          h('div', { class: 'cup-actions' }, restart),
        ),
      );
      return;
    }
    const s = stored.session.state;
    const view = viewCup(s);
    const preset = LENGTH_PRESETS.find((p) => p.format === s.spec.format);
    const resume = h('button', {
      class: 'btn btn-primary',
      text: ct('cup.resume.go'),
      attrs: { type: 'button', 'data-studio': 'resume' },
    });
    resume.addEventListener('click', () => begin(stored.session));
    stage.replaceChildren(
      h(
        'section',
        { class: 'panel studio-panel' },
        h('p', {
          class: 'cup-status',
          text: ct('cup.resume.found', {
            length: preset ? ct(`cup.length.${preset.id}` as CupKey) : s.spec.format,
            done: s.log.length,
          }),
        }),
        view.next
          ? h('p', {
              text: ct('cup.resume.next', {
                match: matchTitle(s, view.next.matchIndex),
                a: nameOf(s, view.next.entrants[0]),
                b: nameOf(s, view.next.entrants[1]),
              }),
            })
          : h('p', { text: st('studio.champion', { name: nameOf(s, view.champion) }) }),
        h('div', { class: 'cup-actions' }, view.next ? resume : null, restart),
        renderBracket(s.spec, view, { current: view.next?.matchIndex ?? null }),
      ),
    );
  }

  // ---------------------------------------------------------------- the cup in progress

  interface RunView {
    /** A new status or link state: texts, buttons, the card offer and the pick. */
    update(): void;
    /** A new state: the bracket, the champion and the log too. */
    refresh(): void;
    refreshLog(): void;
    /** The countdown, twice a second. */
    tick(): void;
  }
  let run: RunView | null = null;

  function renderRun(): void {
    const button = (text: string, data: string, primary = false): HTMLButtonElement =>
      h('button', {
        class: primary ? 'btn btn-primary' : 'btn',
        text,
        attrs: { type: 'button', 'data-studio': data },
      });

    const matchEl = h('p', { class: 'studio-match' });
    const beatEl = h('p', { class: 'studio-beat' });
    const advanceBtn = button(st('studio.advance.none'), 'advance', true);
    advanceBtn.addEventListener('click', () => command('advance'));
    const holdBtn = button(st('studio.hold'), 'hold');
    holdBtn.addEventListener('click', () => command(status?.held ? 'release' : 'hold'));

    const pickLeadId = uniqueId('studio-pick');
    const pickBtns = [button('', 'pick-0'), button('', 'pick-1')] as const;
    pickBtns.forEach((b, side) =>
      b.addEventListener('click', () => command('pick', { side: side as 0 | 1 })),
    );
    const pickChosen = h('p', { class: 'studio-chosen' });
    const pickBox = h(
      'div',
      { class: 'studio-pick', attrs: { role: 'group', 'aria-labelledby': pickLeadId } },
      h('h3', { id: pickLeadId, text: st('studio.pick') }),
      h('div', { class: 'cup-actions' }, ...pickBtns),
      pickChosen,
    );

    const cardsHeadId = uniqueId('studio-cards');
    const cardList = h('ul', { class: 'studio-card-list' });
    const rerollBtn = button(st('studio.reroll'), 'reroll');
    rerollBtn.addEventListener('click', () => command('reroll'));
    const skipBtn = button(st('studio.skip'), 'skip');
    skipBtn.addEventListener('click', () => command('skip'));
    const cardsBox = h(
      'div',
      { class: 'studio-cards', attrs: { role: 'group', 'aria-labelledby': cardsHeadId } },
      h('h3', { id: cardsHeadId, text: st('studio.cards') }),
      cardList,
      h('div', { class: 'cup-actions' }, rerollBtn, skipBtn),
    );

    const championEl = h('p', { class: 'cup-champion' });
    const nextBtn = button(st('studio.next'), 'next', true);
    nextBtn.addEventListener('click', renderSetup);
    const championBox = h(
      'div',
      { class: 'studio-champion' },
      championEl,
      h('div', { class: 'cup-actions' }, nextBtn),
    );

    const endBtn = button(st('studio.end'), 'end');
    const endYes = button(st('studio.end.yes'), 'end-yes');
    const endNo = button(st('studio.end.no'), 'end-no', true);
    const endAsk = h(
      'div',
      { class: 'studio-end-ask' },
      h('p', { text: st('studio.end.ask') }),
      h('div', { class: 'cup-actions' }, endNo, endYes),
    );
    endAsk.hidden = true;
    endBtn.addEventListener('click', () => {
      endAsk.hidden = false;
      endBtn.hidden = true;
      endNo.focus();
    });
    endNo.addEventListener('click', () => {
      endAsk.hidden = true;
      endBtn.hidden = false;
      endBtn.focus();
    });
    endYes.addEventListener('click', renderSetup);

    const bracketBox = h('details', { class: 'cup-bracket-box' });
    const bracketSlot = h('div', {});
    bracketBox.append(h('summary', { text: ct('cup.bracket') }), bracketSlot);

    const logList = h('ul', { class: 'studio-log-list' });
    const copyBtn = button(st('studio.log.copy'), 'copy-log');
    const copyNote = h('p', { class: 'hint', attrs: { role: 'status' } });
    copyBtn.addEventListener('click', () => {
      const s = session;
      if (!s) return;
      const text = s.log.map((e) => `${clockText(e.t)}  ${logLine(s.state, e)}`).join('\n');
      void navigator.clipboard.writeText(`${text}\n`).then(
        () => (copyNote.textContent = st('studio.log.copied')),
        () => (copyNote.textContent = st('studio.log.copyFailed')),
      );
    });

    const nowHeadId = uniqueId('studio-now');
    stage.replaceChildren(
      h(
        'section',
        { class: 'panel studio-panel', attrs: { 'aria-labelledby': nowHeadId } },
        h('h2', { id: nowHeadId, text: st('studio.now') }),
        matchEl,
        beatEl,
        h('div', { class: 'cup-actions studio-controls' }, advanceBtn, holdBtn),
        pickBox,
        cardsBox,
        championBox,
        h('div', { class: 'studio-end' }, endBtn, endAsk),
        bracketBox,
      ),
      h(
        'section',
        { class: 'panel studio-panel studio-log' },
        h('h2', { text: st('studio.log') }),
        h('p', { class: 'hint', text: st('studio.log.note', { n: LOG_SHOWN }) }),
        h('div', { class: 'cup-actions' }, copyBtn),
        copyNote,
        logList,
      ),
    );

    const view: RunView = {
      update() {
        const s = session?.state;
        if (!s) return;
        const live = link === 'ok' && status !== null;
        const champ = viewCup(s).champion;
        const b: Beat | null = live && status ? status.beat : null;
        const teams = status ? battleTeams(s, status.battleIndex) : null;
        if (status && teams) {
          const m = viewCup(s).matches[teams.matchIndex];
          const base = st('studio.match', {
            match: matchTitle(s, teams.matchIndex),
            a: nameOf(s, teams.entrants[0]),
            b: nameOf(s, teams.entrants[1]),
          });
          matchEl.textContent =
            m && m.bestOf > 1
              ? `${base} · ${st('studio.series', { a: m.wins[0], b: m.wins[1] })}`
              : base;
        } else {
          matchEl.textContent = status ? '' : st('studio.noStatus');
        }
        view.tick();

        const advance: Partial<Record<Beat, StudioKey>> = {
          intro: 'studio.advance.intro',
          result: 'studio.advance.result',
          recap: 'studio.advance.recap',
        };
        const key = b ? advance[b] : undefined;
        advanceBtn.textContent = st(key ?? 'studio.advance.none');
        advanceBtn.disabled = key === undefined;
        holdBtn.disabled = b === null || b === 'idle' || b === 'champion';
        holdBtn.textContent = st(status?.held ? 'studio.release' : 'studio.hold');
        holdBtn.setAttribute('aria-pressed', String(!!status?.held));

        const showPick =
          s.spec.decider === 'pick' &&
          teams !== null &&
          status !== null &&
          status.battleIndex === s.log.length &&
          b === 'intro';
        pickBox.hidden = !showPick;
        if (teams && status) {
          const key = `${status.battleIndex}`;
          if (key !== pickKey) {
            pickKey = key;
            pickBtns.forEach((btn, side) => {
              btn.textContent = st('studio.pick.side', {
                name: nameOf(s, teams.entrants[side as 0 | 1]),
              });
            });
          }
          pickChosen.textContent =
            status.pick !== undefined
              ? st('studio.pick.chosen', { name: nameOf(s, teams.entrants[status.pick]) })
              : '';
          pickBtns.forEach((btn, side) =>
            btn.setAttribute('aria-pressed', String(status?.pick === side)),
          );
        }

        const offer = live ? status?.offer : undefined;
        cardsBox.hidden = !offer;
        if (offer && teams && status) {
          const key = `${status.battleIndex}:${offer.cards.join(',')}`;
          if (key !== offerKey) {
            offerKey = key;
            cardList.replaceChildren(
              ...offer.cards.map((card) =>
                h(
                  'li',
                  { class: 'studio-card' },
                  h('strong', { text: cardName(card) }),
                  h('small', { class: 'hint', text: cardEffect(card) }),
                  h(
                    'div',
                    { class: 'cup-actions' },
                    ...cardSides(s.spec.mv, card).map((side) => {
                      const btn = button(
                        side === 2
                          ? st('studio.card.both')
                          : st('studio.card.side', { name: nameOf(s, teams.entrants[side]) }),
                        `card-${card}-${side}`,
                      );
                      btn.addEventListener('click', () => command('card', { card, side }));
                      return btn;
                    }),
                  ),
                ),
              ),
            );
          }
          rerollBtn.disabled = !offer.canReroll;
        } else {
          offerKey = '';
        }

        championBox.hidden = champ === null;
        championEl.textContent =
          champ === null ? '' : st('studio.champion', { name: nameOf(s, champ) });
      },
      refresh() {
        const s = session;
        if (!s) return;
        const v = viewCup(s.state);
        bracketSlot.replaceChildren(
          renderBracket(s.state.spec, v, { current: v.next?.matchIndex ?? null }),
        );
        view.refreshLog();
        view.update();
      },
      refreshLog() {
        const s = session;
        if (!s) return;
        logList.replaceChildren(
          ...(s.log.length === 0
            ? [h('li', { class: 'hint', text: st('studio.log.empty') })]
            : s.log
                .slice(-LOG_SHOWN)
                .reverse()
                .map((e) =>
                  h(
                    'li',
                    {},
                    h('time', {
                      text: clockText(e.t),
                      attrs: { datetime: new Date(e.t).toISOString() },
                    }),
                    ` ${logLine(s.state, e)}`,
                  ),
                )),
        );
      },
      tick() {
        if (!status) {
          beatEl.textContent = '';
          return;
        }
        const parts = [st('studio.beat', { beat: st(`studio.beat.${status.beat}`) })];
        const left = secondsLeft(status, statusAt, Date.now());
        if (left !== null) parts.push(st('studio.left', { s: left }));
        if (status.held) parts.push(st('studio.held'));
        beatEl.textContent = parts.join(' · ');
      },
    };
    run = view;
    updateCheck();
    pickKey = '';
    offerKey = '';
    view.refresh();
  }

  renderEntry();
}
