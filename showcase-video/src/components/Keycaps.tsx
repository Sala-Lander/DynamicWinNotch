import type {FC} from 'react';
import {alpha, MONO_FONT} from '../theme';
import {clamp01} from '../timeline';

type Props = {
  frame: number;
  variant: 'hotkey' | 'enter';
};

const pulse = (frame: number, start: number): number =>
  Math.sin(clamp01((frame - start) / 14) * Math.PI);

const Key: FC<{
  children: string;
  frame: number;
  pressAt: number;
  accent: string;
  wide?: boolean;
}> = ({children, frame, pressAt, accent, wide}) => {
  const p = pulse(frame, pressAt);
  return (
    <div
      style={{
        minWidth: wide ? 132 : 74,
        height: 58,
        padding: wide ? '0 30px' : '0 20px',
        borderRadius: 14,
        background:
          'linear-gradient(180deg, rgba(54,58,72,0.92) 0%, rgba(19,21,29,0.96) 100%)',
        border: `1px solid ${alpha('#FFFFFF', 0.15 + 0.4 * p)}`,
        boxShadow: `inset 0 1px 0 ${alpha('#FFFFFF', 0.14)}, 0 14px 30px rgba(0,0,0,0.45), 0 0 ${
          30 * p
        }px ${alpha(accent, 0.35 * p)}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: MONO_FONT,
        fontSize: 19,
        fontWeight: 500,
        color: alpha('#FFFFFF', 0.92),
        transform: `scale(${1 - 0.07 * p}) translateY(${2 * p}px)`,
        transformOrigin: '50% 80%',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </div>
  );
};

const Plus: FC = () => (
  <div
    style={{
      fontFamily: MONO_FONT,
      fontSize: 18,
      color: alpha('#FFFFFF', 0.28),
      margin: '0 8px',
    }}
  >
    +
  </div>
);

export const Keycaps: FC<Props> = ({frame, variant}) => {
  const hotkey = variant === 'hotkey';
  const enter = variant === 'enter';
  const accent = hotkey ? '#BF5AF2' : '#5AC8FA';

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 160,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <div
        style={{
          fontFamily: MONO_FONT,
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: 4,
          color: alpha('#FFFFFF', 0.38),
        }}
      >
        {hotkey ? 'OPEN THE LAUNCHER' : 'RUN RESULT'}
      </div>
      <div style={{display: 'flex', alignItems: 'center'}}>
        {hotkey ? (
          <>
            <Key frame={frame} pressAt={10} accent={accent}>
              Ctrl
            </Key>
            <Plus />
            <Key frame={frame} pressAt={16} accent={accent}>
              Alt
            </Key>
            <Plus />
            <Key frame={frame} pressAt={22} accent={accent} wide>
              Space
            </Key>
          </>
        ) : (
          <Key frame={frame} pressAt={enter ? 256 : 999} accent={accent} wide>
            ↵ Enter
          </Key>
        )}
      </div>
    </div>
  );
};
