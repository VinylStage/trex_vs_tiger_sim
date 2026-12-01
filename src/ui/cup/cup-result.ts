import type { Lang } from '../../i18n/lang';
import { interpolate, type Vars } from '../../i18n/lang';
import { playPagePath } from '../../pages/routes';
import { decodeCup, type CupLinkError } from '../../share/cup-codec';
import { copyText, flash, saveImage, shareLink } from '../../share/share-ui';
import { initLang } from '../i18n';
import type { CardFormat, RenderedCard } from '../result-card';
import { renderBracket } from './bracket-view';
import { cupCardModel, renderCupCard } from './cup-card';
import { viewFromWinners } from './cup-model';
import { CUP_WORDS, type CupKey } from './cup-words';
import './cup.css';

/*
 * The result page of a cup link, `/r/?c=<payload>` (#277, docs/SHARING.md#cup-links): a lazy
 * chunk of the result page, loaded only for `?c=`. Like a result link it shows the shared record
 * without simulating: the champion and the bracket from the winner checksum `w`, the bracket card
 * (PNG, story or square) with save and share, and **대회 다시 보기 / Replay the cup**, which opens
 * the cup link on /play/, where every battle is re-simulated and checked against `w`.
 */

export interface CupResultHost {
  root: HTMLElement;
  title: HTMLElement | null;
  status: HTMLElement;
  lang: Lang;
  /** The query value of `c`. */
  text: string;
  /** Canonical URL of this result page. */
  shareUrl: string;
  domain: string;
}

const ERROR_KEY: Readonly<Record<CupLinkError, CupKey>> = {
  length: 'cup.link.invalid',
  alphabet: 'cup.link.invalid',
  json: 'cup.link.invalid',
  shape: 'cup.link.invalid',
  spec: 'cup.link.invalid',
  inputs: 'cup.link.invalid',
  winners: 'cup.link.invalid',
  newer: 'cup.link.newer',
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  ...children: (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const c of children) if (c !== null) e.append(c);
  return e;
}

export function renderCupResult(host: CupResultHost): void {
  const { root, lang } = host;
  initLang(lang);
  const t = (key: CupKey, vars?: Vars): string => interpolate(CUP_WORDS[lang][key], vars);
  const button = (label: string, cls = 'rp-btn'): HTMLButtonElement => {
    const b = el('button', cls, label);
    b.type = 'button';
    return b;
  };
  const link = (label: string, href: string, cls = 'rp-btn'): HTMLAnchorElement => {
    const a = el('a', cls, label);
    a.href = href;
    return a;
  };
  const decoded = decodeCup(host.text);
  if (!decoded.ok) {
    root.replaceChildren(
      el('p', 'rp-error', t(ERROR_KEY[decoded.error])),
      el('div', 'rp-actions', link(t('cup.newCup'), `${playPagePath(lang)}#cup=play`)),
    );
    return;
  }
  const { spec, inputs, w } = decoded.payload;
  const model = cupCardModel(spec, w, inputs.length, lang, host.domain);
  document.title = `${model.title} · ${model.championLabel} ${model.champion}`;
  if (host.title) {
    host.title.textContent = '';
    host.title.append(
      el('span', 'rp-winlabel', `${model.title} · ${model.championLabel}`),
      el('span', 'rp-pct cup-rp-champion', model.champion),
    );
  }
  const eyebrow = document.getElementById('result-eyebrow');
  if (eyebrow) eyebrow.textContent = t('cup.link.eyebrow');

  // ---- card ----
  let format: CardFormat = 'story';
  let card: RenderedCard | null = null;
  let token = 0;
  const preview = el('img', 'rp-card-preview');
  preview.alt = t('cup.card.alt', { name: model.champion });
  preview.width = 1080;
  preview.height = 1920;
  const formatGroup = el('div', 'rp-format');
  formatGroup.setAttribute('role', 'radiogroup');
  formatGroup.setAttribute('aria-label', t('cup.card.format'));
  const formatButtons = (['story', 'square'] as const).map((f) => {
    const b = button(t(f === 'story' ? 'cup.card.story' : 'cup.card.square'), 'rp-chip');
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => {
      format = f;
      void prepare();
    });
    formatGroup.append(b);
    return [f, b] as const;
  });
  const saveBtn = button(t('cup.card.save'), 'rp-btn rp-primary');
  const shareBtn = button(t('cup.card.share'));
  const copyBtn = button(t('cup.share.copyResult'));
  const status = host.status;

  async function prepare(): Promise<void> {
    const my = ++token;
    card = null;
    saveBtn.disabled = true;
    for (const [f, b] of formatButtons) b.setAttribute('aria-checked', String(f === format));
    preview.height = format === 'story' ? 1920 : 1080;
    preview.classList.toggle('is-square', format === 'square');
    status.textContent = t('cup.card.preparing');
    try {
      const c = await renderCupCard(model, format);
      if (my !== token) return;
      card = c;
      preview.src = c.dataUrl;
      saveBtn.disabled = false;
      status.textContent = '';
    } catch {
      if (my === token) status.textContent = '';
    }
  }

  const imageOf = (c: RenderedCard) => ({ ...c, alt: preview.alt });
  saveBtn.addEventListener('click', () => {
    if (!card) return;
    void saveImage(imageOf(card), lang, { preferShare: false }).then((o) => {
      if (o === 'downloaded') flash(status, t('cup.card.saved'));
    });
  });
  shareBtn.addEventListener('click', () => {
    void (async () => {
      const text = `${model.title} · ${model.championLabel} ${model.champion}`;
      if (card && typeof navigator.canShare === 'function') {
        const o = await saveImage(imageOf(card), lang, {
          preferShare: true,
          title: model.title,
          text,
        });
        if (o !== 'downloaded') return;
      } else {
        const o = await shareLink({ title: model.title, text, url: host.shareUrl });
        if (o !== 'unavailable') return;
      }
      if (await copyText(host.shareUrl, lang)) flash(status, t('cup.share.copied'));
    })();
  });
  copyBtn.addEventListener('click', () => {
    void copyText(host.shareUrl, lang).then((ok) => ok && flash(status, t('cup.share.copied')));
  });

  const view = viewFromWinners(spec, w);
  root.replaceChildren(
    el('p', 'rp-matchup', model.subtitle),
    el('p', 'rp-note', t('cup.link.snapshot')),
    el(
      'div',
      'rp-actions',
      link(t('cup.link.replay'), `${playPagePath(lang)}#cup=${host.text}`, 'rp-btn rp-primary'),
      link(t('cup.newCup'), `${playPagePath(lang)}#cup=play`),
    ),
    el('div', 'cup-result-bracket', renderBracket(spec, view, { current: null })),
    el(
      'section',
      'rp-card',
      formatGroup,
      el('div', 'rp-card-frame', preview),
      el('div', 'rp-actions', saveBtn, shareBtn, copyBtn),
      status,
    ),
    el('p', 'rp-disclaimer', model.disclaimer),
  );
  void prepare();
}
