export type Side = 'N' | 'E' | 'S' | 'W';

/** Primaries R, Y, B; blends O, G, P; K is mud (all three primaries). */
export type Color = 'R' | 'Y' | 'B' | 'O' | 'G' | 'P' | 'K';

export type Tile =
  /** Releases one drop per tick out of `side`. */
  | { kind: 'spring'; x: number; y: number; side: Side; drops: Color[] }
  /** Collects the colours in `wants`, entering through any of `sides`. */
  | { kind: 'basin'; x: number; y: number; sides: Side[]; wants: Color[] }
  /** Recolours a drop passing straight through along `axis`. */
  | { kind: 'dye'; x: number; y: number; axis: 'H' | 'V'; color: Color }
  /** Splits a drop entering at `input` into two, leaving left and right. */
  | { kind: 'fork'; x: number; y: number; input: Side }
  /**
   * One mouth of the level's tunnel, open on `side`. A drop that drives in
   * comes out of the other mouth on the next tick, however far away it is.
   */
  | { kind: 'tunnel'; x: number; y: number; side: Side }
  | { kind: 'stone'; x: number; y: number };

/** A stroke: start cell, then a string of N/E/S/W moves. */
export type Stroke = [x: number, y: number, moves: string];

export interface Level {
  id: string;
  name: string;
  hint: string;
  size: number;
  tiles: Tile[];
  /** Reference solution, checked by the test suite. */
  solution: Stroke[];
}

/** Channel pieces per cell, keyed "x,y". At most two; the last one is on top. */
export type Layout = Record<string, string[]>;

export const SIDES: Side[] = ['N', 'E', 'S', 'W'];
export const DX: Record<Side, number> = { N: 0, E: 1, S: 0, W: -1 };
export const DY: Record<Side, number> = { N: -1, E: 0, S: 1, W: 0 };
export const OPP: Record<Side, Side> = { N: 'S', E: 'W', S: 'N', W: 'E' };

export const key = (x: number, y: number) => `${x},${y}`;
