import { FreeState, type FreeTrace } from '../sim/free/engine';
import type { FreeSpeciesId } from '../sim/free/species';
import { h, uniqueId } from './dom';
import { replayIcon, setPlayLabel } from './replay-icons';
import { formatDuration, formatFixed } from './format';
import { t } from './i18n';
import { speciesIconEl, speciesIconSrc } from './species-icons';
import { makeViewport, type Viewport } from './replay/draw';
import {
  HP_STAGE_ALPHA,
  ICON,
  freeIconPx,
  hpStage,
  iconSide,
  rimSegments,
  shakeOffset,
  squareRimEdges,
} from './replay/free-icons';
import {
  FreeWorld,
  freeGlyphPx,
  freeLod,
  validGlyphScale,
  type FreeSideGlyph,
} from './replay/free-world';
import { GLYPH, heavyBoxArrow, heavyTriangle } from './replay/glyphs';
import {
  APPROACH_BOOST,
  advancePlayhead,
  freeStops,
  inApproach,
  tickAtStop,
  type FreeStops,
  type FreeTick,
} from './replay/free-stops';
import { replayKeysHelp } from './replay/keys-help';
import { blend, readReplayTheme, type ReplayTheme } from './replay/theme';
import {
  AutoPause,
  DEFAULT_SPEED,
  SPEEDS,
  isChord,
  keyAction,
  nextStop,
  prevStop,
  stepSpeed,
  type ReplayAction,
} from './replay/timeline';

/*
 * Replay of one free-matchup battle (design §6, #50 item 3b). Each animal is its species' icon
 * inside a side-coloured rim whose four segments show the health left (#323, replay/free-icons);
 * a side with many animals, a zoomed-out stage (for more than three animals) or a missing icon falls back to abstract glyphs
 * coloured by side (A blue, B orange), whose shape follows size (triangles for large animals,
 * dots for small ones). A thin ring in the side colour marks an animal whose pack buff is
 * active; grey = fled, × = incapacitated. It keeps the classic replay's performance rules (docs/REPLAY.md §6, §11):
 * one batched path per paint, level-of-detail squares when dots get small, the rAF loop only
 * while playing and on screen, pause when the page is hidden, no autoplay under reduced motion,
 * backing-store density capped at 3 (2 above 2,000 animals), a reserved 1:1 stage.
 */

const DPR_CAP = 3;
const DPR_CAP_DENSE = 2;
const DENSE_AGENTS = 2000;
/** Camera easing rate (1/s): the view settles on the fight box within about a second. */
const CAMERA_RATE = 3;
/** Grid spacings (m): the finest one whose cells are ≥ 48 px is drawn. */
const GRID_STEPS = [10, 25, 50, 100, 250, 500, 1000, 2500] as const;
const GRID_MIN_PX = 48;
/** Buff ring: radius = glyph radius × RING_SCALE + RING_GAP px, line width 1 px. */
const RING_SCALE = 1.35;
const RING_GAP = 2.5;
/** Opacity of the buff ring over the arena: present but quieter than the glyph. */
const RING_ALPHA = 0.7;
/**
 * Side B's dot is a square of the circle's area (half-side √π / 2 · r), so the sides differ by
 * shape as well as colour (#329): A round, B square, at every zoom and in the legend.
 */
const SQUARE_HALF = Math.sqrt(Math.PI) / 2;
/**
 * Under LOD, a side of at most LOD_SHAPE_MAX_AGENTS animals draws its marks at least
 * LOD_SHAPE_MIN_PX CSS px wide, so round and square stay apart in the whole-arena view (#329).
 */
const LOD_SHAPE_MAX_AGENTS = 200;
const LOD_SHAPE_MIN_PX = 5;

/** A side's dot: a circle for side A, a square of the same area for side B (#329). */
function sideDot(p: Path2D, side: 0 | 1, x: number, y: number, r: number): void {
  if (side === 0) {
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, Math.PI * 2);
  } else {
    const q = r * SQUARE_HALF;
    p.rect(x - q, y - q, 2 * q, 2 * q);
  }
}

type ViewMode = 'auto' | 'fit';

/**
 * The classic keyboard map (`keyAction`, docs/REPLAY.md §8), so the physical keys also work while
 * a Korean IME is active. Without event controls (Live battle mode), event jumps and
 * skip-to-contact do nothing (§14).
 */
export function freeKeyAction(code: string, key: string, shift: boolean): ReplayAction | null {
  return keyAction(code, key, shift);
}

/** Options of the `FreeReplayView` constructor. */
export interface FreeReplayViewOptions {
  /**
   * Event markers, first-contact and previous / next event (default true, #330). Live battle mode
   * turns them off: they would show what happens after its card pause.
   */
  events?: boolean;
}

interface Paints {
  side: [string, string];
  ring: [string, string];
  out: string;
  dead: string;
}

/** Options of `FreeReplayView.load`. */
export interface FreeLoadOptions {
  /** Play from the start once loaded (default true; never under reduced motion). */
  autoplay?: boolean;
  /**
   * Swap to the trace at this replay time (s) instead of starting over: the camera, the
   * timeline position and the playback state carry over (RENEWAL-1.0 §10.2 point 2, #177).
   * `autoplay` is not consulted then.
   */
  startAt?: number;
  /**
   * Which sides are herd species under model 5 (#72): the ring then marks herd defence, and the
   * legend says so. Absent means neither.
   */
  herd?: readonly [boolean, boolean];
  /**
   * The species of the two sides, for the small character icon next to each side's glyph in the
   * legend (#172). The canvas itself stays abstract. Without it the legend shows glyphs only.
   */
  species?: readonly [FreeSpeciesId, FreeSpeciesId];
}

/** What `load` does to the view state; pure, so the no-options path is pinned by a test. */
export interface FreeLoadPlan {
  time: number;
  playing: boolean;
  /** Snap the camera to the new trace (false: keep it and let it ease). */
  snapCamera: boolean;
  /** Cancel a pending resume-on-visible (a new trace from the start does). */
  releaseAutoPause: boolean;
  /** Back to glyphs at their simulated size (a swap keeps a Giant card's scale). */
  resetGlyphScale: boolean;
}

export function freeLoadPlan(
  duration: number,
  opts: FreeLoadOptions,
  current: { hasWorld: boolean; playing: boolean; reducedMotion: boolean },
): FreeLoadPlan {
  const at = opts.startAt;
  if (at === undefined || !Number.isFinite(at)) {
    const autoplay = opts.autoplay ?? true;
    return {
      time: 0,
      playing: autoplay && !current.reducedMotion && duration > 0,
      snapCamera: true,
      releaseAutoPause: true,
      resetGlyphScale: true,
    };
  }
  const time = Math.min(duration, Math.max(0, at));
  return {
    time,
    playing: current.playing && time < duration,
    snapCamera: !current.hasWorld,
    releaseAutoPause: false,
    resetGlyphScale: false,
  };
}

function clockText(seconds: number): string {
  return seconds >= 0 && seconds < 59.95
    ? t('time.sec', { s: formatFixed(seconds, 1) })
    : formatDuration(seconds);
}

/** Off, but focusable: a press says there is nothing that way (as in the classic replay). */
function setOff(btn: HTMLButtonElement, off: boolean): void {
  if ((btn.getAttribute('aria-disabled') === 'true') !== off)
    btn.setAttribute('aria-disabled', String(off));
}

export class FreeReplayView {
  readonly el: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly speedSel: HTMLSelectElement;
  private readonly viewSel: HTMLSelectElement;
  private readonly slider: HTMLInputElement;
  private readonly timeLabel: HTMLSpanElement;
  private readonly withEvents: boolean;
  private readonly prevBtn: HTMLButtonElement;
  private readonly contactBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  /** Event markers above the slider (decorative; the slider and the buttons are the controls). */
  private readonly ticks: HTMLDivElement;
  private readonly live: HTMLParagraphElement;
  private stops: FreeStops | null = null;
  private readonly lodHint: HTMLParagraphElement;
  private readonly note: HTMLParagraphElement;
  /** How the shown run ended, over the arena once playback reaches the end (#230). */
  private readonly endBanner: HTMLParagraphElement;
  /** "Fast-forwarding to first contact" while the playhead is in the boosted approach (#334). */
  private readonly approachBanner: HTMLParagraphElement;
  private endText: (() => string) | null = null;
  private readonly legend: HTMLUListElement;
  private readonly labels: { el: HTMLElement; text: () => string }[] = [];
  private world: FreeWorld | null = null;
  /** Render-only glyph size factor per side (the Giant card, #177); physics is untouched. */
  private glyphScale: [number, number] = [1, 1];
  private sideNames: [string, string] = ['', ''];
  private herdSides: readonly [boolean, boolean] = [false, false];
  private sideSpecies: readonly [FreeSpeciesId, FreeSpeciesId] | null = null;
  /** Per side: its species icon for the stage (#323); null without a species. */
  private iconImgs: [HTMLImageElement | null, HTMLImageElement | null] = [null, null];
  private time = 0;
  private playing = false;
  private readonly autoPause = new AutoPause();
  private speed: number = DEFAULT_SPEED;
  private mode: ViewMode = 'auto';
  private cam = { cx: 0, cy: 0, size: 1 };
  private settled = true;
  private raf = 0;
  private lastTs = 0;
  private visible = true;
  private lod = false;
  private theme: ReplayTheme | null = null;
  private paints: Paints | null = null;
  /** Live battle mode (#183): playback stops here (the card pause); null: no stop. */
  private stopTime: number | null = null;
  private onStop: (() => void) | null = null;
  /** Live battle mode (#183): called with the playhead time on every frame, seek and load. */
  onTime: ((time: number) => void) | null = null;
  private readonly motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly schemeQuery = matchMedia('(prefers-color-scheme: dark)');
  private readonly ro: ResizeObserver;
  private readonly io: IntersectionObserver;

  private readonly onVisibility = (): void => {
    const atEnd = !this.world || this.time >= this.world.duration;
    const on = this.autoPause.change(document.hidden, this.playing, atEnd);
    if (on !== null) this.setPlaying(on);
    this.schedule();
  };
  private readonly onScheme = (): void => {
    this.theme = null;
    this.draw();
  };
  private readonly onMotion = (): void => {
    if (this.motionQuery.matches) this.autoPause.release();
    if (this.motionQuery.matches && this.playing) this.setPlaying(false);
    this.updateNote();
  };

  constructor(opts: FreeReplayViewOptions = {}) {
    this.withEvents = opts.events ?? true;
    const legendId = uniqueId('free-replay-legend');
    this.canvas = h('canvas', {
      class: 'replay-canvas',
      attrs: { role: 'img', 'aria-describedby': legendId },
    });
    this.canvas.addEventListener('click', () => {
      if (!this.world) return;
      this.toggle();
      this.playBtn.focus({ preventScroll: true });
    });
    this.playBtn = h('button', {
      class: 'btn btn-primary btn-small',
      attrs: { type: 'button', 'aria-keyshortcuts': 'Space K' },
    });
    this.playBtn.addEventListener('click', () => this.toggle());

    const speedId = uniqueId('free-replay-speed');
    this.speedSel = h('select', { id: speedId, attrs: { 'aria-keyshortcuts': '[ ]' } });
    for (const s of SPEEDS) {
      this.speedSel.append(h('option', { attrs: { value: String(s) }, text: `${s}×` }));
    }
    this.speedSel.value = String(DEFAULT_SPEED);
    this.speedSel.addEventListener('change', () => {
      this.speed = Number(this.speedSel.value) || DEFAULT_SPEED;
    });

    const viewId = uniqueId('free-replay-view');
    this.viewSel = h('select', { id: viewId, attrs: { 'aria-keyshortcuts': 'F' } });
    const autoOpt = h('option', { attrs: { value: 'auto' } });
    const fitOpt = h('option', { attrs: { value: 'fit' } });
    this.viewSel.append(autoOpt, fitOpt);
    this.viewSel.addEventListener('change', () => {
      this.setMode(this.viewSel.value === 'fit' ? 'fit' : 'auto');
    });

    this.slider = h('input', {
      class: 'replay-slider',
      attrs: {
        type: 'range',
        min: '0',
        max: '1',
        step: '0.1',
        value: '0',
        'aria-keyshortcuts': 'ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Home End',
      },
    });
    this.slider.addEventListener('input', () => this.seek(Number(this.slider.value) || 0));
    this.timeLabel = h('span', { class: 'replay-time', attrs: { 'aria-hidden': 'true' } });

    // Event stepping as in the classic replay (#330): aria-disabled, not disabled, so a button
    // keeps focus at the last event and says so.
    this.prevBtn = h(
      'button',
      { class: 'btn btn-small', attrs: { type: 'button', 'aria-keyshortcuts': ',' } },
      replayIcon('prev'),
      h('span', { i18n: 'replay.prevEvent' }),
    );
    this.prevBtn.addEventListener('click', () => this.jumpEvent(-1));
    this.contactBtn = h('button', {
      class: 'btn btn-small',
      i18n: 'replay.skipContact',
      attrs: { type: 'button', 'aria-keyshortcuts': 'C' },
    });
    this.contactBtn.addEventListener('click', () => this.jumpContact());
    this.nextBtn = h(
      'button',
      { class: 'btn btn-small', attrs: { type: 'button', 'aria-keyshortcuts': '.' } },
      h('span', { i18n: 'replay.nextEvent' }),
      replayIcon('next'),
    );
    this.nextBtn.addEventListener('click', () => this.jumpEvent(1));
    this.ticks = h('div', { class: 'free-replay-ticks', attrs: { 'aria-hidden': 'true' } });
    this.live = h('p', {
      class: 'visually-hidden',
      attrs: { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
    });
    this.lodHint = h('p', { class: 'replay-lod is-empty' });
    this.note = h('p', { class: 'replay-note is-empty' });
    this.endBanner = h('p', { class: 'replay-end is-empty', attrs: { 'aria-live': 'polite' } });
    this.approachBanner = h('p', { class: 'replay-approach is-empty' });
    this.legend = h('ul', { class: 'legend free-replay-legend', id: legendId });

    const speedLabel = h('span', {});
    const viewLabel = h('span', {});
    this.labels.push(
      { el: speedLabel, text: () => t('replay.speed') },
      { el: viewLabel, text: () => t('replay.zoom') },
      { el: autoOpt, text: () => t('replay.zoomAuto') },
      { el: fitOpt, text: () => t('replay.zoomFit') },
    );

    this.el = h(
      'div',
      { class: 'replay free-replay' },
      h(
        'div',
        { class: 'replay-stage' },
        this.canvas,
        this.endBanner,
        this.approachBanner,
        this.lodHint,
      ),
      h(
        'div',
        { class: 'replay-controls' },
        h(
          'div',
          { class: 'replay-scrub' },
          h(
            'div',
            { class: 'replay-slider-row' },
            h(
              'div',
              { class: 'free-replay-track' },
              ...(this.withEvents ? [this.ticks] : []),
              this.slider,
            ),
            this.timeLabel,
          ),
        ),
        h(
          'div',
          { class: 'replay-actions' },
          this.playBtn,
          // One group, so the three wrap together on a narrow screen.
          ...(this.withEvents
            ? [
                h(
                  'div',
                  { class: 'replay-event-group' },
                  this.prevBtn,
                  this.contactBtn,
                  this.nextBtn,
                ),
              ]
            : []),
          h('label', { class: 'inline-field', attrs: { for: speedId } }, speedLabel, this.speedSel),
          h('label', { class: 'inline-field', attrs: { for: viewId } }, viewLabel, this.viewSel),
        ),
      ),
      ...(this.withEvents ? [replayKeysHelp()] : []),
      this.legend,
      this.note,
      this.live,
    );
    this.el.addEventListener('keydown', (e) => this.onKey(e));

    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.canvas);
    this.io = new IntersectionObserver((entries) => {
      this.visible = entries.some((e) => e.isIntersecting);
      this.schedule();
    });
    this.io.observe(this.canvas);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.schemeQuery.addEventListener('change', this.onScheme);
    this.motionQuery.addEventListener('change', this.onMotion);
    this.relocalize();
  }

  /**
   * Show a trace from the start; autoplays unless the viewer prefers reduced motion. With
   * `startAt`, swap to it at that time instead, keeping camera, position and playback.
   */
  load(trace: FreeTrace, sideNames: [string, string], opts: FreeLoadOptions = {}): void {
    const world = new FreeWorld(trace);
    const plan = freeLoadPlan(world.duration, opts, {
      hasWorld: this.world !== null,
      playing: this.playing,
      reducedMotion: this.motionQuery.matches,
    });
    this.world = world;
    this.stops = this.withEvents ? freeStops(trace) : null;
    this.buildTicks();
    this.sideNames = sideNames;
    // A swap (`startAt`) is the same battle, so it keeps the herd sides unless told otherwise.
    this.herdSides = opts.herd ?? (opts.startAt === undefined ? [false, false] : this.herdSides);
    this.sideSpecies = opts.species ?? null;
    this.setIcons(this.sideSpecies);
    this.time = plan.time;
    world.update(plan.time);
    this.slider.max = String(world.duration);
    this.slider.value = String(plan.time);
    if (plan.snapCamera) this.snapCamera();
    else this.settled = false;
    if (plan.releaseAutoPause) this.autoPause.release();
    if (plan.resetGlyphScale) this.glyphScale = [1, 1];
    this.playing = plan.playing;
    if (plan.snapCamera) this.lastTs = 0;
    this.relocalize();
    this.draw();
    this.schedule();
    this.onTime?.(this.time);
  }

  /**
   * Stop playback when the playhead reaches `time`, then call `onStop` (Live battle mode's card
   * pause, #183). Until it is cleared (null) the playhead cannot be moved past it, by playing or
   * by seeking, so the battle after the pause stays unseen.
   */
  stopAt(time: number | null, onStop: (() => void) | null = null): void {
    this.stopTime = time !== null && Number.isFinite(time) ? Math.max(0, time) : null;
    this.onStop = this.stopTime === null ? null : onStop;
  }

  /** Play or pause (Live battle mode); a no-op without a trace. */
  setPlayback(on: boolean): void {
    this.autoPause.release();
    this.setPlaying(on);
  }

  /** Playback speed, one of the menu's steps (`SPEEDS`); other values are ignored. */
  setSpeed(speed: number): void {
    if (!(SPEEDS as readonly number[]).includes(speed) || speed === this.speed) return;
    this.speed = speed;
    this.speedSel.value = String(speed);
  }

  /**
   * Draw one side's glyphs `scale` times their size (render only; the body radius and so the
   * physics stay as simulated). For the Giant card (RENEWAL-1.0 appendix B, card 13).
   */
  setGlyphScale(side: 0 | 1, scale: number): void {
    this.glyphScale[side] = validGlyphScale(scale);
    this.draw();
  }

  clear(): void {
    this.world = null;
    this.stops = null;
    this.buildTicks();
    this.autoPause.release();
    this.setPlaying(false);
    this.relocalize();
    this.draw();
  }

  /** Re-render every text in the current language. */
  relocalize(): void {
    for (const l of this.labels) l.el.textContent = l.text();
    this.canvas.setAttribute('aria-label', t('free.replay.canvasLabel'));
    this.slider.setAttribute('aria-label', t('replay.scrub'));
    this.legend.setAttribute('aria-label', t('replay.legendLabel'));
    this.updatePlay();
    this.updateTime();
    this.updateNote();
    this.updateLodHint();
    this.buildLegend();
  }

  /** Side names for the legend (they follow the language). */
  setSideNames(names: [string, string]): void {
    this.sideNames = names;
    this.buildLegend();
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get currentTime(): number {
    return this.time;
  }

  // ---------- playback ----------

  private toggle(): void {
    if (!this.world) return;
    this.autoPause.release();
    if (!this.playing && this.time >= this.world.duration) this.seek(0);
    this.setPlaying(!this.playing);
  }

  private setPlaying(on: boolean): void {
    this.playing = on && this.world !== null;
    this.lastTs = 0;
    this.updatePlay();
    this.schedule();
  }

  private seek(time: number): void {
    const w = this.world;
    if (!w) return;
    this.autoPause.release();
    const end = this.stopTime === null ? w.duration : Math.min(w.duration, this.stopTime);
    this.time = Math.min(end, Math.max(0, time));
    w.update(this.time);
    this.snapCamera();
    this.draw();
    this.onTime?.(this.time);
  }

  private setMode(mode: ViewMode): void {
    this.mode = mode;
    this.viewSel.value = mode;
    this.settled = false;
    this.schedule();
    this.draw();
  }

  /**
   * Previous / next event (#330), as in the classic replay: to EVENT_LEAD_S before the event, and a
   * spoken note when there is none that way.
   */
  private jumpEvent(dir: 1 | -1): void {
    const s = this.stops;
    if (!s || !this.world) return;
    const to = dir > 0 ? nextStop(s.stops, this.time) : prevStop(s.stops, this.time);
    if (to === null) {
      this.announce(t('replay.noMoreEvents'));
      return;
    }
    this.seek(to);
    const tick = tickAtStop(s, to);
    this.announce(tick ? this.tickText(tick) : clockText(this.time));
  }

  /** First contact (#330): CONTACT_LEAD_S before it, as in the classic replay. */
  private jumpContact(): void {
    const at = this.stops?.contact;
    if (at === null || at === undefined) return;
    this.seek(at);
    const first = this.stops?.ticks.find((k) => k.kind === 'contact');
    if (first) this.announce(this.tickText(first));
  }

  private tickText(k: FreeTick): string {
    const time = clockText(k.t);
    if (k.kind === 'contact') return t('free.replay.evContact', { time });
    return t(k.kind === 'incapacitated' ? 'free.replay.evDown' : 'free.replay.evFled', {
      time,
      side: t(k.side === 1 ? 'free.sideB' : 'free.sideA'),
      n: String(k.count),
    });
  }

  private announce(text: string): void {
    // Clear first, so the same text twice in a row is read again.
    this.live.textContent = '';
    requestAnimationFrame(() => {
      this.live.textContent = text;
    });
  }

  /** Event markers above the slider: first contact, then each side's incapacitations and flights. */
  private buildTicks(): void {
    const s = this.stops;
    if (!s || s.duration <= 0) {
      this.ticks.replaceChildren();
      return;
    }
    this.ticks.replaceChildren(
      ...s.ticks.map((k) => {
        const el = h('span', {
          class: `free-replay-tick is-${k.kind}${k.side === null ? '' : ` is-side-${k.side === 0 ? 'a' : 'b'}`}`,
        });
        el.style.left = `${((100 * k.t) / s.duration).toFixed(3)}%`;
        return el;
      }),
    );
  }

  /** As in the classic replay (docs/REPLAY.md §8): native keys and chords pass through. */
  private onKey(e: KeyboardEvent): void {
    if (!this.world || isChord(e)) return;
    if (
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLElement && e.target.tagName === 'SUMMARY')
    )
      return;
    const native = e.code === 'Space' || e.key === ' ' || e.key === 'Enter';
    if (e.target instanceof HTMLButtonElement && native) return;
    const a = freeKeyAction(e.code, e.key, e.shiftKey);
    if (!a) return;
    e.preventDefault();
    switch (a.kind) {
      case 'toggle':
        this.toggle();
        break;
      case 'seekBy':
        this.seek(this.time + a.seconds);
        break;
      case 'seekTo':
        this.seek(a.to === 'start' ? 0 : this.world.duration);
        break;
      case 'seekFrac':
        this.seek(this.time + a.frac * this.world.duration);
        break;
      case 'speed':
        this.speed = stepSpeed(this.speed, a.dir);
        this.speedSel.value = String(this.speed);
        break;
      case 'event':
        this.jumpEvent(a.dir);
        break;
      case 'contact':
        this.jumpContact();
        break;
      case 'view':
        this.setMode(this.mode === 'auto' ? 'fit' : 'auto');
        break;
    }
  }

  /** rAF only while something moves and the stage is on screen (docs/REPLAY.md §11). */
  private schedule(): void {
    const want =
      (this.playing || !this.settled) && this.visible && !document.hidden && this.world !== null;
    if (want && this.raf === 0) {
      this.raf = requestAnimationFrame((ts) => this.frame(ts));
    } else if (!want && this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.lastTs = 0;
    }
  }

  private frame(ts: number): void {
    this.raf = 0;
    const w = this.world;
    if (!w) return;
    const dt = this.lastTs === 0 ? 0 : Math.min(0.1, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    if (this.playing) {
      this.time = Math.min(
        w.duration,
        advancePlayhead(this.time, dt, this.speed, this.stops?.contact ?? null),
      );
      const stop = this.stopTime;
      const stopped = stop !== null && this.time >= stop;
      if (stopped) this.time = Math.min(w.duration, stop);
      w.update(this.time);
      if (stopped || this.time >= w.duration) {
        this.playing = false;
        this.updatePlay();
      }
      this.onTime?.(this.time);
      if (stopped) {
        const cb = this.onStop;
        this.onStop = null;
        cb?.();
      }
    }
    this.easeCamera(dt);
    this.draw();
    this.schedule();
  }

  // ---------- camera ----------

  private target(): { cx: number; cy: number; size: number } {
    const w = this.world;
    if (!w) return { cx: 0, cy: 0, size: 1 };
    if (this.mode === 'fit') return { cx: w.arena / 2, cy: w.arena / 2, size: w.arena };
    return w.fightBox();
  }

  private snapCamera(): void {
    this.cam = this.target();
    this.settled = true;
  }

  private easeCamera(dt: number): void {
    const goal = this.target();
    const k = 1 - Math.exp(-CAMERA_RATE * dt);
    // Size eases in log space, so zooming in and out feel the same.
    const ls = Math.log(this.cam.size) + (Math.log(goal.size) - Math.log(this.cam.size)) * k;
    this.cam = {
      cx: this.cam.cx + (goal.cx - this.cam.cx) * k,
      cy: this.cam.cy + (goal.cy - this.cam.cy) * k,
      size: Math.exp(ls),
    };
    const near =
      Math.abs(goal.cx - this.cam.cx) < 0.05 &&
      Math.abs(goal.cy - this.cam.cy) < 0.05 &&
      Math.abs(goal.size / this.cam.size - 1) < 0.002;
    if (near && !this.playing) this.cam = goal;
    this.settled = near;
  }

  // ---------- drawing ----------

  private ensureTheme(): { theme: ReplayTheme; paints: Paints } {
    if (!this.theme || !this.paints) {
      const theme = readReplayTheme();
      this.theme = theme;
      this.paints = {
        side: [theme.heavy, theme.pack],
        ring: [
          blend(theme.heavy, theme.arena, RING_ALPHA),
          blend(theme.pack, theme.arena, RING_ALPHA),
        ],
        out: theme.out,
        dead: theme.deadMark,
      };
      this.buildLegend();
    }
    return { theme: this.theme, paints: this.paints };
  }

  private viewport(): { ctx: CanvasRenderingContext2D; vp: Viewport } | null {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const cap = (this.world?.n ?? 0) > DENSE_AGENTS ? DPR_CAP_DENSE : DPR_CAP;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, cap);
    const bw = Math.round(cssW * dpr);
    const bh = Math.round(cssH * dpr);
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return null;
    return { ctx, vp: makeViewport(cssW, cssH, dpr, this.cam.cx, this.cam.cy, this.cam.size) };
  }

  private draw(): void {
    const v = this.viewport();
    if (!v) return;
    const { ctx, vp } = v;
    const { theme, paints } = this.ensureTheme();
    ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
    ctx.fillStyle = theme.surface;
    ctx.fillRect(0, 0, vp.cssW, vp.cssH);
    const w = this.world;
    if (!w) {
      this.updateTime();
      return;
    }
    this.drawArena(ctx, vp, theme, w.arena);
    const lod = freeLod(vp.scale);
    if (lod !== this.lod) {
      this.lod = lod;
      this.updateLodHint();
    }
    for (const side of [0, 1] as const) this.drawSide(ctx, vp, paints, w, side, lod);
    this.updateTime();
  }

  private drawArena(
    ctx: CanvasRenderingContext2D,
    vp: Viewport,
    theme: ReplayTheme,
    arena: number,
  ): void {
    const x0 = vp.ox;
    const y0 = vp.oy;
    const size = arena * vp.scale;
    ctx.fillStyle = theme.arena;
    ctx.fillRect(x0, y0, size, size);
    const step = GRID_STEPS.find((s) => s * vp.scale >= GRID_MIN_PX) ?? arena;
    ctx.beginPath();
    for (let m = step; m < arena; m += step) {
      const p = m * vp.scale;
      ctx.moveTo(x0 + p, y0);
      ctx.lineTo(x0 + p, y0 + size);
      ctx.moveTo(x0, y0 + p);
      ctx.lineTo(x0 + size, y0 + p);
    }
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = theme.border;
    ctx.strokeRect(x0, y0, size, size);
  }

  /**
   * One side in at most five batched paints: dead marks, fled (grey), fighting (side colour),
   * recovering (outline) and buff rings. Under LOD, dots become device-pixel-snapped squares
   * and rings are left out (the overlay hint says so).
   */
  private drawSide(
    ctx: CanvasRenderingContext2D,
    vp: Viewport,
    paints: Paints,
    w: FreeWorld,
    side: 0 | 1,
    lod: boolean,
  ): void {
    const g: FreeSideGlyph = w.glyphs[side];
    const from = side === 0 ? 0 : w.nA;
    const to = side === 0 ? w.nA : w.n;
    const { tri, len, r } = freeGlyphPx(g, vp.scale, lod, this.glyphScale[side]);
    const sx = (i: number): number => vp.ox + (w.x[i] as number) * vp.scale;
    const sy = (i: number): number => vp.oy + (w.y[i] as number) * vp.scale;
    const color = paints.side[side];

    const img = this.iconImgs[side];
    if (img && img.complete && img.naturalWidth > 0 && iconSide(to - from, lod)) {
      this.drawIcons(ctx, paints, w, side, img, freeIconPx(tri, len, r), sx, sy);
      return;
    }

    if (!tri && lod) {
      // Level of detail, grouped by paint: side B as squares snapped to device pixels, side A
      // as circles of the same area (#329), so the sides still differ by shape.
      const px = 1 / vp.dpr;
      // A side small enough not to crowd keeps marks large enough to show their shape.
      const minPx =
        to - from <= LOD_SHAPE_MAX_AGENTS ? LOD_SHAPE_MIN_PX : GLYPH.lodMinDevicePx * px;
      const sq = Math.max(minPx, r * GLYPH.lodSide);
      const groups: [string, (st: number) => boolean, number][] = [
        [paints.dead, (st) => st === FreeState.Dead, 2 * px],
        [paints.out, (st) => st === FreeState.Routed, sq * GLYPH.lodRouted],
        [color, (st) => st < FreeState.Routed, sq],
      ];
      for (const [fill, match, s] of groups) {
        ctx.fillStyle = fill;
        const round = side === 0 && s !== 2 * px;
        const dots = round ? new Path2D() : null;
        const rr = s / (2 * SQUARE_HALF);
        for (let i = from; i < to; i++) {
          if (!match(w.state[i] as number)) continue;
          if (dots) {
            dots.moveTo(sx(i) + rr, sy(i));
            dots.arc(sx(i), sy(i), rr, 0, Math.PI * 2);
            continue;
          }
          const x = Math.round((sx(i) - s / 2) * vp.dpr) / vp.dpr;
          const y = Math.round((sy(i) - s / 2) * vp.dpr) / vp.dpr;
          ctx.fillRect(x, y, s, s);
        }
        if (dots) ctx.fill(dots);
      }
      return;
    }

    const dead = new Path2D();
    const out = new Path2D();
    const fight = new Path2D();
    const hollow = new Path2D();
    const rings = new Path2D();
    const cross = r * GLYPH.cross;
    for (let i = from; i < to; i++) {
      const st = w.state[i] as number;
      if (st === FreeState.Left) continue;
      const x = sx(i);
      const y = sy(i);
      if (st === FreeState.Dead) {
        dead.moveTo(x - cross, y - cross);
        dead.lineTo(x + cross, y + cross);
        dead.moveTo(x - cross, y + cross);
        dead.lineTo(x + cross, y - cross);
        continue;
      }
      const path = st === FreeState.Routed ? out : st === FreeState.Recover ? hollow : fight;
      if (tri) {
        const a = w.head[i] as number;
        (side === 0 ? heavyTriangle : heavyBoxArrow)(path, x, y, Math.cos(a), Math.sin(a), len);
      } else {
        sideDot(path, side, x, y, r);
      }
      if (!lod && (w.buffed[i] as number) === 1 && st < FreeState.Routed) {
        const rr = r * RING_SCALE + RING_GAP;
        rings.moveTo(x + rr, y);
        rings.arc(x, y, rr, 0, Math.PI * 2);
      }
    }
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = paints.dead;
    ctx.stroke(dead);
    ctx.fillStyle = paints.out;
    ctx.fill(out);
    ctx.fillStyle = color;
    ctx.fill(fight);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke(hollow);
    ctx.strokeStyle = paints.ring[side];
    ctx.lineWidth = 1;
    ctx.stroke(rings);
  }

  /** Load each side's species icon once; a late load redraws the stage (#323). */
  private setIcons(species: readonly [FreeSpeciesId, FreeSpeciesId] | null): void {
    for (const s of [0, 1] as const) {
      const id = species?.[s];
      if (!id) {
        this.iconImgs[s] = null;
        continue;
      }
      const src = speciesIconSrc(id);
      if (this.iconImgs[s]?.getAttribute('src') === src) continue;
      const img = new Image();
      img.decoding = 'async';
      img.addEventListener(
        'load',
        () => {
          if (this.iconImgs[s] === img) this.draw();
        },
        { once: true },
      );
      img.src = src;
      this.iconImgs[s] = img;
    }
  }

  /**
   * One side as species icons (#323, docs/REPLAY.md §4a): each living animal's icon, faded by
   * its health stage and trembling at the last one, then the rims (lit and unlit segments),
   * heading ticks, buff rings and dead crosses in batched paints. Fled animals are faint with a
   * grey rim.
   */
  private drawIcons(
    ctx: CanvasRenderingContext2D,
    paints: Paints,
    w: FreeWorld,
    side: 0 | 1,
    img: HTMLImageElement,
    d: number,
    sx: (i: number) => number,
    sy: (i: number) => number,
  ): void {
    const from = side === 0 ? 0 : w.nA;
    const to = side === 0 ? w.nA : w.n;
    const half = d / 2;
    const rimR = half + ICON.rimGap + ICON.rimWidth / 2;
    const reduced = this.motionQuery.matches;
    const dead = new Path2D();
    const lit = new Path2D();
    const unlit = new Path2D();
    const fled = new Path2D();
    const ticks = new Path2D();
    const rings = new Path2D();
    const cross = d * ICON.cross;
    for (let i = from; i < to; i++) {
      const st = w.state[i] as number;
      if (st === FreeState.Left) continue;
      const x = sx(i);
      const y = sy(i);
      if (st === FreeState.Dead) {
        dead.moveTo(x - cross, y - cross);
        dead.lineTo(x + cross, y + cross);
        dead.moveTo(x - cross, y + cross);
        dead.lineTo(x + cross, y - cross);
        continue;
      }
      const out = st === FreeState.Routed;
      const stage = hpStage(w.hp[i] as number);
      const [dx, dy] = out ? [0, 0] : shakeOffset(stage, this.time, i, d, reduced);
      const cx = x + dx;
      const cy = y + dy;
      ctx.globalAlpha = out ? ICON.fledAlpha : HP_STAGE_ALPHA[stage];
      ctx.drawImage(img, cx - half, cy - half, d, d);
      if (side === 0) {
        for (const seg of rimSegments(stage)) {
          const p = out ? fled : seg.lit ? lit : unlit;
          p.moveTo(cx + rimR * Math.cos(seg.start), cy + rimR * Math.sin(seg.start));
          p.arc(cx, cy, rimR, seg.start, seg.end);
        }
      } else {
        // Side B: a square rim, one edge per segment (#329).
        for (const e of squareRimEdges(stage, rimR, ICON.cornerGap)) {
          const p = out ? fled : e.lit ? lit : unlit;
          p.moveTo(cx + e.x0, cy + e.y0);
          p.lineTo(cx + e.x1, cy + e.y1);
        }
      }
      if (out) continue;
      const a = w.head[i] as number;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // Side B's square rim reaches √2 times as far at a corner: the tick starts at its edge.
      const edge = side === 0 ? rimR : rimR / Math.max(Math.abs(c), Math.abs(s));
      const t0 = edge + ICON.rimWidth / 2;
      ticks.moveTo(cx + c * t0, cy + s * t0);
      ticks.lineTo(cx + c * (t0 + ICON.tick), cy + s * (t0 + ICON.tick));
      if ((w.buffed[i] as number) === 1) {
        const rr = rimR * (side === 0 ? 1 : Math.SQRT2) + ICON.rimWidth + RING_GAP;
        rings.moveTo(cx + rr, cy);
        rings.arc(cx, cy, rr, 0, Math.PI * 2);
      }
    }
    ctx.globalAlpha = 1;
    const color = paints.side[side];
    // Spent segments: thinner and grey, so the lit count reads at a glance.
    ctx.lineWidth = ICON.rimWidth * 0.5;
    ctx.strokeStyle = paints.out;
    ctx.stroke(unlit);
    ctx.lineWidth = ICON.rimWidth;
    ctx.strokeStyle = color;
    ctx.stroke(lit);
    ctx.strokeStyle = paints.out;
    ctx.stroke(fled);
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke(ticks);
    ctx.lineWidth = 1;
    ctx.strokeStyle = paints.ring[side];
    ctx.stroke(rings);
    ctx.lineWidth = 2;
    ctx.strokeStyle = paints.dead;
    ctx.stroke(dead);
  }

  // ---------- labels ----------

  private updatePlay(): void {
    setPlayLabel(this.playBtn, this.playing, t(this.playing ? 'replay.pause' : 'replay.play'));
    this.playBtn.setAttribute('aria-pressed', String(this.playing));
    this.playBtn.disabled = this.world === null;
    this.updateApproach();
  }

  private updateTime(): void {
    const w = this.world;
    this.slider.value = String(this.time);
    this.slider.disabled = w === null;
    this.timeLabel.textContent = w ? `${clockText(this.time)} / ${clockText(w.duration)}` : '';
    this.updateEnd();
    this.updateApproach();
    this.updateEventButtons();
    if (w) {
      this.slider.setAttribute(
        'aria-valuetext',
        t('replay.valueText', { cur: clockText(this.time), total: clockText(w.duration) }),
      );
    }
  }

  private updateEventButtons(): void {
    if (!this.withEvents) return;
    const s = this.stops;
    setOff(this.prevBtn, !s || prevStop(s.stops, this.time) === null);
    setOff(this.nextBtn, !s || nextStop(s.stops, this.time) === null);
    setOff(this.contactBtn, !s || s.contact === null);
  }

  /**
   * How the loaded run ended, shown once playback reaches its last frame (#230); `null` hides it.
   * A function, so the text follows the language.
   */
  setEndText(text: (() => string) | null): void {
    this.endText = text;
    this.updateEnd();
  }

  /** Shown only while playing through the boosted approach, so a paused stage stays quiet. */
  private updateApproach(): void {
    const on = this.playing && inApproach(this.time, this.stops?.contact ?? null);
    const text = on ? t('free.replay.approach', { n: String(this.speed * APPROACH_BOOST) }) : '';
    if (this.approachBanner.textContent !== text) this.approachBanner.textContent = text;
    this.approachBanner.classList.toggle('is-empty', text === '');
  }

  private updateEnd(): void {
    const w = this.world;
    const text = w && this.endText && this.time >= w.duration ? this.endText() : '';
    if (this.endBanner.textContent !== text) this.endBanner.textContent = text;
    this.endBanner.classList.toggle('is-empty', text === '');
  }

  private updateNote(): void {
    const reduced = this.motionQuery.matches && this.world !== null;
    this.note.textContent = reduced ? t('free.replay.reducedNote') : '';
    this.note.classList.toggle('is-empty', !reduced);
  }

  private updateLodHint(): void {
    const w = this.world;
    // Only when some side really falls back to plain marks: a duel keeps its icons (#334).
    const counts = w ? [w.nA, w.n - w.nA] : [];
    const on =
      this.lod &&
      w !== null &&
      w.glyphs.some(
        (g, s) => g.glyph === 'dot' && !(this.iconImgs[s] && iconSide(counts[s] ?? 0, true)),
      );
    this.lodHint.textContent = on ? t('free.replay.lodNote') : '';
    this.lodHint.classList.toggle('is-empty', !on);
  }

  /** Legend: one row per side (its glyph and name), then states, then the buff ring. */
  private buildLegend(): void {
    const w = this.world;
    const theme = this.theme ?? readReplayTheme();
    const items: {
      label: string;
      paint: (ctx: CanvasRenderingContext2D) => void;
      /** A side row's species: its character icon follows the glyph (#172). */
      species?: FreeSpeciesId;
    }[] = [];
    const glyph = (
      ctx: CanvasRenderingContext2D,
      g: FreeSideGlyph,
      color: string,
      mode: 'fill' | 'stroke',
      side: 0 | 1 = 0,
    ): void => {
      const p = new Path2D();
      if (g.glyph === 'triangle') (side === 0 ? heavyTriangle : heavyBoxArrow)(p, 15, 9, 1, 0, 16);
      else sideDot(p, side, 15, 9, 4.2);
      if (mode === 'fill') {
        ctx.fillStyle = color;
        ctx.fill(p);
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.stroke(p);
      }
    };
    const sides = w ? ([0, 1] as const) : ([] as const);
    for (const s of sides) {
      const g = (w as FreeWorld).glyphs[s];
      const color = s === 0 ? theme.heavy : theme.pack;
      const species = this.sideSpecies?.[s];
      // The shape is named too (#329), so the sides are told apart without colour.
      const shape = t(s === 0 ? 'free.replay.shapeA' : 'free.replay.shapeB');
      items.push({
        label: `${this.sideNames[s]} · ${shape}`,
        paint: (ctx) => glyph(ctx, g, color, 'fill', s),
        ...(species ? { species } : {}),
      });
    }
    if (w && this.sideSpecies && (iconSide(w.nA, false) || iconSide(w.n - w.nA, false))) {
      // The icon rim (#323): four segments, three lit, in side A's colour.
      items.push({
        label: t('free.replay.rim'),
        paint: (ctx) => {
          for (const seg of rimSegments(3)) {
            ctx.strokeStyle = seg.lit ? theme.heavy : theme.out;
            ctx.lineWidth = seg.lit ? 2 : 1;
            ctx.beginPath();
            ctx.arc(15, 9, 6, seg.start, seg.end);
            ctx.stroke();
          }
        },
      });
    }
    if (w) {
      const g = w.glyphs[0];
      items.push(
        { label: t('state.recover'), paint: (ctx) => glyph(ctx, g, theme.heavy, 'stroke') },
        { label: t('state.routed'), paint: (ctx) => glyph(ctx, g, theme.out, 'fill') },
        {
          label: t('state.dead'),
          paint: (ctx) => {
            ctx.strokeStyle = theme.deadMark;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(11, 5);
            ctx.lineTo(19, 13);
            ctx.moveTo(11, 13);
            ctx.lineTo(19, 5);
            ctx.stroke();
          },
        },
      );
      if (w.buffSides[0] || w.buffSides[1]) {
        // In the colour of the (first) side that is ever buffed.
        const color = w.buffSides[0] ? theme.heavy : theme.pack;
        const herdRing = this.herdSides[w.buffSides[0] ? 0 : 1];
        items.push({
          label: t(herdRing ? 'free.replay.ringHerd' : 'free.replay.ring'),
          paint: (ctx) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(15, 9, 3.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = blend(color, theme.arena, RING_ALPHA);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(15, 9, 3.4 * RING_SCALE + RING_GAP, 0, Math.PI * 2);
            ctx.stroke();
          },
        });
      }
    }
    const dpr = Math.min(globalThis.devicePixelRatio || 1, DPR_CAP);
    this.legend.replaceChildren(
      ...items.map((it) => {
        const c = h('canvas', { class: 'legend-glyph', attrs: { 'aria-hidden': 'true' } });
        c.width = Math.round(30 * dpr);
        c.height = Math.round(18 * dpr);
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = theme.arena;
          ctx.fillRect(0, 0, 30, 18);
          it.paint(ctx);
        }
        return h(
          'li',
          {},
          c,
          it.species ? speciesIconEl(it.species, 18, 'legend-species-icon') : null,
          h('span', { text: it.label }),
        );
      }),
    );
  }
}
