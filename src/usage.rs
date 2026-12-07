//! How often and how recently the launcher opened each app and file: the data behind the empty
//! query's "Recent" sections and the frequency boost in app ranking.
//!
//! Pure: the app reads and writes the text form (`usage.txt`, next to `config.ini`) itself.

/// Entries kept; the least used and oldest go first.
pub const MAX_ENTRIES: usize = 300;
/// Highest rank boost an app can earn. Smaller than the gap between match tiers, so frequency
/// reorders similar matches without lifting a weak match over a strong one.
pub const MAX_BOOST: u32 = 80;
const BOOST_PER_USE: u32 = 4;
/// A count halves for every this many idle days, so old habits fade.
const HALF_LIFE_DAYS: u64 = 30;
const DAY: u64 = 86_400;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    App,
    File,
}

impl Kind {
    fn tag(self) -> char {
        match self {
            Kind::App => 'A',
            Kind::File => 'F',
        }
    }
}

/// A usage entry as the launcher lists it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Recent<'a> {
    pub kind: Kind,
    pub key: &'a str,
    pub count: u32,
    pub last: u64,
}

/// "today", "yesterday", "3 days ago" for a whole number of days back (UTC days).
pub fn day_label(days: i64) -> String {
    match days {
        ..=0 => "today".into(),
        1 => "yesterday".into(),
        n => format!("{n} days ago"),
    }
}

/// How long ago `last` was, in the words above.
pub fn age_label(last: u64, now: u64) -> String {
    day_label((now / DAY) as i64 - (last / DAY) as i64)
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct Entry {
    kind: Kind,
    /// Shortcut or file path.
    key: String,
    count: u32,
    /// Unix seconds of the last use.
    last: u64,
}

fn decayed(count: u32, last: u64, now: u64) -> u32 {
    let halvings = (now.saturating_sub(last) / (HALF_LIFE_DAYS * DAY)).min(16);
    count >> halvings
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Usage {
    entries: Vec<Entry>,
}

impl Usage {
    pub const fn new() -> Self {
        Usage { entries: Vec::new() }
    }

    fn position(&self, kind: Kind, key: &str) -> Option<usize> {
        self.entries.iter().position(|e| e.kind == kind && e.key.eq_ignore_ascii_case(key))
    }

    pub fn record(&mut self, kind: Kind, key: &str, now: u64) {
        if key.is_empty() || key.contains(['\t', '\n', '\r']) {
            return;
        }
        match self.position(kind, key) {
            Some(i) => {
                let e = &mut self.entries[i];
                e.count = decayed(e.count, e.last, now).saturating_add(1);
                e.last = now;
                e.key = key.to_string();
            }
            None => self.entries.push(Entry { kind, key: key.to_string(), count: 1, last: now }),
        }
        if self.entries.len() > MAX_ENTRIES {
            let weakest = (0..self.entries.len())
                .min_by_key(|&i| (decayed(self.entries[i].count, self.entries[i].last, now), self.entries[i].last))
                .unwrap_or(0);
            self.entries.remove(weakest);
        }
    }

    /// Drop an entry whose target is gone.
    pub fn forget(&mut self, kind: Kind, key: &str) {
        if let Some(i) = self.position(kind, key) {
            self.entries.remove(i);
        }
    }

    /// Rank boost for an app: 4 points per (decayed) use, at most `MAX_BOOST`.
    pub fn boost(&self, key: &str, now: u64) -> u32 {
        self.position(Kind::App, key)
            .map_or(0, |i| (decayed(self.entries[i].count, self.entries[i].last, now) * BOOST_PER_USE).min(MAX_BOOST))
    }

    /// Every entry, most recently used first: what the empty launcher lists under "Recent".
    pub fn recent_mixed(&self, limit: usize) -> Vec<Recent<'_>> {
        let mut v: Vec<&Entry> = self.entries.iter().collect();
        v.sort_by(|a, b| b.last.cmp(&a.last).then(b.count.cmp(&a.count)));
        v.into_iter().take(limit).map(|e| Recent { kind: e.kind, key: &e.key, count: e.count, last: e.last }).collect()
    }

    /// Keys of one kind, most recently used first.
    pub fn recent(&self, kind: Kind, limit: usize) -> Vec<&str> {
        let mut v: Vec<&Entry> = self.entries.iter().filter(|e| e.kind == kind).collect();
        v.sort_by(|a, b| b.last.cmp(&a.last).then(b.count.cmp(&a.count)));
        v.into_iter().take(limit).map(|e| e.key.as_str()).collect()
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// One line per entry: `A<TAB>count<TAB>last<TAB>path` (`F` for files).
    pub fn to_text(&self) -> String {
        let mut s = String::new();
        for e in &self.entries {
            s.push_str(&format!("{}\t{}\t{}\t{}\n", e.kind.tag(), e.count, e.last, e.key));
        }
        s
    }

    pub fn from_text(text: &str) -> Usage {
        let mut u = Usage::default();
        for line in text.lines() {
            let mut p = line.splitn(4, '\t');
            let kind = match p.next() {
                Some("A") => Kind::App,
                Some("F") => Kind::File,
                _ => continue,
            };
            let (Some(count), Some(last), Some(key)) =
                (p.next().and_then(|c| c.parse().ok()), p.next().and_then(|l| l.parse().ok()), p.next())
            else {
                continue;
            };
            if !key.is_empty() && u.position(kind, key).is_none() && u.entries.len() < MAX_ENTRIES {
                u.entries.push(Entry { kind, key: key.to_string(), count, last });
            }
        }
        u
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_grow_and_keys_ignore_case() {
        let mut u = Usage::default();
        u.record(Kind::App, "C:\\Menu\\Chrome.lnk", 100);
        u.record(Kind::App, "c:\\menu\\chrome.lnk", 200);
        u.record(Kind::File, "C:\\a.txt", 300);
        assert_eq!(u.len(), 2);
        assert_eq!(u.boost("C:\\MENU\\chrome.lnk", 200), 2 * BOOST_PER_USE);
        // an app and a file with the same key stay separate
        assert_eq!(u.boost("C:\\a.txt", 300), 0);
        assert_eq!(u.boost("C:\\unknown.lnk", 300), 0);
    }

    #[test]
    fn boost_is_capped_and_fades() {
        let mut u = Usage::default();
        for i in 0..50 {
            u.record(Kind::App, "x.lnk", 1000 + i);
        }
        assert_eq!(u.boost("x.lnk", 1100), MAX_BOOST);
        let later = 1100 + HALF_LIFE_DAYS * DAY;
        assert_eq!(u.boost("x.lnk", later), MAX_BOOST); // 25 uses is still above the cap
        assert!(u.boost("x.lnk", 1100 + 3 * HALF_LIFE_DAYS * DAY) < MAX_BOOST);
        assert_eq!(u.boost("x.lnk", 1100 + 40 * HALF_LIFE_DAYS * DAY), 0);
        // a single old use loses its weight: the next use starts from the faded count
        let mut v = Usage::default();
        v.record(Kind::App, "y.lnk", 0);
        v.record(Kind::App, "y.lnk", 2 * HALF_LIFE_DAYS * DAY);
        assert_eq!(v.boost("y.lnk", 2 * HALF_LIFE_DAYS * DAY), BOOST_PER_USE);
    }

    #[test]
    fn recent_lists_newest_first_per_kind() {
        let mut u = Usage::default();
        u.record(Kind::App, "a.lnk", 10);
        u.record(Kind::File, "f1", 20);
        u.record(Kind::App, "b.lnk", 30);
        u.record(Kind::File, "f2", 40);
        u.record(Kind::App, "a.lnk", 50);
        assert_eq!(u.recent(Kind::App, 5), vec!["a.lnk", "b.lnk"]);
        assert_eq!(u.recent(Kind::File, 1), vec!["f2"]);
        assert!(Usage::default().recent(Kind::App, 3).is_empty());
    }

    #[test]
    fn mixed_recents_and_age_words() {
        let mut u = Usage::default();
        u.record(Kind::App, "a.lnk", 10);
        u.record(Kind::File, "f", 20);
        u.record(Kind::App, "a.lnk", 30);
        let r = u.recent_mixed(5);
        assert_eq!(r.iter().map(|e| (e.kind, e.key, e.count)).collect::<Vec<_>>(), vec![(Kind::App, "a.lnk", 2), (Kind::File, "f", 1)]);
        assert_eq!(u.recent_mixed(1).len(), 1);
        assert_eq!(age_label(DAY * 5 + 10, DAY * 5 + 20), "today");
        assert_eq!(age_label(DAY * 4 + 86_000, DAY * 5 + 5), "yesterday");
        assert_eq!(age_label(DAY, DAY * 4), "3 days ago");
        assert_eq!(age_label(DAY * 9, DAY), "today"); // a clock set back never reads as the future
    }

    #[test]
    fn the_weakest_entry_goes_when_full() {
        let mut u = Usage::default();
        for i in 0..MAX_ENTRIES {
            u.record(Kind::File, &format!("f{i}"), 1000 + i as u64);
        }
        u.record(Kind::File, "f5", 5000); // used twice: survives
        u.record(Kind::File, "new", 6000);
        assert_eq!(u.len(), MAX_ENTRIES);
        let keys = u.recent(Kind::File, MAX_ENTRIES);
        assert!(keys.contains(&"new") && keys.contains(&"f5") && !keys.contains(&"f0"));
    }

    #[test]
    fn forget_and_bad_keys() {
        let mut u = Usage::default();
        u.record(Kind::File, "gone.txt", 1);
        u.record(Kind::File, "", 1);
        u.record(Kind::File, "tab\tname", 1);
        assert_eq!(u.len(), 1);
        u.forget(Kind::File, "GONE.txt");
        assert!(u.is_empty());
        u.forget(Kind::File, "never"); // no panic
    }

    #[test]
    fn text_round_trip_skips_damage() {
        let mut u = Usage::default();
        u.record(Kind::App, "C:\\Menu\\Code.lnk", 100);
        u.record(Kind::App, "C:\\Menu\\Code.lnk", 150);
        u.record(Kind::File, "C:\\My Docs\\report v2.pdf", 200);
        assert_eq!(Usage::from_text(&u.to_text()), u);
        let damaged = "X\t1\t1\tbad kind\nA\tmany\t1\tbad count\nA\t1\n\nA\t2\t5\tgood.lnk\nA\t3\t6\tGOOD.lnk\nF\t1\t1\t\n";
        let r = Usage::from_text(damaged);
        assert_eq!(r.len(), 1);
        assert_eq!(r.recent(Kind::App, 3), vec!["good.lnk"]);
        assert!(Usage::from_text("").is_empty());
    }
}
