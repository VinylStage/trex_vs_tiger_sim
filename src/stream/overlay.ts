import '../assets/fonts/pretendard/pretendard-variable-dynamic-subset.css';
import '../assets/fonts/pretendard-fallback.css';
import '../ui/styles.css';
import './overlay.css';
import { pageLang } from '../pages/routes';
import { createCupMode } from '../ui/cup/cup-mode';
import { initLang } from '../ui/i18n';
import { SimPool } from '../ui/pool';
import { runCheck } from './check';
import { checkAllowed, fitScale, overlaySettings, streamPoolSize } from './overlay-model';
import { HEARTBEAT_MS, openStreamLink, type StatusBody, type StreamLink } from './protocol';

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
  const cup = createCupMode({
    pool,
    showToast: () => undefined,
    onExit: () => undefined,
    setAddress: () => undefined,
    remote: {
      onStatus: (body) => {
        lastStatus = body;
        link?.send({ type: 'status', body });
      },
      onResult: (body) => link?.send({ type: 'result', body }),
    },
  });
  root.append(cup.el);
  cup.open();

  // The session-start check (#315): only while no battle is on screen, one at a time.
  let checking = false;
  const check = (): void => {
    if (checking) return;
    if (!checkAllowed(cup.el.dataset['beat'])) {
      link?.send({ type: 'check', body: { phase: 'busy' } });
      return;
    }
    checking = true;
    link?.send({ type: 'check', body: { phase: 'running' } });
    runCheck(pool).then(
      (body) => {
        checking = false;
        link?.send({ type: 'check', body });
      },
      () => {
        checking = false;
        link?.send({ type: 'check', body: { phase: 'failed' } });
      },
    );
  };

  link = openStreamLink('overlay', (e, verdict) => {
    if (verdict === 'resync') {
      link?.send({ type: 'hello', body: {} });
      return;
    }
    if (e.type === 'session') cup.session(e.body.state);
    else if (e.type === 'check') check();
    else cup.command(e.body);
  });
  link.send({ type: 'hello', body: {} });
  // The last status again, so the studio can tell the overlay is still there (#314).
  setInterval(() => {
    if (lastStatus) link?.send({ type: 'status', body: lastStatus });
  }, HEARTBEAT_MS);
}
