import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ko } from '../src/i18n/ko';
import { REPLAY_ICON_PATHS } from '../src/ui/replay-icons';

/* Replay controls use SVG icons, not text glyphs (#350, audit F-29). */

describe('replay icons', () => {
  it('draws every icon inside its 16 × 16 box with absolute moves, lines and closes only', () => {
    for (const [name, d] of Object.entries(REPLAY_ICON_PATHS)) {
      expect(d, name).toMatch(/^[MHVLZ0-9.\s]+$/);
      for (const n of d.match(/-?\d+(\.\d+)?/g) ?? []) {
        expect(Number(n), `${name} ${n}`).toBeGreaterThanOrEqual(0);
        expect(Number(n), `${name} ${n}`).toBeLessThanOrEqual(16);
      }
    }
  });

  it('leaves the button words free of arrow and bar glyphs', () => {
    for (const d of [ko, en])
      for (const k of [
        'replay.play',
        'replay.pause',
        'replay.prevEvent',
        'replay.nextEvent',
      ] as const)
        expect(d[k], k).not.toMatch(/[◀▶❚⏸⏵⏴]/u);
  });
});
