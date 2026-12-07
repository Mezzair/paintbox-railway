import { eraseCell, swapTop } from '../engine/layout';
import { strokeLayout, trace, type Cell } from '../engine/stroke';
import { createSim, step, type FailReason, type Segment, type Sim } from '../engine/sim';
import { DX, DY, type Color, type Layout } from '../engine/types';
import { LEVELS } from '../levels';
import { annotate, heading, Kind, Show, type Cue, type SegMeta } from './fx';
import { drawEngine, PAINT, PAINT_NAME, render } from './render';
import * as sound from './sound';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const ctx = canvas.getContext('2d')!;
const title = $('title');
const count = $('count');
const hint = $('hint');
const status = $('status');
const eraseBtn = $<HTMLButtonElement>('eraseBtn');
const undoBtn = $<HTMLButtonElement>('undoBtn');
const redoBtn = $<HTMLButtonElement>('redoBtn');
const clearBtn = $<HTMLButtonElement>('clearBtn');
const pauseBtn = $<HTMLButtonElement>('pauseBtn');
const stepBtn = $<HTMLButtonElement>('stepBtn');
const runBtn = $<HTMLButtonElement>('runBtn');
const speed = $<HTMLInputElement>('speed');
const levelsDialog = $<HTMLDialogElement>('levels');
const levelList = $('levelList');

const TICK_MS = [640, 440, 300, 190, 110];
const WHY: Record<FailReason, string> = {
  spill: 'Off the rails! The track ran out.',
  colour: 'Wrong colour for that station.',
  blocked: 'Bump! No way in from that side.',
  thirsty: 'A station is still waiting.',
  endless: 'The trains never stopped.',
};

// ---- Saved progress ---------------------------------------------------------

interface Save {
  solved: string[];
  layouts: Record<string, Layout>;
  last?: string;
}
const STORE = 'inkways:v1';
function load(): Save {
  try {
    return { solved: [], layouts: {}, ...JSON.parse(localStorage.getItem(STORE) ?? '{}') };
  } catch {
    return { solved: [], layouts: {} };
  }
}
const save = load();
function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify(save));
  } catch {
    // Storage can be unavailable (private windows); the game still plays.
  }
}

// ---- State ------------------------------------------------------------------

let index = Math.max(0, LEVELS.findIndex((l) => l.id === save.last));
let layout: Layout = {};
let undo: Layout[] = [];
let redo: Layout[] = [];
let erasing = false;
/** A run held still between frames, and a run that will hold at the end of this tick. */
let paused = false;
let stepping = false;
type Phase = 'edit' | 'run' | 'failed' | 'solved';
let phase: Phase = 'edit';
let sim: Sim | null = null;
let segments: Segment[] = [];
let tickStart = 0;
let size = 0;

const level = () => LEVELS[index];
const unlocked = (i: number) => i === 0 || save.solved.includes(LEVELS[i - 1].id) || save.solved.includes(LEVELS[i].id);

function setStatus(text: string, kind: 'bad' | 'good' | '' = '') {
  status.textContent = text;
  status.dataset.kind = kind;
}

function syncUi() {
  title.textContent = level().name;
  count.textContent = `${index + 1} / ${LEVELS.length}`;
  hint.textContent = level().hint;
  const editing = phase === 'edit';
  eraseBtn.disabled = undoBtn.disabled = clearBtn.disabled = !editing;
  redoBtn.disabled = !editing || !redo.length;
  undoBtn.disabled ||= !undo.length;
  clearBtn.disabled ||= !Object.keys(layout).length;
  eraseBtn.setAttribute('aria-pressed', String(erasing));
  canvas.classList.toggle('erasing', erasing && editing);
  pauseBtn.disabled = phase !== 'run';
  pauseBtn.setAttribute('aria-pressed', String(paused));
  pauseBtn.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  stepBtn.disabled = !editing && phase !== 'run';
  const last = index === LEVELS.length - 1;
  runBtn.textContent = { edit: 'Full steam!', run: 'Stop', failed: 'Fix the track', solved: last ? 'Play again' : 'Next layout' }[phase];
}

function draw(p = 1) {
  if (size) render(ctx, size, { level: level(), layout, sim, segments, progress: p, meta, prevActive, show, now: performance.now(), calm });
}

function toEdit() {
  sound.halt();
  paused = stepping = false;
  phase = 'edit';
  sim = null;
  segments = [];
  meta = [];
  cues = [];
  prevActive = null;
  progress = 1;
  show.reset();
  setStatus('');
  syncUi();
  draw();
}

function openLevel(i: number) {
  index = i;
  layout = save.layouts[level().id] ?? {};
  undo = [];
  redo = [];
  erasing = false;
  save.last = level().id;
  persist();
  toEdit();
}

function setLayout(next: Layout) {
  layout = next;
  save.layouts[level().id] = layout;
  persist();
}

// ---- Running ----------------------------------------------------------------

// The engine is the same as ever; everything below only decides how a run
// looks and sounds: smoke, couplings, paint, whistles and derailments.

const show = new Show();
const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
let calm = calmQuery.matches;
show.calm = calm;
calmQuery.addEventListener('change', (e) => {
  calm = show.calm = e.matches;
  wake();
});
let meta: SegMeta[] = [];
let cues: Cue[] = [];
let prevActive: Record<string, number> | null = null;
let progress = 1;
const tickMs = () => TICK_MS[Number(speed.value) - 1];

function start() {
  sound.unlock();
  sim = createSim(level(), layout);
  show.reset();
  segments = [];
  paused = stepping = false;
  phase = 'run';
  setStatus('');
  syncUi();
  // A long toot to set off.
  sound.whistle(1.12, 0.34);
  nextTick(performance.now());
  wake();
}

/** Advance the simulation one tick and work out what that tick should show. */
function nextTick(now: number) {
  if (!sim) return;
  fireCues(2, now);
  const last = segments;
  const failsBefore = sim.fails.length;
  prevActive = { ...sim.active };
  segments = step(sim);
  ({ meta, cues } = annotate(sim, segments));
  tickStart = now;
  progress = 0;
  sound.roll(tickMs() / 1000, segments.filter((s) => s.to).length);
  for (const f of sim.fails.slice(failsBefore)) derail(f, last, now);
}

/** An engine that could not go on comes off the rails where it stands. */
function derail(f: { x: number; y: number }, last: Segment[], now: number) {
  if (!sim) return;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  let color: Color | null = null;
  let a = 0;
  for (const s of last) {
    if (s.to && near(s.x + 0.5 + DX[s.to] / 2, f.x) && near(s.y + 0.5 + DY[s.to] / 2, f.y)) {
      color = s.colorOut;
      a = heading(s.to);
    }
  }
  if (!color)
    for (const t of level().tiles) {
      if (t.kind === 'spring' && near(t.x + 0.5 + DX[t.side] / 2, f.x) && near(t.y + 0.5 + DY[t.side] / 2, f.y)) {
        color = t.drops[Math.min(t.drops.length, sim.tick) - 1] ?? t.drops[0];
        a = heading(t.side);
      }
    }
  if (color) show.derails.push({ x: f.x, y: f.y, a, color, t0: now });
  show.burst(Kind.Dust, f.x, f.y, 9, 0.7, 0.07, 0.8, ['#c9b48f']);
  sound.thud();
  shake();
}

/** A derailment jolts the whole table. */
function shake() {
  if (calm) return;
  canvas.classList.remove('cheer', 'jolt');
  void canvas.offsetWidth;
  canvas.classList.add('jolt');
}

/** Play every moment of this tick that has come due by `p`. */
function fireCues(p: number, now: number) {
  for (const c of cues) {
    if (c.done || c.at > p) continue;
    c.done = true;
    const col = PAINT[c.color];
    if (c.type === 'merge' || c.type === 'split') {
      // Engines coupling (or uncoupling): a clink and a ring of sparks.
      show.burst(Kind.Spark, c.x, c.y, 10, 1.2, 0.05, 0.6, [col, '#ffffff', col]);
      show.burst(Kind.Puff, c.x, c.y, 6, 0.5, 0.06, 0.6, ['#fff']);
      sound.clink();
    } else if (c.type === 'paint') {
      for (let i = 0; i < 12; i++) {
        const v = 0.6 + Math.random() * 0.9;
        const spread = (Math.random() - 0.5) * 1.6;
        show.emit(Kind.Drop, c.x, c.y, Math.cos(c.a + spread) * v, Math.sin(c.a + spread) * v - 0.5, 0.035, -0.015, 0.7, col);
      }
      sound.splash();
    } else if (c.type === 'depart') {
      show.burst(Kind.Puff, c.x, c.y, 7, 0.45, 0.07, 0.8, ['#fff']);
      sound.steam();
    } else if (c.type === 'arrive') {
      show.park(c);
      sound.whistle(c.full ? 1.12 : 1);
      if (c.full && c.key) {
        show.cheers[c.key] = now;
        sound.bell();
        const [x, y] = c.key.split(',').map(Number);
        show.burst(Kind.Spark, x + 0.5, y + 0.5, 14, 1.5, 0.06, 0.8, ['#ffffff', '#ffd84a', col]);
      }
    }
  }
}

function celebrate(now: number) {
  show.solvedAt = now;
  const n = level().size;
  const cols = Object.values(PAINT);
  for (let i = 0; i < 90; i++) {
    show.emit(Kind.Confetti, Math.random() * n, -0.3 - Math.random() * 0.6, (Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 1.4, 0.06, 0, 2.6 + Math.random(), cols[i % cols.length]);
  }
  for (const e of show.parked) show.burst(Kind.Puff, e.x, e.y, 5, 0.4, 0.07, 1, ['#fff']);
  if (!calm) {
    canvas.classList.remove('cheer', 'jolt');
    void canvas.offsetWidth;
    canvas.classList.add('cheer');
  }
}

function finish(now = performance.now()) {
  if (!sim) return;
  fireCues(2, now);
  sound.halt();
  paused = stepping = false;
  progress = 1;
  if (sim.status === 'solved') {
    phase = 'solved';
    if (!save.solved.includes(level().id)) save.solved.push(level().id);
    persist();
    const cells = Object.keys(layout).length;
    setStatus(`On time! ${sim.tick} ticks, ${cells} pieces of track.`, 'good');
    celebrate(now);
    sound.fanfare();
  } else {
    phase = 'failed';
    setStatus(WHY[sim.reason ?? 'spill'], 'bad');
    if (sim.reason === 'thirsty' || sim.reason === 'endless') sound.thud();
  }
  syncUi();
  draw(progress);
}

// One animation loop for runs, effects and idle scenery (flags, ripples, trees).
let looping = false;
let lastPaint = 0;
let held = false;
function wake() {
  if (!looping) {
    looping = true;
    requestAnimationFrame(loop);
  }
}
function loop(now: number) {
  looping = false;
  if (phase === 'run' && sim && !paused) {
    let p = (now - tickStart) / tickMs();
    if (p >= 1) {
      if (sim.status !== 'running') finish(now);
      else if (stepping) hold();
      else {
        nextTick(now);
        p = 0;
      }
    }
    if (phase === 'run') {
      progress = Math.min(1, p);
      fireCues(progress, now);
    }
  }
  show.update(now);
  const busy = phase === 'run' || show.busy(now);
  // Idle scenery only needs a gentle frame rate, and never paints over a stroke in progress.
  if ((busy || now - lastPaint > 33) && !(held && phase === 'edit')) {
    lastPaint = now;
    draw(progress);
  }
  if (busy || !calm) wake();
}
canvas.addEventListener('pointerdown', () => {
  held = true;
  sound.unlock();
});
addEventListener('pointerup', () => (held = false));
addEventListener('pointercancel', () => (held = false));
canvas.addEventListener('animationend', () => canvas.classList.remove('cheer', 'jolt'));

/** Hold the run where it is. Engines stand still until resumed or stepped. */
function hold() {
  paused = true;
  stepping = false;
  sound.halt();
  setStatus(`Paused at tick ${sim?.tick ?? 0}.`);
  syncUi();
}

function resume() {
  paused = false;
  tickStart = performance.now() - progress * tickMs();
  setStatus('');
  syncUi();
  wake();
}

pauseBtn.addEventListener('click', () => {
  if (phase !== 'run') return;
  if (paused) resume();
  else hold();
});

// Step: run to the end of one tick and hold there. From the drawing board it
// sets off and holds after the first tick.
stepBtn.addEventListener('click', () => {
  if (phase === 'edit') start();
  else if (phase !== 'run' || !sim) return;
  else if (paused) {
    const now = performance.now();
    if (progress >= 1) {
      if (sim.status !== 'running') return finish(now);
      nextTick(now);
    }
    resume();
  }
  stepping = true;
});

runBtn.addEventListener('click', () => {
  if (phase === 'edit') start();
  else if (phase === 'solved' && index < LEVELS.length - 1) openLevel(index + 1);
  else toEdit();
});

// ---- Drawing ----------------------------------------------------------------

// The stroke is the list of cells the finger has walked (minus any it backed
// out of). Its channel is recomputed from the layout before the stroke on every
// move, so track appears under the finger at once and backing up restores
// exactly what was there. The rules live in engine/stroke.ts.

let path: Cell[] | null = null;
let before: Layout = {};
let moved = false;
/** Last pointer position, in cells. */
let at: [number, number] = [0, 0];

function gridAt(e: { clientX: number; clientY: number }): [number, number] {
  const r = canvas.getBoundingClientRect();
  const n = level().size;
  return [((e.clientX - r.left) / r.width) * n, ((e.clientY - r.top) / r.height) * n];
}

function cellAt(e: PointerEvent): Cell | null {
  const n = level().size;
  const [x, y] = gridAt(e).map(Math.floor);
  return x >= 0 && y >= 0 && x < n && y < n ? [x, y] : null;
}

/** How far past a border, in cells, the pointer must go before the stroke follows. */
function margin() {
  const cellPx = canvas.getBoundingClientRect().width / level().size;
  return cellPx > 0 ? Math.min(0.22, 14 / cellPx) : 0.2;
}

/** Render, then ring the cell under the finger in the theme's own ink colour. */
function paint() {
  draw();
  if (!path || !size || phase !== 'edit') return;
  const n = level().size;
  const c = size / n;
  const [x, y] = path[path.length - 1];
  const inset = c * 0.06;
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = getComputedStyle(canvas).color || '#888';
  ctx.lineWidth = Math.max(1, c * 0.035);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x * c + inset, y * c + inset, c - 2 * inset, c - 2 * inset, c * 0.14);
  else ctx.rect(x * c + inset, y * c + inset, c - 2 * inset, c - 2 * inset);
  ctx.globalAlpha = 0.04;
  ctx.fill();
  ctx.globalAlpha = 0.32;
  ctx.stroke();
  ctx.restore();
}

let pointer: number | null = null;
/** This stroke erases: the Erase tool is on, or it began with the right button. */
let rubbing = false;
let dismissing = false;

// No page scroll, zoom, long-press menu or text selection while drawing.
canvas.style.touchAction = 'none';
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (e) => {
  // One finger draws; a second touch mid-stroke is ignored rather than
  // splicing a jump into the channel.
  // The right mouse button (or a pen's eraser end) rubs out for this stroke.
  const rub = e.button === 2 || e.button === 5;
  if (phase === 'run' || path || !e.isPrimary || (e.button > 0 && !rub)) return;
  rubbing = erasing || rub;
  e.preventDefault();
  // Touching the board after a run returns to drawing; that first touch can
  // draw, but a plain tap only dismisses the result instead of also swapping.
  dismissing = phase !== 'edit';
  if (dismissing) toEdit();
  const cell = cellAt(e);
  if (!cell) return;
  canvas.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  path = [cell];
  at = gridAt(e);
  before = layout;
  moved = false;
  if (rubbing) setLayout(eraseCell(layout, ...cell));
  paint();
});

canvas.addEventListener('pointermove', (e) => {
  if (!path || e.pointerId !== pointer) return;
  // Every sample the device reported since the last frame, so fast swipes
  // follow the finger's real route instead of a straight guess.
  const samples = e.getCoalescedEvents?.() ?? [];
  let next = path;
  for (const s of samples.length ? samples : [e]) {
    const to = gridAt(s);
    next = trace(next, at, to, level().size, margin());
    at = to;
  }
  if (next === path) return;
  path = next;
  moved = true;
  if (rubbing) for (const c of path) setLayout(eraseCell(layout, ...c));
  else setLayout(strokeLayout(before, level(), path));
  paint();
});

function endStroke(e: PointerEvent) {
  if (!path || e.pointerId !== pointer) return;
  pointer = null;
  // A tap on a branch chooses which way the first drop goes.
  if (!moved && !rubbing && !dismissing && e.type === 'pointerup') setLayout(swapTop(layout, ...path[0]));
  // One undo step per stroke, and none for a stroke that changed nothing.
  if (JSON.stringify(layout) !== JSON.stringify(before)) {
    undo.push(before);
    redo = [];
  }
  path = null;
  syncUi();
  draw();
}
canvas.addEventListener('pointerup', endStroke);
canvas.addEventListener('pointercancel', endStroke);
canvas.addEventListener('lostpointercapture', endStroke);

eraseBtn.addEventListener('click', () => {
  erasing = !erasing;
  syncUi();
});
undoBtn.addEventListener('click', () => {
  const prev = undo.pop();
  if (prev) {
    redo.push(layout);
    setLayout(prev);
  }
  syncUi();
  draw();
});
redoBtn.addEventListener('click', () => {
  const next = redo.pop();
  if (next) {
    undo.push(layout);
    setLayout(next);
  }
  syncUi();
  draw();
});
clearBtn.addEventListener('click', () => {
  undo.push(layout);
  redo = [];
  setLayout({});
  syncUi();
  draw();
});

// ---- Puzzle list ------------------------------------------------------------

$('levelsBtn').addEventListener('click', () => {
  levelList.replaceChildren(
    ...LEVELS.map((l, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = !unlocked(i);
      const num = Object.assign(document.createElement('span'), { className: 'num', textContent: String(i + 1) });
      const name = Object.assign(document.createElement('span'), { textContent: l.name });
      b.append(num, name);
      if (save.solved.includes(l.id)) {
        b.append(Object.assign(document.createElement('span'), { className: 'mark', textContent: 'Solved' }));
      } else if (b.disabled) {
        b.append(Object.assign(document.createElement('span'), { className: 'mark locked', textContent: 'Locked' }));
      }
      if (i === index) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => {
        levelsDialog.close();
        openLevel(i);
      });
      li.append(b);
      return li;
    }),
  );
  levelsDialog.showModal();
  levelList.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
});

// ---- Canvas sizing ----------------------------------------------------------

// Match the backing store to the exact device pixels the canvas covers, so
// lines stay crisp at any zoom or pixel ratio.
const sizer = new ResizeObserver(([entry]) => {
  const estimate = Math.round(entry.contentRect.width * (window.devicePixelRatio || 1));
  // Trust the exact device box only when it agrees with the estimate; some
  // engines report it in CSS pixels under device emulation.
  const exact = entry.devicePixelContentBoxSize?.[0]?.inlineSize;
  const px = exact && Math.abs(exact - estimate) <= 2 ? exact : estimate;
  if (!px) return;
  canvas.width = canvas.height = px;
  size = px;
  draw(progress);
});
try {
  sizer.observe(canvas, { box: 'device-pixel-content-box' });
} catch {
  sizer.observe(canvas);
}

// ---- Colour key -------------------------------------------------------------
// Every engine carries a mark on its cab roof as well as its paint; the key
// lives in the layout list.

const key = document.createElement('section');
key.className = 'key';
key.setAttribute('aria-labelledby', 'keyTitle');
const keyTitle = Object.assign(document.createElement('h3'), { id: 'keyTitle', textContent: 'Engine paints' });
const keyNote = Object.assign(document.createElement('p'), {
  textContent: 'Each primary colour has its own stripe on the cab roof. Engines that couple up mix their paint and keep every stripe.',
});
const keyList = document.createElement('ul');
const RECIPE: Partial<Record<Color, string>> = { O: 'red + yellow', G: 'yellow + blue', P: 'red + blue', K: 'all three' };
for (const col of Object.keys(PAINT) as Color[]) {
  const li = document.createElement('li');
  const swatch = document.createElement('canvas');
  const dpr = Math.ceil(window.devicePixelRatio || 1);
  swatch.width = 52 * dpr;
  swatch.height = 34 * dpr;
  swatch.setAttribute('aria-hidden', 'true');
  const sctx = swatch.getContext('2d')!;
  drawEngine(sctx, 26 * dpr, 16 * dpr, 0, col, 74 * dpr);
  const label = Object.assign(document.createElement('span'), { textContent: PAINT_NAME[col] });
  if (RECIPE[col]) label.append(Object.assign(document.createElement('small'), { textContent: RECIPE[col] }));
  li.append(swatch, label);
  keyList.append(li);
}
key.append(keyTitle, keyNote, keyList);
levelList.after(key);

// ---- Sound ------------------------------------------------------------------

const soundBtn = $<HTMLButtonElement>('soundBtn');
const syncSound = () => soundBtn.setAttribute('aria-pressed', String(!sound.isMuted()));
soundBtn.addEventListener('click', () => {
  sound.setMuted(!sound.isMuted());
  syncSound();
  // The context may still be waking; give it a moment before the toot.
  setTimeout(() => sound.whistle(), 120);
});
syncSound();

// ---- Keyboard ---------------------------------------------------------------

addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.altKey || levelsDialog.open) return;
  const k = e.key.toLowerCase();
  if (e.metaKey || e.ctrlKey) {
    if (k !== 'z' && k !== 'y') return;
    e.preventDefault();
    (k === 'y' || e.shiftKey ? redoBtn : undoBtn).click();
    return;
  }
  // Space and Enter on a focused button already press that button.
  if ((k === ' ' || k === 'enter') && e.target instanceof HTMLButtonElement) return;
  if (k >= '1' && k <= '5') speed.value = k;
  else if (k === ' ' || k === 'enter') runBtn.click();
  else if (k === 'p') pauseBtn.click();
  else if (k === 's' || k === '.') stepBtn.click();
  else if (k === 'e') eraseBtn.click();
  else if (k === 'z') (e.shiftKey ? redoBtn : undoBtn).click();
  else if (k === 'y') redoBtn.click();
  else if (k === 'delete' || k === 'backspace') clearBtn.click();
  else if (k === 'm') soundBtn.click();
  else if (k === 'l') $('levelsBtn').click();
  else if (k === 'escape' && phase !== 'edit') toEdit();
  else return;
  e.preventDefault();
});

openLevel(index);
wake();
