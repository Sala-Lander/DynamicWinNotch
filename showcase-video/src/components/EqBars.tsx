import type {FC} from 'react';
import {FPS} from '../timeline';

type Props = {
  frame: number;
  color: string;
  bars?: number;
  barWidth?: number;
  gap?: number;
  height?: number;
  playing?: boolean;
  opacity?: number;
  period?: number;
};

export const EqBars: FC<Props> = ({
  frame,
  color,
  bars = 4,
  barWidth = 2.6,
  gap = 2.2,
  height = 14,
  playing = true,
  opacity = 1,
  period = FPS,
}) => {
  const rest = [0.25, 0.5, 0.35, 0.2];
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        gap,
        height,
        opacity,
      }}
    >
      {Array.from({length: bars}).map((_, i) => {
        const t = frame / period;
        const wave = 0.5 + 0.5 * Math.sin(t * (5 + 1.7 * i) + i * 1.9);
        const f = playing ? wave : rest[i % rest.length];
        const h = (0.22 + 0.78 * f) * height;
        return (
          <div
            key={i}
            style={{
              width: barWidth,
              height: Math.max(barWidth, h),
              borderRadius: barWidth * 0.5,
              background: color,
              opacity: playing ? 1 : 0.55,
            }}
          />
        );
      })}
    </div>
  );
};
