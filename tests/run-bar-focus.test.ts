import { describe, expect, it } from 'vitest';
import { RUN_BAR_FOCUS_GAP_PX, runBarOverlap, runBarOverlapAbove } from '../src/ui/run-bar-focus';

const gap = RUN_BAR_FOCUS_GAP_PX;
const bar = { top: 696, bottom: 800 };

describe('runBarOverlap (#331)', () => {
  it('scrolls a chip half under the bar clear of it, with the gap', () => {
    // The audit case: chip 694–726 at 360×800 under a bar that starts at 696.
    expect(runBarOverlap({ top: 694, bottom: 726 }, bar, 0, gap)).toBe(726 + gap - 696);
  });

  it('scrolls a field fully under the bar', () => {
    expect(runBarOverlap({ top: 723, bottom: 763 }, bar, 0, gap)).toBe(763 + gap - 696);
  });

  it('leaves a field clear of the bar alone', () => {
    expect(runBarOverlap({ top: 600, bottom: 684 }, bar, 0, gap)).toBe(0);
    expect(runBarOverlap({ top: 100, bottom: 140 }, bar, 0, gap)).toBe(0);
  });

  it('moves a field that sits inside the gap', () => {
    expect(runBarOverlap({ top: 650, bottom: 690 }, bar, 0, gap)).toBe(690 + gap - 696);
  });

  it('ignores a field below the bar', () => {
    expect(runBarOverlap({ top: 800, bottom: 840 }, bar, 0, gap)).toBe(0);
  });

  it('keeps the top of a field taller than the room above the bar in view', () => {
    expect(runBarOverlap({ top: 300, bottom: 1200 }, bar, 0, gap)).toBe(300);
    // Inside a panel that scrolls itself, the panel's top is the limit.
    expect(runBarOverlap({ top: 300, bottom: 1200 }, bar, 120, gap)).toBe(180);
  });

  it('never scrolls up', () => {
    expect(runBarOverlap({ top: -20, bottom: 720 }, bar, 0, gap)).toBe(0);
  });
});

describe('runBarOverlapAbove (#335)', () => {
  // Simple mode on a wide screen: the bar sticks to the top of the config panel.
  const top = { top: 12, bottom: 96 };

  it('scrolls a card half under the bar up until it clears the bar and the gap', () => {
    expect(runBarOverlapAbove({ top: 80, bottom: 136 }, top, gap)).toBe(80 - 96 - gap);
  });

  it('scrolls a field fully under the bar', () => {
    expect(runBarOverlapAbove({ top: 30, bottom: 70 }, top, gap)).toBe(30 - 96 - gap);
  });

  it('moves a field that sits inside the gap', () => {
    expect(runBarOverlapAbove({ top: 100, bottom: 140 }, top, gap)).toBe(100 - 96 - gap);
  });

  it('leaves a field clear of the bar alone', () => {
    expect(runBarOverlapAbove({ top: 96 + gap, bottom: 160 }, top, gap)).toBe(0);
    expect(runBarOverlapAbove({ top: 300, bottom: 340 }, top, gap)).toBe(0);
  });

  it('ignores a field above the bar', () => {
    expect(runBarOverlapAbove({ top: -40, bottom: 12 }, top, gap)).toBe(0);
  });
});
