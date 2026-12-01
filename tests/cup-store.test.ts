import { describe, expect, it } from 'vitest';
import { createCup, playCup, type CupRunner, type CupState } from '../src/sim/cup/cup';
import { curatedEntries } from '../src/sim/cup/curated';
import { FreeOutcome } from '../src/sim/free/engine';
import { EndReason } from '../src/sim/engine';
import {
  CUP_STORE_KEY,
  checkpointText,
  clearCheckpoint,
  parseCheckpoint,
  readCheckpoint,
  writeCheckpoint,
  type CupStorage,
} from '../src/ui/cup/cup-store';

/* The cup checkpoint (#279, docs/CUP.md §16). */

const runner: CupRunner = {
  battle: (r) => ({
    outcome: r.battleIndex % 3 === 0 ? FreeOutcome.B : FreeOutcome.A,
    endReason: EndReason.Wipeout,
    strengthA: 0.7,
  }),
  batch: () => ({ a: 50, b: 50, draw: 0 }),
};

function partCup(n: number): CupState {
  const full = playCup(createCup({ format: 'q8', entries: curatedEntries('q8'), seed: 9 }), runner);
  return { ...full, log: full.log.slice(0, n) };
}

class MemoryStorage implements CupStorage {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const throwing: CupStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

describe('cup checkpoint (#279)', () => {
  it('round-trips a cup in progress under its key', () => {
    const st = new MemoryStorage();
    const s = partCup(3);
    expect(writeCheckpoint(st, s)).toBe(true);
    expect([...st.map.keys()]).toEqual([CUP_STORE_KEY]);
    expect(CUP_STORE_KEY).toBe('trexsim.cup');
    const cp = readCheckpoint(st);
    expect(cp).toEqual({ kind: 'ok', state: s });
    clearCheckpoint(st);
    expect(readCheckpoint(st)).toEqual({ kind: 'none' });
  });

  it('reads corrupt or other-version checkpoints as unreadable, never half', () => {
    const good = checkpointText(partCup(2));
    expect(parseCheckpoint(good).kind).toBe('ok');
    expect(parseCheckpoint('{').kind).toBe('unreadable');
    expect(parseCheckpoint('null').kind).toBe('unreadable');
    expect(parseCheckpoint(good.replace('{"v":1,', '{"v":2,')).kind).toBe('unreadable');
    // The state's own version.
    expect(parseCheckpoint(good.replace('"state":{"v":1', '"state":{"v":0')).kind).toBe(
      'unreadable',
    );
    // A record that does not validate (an outcome code that does not exist).
    expect(parseCheckpoint(good.replace('"outcome":0', '"outcome":7')).kind).toBe('unreadable');
    // More battles than the cup has.
    const over = JSON.parse(good) as { state: CupState };
    const full = partCup(7);
    const tooLong = { v: 1, state: { ...full, log: [...full.log, ...full.log] } };
    expect(parseCheckpoint(JSON.stringify(tooLong)).kind).toBe('unreadable');
    expect(over.state.log).toHaveLength(2);
    // A newer model version than this build runs.
    expect(parseCheckpoint(good.replace(/"mv":\d+/, '"mv":999')).kind).toBe('unreadable');
  });

  it('survives missing or blocked storage', () => {
    expect(writeCheckpoint(null, partCup(1))).toBe(false);
    expect(writeCheckpoint(throwing, partCup(1))).toBe(false);
    expect(readCheckpoint(null)).toEqual({ kind: 'none' });
    expect(readCheckpoint(throwing)).toEqual({ kind: 'none' });
    expect(() => clearCheckpoint(throwing)).not.toThrow();
  });
});
