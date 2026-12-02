# Notch Island — Showcase Video

A self-contained [Remotion](https://remotion.dev) project that renders a 30-second,
1920×1080 @ 60 fps product showcase for **Notch Island / DynamicWinNotch** — the
Dynamic Island for Windows.

Everything is generated in code: desktop wallpaper, album artwork, icons, glows,
glass and film grain. No image, video or audio assets are required.

## Requirements

- Node.js 18+
- npm

The project is independently installable; it does not touch the Rust workspace.

## Run

```bash
cd showcase-video
npm install
npx remotion studio
```

The composition **NotchIslandShowcase** is selected automatically.

## Render

```bash
# H.264 MP4 (default)
npx remotion render NotchIslandShowcase out/notch-island-showcase.mp4

# ProRes 422 HQ for editing / archiving
npx remotion render NotchIslandShowcase out/notch-island-showcase.mov \
  --codec=prores --prores-profile=hq

# Single poster frame (5 s, media panel)
npx remotion still NotchIslandShowcase out/notch-island-poster.png --frame=300
```

Or use the npm scripts:

```bash
npm run render
npm run render:prores
npm run still
```

## Timeline

| Time | Act | What happens |
| ---- | --- | ------------ |
| 0–4 s | Intro | The island springs in, title card and three-word promise. |
| 4–9 s | Media & Peeks | Media transport, then a volume peek shrinks the pill. |
| 9–16 s | Productivity | Clipboard search (`#FF5733`, links, images), drag-to-shelf, system rings and timer. |
| 16–21 s | Command Launcher | `Ctrl + Alt + Space`, `20 usd in eur` conversion, then window search. |
| 21–25 s | Game Bar | Compact transparent overlay: FPS, 1% low, frame time, CPU/GPU, ping. |
| 25–30 s | Outro | Feature badges, GitHub link, fade to black. |

## Project layout

```
showcase-video/
├─ package.json
├─ tsconfig.json
├─ remotion.config.ts
└─ src/
   ├─ index.ts          # entry point, font imports
   ├─ Root.tsx          # composition registration
   ├─ Showcase.tsx      # master timeline + island state driver
   ├─ timeline.ts       # frame map, springs, typewriter helpers
   ├─ theme.ts          # palette, fonts, color helpers
   ├─ layout.ts         # native island geometry (452×172 etc.)
   ├─ components/
   │  ├─ Desktop.tsx         # wallpaper, glows, taskbar
   │  ├─ Island.tsx          # persistent shell + layer router
   │  ├─ TabBar.tsx          # 7 tabs + sliding highlight
   │  ├─ CollapsedContent.tsx# collapsed media pill + volume peek
   │  ├─ MediaPage.tsx       # media transport
   │  ├─ ClipboardPage.tsx   # live clipboard search
   │  ├─ ShelfPage.tsx       # drop zone + file tiles
   │  ├─ SystemPage.tsx      # CPU/GPU/RAM/battery rings + network
   │  ├─ TimerPage.tsx       # countdown ring
   │  ├─ LauncherPanel.tsx   # calculator / web / clipboard / windows
   │  ├─ GameBar.tsx         # FPS overlay chips
   │  ├─ DragCursor.tsx      # file drag animation
   │  ├─ IntroTitle.tsx / OutroCard.tsx / SceneCaption.tsx
   │  ├─ Keycaps.tsx / Chrome.tsx / RingGauge.tsx / EqBars.tsx
   │  └─ AlbumArt.tsx
   └─ scenes/            # per-act screen-space overlays
      ├─ IntroScene.tsx
      ├─ MediaScene.tsx
      ├─ ProductivityScene.tsx
      ├─ LauncherScene.tsx
      ├─ GameScene.tsx
      └─ OutroScene.tsx
```

## Design notes

- **One persistent island.** The shell is not re-mounted per scene. Width, height
  and the active tab are driven by chained springs (`springSeries`) from
  `timeline.ts`, so every size change is continuous and physically damped.
- **Native coordinates.** Everything inside the island is laid out in the app's
  own 480 px logical space (`452×172`, `184×32`, `300×44`, `404×22`), then the
  whole island is scaled by `SCALE = 2.3` for the 1080p frame.
- **Spring presets** mirror the Rust app's motion: firm for width, slightly
  bouncier for height, snappy for tab highlights and tile pops.
- **Accent shift.** A single `interpolateColors` ramp moves the accent from cyan
  (media) → vermilion (clipboard) → green (shelf) → orange (timer) → violet
  (launcher) → green (game) → cyan (outro).
- **Fonts** are bundled via `@fontsource` (`Inter`, `JetBrains Mono`) with a
  `delayRender` guard so the first frame never renders a fallback face.

## License

MIT — same as Notch Island.
