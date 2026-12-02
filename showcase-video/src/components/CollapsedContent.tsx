import type {FC} from 'react';
import {Volume2} from 'lucide-react';
import {AlbumArt} from './AlbumArt';
import {EqBars} from './EqBars';
import {alpha} from '../theme';
import {spring} from 'remotion';
import {SPRING, T} from '../timeline';

type Props = {
  frame: number;
  fps: number;
  accent: string;
  variant: 'media' | 'idle';
};

export const CollapsedContent: FC<Props> = ({frame, fps, accent, variant}) => {
  if (variant === 'idle') {
    return (
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 0,
          width: 184,
          height: 32,
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '0 11px',
        }}
      >
        <div
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            background: accent,
            boxShadow: `0 0 8px ${alpha(accent, 0.8)}`,
            flexShrink: 0,
          }}
        />
        <div style={{display: 'flex', flexDirection: 'column', minWidth: 0}}>
          <div
            style={{
              fontSize: 9.5,
              fontWeight: 600,
              color: '#FFFFFF',
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
            }}
          >
            Idle
          </div>
          <div
            style={{
              fontSize: 8,
              fontWeight: 500,
              color: alpha('#FFFFFF', 0.5),
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
            }}
          >
            Zero idle cost
          </div>
        </div>
        <div
          style={{
            marginLeft: 'auto',
            fontFamily: 'Inter, sans-serif',
            fontSize: 8,
            fontWeight: 600,
            color: alpha(accent, 0.9),
            letterSpacing: 0.2,
            whiteSpace: 'nowrap',
          }}
        >
          0.0% CPU
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: 0,
        width: 184,
        height: 32,
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0 10px',
      }}
    >
      <AlbumArt size={21} radius={6} uid="mini-cover" />
      <div style={{display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1}}>
        <div
          style={{
            fontSize: 9.5,
            fontWeight: 600,
            color: '#FFFFFF',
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
            fontSize: 8,
            fontWeight: 500,
            color: alpha('#FFFFFF', 0.5),
            lineHeight: 1.25,
            whiteSpace: 'nowrap',
          }}
        >
          NOVA
        </div>
      </div>
      <EqBars frame={frame} color={accent} height={12} />
    </div>
  );
};

type PeekProps = {
  frame: number;
  fps: number;
  accent: string;
};

export const VolumePeek: FC<PeekProps> = ({frame, fps, accent}) => {
  const enter = spring({
    frame: Math.max(0, frame - T.mediaPeek),
    fps,
    config: SPRING.snap,
  });
  const level = 0.62 * Math.min(1, enter);
  const pulse = 0.5 + 0.5 * Math.sin((frame / 60) * 5.2);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '0 12px',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: 30,
          height: 30,
          borderRadius: 9,
          background: alpha('#FFFFFF', 0.1),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: -4,
            borderRadius: 14,
            border: `1px solid ${alpha(accent, 0.18 + 0.22 * pulse)}`,
            transform: `scale(${0.92 + 0.08 * pulse})`,
          }}
        />
        <Volume2 size={15} color="#FFFFFF" strokeWidth={1.9} />
      </div>
      <div style={{display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1}}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: '#FFFFFF',
            lineHeight: 1.15,
            whiteSpace: 'nowrap',
          }}
        >
          Volume
        </div>
        <div
          style={{
            fontSize: 10.5,
            fontWeight: 400,
            color: alpha('#FFFFFF', 0.55),
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
          }}
        >
          Speakers (Realtek) · 62%
        </div>
      </div>
      <div style={{width: 72, flexShrink: 0}}>
        <div
          style={{
            width: '100%',
            height: 4,
            borderRadius: 2,
            background: alpha('#FFFFFF', 0.15),
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${level * 100}%`,
              height: '100%',
              borderRadius: 2,
              background: accent,
              boxShadow: `0 0 6px ${alpha(accent, 0.7)}`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
