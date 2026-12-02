import type {FC, ReactNode} from 'react';
import {alpha} from '../theme';

type Props = {
  size: number;
  stroke: number;
  value: number;
  color: string;
  glow?: boolean;
  children?: ReactNode;
  trackOpacity?: number;
};

export const RingGauge: FC<Props> = ({
  size,
  stroke,
  value,
  color,
  glow = true,
  children,
  trackOpacity = 0.14,
}) => {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, value));
  return (
    <div style={{position: 'relative', width: size, height: size}}>
      <svg
        width={size}
        height={size}
        style={{position: 'absolute', inset: 0, transform: 'rotate(-90deg)'}}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`rgba(255,255,255,${trackOpacity})`}
          strokeWidth={stroke}
        />
        {f > 0.002 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - Math.min(0.9999, f))}
            style={
              glow
                ? {filter: `drop-shadow(0 0 3px ${alpha(color, 0.65)})`}
                : undefined
            }
          />
        ) : null}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
};
