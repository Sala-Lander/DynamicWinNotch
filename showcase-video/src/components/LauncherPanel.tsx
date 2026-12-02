import type {FC, ReactNode} from 'react';
import {Clipboard, Search} from 'lucide-react';
import {alpha} from '../theme';
import {
  caretVisible,
  clamp01,
  ramp,
  T,
  typewriter,
} from '../timeline';

type Props = {
  frame: number;
  accent: string;
};

const CALC_QUERY = '20 usd in eur';
const WIN_QUERY = 'win code';

type WinRow = {
  name: string;
  detail: string;
  letter: string;
  color: string;
};

const WINDOWS: WinRow[] = [
  {
    name: 'Visual Studio Code',
    detail: 'showcase-video — Notch Island',
    letter: 'V',
    color: '#3B82F6',
  },
  {
    name: 'Google Chrome',
    detail: 'Notch Island · GitHub — Google Chrome',
    letter: 'G',
    color: '#EAB308',
  },
  {
    name: 'Windows Explorer',
    detail: 'Downloads',
    letter: 'E',
    color: '#F0C86E',
  },
  {
    name: 'Spotify',
    detail: 'Midnight Drive — NOVA',
    letter: 'S',
    color: '#30D158',
  },
  {
    name: 'Terminal',
    detail: 'notch-island — cargo build --release',
    letter: '>',
    color: '#9CA3AF',
  },
];

const SearchBadge: FC<{kind: 'calc' | 'web' | 'clip' | 'win'; letter?: string; color?: string; accent: string}> = ({
  kind,
  letter,
  color,
  accent,
}) => {
  if (kind === 'calc') {
    return (
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          background: alpha(accent, 0.36),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 11,
          fontWeight: 700,
          color: '#FFFFFF',
        }}
      >
        =
      </div>
    );
  }
  if (kind === 'web') {
    return (
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          background: alpha('#FFFFFF', 0.14),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          fontWeight: 700,
          color: alpha('#FFFFFF', 0.9),
        }}
      >
        G
      </div>
    );
  }
  if (kind === 'clip') {
    return (
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          background: alpha('#FFFFFF', 0.10),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Clipboard size={10} color={alpha(accent, 0.95)} strokeWidth={2} />
      </div>
    );
  }
  return (
    <div
      style={{
        width: 18,
        height: 18,
        borderRadius: 5,
        background: alpha(color ?? '#888888', 0.28),
        boxShadow: `inset 0 0 0 1px ${alpha(color ?? '#888888', 0.45)}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 9,
        fontWeight: 700,
        color: '#FFFFFF',
      }}
    >
      {letter}
    </div>
  );
};

export const LauncherPanel: FC<Props> = ({frame, accent}) => {
  const calcTyped = typewriter(CALC_QUERY, frame, T.typeCalc, T.typeCalcEnd);
  const erase = clamp01(
    (frame - T.eraseStart) / Math.max(1, T.eraseEnd - T.eraseStart),
  );
  const winTyped = typewriter(WIN_QUERY, frame, T.typeWin, T.typeWinEnd);

  let query = '';
  if (frame >= T.typeWin) {
    query = winTyped;
  } else if (frame >= T.eraseStart) {
    query = CALC_QUERY.slice(
      0,
      Math.max(0, Math.round(CALC_QUERY.length * (1 - erase))),
    );
  } else if (frame >= T.typeCalc) {
    query = calcTyped;
  }

  const winPhase = ramp(frame, T.typeWin - 2, T.typeWin + 10);
  const showCaret = query !== '' && caretVisible(frame);
  const lineY = (i: number) => 44 + i * 28;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: 14,
          top: 8,
          width: 424,
          height: 28,
          borderRadius: 10,
          background: alpha('#FFFFFF', 0.10),
          boxShadow: `inset 0 0 0 1px ${alpha(accent, 0.55)}`,
          display: 'flex',
          alignItems: 'center',
          padding: '0 12px',
        }}
      >
        <Search size={13} color={alpha('#FFFFFF', 0.55)} strokeWidth={1.8} />
        <div
          style={{
            marginLeft: 7,
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            minWidth: 0,
            overflow: 'hidden',
          }}
        >
          {query === '' ? (
            <span
              style={{
                fontSize: 12.5,
                fontWeight: 400,
                color: alpha('#FFFFFF', 0.35),
                whiteSpace: 'nowrap',
              }}
            >
              Search apps, files, web · {'>'} commands · : emoji
            </span>
          ) : (
            <span
              style={{
                fontSize: 13,
                fontWeight: 400,
                color: alpha('#FFFFFF', 0.95),
                whiteSpace: 'nowrap',
              }}
            >
              {query}
            </span>
          )}
          {showCaret ? (
            <div
              style={{
                width: 1.3,
                height: 15,
                marginLeft: 1.5,
                borderRadius: 1,
                background: alpha('#FFFFFF', 0.85),
              }}
            />
          ) : null}
        </div>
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

      <div style={{position: 'absolute', inset: 0, opacity: 1 - winPhase}}>
        <LineHeader y={lineY(0)} text="CALCULATOR" />
        <ItemRow
          y={lineY(1)}
          selected
          accent={accent}
          badge={<SearchBadge kind="calc" accent={accent} />}
          title="20 USD = 18.42 EUR"
          detail="ECB reference rate · today"
          right="€ 18.42"
          rightColor={accent}
        />
        <LineHeader y={lineY(2)} text="WEB" />
        <ItemRow
          y={lineY(3)}
          accent={accent}
          badge={<SearchBadge kind="web" accent={accent} />}
          title='Search Google for "20 usd in eur"'
          detail="Web"
          right="Open"
        />
        <LineHeader y={lineY(4)} text="CLIPBOARD" />
        <ItemRow
          y={lineY(5)}
          accent={accent}
          badge={<SearchBadge kind="clip" accent={accent} />}
          title="20 usd in eur"
          detail="Clipboard"
          right="Paste"
        />
        <HintRow y={lineY(6)} text="Enter copy · rates from the ECB, cached for 24 h" />
      </div>

      <div style={{position: 'absolute', inset: 0, opacity: winPhase}}>
        <LineHeader y={lineY(0)} text="WINDOWS" />
        {WINDOWS.map((win, i) => (
          <ItemRow
            key={win.name}
            y={lineY(1 + i)}
            selected={i === 0}
            accent={accent}
            badge={
              <SearchBadge
                kind="win"
                letter={win.letter}
                color={win.color}
                accent={accent}
              />
            }
            title={win.name}
            detail={win.detail}
            right={i === 0 ? 'Switch' : undefined}
          />
        ))}
        <HintRow y={lineY(6)} text="↑ ↓ select · Enter bring to front · Esc close" />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 444,
          top: 44,
          width: 3,
          height: 182,
        }}
      >
        <div
          style={{
            width: 3,
            height: 34,
            borderRadius: 2,
            background: alpha('#FFFFFF', 0.2),
          }}
        />
      </div>
    </div>
  );
};

const LineHeader: FC<{y: number; text: string}> = ({y, text}) => (
  <div
    style={{
      position: 'absolute',
      left: 22,
      top: y + 6,
      fontSize: 9.5,
      fontWeight: 600,
      letterSpacing: 0.9,
      color: alpha('#FFFFFF', 0.38),
    }}
  >
    {text}
  </div>
);

const HintRow: FC<{y: number; text: string}> = ({y, text}) => (
  <div
    style={{
      position: 'absolute',
      left: 22,
      top: y + 6,
      fontSize: 9.5,
      fontWeight: 400,
      color: alpha('#FFFFFF', 0.34),
    }}
  >
    {text}
  </div>
);

const ItemRow: FC<{
  y: number;
  selected?: boolean;
  accent: string;
  badge: ReactNode;
  title: string;
  detail: string;
  right?: string;
  rightColor?: string;
}> = ({y, selected, accent, badge, title, detail, right, rightColor}) => (
  <div
    style={{
      position: 'absolute',
      left: 10,
      top: y,
      width: 432,
      height: 24,
      borderRadius: 9,
      background: selected ? alpha(accent, 0.26) : 'transparent',
    }}
  >
    <div
      style={{
        position: 'absolute',
        left: 10,
        top: 3,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      {badge}
    </div>
    <div
      style={{
        position: 'absolute',
        left: 38,
        right: right ? 82 : 14,
        top: 0,
        height: 24,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      }}
    >
      <span
        style={{
          fontSize: 12.5,
          fontWeight: 400,
          color: alpha('#FFFFFF', 0.92),
        }}
      >
        {title}
      </span>
      <span
        style={{
          fontSize: 11,
          fontWeight: 400,
          color: alpha('#FFFFFF', 0.4),
        }}
      >
        {detail}
      </span>
    </div>
    {right ? (
      <div
        style={{
          position: 'absolute',
          right: 10,
          top: 0,
          height: 24,
          display: 'flex',
          alignItems: 'center',
          fontSize: 11,
          fontWeight: 600,
          color: rightColor ?? alpha('#FFFFFF', 0.55),
        }}
      >
        {right}
      </div>
    ) : null}
  </div>
);
