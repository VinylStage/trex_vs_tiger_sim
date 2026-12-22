import { h, uniqueId } from '../ui/dom';
import { getLang } from '../ui/i18n';
import {
  createChzzkChat,
  functionAnswerOf,
  type FunctionAnswer,
  type SocketLike,
} from './chat-chzzk';
import {
  DEFAULT_WINDOW_S,
  VOTE_WINDOWS_S,
  YOUTUBE_GRACE_MS,
  canLockPick,
  connOfChzzk,
  connOfSoop,
  connOfYouTube,
  delayMsOf,
  feedVote,
  needsLogin,
  startVote,
  viewVote,
  voteEndsAt,
  votesBody,
  votingPlatforms,
  type Conn,
  type Vote,
} from './chat-panel';
import { canSignOut, createSignOut } from './chat-signout';
import {
  createSoopChat,
  loadSoopSdk,
  tokenAnswerOf,
  type ScriptLike,
  type SdkHost,
  type TokenAnswer,
} from './chat-soop';
import { CHAT_PLATFORMS, type ChatMessage, type ChatPlatform, type Side } from './chat-tally';
import {
  createYouTubeChat,
  parseVideoId,
  type YouTubeChat,
  type YouTubeChatState,
} from './chat-youtube';
import type { VotesBody } from './protocol';
import { st, type StudioKey } from './studio-words';

/*
 * The studio's chat panel (#403, epic #397, ADR-0009): connect Chzzk, YouTube and SOOP, open a
 * timed vote on the battle on screen, show the counts per platform and in total, send the counts
 * to the overlay, and in a pick cup turn the result into the battle's pick. The DOM shell around
 * src/stream/chat-panel.ts; the adapters are src/stream/chat-*.ts.
 *
 * Chzzk and SOOP sign in through their Function (a full-page redirect; the cup is stored, so the
 * studio comes back where it was). Disconnecting keeps that sign-in for the next connection;
 * signing out is its own button (#415, src/stream/chat-signout.ts). YouTube takes the streamer's own API key, kept in memory only,
 * and polls only while a vote is open.
 */

/** What the panel needs to know about the battle on screen. */
export interface BattleInfo {
  readonly battleIndex: number;
  /** Team labels, for the panel and the overlay. */
  readonly labels: readonly [string, string];
  /** Species names a viewer may write instead of 1 or 2. */
  readonly names: readonly [string, string];
  readonly beat: string | null;
  readonly decider: string;
}

export interface ChatPanelOptions {
  readonly battle: () => BattleInfo | null;
  readonly sendVotes: (body: VotesBody) => void;
  readonly pick: (side: Side) => void;
}

export interface ChatPanel {
  readonly el: HTMLElement;
  /** The battle or beat changed. */
  update(): void;
  /** Twice a second: the countdown and the overlay's counts. */
  tick(): void;
}

const API = '/api/chat';

async function post(path: string): Promise<Response | null> {
  try {
    return await fetch(`${API}/${path}`, { method: 'POST', credentials: 'same-origin' });
  } catch {
    return null;
  }
}

const NETWORK = { ok: false, status: 0, json: () => Promise.resolve(null) };

const callFunction = async (path: string): Promise<FunctionAnswer> =>
  functionAnswerOf((await post(path)) ?? NETWORK);
const callToken = async (path: string): Promise<TokenAnswer> =>
  tokenAnswerOf((await post(path)) ?? NETWORK);

const sdkHost: SdkHost = {
  createScript: () => document.createElement('script') as unknown as ScriptLike,
  append: (s) => document.head.append(s as unknown as HTMLScriptElement),
  trustedTypes: (globalThis as { trustedTypes?: SdkHost['trustedTypes'] }).trustedTypes,
  sdkGlobal: () => (globalThis as { SOOP?: { ChatSDK?: unknown } }).SOOP?.ChatSDK,
};

/** `?chat=<platform>[-denied|-failed]` after a sign-in, then removed from the address. */
function takeSignInResult(): {
  platform: 'chzzk' | 'soop';
  result: 'ok' | 'denied' | 'failed';
} | null {
  const params = new URLSearchParams(location.search);
  const v = params.get('chat');
  if (v === null) return null;
  params.delete('chat');
  const rest = params.toString();
  history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
  const m = /^(chzzk|soop)(?:-(denied|failed))?$/.exec(v);
  if (!m) return null;
  return {
    platform: m[1] as 'chzzk' | 'soop',
    result: (m[2] as 'denied' | 'failed' | undefined) ?? 'ok',
  };
}

export function createChatPanel(o: ChatPanelOptions): ChatPanel {
  const conns: Record<ChatPlatform, Conn> = {
    chzzk: { kind: 'off' },
    youtube: { kind: 'off' },
    soop: { kind: 'off' },
  };
  const delayInputs = {} as Record<ChatPlatform, HTMLInputElement>;
  const statusEls = {} as Record<ChatPlatform, HTMLElement>;
  const loginBtns: Partial<Record<ChatPlatform, HTMLButtonElement>> = {};
  const logoutBtns: Partial<Record<ChatPlatform, HTMLButtonElement>> = {};
  const signedOut = { chzzk: false, soop: false };
  const connectBtns = {} as Record<ChatPlatform, HTMLButtonElement>;
  let vote: Vote | null = null;
  let sentKey = '';
  let ytPolling = false;
  let ytChecked = false;
  let ytStopTimer: ReturnType<typeof setTimeout> | null = null;
  let ytState: YouTubeChatState = { kind: 'idle' };
  let yt: YouTubeChat | null = null;

  const button = (text: string, data: string, primary = false): HTMLButtonElement =>
    h('button', {
      class: primary ? 'btn btn-primary' : 'btn',
      text,
      attrs: { type: 'button', 'data-chat': data },
    });

  // ---------------------------------------------------------------- messages

  function onMessages(messages: readonly ChatMessage[]): void {
    if (!vote) return;
    const next = feedVote(vote, messages);
    if (next === vote) return;
    vote = next;
    renderVote();
  }

  // ---------------------------------------------------------------- adapters

  const chzzk = createChzzkChat({
    openSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    requestSession: () => signOuts.chzzk.track(callFunction('chzzk/session')),
    subscribe: (key) =>
      signOuts.chzzk.track(
        callFunction(`chzzk/subscribe?sessionKey=${encodeURIComponent(key)}`),
      ),
    onMessages,
    onState: (s) => setConn('chzzk', connOfChzzk(s)),
  });
  const soop = createSoopChat({
    loadSdk: () => loadSoopSdk(sdkHost),
    requestToken: () => signOuts.soop.track(callToken('soop/token')),
    onMessages,
    onState: (s) => setConn('soop', connOfSoop(s)),
  });
  const signOuts = {
    chzzk: createSignOut({
      stop: () => chzzk.stop(),
      logout: () => callFunction('chzzk/logout'),
    }),
    soop: createSignOut({ stop: () => soop.stop(), logout: () => callFunction('soop/logout') }),
  };

  const ytKey = h('input', {
    attrs: { type: 'password', autocomplete: 'off', spellcheck: 'false', 'data-chat': 'yt-key' },
  });
  const ytVideo = h('input', {
    attrs: { type: 'text', autocomplete: 'off', spellcheck: 'false', 'data-chat': 'yt-video' },
  });
  const ytNote = h('p', { class: 'studio-warn', attrs: { role: 'status' } });
  ytNote.hidden = true;

  const ytConn = (): Conn => connOfYouTube(ytState, ytPolling, ytChecked);

  function connectYouTube(): void {
    const videoId = parseVideoId(ytVideo.value);
    const key = ytKey.value.trim();
    ytNote.hidden = videoId !== null;
    ytNote.textContent = videoId === null ? st('chat.yt.badVideo') : '';
    if (videoId === null || key === '') return;
    yt?.stop();
    ytChecked = false;
    ytPolling = false;
    yt = createYouTubeChat({
      key,
      videoId,
      fetch: (url) => fetch(url),
      onMessages,
      onState: (s) => {
        ytState = s;
        if (s.kind === 'live' && !ytChecked) {
          ytChecked = true;
          // The first read proves the key and the broadcast; between votes YouTube waits.
          if (!ytPolling) yt?.stop();
        }
        if (s.kind === 'problem') ytChecked = false;
        setConn('youtube', ytConn());
      },
    });
    yt.start();
  }

  function stopYouTube(): void {
    if (ytStopTimer !== null) clearTimeout(ytStopTimer);
    ytStopTimer = null;
    ytPolling = false;
    yt?.stop();
    yt = null;
    ytChecked = false;
    ytState = { kind: 'idle' };
    setConn('youtube', ytConn());
  }

  /** YouTube polls while a vote is open and a little after, for votes sent just before the end. */
  function pollYouTubeFor(v: Vote): void {
    if (!yt || !ytChecked) return;
    if (ytStopTimer !== null) clearTimeout(ytStopTimer);
    ytPolling = true;
    yt.start();
    ytStopTimer = setTimeout(
      () => {
        ytStopTimer = null;
        ytPolling = false;
        yt?.stop();
      },
      Math.max(0, voteEndsAt(v) - Date.now()) + YOUTUBE_GRACE_MS,
    );
  }

  // ---------------------------------------------------------------- platforms

  function setConn(p: ChatPlatform, c: Conn): void {
    conns[p] = c;
    statusEls[p].textContent =
      c.kind === 'problem'
        ? st(`chat.problem.${c.problem}` as StudioKey)
        : c.kind === 'retrying'
          ? st('chat.conn.retrying', { s: c.inS })
          : st(`chat.conn.${c.kind}` as StudioKey);
    statusEls[p].dataset['conn'] = c.kind;
    const on = c.kind !== 'off' && c.kind !== 'problem';
    connectBtns[p].textContent = st(on ? 'chat.disconnect' : 'chat.connect');
    connectBtns[p].setAttribute('aria-pressed', String(on));
    const login = loginBtns[p];
    if (login) login.hidden = !(c.kind === 'off' || needsLogin(c));
    const logout = logoutBtns[p];
    if (logout && p !== 'youtube') logout.hidden = !canSignOut(c, signedOut[p]);
    renderVote();
  }

  const signIn = (p: 'chzzk' | 'soop'): void => {
    location.assign(`${API}/${p}/login?lang=${getLang()}`);
  };

  async function signOut(p: 'chzzk' | 'soop'): Promise<void> {
    const buttons = [loginBtns[p], connectBtns[p], logoutBtns[p]];
    for (const b of buttons) if (b) b.disabled = true;
    back.hidden = true;
    const ok = await signOuts[p].run();
    for (const b of buttons) if (b) b.disabled = false;
    signedOut[p] = ok;
    setConn(p, conns[p]);
    back.textContent = st(ok ? 'chat.out.ok' : 'chat.out.failed', {
      platform: st(`chat.platform.${p}` as StudioKey),
    });
    back.hidden = false;
    // The pressed button was disabled, and is hidden after a sign-out.
    (ok ? loginBtns[p] : logoutBtns[p])?.focus();
  }

  function toggle(p: ChatPlatform): void {
    const on = conns[p].kind !== 'off' && conns[p].kind !== 'problem';
    const client = p === 'chzzk' ? chzzk : p === 'soop' ? soop : null;
    if (client) {
      if (on) client.stop();
      else client.start();
    } else if (on) stopYouTube();
    else connectYouTube();
  }

  const rows = CHAT_PLATFORMS.map((p) => {
    const name = st(`chat.platform.${p}` as StudioKey);
    const delayId = uniqueId(`chat-delay-${p}`);
    statusEls[p] = h('span', { class: 'chat-conn', attrs: { 'data-conn': 'off' } });
    connectBtns[p] = button(st('chat.connect'), `connect-${p}`);
    connectBtns[p].addEventListener('click', () => toggle(p));
    if (p !== 'youtube') {
      const login = button(st('chat.login'), `login-${p}`);
      login.addEventListener('click', () => signIn(p));
      loginBtns[p] = login;
      const logout = button(st('chat.logout'), `logout-${p}`);
      logout.addEventListener('click', () => void signOut(p));
      logoutBtns[p] = logout;
    }
    delayInputs[p] = h('input', {
      id: delayId,
      attrs: {
        type: 'number',
        min: '0',
        max: '60',
        step: '1',
        value: '0',
        inputmode: 'numeric',
        'data-chat': `delay-${p}`,
      },
    });
    const yt =
      p === 'youtube'
        ? h(
            'div',
            { class: 'chat-yt' },
            h('label', {}, h('span', { text: st('chat.yt.key') }), ytKey),
            h('label', {}, h('span', { text: st('chat.yt.video') }), ytVideo),
            ytNote,
          )
        : null;
    return h(
      'li',
      { class: 'chat-platform', attrs: { 'data-platform': p } },
      h('strong', { class: 'chat-platform-name', text: name }),
      statusEls[p],
      yt,
      h(
        'div',
        { class: 'cup-actions' },
        loginBtns[p] ?? null,
        connectBtns[p],
        logoutBtns[p] ?? null,
        h('label', { class: 'chat-delay', attrs: { for: delayId } }, st('chat.delay')),
        delayInputs[p],
      ),
    );
  });

  // ---------------------------------------------------------------- vote

  const windowSel = h('select', { attrs: { 'data-chat': 'window' } });
  for (const s of VOTE_WINDOWS_S) {
    const opt = h('option', { text: st('chat.window.s', { s }), attrs: { value: String(s) } });
    opt.selected = s === DEFAULT_WINDOW_S;
    windowSel.append(opt);
  }
  const windowId = uniqueId('chat-window');
  windowSel.id = windowId;
  const openBtn = button(st('chat.open'), 'open', true);
  const openNeed = h('p', { class: 'hint', text: st('chat.open.need') });
  const voteState = h('p', { class: 'chat-vote-state', attrs: { role: 'status' } });
  const table = h('table', { class: 'chat-counts' });
  table.hidden = true;
  const lockBtn = button('', 'lock', true);
  lockBtn.hidden = true;
  const tieNote = h('p', { class: 'hint', text: st('chat.tie') });
  tieNote.hidden = true;

  openBtn.addEventListener('click', () => {
    const b = o.battle();
    const platforms = votingPlatforms(conns);
    if (!b || platforms.length === 0 || (vote && viewVote(vote, Date.now()).open)) return;
    const delayMs: Partial<Record<ChatPlatform, number>> = {};
    for (const p of platforms) delayMs[p] = delayMsOf(delayInputs[p].value);
    vote = startVote({
      now: Date.now(),
      windowS: Number(windowSel.value) || DEFAULT_WINDOW_S,
      delayMs,
      names: b.names,
      labels: b.labels,
      battleIndex: b.battleIndex,
      platforms,
    });
    if (platforms.includes('youtube')) pollYouTubeFor(vote);
    renderVote();
    sendVotes();
  });
  lockBtn.addEventListener('click', () => {
    const b = o.battle();
    const side = canLockPick(vote, Date.now(), {
      decider: b?.decider ?? '',
      battleIndex: b?.battleIndex ?? null,
      beat: b?.beat ?? null,
    });
    if (side !== null) o.pick(side);
  });

  function sendVotes(): void {
    if (!vote) return;
    const body = votesBody(vote, Date.now());
    // The countdown is resent once a second; counts as soon as they change.
    const key = JSON.stringify({ ...body, endsInMs: Math.ceil((body.endsInMs ?? 0) / 1000) });
    if (key === sentKey) return;
    sentKey = key;
    o.sendVotes(body);
  }

  function renderVote(): void {
    const now = Date.now();
    const b = o.battle();
    const view = vote ? viewVote(vote, now) : null;
    openBtn.disabled = !b || votingPlatforms(conns).length === 0 || view?.open === true;
    openNeed.hidden = !openBtn.disabled || view?.open === true;
    windowSel.disabled = view?.open === true;
    if (!vote || !view) {
      voteState.textContent = '';
      table.hidden = true;
      lockBtn.hidden = true;
      tieNote.hidden = true;
      return;
    }
    const v = vote;
    voteState.textContent = view.open
      ? st('chat.left', { s: view.secondsLeft })
      : st('chat.closed');
    const cell = (n: number, pct?: number): string =>
      pct === undefined ? st('chat.count', { n }) : `${st('chat.count', { n })} · ${pct}%`;
    table.hidden = false;
    table.replaceChildren(
      h(
        'thead',
        {},
        h('tr', {}, h('th', {}), h('th', { text: v.labels[0] }), h('th', { text: v.labels[1] })),
      ),
      h(
        'tbody',
        {},
        ...v.platforms.map((p) =>
          h(
            'tr',
            {},
            h('th', { text: st(`chat.platform.${p}` as StudioKey) }),
            h('td', { text: cell(view.tally.byPlatform[p][0]) }),
            h('td', { text: cell(view.tally.byPlatform[p][1]) }),
          ),
        ),
        h(
          'tr',
          { class: 'chat-total' },
          h('th', { text: st('chat.total') }),
          h('td', { text: cell(view.tally.total[0], view.percents?.[0]) }),
          h('td', { text: cell(view.tally.total[1], view.percents?.[1]) }),
        ),
      ),
    );
    const side = canLockPick(v, now, {
      decider: b?.decider ?? '',
      battleIndex: b?.battleIndex ?? null,
      beat: b?.beat ?? null,
    });
    lockBtn.hidden = side === null;
    if (side !== null) lockBtn.textContent = st('chat.lock', { name: v.labels[side] });
    tieNote.hidden = !(
      !view.open &&
      view.winner === null &&
      b?.decider === 'pick' &&
      b.battleIndex === v.battleIndex
    );
  }

  // ---------------------------------------------------------------- the panel

  const headId = uniqueId('chat-head');
  const back = h('p', { class: 'hint', attrs: { role: 'status' } });
  back.hidden = true;
  const el = h(
    'section',
    { class: 'panel studio-panel studio-chat', attrs: { 'aria-labelledby': headId } },
    h('h2', { id: headId, text: st('chat.title') }),
    h('p', { class: 'hint', text: st('chat.lead') }),
    back,
    h('ul', { class: 'chat-platforms' }, ...rows),
    h(
      'div',
      { class: 'cup-actions chat-open' },
      h('label', { attrs: { for: windowId } }, st('chat.window')),
      windowSel,
      openBtn,
    ),
    openNeed,
    voteState,
    table,
    h('p', { class: 'hint', text: st('chat.double') }),
    lockBtn,
    tieNote,
  );

  for (const p of CHAT_PLATFORMS) setConn(p, conns[p]);

  const signed = takeSignInResult();
  if (signed) {
    const platform = st(`chat.platform.${signed.platform}` as StudioKey);
    back.textContent = st(`chat.back.${signed.result}` as StudioKey, { platform });
    back.hidden = false;
    if (signed.result === 'ok') (signed.platform === 'chzzk' ? chzzk : soop).start();
  }

  return {
    el,
    update: renderVote,
    tick() {
      if (!vote) return;
      renderVote();
      sendVotes();
    },
  };
}
