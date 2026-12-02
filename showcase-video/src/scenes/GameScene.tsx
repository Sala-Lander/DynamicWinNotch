import type {FC} from 'react';
import {useCurrentFrame} from 'remotion';
import {SceneCaption} from '../components/SceneCaption';
import {alpha, MONO_FONT} from '../theme';
import {ramp} from '../timeline';

export const GameBackdrop: FC<{accent: string}> = () => {
  const frame = useCurrentFrame();
  const opacity = ramp(frame, 0, 26) * (1 - ramp(frame, 238, 260));
  const t = frame / 60;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity,
        overflow: 'hidden',
        background:
          'linear-gradient(180deg, #05070D 0%, #071018 42%, #0A1414 62%, #04070A 100%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 430,
          width: 1800,
          height: 620,
          transform: 'translateX(-50%)',
          background:
            'radial-gradient(ellipse at center, rgba(48,209,88,0.16) 0%, rgba(48,209,88,0.04) 36%, rgba(48,209,88,0) 68%)',
          filter: 'blur(30px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 500,
          width: 1500,
          height: 340,
          transform: 'translateX(-50%)',
          background:
            'radial-gradient(ellipse at center, rgba(255,159,10,0.16) 0%, rgba(255,159,10,0.03) 42%, rgba(255,159,10,0) 70%)',
          filter: 'blur(34px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 240,
          width: 1100,
          height: 1.5,
          transform: 'translateX(-50%)',
          background:
            'linear-gradient(90deg, rgba(48,209,88,0) 0%, rgba(48,209,88,0.45) 50%, rgba(48,209,88,0) 100%)',
          boxShadow: '0 0 30px rgba(48,209,88,0.35)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: -260,
          width: 2600,
          height: 760,
          transform: 'translateX(-50%) perspective(620px) rotateX(66deg)',
          transformOrigin: '50% 0%',
          backgroundImage:
            'linear-gradient(rgba(120,255,190,0.20) 1px, transparent 1px), linear-gradient(90deg, rgba(120,255,190,0.16) 1px, transparent 1px)',
          backgroundSize: '110px 78px',
          backgroundPosition: `0px ${(t * 42) % 78}px`,
          WebkitMaskImage:
            'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.9) 42%, rgba(0,0,0,0) 100%)',
          maskImage:
            'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.9) 42%, rgba(0,0,0,0) 100%)',
        }}
      />

      {[0, 1, 2, 3].map((i) => {
        const y = 210 + i * 96 + Math.sin(t * 0.7 + i) * 16;
        const x = ((t * (150 + i * 34) + i * 420) % 2400) - 240;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: 190 + i * 40,
              height: 1.6,
              borderRadius: 1,
              background: `linear-gradient(90deg, ${alpha(
                i % 2 === 0 ? '#30D158' : '#5AC8FA',
                0,
              )} 0%, ${alpha(
                i % 2 === 0 ? '#30D158' : '#5AC8FA',
                0.5,
              )} 60%, ${alpha(i % 2 === 0 ? '#30D158' : '#5AC8FA', 0)} 100%)`,
              filter: 'blur(0.3px)',
            }}
          />
        );
      })}

      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 38%, rgba(0,0,0,0) 26%, rgba(0,0,0,0.62) 100%)',
        }}
        />
    </div>
  );
};

export const GameOverlay: FC<{accent: string}> = ({accent}) => {
  const frame = useCurrentFrame();
  const sideOpacity = ramp(frame, 30, 60) * (1 - ramp(frame, 210, 238));
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          right: 92,
          top: 540,
          transform: 'rotate(90deg)',
          transformOrigin: 'right top',
          fontFamily: MONO_FONT,
          fontSize: 10,
          letterSpacing: 3.2,
          color: alpha('#FFFFFF', 0.16),
          opacity: sideOpacity,
          whiteSpace: 'nowrap',
        }}
      >
        FULLSCREEN · CLICK-THROUGH · ZERO MOUSE CAPTURE
      </div>
      <SceneCaption index="04" title="GAME BAR" accent={accent} outAt={226} />
    </div>
  );
};
