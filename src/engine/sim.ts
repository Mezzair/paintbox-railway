import { mix, split } from './colors';
import { sharesSide } from './layout';
import { DX, DY, key, OPP, type Color, type Layout, type Level, type Side, type Tile } from './types';

/** A drop about to enter cell (x,y) through side `from`. */
export interface Drop {
  id: number;
  color: Color;
  x: number;
  y: number;
  from: Side;
}

/** One drop's journey through one cell during one tick, for animation. */
export interface Segment {
  x: number;
  y: number;
  from: Side;
  /** null when the drop is collected at the cell centre. */
  to: Side | null;
  colorIn: Color;
  colorOut: Color;
}

export type FailReason = 'spill' | 'colour' | 'blocked' | 'thirsty' | 'endless';

export interface Sim {
  level: Level;
  layout: Layout;
  tiles: Record<string, Tile>;
  tick: number;
  drops: Drop[];
  /** Index of the piece a junction will use next, per cell. */
  active: Record<string, number>;
  /** Colours each basin still needs, per cell. */
  wants: Record<string, Color[]>;
  status: 'running' | 'solved' | 'failed';
  reason?: FailReason;
  /** Where things went wrong, in grid units. */
  fails: { x: number; y: number }[];
  nextId: number;
}

export const MAX_TICKS = 300;

// Left and right of a direction of travel.
const LEFT: Record<Side, Side> = { N: 'W', E: 'N', S: 'E', W: 'S' };

export function edgePoint(x: number, y: number, side: Side) {
  return { x: x + 0.5 + DX[side] / 2, y: y + 0.5 + DY[side] / 2 };
}

export function createSim(level: Level, layout: Layout): Sim {
  const tiles: Record<string, Tile> = {};
  const wants: Record<string, Color[]> = {};
  for (const t of level.tiles) {
    tiles[key(t.x, t.y)] = t;
    if (t.kind === 'basin') wants[key(t.x, t.y)] = [...t.wants];
  }
  return { level, layout, tiles, tick: 0, drops: [], active: {}, wants, status: 'running', fails: [], nextId: 1 };
}

interface Move {
  id: number;
  seg: Segment;
  track: boolean;
  merged?: boolean;
  /** The far mouth of the tunnel this drop has just driven into. */
  hop?: Extract<Tile, { kind: 'tunnel' }>;
}

/** Advance one tick. Every drop crosses exactly one cell. */
export function step(sim: Sim): Segment[] {
  if (sim.status !== 'running') return [];
  const { level, layout, tiles } = sim;
  const t = sim.tick;

  for (const tile of level.tiles) {
    if (tile.kind === 'spring' && t < tile.drops.length) {
      const s = tile.side;
      sim.drops.push({ id: sim.nextId++, color: tile.drops[t], x: tile.x + DX[s], y: tile.y + DY[s], from: OPP[s] });
    }
  }

  const moves: Move[] = [];
  const busy = new Set<string>();
  const fail = (d: Drop, reason: FailReason) => {
    sim.fails.push(edgePoint(d.x, d.y, d.from));
    sim.reason ??= reason;
  };

  for (const d of sim.drops) {
    const k = key(d.x, d.y);
    const seg = (to: Side | null, colorOut = d.color): Segment => ({ x: d.x, y: d.y, from: d.from, to, colorIn: d.color, colorOut });
    if (d.x < 0 || d.y < 0 || d.x >= level.size || d.y >= level.size) {
      fail(d, 'spill');
      continue;
    }
    const tile = tiles[k];
    if (!tile) {
      const pieces = layout[k] ?? [];
      const fits = pieces.filter((p) => p.includes(d.from));
      if (!fits.length) {
        fail(d, 'spill');
        continue;
      }
      const piece = fits.length === 2 ? pieces[sim.active[k] ?? 1] : fits[0];
      moves.push({ id: d.id, seg: seg(piece.replace(d.from, '') as Side), track: true });
      busy.add(k);
    } else if (tile.kind === 'basin') {
      const i = sim.wants[k].indexOf(d.color);
      if (!tile.sides.includes(d.from)) fail(d, 'blocked');
      else if (i < 0) fail(d, 'colour');
      else {
        sim.wants[k].splice(i, 1);
        moves.push({ id: d.id, seg: seg(null), track: false });
      }
    } else if (tile.kind === 'dye') {
      const along = tile.axis === 'H' ? d.from === 'E' || d.from === 'W' : d.from === 'N' || d.from === 'S';
      if (!along) fail(d, 'blocked');
      else moves.push({ id: d.id, seg: seg(OPP[d.from], tile.color), track: false });
    } else if (tile.kind === 'fork') {
      if (d.from !== tile.input) fail(d, 'blocked');
      else {
        const left = LEFT[OPP[d.from]];
        const [a, b] = split(d.color);
        moves.push({ id: d.id, seg: seg(left, a), track: false });
        moves.push({ id: sim.nextId++, seg: seg(OPP[left], b), track: false });
      }
    } else if (tile.kind === 'tunnel') {
      const far = level.tiles.find((o) => o.kind === 'tunnel' && o !== tile);
      if (d.from !== tile.side || far?.kind !== 'tunnel') fail(d, 'blocked');
      else moves.push({ id: d.id, seg: seg(null), track: false, hop: far });
    } else {
      fail(d, 'blocked');
    }
  }

  // Drops sharing a channel cell blend; those leaving by the same side become one.
  const byCell = new Map<string, Move[]>();
  for (const m of moves) {
    if (!m.track) continue;
    const k = key(m.seg.x, m.seg.y);
    byCell.set(k, [...(byCell.get(k) ?? []), m]);
  }
  for (const group of byCell.values()) {
    if (group.length < 2) continue;
    const blend = group.map((m) => m.seg.colorIn).reduce(mix);
    const exits = new Set<Side | null>();
    for (const m of group) {
      m.seg.colorOut = blend;
      if (exits.has(m.seg.to)) m.merged = true;
      exits.add(m.seg.to);
    }
  }

  // Drops passing each other across a shared edge blend too.
  const live = moves.filter((m) => m.seg.to && !m.merged);
  const leaving = new Map(live.map((m) => [`${key(m.seg.x, m.seg.y)}>${m.seg.to}`, m]));
  const before = new Map(live.map((m) => [m, m.seg.colorOut]));
  for (const m of live) {
    const to = m.seg.to!;
    const other = leaving.get(`${key(m.seg.x + DX[to], m.seg.y + DY[to])}>${OPP[to]}`);
    if (other) m.seg.colorOut = mix(before.get(m)!, before.get(other)!);
  }

  // A junction (two pieces sharing a side) flips after any tick with traffic.
  for (const k of busy) {
    const pieces = layout[k];
    if (sharesSide(pieces)) sim.active[k] = 1 - (sim.active[k] ?? 1);
  }

  sim.drops = live.map((m) => {
    const to = m.seg.to!;
    return { id: m.id, color: m.seg.colorOut, x: m.seg.x + DX[to], y: m.seg.y + DY[to], from: OPP[to] };
  });
  // Drops in a tunnel start the next tick just outside its far mouth.
  for (const m of moves) {
    if (m.hop) sim.drops.push({ id: m.id, color: m.seg.colorOut, x: m.hop.x + DX[m.hop.side], y: m.hop.y + DY[m.hop.side], from: OPP[m.hop.side] });
  }
  sim.tick++;

  const springsDry = level.tiles.every((tl) => tl.kind !== 'spring' || sim.tick >= tl.drops.length);
  if (sim.fails.length) sim.status = 'failed';
  else if (!sim.drops.length && springsDry) {
    const full = Object.values(sim.wants).every((w) => !w.length);
    sim.status = full ? 'solved' : 'failed';
    if (!full) sim.reason = 'thirsty';
  } else if (sim.tick >= MAX_TICKS) {
    sim.status = 'failed';
    sim.reason = 'endless';
  }
  return moves.map((m) => m.seg);
}

/** Run to completion. */
export function run(level: Level, layout: Layout): Sim {
  const sim = createSim(level, layout);
  while (sim.status === 'running') step(sim);
  return sim;
}
