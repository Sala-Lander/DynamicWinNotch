import type {FC} from 'react';
import {spring} from 'remotion';
import {RingGauge} from './RingGauge';
import {alpha, C} from '../theme';
import {SPRING, T} from '../timeline';

type Props = {
  frame: number;
  fps: number;
  accent: string;
};

const fpsColor = (value: number): string => {
  if (value < 30) return C.red;
  if (value < 55) return C.orange;
  return C.green;
};

export const GameBarContent: FC<Props> = ({frame, fps, accent}) => {
  const fpsValue = 144 + Math.round(Math.sin(frame * 0.21) * 2);
  const lowValue = 121 + Math.round(Math.sin(frame * 0.17 + 1.4) * 2);
  const frameTime = 6.9 + Math.sin(frame * 0.27 + 0.4) * 0.12;
  const cpu = 42 + Math.sin(frame * 0.11) * 3;
  const gpu = 87 + Math.sin(frame * 0.09 + 1) * 2.4;
  const ping = 18 + Math.round(Math.sin(frame * 0.23 + 2) * 2);
  const dotPulse = 0.5 + 0.5 * Math.sin((frame / 60) * 6);

  const chips: {
    label: string;
    value: string;
    color: string;
    ring?: {value: number; color: string};
  }[] = [
    {label: 'FPS', value: `${fpsValue}`, color: fpsColor(fpsValue)},
    {label: '1% LOW', value: `${lowValue}`, color: fpsColor(lowValue)},
    {label: 'FRAME TIME', value: `${frameTime.toFixed(1)} ms`, color: '#FFFFFF'},
    {
      label: 'CPU',
      value: `${Math.round(cpu)}%`,
      color: '#FFFFFF',
      ring: {value: cpu / 100, color: C.cyan},
    },
    {
      label: 'GPU',
      value: `${Math.round(gpu)}%`,
      color: '#FFFFFF',
      ring: {value: gpu / 100, color: C.orange},
    },
    {label: 'PING', value: `${ping} ms`, color: ping < 60 ? C.green : C.orange},
  ];

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        padding: '0 10px 0 14px',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 9,
          top: '50%',
          transform: 'translateY(-50%)',
          width: 5,
          height: 5,
          borderRadius: 3,
          background: accent,
          boxShadow: `0 0 7px ${alpha(accent, 0.7 + 0.3 * dotPulse)}`,
          opacity: 0.65 + 0.35 * dotPulse,
        }}
      />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          width: '100%',
        }}
      >
        {chips.map((chip, i) => {
          const p = spring({
            frame: Math.max(0, frame - (T.gameIn + 6 + i * 2)),
            fps,
            config: SPRING.snap,
          });
          return (
            <div
              key={chip.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 3,
                opacity: Math.min(1, p * 1.3),
                transform: `translateY(${(1 - Math.min(1, p)) * 3}px)`,
                whiteSpace: 'nowrap',
              }}
            >
              {chip.ring ? (
                <RingGauge
                  size={13}
                  stroke={2.2}
                  value={chip.ring.value}
                  color={chip.ring.color}
                  glow={false}
                  trackOpacity={0.18}
                />
              ) : null}
              <span
                style={{
                  fontSize: 8,
                  fontWeight: 600,
                  letterSpacing: 0.2,
                  color: alpha('#FFFFFF', 0.5),
                }}
              >
                {chip.label}
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  color:
                    chip.ring !== undefined ? '#FFFFFF' : chip.color,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {chip.value}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
