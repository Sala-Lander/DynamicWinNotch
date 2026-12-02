import type {FC} from 'react';
import {Pause} from 'lucide-react';
import {RingGauge} from './RingGauge';
import {alpha} from '../theme';
import {fmtClock, T} from '../timeline';

type Props = {
  frame: number;
  fps: number;
  accent: string;
};

export const TimerPage: FC<Props> = ({frame, fps, accent}) => {
  const remaining = Math.max(
    1,
    300 - Math.floor(Math.max(0, frame - T.toTimer) / fps),
  );
  const frac = remaining / 300;
  const pulse = 0.5 + 0.5 * Math.sin((frame / 60) * 4.2);
  const presets = [1, 5, 10, 25, 45];
  const activePreset = 1;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: 21,
          top: 49,
          width: 106,
          height: 106,
          borderRadius: 53,
          border: `1px solid ${alpha(accent, 0.12 + 0.16 * pulse)}`,
          boxShadow: `0 0 24px ${alpha(accent, 0.10 + 0.12 * pulse)}`,
        }}
      />
      <div style={{position: 'absolute', left: 26, top: 54}}>
        <RingGauge size={96} stroke={7} value={frac} color={accent}>
          <div
            style={{
              fontSize: 21,
              fontWeight: 600,
              color: '#FFFFFF',
              letterSpacing: -0.5,
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1,
            }}
          >
            {fmtClock(remaining)}
          </div>
          <div
            style={{
              marginTop: 4,
              fontSize: 10.5,
              fontWeight: 400,
              color: alpha('#FFFFFF', 0.5),
            }}
          >
            Running
          </div>
        </RingGauge>
      </div>

      {presets.map((minutes, i) => {
        const on = i === activePreset;
        return (
          <div
            key={minutes}
            style={{
              position: 'absolute',
              left: 146 + i * 58,
              top: 54,
              width: 52,
              height: 26,
              borderRadius: 13,
              background: on ? alpha(accent, 0.24) : alpha('#FFFFFF', 0.07),
              boxShadow: on
                ? `inset 0 0 0 1px ${alpha(accent, 0.55)}`
                : 'inset 0 0 0 1px rgba(255,255,255,0.05)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 11.5,
              fontWeight: 600,
              color: on ? accent : alpha('#FFFFFF', 0.7),
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {minutes}
          </div>
        );
      })}

      <div
        style={{
          position: 'absolute',
          left: 146,
          top: 98,
          width: 34,
          height: 32,
          borderRadius: 16,
          background: alpha('#FFFFFF', 0.09),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12.5,
          fontWeight: 600,
          color: alpha('#FFFFFF', 0.88),
        }}
      >
        −1
      </div>
      <div
        style={{
          position: 'absolute',
          left: 188,
          top: 98,
          width: 104,
          height: 32,
          borderRadius: 16,
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          fontSize: 12.5,
          fontWeight: 600,
          color: '#0B0B0D',
          boxShadow: '0 4px 14px rgba(0,0,0,0.32)',
        }}
      >
        <Pause size={11} color="#0B0B0D" fill="#0B0B0D" strokeWidth={0} />
        Pause
      </div>
      <div
        style={{
          position: 'absolute',
          left: 300,
          top: 98,
          width: 34,
          height: 32,
          borderRadius: 16,
          background: alpha('#FFFFFF', 0.09),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12.5,
          fontWeight: 600,
          color: alpha('#FFFFFF', 0.88),
        }}
      >
        +1
      </div>
      <div
        style={{
          position: 'absolute',
          left: 342,
          top: 98,
          width: 62,
          height: 32,
          borderRadius: 16,
          background: alpha('#FFFFFF', 0.09),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12,
          fontWeight: 600,
          color: alpha('#FFFFFF', 0.88),
        }}
      >
        Reset
      </div>
    </div>
  );
};
