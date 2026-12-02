import type {FC} from 'react';
import {Pause, SkipBack, SkipForward, Music2} from 'lucide-react';
import {AlbumArt} from './AlbumArt';
import {EqBars} from './EqBars';
import {alpha} from '../theme';
import {fmtTime, T} from '../timeline';
import {CONTENT_X} from '../layout';

type Props = {
  frame: number;
  fps: number;
  accent: string;
};

const TOTAL = 222;

export const MediaPage: FC<Props> = ({frame, fps, accent}) => {
  const elapsed = Math.min(
    TOTAL,
    84 + Math.max(0, (frame - T.mediaOpen) / fps),
  );
  const progress = elapsed / TOTAL;
  const artX = CONTENT_X;
  const artY = 56;
  const textX = 126;
  const textW = 308;
  const cx = textX + textW / 2;
  const cy = 134;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div
        style={{
          position: 'absolute',
          left: artX - 10,
          top: artY - 10,
          width: 112,
          height: 112,
          borderRadius: 32,
          background: alpha(accent, 0.22),
          filter: 'blur(18px)',
        }}
      />
      <div style={{position: 'absolute', left: artX, top: artY}}>
        <AlbumArt size={92} radius={14} uid="media-cover" />
      </div>

      <div
        style={{
          position: 'absolute',
          left: textX,
          top: 53,
          width: textW,
          fontSize: 16,
          fontWeight: 600,
          color: '#FFFFFF',
          letterSpacing: -0.25,
          lineHeight: 1.1,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        Midnight Drive
      </div>
      <div
        style={{
          position: 'absolute',
          left: textX,
          top: 75,
          width: textW - 46,
          fontSize: 12.5,
          fontWeight: 400,
          color: alpha('#FFFFFF', 0.62),
          lineHeight: 1.1,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        NOVA · Neon Horizon
      </div>
      <div style={{position: 'absolute', left: textX + textW - 34, top: 57}}>
        <EqBars frame={frame} color={accent} height={14} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: textX,
          top: 94,
          width: textW,
          height: 5,
          borderRadius: 3,
          background: alpha('#FFFFFF', 0.14),
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${progress * 100}%`,
            height: '100%',
            borderRadius: 3,
            background: `linear-gradient(90deg, ${accent}, ${alpha('#FFFFFF', 0.92)})`,
            boxShadow: `0 0 8px ${alpha(accent, 0.55)}`,
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          left: textX,
          top: 104,
          width: textW,
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 10.5,
          fontWeight: 400,
          color: alpha('#FFFFFF', 0.5),
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span>{fmtTime(elapsed)}</span>
        <span>{fmtTime(TOTAL)}</span>
      </div>
      <div
        style={{
          position: 'absolute',
          left: textX,
          top: 104,
          width: textW,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3,
          fontSize: 9.5,
          fontWeight: 500,
          color: alpha('#FFFFFF', 0.30),
        }}
      >
        <Music2 size={9} strokeWidth={2} />
        Spotify
      </div>

      <div
        style={{
          position: 'absolute',
          left: cx - 56 - 14,
          top: cy - 14,
          width: 28,
          height: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <SkipBack size={14} color={alpha('#FFFFFF', 0.92)} fill={alpha('#FFFFFF', 0.92)} strokeWidth={0} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: cx - 17,
          top: cy - 17,
          width: 34,
          height: 34,
          borderRadius: 17,
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
        }}
      >
        <Pause size={14} color="#0B0B0D" fill="#0B0B0D" strokeWidth={0} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: cx + 56 - 14,
          top: cy - 14,
          width: 28,
          height: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <SkipForward size={14} color={alpha('#FFFFFF', 0.92)} fill={alpha('#FFFFFF', 0.92)} strokeWidth={0} />
      </div>
    </div>
  );
};
