import type {CSSProperties, FC, ReactNode} from 'react';
import {TabBar} from './TabBar';
import {CollapsedContent, VolumePeek} from './CollapsedContent';
import {MediaPage} from './MediaPage';
import {ClipboardPage} from './ClipboardPage';
import {ShelfPage} from './ShelfPage';
import {SystemPage} from './SystemPage';
import {TimerPage} from './TimerPage';
import {LauncherPanel} from './LauncherPanel';
import {GameBarContent} from './GameBar';
import {alpha, C} from '../theme';
import {ramp, SCALE, T} from '../timeline';
import {
  EXPANDED_H,
  EXPANDED_W,
  GAME_H,
  GAME_W,
  LAUNCHER_H,
  PEEK_H,
  PEEK_W,
} from '../layout';

type Props = {
  frame: number;
  fps: number;
  width: number;
  height: number;
  accent: string;
  tabPos: number;
  idle: number;
  peek: number;
  expanded: number;
  launcher: number;
  game: number;
  dragOver: number;
  idleVariant: 'media' | 'idle';
  introScale: number;
  introY: number;
  opacity: number;
};

const Layer: FC<{
  opacity: number;
  children: ReactNode;
  style?: CSSProperties;
}> = ({opacity, children, style}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      opacity,
      pointerEvents: 'none',
      ...style,
    }}
  >
    {children}
  </div>
);

/**
 * Content authored in a fixed design-space box, horizontally centered in the
 * shell. This keeps layouts stable while the shell springs open around them.
 */
const Stage: FC<{w: number; h: number; children: ReactNode}> = ({
  w,
  h,
  children,
}) => (
  <div
    style={{
      position: 'absolute',
      left: '50%',
      top: 0,
      width: w,
      height: h,
      transform: 'translateX(-50%)',
    }}
  >
    {children}
  </div>
);

const XFADE = 8;

/** Frame windows (global) during which each tab page is on screen. */
const PAGE_WINDOWS: Record<number, {from: number; to: number}> = {
  0: {from: T.mediaOpen + 6, to: T.clipOpen},
  1: {from: T.clipOpen, to: T.toShelf},
  5: {from: T.toShelf, to: T.toSystem},
  2: {from: T.toSystem, to: T.toTimer},
  3: {from: T.toTimer, to: 1e9},
};

const PageRouter: FC<{
  frame: number;
  fps: number;
  accent: string;
  tabPos: number;
  dragOver: number;
}> = ({frame, fps, accent, tabPos, dragOver}) => {
  const pages: {index: number; node: ReactNode}[] = [
    {index: 0, node: <MediaPage frame={frame} fps={fps} accent={accent} />},
    {
      index: 1,
      node: <ClipboardPage frame={frame} fps={fps} accent={accent} />,
    },
    {index: 2, node: <SystemPage frame={frame} fps={fps} accent={accent} />},
    {index: 3, node: <TimerPage frame={frame} fps={fps} accent={accent} />},
    {
      index: 5,
      node: (
        <ShelfPage
          frame={frame}
          fps={fps}
          accent={accent}
          dragOver={dragOver}
        />
      ),
    },
  ];

  return (
    <>
      {pages.map((page) => {
        // Page visibility is frame-driven so that sliding the tab highlight
        // across intermediate tabs never flashes their content.
        const visible = PAGE_WINDOWS[page.index];
        const op = visible
          ? ramp(frame, visible.from - XFADE, visible.from + XFADE) *
            (1 - ramp(frame, visible.to - XFADE, visible.to + XFADE))
          : 0;
        if (op < 0.002) {
          return null;
        }
        const distance = page.index - tabPos;
        const offset = Math.max(-2, Math.min(2, distance)) * 26;
        return (
          <div
            key={page.index}
            style={{
              position: 'absolute',
              inset: 0,
              opacity: op,
              transform: `translateX(${offset}px)`,
            }}
          >
            {page.node}
          </div>
        );
      })}
    </>
  );
};

const HeaderSlot: FC<{tabPos: number; accent: string}> = ({tabPos, accent}) => {
  const near = (i: number) => Math.max(0, 1 - Math.abs(tabPos - i));
  const clipboard = near(1);
  const timer = near(3);
  const shelf = near(5);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 18,
          top: 10,
          height: 24,
          display: 'flex',
          alignItems: 'center',
          fontSize: 11.5,
          fontWeight: 600,
          color: alpha('#FFFFFF', 0.5),
          opacity: clipboard,
        }}
      >
        Clear
      </div>
      <div
        style={{
          position: 'absolute',
          left: 18,
          top: 10,
          height: 24,
          display: 'flex',
          alignItems: 'center',
          fontSize: 11.5,
          fontWeight: 600,
          color: alpha(accent, 0.8),
          opacity: timer * 0.9,
        }}
      >
        Timer
      </div>
      <div
        style={{
          position: 'absolute',
          left: 18,
          top: 10,
          height: 24,
          display: 'flex',
          alignItems: 'center',
          fontSize: 11.5,
          fontWeight: 600,
          color: alpha('#FFFFFF', 0.5),
          opacity: shelf,
        }}
      >
        Clear
      </div>
    </>
  );
};

export const Island: FC<Props> = ({
  frame,
  fps,
  width,
  height,
  accent,
  tabPos,
  idle,
  peek,
  expanded,
  launcher,
  game,
  dragOver,
  idleVariant,
  introScale,
  introY,
  opacity,
}) => {
  const radius = Math.min(height / 2, 30);
  const shellLeft = (480 - width) / 2;
  const g = Math.max(0, Math.min(1, game));
  const bg = `rgba(${Math.round(13 - 5 * g)}, ${Math.round(
    13 - 4 * g,
  )}, ${Math.round(15 - 3 * g)}, ${1 - 0.2 * g})`;

  return (
    <div
      style={{
        position: 'absolute',
        top: 28,
        left: 0,
        width: 1920,
        height: 420,
        display: 'flex',
        justifyContent: 'center',
        transformOrigin: '50% 0%',
        transform: `translateY(${introY}px) scale(${introScale * SCALE})`,
        opacity,
        pointerEvents: 'none',
      }}
    >
      <div style={{position: 'relative', width: 480, height: 420}}>
        <div
          style={{
            position: 'absolute',
            left: 480 / 2 - 330,
            top: -40,
            width: 660,
            height: 250,
            borderRadius: 130,
            background: `radial-gradient(ellipse at center, ${alpha(
              accent,
              0.26 * (0.4 + 0.6 * expanded),
            )} 0%, ${alpha(accent, 0.05)} 46%, ${alpha(accent, 0)} 72%)`,
            filter: 'blur(26px)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: shellLeft,
            top: 0,
            width,
            height,
            borderRadius: radius,
            background: bg,
            border: `1px solid ${
              dragOver > 0.05
                ? alpha(accent, 0.18 + 0.5 * dragOver)
                : 'rgba(255,255,255,0.085)'
            }`,
            boxShadow: [
              '0 28px 70px rgba(0,0,0,0.6)',
              '0 8px 22px rgba(0,0,0,0.4)',
              'inset 0 1px 0 rgba(255,255,255,0.065)',
              dragOver > 0.05
                ? `0 0 34px ${alpha(accent, 0.35 * dragOver)}`
                : `0 0 26px ${alpha(accent, 0.08 * expanded)}`,
            ].join(', '),
            backdropFilter: g > 0.02 ? 'blur(26px) saturate(150%)' : undefined,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '12%',
              right: '12%',
              top: 0,
              height: 1,
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.17) 50%, rgba(255,255,255,0) 100%)',
            }}
          />

          <Layer opacity={idle}>
            <CollapsedContent
              frame={frame}
              fps={fps}
              accent={accent}
              variant={idleVariant}
            />
          </Layer>

          <Layer opacity={peek}>
            <Stage w={PEEK_W} h={PEEK_H}>
              <VolumePeek frame={frame} fps={fps} accent={accent} />
            </Stage>
          </Layer>

          <Layer opacity={expanded}>
            <Stage w={EXPANDED_W} h={EXPANDED_H}>
              <HeaderSlot tabPos={tabPos} accent={accent} />
              <TabBar tabPos={tabPos} accent={accent} />
              <PageRouter
                frame={frame}
                fps={fps}
                accent={accent}
                tabPos={tabPos}
                dragOver={dragOver}
              />
            </Stage>
          </Layer>

          <Layer opacity={launcher}>
            <Stage w={EXPANDED_W} h={LAUNCHER_H}>
              <LauncherPanel frame={frame} accent={accent} />
            </Stage>
          </Layer>

          <Layer opacity={game}>
            <Stage w={GAME_W} h={GAME_H}>
              <GameBarContent frame={frame} fps={fps} accent={C.game} />
            </Stage>
          </Layer>

          <div
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              width: 1,
              height: '100%',
              background:
                'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.05) 60%, rgba(255,255,255,0) 100%)',
            }}
          />
        </div>
      </div>
    </div>
  );
};
