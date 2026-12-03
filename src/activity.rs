//! Pure logic behind the activity peeks: download progress, Wi-Fi connect / disconnect and the
//! "camera or microphone just started" decision. The Windows side (folder watching, the network
//! status event, the registry) lives in `devices.rs` and `app.rs`; everything here takes plain
//! values so it can be unit tested.

use crate::util::{fmt_bytes, fmt_rate};
use std::collections::HashMap;

// ------------------------------------------------------------------ downloads

/// Suffixes browsers append to a file while it is still being written.
const PART_SUFFIXES: [&str; 5] = [".crdownload", ".part", ".download", ".partial", ".tmp"];
/// Files smaller than this are not worth an announcement (temp files of other programs).
const MIN_BYTES: u64 = 256 * 1024;
/// While a partial file exists the folder is re-read this often (ms); directory change
/// notifications alone arrive too irregularly for a steady speed reading.
pub const SCAN_EVERY_MS: u64 = 2000;
/// Weight of the newest speed sample in the smoothed rate.
const SMOOTH: f64 = 0.4;
/// A file that has not grown for this long counts as stalled (rate 0).
const STALL_MS: u64 = 3000;

/// Final file name of a partial download (`report.pdf.crdownload` -> `report.pdf`), `None` for
/// any other file.
pub fn part_name(file: &str) -> Option<&str> {
    let lower = file.to_ascii_lowercase();
    PART_SUFFIXES.iter().find_map(|s| {
        let stem = file.get(..file.len().checked_sub(s.len())?)?;
        (lower.ends_with(s) && !stem.is_empty()).then_some(stem)
    })
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Part {
    /// File name the download will have when it is finished.
    pub name: String,
    pub size: u64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Progress {
    pub name: String,
    pub size: u64,
    /// Smoothed bytes per second.
    pub rate: f64,
    /// Other downloads running at the same time.
    pub others: usize,
    /// First report for this file.
    pub fresh: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Event {
    Progress(Progress),
    Done { name: String, size: u64 },
}

struct Track {
    size: u64,
    at: u64,
    last_growth: u64,
    rate: f64,
    grew: bool,
    announced: bool,
}

/// Follows partial files between folder scans.
#[derive(Default)]
pub struct Downloads {
    tracks: HashMap<String, Track>,
}

impl Downloads {
    /// No partial file is being followed, so no rescan has to be scheduled.
    pub fn idle(&self) -> bool {
        self.tracks.is_empty()
    }

    /// Feed one scan (`now` in ms on any monotonic clock). `exists` tells whether a finished file
    /// of that name is in the folder: a partial that vanished without one was cancelled.
    pub fn observe(&mut self, parts: &[Part], now: u64, exists: &dyn Fn(&str) -> bool) -> Vec<Event> {
        let mut events = Vec::new();
        let gone: Vec<String> =
            self.tracks.keys().filter(|k| !parts.iter().any(|p| &p.name == *k)).cloned().collect();
        for name in gone {
            if let Some(t) = self.tracks.remove(&name) {
                if t.grew && t.size >= MIN_BYTES && exists(&name) {
                    events.push(Event::Done { name, size: t.size });
                }
            }
        }
        for p in parts {
            let t = self.tracks.entry(p.name.clone()).or_insert(Track {
                size: p.size,
                at: now,
                last_growth: now,
                rate: 0.0,
                grew: false,
                announced: false,
            });
            if p.size > t.size {
                let dt = now.saturating_sub(t.at).max(1) as f64;
                let sample = (p.size - t.size) as f64 * 1000.0 / dt;
                t.rate = if t.grew { t.rate * (1.0 - SMOOTH) + sample * SMOOTH } else { sample };
                t.grew = true;
                t.last_growth = now;
            } else if now.saturating_sub(t.last_growth) >= STALL_MS {
                t.rate = 0.0;
            }
            t.size = p.size;
            t.at = now;
        }
        let mut live: Vec<(&String, &mut Track)> =
            self.tracks.iter_mut().filter(|(_, t)| t.grew && t.size >= MIN_BYTES).collect();
        live.sort_by(|a, b| {
            b.1.rate.total_cmp(&a.1.rate).then(b.1.size.cmp(&a.1.size)).then_with(|| a.0.cmp(b.0))
        });
        let others = live.len().saturating_sub(1);
        if let Some((name, t)) = live.into_iter().next() {
            let fresh = !t.announced;
            t.announced = true;
            events.push(Event::Progress(Progress { name: name.clone(), size: t.size, rate: t.rate, others, fresh }));
        }
        events
    }
}

/// Peek text for a progress report: (title, detail).
pub fn progress_lines(p: &Progress) -> (String, String) {
    let mut detail = fmt_bytes(p.size as usize);
    if p.rate >= 1.0 {
        detail.push_str(" · ");
        detail.push_str(&fmt_rate(p.rate));
    }
    if p.others > 0 {
        detail.push_str(&format!(" · +{}", p.others));
    }
    (p.name.clone(), detail)
}

/// Peek text for a finished download.
pub fn done_lines(name: &str, size: u64) -> (String, String) {
    (name.to_string(), format!("Download complete · {}", fmt_bytes(size as usize)))
}

// ---------------------------------------------------------------------- Wi-Fi

/// What the default network connection looks like right now.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Link {
    /// Nothing connected.
    Down,
    /// Ethernet or another non-Wi-Fi link.
    Other,
    Wifi { ssid: String, mbps: u32 },
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum WifiEvent {
    Connected { ssid: String, mbps: u32 },
    Disconnected { ssid: String },
}

/// The same event twice within this window (a flapping access point) is announced once.
const WIFI_DEDUP_MS: u64 = 4000;

#[derive(Default)]
pub struct Wifi {
    cur: Option<Link>,
    recent: Vec<(WifiEvent, u64)>,
}

impl Wifi {
    /// Feed the current link. The first observation only records the starting state.
    pub fn observe(&mut self, link: Link, now: u64) -> Option<WifiEvent> {
        let prev = self.cur.replace(link.clone())?;
        let ev = match (prev, link) {
            (Link::Wifi { ssid: a, .. }, Link::Wifi { ssid: b, .. }) if a == b => None,
            (_, Link::Wifi { ssid, mbps }) => Some(WifiEvent::Connected { ssid, mbps }),
            (Link::Wifi { ssid, .. }, _) => Some(WifiEvent::Disconnected { ssid }),
            _ => None,
        }?;
        self.recent.retain(|(_, t)| now.saturating_sub(*t) < WIFI_DEDUP_MS);
        if self.recent.iter().any(|(e, _)| *e == ev) {
            return None;
        }
        self.recent.push((ev.clone(), now));
        Some(ev)
    }
}

/// "866 Mbps", "1.2 Gbps".
pub fn fmt_link_speed(mbps: u32) -> String {
    if mbps >= 1000 {
        format!("{:.1} Gbps", mbps as f64 / 1000.0)
    } else {
        format!("{mbps} Mbps")
    }
}

/// Peek text for a Wi-Fi event: (title, detail). `rtt` is the latency to the probe host once known.
pub fn wifi_lines(ev: &WifiEvent, rtt: Option<u32>) -> (String, String) {
    match ev {
        WifiEvent::Connected { ssid, mbps } => {
            let mut detail = "Connected".to_string();
            if *mbps > 0 {
                detail.push_str(" · ");
                detail.push_str(&fmt_link_speed(*mbps));
            }
            if let Some(ms) = rtt {
                detail.push_str(&format!(" · {ms} ms"));
            }
            (ssid.clone(), detail)
        }
        WifiEvent::Disconnected { ssid } => ("Wi-Fi disconnected".to_string(), ssid.clone()),
    }
}

// ----------------------------------------------------------- camera / microphone

/// Whether a consent-store entry says the device is open right now. Windows stamps
/// `LastUsedTimeStart` when an app opens the device and `LastUsedTimeStop` when it closes it;
/// while it is open Stop is either 0 or still the value of the previous session, so "open" means
/// Start is newer than Stop.
pub fn consent_active(start: Option<u64>, stop: Option<u64>) -> bool {
    match (start, stop) {
        (Some(start), Some(stop)) => start != 0 && start > stop,
        _ => false,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Device {
    Camera,
    Microphone,
}

/// Which device started being used between two readings of (microphone app, camera app).
/// The camera wins when both start together.
pub fn privacy_start(
    prev: (Option<&str>, Option<&str>),
    cur: (Option<&str>, Option<&str>),
) -> Option<(Device, String)> {
    if let (None, Some(app)) = (prev.1, cur.1) {
        return Some((Device::Camera, app.to_string()));
    }
    if let (None, Some(app)) = (prev.0, cur.0) {
        return Some((Device::Microphone, app.to_string()));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn part(name: &str, size: u64) -> Part {
        Part { name: name.into(), size }
    }
    const MB: u64 = 1 << 20;

    #[test]
    fn part_names() {
        assert_eq!(part_name("a.zip.crdownload"), Some("a.zip"));
        assert_eq!(part_name("Movie.MKV.PART"), Some("Movie.MKV"));
        assert_eq!(part_name("x.iso.download"), Some("x.iso"));
        assert_eq!(part_name("notes.txt"), None);
        assert_eq!(part_name(".crdownload"), None);
        assert_eq!(part_name("ünï.bin.tmp"), Some("ünï.bin"));
        assert_eq!(part_name("é"), None);
    }

    #[test]
    fn first_sighting_is_silent_and_growth_reports() {
        let mut d = Downloads::default();
        let yes = |_: &str| true;
        assert!(d.observe(&[part("a.zip", 5 * MB)], 0, &yes).is_empty());
        assert!(!d.idle());
        let ev = d.observe(&[part("a.zip", 7 * MB)], 2000, &yes);
        let [Event::Progress(p)] = ev.as_slice() else { panic!("{ev:?}") };
        assert!(p.fresh && p.others == 0 && p.size == 7 * MB);
        assert!((p.rate - MB as f64).abs() < 1.0, "{}", p.rate);
        let ev = d.observe(&[part("a.zip", 9 * MB)], 4000, &yes);
        let [Event::Progress(p)] = ev.as_slice() else { panic!() };
        assert!(!p.fresh);
    }

    #[test]
    fn rate_is_smoothed_and_stalls_to_zero() {
        let mut d = Downloads::default();
        let yes = |_: &str| true;
        d.observe(&[part("a", 4 * MB)], 0, &yes);
        d.observe(&[part("a", 6 * MB)], 2000, &yes); // 1 MB/s
        let ev = d.observe(&[part("a", 12 * MB)], 4000, &yes); // sample 3 MB/s
        let [Event::Progress(p)] = ev.as_slice() else { panic!() };
        assert!((p.rate - (MB as f64 * 0.6 + 3.0 * MB as f64 * 0.4)).abs() < 1.0);
        let ev = d.observe(&[part("a", 12 * MB)], 8000, &yes);
        let [Event::Progress(p)] = ev.as_slice() else { panic!() };
        assert_eq!(p.rate, 0.0);
        assert_eq!(progress_lines(p).1, "12.0 MB");
    }

    #[test]
    fn tiny_or_static_files_never_report() {
        let mut d = Downloads::default();
        let yes = |_: &str| true;
        d.observe(&[part("t", 10), part("s", 5 * MB)], 0, &yes);
        assert!(d.observe(&[part("t", 20), part("s", 5 * MB)], 1000, &yes).is_empty());
        // and vanishing again is not a completion
        assert!(d.observe(&[], 2000, &yes).is_empty());
        assert!(d.idle());
    }

    #[test]
    fn completion_needs_the_final_file() {
        let mut d = Downloads::default();
        let yes = |_: &str| true;
        d.observe(&[part("a.zip", 2 * MB)], 0, &yes);
        d.observe(&[part("a.zip", 3 * MB)], 1000, &yes);
        let ev = d.observe(&[], 2000, &yes);
        assert_eq!(ev, vec![Event::Done { name: "a.zip".into(), size: 3 * MB }]);

        let no = |_: &str| false;
        d.observe(&[part("b.zip", 2 * MB)], 3000, &no);
        d.observe(&[part("b.zip", 3 * MB)], 4000, &no);
        assert!(d.observe(&[], 5000, &no).is_empty(), "cancelled download");
    }

    #[test]
    fn busiest_download_leads_and_others_are_counted() {
        let mut d = Downloads::default();
        let yes = |_: &str| true;
        d.observe(&[part("slow", 2 * MB), part("fast", 2 * MB), part("mid", 2 * MB)], 0, &yes);
        let ev = d.observe(&[part("slow", 2 * MB + 100_000), part("fast", 12 * MB), part("mid", 4 * MB)], 1000, &yes);
        let [Event::Progress(p)] = ev.as_slice() else { panic!() };
        assert_eq!((p.name.as_str(), p.others), ("fast", 2));
        assert_eq!(progress_lines(p).1, "12.0 MB · 10.0 MB/s · +2");
    }

    #[test]
    fn done_text() {
        assert_eq!(done_lines("a.zip", 3 * MB), ("a.zip".to_string(), "Download complete · 3.0 MB".to_string()));
    }

    fn wifi(s: &str, m: u32) -> Link {
        Link::Wifi { ssid: s.into(), mbps: m }
    }

    #[test]
    fn wifi_first_observation_is_silent() {
        let mut w = Wifi::default();
        assert_eq!(w.observe(wifi("Home", 866), 0), None);
        assert_eq!(w.observe(wifi("Home", 433), 10_000), None, "speed change alone");
    }

    #[test]
    fn wifi_connect_disconnect_and_switch() {
        let mut w = Wifi::default();
        w.observe(Link::Down, 0);
        assert_eq!(w.observe(wifi("Home", 866), 1000), Some(WifiEvent::Connected { ssid: "Home".into(), mbps: 866 }));
        assert_eq!(w.observe(Link::Down, 20_000), Some(WifiEvent::Disconnected { ssid: "Home".into() }));
        assert_eq!(w.observe(Link::Other, 21_000), None, "down to wired is not a Wi-Fi event");
        assert_eq!(w.observe(wifi("Cafe", 72), 40_000), Some(WifiEvent::Connected { ssid: "Cafe".into(), mbps: 72 }));
        assert_eq!(w.observe(wifi("Home", 866), 60_000), Some(WifiEvent::Connected { ssid: "Home".into(), mbps: 866 }));
        assert_eq!(w.observe(Link::Other, 80_000), Some(WifiEvent::Disconnected { ssid: "Home".into() }));
    }

    #[test]
    fn wifi_flapping_is_announced_once() {
        let mut w = Wifi::default();
        w.observe(Link::Down, 0);
        assert!(w.observe(wifi("Home", 100), 10_000).is_some());
        assert!(w.observe(Link::Down, 10_500).is_some());
        assert_eq!(w.observe(wifi("Home", 100), 11_000), None, "same connect within the window");
        assert!(w.observe(wifi("Home", 100), 40_000).is_none(), "already connected");
    }

    #[test]
    fn wifi_texts() {
        let c = WifiEvent::Connected { ssid: "Home".into(), mbps: 866 };
        assert_eq!(wifi_lines(&c, None), ("Home".to_string(), "Connected · 866 Mbps".to_string()));
        assert_eq!(wifi_lines(&c, Some(12)).1, "Connected · 866 Mbps · 12 ms");
        let fast = WifiEvent::Connected { ssid: "X".into(), mbps: 2400 };
        assert_eq!(wifi_lines(&fast, None).1, "Connected · 2.4 Gbps");
        let unknown = WifiEvent::Connected { ssid: "X".into(), mbps: 0 };
        assert_eq!(wifi_lines(&unknown, Some(9)).1, "Connected · 9 ms");
        let d = WifiEvent::Disconnected { ssid: "Home".into() };
        assert_eq!(wifi_lines(&d, None), ("Wi-Fi disconnected".to_string(), "Home".to_string()));
    }

    #[test]
    fn consent_in_use_rules() {
        let t = 133_000_000_000_000_000u64;
        assert!(consent_active(Some(t), Some(0)), "Stop cleared while open");
        assert!(consent_active(Some(t + 5), Some(t)), "Stop left over from the previous session");
        assert!(!consent_active(Some(t), Some(t + 1)), "closed");
        assert!(!consent_active(Some(t), Some(t)));
        assert!(!consent_active(Some(0), Some(0)));
        assert!(!consent_active(Some(t), None));
        assert!(!consent_active(None, None));
    }

    #[test]
    fn privacy_transitions() {
        assert_eq!(privacy_start((None, None), (Some("Zoom"), None)), Some((Device::Microphone, "Zoom".into())));
        assert_eq!(privacy_start((None, None), (None, Some("Teams"))), Some((Device::Camera, "Teams".into())));
        assert_eq!(
            privacy_start((None, None), (Some("Zoom"), Some("Zoom"))),
            Some((Device::Camera, "Zoom".into())),
            "camera wins"
        );
        assert_eq!(privacy_start((Some("Zoom"), None), (Some("Zoom"), None)), None);
        assert_eq!(privacy_start((Some("Zoom"), None), (None, None)), None, "stopping is silent");
        assert_eq!(
            privacy_start((None, Some("Zoom")), (Some("Zoom"), Some("Zoom"))),
            Some((Device::Microphone, "Zoom".into()))
        );
    }
}
