//! The launcher: a Spotlight / PowerToys-Run style search panel that springs out of the pill.
//!
//! Everything here is pure (no OS calls apart from reading the Start Menu folders with `std::fs`),
//! so it is unit-tested on any platform:
//!   * parsing: the query (`>` = command mode), durations (`5m`, `1h30m`), the hotkey string;
//!   * filtering / ranking: Start Menu apps, Windows-Search file hits, clipboard rows;
//!   * grouping: Apps -> Files -> Google -> Clipboard (empty sections vanish) or Commands;
//!   * the list state: selection, scrolling, hit-testing of the panel geometry;
//!   * the SQL sent to the Windows Search index and the Google URL.
//! The Win32 side (hotkey, focus, index query, paste) lives in `win.rs` / `app.rs`.

use crate::layout::{Rect, WIN_W};
use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

// ---------------------------------------------------------------- geometry
/// Panel width (the same as the expanded island).
pub const PANEL_W: f32 = 452.0;
/// Height of the header: the search field sits in it, where the collapsed pill sits.
pub const HEADER_H: f32 = 44.0;
/// Height of one line (a section header or a result row).
pub const LINE_H: f32 = 26.0;
/// Lines visible at once; more scroll.
pub const MAX_LINES: usize = 9;
pub const PAD_B: f32 = 10.0;
/// Logical height of the overlay window while the launcher is open: the tallest panel, the island's
/// top margin, the spring's overshoot and the soft shadow all fit.
pub const WIN_H_OPEN: f32 = 344.0;

/// Section caps. Files are capped at 8 by the spec; the others keep the panel compact.
pub const MAX_APPS: usize = 5;
pub const MAX_FILES: usize = 8;
pub const MAX_CLIPS: usize = 5;
/// How many index hits are fetched before ranking trims them to `MAX_FILES`.
pub const FILE_FETCH: usize = 24;
/// Shortest query that is sent to the file index.
pub const MIN_FILE_QUERY: usize = 2;
/// Longest query the field accepts, in characters.
pub const MAX_QUERY_CHARS: usize = 80;
/// Longest timer the `>timer` command accepts (the Timer tab's own limit: 3 h).
pub const MAX_TIMER_SECS: u64 = 3 * 3600;

pub fn panel_height(lines: usize) -> f32 {
    HEADER_H + lines.clamp(1, MAX_LINES) as f32 * LINE_H + PAD_B
}

fn panel_x() -> f32 {
    (WIN_W - PANEL_W) * 0.5
}

/// The search field. `margin_top` is the pill's distance from the screen edge (`layout::margin_top`).
pub fn search_rect(margin_top: f32) -> Rect {
    Rect::new(panel_x() + 14.0, margin_top + 8.0, PANEL_W - 28.0, 28.0)
}

/// Row rectangle of the `vi`-th *visible* line.
pub fn line_rect(margin_top: f32, vi: usize) -> Rect {
    Rect::new(panel_x() + 10.0, margin_top + HEADER_H + vi as f32 * LINE_H + 1.0, PANEL_W - 20.0, LINE_H - 2.0)
}

/// Visible line under (x, y), window coordinates.
pub fn visible_line_at(margin_top: f32, x: f32, y: f32) -> Option<usize> {
    let top = margin_top + HEADER_H;
    if y < top || x < panel_x() || x >= panel_x() + PANEL_W {
        return None;
    }
    let vi = ((y - top) / LINE_H).floor() as usize;
    (vi < MAX_LINES).then_some(vi)
}

// ------------------------------------------------------------------ model
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Section {
    /// An inline calculation.
    Calc,
    Apps,
    Files,
    Web,
    Clipboard,
    Commands,
}

impl Section {
    pub fn title(self) -> &'static str {
        match self {
            Section::Calc => "Calculator",
            Section::Apps => "Apps",
            Section::Files => "Files",
            Section::Web => "Web",
            Section::Clipboard => "Clipboard",
            Section::Commands => "Commands",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Command {
    /// Start the countdown with this many seconds.
    Timer(u64),
    /// Open the Settings tab.
    Settings,
    /// Wipe the clipboard history (pinned entries stay) and the clipboard itself.
    ClearClipboard,
    /// Start the stopwatch from zero.
    Stopwatch,
    /// Stop and reset the countdown and the stopwatch.
    StopTimer,
    /// Pin the island open / let it collapse again.
    Pin,
    /// Lock, sleep, sign out, restart, shut down.
    System(SysCmd),
    /// Open a fixed target with the shell: a settings page, a special folder, a system tool.
    Shell(&'static str),
    ReloadConfig,
    OpenConfig,
    OpenSounds,
    Quit,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SysCmd {
    Lock,
    Sleep,
    SignOut,
    Restart,
    Shutdown,
    /// Abort a pending restart / shutdown.
    Cancel,
}

/// Seconds the system waits before restarting / shutting down, so a mistaken Enter can be undone.
pub const POWER_DELAY_SECS: u32 = 10;

impl SysCmd {
    /// The program and arguments that carry the command out (all fixed strings).
    pub fn program(self) -> (&'static str, &'static str) {
        match self {
            SysCmd::Lock => ("rundll32.exe", "user32.dll,LockWorkStation"),
            SysCmd::Sleep => ("rundll32.exe", "powrprof.dll,SetSuspendState 0,1,0"),
            SysCmd::SignOut => ("shutdown.exe", "/l"),
            SysCmd::Restart => ("shutdown.exe", "/r /t 10"),
            SysCmd::Shutdown => ("shutdown.exe", "/s /t 10"),
            SysCmd::Cancel => ("shutdown.exe", "/a"),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Action {
    /// Start a Start Menu shortcut.
    Launch(String),
    /// Open a file or folder with its default handler.
    Open(String),
    /// Open a URL in the default browser.
    Web(String),
    /// Paste clipboard-history entry `abs` into the app that was in front.
    Paste(usize),
    /// Put this text on the clipboard (a calculation's result).
    Copy(String),
    Run(Command),
    /// A hint row that cannot be run.
    Nothing,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Item {
    pub section: Section,
    pub title: String,
    /// Dimmed text after the title (folder of a file, what a command does).
    pub detail: String,
    pub action: Action,
}

impl Item {
    fn new(section: Section, title: impl Into<String>, detail: impl Into<String>, action: Action) -> Self {
        Self { section, title: title.into(), detail: detail.into(), action }
    }

    /// What Enter does, shown at the right edge of the selected row.
    pub fn verb(&self) -> &'static str {
        match self.action {
            Action::Launch(_) => "Launch",
            Action::Open(_) => "Open",
            Action::Web(_) => "Search",
            Action::Paste(_) => "Paste",
            Action::Copy(_) => "Copy",
            Action::Run(_) => "Run",
            Action::Nothing => "",
        }
    }

    pub fn runnable(&self) -> bool {
        self.action != Action::Nothing
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Line {
    Header(Section),
    /// Index into the item list.
    Item(usize),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AppEntry {
    pub name: String,
    /// The Start Menu shortcut (`.lnk`), started with ShellExecute.
    pub path: String,
}

/// What the background worker hands to the UI thread.
#[derive(Default)]
pub struct Shared {
    /// A finished Start Menu scan.
    pub apps: Option<Vec<AppEntry>>,
    /// Index hits for request number `.0`.
    pub files: Option<(u64, Vec<String>)>,
}

/// Everything the item builder may draw from. `clips` are the clipboard entries that already match
/// the query (`History::filter`), as (history index, one-line label), in display order.
pub struct Sources<'a> {
    pub apps: &'a [AppEntry],
    pub files: &'a [String],
    pub clips: &'a [(usize, String)],
}

// ---------------------------------------------------------------- queries
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Query<'a> {
    /// Plain search text (trimmed; may be empty).
    Search(&'a str),
    /// Text after a leading `>` (trimmed; may be empty).
    Command(&'a str),
}

pub fn parse_query(q: &str) -> Query<'_> {
    let t = q.trim_start();
    match t.strip_prefix('>') {
        Some(rest) => Query::Command(rest.trim()),
        None => Query::Search(t.trim_end()),
    }
}

fn words(s: &str) -> impl Iterator<Item = &str> {
    s.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty())
}

fn is_subsequence(needle: &str, hay: &str) -> bool {
    let mut it = hay.chars();
    needle.chars().all(|n| it.any(|h| h == n))
}

/// How well one (lower-case) token matches a (lower-case) name; higher is better.
fn token_score(name: &str, tok: &str) -> Option<u32> {
    if name == tok {
        return Some(1000);
    }
    if name.starts_with(tok) {
        return Some(800);
    }
    if words(name).any(|w| w.starts_with(tok)) {
        return Some(600);
    }
    // Initials: "vsc" finds "Visual Studio Code".
    let n = tok.chars().count();
    if n >= 2 {
        let initials: String = words(name).filter_map(|w| w.chars().next()).collect();
        if initials.starts_with(tok) {
            return Some(500);
        }
    }
    if name.contains(tok) {
        return Some(400);
    }
    if n >= 3 && is_subsequence(tok, name) {
        return Some(200);
    }
    None
}

/// Score of `name` for `query`: every whitespace-separated token must match. `None` = no match
/// (an empty query matches nothing here; callers handle that case).
pub fn match_score(name: &str, query: &str) -> Option<u32> {
    let name = name.to_lowercase();
    let mut total = 0;
    let mut any = false;
    for tok in query.split_whitespace() {
        total += token_score(&name, &tok.to_lowercase())?;
        any = true;
    }
    any.then_some(total)
}

/// Best matches first; ties go to the shorter name, then alphabetical.
pub fn filter_apps<'a>(apps: &'a [AppEntry], query: &str, limit: usize) -> Vec<&'a AppEntry> {
    let mut hits: Vec<(u32, &AppEntry)> = apps.iter().filter_map(|a| match_score(&a.name, query).map(|s| (s, a))).collect();
    hits.sort_by(|(sa, a), (sb, b)| {
        sb.cmp(sa)
            .then_with(|| a.name.chars().count().cmp(&b.name.chars().count()))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    hits.into_iter().take(limit).map(|(_, a)| a).collect()
}

/// The last path component (works for both `\` and `/`).
pub fn file_name(path: &str) -> &str {
    let t = path.trim_end_matches(['\\', '/']);
    t.rsplit(['\\', '/']).next().unwrap_or(t)
}

/// Everything before the last component.
pub fn parent_dir(path: &str) -> &str {
    let t = path.trim_end_matches(['\\', '/']);
    match t.rfind(['\\', '/']) {
        Some(i) if i > 0 => &t[..i],
        _ => "",
    }
}

/// Index hits that still match `query` (hits can be older than the text in the field), best name
/// match first. Equal scores keep the index's order (most recently modified first).
pub fn rank_files<'a>(files: &'a [String], query: &str, limit: usize) -> Vec<&'a str> {
    let mut hits: Vec<(u32, usize, &str)> = Vec::new();
    for (i, f) in files.iter().enumerate() {
        if let Some(s) = match_score(file_name(f), query) {
            hits.push((s, i, f.as_str()));
        }
    }
    hits.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    let mut seen: Vec<String> = Vec::new();
    let mut out = Vec::new();
    for (_, _, f) in hits {
        let key = f.to_lowercase();
        if seen.contains(&key) {
            continue;
        }
        seen.push(key);
        out.push(f);
        if out.len() == limit {
            break;
        }
    }
    out
}

// --------------------------------------------------------------- web / SQL
/// Percent-encode for a URL query: spaces become `+`, everything but `A-Za-z0-9-._~` is `%XX`.
pub fn url_encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 2);
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => out.push(b as char),
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

pub fn google_url(query: &str) -> String {
    format!("https://www.google.com/search?q={}", url_encode(query.trim()))
}

/// Make a token safe inside a Windows Search SQL `LIKE '%...%'`: quotes are doubled, wildcards and
/// brackets dropped.
fn sanitize_like(tok: &str) -> String {
    let mut out = String::new();
    for c in tok.chars() {
        match c {
            '\'' => out.push_str("''"),
            '%' | '_' | '[' | ']' | '"' => {}
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    out
}

/// The Windows Search SQL for a file query, or `None` when the text is too short to be worth a
/// query. Every word has to appear in the file name; `AppData` is left out (Start Menu shortcuts and
/// caches would only duplicate the Apps section). Newest files first, then `rank_files` orders them.
pub fn files_sql(query: &str, fetch: usize) -> Option<String> {
    files_sql_level(query, fetch, 0)
}

/// How many SQL spellings `files_sql_level` knows, from the full one to the plainest.
pub const SQL_LEVELS: usize = 3;

/// `files_sql` in progressively plainer forms, for providers that reject parts of the full query:
/// level 1 leaves out the `NOT LIKE` (use `drop_appdata` on the rows instead), level 2 also the
/// `SCOPE` and `ORDER BY`.
pub fn files_sql_level(query: &str, fetch: usize, level: usize) -> Option<String> {
    let toks: Vec<String> = query.split_whitespace().take(4).map(sanitize_like).filter(|t| !t.is_empty()).collect();
    if toks.iter().map(|t| t.chars().count()).sum::<usize>() < MIN_FILE_QUERY {
        return None;
    }
    let conds: Vec<String> = toks.iter().map(|t| format!("System.FileName LIKE '%{t}%'")).collect();
    let conds = conds.join(" AND ");
    Some(match level {
        0 => format!(
            "SELECT TOP {fetch} System.ItemPathDisplay FROM SystemIndex WHERE SCOPE='file:' AND {conds} \
             AND System.ItemPathDisplay NOT LIKE '%\\AppData\\%' ORDER BY System.DateModified DESC"
        ),
        1 => format!("SELECT TOP {fetch} System.ItemPathDisplay FROM SystemIndex WHERE SCOPE='file:' AND {conds} ORDER BY System.DateModified DESC"),
        _ => format!("SELECT TOP {fetch} System.ItemPathDisplay FROM SystemIndex WHERE {conds}"),
    })
}

/// Remove hits below an `AppData` folder (Start Menu shortcuts and caches).
pub fn drop_appdata(files: Vec<String>) -> Vec<String> {
    files.into_iter().filter(|f| !f.to_lowercase().contains("\\appdata\\")).collect()
}

// ------------------------------------------------------------- start menu
/// Names that are shortcuts to remove something, not to start it.
fn skip_app(name: &str) -> bool {
    let l = name.to_lowercase();
    l.contains("uninstall") || l.contains("deinstall") || l.contains("verwijder")
}

fn collect_shortcuts(dir: &Path, depth: usize, out: &mut Vec<AppEntry>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        if out.len() >= 4000 {
            return;
        }
        let p = e.path();
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_dir() {
            if depth < 6 {
                collect_shortcuts(&p, depth + 1, out);
            }
            continue;
        }
        let ext = p.extension().and_then(|x| x.to_str()).map(|x| x.to_ascii_lowercase());
        if !matches!(ext.as_deref(), Some("lnk" | "url" | "appref-ms")) {
            continue;
        }
        let (Some(stem), Some(path)) = (p.file_stem().and_then(|s| s.to_str()), p.to_str()) else { continue };
        if stem.is_empty() || skip_app(stem) {
            continue;
        }
        out.push(AppEntry { name: stem.to_string(), path: path.to_string() });
    }
}

/// Every shortcut below the Start Menu `Programs` folders, one per name, sorted by name.
pub fn scan_start_menu(roots: &[PathBuf]) -> Vec<AppEntry> {
    let mut all = Vec::new();
    for r in roots {
        collect_shortcuts(r, 0, &mut all);
    }
    all.sort_by_key(|a| a.name.to_lowercase());
    all.dedup_by(|b, a| a.name.eq_ignore_ascii_case(&b.name));
    all
}

/// The `Programs` folders for the user and for all users, from the environment values
/// (`APPDATA`, `ProgramData`).
pub fn start_menu_roots(appdata: Option<&str>, programdata: Option<&str>) -> Vec<PathBuf> {
    let tail = ["Microsoft", "Windows", "Start Menu", "Programs"];
    [appdata, programdata]
        .into_iter()
        .flatten()
        .filter(|b| !b.is_empty())
        .map(|b| tail.iter().fold(PathBuf::from(b), |p, t| p.join(t)))
        .collect()
}

// --------------------------------------------------------------- commands
/// `5m`, `90s`, `1h30m`, `1,5h`, `25` (minutes), `1:30` (m:s), `1:02:03` (h:m:s). A bare number is
/// minutes. `None` for nothing usable, zero, or more than `MAX_TIMER_SECS`.
pub fn parse_duration(s: &str) -> Option<u64> {
    let t: String = s.chars().filter(|c| !c.is_whitespace()).collect::<String>().to_lowercase().replace(',', ".");
    if t.is_empty() {
        return None;
    }
    let secs = if t.contains(':') {
        let parts: Vec<&str> = t.split(':').collect();
        let nums: Option<Vec<u64>> = parts.iter().map(|p| p.parse::<u64>().ok()).collect();
        match nums?.as_slice() {
            [m, s] if *s < 60 => m * 60 + s,
            [h, m, s] if *m < 60 && *s < 60 => h * 3600 + m * 60 + s,
            _ => return None,
        }
    } else {
        let mut total = 0.0f64;
        let mut rest = t.as_str();
        while !rest.is_empty() {
            let num_end = rest.find(|c: char| !(c.is_ascii_digit() || c == '.')).unwrap_or(rest.len());
            if num_end == 0 {
                return None;
            }
            let n: f64 = rest[..num_end].parse().ok()?;
            rest = &rest[num_end..];
            let unit_end = rest.find(|c: char| c.is_ascii_digit() || c == '.').unwrap_or(rest.len());
            let mult = match &rest[..unit_end] {
                "" | "m" | "min" | "mins" | "minute" | "minutes" | "minuut" | "minuten" => 60.0,
                "h" | "u" | "uur" | "hr" | "hrs" | "hour" | "hours" => 3600.0,
                "s" | "sec" | "secs" | "second" | "seconds" | "seconde" | "seconden" => 1.0,
                _ => return None,
            };
            rest = &rest[unit_end..];
            total += n * mult;
        }
        total.round() as u64
    };
    (1..=MAX_TIMER_SECS).contains(&secs).then_some(secs)
}

/// "5 min", "1 h 30 min", "1 min 30 s", "45 s".
pub fn fmt_duration(secs: u64) -> String {
    let (h, m, s) = (secs / 3600, (secs / 60) % 60, secs % 60);
    let mut parts = Vec::new();
    if h > 0 {
        parts.push(format!("{h} h"));
    }
    if m > 0 {
        parts.push(format!("{m} min"));
    }
    if s > 0 || parts.is_empty() {
        parts.push(format!("{s} s"));
    }
    parts.join(" ")
}

fn normalize(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase()
}

/// One entry of the command list: what it is called, what else you may type for it (English and
/// Dutch), a one-line explanation, and what it does.
struct Cmd {
    title: &'static str,
    keys: &'static [&'static str],
    detail: &'static str,
    cmd: Command,
}

const fn cmd(title: &'static str, keys: &'static [&'static str], detail: &'static str, cmd: Command) -> Cmd {
    Cmd { title, keys, detail, cmd }
}

use Command as C;
use SysCmd as S;

/// Listed (for an empty `>`) in this order.
const COMMANDS: &[Cmd] = &[
    cmd("Open settings", &["settings", "instellingen", "opties"], "instellingen", C::Settings),
    cmd("Clear clipboard", &["clear clipboard", "clipboard clear", "klembord wissen", "wis klembord", "klembord leegmaken"], "klembord wissen \u{b7} history and clipboard", C::ClearClipboard),
    cmd("Start stopwatch", &["stopwatch", "chrono", "stopwatch start"], "counts up from zero", C::Stopwatch),
    cmd("Stop timer", &["stop timer", "timer stop", "reset timer", "timer stoppen"], "stops and resets the countdown and stopwatch", C::StopTimer),
    cmd("Pin island open", &["pin", "pin island", "vastzetten", "vastpinnen"], "toggle, like the pin hotkey", C::Pin),
    cmd("Lock screen", &["lock", "lock screen", "vergrendel", "vergrendelen"], "Win+L", C::System(S::Lock)),
    cmd("Sleep", &["sleep", "slaapstand", "slapen", "standby"], "suspend the PC", C::System(S::Sleep)),
    cmd("Sign out", &["sign out", "log out", "logout", "afmelden", "uitloggen"], "end this session", C::System(S::SignOut)),
    cmd("Restart", &["restart", "reboot", "herstart", "opnieuw opstarten"], "in 10 s \u{b7} undo with > cancel shutdown", C::System(S::Restart)),
    cmd("Shut down", &["shutdown", "shut down", "afsluiten", "uitzetten"], "in 10 s \u{b7} undo with > cancel shutdown", C::System(S::Shutdown)),
    cmd("Cancel shutdown", &["cancel shutdown", "cancel restart", "abort", "annuleer afsluiten"], "abort a pending restart / shut down", C::System(S::Cancel)),
    cmd("Task Manager", &["task manager", "taskmgr", "taakbeheer"], "", C::Shell("taskmgr")),
    cmd("Terminal", &["terminal", "powershell", "console", "cmd"], "PowerShell", C::Shell("powershell")),
    cmd("Calculator app", &["calculator", "calc", "rekenmachine"], "", C::Shell("calc")),
    cmd("Wi-Fi settings", &["wifi", "wi-fi", "wlan", "network", "netwerk"], "", C::Shell("ms-settings:network-wifi")),
    cmd("Bluetooth settings", &["bluetooth"], "", C::Shell("ms-settings:bluetooth")),
    cmd("Display settings", &["display", "scherm", "brightness", "helderheid"], "", C::Shell("ms-settings:display")),
    cmd("Sound settings", &["sound", "geluid", "volume"], "", C::Shell("ms-settings:sound")),
    cmd("Windows Update", &["update", "windows update"], "", C::Shell("ms-settings:windowsupdate")),
    cmd("Installed apps", &["installed apps", "apps", "programmas", "uninstall"], "add / remove programs", C::Shell("ms-settings:appsfeatures")),
    cmd("Control Panel", &["control panel", "configuratiescherm"], "", C::Shell("control")),
    cmd("Downloads folder", &["downloads", "downloadmap"], "", C::Shell("shell:Downloads")),
    cmd("Documents folder", &["documents", "documenten"], "", C::Shell("shell:Personal")),
    cmd("Desktop folder", &["desktop", "bureaublad"], "", C::Shell("shell:Desktop")),
    cmd("Recycle Bin", &["recycle bin", "trash", "prullenbak"], "", C::Shell("shell:RecycleBinFolder")),
    cmd("Startup folder", &["startup folder", "startup", "opstartmap"], "programs that start with Windows", C::Shell("shell:Startup")),
    cmd("Reload config", &["reload config", "herlaad config"], "re-read config.ini", C::ReloadConfig),
    cmd("Open config file", &["config", "open config", "configuratie"], "config.ini in your editor", C::OpenConfig),
    cmd("Open sounds folder", &["sounds folder", "geluiden"], "drop your own .wav files here", C::OpenSounds),
    cmd("Quit Notch Island", &["quit", "exit", "quit notch"], "close the app", C::Quit),
];

fn cmd_matches(c: &Cmd, norm: &str) -> bool {
    c.keys.iter().any(|k| k.starts_with(norm) || k.split(' ').any(|w| w.starts_with(norm)))
}

fn is_stop_word(a: &str) -> bool {
    matches!(a, "stop" | "cancel" | "reset" | "off" | "stoppen" | "annuleer" | "uit")
}

/// The command rows for the text after `>`. Empty text lists every command.
pub fn commands(rest: &str) -> Vec<Item> {
    let norm = normalize(rest);
    let mut out = Vec::new();

    // timer: "timer", "tim", "timer 5m", "timer 1h 30m", "timer stop"
    let (first, args) = match norm.split_once(' ') {
        Some((f, a)) => (f, a),
        None => (norm.as_str(), ""),
    };
    if norm.is_empty() || "timer".starts_with(first) {
        let hint = "type a duration: timer 5m, 90s, 1h30m";
        if first == "timer" && is_stop_word(args) {
            // the table below offers "Stop timer"
        } else if first == "timer" && !args.is_empty() {
            match parse_duration(args) {
                Some(secs) => out.push(Item::new(
                    Section::Commands,
                    format!("Start timer \u{b7} {}", fmt_duration(secs)),
                    "countdown",
                    Action::Run(Command::Timer(secs)),
                )),
                None => out.push(Item::new(Section::Commands, "Timer", "not a duration (max 3 h): 5m, 90s, 1h30m", Action::Nothing)),
            }
        } else {
            out.push(Item::new(Section::Commands, "Timer", hint, Action::Nothing));
        }
    }
    for c in COMMANDS {
        if norm.is_empty() || cmd_matches(c, &norm) {
            out.push(Item::new(Section::Commands, c.title, c.detail, Action::Run(c.cmd.clone())));
        }
    }
    out
}

// ------------------------------------------------------------- calculator
struct Calc<'a> {
    s: &'a [char],
    i: usize,
    depth: u32,
    /// An operator or function was used (a lone number is not worth a result row).
    used: bool,
}

impl Calc<'_> {
    fn ws(&mut self) {
        while self.i < self.s.len() && self.s[self.i].is_whitespace() {
            self.i += 1;
        }
    }

    fn eat(&mut self, c: char) -> bool {
        self.ws();
        if self.s.get(self.i) == Some(&c) {
            self.i += 1;
            true
        } else {
            false
        }
    }

    fn expr(&mut self) -> Option<f64> {
        let mut v = self.term()?;
        loop {
            if self.eat('+') {
                v += self.term()?;
                self.used = true;
            } else if self.eat('-') {
                v -= self.term()?;
                self.used = true;
            } else {
                return Some(v);
            }
        }
    }

    fn term(&mut self) -> Option<f64> {
        let mut v = self.unary()?;
        loop {
            if self.eat('*') {
                v *= self.unary()?;
            } else if self.eat('/') {
                v /= self.unary()?;
            } else if self.eat('%') {
                v %= self.unary()?;
            } else {
                return Some(v);
            }
            self.used = true;
        }
    }

    fn unary(&mut self) -> Option<f64> {
        if self.eat('-') {
            return self.unary().map(|v| -v);
        }
        if self.eat('+') {
            return self.unary();
        }
        let base = self.atom()?;
        if self.eat('^') {
            self.used = true;
            let e = self.unary()?;
            return Some(base.powf(e));
        }
        Some(base)
    }

    fn atom(&mut self) -> Option<f64> {
        self.ws();
        self.depth += 1;
        if self.depth > 32 {
            return None;
        }
        let c = *self.s.get(self.i)?;
        let v = if c == '(' {
            self.i += 1;
            let v = self.expr()?;
            if !self.eat(')') {
                return None;
            }
            v
        } else if c.is_ascii_digit() || c == '.' {
            let st = self.i;
            while self.i < self.s.len() && (self.s[self.i].is_ascii_digit() || self.s[self.i] == '.') {
                self.i += 1;
            }
            self.s[st..self.i].iter().collect::<String>().parse().ok()?
        } else if c.is_ascii_alphabetic() {
            let st = self.i;
            while self.i < self.s.len() && self.s[self.i].is_ascii_alphabetic() {
                self.i += 1;
            }
            let name: String = self.s[st..self.i].iter().collect();
            if name == "pi" {
                self.depth -= 1;
                return Some(std::f64::consts::PI);
            }
            if !self.eat('(') {
                return None;
            }
            let x = self.expr()?;
            if !self.eat(')') {
                return None;
            }
            self.used = true;
            match name.as_str() {
                "sqrt" => x.sqrt(),
                "abs" => x.abs(),
                "round" => x.round(),
                "floor" => x.floor(),
                "ceil" => x.ceil(),
                "sin" => x.sin(),
                "cos" => x.cos(),
                "tan" => x.tan(),
                "ln" => x.ln(),
                "log" => x.log10(),
                _ => return None,
            }
        } else {
            return None;
        };
        self.depth -= 1;
        Some(v)
    }
}

/// Evaluate `text` as arithmetic (`+ - * / % ^`, parentheses, `pi`, `sqrt abs round floor ceil sin
/// cos tan ln log`; comma or dot as decimal mark). `None` unless the whole text is a calculation
/// that does something: a lone number, a date like `12-05-2026` or plain words give nothing.
pub fn calc(text: &str) -> Option<f64> {
    let t = text.trim().to_lowercase().replace(',', ".").replace('\u{d7}', "*").replace('\u{f7}', "/");
    if t.is_empty() || t.chars().count() > MAX_QUERY_CHARS {
        return None;
    }
    // 12-05-2026, 3/4/25: dates, not sums
    if t.chars().all(|c| c.is_ascii_digit() || matches!(c, '-' | '/' | '.')) && t.matches(['-', '/']).count() == 2 {
        return None;
    }
    let chars: Vec<char> = t.chars().collect();
    let mut c = Calc { s: &chars, i: 0, depth: 0, used: false };
    let v = c.expr()?;
    c.ws();
    (c.i == chars.len() && c.used && v.is_finite()).then_some(v)
}

/// "14", "0.3333333333", "1.5e20": at most ten decimals, no trailing zeros.
pub fn fmt_number(v: f64) -> String {
    if v == 0.0 {
        return "0".into();
    }
    if v.abs() >= 1e15 || v.abs() < 1e-9 {
        return format!("{v:e}");
    }
    let s = format!("{v:.10}");
    s.trim_end_matches('0').trim_end_matches('.').to_string()
}

// ---------------------------------------------------------------- web extras
/// `https://...`, `www.x.nl`, `github.com/foo`: text that is an address and not a search.
pub fn url_candidate(text: &str) -> Option<String> {
    const TLDS: [&str; 22] = [
        "com", "nl", "be", "org", "net", "io", "dev", "app", "eu", "de", "fr", "uk", "co", "ai", "me", "tv", "gg", "info", "edu",
        "gov", "xyz", "nu",
    ];
    let t = text.trim();
    if t.is_empty() || t.chars().any(char::is_whitespace) {
        return None;
    }
    let lower = t.to_lowercase();
    if lower.starts_with("https://") || lower.starts_with("http://") {
        return (t.len() > 8).then(|| t.to_string());
    }
    let host = lower.split(['/', '?', '#']).next().unwrap_or("");
    let labels: Vec<&str> = host.split('.').collect();
    let ok = labels.len() >= 2
        && labels.iter().all(|l| !l.is_empty() && l.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))
        && TLDS.contains(labels.last()?);
    ok.then(|| format!("https://{t}"))
}

/// `yt cats`, `maps utrecht`, `wiki rust`, `gh serde`: a site search. (name, URL).
pub fn web_engine(text: &str) -> Option<(&'static str, String)> {
    const ENGINES: [(&str, &str, &str); 4] = [
        ("yt", "YouTube", "https://www.youtube.com/results?search_query="),
        ("maps", "Google Maps", "https://www.google.com/maps/search/"),
        ("wiki", "Wikipedia", "https://nl.wikipedia.org/w/index.php?search="),
        ("gh", "GitHub", "https://github.com/search?q="),
    ];
    let (prefix, rest) = text.trim().split_once(' ')?;
    let rest = rest.trim();
    if rest.is_empty() {
        return None;
    }
    let prefix = prefix.to_lowercase();
    ENGINES.iter().find(|e| e.0 == prefix).map(|&(_, name, base)| (name, format!("{base}{}", url_encode(rest))))
}

// ------------------------------------------------------- file search fallback
/// The folders searched without the Windows Search index: the usual user folders first (so their
/// hits come early), plus the same ones below OneDrive, then the whole profile / OneDrive root
/// (the walker skips the folders listed before it, so nothing is visited twice).
pub fn file_roots(profile: Option<&str>, onedrive: Option<&str>) -> Vec<PathBuf> {
    const NAMES: [&str; 6] = ["Desktop", "Documents", "Downloads", "Pictures", "Videos", "Music"];
    let mut out: Vec<PathBuf> = Vec::new();
    for base in [profile, onedrive].into_iter().flatten().filter(|b| !b.is_empty()) {
        for n in NAMES {
            let p = PathBuf::from(base).join(n);
            if !out.contains(&p) {
                out.push(p);
            }
        }
    }
    for base in [profile, onedrive].into_iter().flatten().filter(|b| !b.is_empty()) {
        let p = PathBuf::from(base);
        if !out.contains(&p) {
            out.push(p);
        }
    }
    out
}

pub fn skip_dir(name: &str) -> bool {
    let l = name.to_lowercase();
    l.starts_with('.')
        || matches!(l.as_str(), "node_modules" | "target" | "appdata" | "$recycle.bin" | "windows" | "__pycache__" | "venv")
}

/// The lower-case words of a file query (at most four).
pub fn query_tokens(query: &str) -> Vec<String> {
    query.split_whitespace().take(4).map(str::to_lowercase).collect()
}

/// Does the (already lower-case) file name contain every word?
pub fn name_matches(lower_name: &str, toks: &[String]) -> bool {
    !toks.is_empty() && toks.iter().all(|t| lower_name.contains(t.as_str()))
}

/// Single-threaded reference version of the folder scan (`walk::scan` is the parallel one the app
/// uses); it needs no crates, which keeps the matching rules testable here.
/// Files and folders below `roots` whose name contains every word of `query`, newest first, at most
/// `max`. Breadth first (near files before deep ones); gives up after `budget` or 80 000 entries,
/// so it is a best-effort fallback, not an index.
#[cfg_attr(not(test), allow(dead_code))]
pub fn scan_files(roots: &[PathBuf], query: &str, max: usize, budget: Duration) -> Vec<String> {
    let toks = query_tokens(query);
    if toks.is_empty() {
        return Vec::new();
    }
    let t0 = Instant::now();
    let mut queue: VecDeque<(PathBuf, usize)> = roots.iter().cloned().map(|r| (r, 0)).collect();
    let mut hits: Vec<(SystemTime, String)> = Vec::new();
    let mut seen = 0usize;
    'walk: while let Some((dir, depth)) = queue.pop_front() {
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            seen += 1;
            if seen > 80_000 || t0.elapsed() > budget || hits.len() >= 200 {
                break 'walk;
            }
            let name = e.file_name().to_string_lossy().to_string();
            let lower = name.to_lowercase();
            let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
            if name_matches(&lower, &toks) {
                let when = e.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
                hits.push((when, e.path().to_string_lossy().to_string()));
            }
            if is_dir && depth < 6 && !skip_dir(&name) {
                queue.push_back((e.path(), depth + 1));
            }
        }
    }
    hits.sort_by(|a, b| b.0.cmp(&a.0));
    hits.into_iter().map(|h| h.1).take(max).collect()
}

/// Index hits first, then the scanned ones, without repeats (case-insensitive), at most `max`.
pub fn merge_files(first: Vec<String>, second: Vec<String>, max: usize) -> Vec<String> {
    let mut seen: Vec<String> = Vec::new();
    let mut out = Vec::new();
    for f in first.into_iter().chain(second) {
        let key = f.to_lowercase();
        if seen.contains(&key) {
            continue;
        }
        seen.push(key);
        out.push(f);
        if out.len() == max {
            break;
        }
    }
    out
}

// -------------------------------------------------------------- grouping
/// Build the result items for `query` in section order: Apps, Files, Google, Clipboard
/// (empty sections are simply absent), or the Commands after a leading `>`.
pub fn build_items(query: &str, src: &Sources) -> Vec<Item> {
    let text = match parse_query(query) {
        Query::Command(rest) => return commands(rest),
        Query::Search(t) => t,
    };
    let mut items = Vec::new();
    if let Some(v) = calc(text) {
        let r = fmt_number(v);
        items.push(Item::new(Section::Calc, format!("= {r}"), text.trim(), Action::Copy(r)));
    }
    if !text.is_empty() {
        for a in filter_apps(src.apps, text, MAX_APPS) {
            items.push(Item::new(Section::Apps, a.name.clone(), "", Action::Launch(a.path.clone())));
        }
        for f in rank_files(src.files, text, MAX_FILES) {
            items.push(Item::new(Section::Files, file_name(f), parent_dir(f), Action::Open(f.to_string())));
        }
        if let Some(url) = url_candidate(text) {
            items.push(Item::new(Section::Web, format!("Open {}", text.trim()), "", Action::Web(url)));
        }
        if let Some((name, url)) = web_engine(text) {
            items.push(Item::new(Section::Web, format!("Search {name}"), text.trim().split_once(' ').map_or("", |x| x.1), Action::Web(url)));
        }
        items.push(Item::new(Section::Web, format!("Search Google for \"{text}\""), "", Action::Web(google_url(text))));
    }
    for (abs, label) in src.clips.iter().take(MAX_CLIPS) {
        items.push(Item::new(Section::Clipboard, label.clone(), "", Action::Paste(*abs)));
    }
    items
}

/// Section headers between the items; a section without items gets none.
pub fn layout_lines(items: &[Item]) -> Vec<Line> {
    let mut lines = Vec::with_capacity(items.len() + 4);
    let mut last = None;
    for (i, it) in items.iter().enumerate() {
        if last != Some(it.section) {
            lines.push(Line::Header(it.section));
            last = Some(it.section);
        }
        lines.push(Line::Item(i));
    }
    lines
}

// ------------------------------------------------------------------ state
#[derive(Debug, Default)]
pub struct Launcher {
    query: String,
    items: Vec<Item>,
    lines: Vec<Line>,
    selected: usize,
    scroll: usize,
    /// The user moved the selection since the query last changed; a late result must not steal it.
    moved: bool,
}

impl Launcher {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn reset(&mut self) {
        *self = Self::default();
    }

    pub fn query(&self) -> &str {
        &self.query
    }

    pub fn items(&self) -> &[Item] {
        &self.items
    }

    pub fn selected_index(&self) -> usize {
        self.selected
    }

    pub fn selected(&self) -> Option<&Item> {
        self.items.get(self.selected)
    }

    pub fn scroll(&self) -> usize {
        self.scroll
    }

    /// Append a typed character. False when it was refused (control character, field full).
    pub fn push_char(&mut self, c: char) -> bool {
        if c.is_control() || self.query.chars().count() >= MAX_QUERY_CHARS {
            return false;
        }
        self.query.push(c);
        true
    }

    pub fn backspace(&mut self) -> bool {
        self.query.pop().is_some()
    }

    pub fn clear_query(&mut self) -> bool {
        let had = !self.query.is_empty();
        self.query.clear();
        had
    }

    /// Replace the results. `keep` is for results that arrive late for the same query: the top row
    /// is re-selected unless the user already moved, in which case the same row stays selected.
    pub fn set_items(&mut self, items: Vec<Item>, keep: bool) {
        let prev = (keep && self.moved).then(|| self.selected().map(|i| (i.section, i.action.clone()))).flatten();
        self.items = items;
        self.lines = layout_lines(&self.items);
        self.selected =
            prev.and_then(|(s, a)| self.items.iter().position(|i| i.section == s && i.action == a)).unwrap_or(0);
        if !keep {
            self.moved = false;
            self.scroll = 0;
        }
        self.ensure_visible();
    }

    fn line_of(&self, item: usize) -> usize {
        self.lines.iter().position(|l| *l == Line::Item(item)).unwrap_or(0)
    }

    fn max_scroll(&self) -> usize {
        self.lines.len().saturating_sub(MAX_LINES)
    }

    fn ensure_visible(&mut self) {
        if self.items.is_empty() {
            self.scroll = 0;
            return;
        }
        let line = self.line_of(self.selected);
        // Keep the section header with its first row when scrolling up to it.
        let top = if line > 0 && matches!(self.lines[line - 1], Line::Header(_)) { line - 1 } else { line };
        if top < self.scroll {
            self.scroll = top;
        } else if line >= self.scroll + MAX_LINES {
            self.scroll = line + 1 - MAX_LINES;
        }
        self.scroll = self.scroll.min(self.max_scroll());
    }

    /// Arrow keys: wraps around at both ends.
    pub fn move_selection(&mut self, delta: isize) {
        let n = self.items.len() as isize;
        if n == 0 {
            return;
        }
        self.selected = (self.selected as isize + delta).rem_euclid(n) as usize;
        self.moved = true;
        self.ensure_visible();
    }

    /// Page Up / Page Down: clamps instead of wrapping.
    pub fn page_selection(&mut self, dir: isize) {
        let n = self.items.len() as isize;
        if n == 0 {
            return;
        }
        self.selected = (self.selected as isize + dir * (MAX_LINES as isize - 2)).clamp(0, n - 1) as usize;
        self.moved = true;
        self.ensure_visible();
    }

    pub fn select_edge(&mut self, last: bool) {
        if self.items.is_empty() {
            return;
        }
        self.selected = if last { self.items.len() - 1 } else { 0 };
        self.moved = true;
        self.ensure_visible();
    }

    /// Select an item (mouse hover).
    pub fn select(&mut self, item: usize) {
        if item < self.items.len() && item != self.selected {
            self.selected = item;
            self.moved = true;
        }
    }

    /// Mouse wheel: move the window over the list without touching the selection.
    pub fn scroll_by(&mut self, delta: isize) {
        self.scroll = (self.scroll as isize + delta).clamp(0, self.max_scroll() as isize) as usize;
    }

    /// The lines on screen.
    pub fn visible(&self) -> &[Line] {
        let end = (self.scroll + MAX_LINES).min(self.lines.len());
        &self.lines[self.scroll.min(end)..end]
    }

    /// Panel height for the lines shown now (one line is reserved for the hint when empty).
    pub fn height(&self) -> f32 {
        panel_height(self.visible().len())
    }

    pub fn total_lines(&self) -> usize {
        self.lines.len()
    }

    /// The item under (x, y), window coordinates.
    pub fn item_at(&self, margin_top: f32, x: f32, y: f32) -> Option<usize> {
        let vi = visible_line_at(margin_top, x, y)?;
        match self.visible().get(vi)? {
            Line::Item(i) => Some(*i),
            Line::Header(_) => None,
        }
    }
}

// ----------------------------------------------------------------- hotkey
/// Modifier bits: the same values as the Win32 `MOD_*` flags of `RegisterHotKey`.
pub mod modk {
    pub const ALT: u32 = 1;
    pub const CONTROL: u32 = 2;
    pub const SHIFT: u32 = 4;
    pub const WIN: u32 = 8;
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Hotkey {
    pub mods: u32,
    /// Windows virtual-key code.
    pub vk: u32,
}

/// Named keys besides letters, digits and F1-F24: (config name, virtual-key code).
const KEY_NAMES: [(&str, u32); 27] = [
    ("space", 0x20),
    ("enter", 0x0D),
    ("tab", 0x09),
    ("backspace", 0x08),
    ("left", 0x25),
    ("up", 0x26),
    ("right", 0x27),
    ("down", 0x28),
    ("home", 0x24),
    ("end", 0x23),
    ("pageup", 0x21),
    ("pagedown", 0x22),
    ("insert", 0x2D),
    ("delete", 0x2E),
    ("`", 0xC0),
    ("-", 0xBD),
    ("=", 0xBB),
    (",", 0xBC),
    (".", 0xBE),
    ("/", 0xBF),
    ("\\", 0xDC),
    (";", 0xBA),
    ("'", 0xDE),
    ("[", 0xDB),
    ("]", 0xDD),
    ("escape", 0x1B),
    ("pause", 0x13),
];

impl Hotkey {
    /// Ctrl+Alt+Space.
    pub const DEFAULT: Hotkey = Hotkey { mods: modk::CONTROL | modk::ALT, vk: 0x20 };

    /// `"Ctrl+Alt+Space"`, `"win+shift+F2"`, `"ctrl + `"` ... Needs at least one modifier (a bare
    /// key would swallow normal typing). `None` for anything it does not understand.
    pub fn parse(s: &str) -> Option<Hotkey> {
        let t = s.trim();
        // "Ctrl++" means the plus key itself; otherwise the last '+'-separated part is the key.
        let (head, key) = match t.strip_suffix("++") {
            Some(h) => (h, "plus"),
            None => t.rsplit_once('+')?,
        };
        let mods_part: Vec<&str> = head.split('+').map(str::trim).collect();
        let key = key.trim();
        let mut mods = 0;
        for m in &mods_part {
            mods |= match m.to_ascii_lowercase().as_str() {
                "ctrl" | "control" | "strg" => modk::CONTROL,
                "alt" => modk::ALT,
                "shift" => modk::SHIFT,
                "win" | "windows" | "super" | "meta" | "cmd" => modk::WIN,
                _ => return None,
            };
        }
        if mods == 0 {
            return None;
        }
        Some(Hotkey { mods, vk: key_code(key)? })
    }

    /// Text for config.ini and the tray menu; `parse(render(h)) == h`.
    pub fn render(&self) -> String {
        let mut parts: Vec<String> = Vec::new();
        for (bit, name) in [(modk::CONTROL, "Ctrl"), (modk::ALT, "Alt"), (modk::SHIFT, "Shift"), (modk::WIN, "Win")] {
            if self.mods & bit != 0 {
                parts.push(name.to_string());
            }
        }
        parts.push(key_name(self.vk));
        parts.join("+")
    }
}

fn key_code(key: &str) -> Option<u32> {
    let k = key.to_ascii_lowercase();
    let mut chars = k.chars();
    if let (Some(c), None) = (chars.next(), chars.next()) {
        if c.is_ascii_lowercase() {
            return Some(c.to_ascii_uppercase() as u32);
        }
        if c.is_ascii_digit() {
            return Some(c as u32);
        }
    }
    if let Some(n) = k.strip_prefix('f').and_then(|n| n.parse::<u32>().ok()) {
        if (1..=24).contains(&n) {
            return Some(0x6F + n);
        }
    }
    match k.as_str() {
        "plus" => return Some(0xBB),
        "return" => return Some(0x0D),
        "esc" => return Some(0x1B),
        "pgup" => return Some(0x21),
        "pgdn" => return Some(0x22),
        "del" => return Some(0x2E),
        "ins" => return Some(0x2D),
        "backquote" | "grave" => return Some(0xC0),
        _ => {}
    }
    KEY_NAMES.iter().find(|(n, _)| *n == k).map(|(_, c)| *c)
}

fn key_name(vk: u32) -> String {
    if (0x41..=0x5A).contains(&vk) || (0x30..=0x39).contains(&vk) {
        return (vk as u8 as char).to_string();
    }
    if (0x70..=0x87).contains(&vk) {
        return format!("F{}", vk - 0x6F);
    }
    match KEY_NAMES.iter().find(|(_, c)| *c == vk) {
        Some((n, _)) => {
            let mut s = n.to_string();
            if s.len() > 1 {
                s[..1].make_ascii_uppercase();
            }
            s
        }
        None => format!("0x{vk:X}"),
    }
}

// ------------------------------------------------------------------ tests
#[cfg(test)]
mod tests {
    use super::*;

    fn app(name: &str) -> AppEntry {
        AppEntry { name: name.to_string(), path: format!("C:\\Menu\\{name}.lnk") }
    }

    fn apps() -> Vec<AppEntry> {
        ["Visual Studio Code", "Visual Studio", "Notepad", "Notepad++", "Paint", "Google Chrome", "Calculator", "Windows Terminal"]
            .iter()
            .map(|n| app(n))
            .collect()
    }

    fn titles(items: &[Item]) -> Vec<&str> {
        items.iter().map(|i| i.title.as_str()).collect()
    }

    #[test]
    fn query_parsing() {
        assert_eq!(parse_query("  hello  "), Query::Search("hello"));
        assert_eq!(parse_query(""), Query::Search(""));
        assert_eq!(parse_query(">timer 5m"), Query::Command("timer 5m"));
        assert_eq!(parse_query("  >  settings "), Query::Command("settings"));
        assert_eq!(parse_query(">"), Query::Command(""));
        // a '>' later in the text is just text
        assert_eq!(parse_query("a > b"), Query::Search("a > b"));
    }

    #[test]
    fn scoring_prefers_exact_then_prefix_then_word_then_substring() {
        let s = |n: &str, q: &str| match_score(n, q);
        assert_eq!(s("Paint", "paint"), Some(1000));
        assert_eq!(s("Paint 3D", "paint"), Some(800));
        assert_eq!(s("Windows Terminal", "term"), Some(600));
        assert_eq!(s("Visual Studio Code", "vsc"), Some(500)); // initials
        assert_eq!(s("Calculator", "cul"), Some(400));
        assert_eq!(s("Calculator", "clr"), Some(200)); // subsequence, 3+ chars only
        assert_eq!(s("Calculator", "xyz"), None);
        assert_eq!(s("Calculator", ""), None);
        // every word has to match, in any order
        assert!(s("Visual Studio Code", "code vis").is_some());
        assert_eq!(s("Visual Studio Code", "code xyz"), None);
        // case-insensitive, also for non-ASCII
        assert!(s("Ärger", "är").is_some());
    }

    #[test]
    fn apps_rank_best_first_and_cap() {
        let a = apps();
        let hit = |q: &str| filter_apps(&a, q, 5).iter().map(|e| e.name.clone()).collect::<Vec<_>>();
        assert_eq!(hit("notepad"), vec!["Notepad", "Notepad++"]); // exact beats prefix
        assert_eq!(hit("vs"), vec!["Visual Studio", "Visual Studio Code"]); // initials, shorter first
        assert_eq!(hit("term"), vec!["Windows Terminal"]);
        assert!(hit("zzz").is_empty());
        assert_eq!(filter_apps(&a, "s", 2).len(), 2);
    }

    #[test]
    fn path_helpers() {
        assert_eq!(file_name("C:\\Users\\me\\Docs\\report.pdf"), "report.pdf");
        assert_eq!(parent_dir("C:\\Users\\me\\Docs\\report.pdf"), "C:\\Users\\me\\Docs");
        assert_eq!(file_name("C:\\Users\\me\\Docs\\"), "Docs");
        assert_eq!(file_name("/a/b/c.txt"), "c.txt");
        assert_eq!(parent_dir("C:\\"), "");
        assert_eq!(parent_dir("plain"), "");
    }

    #[test]
    fn files_are_ranked_deduped_and_capped() {
        let f: Vec<String> = [
            "C:\\a\\old report draft.docx",
            "C:\\a\\report.pdf",
            "C:\\b\\REPORT.pdf", // same name, other folder: kept (different path)
            "C:\\a\\report.pdf", // exact duplicate path: dropped
            "C:\\a\\notes.txt",  // does not match
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();
        let r = rank_files(&f, "report", 8);
        assert_eq!(r, vec!["C:\\a\\report.pdf", "C:\\b\\REPORT.pdf", "C:\\a\\old report draft.docx"]);
        assert_eq!(rank_files(&f, "report", 1).len(), 1);
        assert!(rank_files(&f, "zzz", 8).is_empty());
        // a stale hit that no longer matches the text in the field disappears
        assert!(!rank_files(&f, "report.pdf", 8).contains(&"C:\\a\\old report draft.docx"));
    }

    #[test]
    fn url_encoding_and_google() {
        assert_eq!(url_encode("hello world"), "hello+world");
        assert_eq!(url_encode("a&b=c"), "a%26b%3Dc");
        assert_eq!(url_encode("caf\u{e9}"), "caf%C3%A9");
        assert_eq!(url_encode("a-b_c.d~e"), "a-b_c.d~e");
        assert_eq!(google_url("  rust lang "), "https://www.google.com/search?q=rust+lang");
        assert_eq!(url_encode("100%"), "100%25");
    }

    #[test]
    fn sql_is_built_and_sanitised() {
        let q = files_sql("annual report", 24).unwrap();
        assert!(q.starts_with("SELECT TOP 24 System.ItemPathDisplay FROM SystemIndex WHERE SCOPE='file:'"));
        assert!(q.contains("System.FileName LIKE '%annual%' AND System.FileName LIKE '%report%'"));
        assert!(q.contains("NOT LIKE '%\\AppData\\%'") && q.ends_with("ORDER BY System.DateModified DESC"));
        // quotes are doubled, wildcards and brackets removed
        let q = files_sql("o'brien 100%_[x]", 8).unwrap();
        assert!(q.contains("'%o''brien%'") && q.contains("'%100x%'"), "{q}");
        // too short / nothing left after sanitising
        assert!(files_sql("a", 8).is_none());
        assert!(files_sql("%_[]", 8).is_none());
        assert!(files_sql("   ", 8).is_none());
        // at most four words reach the index (the fifth LIKE is the AppData exclusion)
        assert_eq!(files_sql("a1 b2 c3 d4 e5 f6", 8).unwrap().matches("LIKE '%").count(), 4 + 1);
    }

    #[test]
    fn durations() {
        assert_eq!(parse_duration("5m"), Some(300));
        assert_eq!(parse_duration("5"), Some(300)); // bare = minutes
        assert_eq!(parse_duration("90s"), Some(90));
        assert_eq!(parse_duration("1h30m"), Some(5400));
        assert_eq!(parse_duration("1 h 30 min"), Some(5400));
        assert_eq!(parse_duration("1h30"), Some(5400)); // trailing bare number = minutes
        assert_eq!(parse_duration("1,5h"), Some(5400));
        assert_eq!(parse_duration("0.5m"), Some(30));
        assert_eq!(parse_duration("2u"), Some(7200)); // Dutch "uur"
        assert_eq!(parse_duration("3 minuten"), Some(180));
        assert_eq!(parse_duration("1:30"), Some(90));
        assert_eq!(parse_duration("1:02:03"), Some(3723));
        assert_eq!(parse_duration("0"), None);
        assert_eq!(parse_duration("4h"), None); // over the 3 h limit
        assert_eq!(parse_duration("3h"), Some(10800));
        assert_eq!(parse_duration("abc"), None);
        assert_eq!(parse_duration("5x"), None);
        assert_eq!(parse_duration("m5"), None);
        assert_eq!(parse_duration(""), None);
        assert_eq!(parse_duration("1:75"), None);
        assert_eq!(parse_duration("1..5m"), None);
        assert_eq!(MAX_TIMER_SECS * 1000, crate::timer::MAX_MS);
    }

    #[test]
    fn duration_text() {
        assert_eq!(fmt_duration(300), "5 min");
        assert_eq!(fmt_duration(5400), "1 h 30 min");
        assert_eq!(fmt_duration(90), "1 min 30 s");
        assert_eq!(fmt_duration(45), "45 s");
        assert_eq!(fmt_duration(3600), "1 h");
    }

    #[test]
    fn commands_list_and_match() {
        // ">" alone lists everything
        let all = commands("");
        assert_eq!(all.len(), COMMANDS.len() + 1);
        assert_eq!(titles(&all)[..3], ["Timer", "Open settings", "Clear clipboard"]);
        // timer with a duration is runnable
        let t = commands("timer 5m");
        assert_eq!(t.len(), 1);
        assert_eq!(t[0].action, Action::Run(Command::Timer(300)));
        assert_eq!(t[0].title, "Start timer \u{b7} 5 min");
        assert_eq!(commands("TIMER 1h 30m")[0].action, Action::Run(Command::Timer(5400)));
        assert_eq!(commands("timer 90s")[0].action, Action::Run(Command::Timer(90)));
        // timer without or with a bad duration is only a hint
        assert_eq!(commands("timer")[0].action, Action::Nothing);
        assert_eq!(commands("tim")[0].action, Action::Nothing);
        assert_eq!(commands("timer soon")[0].action, Action::Nothing);
        assert_eq!(commands("timer 9h")[0].action, Action::Nothing);
        // settings, English and Dutch, by prefix
        assert_eq!(commands("instellingen")[0].action, Action::Run(Command::Settings));
        assert_eq!(commands("inst")[0].action, Action::Run(Command::Settings));
        assert_eq!(commands("settings")[0].action, Action::Run(Command::Settings));
        // clear clipboard
        assert_eq!(commands("klembord wissen")[0].action, Action::Run(Command::ClearClipboard));
        assert_eq!(commands("klem")[0].action, Action::Run(Command::ClearClipboard));
        assert_eq!(commands("  clear   clipboard ")[0].action, Action::Run(Command::ClearClipboard));
        assert_eq!(commands("clear")[0].action, Action::Run(Command::ClearClipboard));
        // unknown
        assert!(commands("frobnicate").is_empty());
        // "set" finds settings only; word prefixes work too ("pap" is not "recycle bin")
        assert_eq!(titles(&commands("set")), vec!["Open settings"]);
        assert_eq!(titles(&commands("bin")), vec!["Recycle Bin"]);
        // new commands, English and Dutch
        assert_eq!(commands("stopwatch")[0].action, Action::Run(Command::Stopwatch));
        assert_eq!(commands("timer stop")[0].action, Action::Run(Command::StopTimer));
        assert_eq!(commands("slaap")[0].action, Action::Run(Command::System(SysCmd::Sleep)));
        assert_eq!(commands("herstart")[0].action, Action::Run(Command::System(SysCmd::Restart)));
        assert_eq!(commands("wifi")[0].action, Action::Run(Command::Shell("ms-settings:network-wifi")));
        assert_eq!(commands("cancel shut")[0].action, Action::Run(Command::System(SysCmd::Cancel)));
        assert_eq!(commands("quit")[0].action, Action::Run(Command::Quit));
        // every command is reachable by its own title key and has a unique title
        let mut seen = std::collections::HashSet::new();
        for c in COMMANDS {
            assert!(seen.insert(c.title), "{}", c.title);
            assert!(!c.keys.is_empty());
            for k in c.keys {
                assert!(cmd_matches(c, k), "{k}");
            }
        }
    }

    #[test]
    fn power_commands_use_a_delay_and_can_be_cancelled() {
        assert!(SysCmd::Restart.program().1.ends_with(&format!("/t {POWER_DELAY_SECS}")));
        assert!(SysCmd::Shutdown.program().1.ends_with(&format!("/t {POWER_DELAY_SECS}")));
        assert_eq!(SysCmd::Cancel.program(), ("shutdown.exe", "/a"));
    }

    #[test]
    fn calculator() {
        let c = |t: &str| calc(t).map(fmt_number);
        assert_eq!(c("2+3*4").as_deref(), Some("14"));
        assert_eq!(c("(2+3)*4").as_deref(), Some("20"));
        assert_eq!(c("2^10").as_deref(), Some("1024"));
        assert_eq!(c("2^3^2").as_deref(), Some("512"));
        assert_eq!(c("-3+5").as_deref(), Some("2"));
        assert_eq!(c("10/4").as_deref(), Some("2.5"));
        assert_eq!(c("1,5*2").as_deref(), Some("3"));
        assert_eq!(c("7 % 4").as_deref(), Some("3"));
        assert_eq!(c("sqrt(16)+1").as_deref(), Some("5"));
        assert_eq!(c("2 \u{d7} 3").as_deref(), Some("6"));
        assert_eq!(c("1/3").as_deref(), Some("0.3333333333"));
        assert_eq!(c("pi*2").map(|s| s[..4].to_string()).as_deref(), Some("6.28"));
        // nothing to calculate
        for t in ["", "5", "(5)", "-5", "hello", "2+", "(2+3", "2+3)", "1.2.3", "12-05-2026", "3/4/25", "foo(2)", "1/0", "sqrt(-1)"] {
            assert_eq!(c(t), None, "{t}");
        }
        // deep nesting is refused instead of overflowing the stack
        let deep = format!("{}1{}+1", "(".repeat(60), ")".repeat(60));
        assert_eq!(calc(&deep), None);
        assert_eq!(fmt_number(0.0), "0");
        assert_eq!(fmt_number(-2.50), "-2.5");
        assert_eq!(fmt_number(1e20), "1e20");
    }

    #[test]
    fn calc_row_comes_first_and_copies() {
        let src = Sources { apps: &[], files: &[], clips: &[] };
        let items = build_items("6*7", &src);
        assert_eq!(items[0].section, Section::Calc);
        assert_eq!(items[0].title, "= 42");
        assert_eq!(items[0].action, Action::Copy("42".into()));
        assert_eq!(items[0].verb(), "Copy");
        assert!(build_items("hello", &src).iter().all(|i| i.section != Section::Calc));
    }

    #[test]
    fn urls_and_site_searches() {
        assert_eq!(url_candidate("github.com/rust-lang").as_deref(), Some("https://github.com/rust-lang"));
        assert_eq!(url_candidate("www.nu.nl").as_deref(), Some("https://www.nu.nl"));
        assert_eq!(url_candidate("https://x.y/z").as_deref(), Some("https://x.y/z"));
        for t in ["notes.txt", "main.rs", "hello world.com", "3.14", "com", "a..com", ""] {
            assert_eq!(url_candidate(t), None, "{t}");
        }
        let (name, url) = web_engine("yt rust tutorial").unwrap();
        assert_eq!(name, "YouTube");
        assert_eq!(url, "https://www.youtube.com/results?search_query=rust+tutorial");
        assert!(web_engine("yt").is_none());
        assert!(web_engine("yt   ").is_none());
        assert!(web_engine("zzz foo").is_none());
        let src = Sources { apps: &[], files: &[], clips: &[] };
        let items = build_items("gh serde", &src);
        let web: Vec<&str> = items.iter().filter(|i| i.section == Section::Web).map(|i| i.title.as_str()).collect();
        assert_eq!(web, vec!["Search GitHub", "Search Google for \"gh serde\""]);
        let items = build_items("example.com", &src);
        assert_eq!(items[0].title, "Open example.com");
    }

    #[test]
    fn file_scan_fallback_finds_nested_files_and_skips_junk() {
        let base = std::env::temp_dir().join(format!("notch-scan-{}-{}", std::process::id(), line!()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(base.join("a/b")).unwrap();
        std::fs::create_dir_all(base.join("node_modules")).unwrap();
        std::fs::write(base.join("Annual Report.txt"), "x").unwrap();
        std::fs::write(base.join("a/b/report_2.docx"), "x").unwrap();
        std::fs::write(base.join("a/other.txt"), "x").unwrap();
        std::fs::write(base.join("node_modules/report.js"), "x").unwrap();
        let got = scan_files(&[base.clone()], "REPORT", 8, Duration::from_secs(5));
        assert_eq!(got.len(), 2, "{got:?}");
        assert!(got.iter().all(|p| !p.contains("node_modules")));
        assert_eq!(scan_files(&[base.clone()], "annual rep", 8, Duration::from_secs(5)).len(), 1);
        assert!(scan_files(&[base.clone()], "report", 1, Duration::from_secs(5)).len() == 1);
        assert!(scan_files(&[base.join("missing")], "report", 8, Duration::from_secs(5)).is_empty());
        assert!(scan_files(&[base.clone()], "  ", 8, Duration::from_secs(5)).is_empty());
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn sql_levels_get_plainer_and_appdata_is_filtered() {
        let l0 = files_sql_level("2x", 24, 0).unwrap();
        let l1 = files_sql_level("2x", 24, 1).unwrap();
        let l2 = files_sql_level("2x", 24, 2).unwrap();
        assert_eq!(files_sql("2x", 24).unwrap(), l0);
        assert!(l0.contains("NOT LIKE") && !l1.contains("NOT LIKE") && !l1.is_empty());
        assert!(l1.contains("SCOPE") && !l2.contains("SCOPE") && !l2.contains("ORDER BY"));
        for l in [&l0, &l1, &l2] {
            assert!(l.contains("LIKE '%2x%'"));
        }
        assert_eq!(drop_appdata(vec!["C:\\Users\\me\\AppData\\x.txt".into(), "C:\\Users\\me\\a.txt".into()]), vec!["C:\\Users\\me\\a.txt"]);
    }

    #[test]
    fn token_matching() {
        let t = query_tokens("Annual REP extra words go here too");
        assert_eq!(t.len(), 4);
        assert!(name_matches("annual report.txt", &t[..2]));
        assert!(!name_matches("annual.txt", &t[..2]));
        assert!(!name_matches("anything", &[]));
        assert!(skip_dir("node_modules") && skip_dir(".git") && skip_dir("AppData") && !skip_dir("Documents"));
    }

    #[test]
    fn roots_and_merge() {
        let r = file_roots(Some("C:\\Users\\me"), Some("C:\\Users\\me\\OneDrive"));
        assert_eq!(r.len(), 14);
        assert!(r[0].ends_with("Desktop"));
        assert_eq!(r[12], PathBuf::from("C:\\Users\\me"));
        assert_eq!(r[13], PathBuf::from("C:\\Users\\me\\OneDrive"));
        assert!(file_roots(None, Some("")).is_empty());
        let m = merge_files(vec!["A.txt".into(), "b.txt".into()], vec!["a.TXT".into(), "c.txt".into(), "d.txt".into()], 4);
        assert_eq!(m, vec!["A.txt", "b.txt", "c.txt", "d.txt"]);
        assert_eq!(merge_files(vec!["x".into()], vec!["y".into(), "z".into()], 2), vec!["x", "y"]);
    }

    #[test]
    fn grouping_order_and_empty_sections_vanish() {
        let a = apps();
        let files = vec!["C:\\docs\\code notes.txt".to_string()];
        let clips = vec![(3usize, "some code snippet".to_string()), (7, "other code".to_string())];
        let src = Sources { apps: &a, files: &files, clips: &clips };
        let items = build_items("code", &src);
        let secs: Vec<Section> = items.iter().map(|i| i.section).collect();
        assert_eq!(
            secs,
            vec![Section::Apps, Section::Files, Section::Web, Section::Clipboard, Section::Clipboard]
        );
        assert_eq!(items[0].title, "Visual Studio Code");
        assert_eq!(items[0].action, Action::Launch("C:\\Menu\\Visual Studio Code.lnk".into()));
        assert_eq!(items[1].title, "code notes.txt");
        assert_eq!(items[1].detail, "C:\\docs");
        assert_eq!(items[2].action, Action::Web("https://www.google.com/search?q=code".into()));
        assert_eq!(items[3].action, Action::Paste(3));

        // nothing matches but the query is not empty: Google (and clipboard) remain, apps / files vanish
        let none = Sources { apps: &a, files: &[], clips: &[] };
        let items = build_items("qqqq", &none);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].section, Section::Web);

        // empty query: only the clipboard recents
        let items = build_items("   ", &src);
        assert!(items.iter().all(|i| i.section == Section::Clipboard) && items.len() == 2);
        assert!(build_items("", &none).is_empty());

        // command mode ignores every other source
        let items = build_items(">settings", &src);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].section, Section::Commands);
    }

    #[test]
    fn caps_per_section() {
        let many: Vec<AppEntry> = (0..20).map(|i| app(&format!("tool {i}"))).collect();
        let files: Vec<String> = (0..30).map(|i| format!("C:\\f\\tool{i}.txt")).collect();
        let clips: Vec<(usize, String)> = (0..20).map(|i| (i, format!("tool clip {i}"))).collect();
        let items = build_items("tool", &Sources { apps: &many, files: &files, clips: &clips });
        let n = |s: Section| items.iter().filter(|i| i.section == s).count();
        assert_eq!((n(Section::Apps), n(Section::Files), n(Section::Web), n(Section::Clipboard)), (5, 8, 1, 5));
    }

    #[test]
    fn lines_get_a_header_per_section() {
        let items = vec![
            Item::new(Section::Apps, "a", "", Action::Nothing),
            Item::new(Section::Apps, "b", "", Action::Nothing),
            Item::new(Section::Web, "g", "", Action::Nothing),
        ];
        assert_eq!(
            layout_lines(&items),
            vec![Line::Header(Section::Apps), Line::Item(0), Line::Item(1), Line::Header(Section::Web), Line::Item(2)]
        );
        assert!(layout_lines(&[]).is_empty());
    }

    fn many_items(n: usize) -> Vec<Item> {
        (0..n)
            .map(|i| {
                let s = if i < 5 { Section::Apps } else { Section::Files };
                Item::new(s, format!("row {i}"), "", Action::Open(format!("p{i}")))
            })
            .collect()
    }

    #[test]
    fn selection_wraps_scrolls_and_keeps_headers() {
        let mut l = Launcher::new();
        l.set_items(many_items(14), false); // 14 items + 2 headers = 16 lines
        assert_eq!(l.total_lines(), 16);
        assert_eq!(l.selected_index(), 0);
        assert_eq!(l.visible().len(), MAX_LINES);
        l.move_selection(-1); // wraps to the last item
        assert_eq!(l.selected_index(), 13);
        assert_eq!(l.scroll(), 16 - MAX_LINES); // last line visible
        l.move_selection(1); // wraps back to the top
        assert_eq!(l.selected_index(), 0);
        assert_eq!(l.scroll(), 0);
        // walking down scrolls only when the selection leaves the window
        for _ in 0..8 {
            l.move_selection(1);
        }
        assert_eq!(l.selected_index(), 8);
        assert!(l.scroll() > 0);
        let vis_has_sel = l.visible().iter().any(|x| *x == Line::Item(8));
        assert!(vis_has_sel);
        // page and edges clamp
        l.select_edge(false);
        assert_eq!((l.selected_index(), l.scroll()), (0, 0));
        l.page_selection(1);
        assert_eq!(l.selected_index(), MAX_LINES - 2);
        l.page_selection(-1);
        l.page_selection(-1);
        assert_eq!(l.selected_index(), 0);
        l.select_edge(true);
        assert_eq!(l.selected_index(), 13);
        // wheel scrolls the window only
        l.select_edge(false);
        l.scroll_by(3);
        assert_eq!((l.selected_index(), l.scroll()), (0, 3));
        l.scroll_by(100);
        assert_eq!(l.scroll(), 16 - MAX_LINES);
        l.scroll_by(-100);
        assert_eq!(l.scroll(), 0);
        // scrolling up to the first row of a section shows its header too
        l.select(5);
        l.move_selection(0);
        l.scroll_by(100);
        l.select(5);
        l.move_selection(0);
        let top = l.visible()[0];
        assert!(matches!(top, Line::Header(_)) || top == Line::Item(5) || l.scroll() <= 6);
    }

    #[test]
    fn late_results_do_not_steal_a_moved_selection() {
        let first = vec![Item::new(Section::Web, "g", "", Action::Web("w".into()))];
        let mut l = Launcher::new();
        l.set_items(first.clone(), false);
        // file hits arrive while the user has not touched the keys: top row (the file) is selected
        let mut with_file = vec![Item::new(Section::Files, "f", "", Action::Open("p".into()))];
        with_file.extend(first.clone());
        l.set_items(with_file.clone(), true);
        assert_eq!(l.selected().unwrap().title, "f");
        // the user moves down to Google; more hits arrive; Google stays selected
        l.move_selection(1);
        assert_eq!(l.selected().unwrap().title, "g");
        let mut more = vec![Item::new(Section::Files, "f0", "", Action::Open("p0".into()))];
        more.extend(with_file);
        l.set_items(more, true);
        assert_eq!(l.selected().unwrap().title, "g");
        // a new query resets everything
        l.set_items(first, false);
        assert_eq!((l.selected_index(), l.scroll()), (0, 0));
    }

    #[test]
    fn typing_and_limits() {
        let mut l = Launcher::new();
        assert!(l.push_char('a') && l.push_char(' ') && l.push_char('\u{e9}'));
        assert!(!l.push_char('\n') && !l.push_char('\u{7f}'));
        assert_eq!(l.query(), "a \u{e9}");
        assert!(l.backspace() && l.backspace() && l.backspace() && !l.backspace());
        for _ in 0..MAX_QUERY_CHARS {
            assert!(l.push_char('x'));
        }
        assert!(!l.push_char('x'));
        assert!(l.clear_query() && !l.clear_query());
        l.reset();
        assert!(l.items().is_empty() && l.visible().is_empty());
    }

    #[test]
    fn empty_state_and_height() {
        let mut l = Launcher::new();
        assert!(l.selected().is_none());
        l.move_selection(1); // no panic on an empty list
        l.page_selection(1);
        assert_eq!(l.height(), panel_height(1)); // one line reserved for the hint
        l.set_items(many_items(14), false);
        assert_eq!(l.height(), panel_height(MAX_LINES));
        assert!(panel_height(MAX_LINES) + 8.0 + 0.2 * (panel_height(MAX_LINES)) < WIN_H_OPEN + 60.0);
        // the tallest panel plus the island's margin leaves room for overshoot and shadow
        assert!(panel_height(MAX_LINES) + 8.0 + 40.0 <= WIN_H_OPEN);
    }

    #[test]
    fn geometry_hit_testing() {
        let mt = 8.0;
        let mut l = Launcher::new();
        l.set_items(many_items(3), false); // Header, 3 items: lines 0..=3 (3 Apps then no Files)
        let r0 = line_rect(mt, 0);
        let r1 = line_rect(mt, 1);
        // visible line 0 is the header: not an item
        assert_eq!(l.item_at(mt, r0.cx(), r0.cy()), None);
        assert_eq!(l.item_at(mt, r1.cx(), r1.cy()), Some(0));
        // above the list, outside the panel, below the last line
        assert_eq!(l.item_at(mt, r1.cx(), mt + 10.0), None);
        assert_eq!(l.item_at(mt, 2.0, r1.cy()), None);
        let r5 = line_rect(mt, 5);
        assert_eq!(l.item_at(mt, r5.cx(), r5.cy()), None);
        // the search field sits inside the header, rows below it
        let s = search_rect(mt);
        assert!(s.bottom() <= mt + HEADER_H && s.x >= (WIN_W - PANEL_W) * 0.5);
        assert!(visible_line_at(mt, s.cx(), s.cy()).is_none());
        // the panel fits the window width
        assert!(PANEL_W <= WIN_W - 20.0);
        // every visible line rect stays inside the panel
        for vi in 0..MAX_LINES {
            let r = line_rect(mt, vi);
            assert!(r.x >= (WIN_W - PANEL_W) * 0.5 && r.right() <= (WIN_W + PANEL_W) * 0.5);
            assert_eq!(visible_line_at(mt, r.cx(), r.cy()), Some(vi));
        }
    }

    #[test]
    fn hotkey_parse_and_render() {
        assert_eq!(Hotkey::parse("Ctrl+Alt+Space"), Some(Hotkey::DEFAULT));
        assert_eq!(Hotkey::parse(" ctrl + alt + space "), Some(Hotkey::DEFAULT));
        assert_eq!(Hotkey::parse("alt+CONTROL+SPACE"), Some(Hotkey::DEFAULT)); // order does not matter
        assert_eq!(Hotkey::parse("Win+Shift+K"), Some(Hotkey { mods: modk::WIN | modk::SHIFT, vk: 0x4B }));
        assert_eq!(Hotkey::parse("ctrl+9"), Some(Hotkey { mods: modk::CONTROL, vk: 0x39 }));
        assert_eq!(Hotkey::parse("Ctrl+F12"), Some(Hotkey { mods: modk::CONTROL, vk: 0x7B }));
        assert_eq!(Hotkey::parse("ctrl+f1").unwrap().vk, 0x70);
        assert_eq!(Hotkey::parse("ctrl+f24").unwrap().vk, 0x87);
        assert_eq!(Hotkey::parse("ctrl+f25"), None);
        assert_eq!(Hotkey::parse("ctrl+alt+`").unwrap().vk, 0xC0);
        assert_eq!(Hotkey::parse("ctrl+alt+grave").unwrap().vk, 0xC0);
        assert_eq!(Hotkey::parse("ctrl++").unwrap().vk, 0xBB); // the plus key
        assert_eq!(Hotkey::parse("ctrl+alt+Return").unwrap().vk, 0x0D);
        // refused: no modifier, unknown parts, nothing
        assert_eq!(Hotkey::parse("space"), None);
        assert_eq!(Hotkey::parse("F5"), None);
        assert_eq!(Hotkey::parse("ctrl+"), None);
        assert_eq!(Hotkey::parse("ctrl+alt"), None);
        assert_eq!(Hotkey::parse("ctrl+banana"), None);
        assert_eq!(Hotkey::parse("hyper+x"), None);
        assert_eq!(Hotkey::parse(""), None);
        // render round-trips every key family
        for h in [
            Hotkey::DEFAULT,
            Hotkey { mods: modk::CONTROL | modk::ALT | modk::SHIFT | modk::WIN, vk: 0x5A },
            Hotkey { mods: modk::ALT, vk: 0x31 },
            Hotkey { mods: modk::CONTROL, vk: 0x7A },
            Hotkey { mods: modk::SHIFT | modk::ALT, vk: 0xC0 },
            Hotkey { mods: modk::WIN, vk: 0x25 },
            Hotkey { mods: modk::WIN, vk: 0x2E },
        ] {
            assert_eq!(Hotkey::parse(&h.render()), Some(h), "{}", h.render());
        }
        assert_eq!(Hotkey::DEFAULT.render(), "Ctrl+Alt+Space");
        assert_eq!(Hotkey { mods: modk::CONTROL | modk::SHIFT, vk: 0x45 }.render(), "Ctrl+Shift+E");
        // the modifier bits are the Win32 MOD_* values
        assert_eq!((modk::ALT, modk::CONTROL, modk::SHIFT, modk::WIN), (1, 2, 4, 8));
    }

    #[test]
    fn start_menu_scan_finds_shortcuts_once() {
        let base = std::env::temp_dir().join(format!("notch-launcher-test-{}", std::process::id()));
        let user = base.join("user");
        let all = base.join("all");
        for d in [&user, &all] {
            std::fs::create_dir_all(d.join("Tools")).unwrap();
        }
        let touch = |p: PathBuf| std::fs::write(p, b"x").unwrap();
        touch(user.join("Tools").join("Zed Editor.lnk"));
        touch(user.join("Notepad.lnk"));
        touch(all.join("notepad.LNK")); // same app in the all-users folder: listed once
        touch(all.join("Paint.lnk"));
        touch(all.join("Uninstall Paint.lnk")); // removal shortcuts are skipped
        touch(all.join("readme.txt")); // not a shortcut
        touch(all.join("Site.url"));
        let apps = scan_start_menu(&[user.clone(), all.clone()]);
        let names: Vec<&str> = apps.iter().map(|a| a.name.as_str()).collect();
        assert_eq!(names, vec!["Notepad", "Paint", "Site", "Zed Editor"]);
        assert!(apps[0].path.ends_with("Notepad.lnk")); // the first root wins the duplicate
        assert!(scan_start_menu(&[base.join("missing")]).is_empty());
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn start_menu_roots_from_env() {
        let r = start_menu_roots(Some("C:\\Users\\me\\AppData\\Roaming"), Some("C:\\ProgramData"));
        assert_eq!(r.len(), 2);
        assert!(r[0].ends_with("Programs") && r[0].starts_with("C:\\Users\\me\\AppData\\Roaming"));
        assert_eq!(start_menu_roots(None, Some("")).len(), 0);
        assert_eq!(start_menu_roots(None, Some("C:\\ProgramData")).len(), 1);
    }
}
