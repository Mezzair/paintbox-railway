// Presentation for a run: per-tick notes on each engine's journey, moments to
// celebrate within a tick, and a fixed pool of particles (smoke, sparks,
// paint, confetti). Nothing here changes the puzzle; it only decorates it.
import type { Segment, Sim } from '../engine/sim';
import { DX, DY, OPP, type Color, type Side } from '../engine/types';

export const Kind = { Puff: 0, Spark: 1, Confetti: 2, Drop: 3, Dust: 4 } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface Part {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dr: number;
  age: number;
  life: number;
  col: string;
  rot: number;
  spin: number;
}

/** How to show one engine's segment: when its paint changes, and what kind of cell it crosses. */
export interface SegMeta {
  switchAt: number;
  arrive: boolean;
}

export type CueType = 'merge' | 'split' | 'paint' | 'arrive' | 'depart';

/** Something that happens part-way through a tick, in grid units. */
export interface Cue {
  at: number;
  type: CueType;
  x: number;
  y: number;
  /** Heading in radians, for parked engines and paint spray. */
  a: number;
  color: Color;
  /** Station key for arrivals. */
  key?: string;
  /** This arrival fills the station. */
  full?: boolean;
  done: boolean;
}

export interface Parked {
  key: string;
  x: number;
  y: number;
  a: number;
  color: Color;
}

export interface Derail {
  x: number;
  y: number;
  a: number;
  color: Color;
  t0: number;
}

const HEAD: Record<Side, number> = { E: 0, S: Math.PI / 2, W: Math.PI, N: -Math.PI / 2 };
export const heading = (s: Side) => HEAD[s];

/** Engines pull up this far into a station (centre of the engine, in cells from the entry edge). */
export function stopDepth(sides: Side[]) {
  return sides.length === 1 ? 0.15 : 0.04;
}

/**
 * Notes for one tick: when each engine's paint changes, and the cues worth
 * marking (couplings, splits, paint jobs, arrivals, departures).
 */
export function annotate(sim: Sim, segs: Segment[]): { meta: SegMeta[]; cues: Cue[] } {
  const count: Record<string, number> = {};
  for (const s of segs) {
    const k = `${s.x},${s.y}`;
    if (!sim.tiles[k]) count[k] = (count[k] ?? 0) + 1;
  }
  const meta: SegMeta[] = [];
  const cues: Cue[] = [];
  const seen = new Set<string>();
  const arrivals: Record<string, number> = {};
  segs.forEach((s) => {
    if (!s.to) arrivals[`${s.x},${s.y}`] = (arrivals[`${s.x},${s.y}`] ?? 0) + 1;
  });
  const cue = (c: Omit<Cue, 'done'>) => cues.push({ ...c, done: false });
  for (const s of segs) {
    const k = `${s.x},${s.y}`;
    const tile = sim.tiles[k];
    const cx = s.x + 0.5;
    const cy = s.y + 0.5;
    // A freshly released engine: the cell it starts in faces a shed door.
    const back = sim.tiles[`${s.x + DX[s.from]},${s.y + DY[s.from]}`];
    if (back?.kind === 'spring' && back.side === OPP[s.from] && sim.tick - 1 < back.drops.length) {
      cue({ at: 0, type: 'depart', x: cx + DX[s.from] * 0.5, y: cy + DY[s.from] * 0.5, a: heading(OPP[s.from]), color: s.colorIn });
    }
    if (!tile) {
      if (count[k] > 1) {
        meta.push({ switchAt: 0.5, arrive: false });
        if (!seen.has(k) && s.colorOut !== s.colorIn) {
          seen.add(k);
          cue({ at: 0.5, type: 'merge', x: cx, y: cy, a: 0, color: s.colorOut });
        }
      } else if (s.colorOut !== s.colorIn && s.to) {
        // Two engines meeting head-on across an edge: they couple at the edge.
        meta.push({ switchAt: 2, arrive: false });
        const ex = cx + DX[s.to] * 0.5;
        const ey = cy + DY[s.to] * 0.5;
        const ek = `${ex},${ey}`;
        if (!seen.has(ek)) {
          seen.add(ek);
          cue({ at: 1, type: 'merge', x: ex, y: ey, a: 0, color: s.colorOut });
        }
      } else meta.push({ switchAt: 0.5, arrive: false });
    } else if (tile.kind === 'dye') {
      meta.push({ switchAt: 0.5, arrive: false });
      const to = s.to ?? OPP[s.from];
      cue({ at: 0.66, type: 'paint', x: cx + DX[to] * 0.3, y: cy + DY[to] * 0.3, a: heading(to), color: s.colorOut });
    } else if (tile.kind === 'fork') {
      meta.push({ switchAt: 0.5, arrive: false });
      if (!seen.has(k)) {
        seen.add(k);
        cue({ at: 0.5, type: 'split', x: cx, y: cy, a: 0, color: s.colorIn });
      }
    } else if (tile.kind === 'basin') {
      meta.push({ switchAt: 2, arrive: true });
      const d = stopDepth(tile.sides);
      const left = --arrivals[k];
      cue({
        at: 1,
        type: 'arrive',
        x: cx + DX[s.from] * (0.5 - d),
        y: cy + DY[s.from] * (0.5 - d),
        a: heading(OPP[s.from]),
        color: s.colorIn,
        key: k,
        full: left === 0 && sim.wants[k].length === 0,
      });
    } else if (tile.kind === 'tunnel') {
      // Into the dark: no smoke inside, and a puff from the far mouth as it comes out.
      meta.push({ switchAt: 2, arrive: true });
      const far = sim.level.tiles.find((o) => o.kind === 'tunnel' && o !== tile);
      if (far?.kind === 'tunnel') {
        cue({ at: 1, type: 'depart', x: far.x + 0.5 + DX[far.side] * 0.5, y: far.y + 0.5 + DY[far.side] * 0.5, a: heading(far.side), color: s.colorIn });
      }
    } else meta.push({ switchAt: 0.5, arrive: false });
  }
  return { meta, cues };
}

const POOL = 220;

export class Show {
  readonly parts: Part[] = Array.from({ length: POOL }, () => ({
    kind: Kind.Puff,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    r: 0,
    dr: 0,
    age: 1,
    life: 0,
    col: '#fff',
    rot: 0,
    spin: 0,
  }));
  private next = 0;
  private last = 0;
  private smokeAt = new Float64Array(96);
  /** Live particle count, kept so idle frames can skip the pool. */
  live = 0;
  parked: Parked[] = [];
  derails: Derail[] = [];
  /** When each station was filled (performance.now() ms). */
  cheers: Record<string, number> = {};
  solvedAt = -1;
  calm = false;

  reset() {
    for (const p of this.parts) p.age = p.life = 0;
    this.live = 0;
    this.parked = [];
    this.derails = [];
    this.cheers = {};
    this.solvedAt = -1;
    this.smokeAt.fill(0);
  }

  emit(kind: Kind, x: number, y: number, vx: number, vy: number, r: number, dr: number, life: number, col: string) {
    if (this.calm) return;
    const p = this.parts[this.next];
    this.next = (this.next + 1) % POOL;
    if (p.age >= p.life) this.live++;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.r = r;
    p.dr = dr;
    p.age = 0;
    p.life = life;
    p.col = col;
    p.rot = Math.random() * Math.PI;
    p.spin = (Math.random() - 0.5) * 12;
  }

  /** A ring of particles flung outwards. */
  burst(kind: Kind, x: number, y: number, n: number, speed: number, r: number, life: number, cols: string[]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const v = speed * (0.6 + Math.random() * 0.6);
      this.emit(kind, x, y, Math.cos(a) * v, Math.sin(a) * v, r, kind === Kind.Puff ? r * 1.4 : -r * 0.4, life, cols[i % cols.length]);
    }
  }

  /** A puff from an engine's chimney now and then. `i` identifies the engine this tick. */
  smoke(i: number, x: number, y: number, a: number, now: number, every: number) {
    if (this.calm || i >= this.smokeAt.length || now - this.smokeAt[i] < every) return;
    this.smokeAt[i] = now;
    const back = 0.25 + Math.random() * 0.2;
    this.emit(
      Kind.Puff,
      x,
      y,
      -Math.cos(a) * back + (Math.random() - 0.5) * 0.15,
      -Math.sin(a) * back + (Math.random() - 0.5) * 0.15 - 0.08,
      0.045,
      0.17,
      0.85,
      '#fff',
    );
  }

  update(now: number) {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    if (!this.live || !dt) return;
    let live = 0;
    for (const p of this.parts) {
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) continue;
      live++;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r = Math.max(0.005, p.r + p.dr * dt);
      p.rot += p.spin * dt;
      if (p.kind === Kind.Confetti) {
        p.vy += 1.6 * dt;
        p.vx *= 1 - 1.5 * dt;
      } else if (p.kind === Kind.Drop) {
        p.vy += 3 * dt;
      } else {
        p.vx *= 1 - 2.2 * dt;
        p.vy *= 1 - 2.2 * dt;
      }
    }
    this.live = live;
  }

  /** Whether anything is still moving and frames should keep coming at full rate. */
  busy(now: number) {
    if (this.live) return true;
    if (this.calm) return false;
    for (const d of this.derails) if (now - d.t0 < 1600) return true;
    for (const k in this.cheers) if (now - this.cheers[k] < 900) return true;
    return this.solvedAt >= 0 && now - this.solvedAt < 1500;
  }

  park(c: Cue) {
    this.parked = this.parked.filter((p) => p.key !== c.key);
    this.parked.push({ key: c.key!, x: c.x, y: c.y, a: c.a, color: c.color });
  }
}
