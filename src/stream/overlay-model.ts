/*
 * Settings of the broadcast view /overlay/ (#313, RENEWAL-1.0 §3.3), read from its address and the
 * browser it runs in. Pure, so the choices are unit-tested; src/stream/overlay.ts applies them.
 */

/** The logical canvas every overlay layout is drawn on; the page scales it to the source. */
export const CANVAS = { width: 1920, height: 1080 } as const;

export const BACKGROUNDS = ['dark', 'transparent', 'chroma'] as const;
export type Background = (typeof BACKGROUNDS)[number];

export interface OverlaySettings {
  background: Background;
  /** Inside OBS's browser source: transparent by default (OBS's own CSS), no ad loader ever. */
  obs: boolean;
}

/**
 * `?bg=dark|transparent|chroma` picks the background; without it, OBS gets a transparent one and
 * any other browser the dark one. An unknown value counts as missing.
 */
export function overlaySettings(search: string, obs: boolean): OverlaySettings {
  const bg = new URLSearchParams(search).get('bg');
  const known = BACKGROUNDS.find((b) => b === bg);
  return { background: known ?? (obs ? 'transparent' : 'dark'), obs };
}

/** The scale that fits the canvas inside a `width` × `height` viewport, letterboxed. */
export function fitScale(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return 1;
  return Math.min(width / CANVAS.width, height / CANVAS.height);
}

/**
 * Batch workers for a streaming PC (RENEWAL-1.0 §10.7): two cores stay free for OBS encoding and
 * the compositor, at most 6. The session-start check (#315) can lower it after calibration.
 */
export function streamPoolSize(hardwareConcurrency: number | undefined): number {
  const hc = hardwareConcurrency && hardwareConcurrency > 0 ? Math.floor(hardwareConcurrency) : 4;
  return Math.max(1, Math.min(hc - 2, 6));
}

/**
 * Cup beats (the runner's `data-beat`) during which the session-start check may run (#315):
 * no cup yet, a finished cup, a cup link or an error. Any other beat has a battle on screen or
 * its batches running, which the check would slow down and which would skew its measurement.
 */
export const CHECK_BEATS: readonly string[] = ['setup', 'champion', 'link', 'error'];

export const checkAllowed = (beat: string | undefined): boolean =>
  beat !== undefined && CHECK_BEATS.includes(beat);
