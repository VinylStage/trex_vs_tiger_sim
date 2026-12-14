/*
 * After a run, focus moves to the results heading (earlier audit A4). The heading must also be on
 * screen: a page scrolled down to the settings or the run button left it above the viewport on
 * desktop (#344, audit F-17). Shared by the classic and the free form.
 */

/** Whether the results panel has to be scrolled into view after focusing its heading. */
export function resultsNeedScroll(
  heading: { top: number; bottom: number },
  viewportHeight: number,
  singleColumn: boolean,
): boolean {
  return singleColumn || heading.top < 0 || heading.bottom > viewportHeight;
}

/**
 * Focus `heading` without the browser's own scroll, then bring `panel` to the top of the
 * viewport when the heading is not fully visible (always in the single-column layout), smoothly
 * unless reduced motion is on.
 */
export function focusResults(heading: HTMLElement, panel: HTMLElement): void {
  heading.focus({ preventScroll: true });
  const single = matchMedia('(max-width: 999px)').matches;
  if (!resultsNeedScroll(heading.getBoundingClientRect(), innerHeight, single)) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
}
