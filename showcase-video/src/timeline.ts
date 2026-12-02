import {interpolate, spring} from 'remotion';

export const FPS = 60;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const DURATION = 30 * FPS;
export const SCALE = 2.3;
export const ISLAND_TOP = 28;

/** seconds -> frames */
export const at = (seconds: number): number => Math.round(seconds * FPS);

/**
 * Master timeline, in frames. Values mirror the real app's motion language:
 * the pill springs between 184x32, 300x44, 452x172 and the launcher / game-bar sizes.
 */
export const T = {
  islandIn: at(0.34),
  introTitle: at(0.95),
  introTitleOut: at(3.5),

  mediaOpen: at(4.05),
  mediaPeek: at(6.95),
  peekEnd: at(8.05),
  clipOpen: at(8.2),

  clipType: at(9.55),
  clipTypeEnd: at(9.98),
  clipClear: at(10.22),
  clipClearEnd: at(10.45),
  clipCopy: at(10.58),

  toShelf: at(11.15),
  shelfOver: at(11.78),
  shelfDrop: at(12.0),
  shelfLeave: at(12.5),

  toSystem: at(13.35),
  toTimer: at(14.75),

  launcherCollapse: at(16.05),
  launcherOpen: at(16.42),
  typeCalc: at(16.8),
  typeCalcEnd: at(17.75),
  eraseStart: at(18.7),
  eraseEnd: at(18.92),
  typeWin: at(18.98),
  typeWinEnd: at(19.55),
  enter: at(20.3),
  launcherClose: at(20.62),

  gameMorph: at(20.76),
  gameIn: at(21.0),
  gameOut: at(25.0),

  outroTitle: at(25.55),
  fadeOut: at(29.45),
} as const;

export const SCENES = {
  intro: {from: 0, duration: at(4)},
  media: {from: at(4), duration: at(5)},
  productivity: {from: at(9), duration: at(7)},
  launcher: {from: at(16), duration: at(5)},
  game: {from: at(21), duration: at(5.333)},
  outro: {from: at(25), duration: at(5)},
} as const;

export type SpringPreset = {
  mass?: number;
  damping?: number;
  stiffness?: number;
  overshootClamping?: boolean;
};

export const SPRING = {
  /** Pill width: firm, almost settled. */
  shellW: {mass: 1, damping: 20, stiffness: 180} as SpringPreset,
  /** Pill height: a touch bouncier, like the app's 0.66 damping ratio. */
  shellH: {mass: 1, damping: 16, stiffness: 190} as SpringPreset,
  /** Sliding tab highlight. */
  tab: {mass: 1, damping: 18, stiffness: 220} as SpringPreset,
  /** Small pops: tiles, icons, key presses. */
  pop: {mass: 0.85, damping: 12, stiffness: 240} as SpringPreset,
  /** Slow gentle entrances. */
  soft: {mass: 1, damping: 26, stiffness: 120} as SpringPreset,
  /** UI accents and labels. */
  snap: {mass: 0.9, damping: 15, stiffness: 210} as SpringPreset,
};

export type NumKey = {frame: number; value: number};

/**
 * A chain of springs. Every keyframe contributes its own delta on top of the
 * previous value, so re-targeting mid-flight stays continuous and bouncy.
 */
export const springSeries = ({
  frame,
  fps,
  keys,
  config,
}: {
  frame: number;
  fps: number;
  keys: NumKey[];
  config: SpringPreset;
}): number => {
  if (keys.length === 0) {
    return 0;
  }
  let value = keys[0].value;
  for (let i = 1; i < keys.length; i++) {
    const segment = spring({
      frame: Math.max(0, frame - keys[i].frame),
      fps,
      config,
    });
    value += (keys[i].value - keys[i - 1].value) * segment;
  }
  return value;
};

/** 0 -> 1 over [start, end], clamped. */
export const ramp = (frame: number, start: number, end: number): number =>
  interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

/** 0 -> 1 -> 1 -> 0 over four keyframes, clamped. */
export const windowMix = (
  frame: number,
  inStart: number,
  inEnd: number,
  outStart: number,
  outEnd: number,
): number =>
  interpolate(frame, [inStart, inEnd, outStart, outEnd], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const typewriter = (
  text: string,
  frame: number,
  start: number,
  end: number,
): string => {
  if (frame <= start) {
    return '';
  }
  if (frame >= end) {
    return text;
  }
  const progress = clamp01((frame - start) / Math.max(1, end - start));
  return text.slice(0, Math.round(progress * text.length));
};

export const caretVisible = (frame: number, period = 34): boolean =>
  Math.floor(frame / period) % 2 === 0;

export const fmtTime = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export const fmtClock = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};
