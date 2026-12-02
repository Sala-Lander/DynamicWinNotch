//! Tasks and notes: parsing of the `> task`, `> note` and `> remind` commands, the task list
//! behind the Tasks tab, due-time handling, alerts and the text form kept in `tasks.txt`.
//!
//! Pure: the app supplies the clock and the local UTC offset, and reads / writes the file.

/// Tasks kept; adding more is refused.
pub const MAX_TASKS: usize = 50;
/// Longest task or note title taken from the command line, in characters.
pub const MAX_TEXT_CHARS: usize = 100;
/// A task gets a first alert this long before it is due.
pub const SOON_SECS: u64 = 600;
const DAY: i64 = 86_400;
/// Time of day for "due tomorrow" without a time.
const DEFAULT_HOUR: u8 = 9;

// ----------------------------------------------------------------------- parsing
/// When a task is due, as typed: resolved against the clock by `resolve_due`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Due {
    None,
    /// A time of day: today, or tomorrow when it has already passed.
    At(u8, u8),
    /// Tomorrow, at this time or at the default one.
    Tomorrow(Option<(u8, u8)>),
}

/// `17:00`, `9:30`, `5pm`, `5 pm`, `5:30pm`. A bare hour without am / pm is not a time.
fn parse_clock(tokens: &[&str]) -> Option<(u8, u8)> {
    if tokens.is_empty() || tokens.len() > 2 {
        return None;
    }
    let joined = tokens.concat().to_lowercase();
    let (body, meridiem) = if let Some(b) = joined.strip_suffix("am") {
        (b, Some(false))
    } else if let Some(b) = joined.strip_suffix("pm") {
        (b, Some(true))
    } else {
        (joined.as_str(), None)
    };
    let (h, m) = match body.split_once(':') {
        Some((h, m)) => (h.parse::<u8>().ok()?, m.parse::<u8>().ok()?),
        None if meridiem.is_some() => (body.parse::<u8>().ok()?, 0),
        None => return None,
    };
    if m > 59 {
        return None;
    }
    match meridiem {
        None => (h < 24).then_some((h, m)),
        Some(pm) if (1..=12).contains(&h) => Some(((h % 12) + if pm { 12 } else { 0 }, m)),
        Some(_) => None,
    }
}

fn parse_due_words(words: &[&str]) -> Option<Due> {
    let (first, rest) = words.split_first()?;
    match first.to_lowercase().as_str() {
        "tomorrow" if rest.is_empty() => Some(Due::Tomorrow(None)),
        "tomorrow" => parse_clock(rest).map(|c| Due::Tomorrow(Some(c))),
        "today" => parse_clock(rest).map(|(h, m)| Due::At(h, m)),
        _ => parse_clock(words).map(|(h, m)| Due::At(h, m)),
    }
}

/// Split the text after `task` into the title and its due clause (`... due 17:00`,
/// `... due tomorrow`, `... due tomorrow 9:30`). A `due` that is not followed by a usable time stays
/// part of the title. The title may come back empty.
pub fn parse_task(args: &str) -> (String, Due) {
    let words: Vec<&str> = args.split_whitespace().collect();
    if let Some(pos) = words.iter().rposition(|w| w.eq_ignore_ascii_case("due")) {
        if let Some(due) = parse_due_words(&words[pos + 1..]) {
            return (clip_text(&words[..pos].join(" ")), due);
        }
    }
    (clip_text(&words.join(" ")), Due::None)
}

/// Collapse whitespace and cut to `MAX_TEXT_CHARS`.
pub fn clip_text(s: &str) -> String {
    let one: String = s.split_whitespace().collect::<Vec<_>>().join(" ");
    one.chars().take(MAX_TEXT_CHARS).collect()
}

/// The moment `due` means, as Unix seconds, for a clock at `now` in a zone `offset` seconds east of UTC.
pub fn resolve_due(due: Due, now: u64, offset: i64) -> Option<u64> {
    let local = now as i64 + offset;
    let midnight = local.div_euclid(DAY) * DAY;
    let at = |h: u8, m: u8| midnight + h as i64 * 3600 + m as i64 * 60;
    let target = match due {
        Due::None => return None,
        Due::At(h, m) => {
            let t = at(h, m);
            if t <= local {
                t + DAY
            } else {
                t
            }
        }
        Due::Tomorrow(c) => {
            let (h, m) = c.unwrap_or((DEFAULT_HOUR, 0));
            at(h, m) + DAY
        }
    };
    Some((target - offset).max(0) as u64)
}

/// How the launcher describes a due clause.
pub fn describe_due(due: Due) -> String {
    match due {
        Due::None => "no due time".into(),
        Due::At(h, m) => format!("due {h:02}:{m:02}"),
        Due::Tomorrow(c) => {
            let (h, m) = c.unwrap_or((DEFAULT_HOUR, 0));
            format!("due tomorrow {h:02}:{m:02}")
        }
    }
}

// ------------------------------------------------------------------------ dates
/// Year, month, day for a day count since 1970-01-01.
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = yoe + era * 400 + i64::from(m <= 2);
    (y, m, d)
}

const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DueState {
    Overdue,
    /// Within `SOON_SECS`.
    Soon,
    Later,
}

/// The chip shown next to a task: "17:00", "Tomorrow 09:00", "Dec 5 09:00" or "Overdue".
pub fn due_label(due: u64, now: u64, offset: i64) -> (String, DueState) {
    if due <= now {
        return ("Overdue".into(), DueState::Overdue);
    }
    let state = if due - now <= SOON_SECS { DueState::Soon } else { DueState::Later };
    let (ld, ln) = (due as i64 + offset, now as i64 + offset);
    let clock = format!("{:02}:{:02}", ld.rem_euclid(DAY) / 3600, ld.rem_euclid(DAY) % 3600 / 60);
    let label = match ld.div_euclid(DAY) - ln.div_euclid(DAY) {
        0 => clock,
        1 => format!("Tomorrow {clock}"),
        _ => {
            let (_, m, d) = civil_from_days(ld.div_euclid(DAY));
            format!("{} {d} {clock}", MONTHS[m as usize - 1])
        }
    };
    (label, state)
}

/// File name for a note saved to the shelf: `Note 2026-12-01 17.30 - first words.txt`.
pub fn note_file_name(text: &str, now: u64, offset: i64) -> String {
    let local = now as i64 + offset;
    let (y, m, d) = civil_from_days(local.div_euclid(DAY));
    let secs = local.rem_euclid(DAY);
    let words: String = text
        .chars()
        .map(|c| if c.is_control() || "\\/:*?\"<>|".contains(c) { ' ' } else { c })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let mut head: String = words.chars().take(40).collect();
    head = head.trim().trim_end_matches('.').to_string();
    let stamp = format!("Note {y}-{m:02}-{d:02} {:02}.{:02}", secs / 3600, secs % 3600 / 60);
    if head.is_empty() {
        format!("{stamp}.txt")
    } else {
        format!("{stamp} - {head}.txt")
    }
}

// ------------------------------------------------------------------------ list
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Task {
    pub text: String,
    /// Unix seconds.
    pub due: Option<u64>,
    pub done: bool,
    pub created: u64,
    /// The "due soon" and "due now" alerts that have already been shown (or no longer apply).
    soon_sent: bool,
    due_sent: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AlertKind {
    Soon,
    Due,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Alert {
    pub text: String,
    pub kind: AlertKind,
}

/// The task list, kept in display order: open tasks by due time (those without one last), then
/// finished tasks. List positions are display positions.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Tasks {
    items: Vec<Task>,
}

impl Tasks {
    pub const fn new() -> Self {
        Tasks { items: Vec::new() }
    }

    pub fn items(&self) -> &[Task] {
        &self.items
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    pub fn open_count(&self) -> usize {
        self.items.iter().filter(|t| !t.done).count()
    }

    pub fn done_count(&self) -> usize {
        self.items.len() - self.open_count()
    }

    fn resort(&mut self) {
        self.items.sort_by_key(|t| (t.done, t.due.unwrap_or(u64::MAX), t.created));
    }

    /// Alerts that no longer make sense at `now` count as shown: no "due soon" for a task that is
    /// already inside the window or past due.
    fn settle(t: &mut Task, now: u64) {
        match t.due {
            Some(d) => {
                t.soon_sent = d <= now + SOON_SECS;
                t.due_sent = d <= now;
            }
            None => {
                t.soon_sent = true;
                t.due_sent = true;
            }
        }
    }

    /// Add a task. False for an empty title or a full list.
    pub fn add(&mut self, text: &str, due: Option<u64>, now: u64) -> bool {
        let text = clip_text(text);
        if text.is_empty() || self.items.len() >= MAX_TASKS {
            return false;
        }
        let mut t = Task { text, due, done: false, created: now, soon_sent: false, due_sent: false };
        Self::settle(&mut t, now);
        self.items.push(t);
        self.resort();
        true
    }

    /// Tick or untick task `i`. Unticking a task whose time has gone by does not alert again.
    pub fn toggle(&mut self, i: usize, now: u64) {
        if let Some(t) = self.items.get_mut(i) {
            t.done = !t.done;
            Self::settle(t, now);
            self.resort();
        }
    }

    pub fn remove(&mut self, i: usize) {
        if i < self.items.len() {
            self.items.remove(i);
        }
    }

    /// Delete every finished task; returns how many.
    pub fn clear_done(&mut self) -> usize {
        let n = self.items.len();
        self.items.retain(|t| !t.done);
        n - self.items.len()
    }

    /// The alerts that are due at `now`, each reported once. A task past its due time reports
    /// `Due` only; the earlier `Soon` is skipped.
    pub fn take_alerts(&mut self, now: u64) -> Vec<Alert> {
        let mut out = Vec::new();
        for t in self.items.iter_mut().filter(|t| !t.done) {
            let Some(d) = t.due else { continue };
            if !t.due_sent && d <= now {
                t.due_sent = true;
                t.soon_sent = true;
                out.push(Alert { text: t.text.clone(), kind: AlertKind::Due });
            } else if !t.soon_sent && d.saturating_sub(SOON_SECS) <= now {
                t.soon_sent = true;
                out.push(Alert { text: t.text.clone(), kind: AlertKind::Soon });
            }
        }
        out
    }

    /// Unix seconds of the next alert still to come, if any.
    pub fn next_wake(&self) -> Option<u64> {
        self.items
            .iter()
            .filter(|t| !t.done)
            .filter_map(|t| {
                let d = t.due?;
                if !t.soon_sent {
                    Some(d.saturating_sub(SOON_SECS))
                } else if !t.due_sent {
                    Some(d)
                } else {
                    None
                }
            })
            .min()
    }

    /// The open task due soonest, for the compact summary.
    pub fn next_due(&self) -> Option<&Task> {
        self.items.iter().filter(|t| !t.done && t.due.is_some()).min_by_key(|t| t.due)
    }

    /// One line per task: `T<TAB>done<TAB>due<TAB>created<TAB>text` (`0` = no due time).
    pub fn to_text(&self) -> String {
        let mut s = String::new();
        for t in &self.items {
            s.push_str(&format!("T\t{}\t{}\t{}\t{}\n", u8::from(t.done), t.due.unwrap_or(0), t.created, t.text));
        }
        s
    }

    /// Read the text form, skipping damaged lines. Alerts for times already gone by are not repeated.
    pub fn from_text(text: &str, now: u64) -> Tasks {
        let mut list = Tasks::default();
        for line in text.lines() {
            let mut p = line.splitn(5, '\t');
            if p.next() != Some("T") {
                continue;
            }
            let (Some(done), Some(due), Some(created), Some(body)) =
                (p.next().and_then(|d| d.parse::<u8>().ok()), p.next().and_then(|d| d.parse::<u64>().ok()), p.next().and_then(|c| c.parse::<u64>().ok()), p.next())
            else {
                continue;
            };
            let text = clip_text(body);
            if text.is_empty() || list.items.len() >= MAX_TASKS {
                continue;
            }
            let mut t = Task { text, due: (due != 0).then_some(due), done: done == 1, created, soon_sent: false, due_sent: false };
            Self::settle(&mut t, now);
            list.items.push(t);
        }
        list.resort();
        list
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 2026-12-01 12:00 UTC.
    const NOW: u64 = 1_796_126_400;
    const CET: i64 = 3600;

    #[test]
    fn clock_formats() {
        assert_eq!(parse_clock(&["17:00"]), Some((17, 0)));
        assert_eq!(parse_clock(&["9:30"]), Some((9, 30)));
        assert_eq!(parse_clock(&["5pm"]), Some((17, 0)));
        assert_eq!(parse_clock(&["5", "PM"]), Some((17, 0)));
        assert_eq!(parse_clock(&["5:45pm"]), Some((17, 45)));
        assert_eq!(parse_clock(&["12am"]), Some((0, 0)));
        assert_eq!(parse_clock(&["12pm"]), Some((12, 0)));
        assert_eq!(parse_clock(&["0:15"]), Some((0, 15)));
        for bad in [&["17"][..], &["24:00"], &["13pm"], &["0am"], &["9:60"], &[], &["a", "b", "c"], &["noon"]] {
            assert_eq!(parse_clock(bad), None, "{bad:?}");
        }
    }

    #[test]
    fn task_text_and_due_clause() {
        assert_eq!(parse_task("buy milk"), ("buy milk".into(), Due::None));
        assert_eq!(parse_task("call Anna due 17:00"), ("call Anna".into(), Due::At(17, 0)));
        assert_eq!(parse_task("call Anna DUE 5 pm"), ("call Anna".into(), Due::At(17, 0)));
        assert_eq!(parse_task("send report due tomorrow"), ("send report".into(), Due::Tomorrow(None)));
        assert_eq!(parse_task("send report due tomorrow 9:30"), ("send report".into(), Due::Tomorrow(Some((9, 30)))));
        assert_eq!(parse_task("gym due today 18:00"), ("gym".into(), Due::At(18, 0)));
        // the last "due" counts, an earlier one stays in the title
        assert_eq!(parse_task("pay due invoice due 8:00"), ("pay due invoice".into(), Due::At(8, 0)));
        // "due" without a usable time is plain text
        assert_eq!(parse_task("rent is due soon"), ("rent is due soon".into(), Due::None));
        assert_eq!(parse_task("x due"), ("x due".into(), Due::None));
        // whitespace is collapsed, an empty title comes back empty
        assert_eq!(parse_task("  a   b  ").0, "a b");
        assert_eq!(parse_task("due 17:00"), (String::new(), Due::At(17, 0)));
        assert_eq!(parse_task("").0, "");
        assert_eq!(parse_task(&"x".repeat(300)).0.chars().count(), MAX_TEXT_CHARS);
    }

    #[test]
    fn due_resolves_against_the_local_clock() {
        // NOW is 13:00 local (CET)
        let day = |t: u64| (t as i64 + CET).div_euclid(DAY);
        let today17 = resolve_due(Due::At(17, 0), NOW, CET).unwrap();
        assert_eq!(today17, NOW + 4 * 3600);
        // a time that has passed means tomorrow
        let tomorrow8 = resolve_due(Due::At(8, 0), NOW, CET).unwrap();
        assert_eq!(tomorrow8, NOW + 19 * 3600);
        assert_eq!(day(tomorrow8), day(NOW) + 1);
        // exactly now is also in the past
        assert_eq!(resolve_due(Due::At(13, 0), NOW, CET), Some(NOW + DAY as u64));
        assert_eq!(resolve_due(Due::Tomorrow(None), NOW, CET), Some(NOW + 20 * 3600));
        assert_eq!(resolve_due(Due::Tomorrow(Some((17, 0))), NOW, CET), Some(NOW + 28 * 3600));
        assert_eq!(resolve_due(Due::None, NOW, CET), None);
        // west of UTC: 12:00 UTC is 07:00 local, so 17:00 is ten hours away
        assert_eq!(resolve_due(Due::At(17, 0), NOW, -5 * 3600), Some(NOW + 10 * 3600));
        assert_eq!(describe_due(Due::At(7, 5)), "due 07:05");
        assert_eq!(describe_due(Due::Tomorrow(None)), "due tomorrow 09:00");
        assert_eq!(describe_due(Due::None), "no due time");
    }

    #[test]
    fn dates_and_labels() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(11_017), (2000, 3, 1));
        assert_eq!(civil_from_days(20_788), (2026, 12, 1));
        assert_eq!(civil_from_days(-1), (1969, 12, 31));
        let l = |due: u64| due_label(due, NOW, CET);
        assert_eq!(l(NOW - 1), ("Overdue".into(), DueState::Overdue));
        assert_eq!(l(NOW), ("Overdue".into(), DueState::Overdue));
        assert_eq!(l(NOW + 3 * 600), ("13:30".into(), DueState::Later));
        assert_eq!(l(NOW + 600), ("13:10".into(), DueState::Soon));
        assert_eq!(l(NOW + 4 * 3600), ("17:00".into(), DueState::Later));
        assert_eq!(l(NOW + 20 * 3600), ("Tomorrow 09:00".into(), DueState::Later));
        assert_eq!(l(NOW + 4 * 86_400 + 3600), ("Dec 5 14:00".into(), DueState::Later));
        // across midnight the day is the local one
        assert_eq!(due_label(NOW + 11 * 3600 + 1800, NOW, CET).0, "Tomorrow 00:30");
    }

    #[test]
    fn note_names_are_safe_and_stamped() {
        assert_eq!(note_file_name("milk, eggs", NOW, CET), "Note 2026-12-01 13.00 - milk, eggs.txt");
        let n = note_file_name("a/b:c*d?e\"f<g>h|i\\j\tk", NOW, CET);
        assert_eq!(n, "Note 2026-12-01 13.00 - a b c d e f g h i j k.txt");
        assert_eq!(note_file_name("   ", NOW, CET), "Note 2026-12-01 13.00.txt");
        assert_eq!(note_file_name("ends with dot.", NOW, CET), "Note 2026-12-01 13.00 - ends with dot.txt");
        let long = note_file_name(&"word ".repeat(30), NOW, CET);
        assert!(long.chars().count() < 70, "{long}");
        // midnight rolls into the next local date
        assert!(note_file_name("x", NOW + 11 * 3600, CET).starts_with("Note 2026-12-02 00.00"));
    }

    #[test]
    fn list_is_kept_in_display_order() {
        let mut l = Tasks::new();
        assert!(l.add("no time", None, NOW));
        assert!(l.add("later", Some(NOW + 7200), NOW + 1));
        assert!(l.add("sooner", Some(NOW + 3600), NOW + 2));
        assert!(!l.add("   ", None, NOW));
        let names = |l: &Tasks| l.items().iter().map(|t| t.text.clone()).collect::<Vec<_>>();
        assert_eq!(names(&l), vec!["sooner", "later", "no time"]);
        // ticking moves a task to the end; unticking brings it back
        l.toggle(0, NOW);
        assert_eq!(names(&l), vec!["later", "no time", "sooner"]);
        assert_eq!((l.open_count(), l.done_count()), (2, 1));
        l.toggle(2, NOW);
        assert_eq!(names(&l), vec!["sooner", "later", "no time"]);
        l.toggle(1, NOW);
        assert_eq!(l.clear_done(), 1);
        assert_eq!(names(&l), vec!["sooner", "no time"]);
        l.remove(0);
        l.remove(9); // out of range: nothing
        assert_eq!(names(&l), vec!["no time"]);
        l.toggle(7, NOW); // out of range: nothing
        assert_eq!(l.len(), 1);
    }

    #[test]
    fn the_list_has_a_limit() {
        let mut l = Tasks::new();
        for i in 0..MAX_TASKS {
            assert!(l.add(&format!("t{i}"), None, NOW));
        }
        assert!(!l.add("one too many", None, NOW));
        assert_eq!(l.len(), MAX_TASKS);
    }

    #[test]
    fn alerts_fire_once_soon_then_due() {
        let mut l = Tasks::new();
        let due = NOW + 3600;
        l.add("call", Some(due), NOW);
        l.add("plain", None, NOW);
        assert_eq!(l.next_wake(), Some(due - SOON_SECS));
        assert!(l.take_alerts(NOW + 10).is_empty());
        let a = l.take_alerts(due - SOON_SECS);
        assert_eq!(a, vec![Alert { text: "call".into(), kind: AlertKind::Soon }]);
        assert!(l.take_alerts(due - SOON_SECS + 1).is_empty());
        assert_eq!(l.next_wake(), Some(due));
        assert_eq!(l.take_alerts(due), vec![Alert { text: "call".into(), kind: AlertKind::Due }]);
        assert!(l.take_alerts(due + 100).is_empty());
        assert_eq!(l.next_wake(), None);
    }

    #[test]
    fn a_late_wake_up_gives_only_the_due_alert() {
        let mut l = Tasks::new();
        l.add("call", Some(NOW + 3600), NOW);
        let a = l.take_alerts(NOW + 7200); // the machine slept through both
        assert_eq!(a.len(), 1);
        assert_eq!(a[0].kind, AlertKind::Due);
    }

    #[test]
    fn a_task_added_inside_the_window_skips_the_soon_alert() {
        let mut l = Tasks::new();
        l.add("quick", Some(NOW + 300), NOW);
        assert_eq!(l.next_wake(), Some(NOW + 300));
        assert!(l.take_alerts(NOW + 1).is_empty());
        assert_eq!(l.take_alerts(NOW + 300).len(), 1);
        // already overdue when added: nothing to announce
        l.add("old", Some(NOW - 5), NOW);
        assert!(l.take_alerts(NOW + 400).is_empty());
    }

    #[test]
    fn done_tasks_stay_quiet_and_unticking_does_not_repeat() {
        let mut l = Tasks::new();
        l.add("call", Some(NOW + 3600), NOW);
        l.toggle(0, NOW);
        assert_eq!(l.next_wake(), None);
        assert!(l.take_alerts(NOW + 7200).is_empty());
        // unticked after the time has gone: overdue, not announced again
        l.toggle(0, NOW + 7200);
        assert!(l.take_alerts(NOW + 7201).is_empty());
        assert_eq!(l.next_wake(), None);
        // unticked before the time: the alerts are due again
        let mut m = Tasks::new();
        m.add("call", Some(NOW + 3600), NOW);
        m.toggle(0, NOW);
        m.toggle(0, NOW + 10);
        assert_eq!(m.next_wake(), Some(NOW + 3600 - SOON_SECS));
    }

    #[test]
    fn next_due_is_the_soonest_open_task() {
        let mut l = Tasks::new();
        assert!(l.next_due().is_none());
        l.add("b", Some(NOW + 200), NOW);
        l.add("a", Some(NOW + 100), NOW);
        l.add("c", None, NOW);
        assert_eq!(l.next_due().unwrap().text, "a");
        l.toggle(0, NOW);
        assert_eq!(l.next_due().unwrap().text, "b");
    }

    #[test]
    fn text_round_trip_skips_damage_and_stays_quiet() {
        let mut l = Tasks::new();
        l.add("call Anna", Some(NOW + 100), NOW);
        l.add("tab\tin\nname", None, NOW + 1);
        l.toggle(1, NOW);
        let back = Tasks::from_text(&l.to_text(), NOW + 5000);
        assert_eq!(back.items().len(), 2);
        assert_eq!(back.items()[1].text, "tab in name");
        assert!(back.items()[1].done && !back.items()[0].done);
        // everything that is already past stays quiet after a restart
        let mut b = back;
        assert!(b.take_alerts(NOW + 6000).is_empty());
        let damaged = "X\t0\t0\t0\tbad kind\nT\tx\t0\t0\tbad done\nT\t0\t5\nT\t0\t0\t7\t\nT\t0\t0\t7\tfine\n\nT\t1\t0\t8\tdone one\n";
        let d = Tasks::from_text(damaged, NOW);
        assert_eq!(d.items().iter().map(|t| t.text.as_str()).collect::<Vec<_>>(), vec!["fine", "done one"]);
        assert!(Tasks::from_text("", NOW).is_empty());
        // a future task keeps its alerts across a restart
        let mut f = Tasks::new();
        f.add("later", Some(NOW + 7200), NOW);
        assert_eq!(Tasks::from_text(&f.to_text(), NOW).next_wake(), Some(NOW + 7200 - SOON_SECS));
    }
}
