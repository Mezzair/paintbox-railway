import { sharesSide } from '../engine/layout';
import type { Segment, Sim } from '../engine/sim';
import { DX, DY, OPP, type Color, type Layout, type Level, type Side, type Tile } from '../engine/types';
import { heading, Kind, stopDepth, type SegMeta, type Show } from './fx';

// ---- Palette ------------------------------------------------------------------
// A painted play table in daylight: meadow-green baseboard, walnut sleepers,
// beech rails, and engines in bright enamel toy paint.

export const PAINT: Record<Color, string> = {
  R: '#e0402f',
  Y: '#f6c22e',
  B: '#2d6fd6',
  O: '#f3891f',
  G: '#1e8c4b',
  P: '#8d4cc4',
  K: '#7a4e2b',
};
export const PAINT_NAME: Record<Color, string> = {
  R: 'Red',
  Y: 'Yellow',
  B: 'Blue',
  O: 'Orange',
  G: 'Green',
  P: 'Purple',
  K: 'Brown',
};

/**
 * A non-colour mark for every paint, shown on each engine's cab roof and on
 * station flags. Each primary owns one stroke (red upright, yellow and blue
 * leaning either way); a blend carries the strokes of the primaries in it.
 */
export const GLYPH: Record<Color, number[]> = {
  R: [90],
  Y: [30],
  B: [150],
  O: [90, 30],
  P: [90, 150],
  G: [30, 150],
  K: [90, 30, 150],
};
// Light paints take a dark mark; the rest take a white one.
const MARK_INK: Record<Color, string> = {
  R: '#fff',
  Y: '#26221c',
  B: '#fff',
  O: '#26221c',
  G: '#fff',
  P: '#fff',
  K: '#fff',
};

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a: string, b: string, t: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
};
const COLORS = Object.keys(PAINT) as Color[];
const SHADE = Object.fromEntries(COLORS.map((c) => [c, mixHex(PAINT[c], '#1a1410', 0.38)])) as Record<Color, string>;
const SHINE = Object.fromEntries(COLORS.map((c) => [c, mixHex(PAINT[c], '#ffffff', 0.35)])) as Record<Color, string>;

const GRASS = '#9fca7e';
const GRASS_ALT = '#a8d087';
const TUFT = '#82b463';
const SLEEPER = '#7b4a2a';
const RAIL_EDGE = '#8a5b30';
const RAIL_TOP = '#f2d6a2';
const CHASSIS = '#262a33';
const BRASS = '#e2ad3f';
const SLATE = '#56657a';
const SLATE_LIGHT = '#71819a';
const STONE = '#d8d3c7';
const STONE_EDGE = '#9e978a';
const WALL = '#f6eedd';
const OUTLINE = '#2c2f38';
const SIGNAL = '#e0402f';
const FAIL = '#c62f22';
const TAU = Math.PI * 2;

/** Draw a paint's mark, always upright on screen. */
export function drawMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, arm: number, col: Color, width: number) {
  ctx.beginPath();
  for (const deg of GLYPH[col]) {
    const a = (deg * Math.PI) / 180;
    ctx.moveTo(cx - Math.cos(a) * arm, cy + Math.sin(a) * arm);
    ctx.lineTo(cx + Math.cos(a) * arm, cy - Math.sin(a) * arm);
  }
  ctx.strokeStyle = MARK_INK[col];
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/**
 * A toy tank engine seen from above, nose along angle `a`. `s` is the size of
 * one cell in pixels; the engine is 0.6 cells long. Its mark sits on the cab roof.
 */
export function drawEngine(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, col: Color, s: number, shadow = true) {
  const hair = Math.max(1, s * 0.022);
  if (shadow) {
    ctx.save();
    ctx.translate(x + s * 0.03, y + s * 0.05);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.roundRect(-0.31 * s, -0.17 * s, 0.62 * s, 0.34 * s, 0.08 * s);
    ctx.fillStyle = 'rgba(30,60,20,0.22)';
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.lineWidth = hair;
  // Footplate and buffers.
  ctx.beginPath();
  ctx.roundRect(-0.3 * s, -0.14 * s, 0.6 * s, 0.28 * s, 0.05 * s);
  ctx.fillStyle = CHASSIS;
  ctx.fill();
  ctx.fillStyle = BRASS;
  for (const bx of [0.29, -0.33]) {
    ctx.fillRect(bx * s, -0.12 * s, 0.04 * s, 0.055 * s);
    ctx.fillRect(bx * s, 0.065 * s, 0.04 * s, 0.055 * s);
  }
  // Boiler, banded, with chimney and brass dome.
  ctx.beginPath();
  ctx.roundRect(-0.07 * s, -0.13 * s, 0.355 * s, 0.26 * s, 0.12 * s);
  ctx.fillStyle = PAINT[col];
  ctx.fill();
  ctx.strokeStyle = SHADE[col];
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.03 * s, -0.125 * s);
  ctx.lineTo(0.03 * s, 0.125 * s);
  ctx.moveTo(0.14 * s, -0.125 * s);
  ctx.lineTo(0.14 * s, 0.125 * s);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0.215 * s, 0, 0.048 * s, 0, TAU);
  ctx.fillStyle = '#1b1d23';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.215 * s, 0, 0.022 * s, 0, TAU);
  ctx.fillStyle = '#555a66';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.085 * s, 0, 0.045 * s, 0, TAU);
  ctx.fillStyle = BRASS;
  ctx.fill();
  ctx.strokeStyle = '#94701f';
  ctx.stroke();
  // Headlamp.
  ctx.beginPath();
  ctx.arc(0.292 * s, 0, 0.02 * s, 0, TAU);
  ctx.fillStyle = '#fff6cf';
  ctx.fill();
  // Cab, wider than the boiler, with a shiny roof edge.
  ctx.beginPath();
  ctx.roundRect(-0.31 * s, -0.17 * s, 0.27 * s, 0.34 * s, 0.05 * s);
  ctx.fillStyle = PAINT[col];
  ctx.fill();
  ctx.strokeStyle = SHADE[col];
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-0.29 * s, -0.15 * s, 0.23 * s, 0.3 * s, 0.035 * s);
  ctx.strokeStyle = SHINE[col];
  ctx.stroke();
  ctx.restore();
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  drawMark(ctx, x - cos * 0.175 * s, y - sin * 0.175 * s, 0.095 * s, col, Math.max(1.3, s * 0.038));
}

// ---- Geometry -----------------------------------------------------------------

/** A stretch of track: a straight line or a quarter-circle about a cell corner. */
type Run =
  | { arc: false; ax: number; ay: number; bx: number; by: number; n: number }
  | { arc: true; cx: number; cy: number; r: number; a0: number; d: number; n: number };

const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The run for a piece joining sides `a` and `b` of cell (x,y), in pixels. */
function pieceRun(x: number, y: number, a: Side, b: Side, c: number): Run {
  const ex = (s: Side) => (x + 0.5 + DX[s] / 2) * c;
  const ey = (s: Side) => (y + 0.5 + DY[s] / 2) * c;
  if (b === OPP[a]) return { arc: false, ax: ex(a), ay: ey(a), bx: ex(b), by: ey(b), n: 4 };
  const cx = (x + 0.5 + (DX[a] + DX[b]) / 2) * c;
  const cy = (y + 0.5 + (DY[a] + DY[b]) / 2) * c;
  const a0 = Math.atan2(ey(a) - cy, ex(a) - cx);
  const a1 = Math.atan2(ey(b) - cy, ex(b) - cx);
  return { arc: true, cx, cy, r: c / 2, a0, d: norm(a1 - a0), n: 3 };
}

/** Point and heading `t` of the way along a run. */
function at(run: Run, t: number, out: Pose) {
  if (!run.arc) {
    out.x = run.ax + (run.bx - run.ax) * t;
    out.y = run.ay + (run.by - run.ay) * t;
    out.a = Math.atan2(run.by - run.ay, run.bx - run.ax);
  } else {
    const ang = run.a0 + run.d * t;
    out.x = run.cx + Math.cos(ang) * run.r;
    out.y = run.cy + Math.sin(ang) * run.r;
    out.a = ang + (run.d > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  return out;
}

export interface Pose {
  x: number;
  y: number;
  a: number;
}
const tmp: Pose = { x: 0, y: 0, a: 0 };

function addSleepers(ctx: CanvasRenderingContext2D, run: Run, c: number) {
  const hl = 0.215 * c;
  const ht = 0.045 * c;
  for (let i = 0; i < run.n; i++) {
    at(run, (i + 0.5) / run.n, tmp);
    const tx = Math.cos(tmp.a);
    const ty = Math.sin(tmp.a);
    const nx = -ty;
    const ny = tx;
    ctx.moveTo(tmp.x + tx * ht + nx * hl, tmp.y + ty * ht + ny * hl);
    ctx.lineTo(tmp.x - tx * ht + nx * hl, tmp.y - ty * ht + ny * hl);
    ctx.lineTo(tmp.x - tx * ht - nx * hl, tmp.y - ty * ht - ny * hl);
    ctx.lineTo(tmp.x + tx * ht - nx * hl, tmp.y + ty * ht - ny * hl);
    ctx.closePath();
  }
}

const GAUGE = 0.125;
function addRails(ctx: CanvasRenderingContext2D, run: Run, c: number, ext: number) {
  const g = GAUGE * c;
  if (!run.arc) {
    const len = Math.hypot(run.bx - run.ax, run.by - run.ay);
    const tx = (run.bx - run.ax) / len;
    const ty = (run.by - run.ay) / len;
    for (const o of [-g, g]) {
      ctx.moveTo(run.ax - ty * o - tx * ext, run.ay + tx * o - ty * ext);
      ctx.lineTo(run.bx - ty * o + tx * ext, run.by + tx * o + ty * ext);
    }
  } else {
    for (const o of [-g, g]) {
      const r = run.r + o;
      ctx.moveTo(run.cx + Math.cos(run.a0) * r, run.cy + Math.sin(run.a0) * r);
      ctx.arc(run.cx, run.cy, r, run.a0, run.a0 + run.d, run.d < 0);
    }
  }
}

/** Lay a batch of runs: all sleepers, then rail edges, then rail tops, so joins merge. */
function layTrack(ctx: CanvasRenderingContext2D, runs: Run[], c: number, ext: number) {
  if (!runs.length) return;
  ctx.beginPath();
  for (const r of runs) addSleepers(ctx, r, c);
  ctx.fillStyle = SLEEPER;
  ctx.fill();
  ctx.beginPath();
  for (const r of runs) addRails(ctx, r, c, ext);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = RAIL_EDGE;
  ctx.lineWidth = 0.085 * c;
  ctx.stroke();
  ctx.strokeStyle = RAIL_TOP;
  ctx.lineWidth = 0.045 * c;
  ctx.stroke();
}

const LEFT: Record<Side, Side> = { N: 'W', E: 'N', S: 'E', W: 'S' };
function forkSides(input: Side): [Side, Side] {
  const left = LEFT[OPP[input]];
  return [left, OPP[left]];
}

/** Where an engine is `p` of the way through its segment this tick. */
export function pose(seg: Segment, p: number, c: number, sim: Sim | null, out: Pose): Pose {
  if (seg.to) return at(pieceRun(seg.x, seg.y, seg.from, seg.to, c), p, out);
  // Pulling into a station: ease to a stop just short of the buffers.
  const tile = sim?.tiles[`${seg.x},${seg.y}`];
  const depth = tile?.kind === 'basin' ? stopDepth(tile.sides) : tile?.kind === 'tunnel' ? 0.55 : 0.3;
  // Engines ease to a stop at a station but keep their speed into a tunnel.
  const q = tile?.kind === 'tunnel' ? p : 1 - (1 - p) * (1 - p);
  const d = 0.5 - depth * q;
  out.x = (seg.x + 0.5 + DX[seg.from] * d) * c;
  out.y = (seg.y + 0.5 + DY[seg.from] * d) * c;
  out.a = heading(OPP[seg.from]);
  return out;
}

// ---- Static layers (cached) -------------------------------------------------------

const hash = (x: number, y: number, k: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return h - Math.floor(h);
};

let grassCv: HTMLCanvasElement | null = null;
let grassFor = '';
function grass(px: number, level: Level) {
  const id = `${px}|${level.id}`;
  if (grassCv && grassFor === id) return grassCv;
  grassCv ??= document.createElement('canvas');
  grassCv.width = grassCv.height = px;
  grassFor = id;
  const g = grassCv.getContext('2d')!;
  const n = level.size;
  const c = px / n;
  g.fillStyle = GRASS;
  g.fillRect(0, 0, px, px);
  // A faint chequer so the cells read without ruling lines.
  g.fillStyle = GRASS_ALT;
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if ((x + y) % 2) g.fillRect(x * c, y * c, c, c);
  // Grass tufts and the odd daisy, the same every time.
  g.strokeStyle = TUFT;
  g.lineWidth = Math.max(1, c * 0.025);
  g.lineCap = 'round';
  g.beginPath();
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      for (let k = 0; k < 2; k++) {
        const tx = (x + 0.15 + hash(x, y, k) * 0.7) * c;
        const ty = (y + 0.15 + hash(y, x, k + 3) * 0.7) * c;
        const h = c * 0.07;
        g.moveTo(tx - h * 0.6, ty);
        g.lineTo(tx - h * 0.9, ty - h);
        g.moveTo(tx, ty);
        g.lineTo(tx, ty - h * 1.2);
        g.moveTo(tx + h * 0.6, ty);
        g.lineTo(tx + h * 0.9, ty - h);
      }
  g.stroke();
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++) {
      if (hash(x, y, 9) > 0.35) continue;
      const fx = (x + 0.2 + hash(x, y, 10) * 0.6) * c;
      const fy = (y + 0.2 + hash(x, y, 11) * 0.6) * c;
      g.fillStyle = '#fffdf4';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(fx + Math.cos((i * TAU) / 5) * c * 0.022, fy + Math.sin((i * TAU) / 5) * c * 0.022, c * 0.017, 0, TAU);
        g.fill();
      }
      g.beginPath();
      g.arc(fx, fy, c * 0.014, 0, TAU);
      g.fillStyle = '#f2b51f';
      g.fill();
    }
  g.lineCap = 'butt';
  return grassCv;
}

let trackCv: HTMLCanvasElement | null = null;
const trackFor = { px: 0, level: null as Level | null, layout: null as Layout | null, sim: null as Sim | null, key: -2 };

/** Which piece of a two-piece cell is in use (and drawn on top). */
type Active = (k: string) => number;

function local(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, side: Side) {
  ctx.save();
  ctx.translate((x + 0.5) * c, (y + 0.5) * c);
  ctx.rotate(heading(side));
}

function paintStatic(g: CanvasRenderingContext2D, px: number, level: Level, layout: Layout, active: Active) {
  const n = level.size;
  const c = px / n;
  const hair = Math.max(1, px / 700);
  g.clearRect(0, 0, px, px);
  g.drawImage(grass(px, level), 0, 0);
  g.lineJoin = 'round';

  // Tile floors first; their own track goes down with everything else.
  const lower: Run[] = [];
  for (const t of level.tiles) {
    const { x, y } = t;
    const mx = (x + 0.5) * c;
    const my = (y + 0.5) * c;
    if (t.kind === 'spring') {
      local(g, x, y, c, t.side);
      g.beginPath();
      g.roundRect(-0.44 * c, -0.44 * c, 0.94 * c, 0.88 * c, 0.04 * c);
      g.fillStyle = '#6a5d50';
      g.fill();
      g.restore();
      lower.push({ arc: false, ax: mx - DX[t.side] * 0.4 * c, ay: my - DY[t.side] * 0.4 * c, bx: mx + DX[t.side] * 0.5 * c, by: my + DY[t.side] * 0.5 * c, n: 4 });
    } else if (t.kind === 'basin') {
      g.beginPath();
      g.roundRect((x + 0.05) * c, (y + 0.05) * c, 0.9 * c, 0.9 * c, 0.1 * c);
      g.fillStyle = STONE;
      g.fill();
      g.strokeStyle = STONE_EDGE;
      g.lineWidth = Math.max(1, c * 0.03);
      g.stroke();
      const single = t.sides.length === 1;
      for (const s of t.sides) {
        const end = single ? 0 : 0.16;
        lower.push({ arc: false, ax: mx + DX[s] * 0.5 * c, ay: my + DY[s] * 0.5 * c, bx: mx - DX[s] * end * c, by: my - DY[s] * end * c, n: single ? 2 : 1 });
      }
    } else if (t.kind === 'tunnel') {
      lower.push({ arc: false, ax: mx + DX[t.side] * 0.5 * c, ay: my + DY[t.side] * 0.5 * c, bx: mx, by: my, n: 2 });
    } else if (t.kind === 'dye') {
      const [a, b]: Side[] = t.axis === 'H' ? ['W', 'E'] : ['N', 'S'];
      lower.push(pieceRun(x, y, a, b, c));
    } else if (t.kind === 'fork') {
      g.beginPath();
      g.roundRect((x + 0.05) * c, (y + 0.05) * c, 0.9 * c, 0.9 * c, 0.14 * c);
      g.fillStyle = '#c3c0b2';
      g.fill();
      g.fillStyle = '#ada99a';
      for (let i = 0; i < 18; i++) {
        g.beginPath();
        g.arc((x + 0.12 + hash(x, i, 1) * 0.76) * c, (y + 0.12 + hash(i, y, 2) * 0.76) * c, c * 0.018, 0, TAU);
        g.fill();
      }
      const [l, r] = forkSides(t.input);
      lower.push(pieceRun(x, y, t.input, l, c), pieceRun(x, y, t.input, r, c));
    }
  }

  // Track: single pieces and the lower piece of every crossing; points later.
  const points: { x: number; y: number; on: Run; off: Run; shared: Side; onEnd: Side; offEnd: Side }[] = [];
  const upper: Run[] = [];
  for (const k in layout) {
    const pieces = layout[k];
    const [x, y] = k.split(',').map(Number);
    if (pieces.length === 1) {
      lower.push(pieceRun(x, y, pieces[0][0] as Side, pieces[0][1] as Side, c));
      continue;
    }
    const top = active(k);
    const on = pieces[top];
    const off = pieces[1 - top];
    const run = (p: string) => pieceRun(x, y, p[0] as Side, p[1] as Side, c);
    if (sharesSide(pieces)) {
      const shared = [...on].find((s) => off.includes(s)) as Side;
      points.push({ x, y, on: run(on), off: run(off), shared, onEnd: on.replace(shared, '') as Side, offEnd: off.replace(shared, '') as Side });
    } else {
      lower.push(run(off));
      upper.push(run(on));
    }
  }
  layTrack(g, lower, c, hair);
  // Crossings: the top piece rests on the lower one.
  for (const r of upper) layTrack(g, [r], c, 0);
  // Points: the way not taken is laid faint, the way set is laid over it.
  for (const pt of points) {
    g.globalAlpha = 0.42;
    layTrack(g, [pt.off], c, 0);
    g.globalAlpha = 1;
    layTrack(g, [pt.on], c, 0);
  }

  // Tile furniture that sits over the rails.
  for (const t of level.tiles) {
    const { x, y } = t;
    if (t.kind === 'spring') {
      // An engine shed: slate roofs along both sides and the back, open down the
      // middle so the waiting engines show, doors folded back at the front.
      local(g, x, y, c, t.side);
      g.lineWidth = Math.max(1, c * 0.022);
      g.strokeStyle = OUTLINE;
      g.fillStyle = SLATE;
      const roof = (rx: number, ry: number, w: number, h: number) => {
        g.beginPath();
        g.roundRect(rx * c, ry * c, w * c, h * c, 0.03 * c);
        g.fill();
        g.stroke();
      };
      roof(-0.47, -0.47, 0.9, 0.2);
      roof(-0.47, 0.27, 0.9, 0.2);
      roof(-0.47, -0.47, 0.12, 0.94);
      // Slate courses and a white fascia along the open edge.
      g.beginPath();
      for (const yy of [-0.41, -0.34, 0.34, 0.41]) {
        g.moveTo(-0.44 * c, yy * c);
        g.lineTo(0.4 * c, yy * c);
      }
      g.strokeStyle = SLATE_LIGHT;
      g.lineWidth = Math.max(1, c * 0.018);
      g.stroke();
      g.beginPath();
      g.moveTo(-0.35 * c, -0.275 * c);
      g.lineTo(0.42 * c, -0.275 * c);
      g.moveTo(-0.35 * c, 0.275 * c);
      g.lineTo(0.42 * c, 0.275 * c);
      g.moveTo(-0.35 * c, -0.275 * c);
      g.lineTo(-0.35 * c, 0.275 * c);
      g.strokeStyle = WALL;
      g.lineWidth = Math.max(1.5, c * 0.03);
      g.stroke();
      // Doors folded back.
      g.fillStyle = SIGNAL;
      g.strokeStyle = OUTLINE;
      g.lineWidth = Math.max(1, c * 0.02);
      for (const sy of [-1, 1]) {
        g.save();
        g.translate(0.43 * c, sy * 0.28 * c);
        g.rotate(sy * 1.0);
        g.beginPath();
        g.roundRect(0, -0.025 * c, 0.15 * c, 0.05 * c, 0.01 * c);
        g.fill();
        g.stroke();
        g.restore();
      }
      g.restore();
    } else if (t.kind === 'basin') {
      // Buffer stops at the end of each platform road.
      const single = t.sides.length === 1;
      for (const s of t.sides) {
        local(g, x, y, c, OPP[s]);
        const bx = (single ? 0 : -0.16) * c;
        g.fillStyle = '#3b3f4a';
        g.fillRect(bx - 0.03 * c, -0.2 * c, 0.06 * c, 0.4 * c);
        g.fillStyle = SIGNAL;
        g.beginPath();
        g.arc(bx - 0.04 * c, -GAUGE * c, 0.035 * c, 0, TAU);
        g.arc(bx - 0.04 * c, GAUGE * c, 0.035 * c, 0, TAU);
        g.fill();
        g.restore();
      }
      if (single) {
        // The station house beyond the buffers: slate roof, white fretwork canopy.
        local(g, x, y, c, OPP[t.sides[0]]);
        g.beginPath();
        g.roundRect(0.06 * c, -0.44 * c, 0.4 * c, 0.88 * c, 0.05 * c);
        g.fillStyle = SLATE;
        g.fill();
        g.strokeStyle = OUTLINE;
        g.lineWidth = Math.max(1, c * 0.022);
        g.stroke();
        g.beginPath();
        g.moveTo(0.26 * c, -0.42 * c);
        g.lineTo(0.26 * c, 0.42 * c);
        g.strokeStyle = SLATE_LIGHT;
        g.lineWidth = Math.max(1, c * 0.03);
        g.stroke();
        g.fillStyle = '#fbf7ee';
        g.beginPath();
        for (let i = 0; i < 7; i++) {
          const yy = (-0.36 + i * 0.12) * c;
          g.moveTo(0.06 * c, yy - 0.05 * c);
          g.arc(0.06 * c, yy, 0.05 * c, -Math.PI / 2, Math.PI / 2, true);
        }
        g.fill();
        g.restore();
      }
    } else if (t.kind === 'fork') {
      const [l, r] = forkSides(t.input);
      const out = OPP[t.input];
      const mx = (x + 0.5) * c;
      const my = (y + 0.5) * c;
      // Hazard-striped uncoupling ramp between the rails at the way in.
      local(g, x, y, c, out);
      g.save();
      g.beginPath();
      g.rect(-0.47 * c, -0.07 * c, 0.2 * c, 0.14 * c);
      g.fillStyle = '#f6c22e';
      g.fill();
      g.clip();
      g.strokeStyle = '#26221c';
      g.lineWidth = 0.035 * c;
      g.beginPath();
      for (let i = -3; i < 4; i++) {
        g.moveTo((-0.37 + i * 0.07) * c, -0.1 * c);
        g.lineTo((-0.37 + i * 0.07 + 0.1) * c, 0.1 * c);
      }
      g.stroke();
      g.restore();
      g.restore();
      // Painted chevrons: one pointing in at the way in, one pointing out by each exit.
      const chevron = (s: Side, inward: boolean, depth: number, ox: number, oy: number) => {
        const d = inward ? -1 : 1;
        const cx = mx + DX[s] * depth * c + ox * c;
        const cy = my + DY[s] * depth * c + oy * c;
        const tip = 0.055 * c * d;
        const wx = -DY[s] * 0.065 * c;
        const wy = DX[s] * 0.065 * c;
        g.beginPath();
        g.moveTo(cx - DX[s] * tip + wx, cy - DY[s] * tip + wy);
        g.lineTo(cx + DX[s] * tip, cy + DY[s] * tip);
        g.lineTo(cx - DX[s] * tip - wx, cy - DY[s] * tip - wy);
        g.strokeStyle = '#fff';
        g.lineWidth = Math.max(1.5, c * 0.035);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.stroke();
        g.lineCap = 'butt';
      };
      chevron(t.input, true, 0.36, DX[r] * 0.34, DY[r] * 0.34);
      chevron(l, false, 0.36, DX[out] * 0.3, DY[out] * 0.3);
      chevron(r, false, 0.36, DX[out] * 0.3, DY[out] * 0.3);
      // The yard hut, on the far side, with a split sign on its roof.
      const hx = mx + DX[out] * 0.3 * c;
      const hy = my + DY[out] * 0.3 * c;
      g.beginPath();
      g.roundRect(hx - 0.13 * c, hy - 0.13 * c, 0.26 * c, 0.26 * c, 0.03 * c);
      g.fillStyle = SLATE;
      g.fill();
      g.strokeStyle = OUTLINE;
      g.lineWidth = Math.max(1, c * 0.022);
      g.stroke();
      g.beginPath();
      g.arc(hx, hy, 0.085 * c, 0, TAU);
      g.fillStyle = '#fff';
      g.fill();
      local(g, x, y, c, out);
      g.translate(0.3 * c, 0);
      g.beginPath();
      g.moveTo(-0.055 * c, 0);
      g.lineTo(0, 0);
      g.lineTo(0.045 * c, -0.045 * c);
      g.moveTo(0, 0);
      g.lineTo(0.045 * c, 0.045 * c);
      g.strokeStyle = OUTLINE;
      g.lineWidth = Math.max(1.2, c * 0.025);
      g.lineCap = 'round';
      g.stroke();
      g.lineCap = 'butt';
      g.restore();
    }
  }
}

function staticLayer(px: number, v: View, p: number) {
  // Points change over once the engine has cleared them, three quarters through the tick.
  const before = !!(v.sim && v.prevActive && p < 0.72);
  const key = v.sim ? v.sim.tick * 2 + (before ? 0 : 1) : -1;
  const f = trackFor;
  if (trackCv && f.px === px && f.level === v.level && f.layout === v.layout && f.sim === v.sim && f.key === key) return trackCv;
  trackCv ??= document.createElement('canvas');
  if (trackCv.width !== px) trackCv.width = trackCv.height = px;
  Object.assign(f, { px, level: v.level, layout: v.layout, sim: v.sim, key });
  const active: Active = (k) => (before ? (v.prevActive![k] ?? 1) : (v.sim?.active[k] ?? 1));
  paintStatic(trackCv.getContext('2d')!, px, v.level, v.layout, active);
  return trackCv;
}

// ---- Frame ------------------------------------------------------------------------

export interface View {
  level: Level;
  layout: Layout;
  /** Present while a run is playing or has just ended. */
  sim: Sim | null;
  segments: Segment[];
  /** 0..1 through the current tick. */
  progress: number;
  /** Per-segment notes for this tick. */
  meta?: SegMeta[];
  /** Junction settings before this tick's step, so points change after the engine passes. */
  prevActive?: Record<string, number> | null;
  show?: Show | null;
  /** performance.now() for idle motion. */
  now?: number;
  /** prefers-reduced-motion: no idle motion. */
  calm?: boolean;
}

const eng: Pose = { x: 0, y: 0, a: 0 };

export function render(ctx: CanvasRenderingContext2D, px: number, v: View) {
  const n = v.level.size;
  const c = px / n;
  const p = Math.min(1, Math.max(0, v.progress));
  const calm = !!v.calm;
  const now = v.now ?? 0;
  const t = calm ? 0 : now / 1000;
  const show = v.show ?? null;

  ctx.clearRect(0, 0, px, px);
  ctx.drawImage(staticLayer(px, v, p), 0, 0);
  ctx.lineJoin = 'round';

  // Scenery and the parts of tiles engines pass under or wait in.
  for (const tile of v.level.tiles) drawTileBase(ctx, tile, c, v, p, t);

  // Point levers, leaning toward the way they are set.
  for (const k in v.layout) {
    const pieces = v.layout[k];
    if (!sharesSide(pieces)) continue;
    const [x, y] = k.split(',').map(Number);
    const was = v.sim && v.prevActive ? (v.prevActive[k] ?? 1) : null;
    const now1 = v.sim?.active[k] ?? 1;
    let mix = 1;
    if (was !== null && was !== now1) mix = Math.min(1, Math.max(0, (p - 0.72) / 0.2));
    drawLever(ctx, x, y, c, pieces, was ?? now1, now1, mix);
  }

  // Smoke drifts out from behind the engines.
  if (show) drawParts(ctx, show, c, true);

  // Engines resting at stations.
  if (show) for (const e of show.parked) drawEngine(ctx, e.x * c, e.y * c, e.a, e.color, c);

  // Engines in motion.
  const every = 150;
  v.segments.forEach((s, i) => {
    pose(s, p, c, v.sim, eng);
    const m = v.meta?.[i];
    const col = p < (m?.switchAt ?? 0.5) ? s.colorIn : s.colorOut;
    const sway = calm ? 0 : Math.sin(now / 60 + i * 1.7) * 0.025;
    drawEngine(ctx, eng.x, eng.y, eng.a + sway, col, c);
    if (show && p < 1 && !m?.arrive) show.smoke(i, (eng.x + Math.cos(eng.a) * 0.2 * c) / c, (eng.y + Math.sin(eng.a) * 0.2 * c) / c, eng.a, now, every);
  });

  // Derailed engines rock, then settle at a tilt.
  if (show)
    for (const d of show.derails) {
      const dt = Math.max(0, (now - d.t0) / 1000);
      const wob = calm ? 0 : Math.sin(dt * 20) * 0.32 * Math.exp(-dt * 3.2);
      const tilt = 0.38 * (calm ? 1 : 1 - Math.exp(-dt * 7));
      const hop = calm ? 0 : Math.abs(Math.sin(dt * 20)) * Math.exp(-dt * 4) * 0.04;
      drawEngine(ctx, d.x * c, (d.y - hop) * c, d.a + tilt + wob, d.color, c);
    }

  // Roofs and flags over everything that rolls.
  for (const tile of v.level.tiles) drawTileTop(ctx, tile, c, v, p, t, now);

  if (show) drawParts(ctx, show, c, false);

  // Where things went wrong: a red warning sign, a shape no paint mark uses.
  if (v.sim?.fails.length) {
    const r = c * 0.2;
    const lim = r + c * 0.06;
    for (const f of v.sim.fails) {
      const fx = Math.min(px - lim, Math.max(lim, f.x * c + c * 0.18));
      const fy = Math.min(px - lim, Math.max(lim, f.y * c - c * 0.2));
      ctx.beginPath();
      ctx.moveTo(fx, fy - r);
      ctx.lineTo(fx + r * 0.95, fy + r * 0.72);
      ctx.lineTo(fx - r * 0.95, fy + r * 0.72);
      ctx.closePath();
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = FAIL;
      ctx.lineWidth = Math.max(2.5, c * 0.07);
      ctx.stroke();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx, fy - r * 0.38);
      ctx.lineTo(fx, fy + r * 0.14);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.5, c * 0.045);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(fx, fy + r * 0.42, Math.max(1, c * 0.026), 0, TAU);
      ctx.fillStyle = OUTLINE;
      ctx.fill();
    }
  }
}

function drawLever(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, pieces: string[], from: number, to: number, mix: number) {
  const shared = [...pieces[0]].find((s) => pieces[1].includes(s)) as Side;
  const ends = pieces.map((p) => p.replace(shared, '') as Side);
  // Lean: 0 for straight on, ±1 toward a branch on the left or right of the inward direction.
  const inward = OPP[shared];
  const lean = (e: Side) => (e === inward ? 0 : e === LEFT[inward] ? -1 : 1);
  const l = lean(ends[from]) + (lean(ends[to]) - lean(ends[from])) * mix;
  // Stand the lever beside the toe, on a side with no branch leaving it.
  const right = OPP[LEFT[inward]];
  const side = !ends.includes(right) ? right : !ends.includes(LEFT[inward]) ? LEFT[inward] : right;
  const bx = (x + 0.5 + DX[shared] * 0.33) * c + DX[side] * 0.37 * c;
  const by = (y + 0.5 + DY[shared] * 0.33) * c + DY[side] * 0.37 * c;
  const base = Math.atan2(DY[inward], DX[inward]);
  const ang = base + l * 0.75;
  ctx.fillStyle = '#3b3f4a';
  ctx.beginPath();
  ctx.roundRect(bx - 0.06 * c, by - 0.06 * c, 0.12 * c, 0.12 * c, 0.025 * c);
  ctx.fill();
  const hx = bx + Math.cos(ang) * 0.14 * c;
  const hy = by + Math.sin(ang) * 0.14 * c;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(hx, hy);
  ctx.strokeStyle = '#3b3f4a';
  ctx.lineWidth = Math.max(1.5, c * 0.04);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(hx, hy, 0.05 * c, 0, TAU);
  ctx.fillStyle = SIGNAL;
  ctx.fill();
  ctx.lineWidth = Math.max(1, c * 0.018);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx - 0.015 * c, hy - 0.015 * c, 0.014 * c, 0, TAU);
  ctx.fillStyle = '#fff';
  ctx.fill();
}

/** What a station still waits for, keeping colours of engines still pulling in. */
function waiting(t: Extract<Tile, { kind: 'basin' }>, v: View, p: number): Color[] {
  if (!v.sim) return t.wants;
  const k = `${t.x},${t.y}`;
  const left = [...v.sim.wants[k]];
  if (p < 1) for (const s of v.segments) if (!s.to && s.x === t.x && s.y === t.y) left.push(s.colorIn);
  return left;
}

function drawTileBase(ctx: CanvasRenderingContext2D, tile: Tile, c: number, v: View, p: number, t: number) {
  const { x, y } = tile;
  const mx = (x + 0.5) * c;
  const my = (y + 0.5) * c;
  if (tile.kind === 'spring') {
    // Engines waiting in the shed, nose to the door; they shuffle up as one leaves.
    const sent = v.sim ? Math.min(v.sim.tick, tile.drops.length) : 0;
    const left = tile.drops.length - sent;
    if (!left) return;
    const moving = !!v.sim && v.sim.tick <= tile.drops.length && p < 1;
    const k = Math.min(1, 0.84 / (left * 0.64));
    const step = 0.64 * k;
    const shuffle = moving ? Math.max(0, 1 - p * 2.5) * step : 0;
    const a = heading(tile.side);
    for (let i = 0; i < left; i++) {
      const d = 0.46 - 0.31 * k - i * step - shuffle;
      drawEngine(ctx, mx + DX[tile.side] * d * c, my + DY[tile.side] * d * c, a, tile.drops[sent + i], c * k, false);
    }
  } else if (tile.kind === 'stone') {
    const kind = Math.floor(hash(x, y, v.level.size) * 3);
    if (kind === 0) drawPond(ctx, mx, my, c, t, x, y);
    else if (kind === 1) drawTrees(ctx, mx, my, c, t, x, y);
    else drawHill(ctx, mx, my, c);
  } else if (tile.kind === 'basin') {
    const k = `${x},${y}`;
    const unmet = v.sim?.status === 'failed' && v.sim.reason === 'thirsty' && v.sim.wants[k].length > 0;
    if (unmet) {
      ctx.beginPath();
      ctx.roundRect((x + 0.05) * c, (y + 0.05) * c, 0.9 * c, 0.9 * c, 0.1 * c);
      ctx.strokeStyle = FAIL;
      ctx.lineWidth = c * 0.08;
      ctx.stroke();
    }
  }
}

function drawTileTop(ctx: CanvasRenderingContext2D, tile: Tile, c: number, v: View, p: number, t: number, now: number) {
  const { x, y } = tile;
  if (tile.kind === 'dye') {
    // The paint shop: a long shed over the line, its roof splashed with the paint it uses.
    local(ctx, x, y, c, tile.axis === 'H' ? 'E' : 'S');
    ctx.fillStyle = 'rgba(30,60,20,0.2)';
    ctx.fillRect(-0.28 * c, -0.38 * c, 0.6 * c, 0.84 * c);
    ctx.beginPath();
    ctx.roundRect(-0.31 * c, -0.43 * c, 0.62 * c, 0.86 * c, 0.05 * c);
    ctx.fillStyle = '#eef0ee';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(1, c * 0.025);
    ctx.stroke();
    // Corrugations.
    ctx.beginPath();
    for (let i = 1; i < 6; i++) {
      ctx.moveTo((-0.31 + i * 0.103) * c, -0.41 * c);
      ctx.lineTo((-0.31 + i * 0.103) * c, 0.41 * c);
    }
    ctx.strokeStyle = '#cfd4d2';
    ctx.lineWidth = Math.max(1, c * 0.02);
    ctx.stroke();
    // Dark doorways at each end where the track runs in.
    ctx.fillStyle = '#2a2622';
    ctx.fillRect(-0.34 * c, -0.2 * c, 0.06 * c, 0.4 * c);
    ctx.fillRect(0.28 * c, -0.2 * c, 0.06 * c, 0.4 * c);
    // A splash of paint, running in drips toward the eaves.
    const N = 14;
    const R = (i: number) => (0.15 + hash(x, y, i % N) * 0.075) * c;
    const px2 = (i: number) => Math.cos((i / N) * TAU) * R(i);
    const py2 = (i: number) => Math.sin((i / N) * TAU) * R(i);
    ctx.beginPath();
    ctx.moveTo((px2(N - 1) + px2(0)) / 2, (py2(N - 1) + py2(0)) / 2);
    for (let i = 0; i < N; i++) ctx.quadraticCurveTo(px2(i), py2(i), (px2(i) + px2(i + 1)) / 2, (py2(i) + py2(i + 1)) / 2);
    ctx.closePath();
    ctx.fillStyle = PAINT[tile.color];
    ctx.fill();
    ctx.strokeStyle = SHADE[tile.color];
    ctx.lineWidth = Math.max(1, c * 0.02);
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.strokeStyle = PAINT[tile.color];
    for (const [dx, len, wd] of [
      [-0.09, 0.36, 0.05],
      [0.06, 0.3, 0.04],
      [0.13, -0.33, 0.045],
      [-0.03, -0.38, 0.035],
    ]) {
      ctx.beginPath();
      ctx.moveTo(dx * c, 0);
      ctx.lineTo(dx * c, len * c);
      ctx.lineWidth = wd * c;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.fillStyle = PAINT[tile.color];
    for (const [dx, dy, r] of [
      [0.22, 0.18, 0.025],
      [-0.2, -0.2, 0.02],
    ]) {
      ctx.beginPath();
      ctx.arc(dx * c, dy * c, r * c, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    drawMark(ctx, (x + 0.5) * c, (y + 0.5) * c, 0.1 * c, tile.color, Math.max(1.5, c * 0.045));
  } else if (tile.kind === 'basin') {
    drawFlags(ctx, tile, c, v, p, t, now);
  } else if (tile.kind === 'tunnel') {
    drawTunnel(ctx, tile, c);
  }
}

/** A grassy hill with a stone tunnel mouth cut into the side the line enters by. */
function drawTunnel(ctx: CanvasRenderingContext2D, tile: Extract<Tile, { kind: 'tunnel' }>, c: number) {
  local(ctx, tile.x, tile.y, c, tile.side);
  // From here +x points out of the mouth.
  for (const [r, dx, col] of [
    [0.46, -0.03, '#87b866'],
    [0.35, -0.07, '#78aa58'],
    [0.22, -0.11, '#6b9c4c'],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(dx * c, 0, r * c, r * 0.96 * c, 0, 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
  }
  // The dark of the bore, then the stone arch around it.
  ctx.beginPath();
  ctx.roundRect(0.1 * c, -0.15 * c, 0.3 * c, 0.3 * c, [0.13 * c, 0, 0, 0.13 * c]);
  ctx.fillStyle = '#2a2622';
  ctx.fill();
  ctx.fillStyle = STONE;
  ctx.strokeStyle = STONE_EDGE;
  ctx.lineWidth = Math.max(1, c * 0.022);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(0.3 * c, s * 0.2 * c - 0.055 * c, 0.15 * c, 0.11 * c, 0.03 * c);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(0.3 * c, -0.26 * c, 0.07 * c, 0.52 * c, 0.03 * c);
  ctx.fill();
  ctx.stroke();
  // A lamp over the arch.
  ctx.beginPath();
  ctx.arc(0.335 * c, 0, 0.035 * c, 0, TAU);
  ctx.fillStyle = '#ffd84a';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFlags(ctx: CanvasRenderingContext2D, tile: Extract<Tile, { kind: 'basin' }>, c: number, v: View, p: number, t: number, now: number) {
  const { x, y } = tile;
  const k = `${x},${y}`;
  const left = waiting(tile, v, p);
  const pool = [...left];
  const done = tile.wants.map((col) => {
    const i = pool.indexOf(col);
    if (i < 0) return true;
    pool.splice(i, 1);
    return false;
  });
  const failed = v.sim?.status === 'failed' && v.sim.reason === 'thirsty';
  // The roof's box on screen (or the middle of the cell when there is no house).
  const single = tile.sides.length === 1;
  const s = single ? OPP[tile.sides[0]] : 'E';
  const rx = (x + 0.5 + (single ? DX[s] * 0.26 : 0)) * c;
  const ry = (y + 0.5 + (single ? DY[s] * 0.26 : 0)) * c;
  const tall = !single || DX[s] !== 0;
  const nflags = tile.wants.length;
  const w = (nflags === 1 ? 0.34 : nflags === 2 ? 0.27 : 0.22) * c;
  const h = w * 0.74;
  const pole = h * 1.55;
  for (let i = 0; i < nflags; i++) {
    const col = tile.wants[i];
    const off = (i - (nflags - 1) / 2) * (tall ? Math.min(0.42, 0.84 / nflags) : Math.min(0.32, 0.84 / nflags));
    // Each flag group (pole + cloth) is centred on its slot.
    const cx = rx + (tall ? 0 : off * c);
    const cy = ry + (tall ? off * c : 0);
    const poleX = cx - w / 2;
    const top = cy - pole / 2 - (tall ? 0 : h * 0.1);
    const lowered = done[i];
    const wave = failed || lowered ? 0 : 1;
    drawFlag(ctx, poleX, top, pole, w, h, col, t + i * 0.7 + x, wave, lowered);
  }
  // All delivered: a tick badge pops up on the roof.
  if (tile.wants.length && !left.length) {
    const since = v.show?.cheers[k];
    const age = since === undefined || v.calm ? 1 : Math.min(1, (now - since) / 350);
    const pop = age < 1 ? 1 + Math.sin(age * Math.PI) * 0.35 : 1;
    const r = 0.17 * c * pop;
    const bx = rx + (tall ? 0.04 * c : 0.22 * c);
    const by = ry + (tall ? 0.24 * c : 0.04 * c);
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = '#1d7a3e';
    ctx.lineWidth = Math.max(1.5, c * 0.035);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx - r * 0.45, by + r * 0.02);
    ctx.lineTo(bx - r * 0.1, by + r * 0.38);
    ctx.lineTo(bx + r * 0.5, by - r * 0.35);
    ctx.strokeStyle = '#1d7a3e';
    ctx.lineWidth = Math.max(2, r * 0.3);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
}

function drawFlag(ctx: CanvasRenderingContext2D, px: number, top: number, pole: number, w: number, h: number, col: Color, t: number, wave: number, lowered: boolean) {
  const pw = Math.max(1.5, w * 0.08);
  ctx.fillStyle = '#2c2f38';
  ctx.fillRect(px - pw / 2, top, pw, pole);
  ctx.beginPath();
  ctx.arc(px, top, pw * 0.9, 0, TAU);
  ctx.fillStyle = BRASS;
  ctx.fill();
  // A lowered flag hangs limp at the foot of the pole.
  const fy = lowered ? top + pole - h * 0.85 : top + pw * 0.4;
  const fw = lowered ? w * 0.55 : w;
  const fh = lowered ? h * 0.8 : h;
  const amp = h * 0.12 * wave;
  const off = (u: number) => Math.sin(t * 5 - u * 5) * amp * u;
  ctx.globalAlpha = lowered ? 0.5 : 1;
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const u = i / 5;
    ctx.lineTo(px + u * fw, fy + off(u));
  }
  for (let i = 5; i >= 0; i--) {
    const u = i / 5;
    ctx.lineTo(px + u * fw, fy + fh + off(u));
  }
  ctx.closePath();
  ctx.fillStyle = PAINT[col];
  ctx.fill();
  ctx.strokeStyle = SHADE[col];
  ctx.lineWidth = Math.max(1, w * 0.05);
  ctx.stroke();
  if (!lowered) drawMark(ctx, px + fw * 0.5, fy + fh * 0.5 + off(0.5), Math.min(fw, fh) * 0.32, col, Math.max(1.4, w * 0.09));
  ctx.globalAlpha = 1;
}

function drawPond(ctx: CanvasRenderingContext2D, mx: number, my: number, c: number, t: number, x: number, y: number) {
  ctx.beginPath();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * TAU;
    const r = (0.36 + hash(x, y, i % 10) * 0.07) * c;
    const px = mx + Math.cos(a) * r * 1.05;
    const py = my + Math.sin(a) * r * 0.9;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#6fb3d3';
  ctx.fill();
  ctx.strokeStyle = '#4f8fb0';
  ctx.lineWidth = Math.max(1.5, c * 0.035);
  ctx.stroke();
  // Ripples spreading from the middle.
  for (let i = 0; i < 2; i++) {
    const ph = (t * 0.45 + i * 0.5) % 1;
    ctx.beginPath();
    ctx.ellipse(mx - 0.05 * c, my + 0.02 * c, (0.06 + ph * 0.18) * c, (0.04 + ph * 0.12) * c, 0, 0, TAU);
    ctx.strokeStyle = '#d9f0fa';
    ctx.globalAlpha = (1 - ph) * 0.8;
    ctx.lineWidth = Math.max(1, c * 0.02);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // A lily pad and some reeds.
  ctx.beginPath();
  ctx.moveTo(mx + 0.16 * c, my - 0.12 * c);
  ctx.arc(mx + 0.16 * c, my - 0.12 * c, 0.075 * c, 0.4, TAU - 0.2);
  ctx.closePath();
  ctx.fillStyle = '#4e9a4a';
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const rx = mx - (0.28 - i * 0.06) * c;
    const ry = my + (0.24 - i * 0.03) * c;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + Math.sin(t * 1.3 + i) * 0.015 * c, ry - 0.17 * c);
  }
  ctx.strokeStyle = '#3c7a3a';
  ctx.lineWidth = Math.max(1, c * 0.025);
  ctx.stroke();
  ctx.fillStyle = '#7a4e2b';
  for (let i = 0; i < 3; i++) {
    const rx = mx - (0.28 - i * 0.06) * c + Math.sin(t * 1.3 + i) * 0.015 * c;
    ctx.beginPath();
    ctx.ellipse(rx, my + (0.24 - i * 0.03 - 0.17) * c, 0.017 * c, 0.04 * c, 0, 0, TAU);
    ctx.fill();
  }
}

function drawTrees(ctx: CanvasRenderingContext2D, mx: number, my: number, c: number, t: number, x: number, y: number) {
  const trees: [number, number, number][] = [
    [-0.15, -0.14, 0.2],
    [0.17, -0.06, 0.17],
    [-0.04, 0.19, 0.19],
  ];
  for (const [dx, dy, r] of trees) {
    ctx.beginPath();
    ctx.ellipse(mx + (dx + 0.04) * c, my + (dy + 0.06) * c, r * c, r * c * 0.9, 0, 0, TAU);
    ctx.fillStyle = 'rgba(30,60,20,0.25)';
    ctx.fill();
  }
  trees.forEach(([dx, dy, r], i) => {
    const sw = Math.sin(t * 1.4 + i * 2 + x + y) * 0.012 * c;
    const tx = mx + dx * c + sw;
    const ty = my + dy * c;
    ctx.beginPath();
    ctx.arc(tx, ty, r * c, 0, TAU);
    ctx.fillStyle = '#3f8442';
    ctx.fill();
    ctx.strokeStyle = '#2b5f30';
    ctx.lineWidth = Math.max(1, c * 0.022);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx - r * 0.3 * c, ty - r * 0.3 * c, r * 0.5 * c, 0, TAU);
    ctx.fillStyle = '#5aa356';
    ctx.fill();
  });
}

function drawHill(ctx: CanvasRenderingContext2D, mx: number, my: number, c: number) {
  for (const [r, col] of [
    [0.42, '#87b866'],
    [0.31, '#78aa58'],
    [0.19, '#6b9c4c'],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(mx + (0.42 - r) * 0.15 * c, my + (0.42 - r) * 0.2 * c, r * c, r * 0.88 * c, 0, 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(mx + 0.06 * c, my + 0.06 * c, 0.07 * c, 0.05 * c, 0.3, 0, TAU);
  ctx.ellipse(mx - 0.2 * c, my + 0.18 * c, 0.05 * c, 0.035 * c, -0.2, 0, TAU);
  ctx.fillStyle = '#b8b2a4';
  ctx.fill();
}

function drawParts(ctx: CanvasRenderingContext2D, show: Show, c: number, under: boolean) {
  if (!show.live) return;
  for (const q of show.parts) {
    if (q.age >= q.life) continue;
    if ((q.kind === Kind.Puff || q.kind === Kind.Dust) !== under) continue;
    const f = 1 - q.age / q.life;
    const x = q.x * c;
    const y = q.y * c;
    const r = q.r * c;
    if (q.kind === Kind.Puff || q.kind === Kind.Dust) {
      ctx.globalAlpha = f * (q.kind === Kind.Puff ? 0.85 : 0.6);
      ctx.fillStyle = q.kind === Kind.Puff ? '#ffffff' : '#c9b48f';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    } else if (q.kind === Kind.Confetti) {
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillStyle = q.col;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(q.rot);
      ctx.fillRect(-r, -r * 0.45, r * 2, r * 0.9 * Math.abs(Math.cos(q.rot * 1.7)) + 1);
      ctx.restore();
    } else {
      ctx.globalAlpha = Math.min(1, f * 1.6);
      ctx.fillStyle = q.col;
      ctx.beginPath();
      if (q.kind === Kind.Spark) {
        // A four-point twinkle.
        ctx.moveTo(x, y - r * 1.6);
        ctx.quadraticCurveTo(x, y, x + r * 1.6, y);
        ctx.quadraticCurveTo(x, y, x, y + r * 1.6);
        ctx.quadraticCurveTo(x, y, x - r * 1.6, y);
        ctx.quadraticCurveTo(x, y, x, y - r * 1.6);
      } else ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
