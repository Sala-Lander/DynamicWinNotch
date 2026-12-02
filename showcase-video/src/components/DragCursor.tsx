import type {FC} from 'react';
import {interpolate, Easing} from 'remotion';
import {alpha, C} from '../theme';
import {ramp} from '../timeline';

type Props = {
  frame: number;
};

const CURSOR =
  'M2 1 L2 27 L8.7 21 L13.2 32 L18.4 29.7 L13.8 19.4 L22.6 19.4 Z';

export const DragCursor: FC<Props> = ({frame}) => {
  const move = interpolate(frame, [126, 178], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const arc = Math.sin(move * Math.PI) * 38;
  const dropping = frame >= 180;
  const after = Math.max(0, frame - 180);

  const x = 1500 + (960 - 1500) * move + (dropping ? after * 4.5 : 0);
  const y = 800 + (338 - 800) * move - arc + (dropping ? after * 3.8 : 0);

  const visible =
    ramp(frame, 118, 128) * (1 - ramp(frame, 202, 214));
  const ghost = 1 - ramp(frame, 177, 183);
  const press = dropping ? 1 - ramp(frame, 180, 190) : 0;
  const ripple = ramp(frame, 179, 181) * (1 - ramp(frame, 184, 200));

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: visible,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: x + 16,
          top: y + 6,
          opacity: ghost,
          transform: `scale(${0.98 + press * 0.02})`,
          transformOrigin: '0 0',
        }}
      >
        <FileCard
          x={26}
          y={26}
          rotate={7}
          label="PNG"
          name="island-mockup.png"
          color={C.img}
          dim
        />
        <FileCard
          x={14}
          y={14}
          rotate={3}
          label="ZIP"
          name="wallpapers.zip"
          color={C.zip}
          dim
        />
        <FileCard
          x={0}
          y={0}
          rotate={0}
          label="PDF"
          name="Q4-designs.pdf"
          color={C.pdf}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 960 - 60,
          top: 338 - 60,
          width: 120,
          height: 120,
          opacity: ripple * 0.55,
          borderRadius: 60,
          border: `2px solid ${alpha(C.shelf, 0.9)}`,
          transform: `scale(${0.5 + (1 - ripple) * 1.2})`,
          boxShadow: `0 0 30px ${alpha(C.shelf, 0.4)}`,
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: x - 3,
          top: y - 3,
          width: 30,
          height: 38,
          filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.5))',
        }}
      >
        <svg width="30" height="38" viewBox="0 0 26 34" fill="none">
          <path
            d={CURSOR}
            fill="#FFFFFF"
            stroke="#0A0A0C"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div
        style={{
          position: 'absolute',
          left: x + 2,
          top: y + 34,
          width: 7,
          height: 7,
          borderRadius: 4,
          background: C.shelf,
          opacity: 0.6 + 0.4 * Math.sin(frame / 6),
          boxShadow: `0 0 10px ${alpha(C.shelf, 0.8)}`,
          display: dropping ? 'none' : 'block',
        }}
      />
    </div>
  );
};

const FileCard: FC<{
  x: number;
  y: number;
  rotate: number;
  label: string;
  name: string;
  color: string;
  dim?: boolean;
}> = ({x, y, rotate, label, name, color, dim}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      width: 252,
      height: 76,
      borderRadius: 16,
      background: 'rgba(20,22,30,0.92)',
      border: '1px solid rgba(255,255,255,0.12)',
      boxShadow: '0 18px 40px rgba(0,0,0,0.45)',
      backdropFilter: 'blur(14px)',
      transform: `rotate(${rotate}deg)`,
      opacity: dim ? 0.55 : 1,
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      padding: '0 16px',
    }}
  >
    <div
      style={{
        width: 42,
        height: 42,
        borderRadius: 11,
        background: color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 11,
        fontWeight: 700,
        color: 'rgba(0,0,0,0.78)',
        flexShrink: 0,
      }}
    >
      {label}
    </div>
    <div style={{minWidth: 0}}>
      <div
        style={{
          fontSize: 15,
          fontWeight: 600,
          color: 'rgba(255,255,255,0.94)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          maxWidth: 174,
        }}
      >
        {name}
      </div>
      <div
        style={{
          marginTop: 3,
          fontSize: 12,
          fontWeight: 400,
          color: 'rgba(255,255,255,0.45)',
        }}
      >
        {dim ? 'Queued' : '3 files · 12.8 MB'}
      </div>
    </div>
  </div>
);
