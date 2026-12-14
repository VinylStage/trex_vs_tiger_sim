import { describe, expect, it } from 'vitest';
import { resultsNeedScroll } from '../src/ui/focus-results';

/* The focused results heading must be on screen after a run (#344, audit F-17). */
describe('resultsNeedScroll', () => {
  it('leaves a fully visible heading alone in the two-column layout', () => {
    expect(resultsNeedScroll({ top: 238, bottom: 265 }, 768, false)).toBe(false);
  });

  it('scrolls when the heading is above or below the viewport', () => {
    // The audit case: page scrolled down to the run button, heading at y −198.
    expect(resultsNeedScroll({ top: -198, bottom: -171 }, 768, false)).toBe(true);
    expect(resultsNeedScroll({ top: 760, bottom: 787 }, 768, false)).toBe(true);
  });

  it('always scrolls in the single-column layout', () => {
    expect(resultsNeedScroll({ top: 238, bottom: 265 }, 800, true)).toBe(true);
  });
});
