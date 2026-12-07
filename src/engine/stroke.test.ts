import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { solutionLayout, strokeCells } from './layout';
import { run } from './sim';
import { extendPath, nextStep, strokeLayout, trace, type Cell } from './stroke';
import type { Layout, Level } from './types';

const level: Level = {
  id: 't', name: 't', hint: '', size: 5,
  tiles: [
    { kind: 'spring', x: 0, y: 2, side: 'E', drops: ['R'] },
    { kind: 'basin', x: 4, y: 2, sides: ['W'], wants: ['R'] },
    { kind: 'stone', x: 2, y: 4 },
  ],
  solution: [],
};
const lay = (cells: Cell[], before: Layout = {}) => strokeLayout(before, level, cells);
/** A path built the way the pointer builds it, so backtracks retract. */
const walk = (...cells: Cell[]) => cells.slice(1).reduce((p, c) => extendPath(p, c), [cells[0]]);

describe('stroke layout', () => {
  it('lays nothing for a single cell', () => {
    const before = { '1,1': ['NS'] };
    expect(lay([[1, 1]], before)).toBe(before);
  });

  it('gives both cells of a two-cell stroke a straight piece at once', () => {
    expect(lay([[1, 0], [2, 0]])).toEqual({ '1,0': ['EW'], '2,0': ['EW'] });
    expect(lay([[1, 1], [1, 0]])).toEqual({ '1,1': ['NS'], '1,0': ['NS'] });
  });

  it('lays a straight run including its first and last cells', () => {
    expect(lay([[0, 0], [1, 0], [2, 0], [3, 0]])).toEqual({ '0,0': ['EW'], '1,0': ['EW'], '2,0': ['EW'], '3,0': ['EW'] });
  });

  it('replaces the provisional straight with a bend when the stroke turns', () => {
    const mid = lay([[1, 0], [2, 0]]);
    expect(mid['2,0']).toEqual(['EW']);
    const turned = lay([[1, 0], [2, 0], [2, 1]]);
    expect(turned).toEqual({ '1,0': ['EW'], '2,0': ['SW'], '2,1': ['NS'] });
  });

  it('connects cleanly when starting on a tile', () => {
    expect(lay([[0, 2], [1, 2]])).toEqual({ '1,2': ['EW'] });
    expect(lay([[0, 2], [1, 2], [1, 1]])).toEqual({ '1,2': ['NW'], '1,1': ['NS'] });
  });

  it('connects cleanly when ending on a tile', () => {
    expect(lay([[2, 2], [3, 2], [4, 2]])).toEqual({ '2,2': ['EW'], '3,2': ['EW'] });
    expect(lay([[3, 1], [3, 2], [4, 2]])).toEqual({ '3,1': ['NS'], '3,2': ['NE'] });
  });

  it('bends an empty end cell towards a tile that leads into it', () => {
    // Starting beside the spring and heading north joins the spring.
    expect(lay([[1, 2], [1, 1]])).toEqual({ '1,2': ['NW'], '1,1': ['NS'] });
  });

  it('does not bend the cell under the finger towards things it passes', () => {
    // Running down column 1 past the spring: (1,2) stays straight while the finger is in it.
    expect(lay([[1, 0], [1, 1], [1, 2]])['1,2']).toEqual(['NS']);
  });

  it('never lays on a tile in the middle of a stroke', () => {
    expect(lay([[2, 3], [2, 4], [3, 4]])).toEqual({ '2,3': ['NS'], '3,4': ['EW'] });
  });

  it('crosses existing track with a second piece on top', () => {
    const before = { '2,1': ['NS'] };
    expect(lay([[1, 1], [2, 1], [3, 1]], before)['2,1']).toEqual(['NS', 'EW']);
  });

  it('forms a junction where a stroke leaves existing track', () => {
    // First stroke along row 1, second branches off it at (2,1) going south.
    const first = lay([[0, 1], [1, 1], [2, 1], [3, 1]]);
    const second = lay([[1, 1], [2, 1], [2, 2]], first);
    expect(second['1,1']).toEqual(['EW']); // already heads east: untouched
    expect(second['2,1']).toEqual(['EW', 'SW']);
    expect(second['2,2']).toEqual(['NS']);
  });

  it('continues an earlier stroke from its loose end without stacking', () => {
    const first = lay([[0, 0], [1, 0], [2, 0]]); // ends in (2,0) running east into nothing
    const next = lay([[2, 0], [2, 1]], first);
    expect(next['2,0']).toEqual(['SW']);
  });

  it('joins existing track when the stroke ends against it', () => {
    const first = lay([[3, 0], [3, 1]]); // (3,1) runs N-S, its south end loose
    // The cell under the finger runs straight on: what passing through would lay.
    expect(lay([[1, 1], [2, 1], [3, 1]], first)['3,1']).toEqual(['NS', 'EW']);
    // To bend into the line, carry on one cell along it.
    const joined = lay([[1, 1], [2, 1], [3, 1], [3, 0]], first);
    expect(joined['3,1']).toEqual(['NS', 'NW']);
    expect(joined['3,0']).toEqual(['NS']);
    // Entering a cell whose piece already faces the stroke leaves it as is.
    const into = lay([[4, 0], [3, 0]], { '3,0': ['EW'] });
    expect(into['3,0']).toEqual(['EW']);
  });

  it('keeps at most two pieces, newest on top', () => {
    const before = { '2,1': ['NS', 'EW'] };
    expect(lay([[2, 0], [2, 1], [3, 1]], before)['2,1']).toEqual(['EW', 'NE']);
  });

  it('does not push a piece out of a full cell for a provisional end', () => {
    // (2,1) is a full junction with no west side. With the finger in it, the
    // provisional straight would need a third slot, so the cell is left alone.
    const full = { '2,1': ['NS', 'NE'] };
    const mid = lay([[1, 1], [2, 1]], full);
    expect(mid['2,1']).toEqual(['NS', 'NE']);
    expect(mid['1,1']).toEqual(['EW']);
    // Starting in it is just as gentle.
    expect(lay([[2, 1], [1, 1]], full)['2,1']).toEqual(['NS', 'NE']);
    // Once the stroke passes through, it really needs the slot.
    expect(lay([[1, 1], [2, 1], [3, 1]], full)['2,1']).toEqual(['NE', 'EW']);
  });

  it('restores the earlier layout when the stroke backs up', () => {
    const before = { '2,1': ['NS'], '3,1': ['NE', 'SW'] };
    const path = walk([1, 1], [2, 1], [3, 1], [2, 1]);
    expect(path).toEqual([[1, 1], [2, 1]]);
    const back = lay(path, before);
    expect(back['3,1']).toEqual(['NE', 'SW']);
    expect(back['2,1']).toEqual(['NS', 'EW']);
    expect(lay(walk([1, 1], [2, 1], [1, 1]), before)).toBe(before);
  });
});

describe('stroke path', () => {
  it('extends only to adjacent cells and retracts on backtrack', () => {
    expect(extendPath([[1, 1]], [2, 1])).toEqual([[1, 1], [2, 1]]);
    expect(extendPath([[1, 1], [2, 1]], [1, 1])).toEqual([[1, 1]]);
    const p: Cell[] = [[1, 1]];
    expect(extendPath(p, [3, 1])).toBe(p);
    expect(extendPath(p, [2, 2])).toBe(p);
  });

  it('only steps once the pointer is clearly inside the neighbour', () => {
    expect(nextStep([1, 1], 2.1, 1.5, 0.2)).toBeNull();
    expect(nextStep([1, 1], 2.25, 1.5, 0.2)).toEqual([2, 1]);
    expect(nextStep([1, 1], 0.75, 1.5, 0.2)).toEqual([0, 1]);
  });

  it('ignores wobble along a border', () => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= 40; k++) pts.push([2 + 0.08 * Math.sin(k * 1.7), 1.5 + k / 20]);
    let path: Cell[] = [[1, 1]];
    let at: [number, number] = [1.5, 1.5];
    for (const p of pts) (path = trace(path, at, p, 5, 0.2)), (at = p);
    expect(path).toEqual([[1, 1], [1, 2], [1, 3]]);
  });

  it('turns a cut corner into a single orthogonal step', () => {
    const path = trace([[1, 1]], [1.5, 1.5], [2.5, 2.5], 5, 0.2);
    expect(path.length).toBe(3);
    expect(path[2]).toEqual([2, 2]);
  });

  it('walks every cell of a fast swipe', () => {
    expect(trace([[0, 1]], [0.5, 1.5], [4.5, 1.5], 5, 0.2)).toEqual([[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]);
  });

  it('stays on the board when the pointer leaves it', () => {
    expect(trace([[3, 0]], [3.5, 0.5], [9, -3], 5, 0.2)).toEqual([[3, 0], [4, 0]]);
  });
});

describe('levels drawn as strokes', () => {
  it('every reference solution still solves when drawn with the new strokes', () => {
    for (const l of LEVELS) {
      const drawn = l.solution.reduce<Layout>((acc, s) => strokeLayout(acc, l, strokeCells(s)), {});
      expect(run(l, drawn).status, l.id).toBe('solved');
      expect(run(l, solutionLayout(l)).status, l.id).toBe('solved');
    }
  });
});
