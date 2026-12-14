import { deriveFreeEvents, type FreeEvents, type FreeSide } from './free-events';
import { CONTACT_LEAD_S, EVENT_LEAD_S, eventStops } from './timeline';
import type { FreeTrace } from '../../sim/free/engine';

/*
 * Event stepping for the free replay (audit F-03, #330): the same buttons, keys and lead times as
 * the classic replay (docs/REPLAY.md §8), fed by the events read from the trace's frames
 * (free-events.ts) instead of an event log.
 */

/** One marker on the free replay's timeline: first contact, or a cluster of one side's losses. */
export interface FreeTick {
  readonly t: number;
  readonly kind: 'contact' | 'incapacitated' | 'fled';
  /** Null for first contact. */
  readonly side: FreeSide | null;
  readonly count: number;
}

export interface FreeStops {
  readonly duration: number;
  /** Markers in time order (the classic set: contact, incapacitations, flights). */
  readonly ticks: readonly FreeTick[];
  /** Seek targets for previous / next event: tick time − EVENT_LEAD_S, sorted, deduplicated. */
  readonly stops: Float64Array;
  /** Where "first contact" lands (CONTACT_LEAD_S before it), or null if the sides never met. */
  readonly contact: number | null;
}

export function freeStopsFromEvents(ev: FreeEvents): FreeStops {
  const ticks: FreeTick[] = [];
  for (const e of ev.events) {
    if (e.kind === 'contact') ticks.push({ t: e.t, kind: 'contact', side: null, count: 1 });
    else if (e.kind === 'incapacitated' || e.kind === 'fled')
      ticks.push({ t: e.t, kind: e.kind, side: e.side, count: e.count });
  }
  const contact =
    ev.firstContact === null
      ? null
      : Math.min(ev.duration, Math.max(0, ev.firstContact - CONTACT_LEAD_S));
  return { duration: ev.duration, ticks, stops: eventStops(ticks, ev.duration), contact };
}

/** The stops of a trace. Encirclement is left out: it is not a stop and costs the most. */
export function freeStops(trace: FreeTrace): FreeStops {
  return freeStopsFromEvents(deriveFreeEvents(trace, { encircle: false }));
}

/** The earliest tick a jump to `stop` was made for (its time − EVENT_LEAD_S, clamped), or null. */
export function tickAtStop(s: FreeStops, stop: number): FreeTick | null {
  for (const k of s.ticks) {
    const at = Math.min(s.duration, Math.max(0, k.t - EVENT_LEAD_S));
    if (Math.abs(at - stop) < 0.05) return k;
  }
  return null;
}
