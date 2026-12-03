//! Geometry and hit-testing. Everything here is in *logical* pixels (480 x 200 window);
//! the renderer multiplies by the DPI scale. No OS calls, so it is unit-tested.

use crate::settings;
use crate::shelf;

#[derive(Clone, Copy, Debug, PartialEq, Default)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

impl Rect {
    pub const fn new(x: f32, y: f32, w: f32, h: f32) -> Self {
        Self { x, y, w, h }
    }
    pub fn right(&self) -> f32 {
        self.x + self.w
    }
    pub fn bottom(&self) -> f32 {
        self.y + self.h
    }
    pub fn cx(&self) -> f32 {
        self.x + self.w * 0.5
    }
    pub fn cy(&self) -> f32 {
        self.y + self.h * 0.5
    }
    pub fn contains(&self, px: f32, py: f32) -> bool {
        px >= self.x && px < self.right() && py >= self.y && py < self.bottom()
    }
    pub fn inflate(&self, d: f32) -> Rect {
        Rect::new(self.x - d, self.y - d, self.w + 2.0 * d, self.h + 2.0 * d)
    }
    pub fn inflate_xy(&self, dx: f32, dy: f32) -> Rect {
        Rect::new(self.x - dx, self.y - dy, self.w + 2.0 * dx, self.h + 2.0 * dy)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tab {
    Media,
    Clipboard,
    System,
    Timer,
    Tasks,
    Agenda,
    Shelf,
    Settings,
}

pub const TAB_COUNT: usize = 8;

impl Tab {
    pub const ALL: [Tab; TAB_COUNT] = [
        Tab::Media,
        Tab::Clipboard,
        Tab::System,
        Tab::Timer,
        Tab::Tasks,
        Tab::Agenda,
        Tab::Shelf,
        Tab::Settings,
    ];

    pub fn index(self) -> usize {
        self as usize
    }
    pub fn from_index(i: usize) -> Tab {
        Self::ALL[i.min(TAB_COUNT - 1)]
    }
    pub fn label(self) -> &'static str {
        match self {
            Tab::Media => "Media",
            Tab::Clipboard => "Clipboard",
            Tab::System => "System",
            Tab::Timer => "Timer",
            Tab::Tasks => "Tasks",
            Tab::Agenda => "Agenda",
            Tab::Shelf => "Shelf",
            Tab::Settings => "Settings",
        }
    }
    /// Label that fits the narrow tab buttons.
    pub fn short(self) -> &'static str {
        match self {
            Tab::Clipboard => "Clips",
            other => other.label(),
        }
    }
    pub fn parse(s: &str) -> Option<Tab> {
        match s.trim().to_ascii_lowercase().as_str() {
            "media" => Some(Tab::Media),
            "clipboard" | "clip" => Some(Tab::Clipboard),
            "system" | "sys" => Some(Tab::System),
            "timer" => Some(Tab::Timer),
            "tasks" | "task" | "todo" => Some(Tab::Tasks),
            "agenda" | "calendar" => Some(Tab::Agenda),
            "shelf" => Some(Tab::Shelf),
            "settings" | "prefs" => Some(Tab::Settings),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Style {
    /// Fused to the top screen edge with concave "ears", like a hardware notch.
    Notch,
    /// A free-floating pill, 8 px below the top edge.
    Island,
}

pub const WIN_W: f32 = 480.0;
pub const WIN_H: f32 = 200.0;

/// Pill sizes (w, h) for the three modes.
pub const COLLAPSED: (f32, f32) = (184.0, 32.0);
pub const PEEK: (f32, f32) = (300.0, 44.0);
pub const EXPANDED: (f32, f32) = (452.0, 172.0);

pub const ROW_H: f32 = 28.0;
pub const VISIBLE_ROWS: usize = 4;
/// Clipboard rows visible at once: one fewer than `VISIBLE_ROWS` to leave room for the search box.
pub const CLIP_VISIBLE_ROWS: usize = 3;
/// Height of the clipboard search box plus the gap before the first row.
pub const CLIP_LIST_OFFSET: f32 = 28.0;

/// Size of the tiny always-click-through bar shown instead of the pill in "game bar" mode.
pub const GAME_BAR: (f32, f32) = (150.0, 22.0);

/// The game bar, centred at the top edge (it never uses `Style`: it is flush with the edge
/// either way, since nothing should draw attention by floating).
pub fn game_bar_rect() -> Rect {
    game_bar_rect_w(GAME_BAR.0)
}

/// The game bar grown to fit `w` px of readouts (never narrower than `GAME_BAR`).
pub fn game_bar_rect_w(w: f32) -> Rect {
    let w = w.clamp(GAME_BAR.0, WIN_W - 8.0);
    Rect::new((WIN_W - w) * 0.5, 0.0, w, GAME_BAR.1)
}

pub fn margin_top(style: Style) -> f32 {
    match style {
        Style::Notch => 0.0,
        Style::Island => 8.0,
    }
}

/// A pill of size (w, h), centred horizontally in the window.
pub fn pill_rect(style: Style, w: f32, h: f32) -> Rect {
    Rect::new((WIN_W - w) * 0.5, margin_top(style), w, h)
}

/// Positions of every control in the fully expanded pill.
#[derive(Clone, Copy, Debug)]
pub struct Geo {
    pub pill: Rect,
    pub tabs: [Rect; TAB_COUNT],
    pub pin: Rect,
    pub clear: Rect,
    pub content: Rect,
    /// Clipboard search box; the row list starts below it.
    pub search: Rect,
    // media page
    pub art: Rect,
    pub text_x: f32,
    pub text_w: f32,
    pub title_y: f32,
    pub artist_y: f32,
    pub bar: Rect,
    pub time_y: f32,
    pub prev: Rect,
    pub play: Rect,
    pub next: Rect,
    // system page
    pub ring_y: f32,
    pub ring_r: f32,
    pub col_w: f32,
    /// Baseline of the network-speed text row under the four system rings.
    pub net_y: f32,
    // timer page
    pub t_ring: Rect,
    pub t_presets: [Rect; 5],
    pub t_minus: Rect,
    pub t_toggle: Rect,
    pub t_plus: Rect,
    pub t_reset: Rect,
}

/// Preset durations (minutes) of the timer chips.
pub const TIMER_PRESETS: [u32; 5] = [1, 5, 10, 25, 45];

/// Right edge of the controls in a settings row.
pub fn settings_ctl_right(content: Rect) -> f32 {
    content.right() - 8.0
}

/// Width of the month planner's day panel on the right of the grid.
pub const AGENDA_PANEL_W: f32 = 126.0;

/// Places of the Agenda tab's month planner: the grid on the left (seven Monday-first columns,
/// as many rows as the month needs) and the selected day's panel on the right.
#[derive(Clone, Copy, Debug)]
pub struct AgendaGeo {
    pub prev: Rect,
    pub next: Rect,
    pub cells: [Rect; 42],
    /// The rounded card on the right; clicking it opens the full day list.
    pub panel: Rect,
}

pub fn agenda_geo(content: Rect, weeks: usize) -> AgendaGeo {
    let panel = Rect::new(content.right() - AGENDA_PANEL_W, content.y, AGENDA_PANEL_W, content.h);
    let grid_w = (content.w - AGENDA_PANEL_W - 12.0).max(7.0 * 14.0);
    let top = content.y + 30.0;
    let rows = weeks.clamp(4, 6) as f32;
    let h = ((content.bottom() - top) / rows).max(8.0);
    let w = grid_w / 7.0;
    let mut cells = [Rect::new(0.0, 0.0, 0.0, 0.0); 42];
    for (i, cell) in cells.iter_mut().enumerate() {
        let (row, col) = (i / 7, i % 7);
        *cell = Rect::new(content.x + col as f32 * w, top + row as f32 * h, w, h);
    }
    AgendaGeo {
        prev: Rect::new(content.x + grid_w - 42.0, content.y, 18.0, 16.0),
        next: Rect::new(content.x + grid_w - 20.0, content.y, 18.0, 16.0),
        cells,
        panel,
    }
}

/// Width of the Shelf tab's Nearby rail (discovered LocalSend devices).
pub const NEARBY_W: f32 = 150.0;

/// The Shelf tab split into its file column and the Nearby rail on the right.
pub fn shelf_split(content: Rect) -> (Rect, Rect) {
    let rail = Rect::new(content.right() - NEARBY_W, content.y, NEARBY_W, content.h);
    let left = Rect::new(content.x, content.y, (content.w - NEARBY_W - 10.0).max(120.0), content.h);
    (left, rail)
}

/// Places inside the Nearby rail: the header row and two device rows (the transfer sits below).
#[derive(Clone, Copy, Debug)]
pub struct NearbyGeo {
    pub area: Rect,
    pub rows: [Rect; 2],
}

pub fn nearby_geo(content: Rect) -> NearbyGeo {
    let (_, area) = shelf_split(content);
    let row = |i: usize| Rect::new(area.x, area.y + 16.0 + i as f32 * 34.0, area.w, 30.0);
    NearbyGeo { area, rows: [row(0), row(1)] }
}

/// The incoming-transfer card on the Shelf tab: the sender, its file count / size, and the two
/// answers. It covers the tile strip while a transfer is waiting.
#[derive(Clone, Copy, Debug)]
pub struct AskGeo {
    pub card: Rect,
    pub accept: Rect,
    pub decline: Rect,
}

pub fn ask_geo(content: Rect) -> AskGeo {
    let (left, _) = shelf_split(content);
    let card = Rect::new(left.x, left.y, left.w, left.h - 6.0);
    let (bw, bh) = (86.0, 22.0);
    let by = card.bottom() - bh - 6.0;
    AskGeo {
        card,
        accept: Rect::new(card.x + 8.0, by, bw, bh),
        decline: Rect::new(card.right() - bw - 8.0, by, bw, bh),
    }
}

/// The "Connect Google" button shown while the Agenda has no usable calendar.
pub fn agenda_connect_rect(content: Rect) -> Rect {
    Rect::new(content.x + 18.0, content.y + 62.0, 138.0, 26.0)
}

pub fn geo(style: Style) -> Geo {
    let p = pill_rect(style, EXPANDED.0, EXPANDED.1);
    // The strip is centred in the pill; the header slot (Clear / Back / timer mode) sits in the
    // free space to its left and the pin in the free space to its right.
    let (tab_w, gap) = (38.0, 1.0);
    let strip = TAB_COUNT as f32 * tab_w + (TAB_COUNT - 1) as f32 * gap;
    let x0 = p.x + (p.w - strip) * 0.5;
    let ty = p.y + 10.0;
    let mut tabs = [Rect::default(); TAB_COUNT];
    for (i, t) in tabs.iter_mut().enumerate() {
        *t = Rect::new(x0 + i as f32 * (tab_w + gap), ty, tab_w, 24.0);
    }
    let content = Rect::new(p.x + 18.0, p.y + 46.0, p.w - 36.0, p.h - 46.0 - 14.0);
    let search = Rect::new(content.x, content.y, content.w, 24.0);
    let art = Rect::new(content.x, content.y + 10.0, 92.0, 92.0);
    let text_x = art.right() + 16.0;
    let text_w = content.right() - text_x;
    let cx = text_x + text_w * 0.5;
    let cy = content.y + 88.0;

    // Timer page: ring on the left, preset chips and transport buttons on the right.
    let rx = content.x + 128.0;
    let mut t_presets = [Rect::default(); 5];
    for (i, r) in t_presets.iter_mut().enumerate() {
        *r = Rect::new(rx + i as f32 * 58.0, content.y + 8.0, 52.0, 26.0);
    }
    let by = content.y + 52.0;
    Geo {
        pill: p,
        tabs,
        pin: Rect::new(p.right() - 18.0 - 24.0, ty, 24.0, 24.0),
        clear: Rect::new(p.x + 14.0, ty, 52.0, 24.0),
        content,
        search,
        art,
        text_x,
        text_w,
        title_y: content.y + 20.0,
        artist_y: content.y + 38.0,
        bar: Rect::new(text_x, content.y + 48.0, text_w, 5.0),
        time_y: content.y + 66.0,
        prev: Rect::new(cx - 56.0 - 14.0, cy - 14.0, 28.0, 28.0),
        play: Rect::new(cx - 17.0, cy - 17.0, 34.0, 34.0),
        next: Rect::new(cx + 56.0 - 14.0, cy - 14.0, 28.0, 28.0),
        ring_y: content.y + 30.0,
        ring_r: 21.0,
        col_w: content.w / 4.0,
        net_y: content.y + content.h - 9.0,
        t_ring: Rect::new(content.x + 8.0, content.y + 8.0, 96.0, 96.0),
        t_presets,
        t_minus: Rect::new(rx, by, 34.0, 32.0),
        t_toggle: Rect::new(rx + 42.0, by, 104.0, 32.0),
        t_plus: Rect::new(rx + 154.0, by, 34.0, 32.0),
        t_reset: Rect::new(rx + 196.0, by, 62.0, 32.0),
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Hit {
    None,
    /// Inside the pill but not on a control.
    Body,
    Tab(usize),
    Pin,
    Clear,
    Prev,
    Play,
    Next,
    /// Progress bar; payload is the fraction 0..=1.
    Seek(f32),
    /// Clipboard row: a position in the *currently displayed* (filtered) list, not necessarily
    /// an absolute index into the history - the caller maps it back using the same filter.
    Row(usize),
    /// Settings control: (position in the current page's rows, sub-control index, see
    /// `settings::sub_rects`).
    Set(usize, u8),
    /// Settings home page: category card `i` (`settings::Cat::ALL`).
    Cat(u8),
    /// "Back" to the Settings home page (sits in the header's left slot).
    Back,
    /// Shelf tile `i` (click opens it, press-and-move drags it out).
    Tile(usize),
    /// The remove button of shelf tile `i`.
    TileX(usize),
    /// Agenda header: opens / closes the month planner.
    AgendaMonth,
    /// Agenda month planner: previous / next month.
    AgendaPrev,
    AgendaNext,
    /// Agenda month planner day cell (index into the 42-cell grid).
    AgendaDay(usize),
    /// The month planner's day panel: opens that day's full list.
    AgendaOpenDay,
    /// Accept / decline an incoming Nearby transfer.
    AskAccept,
    AskDecline,
    /// "Connect Google" in the Agenda tab.
    AgendaConnect,
    Preset(usize),
    TimerMinus,
    TimerToggle,
    TimerPlus,
    TimerReset,
    /// Clipboard search box, or the add field of the Tasks tab.
    Search,
    /// Task row `i` (a click ticks it).
    TaskRow(usize),
    /// The remove button of task row `i`.
    TaskX(usize),
}

/// Width of the remove button at the right end of a task row.
pub const TASK_X_W: f32 = 26.0;

/// `scroll` is the clipboard / settings-list scroll position in rows (fractional while
/// animating); `page` says what the Settings tab currently shows.
/// For the Shelf tab `scroll` is the strip position in tiles and `rows` the item count.
pub fn hit_test(g: &Geo, tab: Tab, x: f32, y: f32, scroll: f32, rows: usize, page: &settings::Page) -> Hit {
    if !g.pill.contains(x, y) {
        return Hit::None;
    }
    if g.pin.inflate(2.0).contains(x, y) {
        return Hit::Pin;
    }
    if matches!(tab, Tab::Clipboard | Tab::Timer) && g.clear.contains(x, y) {
        return Hit::Clear;
    }
    if matches!(tab, Tab::Shelf | Tab::Tasks) && rows > 0 && g.clear.contains(x, y) {
        return Hit::Clear;
    }
    if tab == Tab::Settings && page.cat.is_some() && g.clear.contains(x, y) {
        return Hit::Back;
    }
    for (i, t) in g.tabs.iter().enumerate() {
        if t.inflate_xy(2.0, 3.0).contains(x, y) {
            return Hit::Tab(i);
        }
    }
    match tab {
        Tab::Media => {
            if g.play.inflate(3.0).contains(x, y) {
                return Hit::Play;
            }
            if g.prev.inflate(4.0).contains(x, y) {
                return Hit::Prev;
            }
            if g.next.inflate(4.0).contains(x, y) {
                return Hit::Next;
            }
            if g.bar.inflate_xy(0.0, 8.0).contains(x, y) {
                return Hit::Seek(((x - g.bar.x) / g.bar.w).clamp(0.0, 1.0));
            }
        }
        Tab::Clipboard => {
            if g.search.inflate(2.0).contains(x, y) {
                return Hit::Search;
            }
            let list_y = g.content.y + CLIP_LIST_OFFSET;
            if y >= list_y && x >= g.content.x && x < g.content.right() {
                let idx = (scroll + (y - list_y) / ROW_H).floor();
                if idx >= 0.0 && (idx as usize) < rows {
                    return Hit::Row(idx as usize);
                }
            }
        }
        Tab::Settings => match settings::page_hit(page, g.content, scroll, x, y) {
            Some(settings::PageHit::Cat(i)) => return Hit::Cat(i as u8),
            Some(settings::PageHit::Row(i, sub)) => return Hit::Set(i, sub as u8),
            None => {}
        },
        Tab::Timer => {
            for (i, r) in g.t_presets.iter().enumerate() {
                if r.contains(x, y) {
                    return Hit::Preset(i);
                }
            }
            if g.t_toggle.contains(x, y) || g.t_ring.contains(x, y) {
                return Hit::TimerToggle;
            }
            if g.t_minus.contains(x, y) {
                return Hit::TimerMinus;
            }
            if g.t_plus.contains(x, y) {
                return Hit::TimerPlus;
            }
            if g.t_reset.contains(x, y) {
                return Hit::TimerReset;
            }
        }
        Tab::Shelf => match shelf::tile_hit(shelf_split(g.content).0, rows, scroll, x, y) {
            Some(shelf::TileHit::Item(i)) => return Hit::Tile(i),
            Some(shelf::TileHit::Remove(i)) => return Hit::TileX(i),
            None => {}
        },
        Tab::Tasks => {
            if g.search.inflate(2.0).contains(x, y) {
                return Hit::Search;
            }
            let list_y = g.content.y + CLIP_LIST_OFFSET;
            if y >= list_y && x >= g.content.x && x < g.content.right() {
                let idx = (scroll + (y - list_y) / ROW_H).floor();
                if idx >= 0.0 && (idx as usize) < rows {
                    let i = idx as usize;
                    return if x >= g.content.right() - TASK_X_W { Hit::TaskX(i) } else { Hit::TaskRow(i) };
                }
            }
        }
        Tab::System | Tab::Agenda => {}
    }
    Hit::Body
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expanded_pill_fits_window_with_overshoot_room() {
        for style in [Style::Notch, Style::Island] {
            let g = geo(style);
            assert!(g.pill.x >= 10.0 && g.pill.right() <= WIN_W - 10.0);
            // 8% spring overshoot of the growth must still fit vertically.
            let grow = EXPANDED.1 - COLLAPSED.1;
            assert!(g.pill.y + EXPANDED.1 + 0.08 * grow <= WIN_H);
        }
    }

    #[test]
    fn tabs_hit() {
        let g = geo(Style::Notch);
        for i in 0..TAB_COUNT {
            let t = g.tabs[i];
            assert_eq!(hit_test(&g, Tab::Media, t.cx(), t.cy(), 0.0, 0, &home()), Hit::Tab(i));
        }
    }

    #[test]
    fn media_controls_hit() {
        let g = geo(Style::Island);
        assert_eq!(hit_test(&g, Tab::Media, g.play.cx(), g.play.cy(), 0.0, 0, &home()), Hit::Play);
        assert_eq!(hit_test(&g, Tab::Media, g.prev.cx(), g.prev.cy(), 0.0, 0, &home()), Hit::Prev);
        assert_eq!(hit_test(&g, Tab::Media, g.next.cx(), g.next.cy(), 0.0, 0, &home()), Hit::Next);
        match hit_test(&g, Tab::Media, g.bar.x + g.bar.w * 0.25, g.bar.cy(), 0.0, 0, &home()) {
            Hit::Seek(f) => assert!((f - 0.25).abs() < 1e-3),
            other => panic!("{other:?}"),
        }
        // Controls are not active on other tabs.
        assert_eq!(hit_test(&g, Tab::System, g.play.cx(), g.play.cy(), 0.0, 0, &home()), Hit::Body);
    }

    #[test]
    fn clipboard_rows_follow_scroll() {
        let g = geo(Style::Notch);
        let y0 = g.content.y + CLIP_LIST_OFFSET + 3.0;
        assert_eq!(hit_test(&g, Tab::Clipboard, g.content.cx(), y0, 0.0, 10, &home()), Hit::Row(0));
        assert_eq!(hit_test(&g, Tab::Clipboard, g.content.cx(), y0 + ROW_H, 0.0, 10, &home()), Hit::Row(1));
        assert_eq!(hit_test(&g, Tab::Clipboard, g.content.cx(), y0, 2.0, 10, &home()), Hit::Row(2));
        // Past the last item.
        assert_eq!(hit_test(&g, Tab::Clipboard, g.content.cx(), y0 + ROW_H * 3.0, 0.0, 2, &home()), Hit::Body);
        // The search box sits above the list.
        assert_eq!(hit_test(&g, Tab::Clipboard, g.search.cx(), g.search.cy(), 0.0, 10, &home()), Hit::Search);
        // Clear button doubles as the Timer mode toggle, but exists nowhere else.
        assert_eq!(hit_test(&g, Tab::Clipboard, g.clear.cx(), g.clear.cy(), 0.0, 3, &home()), Hit::Clear);
        assert_eq!(hit_test(&g, Tab::Timer, g.clear.cx(), g.clear.cy(), 0.0, 3, &home()), Hit::Clear);
        assert_eq!(hit_test(&g, Tab::Media, g.clear.cx(), g.clear.cy(), 0.0, 3, &home()), Hit::Body);
    }

    #[test]
    fn task_rows_split_into_tick_and_remove() {
        let g = geo(Style::Notch);
        let y0 = g.content.y + CLIP_LIST_OFFSET + 3.0;
        let hit = |x: f32, y: f32, scroll: f32, rows: usize| hit_test(&g, Tab::Tasks, x, y, scroll, rows, &home());
        assert_eq!(hit(g.content.x + 30.0, y0, 0.0, 5), Hit::TaskRow(0));
        assert_eq!(hit(g.content.x + 30.0, y0 + ROW_H, 0.0, 5), Hit::TaskRow(1));
        assert_eq!(hit(g.content.x + 30.0, y0, 2.0, 5), Hit::TaskRow(2));
        assert_eq!(hit(g.content.right() - 5.0, y0, 0.0, 5), Hit::TaskX(0));
        assert_eq!(hit(g.content.right() - TASK_X_W - 1.0, y0, 0.0, 5), Hit::TaskRow(0));
        // past the last task, and the add field above the list
        assert_eq!(hit(g.content.x + 30.0, y0 + ROW_H * 2.0, 0.0, 2), Hit::Body);
        assert_eq!(hit(g.search.cx(), g.search.cy(), 0.0, 5), Hit::Search);
        // the header slot clears finished tasks, but only when there are tasks
        assert_eq!(hit(g.clear.cx(), g.clear.cy(), 0.0, 3), Hit::Clear);
        assert_eq!(hit(g.clear.cx(), g.clear.cy(), 0.0, 0), Hit::Body);
        // other tabs ignore the task rows
        assert_eq!(hit_test(&g, Tab::System, g.content.x + 30.0, y0, 0.0, 5, &home()), Hit::Body);
    }

    #[test]
    fn game_bar_is_centred_and_tiny() {
        let r = game_bar_rect();
        assert!((r.cx() - WIN_W * 0.5).abs() < 0.01);
        assert_eq!(r.y, 0.0);
        assert!(r.w < COLLAPSED.0 && r.h < COLLAPSED.1);
        let wide = game_bar_rect_w(9999.0);
        assert!((wide.cx() - WIN_W * 0.5).abs() < 0.01 && wide.x >= 4.0);
    }

    #[test]
    fn outside_is_none() {
        let g = geo(Style::Notch);
        assert_eq!(hit_test(&g, Tab::Media, 2.0, 2.0, 0.0, 0, &home()), Hit::None);
        assert_eq!(hit_test(&g, Tab::Media, 240.0, 199.0, 0.0, 0, &home()), Hit::None);
    }

    #[test]
    fn tab_parse() {
        assert_eq!(Tab::parse(" Clip "), Some(Tab::Clipboard));
        assert_eq!(Tab::parse("nope"), None);
        assert_eq!(Tab::from_index(9), Tab::Settings);
        assert_eq!(Tab::parse("timer"), Some(Tab::Timer));
        assert_eq!(Tab::parse("Settings"), Some(Tab::Settings));
        for (i, t) in Tab::ALL.iter().enumerate() {
            assert_eq!(t.index(), i);
            assert_eq!(Tab::from_index(i), *t);
        }
    }

    #[test]
    fn tab_strip_clear_and_pin_do_not_overlap() {
        for style in [Style::Notch, Style::Island] {
            let g = geo(style);
            assert!(g.clear.right() < g.tabs[0].x);
            assert!(g.tabs[TAB_COUNT - 1].right() < g.pin.inflate(2.0).x);
            for w in g.tabs.windows(2) {
                assert!(w[0].right() <= w[1].x);
            }
            // everything sits inside the pill
            assert!(g.tabs[0].x >= g.pill.x && g.pin.right() <= g.pill.right());
        }
    }

    #[test]
    fn timer_controls_hit_and_fit() {
        let g = geo(Style::Island);
        for (i, r) in g.t_presets.iter().enumerate() {
            assert_eq!(hit_test(&g, Tab::Timer, r.cx(), r.cy(), 0.0, 0, &home()), Hit::Preset(i));
            assert!(r.right() <= g.content.right());
        }
        assert_eq!(hit_test(&g, Tab::Timer, g.t_toggle.cx(), g.t_toggle.cy(), 0.0, 0, &home()), Hit::TimerToggle);
        assert_eq!(hit_test(&g, Tab::Timer, g.t_ring.cx(), g.t_ring.cy(), 0.0, 0, &home()), Hit::TimerToggle);
        assert_eq!(hit_test(&g, Tab::Timer, g.t_minus.cx(), g.t_minus.cy(), 0.0, 0, &home()), Hit::TimerMinus);
        assert_eq!(hit_test(&g, Tab::Timer, g.t_plus.cx(), g.t_plus.cy(), 0.0, 0, &home()), Hit::TimerPlus);
        assert_eq!(hit_test(&g, Tab::Timer, g.t_reset.cx(), g.t_reset.cy(), 0.0, 0, &home()), Hit::TimerReset);
        assert!(g.t_reset.right() <= g.content.right() && g.t_reset.bottom() <= g.content.bottom());
        // Timer controls do not exist on other tabs.
        assert_eq!(hit_test(&g, Tab::Media, g.t_reset.cx(), g.t_reset.cy(), 0.0, 0, &home()), Hit::Body);
    }

    #[test]
    fn settings_pages_hit_through_the_layout() {
        use crate::config::Config;
        use crate::settings::{Cat, Page};
        let g = geo(Style::Notch);
        let c = Config::default();
        // Home page: a card is a Cat hit, "Back" does not exist there.
        let r = settings::card_rect(g.content, 3);
        assert_eq!(hit_test(&g, Tab::Settings, r.cx(), r.cy(), 0.0, 0, &home()), Hit::Cat(3));
        assert_eq!(hit_test(&g, Tab::Settings, g.clear.cx(), g.clear.cy(), 0.0, 0, &home()), Hit::Body);
        // Category page: rows are Set hits, the header's left slot is Back.
        let page = Page::new(Some(Cat::Look), &c);
        let right = settings_ctl_right(g.content);
        for (i, &id) in page.rows.as_slice().iter().enumerate().take(VISIBLE_ROWS) {
            let (rects, count) = settings::sub_rects(settings::row(id).ctl, right, g.content.y + i as f32 * ROW_H);
            for k in 0..count {
                let rc = rects[k];
                assert_eq!(hit_test(&g, Tab::Settings, rc.cx(), rc.cy(), 0.0, 0, &page), Hit::Set(i, k as u8), "row {i} sub {k}");
            }
        }
        assert_eq!(hit_test(&g, Tab::Settings, g.clear.cx(), g.clear.cy(), 0.0, 0, &page), Hit::Back);
        // Back is a Settings-only button; tabs and the pin still win over the page.
        assert_eq!(hit_test(&g, Tab::Clipboard, g.clear.cx(), g.clear.cy(), 0.0, 3, &page), Hit::Clear);
        assert_eq!(hit_test(&g, Tab::Settings, g.tabs[0].cx(), g.tabs[0].cy(), 0.0, 0, &page), Hit::Tab(0));
        // Home-page cards do not exist on other tabs.
        assert_eq!(hit_test(&g, Tab::Media, r.cx(), r.cy(), 0.0, 0, &home()), Hit::Body);
    }

    #[test]
    fn shelf_tab_hits_tiles_and_clear() {
        let g = geo(Style::Notch);
        let t = shelf::tile_rect(g.content, 2, 0.0);
        assert_eq!(hit_test(&g, Tab::Shelf, t.cx(), t.cy(), 0.0, 3, &home()), Hit::Tile(2));
        let x = shelf::x_rect(t);
        assert_eq!(hit_test(&g, Tab::Shelf, x.cx(), x.cy(), 0.0, 3, &home()), Hit::TileX(2));
        // no tile beyond the item count; empty shelf has no Clear button
        assert_eq!(hit_test(&g, Tab::Shelf, t.cx(), t.cy(), 0.0, 2, &home()), Hit::Body);
        assert_eq!(hit_test(&g, Tab::Shelf, g.clear.cx(), g.clear.cy(), 0.0, 3, &home()), Hit::Clear);
        assert_eq!(hit_test(&g, Tab::Shelf, g.clear.cx(), g.clear.cy(), 0.0, 0, &home()), Hit::Body);
        // tiles only exist on the Shelf tab
        assert_eq!(hit_test(&g, Tab::System, t.cx(), t.cy(), 0.0, 3, &home()), Hit::Body);
    }

    #[test]
    fn tab_strip_is_centred_in_the_pill() {
        for style in [Style::Notch, Style::Island] {
            let g = geo(style);
            let left = g.tabs[0].x - g.pill.x;
            let right = g.pill.right() - g.tabs[TAB_COUNT - 1].right();
            assert!((left - right).abs() < 0.01);
        }
    }

    #[test]
    fn all_tabs_fit_between_the_header_slot_and_the_pin() {
        let g = geo(Style::Notch);
        assert_eq!(g.tabs.len(), 8);
        assert!(g.tabs[0].x > g.clear.right());
        assert!(g.tabs[TAB_COUNT - 1].right() < g.pin.x);
        for w in g.tabs.windows(2) {
            assert!(w[0].right() <= w[1].x);
        }
        assert_eq!(Tab::parse("shelf"), Some(Tab::Shelf));
        assert_eq!(Tab::Tasks.index(), 4);
        assert_eq!(Tab::Agenda.index(), 5);
        assert_eq!(Tab::Shelf.index(), 6);
        assert_eq!(Tab::parse("calendar"), Some(Tab::Agenda));
        assert_eq!(Tab::parse("Tasks"), Some(Tab::Tasks));
        assert_eq!(Tab::parse("todo"), Some(Tab::Tasks));
    }

    #[test]
    fn incoming_card_buttons_fit_the_shelf_column() {
        let g = geo(Style::Notch);
        let a = ask_geo(g.content);
        assert!(a.accept.right() <= a.decline.x, "the two answers do not overlap");
        assert!(a.accept.bottom() <= a.card.bottom() + 0.01);
        assert!(a.card.right() < nearby_geo(g.content).area.x, "the rail stays visible");
        assert!(a.card.x >= g.content.x && a.card.bottom() <= g.content.bottom());
    }

    #[test]
    fn shelf_split_leaves_room_for_tiles_and_the_rail() {
        let g = geo(Style::Notch);
        let (left, rail) = shelf_split(g.content);
        assert!(left.right() < rail.x, "a gap between the tiles and the rail");
        assert!(rail.right() <= g.content.right() + 0.01);
        assert!(left.w >= 3.0 * shelf::TILE_W + 2.0 * shelf::TILE_GAP, "three tiles fit");
        let n = nearby_geo(g.content);
        assert!(n.rows[1].bottom() <= n.area.bottom());
        assert!(n.rows.iter().all(|r| r.x >= rail.x && r.right() <= rail.right() + 0.01));
    }

    #[test]
    fn agenda_month_grid_fits_the_content() {
        for style in [Style::Notch, Style::Island] {
            let g = geo(style);
            for weeks in 4..=6 {
                let m = agenda_geo(g.content, weeks);
                assert_eq!(m.cells.len(), 42);
                assert!(m.cells[0].x >= g.content.x);
                for cell in m.cells.iter().take(weeks * 7) {
                    assert!(cell.right() <= m.panel.x - 8.0, "a gap before the day panel");
                    assert!(cell.bottom() <= g.content.bottom() + 0.01);
                }
                assert!(m.panel.right() <= g.content.right() + 0.01);
                assert!(m.panel.y >= g.content.y && m.panel.bottom() <= g.content.bottom() + 0.01);
                assert!(m.prev.right() <= m.next.x && m.next.right() <= m.panel.x);
            }
            let b = agenda_connect_rect(g.content);
            assert!(b.x >= g.content.x && b.right() <= g.content.right() && b.bottom() <= g.content.bottom());
        }
    }

    fn home() -> settings::Page {
        settings::Page::new(None, &crate::config::Config::default())
    }
}
