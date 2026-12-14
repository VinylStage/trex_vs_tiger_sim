/*
 * Replay control icons (#350, audit F-29): small SVG shapes in `currentColor` instead of text
 * glyphs (❚❚, ◀, ▶), which fonts draw at different sizes and screen readers read out. Each icon is
 * decorative (`aria-hidden`); the button's text names the action.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export type ReplayIconName = 'play' | 'pause' | 'prev' | 'next';

/** 16 × 16 paths: a play triangle, two pause bars, and bar-plus-triangle for the event steps. */
export const REPLAY_ICON_PATHS: Readonly<Record<ReplayIconName, string>> = {
  play: 'M4 2.5V13.5L13.5 8Z',
  pause: 'M3.5 2.5H6.5V13.5H3.5ZM9.5 2.5H12.5V13.5H9.5Z',
  prev: 'M2.5 2.5H4.5V13.5H2.5ZM13.5 2.5V13.5L5.5 8Z',
  next: 'M11.5 2.5H13.5V13.5H11.5ZM2.5 2.5V13.5L10.5 8Z',
};

/** A decorative replay icon, 1em square, filled with the text colour. */
export function replayIcon(name: ReplayIconName): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'replay-icon');
  svg.dataset['icon'] = name;
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', REPLAY_ICON_PATHS[name]);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

/**
 * The play button's icon and words: pause bars while playing, the play triangle otherwise. The
 * contents are rebuilt only when the state or the words change, so focus and hover stay put.
 */
export function setPlayLabel(btn: HTMLElement, playing: boolean, label: string): void {
  const icon: ReplayIconName = playing ? 'pause' : 'play';
  if (btn.dataset['icon'] === icon && btn.textContent === label) return;
  btn.dataset['icon'] = icon;
  const text = document.createElement('span');
  text.textContent = label;
  btn.replaceChildren(replayIcon(icon), text);
}
