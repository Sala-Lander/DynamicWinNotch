import type {FC} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {Activity, ClipboardList, Inbox} from 'lucide-react';
import {SceneCaption} from '../components/SceneCaption';
import {DragCursor} from '../components/DragCursor';
import {alpha, MONO_FONT} from '../theme';
import {ramp, SPRING, springSeries} from '../timeline';

const ITEMS = [
  {
    title: 'Clipboard',
    detail: 'Everything you copy',
    Icon: ClipboardList,
  },
  {
    title: 'Shelf',
    detail: 'Drop files, drag them out',
    Icon: Inbox,
  },
  {
    title: 'System & Timer',
    detail: 'Live gauges, countdowns',
    Icon: Activity,
  },
];

export const ProductivityScene: FC<{accent: string}> = ({accent}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const panelOpacity = ramp(frame, 22, 46) * (1 - ramp(frame, 394, 416));
  const pos = springSeries({
    frame,
    fps,
    keys: [
      {frame: 0, value: 0},
      {frame: 129, value: 1},
      {frame: 261, value: 2},
    ],
    config: SPRING.snap,
  });

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: 1552,
          top: 486,
          width: 286,
          opacity: panelOpacity,
          transform: `translateX(${(1 - panelOpacity) * 18}px)`,
        }}
      >
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 10.5,
            fontWeight: 500,
            letterSpacing: 3.4,
            color: alpha('#FFFFFF', 0.32),
            marginBottom: 22,
          }}
        >
          THE SUITE · 7 TABS
        </div>
        <div
          style={{
            position: 'absolute',
            left: 6,
            top: 44,
            width: 1.5,
            height: 176,
            background: alpha('#FFFFFF', 0.08),
          }}
        />
        {ITEMS.map((item, i) => {
          const active = Math.max(0, 1 - Math.abs(pos - i));
          return (
            <div
              key={item.title}
              style={{
                position: 'relative',
                height: 78,
                paddingLeft: 30,
                opacity: 0.34 + 0.66 * active,
                transform: `translateX(${active * 5}px)`,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 2,
                  width: 13,
                  height: 13,
                  borderRadius: 7,
                  background: active > 0.5 ? accent : 'transparent',
                  border: `1.5px solid ${
                    active > 0.5 ? accent : alpha('#FFFFFF', 0.22)
                  }`,
                  boxShadow:
                    active > 0.5
                      ? `0 0 12px ${alpha(accent, 0.55)}`
                      : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <item.Icon
                  size={7}
                  color={active > 0.5 ? '#0B0B0D' : alpha('#FFFFFF', 0.3)}
                  strokeWidth={2.4}
                />
              </div>
              <div
                style={{
                  fontSize: 21,
                  fontWeight: 500,
                  letterSpacing: -0.3,
                  color: active > 0.5 ? '#FFFFFF' : alpha('#FFFFFF', 0.6),
                  lineHeight: 1.15,
                }}
              >
                {item.title}
              </div>
              <div
                style={{
                  marginTop: 5,
                  fontSize: 12.5,
                  fontWeight: 400,
                  color: active > 0.5
                    ? alpha(accent, 0.9)
                    : alpha('#FFFFFF', 0.32),
                }}
              >
                {item.detail}
              </div>
            </div>
          );
        })}
      </div>

      {frame >= 114 && frame <= 216 ? (
        <DragCursor frame={frame} />
      ) : null}

      <SceneCaption
        index="02"
        title="PRODUCTIVITY"
        accent={accent}
        outAt={408}
      />
    </div>
  );
};
