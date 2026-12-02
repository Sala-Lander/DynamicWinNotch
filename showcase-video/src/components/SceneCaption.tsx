import type {FC} from 'react';
import {useCurrentFrame} from 'remotion';
import {alpha, MONO_FONT} from '../theme';
import {ramp} from '../timeline';

type Props = {
  index: string;
  title: string;
  accent: string;
  outAt: number;
};

export const SceneCaption: FC<Props> = ({index, title, accent, outAt}) => {
  const frame = useCurrentFrame();
  const enter = ramp(frame, 12, 34);
  const out = ramp(frame, outAt, outAt + 18);
  const opacity = enter * (1 - out);
  return (
    <div
      style={{
        position: 'absolute',
        left: 96,
        bottom: 102,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        opacity,
        transform: `translateX(${(1 - enter) * -14}px)`,
      }}
    >
      <div
        style={{
          width: 30,
          height: 1.5,
          borderRadius: 1,
          background: alpha(accent, 0.9),
          boxShadow: `0 0 8px ${alpha(accent, 0.55)}`,
        }}
      />
      <span
        style={{
          fontFamily: MONO_FONT,
          fontSize: 12,
          fontWeight: 500,
          letterSpacing: 2,
          color: alpha(accent, 0.95),
        }}
      >
        {index}
      </span>
      <span
        style={{
          fontFamily: MONO_FONT,
          fontSize: 12,
          fontWeight: 400,
          letterSpacing: 3.4,
          color: alpha('#FFFFFF', 0.44),
        }}
      >
        {title}
      </span>
    </div>
  );
};
