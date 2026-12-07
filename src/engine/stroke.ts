import { addPiece, pieceName, sideToward, tileAt, tileOpens } from './layout';
import { DX, DY, key, OPP, SIDES, type Layout, type Level, type Side } from './types';

/**
 * Drawing strokes. A stroke is the list of adjacent cells the finger has
 * visited; its layout is always recomputed from the layout before the stroke,
 * so provisional pieces never leave anything behind and backtracking restores
 * exactly what was there.
 */

export type Cell = [number, number];

const inside = (level: Level, x: number, y: number) => x >= 0 && y >= 0 && x < level.size && y < level.size;
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** Whether the cell beyond side `s` of (x,y) already leads into (x,y). */
function connects(before: Layout, level: Level, x: number, y: number, s: Side): boolean {
  const nx = x + DX[s];
  const ny = y + DY[s];
  if (!inside(level, nx, ny)) return false;
  const tile = tileAt(level, nx, ny);
  if (tile) return tileOpens(tile, OPP[s]);
  return (before[key(nx, ny)] ?? []).some((p) => p.includes(OPP[s]));
}

/**
 * An end cell of a stroke, joined to the rest of the stroke through side `k`.
 * End cells never push a piece out of a full cell, and leave a cell alone when
 * it already joins side `k` (the stroke runs into existing track).
 *
 * The cell under the finger (`snap` false) always runs straight on, so it
 * shows exactly what passing through would lay and never flickers towards
 * whatever it happens to pass. The first cell is fixed once the stroke leaves
 * it, so it may guess better (`snap` true): existing track or a tile that
 * leads into it wins, and a dead-end piece it continues is bent, not stacked.
 */
function endCell(layout: Layout, before: Layout, level: Level, [x, y]: Cell, k: Side, snap: boolean): Layout {
  if (!inside(level, x, y) || tileAt(level, x, y)) return layout;
  const pieces = layout[key(x, y)] ?? [];
  if (pieces.some((p) => p.includes(k))) return layout;
  if (!snap) return pieces.length >= 2 ? layout : addPiece(layout, level, x, y, k, OPP[k]);

  let options = SIDES.filter((s) => s !== k && connects(before, level, x, y, s));
  if (options.length > 1) {
    const own = options.filter((s) => pieces.some((p) => p.includes(s)));
    if (own.length) options = own;
  }
  let u: Side;
  if (!options.length || options.includes(OPP[k])) u = OPP[k];
  else if (options.length === 1) u = options[0];
  else return layout; // Several ways in and no way to tell which is meant.

  const piece = pieceName(k, u)!;
  // A piece that shares side u but whose other end leads nowhere is the loose
  // end of an earlier stroke: bend it rather than stacking a second piece.
  const joined = connects(before, level, x, y, u);
  const loose = joined ? pieces.findIndex((p) => p.includes(u) && !connects(before, level, x, y, p.replace(u, '') as Side)) : -1;
  if (loose >= 0) return { ...layout, [key(x, y)]: [...pieces.filter((_, i) => i !== loose), piece] };
  if (pieces.length >= 2) return layout;
  return addPiece(layout, level, x, y, k, u);
}

/** The layout after laying a stroke along `cells` on top of `before`. */
export function strokeLayout(before: Layout, level: Level, cells: Cell[]): Layout {
  if (cells.length < 2) return before;
  let layout = before;
  const last = cells.length - 1;
  layout = endCell(layout, before, level, cells[0], sideToward(...cells[0], ...cells[1])!, true);
  for (let i = 1; i < last; i++) {
    const [x, y] = cells[i];
    const a = sideToward(x, y, ...cells[i - 1]);
    const b = sideToward(x, y, ...cells[i + 1]);
    if (a && b) layout = addPiece(layout, level, x, y, a, b);
  }
  return endCell(layout, before, level, cells[last], sideToward(...cells[last], ...cells[last - 1])!, false);
}

/**
 * Add a cell to a stroke path. Stepping back into the previous cell retracts
 * the last step instead. Returns the same array when `cell` is not adjacent.
 */
export function extendPath(path: Cell[], cell: Cell): Cell[] {
  const tip = path[path.length - 1];
  if (path.length >= 2 && same(path[path.length - 2], cell)) return path.slice(0, -1);
  if (Math.abs(cell[0] - tip[0]) + Math.abs(cell[1] - tip[1]) !== 1) return path;
  return [...path, cell];
}

/**
 * The neighbouring cell the pointer at grid point (gx,gy) has clearly moved
 * into, or null while it is still within `margin` cells of the current one.
 * When it is out on both axes (a cut corner) the larger overshoot wins, so a
 * diagonal resolves to one orthogonal step.
 */
export function nextStep([x, y]: Cell, gx: number, gy: number, margin: number): Cell | null {
  const dx = gx - (x + 0.5);
  const dy = gy - (y + 0.5);
  const ex = Math.abs(dx) - 0.5;
  const ey = Math.abs(dy) - 0.5;
  if (ex <= margin && ey <= margin) return null;
  return ex >= ey ? [x + Math.sign(dx), y] : [x, y + Math.sign(dy)];
}

/**
 * Follow the pointer from grid point `from` to `to` (both in cell units),
 * sampling the segment finely so a fast swipe walks every cell it crossed.
 */
export function trace(path: Cell[], from: [number, number], to: [number, number], size: number, margin: number): Cell[] {
  const clamp = (v: number) => Math.min(size - 1e-6, Math.max(0, v));
  const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.1));
  for (let i = 1; i <= steps; i++) {
    const gx = clamp(from[0] + ((to[0] - from[0]) * i) / steps);
    const gy = clamp(from[1] + ((to[1] - from[1]) * i) / steps);
    for (let guard = 0; guard < 4; guard++) {
      const next = nextStep(path[path.length - 1], gx, gy, margin);
      if (!next) break;
      path = extendPath(path, next);
    }
  }
  return path;
}
