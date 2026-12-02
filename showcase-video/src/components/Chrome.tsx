import type {FC} from 'react';
import {interpolate, useVideoConfig} from 'remotion';
import {alpha} from '../theme';
import {DURATION, SPRING, springSeries} from '../timeline';

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 220 220' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.86' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.7'/%3E%3C/svg%3E\")";

export const Vignette: FC<{dim: number}> = ({dim}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      background: [
        `radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 34%, rgba(0,0,0,${0.30 + dim * 0.25}) 100%)`,
        `linear-gradient(180deg, rgba(0,0,0,${0.28 + dim * 0.2}) 0%, rgba(0,0,0,0) 30%)`,
        `rgba(3,5,9,${dim})`,
      ].join(', '),
      pointerEvents: 'none',
    }}
  />
);

export const Grain: FC = () => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      backgroundImage: NOISE,
      backgroundSize: '220px 220px',
      opacity: 0.032,
      mixBlendMode: 'overlay',
      pointerEvents: 'none',
    }}
  />
);

export const ActProgress: FC<{frame: number; accent: string}> = ({
  frame,
  accent,
}) => {
  const {fps} = useVideoConfig();
  const pos = springSeries({
    frame,
    fps,
    keys: [
      {frame: 0, value: 0},
      {frame: 240, value: 1},
      {frame: 540, value: 2},
      {frame: 960, value: 3},
      {frame: 1260, value: 4},
      {frame: 1500, value: 5},
    ],
    config: SPRING.snap,
  });
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 82,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: 7,
      }}
    >
      {Array.from({length: 6}).map((_, i) => {
        const active = Math.max(0, 1 - Math.abs(pos - i));
        return (
          <div
            key={i}
            style={{
              width: 18 + 44 * active,
              height: 2.5,
              borderRadius: 2,
              background:
                active > 0.05
                  ? alpha(accent, 0.35 + 0.6 * active)
                  : alpha('#FFFFFF', 0.14),
              boxShadow:
                active > 0.3
                  ? `0 0 8px ${alpha(accent, 0.35 * active)}`
                  : undefined,
            }}
          />
        );
      })}
    </div>
  );
};

export const Bookends: FC<{frame: number}> = ({frame}) => {
  const open = interpolate(frame, [0, 14], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const close = interpolate(frame, [DURATION - 22, DURATION], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: '#05070C',
        opacity: Math.max(open, close),
        pointerEvents: 'none',
      }}
    />
  );
};
