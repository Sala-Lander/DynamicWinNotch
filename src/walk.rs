//! Parallel file-name search for the launcher: `ignore`'s work-stealing directory walker, one
//! worker per core, hits sent over a `crossbeam-channel` to the calling thread, which sorts them.
//! Runs only on the launcher's worker thread while the panel is open; nothing exists while it is
//! closed. The matching rules (`launcher::name_matches`, `skip_dir`) are shared with the
//! single-threaded reference version in `launcher.rs`, which has the tests.

use crate::launcher;
use ignore::{WalkBuilder, WalkState};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

/// Folders deeper than this are not entered.
const MAX_DEPTH: usize = 8;
/// Stop walking once this many names matched (the newest `max` of them are kept).
const MAX_HITS: usize = 400;

/// Files and folders below `roots` whose name contains every word of `query`, newest first, at
/// most `max`. Gives up after `budget` (a best-effort answer beats a late one). Roots listed
/// earlier are not walked a second time below a later root.
pub fn scan(roots: &[PathBuf], query: &str, max: usize, budget: Duration) -> Vec<String> {
    let toks = Arc::new(launcher::query_tokens(query));
    if toks.is_empty() {
        return Vec::new();
    }
    let existing: Vec<PathBuf> = roots.iter().filter(|r| r.is_dir()).cloned().collect();
    let Some((first, rest)) = existing.split_first() else { return Vec::new() };
    let t0 = Instant::now();

    let mut b = WalkBuilder::new(first.as_path());
    for r in rest {
        b.add(r.as_path());
    }
    let claimed: Arc<HashSet<PathBuf>> = Arc::new(existing.iter().cloned().collect());
    let threads = std::thread::available_parallelism().map_or(2, |n| n.get()).clamp(2, 6);
    b.hidden(false)
        .parents(false)
        .ignore(false)
        .git_ignore(false)
        .git_global(false)
        .git_exclude(false)
        .follow_links(false)
        .max_depth(Some(MAX_DEPTH))
        .threads(threads)
        .filter_entry(move |e| {
            if e.depth() == 0 {
                return true;
            }
            if !e.file_type().map_or(false, |t| t.is_dir()) {
                return true;
            }
            !(e.file_name().to_str().map_or(false, launcher::skip_dir) || claimed.contains(e.path()))
        });

    let (tx, rx) = crossbeam_channel::unbounded::<(SystemTime, String)>();
    let stop = Arc::new(AtomicBool::new(false));
    let found = Arc::new(AtomicUsize::new(0));
    b.build_parallel().run(|| {
        let tx = tx.clone();
        let stop = stop.clone();
        let found = found.clone();
        let toks = toks.clone();
        let mut lower = String::new();
        let mut seen = 0u32;
        Box::new(move |res| {
            if stop.load(Ordering::Relaxed) {
                return WalkState::Quit;
            }
            seen += 1;
            if seen % 64 == 0 && t0.elapsed() > budget {
                stop.store(true, Ordering::Relaxed);
                return WalkState::Quit;
            }
            let Ok(e) = res else { return WalkState::Continue };
            if e.depth() == 0 {
                return WalkState::Continue;
            }
            let Some(name) = e.file_name().to_str() else { return WalkState::Continue };
            lower.clear();
            lower.extend(name.chars().flat_map(char::to_lowercase)); // one buffer per thread, no per-entry allocation
            if launcher::name_matches(&lower, &toks) {
                let when = e.metadata().ok().and_then(|m| m.modified().ok()).unwrap_or(UNIX_EPOCH);
                let _ = tx.send((when, e.path().to_string_lossy().into_owned()));
                if found.fetch_add(1, Ordering::Relaxed) + 1 >= MAX_HITS {
                    stop.store(true, Ordering::Relaxed);
                    return WalkState::Quit;
                }
            }
            WalkState::Continue
        })
    });
    drop(tx); // every visitor is gone after `run`; the channel now only drains

    let mut hits: Vec<(SystemTime, String)> = rx.try_iter().collect();
    hits.sort_by(|a, b| b.0.cmp(&a.0));
    hits.into_iter().map(|h| h.1).take(max).collect()
}
