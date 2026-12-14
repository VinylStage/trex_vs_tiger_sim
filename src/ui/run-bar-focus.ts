/**
 * Focused fields never stay under a sticky run bar (WCAG 2.4.11, audit F-04, #331).
 *
 * `scroll-padding-bottom` (styles.css) covers a field the browser scrolls into view, but the
 * browser does not scroll a field that is already inside the viewport, even when the stuck bar
 * hides it. On focus this scrolls such a field clear of the bar of its own config panel.
 */

/** Space kept between a focused field and the run bar, matching the scroll padding in styles.css. */
export const RUN_BAR_FOCUS_GAP_PX = 12;

interface Span {
  top: number;
  bottom: number;
}

/**
 * How far to scroll down so `target` ends `gap` px above `bar`: 0 when the two do not overlap.
 * A field taller than the room above the bar keeps its top in view rather than its bottom.
 */
export function runBarOverlap(target: Span, bar: Span, viewTop: number, gap: number): number {
  if (target.top >= bar.bottom || target.bottom + gap <= bar.top) return 0;
  const clearBottom = target.bottom + gap - bar.top;
  const keepTop = Math.max(0, target.top - viewTop);
  return Math.max(0, Math.min(clearBottom, keepTop));
}

function scrollsItself(el: HTMLElement): boolean {
  const overflow = getComputedStyle(el).overflowY;
  return (overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight;
}

/** Install once per page: checks every focus move inside a `.config-panel` with a run bar. */
export function keepFocusClearOfRunBars(doc: Document = document): void {
  doc.addEventListener('focusin', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const panel = target.closest<HTMLElement>('.config-panel');
    const bar = panel?.querySelector<HTMLElement>(':scope > .run-bar');
    if (!panel || !bar || bar.contains(target)) return;
    // After the browser's own focus scroll, so only what it left covered is moved.
    requestAnimationFrame(() => {
      if (doc.activeElement !== target) return;
      const ownScroll = scrollsItself(panel);
      const viewTop = ownScroll ? panel.getBoundingClientRect().top : 0;
      const delta = runBarOverlap(
        target.getBoundingClientRect(),
        bar.getBoundingClientRect(),
        viewTop,
        RUN_BAR_FOCUS_GAP_PX,
      );
      if (delta <= 0) return;
      if (ownScroll) panel.scrollBy({ top: delta });
      else doc.defaultView?.scrollBy({ top: delta });
    });
  });
}

/**
 * Keeps `--runbar-h` (the scroll padding in styles.css) at the height of the run bar on show.
 * Only one config panel is visible at a time; a hidden bar measures 0.
 */
export function trackRunBarHeight(bars: readonly HTMLElement[], doc: Document = document): void {
  if (typeof ResizeObserver !== 'function') return;
  const update = (): void => {
    const h = Math.max(0, ...bars.map((b) => b.offsetHeight));
    doc.documentElement.style.setProperty('--runbar-h', `${Math.ceil(h)}px`);
  };
  const observer = new ResizeObserver(update);
  for (const bar of bars) observer.observe(bar);
}
