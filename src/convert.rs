//! Unit and currency conversion for the launcher's calculator row: `5 km in miles`, `72 f to c`,
//! `20 usd in eur`.
//!
//! Everything here is pure apart from `load` / `save` (a small cache file). The network fetch of the
//! ECB rates lives in `win.rs`; this module only parses the XML, decides when a fetch is due and does
//! the arithmetic.

use std::path::Path;

/// Rates are fetched at most once per 24 hours.
pub const REFRESH_SECS: u64 = 24 * 3600;
/// After a failed fetch, wait this long before trying again.
pub const RETRY_SECS: u64 = 10 * 60;

// ---------------------------------------------------------------- request
/// What a query asks for, with both units still unresolved.
#[derive(Clone, Debug, PartialEq)]
struct Request {
    amount: f64,
    from: String,
    to: String,
}

fn parse_amount(t: &str) -> Option<(f64, &str)> {
    let b = t.as_bytes();
    let mut i = 0;
    if matches!(b.first(), Some(b'-' | b'+')) {
        i = 1;
    }
    let digits_start = i;
    let mut dot = false;
    while i < b.len() && (b[i].is_ascii_digit() || (b[i] == b'.' && !dot)) {
        dot |= b[i] == b'.';
        i += 1;
    }
    if i == digits_start || !b[digits_start..i].iter().any(u8::is_ascii_digit) {
        return None;
    }
    let value: f64 = t[..i].parse().ok()?;
    Some((value, t[i..].trim_start()))
}

fn parse_request(text: &str) -> Option<Request> {
    let t = text
        .trim()
        .to_lowercase()
        .replace(',', ".")
        .replace('\u{b0}', "")
        .replace('\u{b2}', "2")
        .replace("->", " to ")
        .replace("=>", " to ")
        .replace('\u{2192}', " to ");
    let (amount, rest) = parse_amount(&t)?;
    let words: Vec<&str> = rest.split_whitespace().collect();
    // "in" is also the inch: the first separator that has a unit on both sides wins.
    let sep = (1..words.len().saturating_sub(1)).find(|&i| matches!(words[i], "to" | "in" | "as" | "into"))?;
    let (from, to) = (words[..sep].join(" "), words[sep + 1..].join(" "));
    Some(Request { amount, from, to })
}

// ------------------------------------------------------------------ units
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Dim {
    Length,
    Mass,
    Volume,
    Area,
    Speed,
    Time,
    Data,
    Temp,
}

struct Unit {
    dim: Dim,
    /// Size of one unit in the dimension's base unit (metre, kilogram, litre, ...).
    factor: f64,
    label: &'static str,
    /// Lower-case spellings; a trailing "s" is also accepted.
    names: &'static [&'static str],
}

const fn u(dim: Dim, factor: f64, label: &'static str, names: &'static [&'static str]) -> Unit {
    Unit { dim, factor, label, names }
}

use Dim::*;

/// Gallons, quarts, pints and cups are the US customary ones; kB / MB / GB are decimal, KiB / MiB / GiB binary.
const UNITS: &[Unit] = &[
    u(Length, 1.0, "m", &["m", "meter", "metre"]),
    u(Length, 1000.0, "km", &["km", "kilometer", "kilometre"]),
    u(Length, 0.01, "cm", &["cm", "centimeter", "centimetre"]),
    u(Length, 0.001, "mm", &["mm", "millimeter", "millimetre"]),
    u(Length, 1609.344, "mi", &["mi", "mile"]),
    u(Length, 0.9144, "yd", &["yd", "yard"]),
    u(Length, 0.3048, "ft", &["ft", "foot", "feet"]),
    u(Length, 0.0254, "in", &["in", "inch", "inches"]),
    u(Length, 1852.0, "nmi", &["nmi", "nautical mile"]),
    u(Mass, 1.0, "kg", &["kg", "kilogram", "kilo"]),
    u(Mass, 0.001, "g", &["g", "gram"]),
    u(Mass, 0.000_001, "mg", &["mg", "milligram"]),
    u(Mass, 1000.0, "t", &["t", "tonne", "metric ton"]),
    u(Mass, 0.453_592_37, "lb", &["lb", "lbs", "pound"]),
    u(Mass, 0.028_349_523_125, "oz", &["oz", "ounce"]),
    u(Mass, 6.350_293_18, "st", &["st", "stone"]),
    u(Volume, 1.0, "l", &["l", "liter", "litre"]),
    u(Volume, 0.001, "ml", &["ml", "milliliter", "millilitre"]),
    u(Volume, 0.01, "cl", &["cl", "centiliter", "centilitre"]),
    u(Volume, 0.1, "dl", &["dl", "deciliter", "decilitre"]),
    u(Volume, 3.785_411_784, "gal", &["gal", "gallon"]),
    u(Volume, 0.946_352_946, "qt", &["qt", "quart"]),
    u(Volume, 0.473_176_473, "pt", &["pt", "pint"]),
    u(Volume, 0.236_588_236_5, "cup", &["cup"]),
    u(Volume, 0.029_573_529_562_5, "fl oz", &["floz", "fl oz", "fluid ounce"]),
    u(Volume, 0.014_786_764_781_25, "tbsp", &["tbsp", "tablespoon"]),
    u(Volume, 0.004_928_921_593_75, "tsp", &["tsp", "teaspoon"]),
    u(Area, 1.0, "m\u{b2}", &["m2", "sqm", "square meter", "square metre"]),
    u(Area, 1_000_000.0, "km\u{b2}", &["km2", "sqkm", "square kilometer", "square kilometre"]),
    u(Area, 10_000.0, "ha", &["ha", "hectare"]),
    u(Area, 4046.856_422_4, "acre", &["acre"]),
    u(Area, 0.092_903_04, "ft\u{b2}", &["ft2", "sqft", "square foot", "square feet"]),
    u(Speed, 1.0, "m/s", &["m/s", "mps"]),
    u(Speed, 1.0 / 3.6, "km/h", &["km/h", "kmh", "kph"]),
    u(Speed, 0.447_04, "mph", &["mph", "miles per hour"]),
    u(Speed, 1852.0 / 3600.0, "kn", &["kn", "kt", "knot"]),
    u(Speed, 0.3048, "ft/s", &["ft/s"]),
    u(Time, 0.001, "ms", &["ms", "millisecond"]),
    u(Time, 1.0, "s", &["s", "sec", "second"]),
    u(Time, 60.0, "min", &["min", "minute"]),
    u(Time, 3600.0, "h", &["h", "hr", "hour"]),
    u(Time, 86_400.0, "d", &["d", "day"]),
    u(Time, 604_800.0, "wk", &["wk", "week"]),
    u(Data, 1.0 / 8.0, "bit", &["bit"]),
    u(Data, 1.0, "B", &["byte"]),
    u(Data, 1e3, "kB", &["kb", "kilobyte"]),
    u(Data, 1e6, "MB", &["mb", "megabyte"]),
    u(Data, 1e9, "GB", &["gb", "gigabyte"]),
    u(Data, 1e12, "TB", &["tb", "terabyte"]),
    u(Data, 1024.0, "KiB", &["kib", "kibibyte"]),
    u(Data, 1_048_576.0, "MiB", &["mib", "mebibyte"]),
    u(Data, 1_073_741_824.0, "GiB", &["gib", "gibibyte"]),
    u(Data, 1_099_511_627_776.0, "TiB", &["tib", "tebibyte"]),
    // Temperatures convert through Celsius; the factor is unused.
    u(Temp, 1.0, "\u{b0}C", &["c", "celsius", "centigrade"]),
    u(Temp, 1.0, "\u{b0}F", &["f", "fahrenheit"]),
    u(Temp, 1.0, "K", &["k", "kelvin"]),
];

fn strip_degrees(s: &str) -> &str {
    for p in ["degrees ", "degree ", "deg "] {
        if let Some(rest) = s.strip_prefix(p) {
            return rest;
        }
    }
    s
}

fn find_unit(word: &str) -> Option<&'static Unit> {
    let w = strip_degrees(word);
    let exact = |w: &str| UNITS.iter().find(|u| u.names.contains(&w));
    exact(w).or_else(|| {
        // Plurals: "miles", "kilometers". Short words are left alone ("ms" is not "m").
        w.strip_suffix('s').filter(|_| w.len() > 3).and_then(exact)
    })
}

fn to_celsius(label: &str, v: f64) -> f64 {
    match label {
        "\u{b0}F" => (v - 32.0) * 5.0 / 9.0,
        "K" => v - 273.15,
        _ => v,
    }
}

fn from_celsius(label: &str, c: f64) -> f64 {
    match label {
        "\u{b0}F" => c * 9.0 / 5.0 + 32.0,
        "K" => c + 273.15,
        _ => c,
    }
}

fn convert_units(amount: f64, from: &Unit, to: &Unit) -> Option<f64> {
    if from.dim != to.dim {
        return None;
    }
    if from.dim == Temp {
        return Some(from_celsius(to.label, to_celsius(from.label, amount)));
    }
    Some(amount * from.factor / to.factor)
}

// -------------------------------------------------------------- currencies
/// The currencies the ECB publishes (plus the euro itself); a query counts as a currency conversion
/// when both sides are one of these, whether or not the rates have been loaded yet.
const CODES: [&str; 31] = [
    "EUR", "USD", "JPY", "BGN", "CZK", "DKK", "GBP", "HUF", "PLN", "RON", "SEK", "CHF", "ISK", "NOK", "TRY", "AUD", "BRL",
    "CAD", "CNY", "HKD", "IDR", "ILS", "INR", "KRW", "MXN", "MYR", "NZD", "PHP", "SGD", "THB", "ZAR",
];

fn currency_code(word: &str) -> Option<&'static str> {
    let named = match word {
        "euro" | "euros" | "\u{20ac}" => Some("EUR"),
        "dollar" | "dollars" | "$" => Some("USD"),
        "sterling" | "\u{a3}" => Some("GBP"),
        "yen" | "\u{a5}" => Some("JPY"),
        "franc" | "francs" => Some("CHF"),
        "zloty" => Some("PLN"),
        _ => None,
    };
    named.or_else(|| {
        let up = word.to_ascii_uppercase();
        CODES.iter().copied().find(|c| *c == up)
    })
}

/// ECB reference rates: units of each currency per one euro.
#[derive(Clone, Debug, PartialEq)]
pub struct Rates {
    /// Publication date as the ECB gives it (`2026-11-30`).
    pub date: String,
    per_eur: Vec<(String, f64)>,
}

fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let at = tag.find(&format!("{name}="))? + name.len() + 1;
    let rest = &tag[at..];
    let quote = rest.chars().next().filter(|c| *c == '\'' || *c == '"')?;
    let body = &rest[1..];
    Some(&body[..body.find(quote)?])
}

impl Rates {
    /// Read `eurofxref-daily.xml`: `<Cube time='...'>` holding `<Cube currency='USD' rate='1.16'/>`.
    pub fn parse_ecb(xml: &str) -> Option<Rates> {
        let mut date = None;
        let mut per_eur = Vec::new();
        for chunk in xml.split("<Cube").skip(1) {
            let tag = &chunk[..chunk.find('>').unwrap_or(chunk.len())];
            if let Some(d) = attr(tag, "time") {
                date = Some(d.to_string());
            }
            if let (Some(c), Some(r)) = (attr(tag, "currency"), attr(tag, "rate")) {
                let rate: f64 = r.parse().ok()?;
                if c.len() == 3 && c.bytes().all(|b| b.is_ascii_uppercase()) && rate.is_finite() && rate > 0.0 {
                    per_eur.push((c.to_string(), rate));
                }
            }
        }
        // A page that is not the feed (a captive portal, an error body) has no useful rates.
        (per_eur.len() >= 10).then_some(Rates { date: date?, per_eur })
    }

    fn rate(&self, code: &str) -> Option<f64> {
        if code == "EUR" {
            return Some(1.0);
        }
        self.per_eur.iter().find(|(c, _)| c == code).map(|(_, r)| *r)
    }

    pub fn convert(&self, amount: f64, from: &str, to: &str) -> Option<f64> {
        Some(amount / self.rate(from)? * self.rate(to)?)
    }

    /// `date`, `fetched` (unix seconds), then one `CODE rate` line per currency.
    pub fn to_text(&self, fetched: u64) -> String {
        let mut s = format!("{}\n{fetched}\n", self.date);
        for (c, r) in &self.per_eur {
            s.push_str(&format!("{c} {r}\n"));
        }
        s
    }

    pub fn from_text(text: &str) -> Option<(Rates, u64)> {
        let mut lines = text.lines();
        let date = lines.next()?.trim().to_string();
        let fetched: u64 = lines.next()?.trim().parse().ok()?;
        let per_eur: Vec<(String, f64)> = lines
            .filter_map(|l| {
                let (c, r) = l.split_once(' ')?;
                let r: f64 = r.trim().parse().ok()?;
                (c.len() == 3 && r.is_finite() && r > 0.0).then(|| (c.to_string(), r))
            })
            .collect();
        (date.len() == 10 && per_eur.len() >= 10).then_some((Rates { date, per_eur }, fetched))
    }
}

/// Is a download due? Never more often than `REFRESH_SECS`, and not right after a failure.
pub fn should_fetch(fetched: Option<u64>, failed: Option<u64>, now: u64) -> bool {
    if failed.is_some_and(|f| now.saturating_sub(f) < RETRY_SECS) {
        return false;
    }
    // A cache stamped in the future (clock change) counts as stale.
    fetched.map_or(true, |f| f > now || now - f >= REFRESH_SECS)
}

pub fn load(path: &Path) -> Option<(Rates, u64)> {
    Rates::from_text(&std::fs::read_to_string(path).ok()?)
}

pub fn save(path: &Path, rates: &Rates, fetched: u64) {
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let tmp = path.with_extension("txt.tmp");
    if std::fs::write(&tmp, rates.to_text(fetched)).is_ok() {
        let _ = std::fs::rename(&tmp, path);
    }
}

fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// How old the ECB's publication date (`2026-11-30`) is at unix time `now`: "today", "yesterday",
/// "3 days ago"; the date itself when it cannot be read or lies in the future.
pub fn date_age(date: &str, now: u64) -> String {
    let parts: Vec<i64> = date.split('-').filter_map(|p| p.parse().ok()).collect();
    let [y, m, d] = parts[..] else { return date.to_string() };
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return date.to_string();
    }
    let days = (now / 86_400) as i64 - days_from_civil(y, m, d);
    if days < 0 {
        return date.to_string();
    }
    crate::usage::day_label(days)
}

/// The ISO code for a currency word or code ("usd", "dollars", "$"), when the ECB publishes it.
pub fn code_of(word: &str) -> Option<&'static str> {
    currency_code(&word.trim().to_lowercase())
}

/// What the worker thread reports back to the UI thread.
pub enum RatesReply {
    Fresh(Rates),
    Failed,
}

/// What the launcher knows about the rates while it builds its rows.
#[derive(Clone, Copy)]
pub enum RateStatus<'a> {
    /// A download is under way and there is nothing cached.
    Loading,
    /// No cache and the download failed (or has not been tried yet).
    Unavailable,
    /// Rates to convert with; possibly older than a day while a refresh is under way.
    Ready(&'a Rates),
}

// ------------------------------------------------------------------- parse
#[derive(Clone, Debug, PartialEq)]
pub enum Conversion {
    /// A finished unit conversion: `value` is expressed in `to`.
    Unit { amount: f64, from: &'static str, value: f64, to: &'static str },
    /// Needs the exchange rates (codes are upper-case ISO ones).
    Currency { amount: f64, from: &'static str, to: &'static str },
}

pub fn parse(text: &str) -> Option<Conversion> {
    let r = parse_request(text)?;
    if let (Some(a), Some(b)) = (find_unit(&r.from), find_unit(&r.to)) {
        let value = convert_units(r.amount, a, b)?;
        return Some(Conversion::Unit { amount: r.amount, from: a.label, value, to: b.label });
    }
    let (from, to) = (currency_code(&r.from)?, currency_code(&r.to)?);
    Some(Conversion::Currency { amount: r.amount, from, to })
}

/// Does this text ask for a currency conversion (so the rates are worth loading)?
pub fn wants_rates(text: &str) -> bool {
    matches!(parse(text), Some(Conversion::Currency { .. }))
}

// -------------------------------------------------------------- formatting
/// About seven significant digits, no trailing zeros: `3.106856`, `22.22222`, `1234.568`.
pub fn fmt_value(v: f64) -> String {
    if v == 0.0 {
        return "0".into();
    }
    if v.abs() >= 1e15 || v.abs() < 1e-9 {
        return format!("{v:e}");
    }
    let decimals = (6 - v.abs().log10().floor() as i32).clamp(0, 10) as usize;
    let s = format!("{v:.decimals$}");
    if s.contains('.') {
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    } else {
        s
    }
}

/// Two decimals, or four significant digits for amounts below one cent.
pub fn fmt_money(v: f64) -> String {
    if v == 0.0 || v.abs() >= 0.01 {
        format!("{v:.2}")
    } else {
        let decimals = (3 - v.abs().log10().floor() as i32).clamp(2, 12) as usize;
        format!("{v:.decimals$}")
    }
}

// ------------------------------------------------------------------- tests
#[cfg(test)]
mod tests {
    use super::*;

    const XML: &str = "<?xml version='1.0' encoding='UTF-8'?>\n<gesmes:Envelope xmlns:gesmes='http://www.gesmes.org/xml/2002-08-01' xmlns='http://www.ecb.int/vocabulary/2002-08-01/eurofxref'>\
        <gesmes:subject>Reference rates</gesmes:subject><Cube><Cube time='2026-11-30'>\
        <Cube currency='USD' rate='1.2000'/><Cube currency='JPY' rate='150.00'/><Cube currency='GBP' rate='0.8000'/>\
        <Cube currency='BGN' rate='1.9558'/><Cube currency='CZK' rate='25.00'/><Cube currency='DKK' rate='7.46'/>\
        <Cube currency='HUF' rate='400.0'/><Cube currency='PLN' rate='4.25'/><Cube currency='RON' rate='5.0'/>\
        <Cube currency='SEK' rate='11.0'/><Cube currency='CHF' rate='0.93'/></Cube></Cube></gesmes:Envelope>";

    fn unit(text: &str) -> Option<(String, &'static str)> {
        match parse(text)? {
            Conversion::Unit { value, to, .. } => Some((fmt_value(value), to)),
            Conversion::Currency { .. } => None,
        }
    }

    #[test]
    fn request_parsing() {
        let r = parse_request("5 km in miles").unwrap();
        assert_eq!((r.amount, r.from.as_str(), r.to.as_str()), (5.0, "km", "miles"));
        let r = parse_request("5km to mi").unwrap();
        assert_eq!((r.from.as_str(), r.to.as_str()), ("km", "mi"));
        let r = parse_request("1,5 KG as lb").unwrap();
        assert_eq!((r.amount, r.from.as_str()), (1.5, "kg"));
        assert_eq!(parse_request("-40 c -> f").unwrap().amount, -40.0);
        // "in" is both the separator and the inch
        let r = parse_request("5 in in cm").unwrap();
        assert_eq!((r.from.as_str(), r.to.as_str()), ("in", "cm"));
        let r = parse_request("5 cm to in").unwrap();
        assert_eq!((r.from.as_str(), r.to.as_str()), ("cm", "in"));
        let r = parse_request("3 fl oz to ml").unwrap();
        assert_eq!(r.from, "fl oz");
        for t in ["", "km in miles", "5", "5 km", "5 km in", "5 in", "2 + 2", ". km in m", "- km in m"] {
            assert_eq!(parse_request(t), None, "{t}");
        }
    }

    #[test]
    fn length_mass_volume() {
        assert_eq!(unit("5 km in miles"), Some(("3.106856".into(), "mi")));
        assert_eq!(unit("1 mile to km"), Some(("1.609344".into(), "km")));
        assert_eq!(unit("12 in to cm"), Some(("30.48".into(), "cm")));
        assert_eq!(unit("5 in in cm"), Some(("12.7".into(), "cm")));
        assert_eq!(unit("6 feet in meters"), Some(("1.8288".into(), "m")));
        assert_eq!(unit("1 lb in oz"), Some(("16".into(), "oz")));
        assert_eq!(unit("2.5 kg to lbs"), Some(("5.511557".into(), "lb")));
        assert_eq!(unit("1 gallon in liters"), Some(("3.785412".into(), "l")));
        assert_eq!(unit("1 cup to ml"), Some(("236.5882".into(), "ml")));
        assert_eq!(unit("2 tbsp to tsp"), Some(("6".into(), "tsp")));
        assert_eq!(unit("1 ha to m2"), Some(("10000".into(), "m\u{b2}")));
    }

    #[test]
    fn speed_time_data() {
        assert_eq!(unit("100 km/h to mph"), Some(("62.13712".into(), "mph")));
        assert_eq!(unit("90 min in hours"), Some(("1.5".into(), "h")));
        assert_eq!(unit("2 days to hours"), Some(("48".into(), "h")));
        assert_eq!(unit("1 gb in mb"), Some(("1000".into(), "MB")));
        assert_eq!(unit("1 gib to mib"), Some(("1024".into(), "MiB")));
        assert_eq!(unit("1 byte to bits"), Some(("8".into(), "bit")));
    }

    #[test]
    fn temperature() {
        assert_eq!(unit("72 f to c"), Some(("22.22222".into(), "\u{b0}C")));
        assert_eq!(unit("0 c in f"), Some(("32".into(), "\u{b0}F")));
        assert_eq!(unit("-40 c to f"), Some(("-40".into(), "\u{b0}F")));
        assert_eq!(unit("0 celsius in kelvin"), Some(("273.15".into(), "K")));
        assert_eq!(unit("72\u{b0}F to \u{b0}C"), Some(("22.22222".into(), "\u{b0}C")));
        assert_eq!(unit("100 degrees celsius to fahrenheit"), Some(("212".into(), "\u{b0}F")));
    }

    #[test]
    fn mismatches_are_not_conversions() {
        for t in ["5 km in kg", "5 km in", "5 foo in bar", "5 c in km", "5 usd in km", "hello in world"] {
            assert_eq!(parse(t), None, "{t}");
        }
        // plural stripping leaves short words alone
        assert!(find_unit("ms").is_some() && find_unit("m").is_some());
        assert_eq!(find_unit("ms").unwrap().label, "ms");
    }

    #[test]
    fn currency_requests_do_not_need_rates_to_be_recognised() {
        assert_eq!(parse("20 usd in eur"), Some(Conversion::Currency { amount: 20.0, from: "USD", to: "EUR" }));
        assert!(parse("20 USD to Dollars").is_some());
        assert_eq!(parse("5 euros in yen"), Some(Conversion::Currency { amount: 5.0, from: "EUR", to: "JPY" }));
        assert_eq!(parse("10 $ in \u{20ac}"), Some(Conversion::Currency { amount: 10.0, from: "USD", to: "EUR" }));
        assert!(wants_rates("20 usd in eur") && !wants_rates("5 km in mi") && !wants_rates("20 usd in xyz"));
        assert_eq!(parse("20 usd in abc"), None);
    }

    #[test]
    fn ecb_feed_is_parsed_and_converted() {
        let r = Rates::parse_ecb(XML).unwrap();
        assert_eq!(r.date, "2026-11-30");
        assert!((r.convert(20.0, "USD", "EUR").unwrap() - 16.666_666).abs() < 1e-4);
        assert!((r.convert(10.0, "EUR", "JPY").unwrap() - 1500.0).abs() < 1e-9);
        assert!((r.convert(12.0, "USD", "GBP").unwrap() - 8.0).abs() < 1e-9);
        assert_eq!(r.convert(1.0, "EUR", "EUR"), Some(1.0));
        assert_eq!(r.convert(1.0, "USD", "ZAR"), None);
        // not the feed
        assert_eq!(Rates::parse_ecb("<html>Sign in to the network</html>"), None);
        assert_eq!(Rates::parse_ecb(""), None);
        assert_eq!(Rates::parse_ecb(&XML.replace("time='2026-11-30'", "")), None);
        // a broken rate rejects the document instead of guessing
        assert_eq!(Rates::parse_ecb(&XML.replace("1.2000", "abc")), None);
    }

    #[test]
    fn cache_round_trips_and_rejects_garbage() {
        let r = Rates::parse_ecb(XML).unwrap();
        let (back, at) = Rates::from_text(&r.to_text(1234)).unwrap();
        assert_eq!((back, at), (r.clone(), 1234));
        assert_eq!(Rates::from_text(""), None);
        assert_eq!(Rates::from_text("2026-11-30\nsoon\nUSD 1.2\n"), None);
        assert_eq!(Rates::from_text("2026-11-30\n5\nUSD 1.2\n"), None); // too few rates
        let dir = std::env::temp_dir().join(format!("notch-rates-{}", std::process::id()));
        let file = dir.join("rates.txt");
        save(&file, &r, 99);
        assert_eq!(load(&file), Some((r, 99)));
        assert_eq!(load(&dir.join("missing.txt")), None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn publication_date_age() {
        let day = |y, m, d| days_from_civil(y, m, d) as u64 * 86_400;
        assert_eq!(days_from_civil(1970, 1, 1), 0);
        assert_eq!(days_from_civil(2000, 3, 1), 11_017);
        assert_eq!(date_age("2026-11-30", day(2026, 11, 30) + 3600), "today");
        assert_eq!(date_age("2026-11-30", day(2026, 12, 1) + 3600), "yesterday");
        assert_eq!(date_age("2026-11-27", day(2026, 11, 30) + 5), "3 days ago");
        assert_eq!(date_age("2026-02-28", day(2026, 3, 1)), "yesterday");
        // unreadable or future dates are shown as they are
        assert_eq!(date_age("soon", 0), "soon");
        assert_eq!(date_age("2026-13-01", 0), "2026-13-01");
        assert_eq!(date_age("2030-01-01", day(2026, 1, 1)), "2030-01-01");
    }

    #[test]
    fn currency_words_and_codes() {
        assert_eq!(code_of("GBP"), Some("GBP"));
        assert_eq!(code_of(" euro "), Some("EUR"));
        assert_eq!(code_of("off"), None);
        assert_eq!(code_of(""), None);
    }

    #[test]
    fn fetch_schedule() {
        let day = REFRESH_SECS;
        assert!(should_fetch(None, None, 1000));
        assert!(!should_fetch(Some(1000), None, 1000 + day - 1));
        assert!(should_fetch(Some(1000), None, 1000 + day));
        // clock moved backwards: the cache is distrusted
        assert!(should_fetch(Some(5000), None, 1000));
        // a recent failure holds the next attempt back, an old one does not
        assert!(!should_fetch(None, Some(1000), 1000 + RETRY_SECS - 1));
        assert!(should_fetch(None, Some(1000), 1000 + RETRY_SECS));
        assert!(!should_fetch(Some(1000), Some(2000), 2000 + 5));
    }

    #[test]
    fn number_formatting() {
        assert_eq!(fmt_value(3.106_855_961), "3.106856");
        assert_eq!(fmt_value(1234.567_89), "1234.568");
        assert_eq!(fmt_value(123_456.789), "123456.8");
        assert_eq!(fmt_value(1_234_567.89), "1234568");
        assert_eq!(fmt_value(1000.0), "1000");
        assert_eq!(fmt_value(0.000_123_456_7), "0.0001234567");
        assert_eq!(fmt_value(0.0), "0");
        assert_eq!(fmt_value(-40.0), "-40");
        assert_eq!(fmt_value(1e20), "1e20");
        assert_eq!(fmt_money(16.666_666), "16.67");
        assert_eq!(fmt_money(20.0), "20.00");
        assert_eq!(fmt_money(0.004_567_8), "0.004568");
        assert_eq!(fmt_money(0.0), "0.00");
    }
}
