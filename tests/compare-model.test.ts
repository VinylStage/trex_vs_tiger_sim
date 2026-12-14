import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { defaultFreeConfig, type FreeConfig } from '../src/sim/free/config';
import {
  configChanges,
  pushRunRecord,
  RUN_HISTORY_MAX,
  shareShift,
  type RunRecord,
} from '../src/ui/compare-model';
import { withNumber, withSideCount, withSideSpecies } from '../src/ui/free-form-model';

const rec = (aWins: number, n: number, config: FreeConfig = defaultFreeConfig()): RunRecord => ({
  config,
  n,
  aWins,
  bWins: n - aWins,
  draws: 0,
  endReasons: [n, 0, 0, 0],
});

describe('pushRunRecord', () => {
  it('keeps the newest records first, at most RUN_HISTORY_MAX', () => {
    let list: RunRecord[] = [];
    for (let i = 0; i < RUN_HISTORY_MAX + 2; i++) list = pushRunRecord(list, rec(i, 10));
    expect(list).toHaveLength(RUN_HISTORY_MAX);
    expect(list.map((r) => r.aWins)).toEqual([4, 3, 2]);
  });
});

describe('configChanges', () => {
  const base = withSideSpecies(withSideSpecies(defaultFreeConfig(), 0, 'lion'), 1, 'tiger');

  it('reports nothing for the same config and seed', () => {
    expect(configChanges(base, structuredClone(base))).toEqual({
      changes: [],
      seedOnly: false,
      same: true,
    });
  });

  it('reports a new seed alone as the same match-up run again', () => {
    const d = configChanges(base, { ...base, seed: base.seed + 1 });
    expect(d).toEqual({ changes: [], seedOnly: true, same: false });
  });

  it('lists a head-count change on its side', () => {
    const cur = withSideCount(base, 1, 2);
    const d = configChanges(base, cur);
    expect(d.changes).toEqual([{ kind: 'team', side: 1, from: base.sides[1], to: cur.sides[1] }]);
    expect(d.seedOnly).toBe(false);
  });

  it('does not count the preset traits a species change brings as other settings', () => {
    const cur = withSideSpecies(base, 0, 'hyena');
    const d = configChanges(base, cur);
    expect(d.changes.map((c) => c.kind)).toEqual(['team']);
  });

  it('counts other settings and run counts apart from the sides', () => {
    const cur = { ...withNumber(base, 'arenaSize', base.arenaSize + 10), runs: base.runs * 2 };
    const d = configChanges(base, cur);
    expect(d.changes).toEqual([
      { kind: 'runs', from: base.runs, to: base.runs * 2 },
      { kind: 'other', n: 1 },
    ]);
  });

  it('counts a changed trait of a side whose species stayed', () => {
    const cur = structuredClone(base);
    const params = cur.sides[0].params as Record<
      string,
      { min: number; mode: number; max: number }
    >;
    const [id] = Object.keys(params);
    if (id === undefined) throw new Error('no traits');
    const v = params[id];
    if (!v) throw new Error('no trait');
    params[id] = { ...v, mode: v.mode + 1, max: v.max + 1 };
    expect(configChanges(base, cur).changes).toEqual([{ kind: 'other', n: 1 }]);
  });
});

describe('shareShift', () => {
  it('reads a large move as beyond noise, with its direction', () => {
    const s = shareShift(rec(105, 500), rec(285, 500));
    expect(s.diff).toBeCloseTo(0.36, 10);
    expect(s.dir).toBe('up');
    expect(s.beyondNoise).toBe(true);
  });

  it('reads a small move at few runs as within noise', () => {
    const s = shareShift(rec(50, 100), rec(45, 100));
    expect(s.dir).toBe('down');
    expect(s.beyondNoise).toBe(false);
  });

  it('reads less than half a point as the same', () => {
    const s = shareShift(rec(500, 1000), rec(502, 1000));
    expect(s.dir).toBe('same');
    expect(s.beyondNoise).toBe(false);
  });

  it('treats all-or-none against the opposite as beyond noise', () => {
    expect(shareShift(rec(0, 10), rec(10, 10)).beyondNoise).toBe(true);
  });
});

describe('compare box placeholders', () => {
  // A re-run draws the box at the click; its placeholders must keep their size (#251 rule).
  const css = readFileSync(
    fileURLToPath(new URL('../src/ui/free-mode.css', import.meta.url)),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');

  it('hides waiting values and the unused noise note with visibility, not display', () => {
    const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) =>
      (m[1] ?? '')
        .split(',')
        .map((x) => x.trim())
        .includes('.compare-wait'),
    );
    expect(rule?.[1]).toContain('.compare-noise.is-off');
    expect(rule?.[2]).toMatch(/visibility:\s*hidden/);
    expect(rule?.[2]).not.toMatch(/display/);
  });
});
