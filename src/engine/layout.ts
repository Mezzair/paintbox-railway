import { DX, DY, key, OPP, SIDES, type Layout, type Level, type Side, type Stroke, type Tile } from './types';

export function tileAt(level: Level, x: number, y: number) {
  return level.tiles.find((t) => t.x === x && t.y === y);
}

/** Whether drops can pass between a tile and the cell beyond its `side`. */
export function tileOpens(tile: Tile, side: Side): boolean {
  switch (tile.kind) {
    case 'spring':
    case 'tunnel':
      return tile.side === side;
    case 'basin':
      return tile.sides.includes(side);
    case 'dye':
      return tile.axis === 'H' ? side === 'E' || side === 'W' : side === 'N' || side === 'S';
    case 'fork':
      return side !== OPP[tile.input];
    default:
      return false;
  }
}

/** Canonical name for a piece joining two sides of a cell, e.g. "NE". */
export function pieceName(a: Side, b: Side): string | null {
  if (a === b) return null;
  return SIDES.indexOf(a) < SIDES.indexOf(b) ? a + b : b + a;
}

export function sharesSide(pieces: string[]): boolean {
  return pieces.length === 2 && [...pieces[0]].some((s) => pieces[1].includes(s));
}

/** Which side of (fx,fy) faces the adjacent cell (tx,ty). */
export function sideToward(fx: number, fy: number, tx: number, ty: number): Side | null {
  return SIDES.find((s) => fx + DX[s] === tx && fy + DY[s] === ty) ?? null;
}

/** Lay a piece in a cell. Returns the same object when nothing changes. */
export function addPiece(layout: Layout, level: Level, x: number, y: number, a: Side, b: Side): Layout {
  const piece = pieceName(a, b);
  const inside = x >= 0 && y >= 0 && x < level.size && y < level.size;
  if (!piece || !inside || tileAt(level, x, y)) return layout;
  const k = key(x, y);
  const old = layout[k] ?? [];
  if (old[old.length - 1] === piece) return layout;
  const next = [...old.filter((p) => p !== piece), piece].slice(-2);
  return { ...layout, [k]: next };
}

/** Lay pieces along a path of adjacent cells; each inner cell joins its neighbours. */
export function applyPath(layout: Layout, level: Level, cells: [number, number][]): Layout {
  for (let i = 1; i < cells.length - 1; i++) {
    const [x, y] = cells[i];
    const a = sideToward(x, y, ...cells[i - 1]);
    const b = sideToward(x, y, ...cells[i + 1]);
    if (a && b) layout = addPiece(layout, level, x, y, a, b);
  }
  return layout;
}

export function eraseCell(layout: Layout, x: number, y: number): Layout {
  const k = key(x, y);
  if (!layout[k]) return layout;
  const { [k]: _gone, ...rest } = layout;
  return rest;
}

/** Bring the lower piece of a two-piece cell to the top. */
export function swapTop(layout: Layout, x: number, y: number): Layout {
  const k = key(x, y);
  const old = layout[k];
  if (!old || old.length < 2) return layout;
  return { ...layout, [k]: [old[1], old[0]] };
}

export function strokeCells([x, y, moves]: Stroke): [number, number][] {
  const cells: [number, number][] = [[x, y]];
  for (const m of moves as Iterable<Side>) cells.push([(x += DX[m]), (y += DY[m])]);
  return cells;
}

export function solutionLayout(level: Level): Layout {
  return level.solution.reduce<Layout>((l, s) => applyPath(l, level, strokeCells(s)), {});
}
