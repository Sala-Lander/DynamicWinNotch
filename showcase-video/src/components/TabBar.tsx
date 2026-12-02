import type {FC} from 'react';
import {alpha} from '../theme';
import {PIN_X, TAB_H, TAB_LABELS, TAB_STEP, TAB_W, TAB_X, TAB_Y} from '../layout';

type Props = {
  tabPos: number;
  accent: string;
};

export const TabBar: FC<Props> = ({tabPos, accent}) => {
  const clamped = Math.max(0, Math.min(TAB_LABELS.length - 1, tabPos));
  const highlightX = TAB_X + clamped * TAB_STEP;
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: highlightX,
          top: TAB_Y,
          width: TAB_W,
          height: TAB_H,
          borderRadius: 12,
          background: alpha(accent, 0.18),
          boxShadow: `inset 0 0 0 1px ${alpha(accent, 0.20)}`,
        }}
      />
      {TAB_LABELS.map((label, i) => {
        const active = 1 - Math.min(1, Math.abs(tabPos - i));
        return (
          <div
            key={label}
            style={{
              position: 'absolute',
              left: TAB_X + i * TAB_STEP,
              top: TAB_Y,
              width: TAB_W,
              height: TAB_H,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10.5,
              fontWeight: 600,
              letterSpacing: -0.1,
              color: '#FFFFFF',
              opacity: 0.42 + 0.58 * active,
              whiteSpace: 'nowrap',
            }}
          >
            {label}
          </div>
        );
      })}
      <div
        style={{
          position: 'absolute',
          left: PIN_X,
          top: TAB_Y,
          width: 24,
          height: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
          <path
            d="M9 3h6l-1 6 4 3v2H6v-2l4-3-1-6Z"
            stroke={alpha('#FFFFFF', 0.55)}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M12 14v7"
            stroke={alpha('#FFFFFF', 0.55)}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </>
  );
};
