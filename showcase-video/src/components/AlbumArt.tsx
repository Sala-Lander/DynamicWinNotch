import type {FC} from 'react';

type Props = {
  size: number;
  radius?: number;
  uid?: string;
};

/**
 * Generated album artwork - no external assets. Deep blue/magenta dusk,
 * a glowing sun and horizon lines, matching the media accent.
 */
export const AlbumArt: FC<Props> = ({size, radius = 14, uid = 'cover'}) => {
  const sky = `sky-${uid}`;
  const sun = `sun-${uid}`;
  const fade = `fade-${uid}`;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        position: 'relative',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.10)',
        flexShrink: 0,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 92 92">
        <defs>
          <linearGradient id={sky} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#081A3A" />
            <stop offset="45%" stopColor="#132B63" />
            <stop offset="72%" stopColor="#5A2A7A" />
            <stop offset="100%" stopColor="#F25C74" />
          </linearGradient>
          <radialGradient id={sun} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF3C4" />
            <stop offset="55%" stopColor="#FFD27A" />
            <stop offset="100%" stopColor="#FF8A5C" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#05070C" stopOpacity="0" />
            <stop offset="100%" stopColor="#05070C" stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <rect width="92" height="92" fill={`url(#${sky})`} />
        <circle cx="63" cy="30" r="22" fill={`url(#${sun})`} />
        <circle cx="63" cy="30" r="10.5" fill="#FFE6A8" opacity="0.98" />
        <g stroke="#9AD7FF" strokeOpacity="0.30" strokeWidth="0.8">
          <path d="M0 54 H92" />
          <path d="M0 60 H92" />
          <path d="M0 67 H92" />
          <path d="M0 75 H92" />
        </g>
        <path
          d="M0 49 C15 43 27 47 39 50 C53 54 67 49 92 43 V92 H0 Z"
          fill="#071022"
          opacity="0.55"
        />
        <g opacity="0.55">
          <path
            d="M8 70 C18 64 28 67 37 70 C49 74 60 69 84 61"
            stroke="#67E8F9"
            strokeWidth="1.1"
            fill="none"
          />
          <path
            d="M14 79 C24 73 32 76 43 79 C54 82 66 78 86 70"
            stroke="#C084FC"
            strokeWidth="0.9"
            fill="none"
            opacity="0.8"
          />
        </g>
        <rect y="58" width="92" height="34" fill={`url(#${fade})`} />
        <text
          x="9"
          y="80"
          fill="#FFFFFF"
          fillOpacity="0.92"
          fontFamily="Inter, sans-serif"
          fontSize="7"
          fontWeight="700"
          letterSpacing="2.2"
        >
          NOVA
        </text>
        <text
          x="9"
          y="87"
          fill="#FFFFFF"
          fillOpacity="0.52"
          fontFamily="Inter, sans-serif"
          fontSize="3.2"
          fontWeight="500"
          letterSpacing="1.1"
        >
          NEON HORIZON
        </text>
      </svg>
    </div>
  );
};
