import {useEffect, useState} from 'react';
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  interpolateColors,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {Desktop} from './components/Desktop';
import {Island} from './components/Island';
import {ActProgress, Bookends, Grain, Vignette} from './components/Chrome';
import {IntroScene} from './scenes/IntroScene';
import {MediaScene} from './scenes/MediaScene';
import {ProductivityScene} from './scenes/ProductivityScene';
import {LauncherScene} from './scenes/LauncherScene';
import {GameBackdrop, GameOverlay} from './scenes/GameScene';
import {OutroScene} from './scenes/OutroScene';
import {
  clamp01,
  ramp,
  SCENES,
  SPRING,
  springSeries,
  T,
} from './timeline';
import {C, UI_FONT} from './theme';

const SIZE_W = [
  {frame: 0, value: 184},
  {frame: T.mediaOpen, value: 452},
  {frame: T.mediaPeek, value: 300},
  {frame: T.clipOpen, value: 452},
  {frame: T.launcherCollapse, value: 184},
  {frame: T.launcherOpen, value: 452},
  {frame: T.gameMorph, value: 404},
  {frame: T.gameOut, value: 184},
];

const SIZE_H = [
  {frame: 0, value: 32},
  {frame: T.mediaOpen, value: 172},
  {frame: T.mediaPeek, value: 44},
  {frame: T.clipOpen, value: 172},
  {frame: T.launcherCollapse, value: 32},
  {frame: T.launcherOpen, value: 252},
  {frame: T.gameMorph, value: 22},
  {frame: T.gameOut, value: 32},
];

const TAB_KEYS = [
  {frame: 0, value: 0},
  {frame: T.clipOpen, value: 1},
  {frame: T.toShelf, value: 5},
  {frame: T.toSystem, value: 2},
  {frame: T.toTimer, value: 3},
];

const ACCENT_STOPS = [
  0,
  T.mediaOpen,
  T.clipOpen,
  T.toShelf,
  T.toSystem,
  T.toTimer,
  T.launcherOpen,
  T.gameIn,
  T.gameOut + 30,
];

const ACCENT_COLORS = [
  C.cyan,
  C.cyan,
  C.clipboard,
  C.shelf,
  C.cyan,
  C.timer,
  C.launcher,
  C.game,
  C.cyan,
];

const useFonts = (): void => {
  const [handle] = useState(() => delayRender('Loading Notch Island fonts'));
  useEffect(() => {
    const faces = [
      '400 16px Inter',
      '500 16px Inter',
      '600 16px Inter',
      '700 16px Inter',
      '800 16px Inter',
      '400 16px "JetBrains Mono"',
      '500 16px "JetBrains Mono"',
    ];
    Promise.all(faces.map((face) => document.fonts.load(face)))
      .then(() => document.fonts.ready)
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);
};

export const Showcase = () => {
  useFonts();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const accent = interpolateColors(
    Math.min(frame, ACCENT_STOPS[ACCENT_STOPS.length - 1]),
    ACCENT_STOPS,
    ACCENT_COLORS,
  );

  const width = Math.max(
    80,
    springSeries({frame, fps, keys: SIZE_W, config: SPRING.shellW}),
  );
  const height = Math.max(
    16,
    springSeries({frame, fps, keys: SIZE_H, config: SPRING.shellH}),
  );
  const tabPos = Math.max(
    0,
    springSeries({frame, fps, keys: TAB_KEYS, config: SPRING.tab}),
  );

  const appear = spring({
    frame: Math.max(0, frame - T.islandIn),
    fps,
    config: SPRING.pop,
  });
  const introScale = 0.46 + 0.54 * Math.min(1.02, appear);
  const introY = (1 - Math.min(1, appear)) * -26;
  const islandOpacity = ramp(frame, T.islandIn, T.islandIn + 12);

  const peek =
    ramp(frame, T.mediaPeek, T.mediaPeek + 10) *
    (1 - ramp(frame, T.peekEnd, T.clipOpen));

  const mediaWindow =
    ramp(frame, T.mediaOpen + 8, T.mediaOpen + 34) *
    (1 - ramp(frame, T.mediaPeek, T.mediaPeek + 12)) *
    (1 - ramp(frame, T.launcherCollapse, T.launcherCollapse + 10));

  const productivityWindow =
    ramp(frame, T.clipOpen + 2, T.clipOpen + 24) *
    (1 - ramp(frame, T.launcherCollapse, T.launcherCollapse + 10));

  const expanded = Math.max(mediaWindow, productivityWindow) * (1 - peek);

  const launcher =
    ramp(frame, T.launcherOpen + 6, T.launcherOpen + 28) *
    (1 - ramp(frame, T.launcherClose, T.launcherClose + 14));

  const game =
    ramp(frame, T.gameIn + 2, T.gameIn + 24) *
    (1 - ramp(frame, T.gameOut - 2, T.gameOut + 10));

  const idleIntro =
    ramp(frame, T.islandIn + 4, T.islandIn + 22) *
    (1 - ramp(frame, T.mediaOpen, T.mediaOpen + 24));
  const idleGap =
    ramp(frame, T.launcherCollapse + 2, T.launcherCollapse + 12) *
    (1 - ramp(frame, T.launcherOpen, T.launcherOpen + 12));
  const idleOutro = ramp(frame, T.gameOut + 2, T.gameOut + 24);
  const idle = clamp01(Math.max(idleIntro, idleGap, idleOutro));

  const dragOver =
    ramp(frame, T.shelfOver, T.shelfOver + 8) *
    (1 - ramp(frame, T.shelfDrop, T.shelfDrop + 4));

  const dim = Math.min(
    0.62,
    0.05 + 0.17 * expanded + 0.1 * launcher + 0.22 * game,
  );

  return (
    <AbsoluteFill
      style={{
        background: C.bg,
        fontFamily: UI_FONT,
        overflow: 'hidden',
      }}
    >
      <Desktop frame={frame} accent={accent} />

      <Sequence
        from={SCENES.media.from}
        durationInFrames={SCENES.media.duration}
        layout="none"
      >
        <MediaScene accent={accent} />
      </Sequence>

      <Sequence
        from={SCENES.game.from}
        durationInFrames={SCENES.game.duration}
        layout="none"
      >
        <GameBackdrop accent={C.game} />
      </Sequence>

      <Vignette dim={dim} />

      <Island
        frame={frame}
        fps={fps}
        width={width}
        height={height}
        accent={accent}
        tabPos={tabPos}
        idle={idle}
        peek={peek}
        expanded={expanded}
        launcher={launcher}
        game={game}
        dragOver={dragOver}
        idleVariant={frame < T.gameOut ? 'media' : 'idle'}
        introScale={introScale}
        introY={introY}
        opacity={islandOpacity}
      />

      <Sequence
        from={SCENES.intro.from}
        durationInFrames={SCENES.intro.duration}
        layout="none"
      >
        <IntroScene accent={accent} />
      </Sequence>

      <Sequence
        from={SCENES.productivity.from}
        durationInFrames={SCENES.productivity.duration}
        layout="none"
      >
        <ProductivityScene accent={accent} />
      </Sequence>

      <Sequence
        from={SCENES.launcher.from}
        durationInFrames={SCENES.launcher.duration}
        layout="none"
      >
        <LauncherScene accent={accent} />
      </Sequence>

      <Sequence
        from={SCENES.game.from}
        durationInFrames={SCENES.game.duration}
        layout="none"
      >
        <GameOverlay accent={C.game} />
      </Sequence>

      <Sequence
        from={SCENES.outro.from}
        durationInFrames={SCENES.outro.duration}
        layout="none"
      >
        <OutroScene accent={accent} />
      </Sequence>

      <Grain />
      <ActProgress frame={frame} accent={accent} />
      <Bookends frame={frame} />
    </AbsoluteFill>
  );
};
