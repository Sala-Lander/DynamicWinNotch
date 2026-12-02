/** Island-internal geometry, in the app's 480x200 logical pixel space. */
export const EXPANDED_W = 452;
export const EXPANDED_H = 172;
export const COLLAPSED_W = 184;
export const COLLAPSED_H = 32;
export const PEEK_W = 300;
export const PEEK_H = 44;
export const LAUNCHER_H = 252;
export const GAME_W = 404;
export const GAME_H = 22;

export const TAB_X = 80;
export const TAB_Y = 10;
export const TAB_W = 44;
export const TAB_H = 24;
export const TAB_GAP = 2;
export const TAB_STEP = TAB_W + TAB_GAP;

export const CONTENT_X = 18;
export const CONTENT_Y = 46;
export const CONTENT_W = EXPANDED_W - CONTENT_X * 2;
export const CONTENT_H = EXPANDED_H - CONTENT_Y - 14;

export const PIN_X = EXPANDED_W - 18 - 24;

export const TAB_LABELS = [
  'Media',
  'Clips',
  'System',
  'Timer',
  'Tasks',
  'Shelf',
  'Settings',
] as const;
