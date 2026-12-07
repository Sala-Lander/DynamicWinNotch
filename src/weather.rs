//! Pure weather logic for the Open-Meteo forecast: request path, a small JSON reader for the few
//! fields used, condition names and the refresh / peek rules. The HTTPS fetch is in `win.rs`.

pub const HOST: &str = "api.open-meteo.com";
/// A reading is refreshed at most this often (seconds), and only while the island is visible.
pub const REFRESH_SECS: u64 = 30 * 60;
/// After a failed fetch, wait this long before trying again.
pub const RETRY_SECS: u64 = 5 * 60;
const DAY: i64 = 86_400;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Units {
    Celsius,
    Fahrenheit,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Clear,
    PartlyCloudy,
    Cloudy,
    Fog,
    Drizzle,
    Rain,
    Snow,
    Thunder,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Weather {
    pub temp: f32,
    pub code: u8,
    pub wind: f32,
    pub day: bool,
    pub hi: Option<f32>,
    pub lo: Option<f32>,
    pub units: Units,
}

/// Request path for a position (degrees, already range-checked by the caller).
pub fn request_path(lat: f32, lon: f32, units: Units) -> String {
    let unit = match units {
        Units::Celsius => "temperature_unit=celsius&wind_speed_unit=kmh",
        Units::Fahrenheit => "temperature_unit=fahrenheit&wind_speed_unit=mph",
    };
    format!(
        "/v1/forecast?latitude={lat:.4}&longitude={lon:.4}&current=temperature_2m,weather_code,wind_speed_10m,is_day\
&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1&{unit}"
    )
}

/// The number following `"key":` at or after `from`.
fn number_after(s: &str, key: &str, from: usize) -> Option<(f32, usize)> {
    let pat = format!("\"{key}\"");
    let at = from + s.get(from..)?.find(&pat)? + pat.len();
    let rest = s[at..].trim_start().strip_prefix(':')?.trim_start();
    let rest = rest.strip_prefix('[').map_or(rest, str::trim_start);
    let end = rest.find(|c: char| !(c.is_ascii_digit() || matches!(c, '-' | '+' | '.' | 'e' | 'E'))).unwrap_or(rest.len());
    let v = rest[..end].parse().ok()?;
    Some((v, at))
}

/// Read an Open-Meteo response (`current` plus the first day of `daily`).
pub fn parse(json: &str, units: Units) -> Option<Weather> {
    let cur = json.find("\"current\":")?;
    let (temp, _) = number_after(json, "temperature_2m", cur)?;
    let (code, _) = number_after(json, "weather_code", cur)?;
    let wind = number_after(json, "wind_speed_10m", cur).map_or(0.0, |v| v.0);
    let day = number_after(json, "is_day", cur).map_or(true, |v| v.0 >= 0.5);
    let daily = json.find("\"daily\":");
    let hi = daily.and_then(|d| number_after(json, "temperature_2m_max", d)).map(|v| v.0);
    let lo = daily.and_then(|d| number_after(json, "temperature_2m_min", d)).map(|v| v.0);
    if !temp.is_finite() || !(0.0..=99.0).contains(&code) {
        return None;
    }
    Some(Weather { temp, code: code as u8, wind, day, hi, lo, units })
}

/// WMO weather interpretation code -> (text, icon kind).
pub fn describe(code: u8) -> (&'static str, Kind) {
    match code {
        0 => ("Clear", Kind::Clear),
        1 => ("Mostly clear", Kind::Clear),
        2 => ("Partly cloudy", Kind::PartlyCloudy),
        3 => ("Overcast", Kind::Cloudy),
        45 | 48 => ("Fog", Kind::Fog),
        51 | 53 | 55 | 56 | 57 => ("Drizzle", Kind::Drizzle),
        61 | 63 | 80 | 81 => ("Rain", Kind::Rain),
        65 | 66 | 67 | 82 => ("Heavy rain", Kind::Rain),
        71 | 73 | 77 | 85 => ("Snow", Kind::Snow),
        75 | 86 => ("Heavy snow", Kind::Snow),
        95 | 96 | 99 => ("Thunderstorm", Kind::Thunder),
        _ => ("Unknown", Kind::Cloudy),
    }
}

/// "12°", "-3°" (rounded, no unit letter: the card says which scale it is).
pub fn temp_text(t: f32) -> String {
    let r = t.round();
    format!("{}°", if r == 0.0 { 0.0 } else { r })
}

pub fn wind_text(w: f32, units: Units) -> String {
    format!("{} {}", w.round(), if units == Units::Celsius { "km/h" } else { "mph" })
}

/// Peek text: (title, detail) such as ("12° Partly cloudy", "H 14° · L 6° · 9 km/h").
pub fn peek_lines(w: &Weather) -> (String, String) {
    let title = format!("{} {}", temp_text(w.temp), describe(w.code).0);
    let mut parts = Vec::new();
    if let (Some(hi), Some(lo)) = (w.hi, w.lo) {
        parts.push(format!("H {} · L {}", temp_text(hi), temp_text(lo)));
    }
    parts.push(wind_text(w.wind, w.units));
    (title, parts.join(" · "))
}

/// Whether a fetch is due: never read, or the last good reading is older than `REFRESH_SECS`,
/// unless a try failed less than `RETRY_SECS` ago.
pub fn should_fetch(last_ok: Option<u64>, last_try: Option<u64>, now: u64) -> bool {
    if last_try.is_some_and(|t| now.saturating_sub(t) < RETRY_SECS) {
        return false;
    }
    last_ok.map_or(true, |t| now.saturating_sub(t) >= REFRESH_SECS)
}

/// The weather peek shows once per local calendar day (the first fresh reading of that day).
pub fn peek_due(last_peek_day: Option<i64>, now: u64, offset: i64) -> bool {
    let today = (now as i64 + offset).div_euclid(DAY);
    last_peek_day != Some(today)
}

/// Seconds from `now` to the next local midnight.
pub fn secs_to_next_day(now: u64, offset: i64) -> u64 {
    (DAY - (now as i64 + offset).rem_euclid(DAY)) as u64
}

pub fn day_of(now: u64, offset: i64) -> i64 {
    (now as i64 + offset).div_euclid(DAY)
}

#[cfg(test)]
mod tests {
    use super::*;

    const JSON: &str = r#"{"latitude":50.86,"longitude":4.36,"utc_offset_seconds":3600,
"current_units":{"time":"iso8601","temperature_2m":"°C","weather_code":"wmo code","wind_speed_10m":"km/h","is_day":""},
"current":{"time":"2026-12-02T14:15","interval":900,"temperature_2m":11.8,"weather_code":3,"wind_speed_10m":9.4,"is_day":1},
"daily_units":{"time":"iso8601","temperature_2m_max":"°C","temperature_2m_min":"°C"},
"daily":{"time":["2026-12-02"],"temperature_2m_max":[13.9],"temperature_2m_min":[-0.4]}}"#;

    #[test]
    fn parses_current_and_daily_not_the_units_block() {
        let w = parse(JSON, Units::Celsius).unwrap();
        assert_eq!((w.temp, w.code, w.wind, w.day), (11.8, 3, 9.4, true));
        assert_eq!((w.hi, w.lo), (Some(13.9), Some(-0.4)));
    }

    #[test]
    fn night_and_missing_daily() {
        let j = r#"{"current":{"temperature_2m":-2.5,"weather_code":71,"wind_speed_10m":3,"is_day":0}}"#;
        let w = parse(j, Units::Fahrenheit).unwrap();
        assert_eq!((w.temp, w.code, w.day, w.hi, w.lo), (-2.5, 71, false, None, None));
    }

    #[test]
    fn rejects_garbage() {
        assert!(parse("", Units::Celsius).is_none());
        assert!(parse("{\"error\":true,\"reason\":\"bad\"}", Units::Celsius).is_none());
        assert!(parse(r#"{"current":{"temperature_2m":"x","weather_code":1}}"#, Units::Celsius).is_none());
        assert!(parse(r#"{"current":{"temperature_2m":5,"weather_code":500}}"#, Units::Celsius).is_none());
    }

    #[test]
    fn request_path_is_complete() {
        let p = request_path(50.8503, 4.3517, Units::Celsius);
        assert!(p.starts_with("/v1/forecast?latitude=50.8503&longitude=4.3517&current="));
        assert!(p.contains("timezone=auto") && p.ends_with("wind_speed_unit=kmh"));
        assert!(request_path(-33.9, 151.2, Units::Fahrenheit).ends_with("temperature_unit=fahrenheit&wind_speed_unit=mph"));
        assert!(request_path(-33.9, 151.2, Units::Celsius).contains("latitude=-33.9000"));
    }

    #[test]
    fn conditions() {
        assert_eq!(describe(0), ("Clear", Kind::Clear));
        assert_eq!(describe(61).1, Kind::Rain);
        assert_eq!(describe(95).1, Kind::Thunder);
        assert_eq!(describe(77).1, Kind::Snow);
        assert_eq!(describe(42).0, "Unknown");
    }

    #[test]
    fn texts() {
        assert_eq!(temp_text(11.8), "12°");
        assert_eq!(temp_text(-0.4), "0°");
        assert_eq!(temp_text(-3.2), "-3°");
        let w = parse(JSON, Units::Celsius).unwrap();
        assert_eq!(peek_lines(&w), ("12° Overcast".to_string(), "H 14° · L 0° · 9 km/h".to_string()));
        let mut f = w.clone();
        (f.hi, f.lo, f.units) = (None, None, Units::Fahrenheit);
        assert_eq!(peek_lines(&f).1, "9 mph");
    }

    #[test]
    fn refresh_rules() {
        assert!(should_fetch(None, None, 1000));
        assert!(!should_fetch(Some(1000), None, 1000 + REFRESH_SECS - 1));
        assert!(should_fetch(Some(1000), None, 1000 + REFRESH_SECS));
        assert!(!should_fetch(None, Some(1000), 1000 + RETRY_SECS - 1), "recent failure");
        assert!(should_fetch(None, Some(1000), 1000 + RETRY_SECS));
        assert!(!should_fetch(Some(1000), Some(1000 + REFRESH_SECS), 1000 + REFRESH_SECS + 5));
    }

    #[test]
    fn midnight_distance() {
        let off = 3600;
        let t = 86_400 * 20_000 + 23 * 3600 + 1800; // 00:30 local
        assert_eq!(secs_to_next_day(t, off), 86_400 - 1800);
        assert_eq!(secs_to_next_day(86_400 * 20_000 - 3600, off), 86_400);
    }

    #[test]
    fn peek_once_per_local_day() {
        let off = 3600;
        let t1 = 86_400 * 20_000 + 3600 * 8; // 09:00 local
        let day = day_of(t1, off);
        assert!(peek_due(None, t1, off));
        assert!(!peek_due(Some(day), t1 + 3600 * 5, off));
        assert!(peek_due(Some(day), t1 + 86_400, off));
        // 23:30 UTC is already the next day at UTC+1
        let late = 86_400 * 20_000 + 23 * 3600 + 1800;
        assert_eq!(day_of(late, off), 20_001);
    }
}
