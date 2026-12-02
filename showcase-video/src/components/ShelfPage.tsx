import type {FC} from 'react';
import {Inbox, Plus} from 'lucide-react';
import {spring} from 'remotion';
import {alpha, C} from '../theme';
import {ramp, SPRING, T} from '../timeline';
import {CONTENT_X, CONTENT_W, CONTENT_H} from '../layout';

type Props = {
  frame: number;
  fps: number;
  accent: string;
  dragOver: number;
};

const TILES = [
  {label: 'PDF', name: 'Q4-designs.pdf', size: '2.4 MB', color: C.pdf},
  {label: 'IMG', name: 'island-mockup.png', size: '1.1 MB', color: C.img},
  {label: 'ZIP', name: 'wallpapers.zip', size: '8.6 MB', color: C.zip},
];

export const ShelfPage: FC<Props> = ({frame, fps, accent, dragOver}) => {
  const over = dragOver > 0.15;
  const drop = ramp(frame, T.shelfDrop, T.shelfDrop + 9);
  const emptyOpacity = 1 - drop;
  const flash = ramp(frame, T.shelfDrop, T.shelfDrop + 3) * (1 - ramp(frame, T.shelfDrop + 8, T.shelfDrop + 22));

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: CONTENT_X,
          top: 46,
          width: CONTENT_W,
          height: CONTENT_H - 6,
          borderRadius: 16,
          border: `1.5px dashed ${
            over ? alpha(accent, 1) : alpha('#FFFFFF', 0.24)
          }`,
          background: over
            ? alpha(accent, 0.14)
            : alpha(accent, 0.02 * dragOver),
          opacity: emptyOpacity,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
        }}
      >
        <Inbox
          size={26}
          color={over ? '#FFFFFF' : alpha(accent, 0.85)}
          strokeWidth={1.6}
        />
        <div
          style={{
            marginTop: 5,
            fontSize: 14,
            fontWeight: 600,
            color: alpha('#FFFFFF', 0.9),
          }}
        >
          {over ? 'Release to add' : 'Drop files here'}
        </div>
        <div
          style={{
            fontSize: 10.5,
            fontWeight: 400,
            color: alpha('#FFFFFF', 0.42),
          }}
        >
          A temporary place · drag them out again later
        </div>
      </div>

      <div style={{opacity: 1 - emptyOpacity}}>
        {TILES.map((tile, i) => {
          const p = spring({
            frame: Math.max(0, frame - (T.shelfDrop + 2 + i * 4)),
            fps,
            config: SPRING.pop,
          });
          const scale = 0.72 + 0.28 * p;
          return (
            <div
              key={tile.name}
              style={{
                position: 'absolute',
                left: CONTENT_X + i * 84,
                top: 46,
                width: 76,
                height: 84,
                borderRadius: 14,
                background: alpha('#FFFFFF', 0.07),
                opacity: Math.min(1, p * 1.4),
                transform: `scale(${scale})`,
                transformOrigin: '50% 60%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  marginTop: 8,
                  width: 34,
                  height: 34,
                  borderRadius: 9,
                  background: tile.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'rgba(0,0,0,0.78)',
                  fontSize: 9.5,
                  fontWeight: 700,
                  letterSpacing: -0.2,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                }}
              >
                {tile.label}
              </div>
              <div
                style={{
                  marginTop: 10,
                  maxWidth: 68,
                  fontSize: 10.5,
                  fontWeight: 500,
                  color: alpha('#FFFFFF', 0.92),
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textAlign: 'center',
                }}
              >
                {tile.name}
              </div>
              <div
                style={{
                  marginTop: 2,
                  fontSize: 9.5,
                  fontWeight: 400,
                  color: alpha('#FFFFFF', 0.45),
                }}
              >
                {tile.size}
              </div>
            </div>
          );
        })}

        <div
          style={{
            position: 'absolute',
            left: CONTENT_X + 3 * 84,
            top: 46,
            width: 76,
            height: 84,
            borderRadius: 14,
            border: `1.5px dashed ${alpha('#FFFFFF', 0.16)}`,
            background: alpha('#FFFFFF', 0.02),
            opacity: Math.min(1, Math.max(0, spring({
              frame: Math.max(0, frame - (T.shelfDrop + 14)),
              fps,
              config: SPRING.pop,
            })) * 0.9),
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
          }}
        >
          <Plus size={17} color={alpha('#FFFFFF', 0.36)} strokeWidth={2} />
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 500,
              color: alpha('#FFFFFF', 0.34),
            }}
          >
            Add
          </span>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: CONTENT_X + 2,
          top: 142,
          fontSize: 10,
          fontWeight: 400,
          color: alpha('#FFFFFF', 0.45),
          opacity: 1 - emptyOpacity,
        }}
      >
        Kept for 1 day
      </div>
      <div
        style={{
          position: 'absolute',
          right: CONTENT_X - 4,
          top: 142,
          fontSize: 10,
          fontWeight: 400,
          color: alpha('#FFFFFF', 0.32),
          opacity: 1 - emptyOpacity,
        }}
      >
        drag out to use
      </div>

      <div
        style={{
          position: 'absolute',
          left: CONTENT_X,
          top: 46,
          width: CONTENT_W,
          height: CONTENT_H,
          borderRadius: 16,
          background: alpha(accent, 0.16 * flash),
          opacity: flash > 0.01 ? 1 : 0,
        }}
      />
    </div>
  );
};
