import type {FC, ReactNode} from 'react';
import {
  BatteryFull,
  ChevronUp,
  CloudSun,
  Code2,
  FileArchive,
  FileText,
  Folder,
  LayoutGrid,
  Music2,
  Search,
  Settings,
  Terminal,
  Volume2,
  Wifi,
} from 'lucide-react';
import {alpha, UI_FONT} from '../theme';

type Props = {
  frame: number;
  accent: string;
};

const TaskbarIcon: FC<{
  children: ReactNode;
  active?: boolean;
}> = ({children, active}) => (
  <div
    style={{
      position: 'relative',
      width: 42,
      height: 42,
      borderRadius: 10,
      background: active ? alpha('#FFFFFF', 0.07) : 'transparent',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    {children}
    {active ? (
      <div
        style={{
          position: 'absolute',
          bottom: 2,
          width: 6,
          height: 3,
          borderRadius: 2,
          background: alpha('#FFFFFF', 0.6),
        }}
      />
    ) : null}
  </div>
);

const StartLogo: FC = () => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '8px 8px',
      gridTemplateRows: '8px 8px',
      gap: 3,
    }}
  >
    {[0, 1, 2, 3].map((i) => (
      <div
        key={i}
        style={{
          background: 'rgba(255,255,255,0.92)',
          borderRadius: 1.5,
        }}
      />
    ))}
  </div>
);

export const Desktop: FC<Props> = ({frame, accent}) => {
  const driftX = Math.sin(frame / 340) * 26;
  const driftY = Math.cos(frame / 420) * 18;
  const pulse = 0.5 + 0.5 * Math.sin(frame / 90);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background:
          'linear-gradient(135deg, #070A12 0%, #0A1020 38%, #101328 68%, #0A0C16 100%)',
        fontFamily: UI_FONT,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: -260 + driftX,
          top: -320 + driftY,
          width: 1180,
          height: 900,
          borderRadius: '50%',
          background:
            'radial-gradient(ellipse at center, rgba(34,105,255,0.34) 0%, rgba(34,105,255,0.10) 44%, rgba(34,105,255,0) 72%)',
          filter: 'blur(30px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -300 - driftX,
          top: -260 - driftY,
          width: 1220,
          height: 980,
          borderRadius: '50%',
          background:
            'radial-gradient(ellipse at center, rgba(154,68,255,0.26) 0%, rgba(154,68,255,0.08) 46%, rgba(154,68,255,0) 72%)',
          filter: 'blur(38px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 380,
          top: 560 + driftY,
          width: 1260,
          height: 620,
          borderRadius: '50%',
          background:
            'radial-gradient(ellipse at center, rgba(0,190,190,0.13) 0%, rgba(0,190,190,0.02) 52%, rgba(0,190,190,0) 74%)',
          filter: 'blur(40px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: -260 - 40 * pulse,
          width: 1500,
          height: 760,
          transform: 'translateX(-50%)',
          borderRadius: '50%',
          background: `radial-gradient(ellipse at center, ${alpha(
            accent,
            0.22,
          )} 0%, ${alpha(accent, 0.05)} 44%, ${alpha(accent, 0)} 72%)`,
          filter: 'blur(36px)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.028) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.028) 1px, transparent 1px)',
          backgroundSize: '72px 72px',
          WebkitMaskImage:
            'radial-gradient(ellipse at 50% 38%, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.25) 48%, rgba(0,0,0,0) 76%)',
          maskImage:
            'radial-gradient(ellipse at 50% 38%, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.25) 48%, rgba(0,0,0,0) 76%)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          right: -140,
          top: 250,
          width: 640,
          height: 640,
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.045)',
          boxShadow: '0 0 120px rgba(120,140,255,0.08) inset',
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -40,
          top: 350,
          width: 440,
          height: 440,
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.035)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: 62,
          top: 188,
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        {[
          {name: 'Projects', Icon: Folder, tint: '#F0C86E'},
          {name: 'Q4-designs.pdf', Icon: FileText, tint: '#FF6B6B'},
          {name: 'wallpapers.zip', Icon: FileArchive, tint: '#FFC857'},
        ].map(({name, Icon, tint}) => (
          <div
            key={name}
            style={{
              width: 96,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <div
              style={{
                width: 46,
                height: 46,
                borderRadius: 12,
                background: 'rgba(255,255,255,0.055)',
                border: '1px solid rgba(255,255,255,0.07)',
                backdropFilter: 'blur(10px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 20px rgba(0,0,0,0.22)',
              }}
            >
              <Icon size={22} color={tint} strokeWidth={1.6} />
            </div>
            <span
              style={{
                fontSize: 11,
                fontWeight: 400,
                color: alpha('#FFFFFF', 0.55),
                letterSpacing: 0.1,
                whiteSpace: 'nowrap',
                textShadow: '0 1px 4px rgba(0,0,0,0.6)',
              }}
            >
              {name}
            </span>
          </div>
        ))}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 1436,
          top: 744,
          width: 372,
          borderRadius: 14,
          background: 'rgba(14,18,28,0.62)',
          border: '1px solid rgba(255,255,255,0.07)',
          backdropFilter: 'blur(20px)',
          boxShadow: '0 22px 52px rgba(0,0,0,0.45)',
          padding: '13px 16px 14px',
          fontFamily: UI_FONT,
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 7}}>
          <Folder size={14} color="#F0C86E" strokeWidth={1.8} />
          <span style={{fontSize: 12.5, fontWeight: 600, color: alpha('#FFFFFF', 0.88)}}>
            Downloads
          </span>
          <span
            style={{
              marginLeft: 'auto',
              fontSize: 10,
              fontWeight: 400,
              color: alpha('#FFFFFF', 0.4),
            }}
          >
            3 items
          </span>
        </div>
        <div style={{marginTop: 10, display: 'flex', flexDirection: 'column', gap: 2}}>
          {[
            {label: 'PDF', name: 'Q4-designs.pdf', size: '2.4 MB', tint: '#FF6B6B'},
            {label: 'PNG', name: 'island-mockup.png', size: '1.1 MB', tint: '#6BD5A0'},
            {label: 'ZIP', name: 'wallpapers.zip', size: '8.6 MB', tint: '#FFC857'},
          ].map((file) => (
            <div
              key={file.name}
              style={{
                height: 42,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '0 6px',
                borderRadius: 9,
                background: 'rgba(255,255,255,0.025)',
              }}
            >
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 7,
                  background: file.tint,
                  color: 'rgba(0,0,0,0.78)',
                  fontSize: 7.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {file.label}
              </div>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: alpha('#FFFFFF', 0.88),
                  whiteSpace: 'nowrap',
                }}
              >
                {file.name}
              </span>
              <span
                style={{
                  marginLeft: 'auto',
                  fontSize: 10.5,
                  fontWeight: 400,
                  color: alpha('#FFFFFF', 0.38),
                  whiteSpace: 'nowrap',
                }}
              >
                {file.size}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 24,
          bottom: 12,
          height: 40,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '0 14px',
          borderRadius: 20,
          background: 'rgba(20,24,34,0.35)',
          border: '1px solid rgba(255,255,255,0.05)',
          backdropFilter: 'blur(16px)',
          color: alpha('#FFFFFF', 0.75),
        }}
      >
        <CloudSun size={19} strokeWidth={1.7} />
        <span style={{fontSize: 13, fontWeight: 500}}>18°</span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 400,
            color: alpha('#FFFFFF', 0.42),
          }}
        >
          Partly cloudy
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 8,
          transform: 'translateX(-50%)',
          height: 46,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '0 10px',
          borderRadius: 12,
          background: 'rgba(18,21,30,0.55)',
          border: '1px solid rgba(255,255,255,0.055)',
          backdropFilter: 'blur(26px) saturate(150%)',
          boxShadow: '0 8px 34px rgba(0,0,0,0.35)',
        }}
      >
        <TaskbarIcon active>
          <StartLogo />
        </TaskbarIcon>
        <TaskbarIcon>
          <Search size={20} color={alpha('#FFFFFF', 0.72)} strokeWidth={1.7} />
        </TaskbarIcon>
        <TaskbarIcon>
          <LayoutGrid size={20} color={alpha('#FFFFFF', 0.72)} strokeWidth={1.7} />
        </TaskbarIcon>
        <div
          style={{
            width: 1,
            height: 22,
            margin: '0 5px',
            background: alpha('#FFFFFF', 0.08),
          }}
        />
        <TaskbarIcon active>
          <Folder size={20} color={alpha('#FFFFFF', 0.78)} strokeWidth={1.7} />
        </TaskbarIcon>
        <TaskbarIcon active>
          <Music2 size={20} color={alpha('#FFFFFF', 0.78)} strokeWidth={1.7} />
        </TaskbarIcon>
        <TaskbarIcon>
          <Code2 size={20} color={alpha('#FFFFFF', 0.72)} strokeWidth={1.7} />
        </TaskbarIcon>
        <TaskbarIcon>
          <Terminal size={20} color={alpha('#FFFFFF', 0.72)} strokeWidth={1.7} />
        </TaskbarIcon>
        <TaskbarIcon>
          <Settings size={20} color={alpha('#FFFFFF', 0.72)} strokeWidth={1.7} />
        </TaskbarIcon>
      </div>

      <div
        style={{
          position: 'absolute',
          right: 22,
          bottom: 10,
          height: 42,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '0 12px',
          borderRadius: 10,
          background: 'rgba(18,21,30,0.4)',
          backdropFilter: 'blur(16px)',
        }}
      >
        <ChevronUp size={14} color={alpha('#FFFFFF', 0.55)} strokeWidth={2} />
        <Wifi size={16} color={alpha('#FFFFFF', 0.7)} strokeWidth={1.8} />
        <Volume2 size={16} color={alpha('#FFFFFF', 0.7)} strokeWidth={1.8} />
        <BatteryFull size={18} color={alpha('#FFFFFF', 0.7)} strokeWidth={1.8} />
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            marginLeft: 2,
            lineHeight: 1.15,
          }}
        >
          <span style={{fontSize: 12.5, fontWeight: 500, color: alpha('#FFFFFF', 0.86)}}>
            21:41
          </span>
          <span style={{fontSize: 10.5, fontWeight: 400, color: alpha('#FFFFFF', 0.5)}}>
            02-12-2026
          </span>
        </div>
      </div>
    </div>
  );
};
