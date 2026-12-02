import type {FC} from 'react';
import {Check, Copy, Globe, Search} from 'lucide-react';
import {alpha} from '../theme';
import {
  caretVisible,
  T,
  typewriter,
  windowMix,
} from '../timeline';
import {CONTENT_X, CONTENT_W} from '../layout';

type Props = {
  frame: number;
  fps: number;
  accent: string;
};

type Row = {
  id: string;
  kind: 'color' | 'link' | 'image';
  title: string;
  detail: string;
  haystack: string;
  color?: string;
};

const ROWS: Row[] = [
  {
    id: 'color',
    kind: 'color',
    title: '#FF5733',
    detail: 'rgb(255, 87, 51)',
    haystack: '#ff5733 rgb(255, 87, 51)',
    color: '#FF5733',
  },
  {
    id: 'figma',
    kind: 'link',
    title: 'figma.com',
    detail: '/file/notch-island',
    haystack: 'figma.com/file/notch-island',
  },
  {
    id: 'image',
    kind: 'image',
    title: 'Figma export.png',
    detail: 'PNG · 1240×780',
    haystack: 'figma export.png png screenshot',
  },
];

const MiniShot: FC = () => (
  <div
    style={{
      width: 26,
      height: 20,
      borderRadius: 4,
      overflow: 'hidden',
      position: 'relative',
      background:
        'linear-gradient(135deg, #10182B 0%, #2A1B4A 55%, #6D274D 100%)',
      boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)',
    }}
  >
    <div
      style={{
        position: 'absolute',
        left: 7,
        right: 7,
        top: 3,
        height: 3,
        borderRadius: 2,
        background: 'rgba(13,13,15,0.95)',
      }}
    />
    <div
      style={{
        position: 'absolute',
        left: 4,
        top: 10,
        width: 8,
        height: 5,
        borderRadius: 2,
        background: 'rgba(90,200,250,0.75)',
      }}
    />
    <div
      style={{
        position: 'absolute',
        right: 4,
        top: 9,
        width: 7,
        height: 7,
        borderRadius: 4,
        background: 'rgba(255,255,255,0.35)',
      }}
    />
  </div>
);

export const ClipboardPage: FC<Props> = ({frame, accent}) => {
  const typing = typewriter('fig', frame, T.clipType, T.clipTypeEnd);
  const eraseProgress = Math.min(
    1,
    Math.max(0, (frame - T.clipClear) / Math.max(1, T.clipClearEnd - T.clipClear)),
  );
  const erased = frame >= T.clipClear ? Math.round(eraseProgress * 3) : 0;
  const query =
    frame < T.clipType
      ? ''
      : frame >= T.clipClear
        ? 'fig'.slice(0, Math.max(0, 3 - erased))
        : typing;

  const q = query.toLowerCase();
  const matches = ROWS.map((row) => q === '' || row.haystack.includes(q));
  const matchCount = matches.filter(Boolean).length;
  const copying = windowMix(frame, T.clipCopy, T.clipCopy + 4, T.clipCopy + 20, T.clipCopy + 34);
  const focused =
    frame >= T.clipType - 6 && frame <= T.clipClearEnd + 12;
  const showCaret = focused && caretVisible(frame);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: CONTENT_X,
          top: 46,
          width: CONTENT_W,
          height: 24,
          borderRadius: 10,
          background: alpha('#FFFFFF', 0.09),
          boxShadow: `inset 0 0 0 1px ${alpha(accent, 0.35)}`,
          display: 'flex',
          alignItems: 'center',
          padding: '0 10px',
        }}
      >
        <Search size={12} color={alpha('#FFFFFF', 0.52)} strokeWidth={1.8} />
        <div
          style={{
            marginLeft: 6,
            display: 'flex',
            alignItems: 'center',
            minWidth: 0,
            flex: 1,
          }}
        >
          {query === '' ? (
            <span
              style={{
                fontSize: 12,
                fontWeight: 400,
                color: alpha('#FFFFFF', 0.35),
              }}
            >
              Search clipboard
            </span>
          ) : (
            <>
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: alpha('#FFFFFF', 0.94),
                  whiteSpace: 'nowrap',
                }}
              >
                {query}
              </span>
              {showCaret ? (
                <div
                  style={{
                    width: 1.3,
                    height: 14,
                    marginLeft: 1.5,
                    borderRadius: 1,
                    background: alpha('#FFFFFF', 0.85),
                  }}
                />
              ) : null}
            </>
          )}
        </div>
        {query !== '' ? (
          <span
            style={{
              fontSize: 9,
              fontWeight: 600,
              color: alpha(accent, 0.9),
              marginRight: 8,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {matchCount} MATCH
          </span>
        ) : null}
        <span
          style={{
            fontSize: 9.5,
            fontWeight: 600,
            color: alpha('#FFFFFF', 0.35),
          }}
        >
          Esc
        </span>
      </div>

      {ROWS.map((row, i) => {
        const isColor = row.kind === 'color';
        const match = matches[i];
        const rowY = 74 + i * 28;
        const copyGlow = isColor ? copying : 0;
        return (
          <div
            key={row.id}
            style={{
              position: 'absolute',
              left: CONTENT_X,
              top: rowY,
              width: CONTENT_W,
              height: 26,
              borderRadius: 9,
              background:
                copyGlow > 0.01
                  ? alpha(accent, 0.26 * copyGlow)
                  : alpha('#FFFFFF', 0),
              opacity: match ? 1 : 0.16,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: 12,
                top: 0,
                width: 30,
                height: 26,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {row.kind === 'color' ? (
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 6,
                    background: row.color,
                    boxShadow:
                      'inset 0 0 0 1px rgba(255,255,255,0.22), 0 2px 8px rgba(0,0,0,0.35)',
                  }}
                />
              ) : row.kind === 'link' ? (
                <Globe size={15} color={alpha('#78BEFF', 0.95)} strokeWidth={1.7} />
              ) : (
                <MiniShot />
              )}
            </div>

            <div
              style={{
                position: 'absolute',
                left: 50,
                top: 0,
                right: 56,
                height: 26,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
              }}
            >
              {row.kind === 'link' ? (
                <>
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: alpha('#FFFFFF', 0.92),
                    }}
                  >
                    {row.title}
                  </span>
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: 400,
                      color: alpha('#FFFFFF', 0.44),
                    }}
                  >
                    {row.detail}
                  </span>
                </>
              ) : (
                <>
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: row.kind === 'color' ? 600 : 500,
                      color: alpha('#FFFFFF', 0.9),
                    }}
                  >
                    {row.title}
                  </span>
                  <span
                    style={{
                      fontSize: row.kind === 'color' ? 11.5 : 10.5,
                      fontWeight: 400,
                      color: alpha('#FFFFFF', 0.43),
                    }}
                  >
                    {row.detail}
                  </span>
                </>
              )}
            </div>

            {i === 2 ? (
              <div
                style={{
                  position: 'absolute',
                  left: 5,
                  top: 11,
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  background: accent,
                }}
              />
            ) : null}

            <div
              style={{
                position: 'absolute',
                right: 10,
                top: 0,
                height: 26,
                display: 'flex',
                alignItems: 'center',
                gap: 3,
              }}
            >
              {copyGlow > 0.05 ? (
                <>
                  <Check size={9} color={alpha(accent, copyGlow)} strokeWidth={3} />
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      color: alpha(accent, copyGlow),
                    }}
                  >
                    Copied
                  </span>
                </>
              ) : i === 1 ? (
                <>
                  <Copy size={9} color={alpha('#FFFFFF', 0.42)} strokeWidth={2} />
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 500,
                      color: alpha('#FFFFFF', 0.42),
                    }}
                  >
                    Copy
                  </span>
                </>
              ) : null}
            </div>
          </div>
        );
      })}

      <div
        style={{
          position: 'absolute',
          right: CONTENT_X + 2,
          top: 76,
          width: 3,
          height: 34,
          borderRadius: 2,
          background: alpha('#FFFFFF', 0.2),
        }}
      />
    </div>
  );
};
