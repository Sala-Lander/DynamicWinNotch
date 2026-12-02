import type {FC} from 'react';
import {spring} from 'remotion';
import {RingGauge} from './RingGauge';
import {alpha, C} from '../theme';
import {SPRING, T} from '../timeline';
import {CONTENT_W} from '../layout';

type Props = {
  frame: number;
  fps: number;
  accent: string;
};

const GAUGES = [
  {label: 'CPU', target: 42, sub: '24 threads', color: C.cyan, base: 0},
  {label: 'GPU', target: 68, sub: 'RTX 4070', color: C.orange, base: 1},
  {
    label: 'Memory',
    target: 61,
    sub: '14.8 / 32 GB',
    color: C.purple,
    base: 2,
  },
  {
    label: 'Battery',
    target: 84,
    sub: '3h 12m left',
    color: C.green,
    base: 3,
  },
];

export const SystemPage: FC<Props> = ({frame, fps, accent}) => {
  const p = spring({
    frame: Math.max(0, frame - (T.toSystem + 6)),
    fps,
    config: SPRING.soft,
  });
  const fill = Math.min(1, p);
  const colW = CONTENT_W / 4;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          right: 18,
          top: 142,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 8,
          fontWeight: 700,
          letterSpacing: 1.2,
          color: alpha(accent, 0.9),
        }}
      >
        <div
          style={{
            width: 4,
            height: 4,
            borderRadius: 2,
            background: accent,
            opacity: 0.55 + 0.45 * Math.sin(frame / 14),
          }}
        />
        LIVE
      </div>

      {GAUGES.map((gauge, i) => {
        const wobble = Math.sin(frame * 0.09 + i * 1.7) * 1.1;
        const value = Math.max(0, gauge.target * fill + wobble * fill);
        const centerX = 18 + colW * (i + 0.5);
        return (
          <div key={gauge.label} style={{position: 'absolute', left: centerX - 24, top: 52}}>
            <RingGauge
              size={48}
              stroke={5}
              value={value / 100}
              color={gauge.color}
            >
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#FFFFFF',
                  fontVariantNumeric: 'tabular-nums',
                  lineHeight: 1,
                }}
              >
                {Math.round(value)}%
              </div>
            </RingGauge>
            <div
              style={{
                position: 'absolute',
                left: -28,
                top: 60,
                width: 104,
                textAlign: 'center',
                fontSize: 10.5,
                fontWeight: 600,
                color: alpha('#FFFFFF', 0.9),
              }}
            >
              {gauge.label}
            </div>
            <div
              style={{
                position: 'absolute',
                left: -28,
                top: 73,
                width: 104,
                textAlign: 'center',
                fontSize: 9,
                fontWeight: 400,
                color: alpha('#FFFFFF', 0.42),
                whiteSpace: 'nowrap',
              }}
            >
              {gauge.sub}
            </div>
          </div>
        );
      })}

      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 142,
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          fontSize: 11,
          fontWeight: 400,
          color: alpha('#FFFFFF', 0.55),
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span>
          ↓{' '}
          <span style={{color: alpha('#FFFFFF', 0.82), fontWeight: 500}}>
            42.8 MB/s
          </span>
        </span>
        <span>
          ↑{' '}
          <span style={{color: alpha('#FFFFFF', 0.82), fontWeight: 500}}>
            6.2 MB/s
          </span>
        </span>
      </div>
    </div>
  );
};
