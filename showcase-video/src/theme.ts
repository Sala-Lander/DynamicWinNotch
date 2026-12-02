export const C = {
  bg: '#05070C',
  bgSoft: '#080B14',
  island: '#0D0D0F',
  white: '#FFFFFF',
  green: '#30D158',
  orange: '#FF9F0A',
  red: '#FF453A',
  cyan: '#5AC8FA',
  purple: '#BF5AF2',
  blue: '#0A84FF',
  clipboard: '#FF5733',
  shelf: '#6BD5A0',
  timer: '#FF9F0A',
  launcher: '#BF5AF2',
  game: '#30D158',
  pdf: '#FF6B6B',
  img: '#6BD5A0',
  zip: '#FFC857',
  link: '#78BEFF',
  folder: '#F0C86E',
} as const;

export const UI_FONT =
  '"Segoe UI Variable Text", "Segoe UI", "Inter", system-ui, -apple-system, sans-serif';

export const DISPLAY_FONT =
  '"Inter", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';

export const MONO_FONT =
  '"JetBrains Mono", "Cascadia Code", "SFMono-Regular", Consolas, monospace';

/** Convert #RRGGBB, #RGB, rgb() or rgba() to an rgba() string. */
export const alpha = (color: string, a: number): string => {
  const clamped = Math.max(0, Math.min(1, a));
  if (color.startsWith('rgb')) {
    const nums = color
      .slice(color.indexOf('(') + 1, color.lastIndexOf(')'))
      .split(',')
      .map((part) => Number.parseFloat(part.trim()));
    const [r, g, b] = nums;
    return `rgba(${Math.round(r) || 0}, ${Math.round(g) || 0}, ${
      Math.round(b) || 0
    }, ${clamped})`;
  }
  const raw = color.replace('#', '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : raw;
  const value = Number.parseInt(full, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
};

export const mixHex = (a: string, b: string, t: number): string => {
  const parse = (hex: string) => {
    const raw = hex.replace('#', '');
    const value = Number.parseInt(raw, 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  };
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const k = Math.max(0, Math.min(1, t));
  const to = (x: number) => Math.round(x).toString(16).padStart(2, '0');
  return `#${to(ar + (br - ar) * k)}${to(ag + (bg - ag) * k)}${to(ab + (bb - ab) * k)}`;
};
