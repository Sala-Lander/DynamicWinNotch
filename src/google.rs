//! Pure parts of the Google Calendar link: the sign-in URL, the loopback redirect, token and event
//! replies. Sockets, HTTPS and the browser are in `win.rs`.
//!
//! Sign-in is the "installed app" loopback flow: the browser returns to `http://127.0.0.1:<port>`
//! with a one-time code, which is exchanged for tokens. Only read access to calendars is requested.

use crate::agenda::{civil_from_days, days_from_civil, Event};
use crate::json::{self, Json};

pub const AUTH_HOST: &str = "accounts.google.com";
pub const TOKEN_HOST: &str = "oauth2.googleapis.com";
pub const TOKEN_PATH: &str = "/token";
pub const API_HOST: &str = "www.googleapis.com";
const SCOPE: &str = "https://www.googleapis.com/auth/calendar.readonly";
/// How far ahead events are requested (days).
pub const HORIZON_DAYS: i64 = 100;
/// How far back events are requested (days), so a multi-day event that started earlier still
/// comes back as "running" instead of being missed by the API's own `timeMin` filter.
pub const PAST_DAYS: i64 = 35;
/// Access tokens are renewed this many seconds before they expire.
pub const TOKEN_MARGIN_SECS: u64 = 60;

/// The OAuth client baked into this build, if any (see README: build with
/// `NOTCH_GOOGLE_CLIENT_ID` / `NOTCH_GOOGLE_CLIENT_SECRET` set). Lets the setup wizard offer a
/// plain "Sign in with Google" with no Google Cloud project of your own.
const BUNDLED_ID: Option<&str> = option_env!("NOTCH_GOOGLE_CLIENT_ID");
const BUNDLED_SECRET: Option<&str> = option_env!("NOTCH_GOOGLE_CLIENT_SECRET");

/// The OAuth client to sign in with: the one saved in `config.ini` if both parts are set, else
/// the one baked into this build, else `None` (nothing to sign in with yet).
pub fn credentials(cfg_id: &str, cfg_secret: &str) -> Option<(String, String)> {
    if !cfg_id.is_empty() && !cfg_secret.is_empty() {
        return Some((cfg_id.to_string(), cfg_secret.to_string()));
    }
    match (BUNDLED_ID, BUNDLED_SECRET) {
        (Some(id), Some(secret)) if !id.is_empty() && !secret.is_empty() => Some((id.to_string(), secret.to_string())),
        _ => None,
    }
}

/// Whether this build has its own bundled OAuth client (no Google Cloud project needed).
pub fn has_bundled_client() -> bool {
    matches!((BUNDLED_ID, BUNDLED_SECRET), (Some(id), Some(secret)) if !id.is_empty() && !secret.is_empty())
}

/// Percent-encoding for query values and form bodies (RFC 3986 unreserved characters stay).
pub fn encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

pub fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'%' if b.get(i + 1..i + 3).is_some_and(|h| h.iter().all(u8::is_ascii_hexdigit)) => {
                out.push(u8::from_str_radix(std::str::from_utf8(&b[i + 1..i + 3]).unwrap_or("0"), 16).unwrap_or(b'?'));
                i += 3;
            }
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            c => {
                out.push(c);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn redirect_uri(port: u16) -> String {
    format!("http://127.0.0.1:{port}")
}

/// The page the browser is sent to. `verifier` is a random 43-128 character string kept for the
/// token exchange (PKCE "plain"); `state` guards against a foreign redirect.
pub fn auth_url(client_id: &str, port: u16, state: &str, verifier: &str) -> String {
    format!(
        "https://{AUTH_HOST}/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope={}\
&access_type=offline&prompt=consent&state={}&code_challenge={}&code_challenge_method=plain",
        encode(client_id),
        encode(&redirect_uri(port)),
        encode(SCOPE),
        encode(state),
        encode(verifier),
    )
}

/// Why a redirect was not a usable sign-in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RedirectError {
    /// Not a request for `/` with a query (a favicon fetch, a probe): keep listening.
    Ignore,
    Denied,
    WrongState,
}

/// Read the authorisation code from the first line of the browser's redirect request.
pub fn parse_redirect(request: &str, state: &str) -> Result<String, RedirectError> {
    let line = request.lines().next().unwrap_or("");
    let target = line.strip_prefix("GET ").and_then(|r| r.split(' ').next()).ok_or(RedirectError::Ignore)?;
    let query = target.strip_prefix("/?").ok_or(RedirectError::Ignore)?;
    let (mut code, mut got_state, mut error) = (None, None, false);
    for pair in query.split('&') {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        match k {
            "code" => code = Some(decode(v)),
            "state" => got_state = Some(decode(v)),
            "error" => error = true,
            _ => {}
        }
    }
    if got_state.as_deref() != Some(state) {
        return Err(if error || code.is_none() && got_state.is_none() { RedirectError::Ignore } else { RedirectError::WrongState });
    }
    if error {
        return Err(RedirectError::Denied);
    }
    code.filter(|c| !c.is_empty()).ok_or(RedirectError::Ignore)
}

pub fn code_form(code: &str, client_id: &str, secret: &str, verifier: &str, port: u16) -> String {
    format!(
        "code={}&client_id={}&client_secret={}&code_verifier={}&redirect_uri={}&grant_type=authorization_code",
        encode(code),
        encode(client_id),
        encode(secret),
        encode(verifier),
        encode(&redirect_uri(port)),
    )
}

pub fn refresh_form(refresh: &str, client_id: &str, secret: &str) -> String {
    format!(
        "refresh_token={}&client_id={}&client_secret={}&grant_type=refresh_token",
        encode(refresh),
        encode(client_id),
        encode(secret),
    )
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Tokens {
    pub access: String,
    /// Only present in the first exchange.
    pub refresh: Option<String>,
    pub expires_in: u64,
}

pub fn parse_tokens(body: &str) -> Option<Tokens> {
    let j = json::parse(body)?;
    Some(Tokens {
        access: j.get("access_token")?.str()?.to_string(),
        refresh: j.get("refresh_token").and_then(Json::str).map(str::to_string),
        expires_in: j.get("expires_in").and_then(Json::num).unwrap_or(3600.0).max(0.0) as u64,
    })
}

/// `2026-12-03T14:00:00+01:00`, `...Z` or with fractional seconds -> unix seconds.
pub fn parse_rfc3339(s: &str) -> Option<i64> {
    let num = |a: usize, b: usize| s.get(a..b)?.parse::<i64>().ok();
    if s.as_bytes().get(4) != Some(&b'-') || s.as_bytes().get(10) != Some(&b'T') {
        return None;
    }
    let (y, mo, d, h, mi) = (num(0, 4)?, num(5, 7)?, num(8, 10)?, num(11, 13)?, num(14, 16)?);
    let sec = num(17, 19).unwrap_or(0);
    if !(1..=12).contains(&mo) || !(1..=31).contains(&d) || h > 24 || mi > 59 || sec > 60 {
        return None;
    }
    let mut rest = s.get(19..)?;
    if let Some(r) = rest.strip_prefix('.') {
        rest = r.trim_start_matches(|c: char| c.is_ascii_digit());
    }
    let offset = match rest {
        "Z" | "z" | "" => 0,
        _ => {
            let sign = match rest.as_bytes()[0] {
                b'+' => 1,
                b'-' => -1,
                _ => return None,
            };
            let oh: i64 = rest.get(1..3)?.parse().ok()?;
            let om: i64 = rest.get(4..6).and_then(|m| m.parse().ok()).unwrap_or(0);
            sign * (oh * 3600 + om * 60)
        }
    };
    Some(days_from_civil(y, mo, d) * 86_400 + h * 3600 + mi * 60 + sec - offset)
}

/// Unix seconds -> `2026-12-03T14:00:00Z`.
pub fn rfc3339_utc(t: i64) -> String {
    let (days, secs) = (t.div_euclid(86_400), t.rem_euclid(86_400));
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", secs / 3600, secs % 3600 / 60, secs % 60)
}

/// Request path for the primary calendar: single events (repeats already expanded), soonest first.
/// `timeMin` reaches `PAST_DAYS` back so an already-running multi-day event is still returned.
pub fn events_path(now: i64, calendar: &str) -> String {
    format!(
        "/calendar/v3/calendars/{}/events?singleEvents=true&orderBy=startTime&maxResults=60\
&timeMin={}&timeMax={}&fields={}",
        encode(calendar),
        encode(&rfc3339_utc(now - PAST_DAYS * 86_400)),
        encode(&rfc3339_utc(now + HORIZON_DAYS * 86_400)),
        encode("items(summary,location,status,start,end)"),
    )
}

/// The calendars to read: the comma-separated IDs from `config.ini`, or `primary` alone when none
/// are given. Blank entries are skipped and the list is capped so one setting cannot fan out into
/// dozens of requests.
pub fn calendar_ids(list: &str) -> Vec<String> {
    const MAX_CALENDARS: usize = 8;
    let ids: Vec<String> = list
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .take(MAX_CALENDARS)
        .map(str::to_string)
        .collect();
    if ids.is_empty() {
        vec!["primary".to_string()]
    } else {
        ids
    }
}

/// The calendars of the signed-in account, as `(id, name)`. The account's own calendar is listed
/// as `primary`, so a selection made before the list was known keeps matching it.
pub const CALENDAR_LIST_PATH: &str = "/calendar/v3/users/me/calendarList?fields=items(id,summary,primary)";

pub fn parse_calendar_list(body: &str) -> Option<Vec<(String, String)>> {
    let j = json::parse(body)?;
    let items = j.get("items")?.items();
    let mut out = Vec::new();
    for item in items {
        let id = item.get("id").and_then(Json::str)?;
        let own = item.get("primary").is_some_and(|v| matches!(v, Json::Bool(true)));
        let name = item.get("summary").and_then(Json::str).unwrap_or(id);
        let id = if own { "primary".to_string() } else { id.to_string() };
        out.push((id, name.to_string()));
    }
    Some(out)
}

/// Whether calendar `id` is one of the selected calendars (see `calendar_ids`).
pub fn calendar_selected(list: &str, id: &str) -> bool {
    calendar_ids(list).iter().any(|c| c == id)
}

/// The selection with calendar `id` switched on or off. The last calendar left cannot be switched
/// off, so the selection never ends up empty.
pub fn toggle_calendar(list: &str, id: &str) -> String {
    let mut ids = calendar_ids(list);
    if let Some(pos) = ids.iter().position(|c| c == id) {
        if ids.len() > 1 {
            ids.remove(pos);
        }
    } else if ids.len() < 8 {
        ids.push(id.to_string());
    }
    ids.join(",")
}

/// Events of an `events.list` reply. `offset` is the local zone's seconds east of UTC (for
/// all-day dates, which carry no time).
pub fn parse_events(body: &str, offset: i64) -> Option<Vec<Event>> {
    let j = json::parse(body)?;
    let when = |v: &Json| -> Option<(i64, bool)> {
        if let Some(dt) = v.get("dateTime").and_then(Json::str) {
            return parse_rfc3339(dt).map(|t| (t, false));
        }
        let d = v.get("date")?.str()?;
        let (y, m, day) = (d.get(0..4)?.parse().ok()?, d.get(5..7)?.parse().ok()?, d.get(8..10)?.parse().ok()?);
        Some((days_from_civil(y, m, day) * 86_400 - offset, true))
    };
    let mut out = Vec::new();
    for item in j.get("items")?.items() {
        if item.get("status").and_then(Json::str) == Some("cancelled") {
            continue;
        }
        let Some((start, all_day)) = item.get("start").and_then(when) else { continue };
        let end = item.get("end").and_then(when).map_or(start, |e| e.0);
        let title = item.get("summary").and_then(Json::str).unwrap_or("");
        let place = item.get("location").and_then(Json::str).unwrap_or("");
        out.push(Event::single(title, place, start, end, all_day));
    }
    Some(out)
}

/// Short text for a failed sign-in, shown in the setup.
pub fn error_text(e: RedirectError) -> &'static str {
    match e {
        RedirectError::Denied => "Sign-in was cancelled",
        RedirectError::WrongState => "Sign-in did not match, try again",
        RedirectError::Ignore => "Sign-in failed",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encoding_round_trip() {
        assert_eq!(encode("a b&c=d/é"), "a%20b%26c%3Dd%2F%C3%A9");
        assert_eq!(decode("a%20b%26c%3Dd%2F%C3%A9+x"), "a b&c=d/é x");
        assert_eq!(decode("100%"), "100%", "stray percent stays");
        assert_eq!(decode("%zz"), "%zz");
    }

    #[test]
    fn auth_url_has_everything() {
        let u = auth_url("id.apps.googleusercontent.com", 51234, "st", "ver");
        assert!(u.starts_with("https://accounts.google.com/o/oauth2/v2/auth?client_id=id.apps.googleusercontent.com&"));
        assert!(u.contains("redirect_uri=http%3A%2F%2F127.0.0.1%3A51234&"));
        assert!(u.contains("scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fcalendar.readonly"));
        assert!(u.contains("access_type=offline") && u.contains("state=st") && u.contains("code_challenge=ver"));
    }

    #[test]
    fn redirect_parsing() {
        let ok = "GET /?state=abc&code=4%2F0AX&scope=x HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(parse_redirect(ok, "abc"), Ok("4/0AX".to_string()));
        assert_eq!(parse_redirect(ok, "other"), Err(RedirectError::WrongState));
        assert_eq!(parse_redirect("GET /?error=access_denied&state=abc HTTP/1.1", "abc"), Err(RedirectError::Denied));
        assert_eq!(parse_redirect("GET /favicon.ico HTTP/1.1", "abc"), Err(RedirectError::Ignore));
        assert_eq!(parse_redirect("POST /?code=1&state=abc HTTP/1.1", "abc"), Err(RedirectError::Ignore));
        assert_eq!(parse_redirect("GET /?state=abc HTTP/1.1", "abc"), Err(RedirectError::Ignore));
        assert_eq!(parse_redirect("", "abc"), Err(RedirectError::Ignore));
    }

    #[test]
    fn forms() {
        let f = code_form("c/1", "id", "sec ret", "v", 80);
        assert_eq!(
            f,
            "code=c%2F1&client_id=id&client_secret=sec%20ret&code_verifier=v&redirect_uri=http%3A%2F%2F127.0.0.1%3A80&grant_type=authorization_code"
        );
        assert_eq!(refresh_form("r", "i", "s"), "refresh_token=r&client_id=i&client_secret=s&grant_type=refresh_token");
    }

    #[test]
    fn token_replies() {
        let t = parse_tokens(r#"{"access_token":"ya29","expires_in":3599,"refresh_token":"1//r","token_type":"Bearer"}"#).unwrap();
        assert_eq!((t.access.as_str(), t.refresh.as_deref(), t.expires_in), ("ya29", Some("1//r"), 3599));
        let t = parse_tokens(r#"{"access_token":"a","expires_in":10}"#).unwrap();
        assert_eq!(t.refresh, None);
        assert!(parse_tokens(r#"{"error":"invalid_grant"}"#).is_none());
        assert!(parse_tokens("nope").is_none());
    }

    #[test]
    fn rfc3339_times() {
        assert_eq!(parse_rfc3339("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_rfc3339("2026-12-03T14:00:00+01:00"), parse_rfc3339("2026-12-03T13:00:00Z"));
        assert_eq!(parse_rfc3339("2026-12-03T14:00:00.250-05:30"), parse_rfc3339("2026-12-03T19:30:00Z"));
        assert_eq!(parse_rfc3339("2026-12-03"), None);
        assert_eq!(parse_rfc3339("2026-13-03T14:00:00Z"), None);
        let t = 1_796_000_000;
        assert_eq!(parse_rfc3339(&rfc3339_utc(t)), Some(t));
        assert_eq!(rfc3339_utc(0), "1970-01-01T00:00:00Z");
    }

    #[test]
    fn events_path_window() {
        let p = events_path(0, "primary");
        assert!(p.contains("timeMin=1969-11-27T00%3A00%3A00Z"));
        assert!(p.contains("timeMax=1970-04-11T00%3A00%3A00Z"));
        assert!(p.starts_with("/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime"));
    }

    #[test]
    fn calendar_ids_default_to_primary_and_skip_blanks() {
        assert_eq!(calendar_ids(""), vec!["primary"]);
        assert_eq!(calendar_ids(" , "), vec!["primary"]);
        assert_eq!(calendar_ids("a@x.com, ,b@group.calendar.google.com"), vec!["a@x.com", "b@group.calendar.google.com"]);
        assert_eq!(calendar_ids(&(0..20).map(|i| format!("c{i}")).collect::<Vec<_>>().join(",")).len(), 8);
    }

    #[test]
    fn calendar_list_parses_ids_names_and_the_primary_flag() {
        let body = r#"{"items":[{"id":"me@gmail.com","summary":"Lander","primary":true},{"id":"fam@group.calendar.google.com","summary":"Gezin"},{"id":"x@y.z"}]}"#;
        assert_eq!(
            parse_calendar_list(body),
            Some(vec![
                ("primary".to_string(), "Lander".to_string()),
                ("fam@group.calendar.google.com".to_string(), "Gezin".to_string()),
                ("x@y.z".to_string(), "x@y.z".to_string()),
            ])
        );
        assert!(parse_calendar_list(r#"{"error":{"code":403}}"#).is_none());
    }

    #[test]
    fn toggling_keeps_at_least_one_calendar() {
        assert!(calendar_selected("", "primary"));
        assert_eq!(toggle_calendar("", "fam@x"), "primary,fam@x");
        assert_eq!(toggle_calendar("primary,fam@x", "fam@x"), "primary");
        assert_eq!(toggle_calendar("primary", "primary"), "primary", "last one stays on");
        assert!(calendar_selected("primary,fam@x", "fam@x"));
        assert!(!calendar_selected("fam@x", "primary"));
    }

    #[test]
    fn events_path_encodes_the_calendar_id() {
        let p = events_path(0, "family@group.calendar.google.com");
        assert!(p.starts_with("/calendar/v3/calendars/family%40group.calendar.google.com/events?"));
    }

    #[test]
    fn credentials_prefer_config_then_bundled_then_none() {
        // No bundled client in test builds (NOTCH_GOOGLE_CLIENT_ID is unset), so only the
        // config-supplied pair resolves here; the bundled fallback is covered by `has_bundled_client`.
        assert_eq!(credentials("id", "secret"), Some(("id".to_string(), "secret".to_string())));
        assert_eq!(credentials("id", ""), None);
        assert_eq!(credentials("", "secret"), None);
        assert_eq!(credentials("", ""), BUNDLED_ID.zip(BUNDLED_SECRET).map(|(i, s)| (i.to_string(), s.to_string())));
    }

    #[test]
    fn event_list() {
        let body = r#"{"items":[
{"summary":"Standup","location":"Room 4","start":{"dateTime":"2026-12-03T09:00:00+01:00"},"end":{"dateTime":"2026-12-03T09:30:00+01:00"}},
{"summary":"Holiday","start":{"date":"2026-12-25"},"end":{"date":"2026-12-26"}},
{"summary":"Gone","status":"cancelled","start":{"dateTime":"2026-12-03T10:00:00Z"},"end":{"dateTime":"2026-12-03T11:00:00Z"}},
{"start":{"dateTime":"2026-12-04T10:00:00Z"},"end":{"dateTime":"2026-12-04T11:00:00Z"}},
{"summary":"Broken","start":{"nonsense":1}}]}"#;
        let ev = parse_events(body, 3600).unwrap();
        assert_eq!(ev.len(), 3);
        assert_eq!((ev[0].title.as_str(), ev[0].location.as_str()), ("Standup", "Room 4"));
        assert_eq!(ev[0].start, parse_rfc3339("2026-12-03T08:00:00Z").unwrap());
        assert_eq!(ev[0].end - ev[0].start, 1800);
        assert!(ev[1].all_day);
        assert_eq!(ev[1].start, days_from_civil(2026, 12, 25) * 86_400 - 3600);
        assert_eq!(ev[1].end - ev[1].start, 86_400);
        assert_eq!(ev[2].title, "(no title)");
        assert_eq!(parse_events(r#"{"items":[]}"#, 0), Some(vec![]));
        assert!(parse_events(r#"{"error":{"code":401}}"#, 0).is_none());
    }
}
