import { describe, expect, it } from 'vitest';
import { CANVAS, fitScale, overlaySettings, streamPoolSize } from '../src/stream/overlay-model';

describe('overlaySettings', () => {
  it('defaults to dark in a browser and transparent in OBS', () => {
    expect(overlaySettings('', false)).toEqual({ background: 'dark', obs: false });
    expect(overlaySettings('', true)).toEqual({ background: 'transparent', obs: true });
  });

  it('takes a known ?bg= value and ignores anything else', () => {
    expect(overlaySettings('?bg=chroma', true).background).toBe('chroma');
    expect(overlaySettings('?bg=transparent', false).background).toBe('transparent');
    expect(overlaySettings('?bg=dark', true).background).toBe('dark');
    expect(overlaySettings('?bg=pink', false).background).toBe('dark');
    expect(overlaySettings('?bg=', true).background).toBe('transparent');
  });
});

describe('fitScale', () => {
  it('fits the 1920×1080 canvas, letterboxed', () => {
    expect(fitScale(CANVAS.width, CANVAS.height)).toBe(1);
    expect(fitScale(1280, 720)).toBeCloseTo(2 / 3);
    expect(fitScale(1920, 600)).toBeCloseTo(600 / 1080);
    expect(fitScale(800, 1080)).toBeCloseTo(800 / 1920);
  });

  it('falls back to 1 for an empty or invalid viewport', () => {
    expect(fitScale(0, 720)).toBe(1);
    expect(fitScale(1280, Number.NaN)).toBe(1);
  });
});

describe('streamPoolSize', () => {
  it('leaves two cores free, at most 6, at least 1', () => {
    expect(streamPoolSize(16)).toBe(6);
    expect(streamPoolSize(8)).toBe(6);
    expect(streamPoolSize(6)).toBe(4);
    expect(streamPoolSize(3)).toBe(1);
    expect(streamPoolSize(1)).toBe(1);
    expect(streamPoolSize(undefined)).toBe(2);
    expect(streamPoolSize(0)).toBe(2);
  });
});
