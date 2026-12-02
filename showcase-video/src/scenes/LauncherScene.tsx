import type {FC} from 'react';
import {useCurrentFrame} from 'remotion';
import {SceneCaption} from '../components/SceneCaption';
import {Keycaps} from '../components/Keycaps';
import {alpha, MONO_FONT} from '../theme';
import {ramp} from '../timeline';

export const LauncherScene: FC<{accent: string}> = ({accent}) => {
  const frame = useCurrentFrame();
  const hotkeyOpacity = ramp(frame, 2, 10) * (1 - ramp(frame, 38, 50));
  const enterOpacity = ramp(frame, 238, 246) * (1 - ramp(frame, 284, 296));
  const hintOpacity = ramp(frame, 20, 40) * (1 - ramp(frame, 270, 292));

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div style={{position: 'absolute', inset: 0, opacity: hotkeyOpacity}}>
        <Keycaps frame={frame} variant="hotkey" />
      </div>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: enterOpacity,
        }}
      >
        <Keycaps frame={frame} variant="enter" />
      </div>

      <div
        style={{
          position: 'absolute',
          right: 96,
          bottom: 160,
          textAlign: 'right',
          opacity: hintOpacity,
        }}
      >
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 11,
            fontWeight: 400,
            letterSpacing: 2.6,
            color: alpha('#FFFFFF', 0.3),
          }}
        >
          TYPE. RUN. NEVER LEAVE THE KEYBOARD.
        </div>
        <div
          style={{
            marginTop: 8,
            fontSize: 13,
            fontWeight: 400,
            color: alpha('#FFFFFF', 0.22),
          }}
        >
          Calculator · apps · files · web · windows · emoji · commands
        </div>
      </div>

      <SceneCaption
        index="03"
        title="COMMAND LAUNCHER"
        accent={accent}
        outAt={282}
      />
    </div>
  );
};
