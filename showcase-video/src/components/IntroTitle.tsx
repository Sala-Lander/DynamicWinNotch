import type {FC} from 'react';
import {spring} from 'remotion';
import {alpha, DISPLAY_FONT, MONO_FONT} from '../theme';
import {SPRING, T, ramp} from '../timeline';

type Props = {
  frame: number;
  fps: number;
  accent: string;
};

export const IntroTitle: FC<Props> = ({frame, fps, accent}) => {
  const e = spring({
    frame: Math.max(0, frame - T.introTitle),
    fps,
    config: SPRING.soft,
  });
  const t = spring({
    frame: Math.max(0, frame - T.introTitle - 5),
    fps,
    config: SPRING.soft,
  });
  const s = spring({
    frame: Math.max(0, frame - T.introTitle - 11),
    fps,
    config: SPRING.soft,
  });
  const out = ramp(frame, T.introTitleOut, T.introTitleOut + 18);
  const opacity = Math.min(1, e * 1.4) * (1 - out);

  const rise = (p: number) => (1 - Math.min(1, p)) * 28 - out * 18;

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 505,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        opacity,
        filter: out > 0.01 ? `blur(${out * 5}px)` : undefined,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          transform: `translateY(${rise(e)}px)`,
          opacity: Math.min(1, e * 1.6),
        }}
      >
        <div
          style={{
            width: 34,
            height: 1.5,
            borderRadius: 1,
            background: accent,
            boxShadow: `0 0 10px ${alpha(accent, 0.6)}`,
          }}
        />
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 13,
            fontWeight: 500,
            letterSpacing: 5,
            color: alpha('#FFFFFF', 0.55),
          }}
        >
          DYNAMIC ISLAND FOR WINDOWS 11
        </div>
        <div
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            background: accent,
            boxShadow: `0 0 8px ${alpha(accent, 0.7)}`,
          }}
        />
      </div>

      <div
        style={{
          marginTop: 18,
          fontFamily: DISPLAY_FONT,
          fontSize: 148,
          fontWeight: 800,
          letterSpacing: -7,
          lineHeight: 0.94,
          color: '#FFFFFF',
          textShadow: '0 18px 60px rgba(0,0,0,0.35)',
          transform: `translateY(${rise(t)}px)`,
          opacity: Math.min(1, t * 1.5),
        }}
      >
        Notch Island
      </div>

      <div
        style={{
          marginTop: 12,
          fontFamily: DISPLAY_FONT,
          fontSize: 42,
          fontWeight: 500,
          letterSpacing: -0.8,
          color: alpha('#FFFFFF', 0.78),
          transform: `translateY(${rise(s)}px)`,
          opacity: Math.min(1, s * 1.5),
        }}
      >
        — A Dynamic Island for Windows
      </div>

      <div
        style={{
          marginTop: 34,
          display: 'flex',
          alignItems: 'center',
          gap: 13,
          transform: `translateY(${rise(s)}px)`,
          opacity: Math.min(1, s * 1.5),
        }}
      >
        {['Native Rust', 'Zero Idle Cost', 'Single Executable'].map((item, i) => (
          <div key={item} style={{display: 'flex', alignItems: 'center', gap: 13}}>
            {i > 0 ? (
              <span
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 14,
                  color: alpha(accent, 0.95),
                  textShadow: `0 0 10px ${alpha(accent, 0.5)}`,
                }}
              >
                •
              </span>
            ) : null}
            <div
              style={{
                fontFamily: MONO_FONT,
                fontSize: 15,
                fontWeight: 400,
                letterSpacing: 2.2,
                color: alpha('#FFFFFF', 0.5),
                whiteSpace: 'nowrap',
              }}
            >
              {item}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
