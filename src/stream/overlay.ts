import '../assets/fonts/pretendard/pretendard-variable-dynamic-subset.css';
import '../assets/fonts/pretendard-fallback.css';
import '../ui/styles.css';
import './overlay.css';
import { pageLang } from '../pages/routes';
import { createCupMode } from '../ui/cup/cup-mode';
import { h } from '../ui/dom';
import { getLang, initLang, locale } from '../ui/i18n';
import { SimPool } from '../ui/pool';
import { fitScale, overlaySettings, streamPoolSize } from './overlay-model';
import { votesLine } from './overlay-votes';
import {
  HEARTBEAT_MS,
  openStreamLink,
  type StatusBody,
  type StreamLink,
  type VotesBody,
} from './protocol';

/*
 * The broadcast view /overlay/ (#313, RENEWAL-1.0 §3.3): the Animal Cup runner on a 1920×1080
 * canvas, scaled to the window, driven by /studio/ over the stream channel. It is the only page
 * that computes: it plays the battle the studio's state is at, reports its status and each result,
 * and takes the studio's commands. It shows no setup, buttons or toasts.
 */

export function startOverlay(): void {
  const root = document.getElementById('overlay');
  if (!root) return;
  initLang(pageLang(location.pathname, document.documentElement.lang));
  const obs = (window as { obsstudio?: unknown }).obsstudio !== undefined;
  const settings = overlaySettings(location.search, obs);
  document.documentElement.dataset['bg'] = settings.background;
  if (obs) document.documentElement.dataset['obs'] = '';

  const fit = (): void => {
    root.style.setProperty('--overlay-scale', String(fitScale(innerWidth, innerHeight)));
  };
  fit();
  addEventListener('resize', fit);

  const pool = new SimPool(streamPoolSize(navigator.hardwareConcurrency));
  let link: StreamLink<'overlay'> | null = null;
  let lastStatus: StatusBody | null = null;
  // The chat vote (#403): one line under the cup while the vote's battle is the one on screen.
  // Declared before the cup, whose first status arrives while it is being created.
  const votesEl = h('p', { class: 'overlay-votes', attrs: { 'aria-live': 'polite' } });
  votesEl.hidden = true;
  let votes: VotesBody | null = null;
  let shownKey = '';
  const showVotes = (): void => {
    if (!votes || !lastStatus || lastStatus.battleIndex !== votes.battleIndex) {
      votesEl.hidden = true;
      root.dataset['votes'] = 'off';
      shownKey = '';
      return;
    }
    const key = JSON.stringify(votes);
    if (key === shownKey) return;
    shownKey = key;
    const line = votesLine(votes, votes.names, getLang(), locale());
    votesEl.replaceChildren(
      h('strong', { class: 'overlay-votes-lead', text: line.lead }),
      ...(line.sides
        ? [
            h('span', { class: 'overlay-votes-a', text: line.sides[0] }),
            h('span', { class: 'overlay-votes-b', text: line.sides[1] }),
          ]
        : [h('span', { class: 'overlay-votes-none', text: line.none })]),
      h('span', { class: 'overlay-votes-state', text: line.state }),
    );
    votesEl.hidden = false;
    root.dataset['votes'] = 'on';
  };
  const cup = createCupMode({
    pool,
    showToast: () => undefined,
    onExit: () => undefined,
    setAddress: () => undefined,
    remote: {
      onStatus: (body) => {
        lastStatus = body;
        link?.send({ type: 'status', body });
        showVotes();
      },
      onResult: (body) => link?.send({ type: 'result', body }),
    },
  });
  root.append(cup.el, votesEl);
  cup.open();

  link = openStreamLink('overlay', (e, verdict) => {
    if (verdict === 'resync') {
      link?.send({ type: 'hello', body: {} });
      return;
    }
    if (e.type === 'session') cup.session(e.body.state);
    else if (e.type === 'votes') {
      votes = e.body;
      showVotes();
    } else cup.command(e.body);
  });
  link.send({ type: 'hello', body: {} });
  // The last status again, so the studio can tell the overlay is still there (#314).
  setInterval(() => {
    if (lastStatus) link?.send({ type: 'status', body: lastStatus });
  }, HEARTBEAT_MS);
}
