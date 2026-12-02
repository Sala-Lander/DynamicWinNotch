import type {FC} from 'react';
import {useCurrentFrame} from 'remotion';
import {SceneCaption} from '../components/SceneCaption';
import {alpha} from '../theme';
import {ramp} from '../timeline';

export const MediaScene: FC<{accent: string}> = ({accent}) => {
  const frame = useCurrentFrame();
  const inMix = ramp(frame, 0, 40);
  const outMix = 1 - ramp(frame, 262, 296);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: -140,
          width: 1420,
          height: 720,
          transform: 'translateX(-50%)',
          borderRadius: '50%',
          background: `radial-gradient(ellipse at center, ${alpha(
            accent,
            0.10,
          )} 0%, ${alpha(accent, 0.03)} 42%, ${alpha(accent, 0)} 70%)`,
          filter: 'blur(30px)',
          opacity: inMix * outMix,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 92,
          top: 520,
          transform: 'rotate(90deg)',
          transformOrigin: 'right top',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 10,
          fontWeight: 400,
          letterSpacing: 3.2,
          color: alpha('#FFFFFF', 0.16),
          opacity: inMix * outMix,
          whiteSpace: 'nowrap',
        }}
      >
        GLOBAL SYSTEM MEDIA TRANSPORT CONTROLS · ANY APP
      </div>
      <SceneCaption index="01" title="MEDIA & PEEKS" accent={accent} outAt={238} />
    </div>
  );
};
