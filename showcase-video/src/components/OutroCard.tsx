import type {FC} from 'react';
import {Ban, Cog, Github, Layers, Scale} from 'lucide-react';
import {spring} from 'remotion';
import {alpha, DISPLAY_FONT, MONO_FONT} from '../theme';
import {ramp, SPRING, T} from '../timeline';

type Props = {
  frame: number;
  fps: number;
  accent: string;
};

const BADGES = [
  {label: 'Written in Rust', Icon: Cog},
  {label: 'Win32 + tiny-skia', Icon: Layers},
  {label: 'No Electron / No WebView', Icon: Ban},
  {label: 'MIT License', Icon: Scale},
];

export const OutroCard: FC<Props> = ({frame, fps, accent}) => {
  const enter = spring({
    frame: Math.max(0, frame - T.outroTitle),
    fps,
    config: SPRING.soft,
  });
  const out = ramp(frame, T.fadeOut, T.fadeOut + 26);
  const opacity = Math.min(1, enter * 1.4) * (1 - out);
  const rise = (delay: number) => {
    const p = spring({
      frame: Math.max(0, frame - T.outroTitle - delay),
      fps,
      config: SPRING.soft,
    });
    return (1 - Math.min(1, p)) * 26;
  };

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 392,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        opacity,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: -40,
          width: 760,
          height: 380,
          transform: 'translateX(-50%)',
          background: `radial-gradient(ellipse at center, ${alpha(accent, 0.16)} 0%, ${alpha(
            accent,
            0,
          )} 68%)`,
          filter: 'blur(18px)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          transform: `translateY(${rise(0)}px)`,
        }}
      >
        <div
          style={{
            width: 32,
            height: 1.5,
            borderRadius: 1,
            background: accent,
            boxShadow: `0 0 10px ${alpha(accent, 0.6)}`,
          }}
        />
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 12,
            fontWeight: 500,
            letterSpacing: 5,
            color: alpha('#FFFFFF', 0.5),
          }}
        >
          OPEN SOURCE · MIT LICENSE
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
          marginTop: 20,
          fontFamily: DISPLAY_FONT,
          fontSize: 108,
          fontWeight: 800,
          letterSpacing: -5,
          lineHeight: 0.98,
          color: '#FFFFFF',
          transform: `translateY(${rise(4)}px)`,
        }}
      >
        Notch Island
      </div>
      <div
        style={{
          marginTop: 10,
          fontFamily: DISPLAY_FONT,
          fontSize: 34,
          fontWeight: 500,
          letterSpacing: -0.6,
          color: alpha('#FFFFFF', 0.66),
          transform: `translateY(${rise(8)}px)`,
        }}
      >
        A Dynamic Island for Windows.
      </div>

      <div
        style={{
          marginTop: 38,
          display: 'flex',
          gap: 12,
          transform: `translateY(${rise(12)}px)`,
        }}
      >
        {BADGES.map(({label, Icon}) => (
          <div
            key={label}
            style={{
              height: 54,
              padding: '0 22px',
              borderRadius: 27,
              background: alpha('#FFFFFF', 0.045),
              border: `1px solid ${alpha('#FFFFFF', 0.09)}`,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              backdropFilter: 'blur(12px)',
            }}
          >
            <Icon size={17} color={accent} strokeWidth={2} />
            <span
              style={{
                fontSize: 18,
                fontWeight: 500,
                color: alpha('#FFFFFF', 0.85),
                whiteSpace: 'nowrap',
              }}
            >
              {label}
            </span>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: 26,
          height: 58,
          padding: '0 26px',
          borderRadius: 29,
          background: 'rgba(13,13,15,0.72)',
          border: `1px solid ${alpha(accent, 0.28)}`,
          boxShadow: `0 0 40px ${alpha(accent, 0.12)}`,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          transform: `translateY(${rise(16)}px)`,
        }}
      >
        <Github size={20} color="#FFFFFF" strokeWidth={1.8} />
        <span
          style={{
            fontFamily: MONO_FONT,
            fontSize: 18,
            fontWeight: 400,
            letterSpacing: 0.2,
            color: alpha('#FFFFFF', 0.86),
          }}
        >
          github.com/Sala-Lander/DynamicWinNotch
        </span>
      </div>

      <div
        style={{
          marginTop: 20,
          fontFamily: MONO_FONT,
          fontSize: 12,
          fontWeight: 400,
          letterSpacing: 2.4,
          color: alpha('#FFFFFF', 0.28),
          transform: `translateY(${rise(20)}px)`,
        }}
      >
        ONE EXECUTABLE · NO RUNTIME · NO TELEMETRY
      </div>
    </div>
  );
};
