import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { mix, split } from './colors';
import { addPiece, solutionLayout, swapTop, tileAt } from './layout';
import { run } from './sim';
import type { Level } from './types';

describe('colours', () => {
  it('blends primaries and is order-independent', () => {
    expect(mix('R', 'Y')).toBe('O');
    expect(mix('B', 'Y')).toBe('G');
    expect(mix('R', 'B')).toBe('P');
    expect(mix('O', 'R')).toBe('O');
    expect(mix('O', 'B')).toBe('K');
    expect(mix(mix('R', 'Y'), 'R')).toBe(mix('R', mix('Y', 'R')));
  });
  it('splits blends into primaries', () => {
    expect(split('P')).toEqual(['R', 'B']);
    expect(split('G')).toEqual(['Y', 'B']);
    expect(split('R')).toEqual(['R', 'R']);
    expect(split('K')).toEqual(['K', 'K']);
  });
});

describe('layout', () => {
  const level = LEVELS[0];
  it('keeps at most two pieces, newest on top', () => {
    let l = addPiece({}, level, 1, 1, 'N', 'S');
    l = addPiece(l, level, 1, 1, 'E', 'W');
    l = addPiece(l, level, 1, 1, 'N', 'E');
    expect(l['1,1']).toEqual(['EW', 'NE']);
    expect(swapTop(l, 1, 1)['1,1']).toEqual(['NE', 'EW']);
  });
  it('never lays pieces on tiles', () => {
    expect(addPiece({}, level, 0, 2, 'N', 'S')).toEqual({});
  });
});

describe('simulation', () => {
  const cross: Level = {
    id: 't', name: 't', hint: '', size: 5,
    tiles: [
      { kind: 'spring', x: 0, y: 2, side: 'E', drops: ['R'] },
      { kind: 'spring', x: 2, y: 0, side: 'S', drops: ['B'] },
      { kind: 'basin', x: 4, y: 2, sides: ['W'], wants: ['P'] },
      { kind: 'basin', x: 2, y: 4, sides: ['N'], wants: ['P'] },
    ],
    solution: [[0, 2, 'EEEE'], [2, 0, 'SSSS']],
  };
  it('stains drops that cross in the same cell', () => {
    expect(run(cross, solutionLayout(cross)).status).toBe('solved');
  });

  const headOn: Level = {
    id: 't', name: 't', hint: '', size: 6,
    tiles: [
      { kind: 'spring', x: 1, y: 1, side: 'N', drops: ['R'] },
      { kind: 'spring', x: 4, y: 1, side: 'N', drops: ['Y'] },
      { kind: 'basin', x: 0, y: 0, sides: ['E'], wants: ['O'] },
      { kind: 'basin', x: 5, y: 0, sides: ['W'], wants: ['O'] },
    ],
    solution: [],
  };
  it('blends drops that pass head-on, and flips junctions behind them', () => {
    // Each drop joins the top row through a junction, passes the other
    // between (2,0) and (3,0), then takes the flipped junction to a basin.
    const layout = { '1,0': ['EW', 'ES'], '2,0': ['EW'], '3,0': ['EW'], '4,0': ['EW', 'SW'] };
    expect(run(headOn, layout).status).toBe('solved');
  });

  it('fails when a basin gets the wrong colour', () => {
    const lvl: Level = {
      ...LEVELS[0],
      tiles: [
        { kind: 'spring', x: 0, y: 2, side: 'E', drops: ['R'] },
        { kind: 'basin', x: 4, y: 2, sides: ['W'], wants: ['B'] },
      ],
    };
    const sim = run(lvl, solutionLayout(lvl));
    expect(sim.status).toBe('failed');
    expect(sim.reason).toBe('colour');
  });

  it('carries drops through a tunnel in one tick, and only by its open side', () => {
    const lvl: Level = {
      id: 't', name: 't', hint: '', size: 5,
      tiles: [
        { kind: 'spring', x: 0, y: 0, side: 'E', drops: ['B'] },
        { kind: 'tunnel', x: 2, y: 0, side: 'W' },
        { kind: 'tunnel', x: 0, y: 4, side: 'E' },
        { kind: 'basin', x: 2, y: 4, sides: ['W'], wants: ['B'] },
      ],
      solution: [[0, 0, 'EE'], [0, 4, 'EE']],
    };
    const sim = run(lvl, solutionLayout(lvl));
    expect(sim.status).toBe('solved');
    // (1,0), into the tunnel, (1,4), into the station.
    expect(sim.tick).toBe(4);
    const side: Level = { ...lvl, tiles: lvl.tiles.map((t) => (t.kind === 'tunnel' && t.x === 2 ? { ...t, side: 'S' as const } : t)) };
    expect(run(side, solutionLayout(side)).reason).toBe('blocked');
  });

  it('fails when a loop never drains', () => {
    const lvl: Level = { ...LEVELS[0], tiles: [{ kind: 'spring', x: 0, y: 0, side: 'E', drops: ['R'] }] };
    const layout = { '1,0': ['SW', 'ES'], '2,0': ['SW'], '2,1': ['NW'], '1,1': ['NE'] };
    expect(run(lvl, layout).reason).toBe('endless');
  });
});

describe.each(LEVELS)('level $id', (level) => {
  it('has tiles on distinct cells inside the grid', () => {
    const seen = new Set(level.tiles.map((t) => `${t.x},${t.y}`));
    expect(seen.size).toBe(level.tiles.length);
    for (const t of level.tiles) expect(tileAt(level, t.x, t.y)).toBe(t);
    expect(level.tiles.every((t) => t.x >= 0 && t.y >= 0 && t.x < level.size && t.y < level.size)).toBe(true);
  });
  it('is solved by its reference solution', () => {
    const sim = run(level, solutionLayout(level));
    expect(sim.reason).toBeUndefined();
    expect(sim.status).toBe('solved');
  });
  it('is not solved by an empty board', () => {
    expect(run(level, {}).status).toBe('failed');
  });
});
