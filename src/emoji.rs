//! A small built-in emoji table for the launcher's `:name` search. Single code points only (no
//! ZWJ sequences or skin tones), so each one is a single glyph in the island's text renderer and
//! the table needs neither a font lookup nor the network.

/// (emoji, space-separated names). The first name is the one shown; order is the order of
/// results for equal matches, so the common ones come first.
const TABLE: &[(char, &str)] = &[
    ('\u{1F600}', "grinning smile happy"),
    ('\u{1F602}', "joy laugh tears lol"),
    ('\u{1F923}', "rofl rolling laughing"),
    ('\u{1F642}', "slight smile"),
    ('\u{1F609}', "wink"),
    ('\u{1F60A}', "blush smiling happy"),
    ('\u{1F60D}', "heart eyes love"),
    ('\u{1F618}', "kiss blowing"),
    ('\u{1F60E}', "cool sunglasses"),
    ('\u{1F914}', "thinking hmm"),
    ('\u{1F610}', "neutral expressionless"),
    ('\u{1F644}', "eye roll"),
    ('\u{1F62C}', "grimace awkward"),
    ('\u{1F634}', "sleeping zzz tired"),
    ('\u{1F62D}', "sob crying loudly"),
    ('\u{1F622}', "cry sad tear"),
    ('\u{1F620}', "angry mad"),
    ('\u{1F621}', "rage furious red"),
    ('\u{1F631}', "scream shocked fear"),
    ('\u{1F632}', "astonished wow surprised"),
    ('\u{1F633}', "flushed embarrassed"),
    ('\u{1F970}', "smiling hearts adore"),
    ('\u{1F973}', "party partying celebrate"),
    ('\u{1F911}', "money mouth rich"),
    ('\u{1F912}', "sick thermometer ill"),
    ('\u{1F92F}', "mind blown exploding head"),
    ('\u{1F974}', "woozy dizzy drunk"),
    ('\u{1F928}', "raised eyebrow suspicious"),
    ('\u{1F60F}', "smirk"),
    ('\u{1F607}', "angel innocent halo"),
    ('\u{1F608}', "devil imp horns"),
    ('\u{1F47B}', "ghost boo halloween"),
    ('\u{1F480}', "skull dead"),
    ('\u{1F4A9}', "poop"),
    ('\u{1F921}', "clown"),
    ('\u{1F47D}', "alien ufo"),
    ('\u{1F916}', "robot bot"),
    ('\u{1F44D}', "thumbs up like yes ok"),
    ('\u{1F44E}', "thumbs down dislike no"),
    ('\u{1F44F}', "clap applause bravo"),
    ('\u{1F64F}', "pray thanks please folded hands"),
    ('\u{1F44B}', "wave hello hi bye"),
    ('\u{1F44C}', "ok hand perfect"),
    ('\u{270C}', "victory peace"),
    ('\u{1F91E}', "fingers crossed luck"),
    ('\u{1F918}', "rock horns metal"),
    ('\u{1F448}', "point left"),
    ('\u{1F449}', "point right"),
    ('\u{1F446}', "point up"),
    ('\u{1F447}', "point down"),
    ('\u{1F4AA}', "muscle strong flex biceps"),
    ('\u{1F91D}', "handshake deal"),
    ('\u{270D}', "writing hand"),
    ('\u{1F440}', "eyes look"),
    ('\u{1F9E0}', "brain smart"),
    ('\u{1F441}', "eye"),
    ('\u{1F445}', "tongue"),
    ('\u{2764}', "heart love red"),
    ('\u{1F494}', "broken heart"),
    ('\u{1F495}', "two hearts"),
    ('\u{1F496}', "sparkling heart"),
    ('\u{1F499}', "blue heart"),
    ('\u{1F49A}', "green heart"),
    ('\u{1F49B}', "yellow heart"),
    ('\u{1F49C}', "purple heart"),
    ('\u{1F5A4}', "black heart"),
    ('\u{1F525}', "fire flame hot lit"),
    ('\u{2728}', "sparkles magic shine"),
    ('\u{2B50}', "star"),
    ('\u{1F31F}', "glowing star"),
    ('\u{1F4AB}', "dizzy star"),
    ('\u{1F4A5}', "boom collision bang"),
    ('\u{1F4AF}', "hundred 100 perfect score"),
    ('\u{1F4A1}', "light bulb idea"),
    ('\u{1F4A4}', "zzz sleep"),
    ('\u{1F4AC}', "speech bubble comment chat"),
    ('\u{1F389}', "tada party popper celebration"),
    ('\u{1F38A}', "confetti ball"),
    ('\u{1F381}', "gift present"),
    ('\u{1F382}', "birthday cake"),
    ('\u{1F388}', "balloon"),
    ('\u{1F3C6}', "trophy winner cup"),
    ('\u{1F947}', "gold medal first"),
    ('\u{1F3AF}', "bullseye target dart"),
    ('\u{1F3AE}', "video game controller"),
    ('\u{1F3B2}', "dice game"),
    ('\u{1F3B5}', "music note"),
    ('\u{1F3A7}', "headphones"),
    ('\u{1F3A4}', "microphone mic"),
    ('\u{1F3AC}', "clapper movie film"),
    ('\u{1F4F7}', "camera photo"),
    ('\u{2705}', "check mark done yes"),
    ('\u{274C}', "cross mark no wrong"),
    ('\u{2714}', "tick check"),
    ('\u{2716}', "multiply x"),
    ('\u{26A0}', "warning caution"),
    ('\u{1F6AB}', "prohibited forbidden"),
    ('\u{2753}', "question"),
    ('\u{2757}', "exclamation"),
    ('\u{2795}', "plus add"),
    ('\u{2796}', "minus"),
    ('\u{27A1}', "arrow right"),
    ('\u{2B05}', "arrow left"),
    ('\u{2B06}', "arrow up"),
    ('\u{2B07}', "arrow down"),
    ('\u{1F504}', "refresh repeat arrows"),
    ('\u{1F517}', "link chain"),
    ('\u{1F4CC}', "pushpin pin"),
    ('\u{1F4CE}', "paperclip attachment"),
    ('\u{1F4DD}', "memo note pencil"),
    ('\u{1F4C5}', "calendar date"),
    ('\u{1F4C1}', "folder"),
    ('\u{1F4C4}', "page document file"),
    ('\u{1F4CA}', "bar chart stats"),
    ('\u{1F4C8}', "chart increasing growth"),
    ('\u{1F4C9}', "chart decreasing"),
    ('\u{1F4E7}', "email mail envelope"),
    ('\u{1F4E6}', "package box parcel"),
    ('\u{1F4F1}', "phone mobile"),
    ('\u{1F4BB}', "laptop computer"),
    ('\u{1F5A5}', "desktop computer"),
    ('\u{2328}', "keyboard"),
    ('\u{1F5B1}', "mouse computer"),
    ('\u{1F4BE}', "floppy disk save"),
    ('\u{1F50B}', "battery"),
    ('\u{1F50C}', "plug electric"),
    ('\u{1F511}', "key"),
    ('\u{1F512}', "lock locked"),
    ('\u{1F513}', "unlock unlocked"),
    ('\u{1F50D}', "magnifier search"),
    ('\u{1F514}', "bell notification"),
    ('\u{1F515}', "bell off mute"),
    ('\u{23F0}', "alarm clock"),
    ('\u{23F3}', "hourglass time"),
    ('\u{231B}', "hourglass done"),
    ('\u{1F680}', "rocket launch ship"),
    ('\u{2708}', "airplane plane flight"),
    ('\u{1F697}', "car automobile"),
    ('\u{1F68C}', "bus"),
    ('\u{1F682}', "train locomotive"),
    ('\u{1F6B2}', "bicycle bike"),
    ('\u{1F3E0}', "house home"),
    ('\u{1F3E2}', "office building"),
    ('\u{1F30D}', "globe earth world"),
    ('\u{1F308}', "rainbow"),
    ('\u{2600}', "sun sunny"),
    ('\u{26C5}', "sun behind cloud partly"),
    ('\u{2601}', "cloud"),
    ('\u{1F327}', "rain cloud"),
    ('\u{26A1}', "lightning bolt zap"),
    ('\u{2744}', "snowflake cold"),
    ('\u{1F4A7}', "droplet water"),
    ('\u{1F30A}', "wave ocean sea"),
    ('\u{1F319}', "moon crescent night"),
    ('\u{1F33A}', "flower hibiscus"),
    ('\u{1F337}', "tulip"),
    ('\u{1F333}', "tree"),
    ('\u{1F340}', "clover lucky"),
    ('\u{1F331}', "seedling plant"),
    ('\u{1F435}', "monkey face"),
    ('\u{1F436}', "dog face puppy"),
    ('\u{1F431}', "cat face kitten"),
    ('\u{1F42D}', "mouse face"),
    ('\u{1F43B}', "bear"),
    ('\u{1F43C}', "panda"),
    ('\u{1F428}', "koala"),
    ('\u{1F981}', "lion"),
    ('\u{1F984}', "unicorn"),
    ('\u{1F41D}', "bee honeybee"),
    ('\u{1F41B}', "bug caterpillar"),
    ('\u{1F98B}', "butterfly"),
    ('\u{1F40D}', "snake python"),
    ('\u{1F422}', "turtle"),
    ('\u{1F419}', "octopus"),
    ('\u{1F433}', "whale"),
    ('\u{1F42C}', "dolphin"),
    ('\u{1F34E}', "apple red"),
    ('\u{1F34C}', "banana"),
    ('\u{1F353}', "strawberry"),
    ('\u{1F349}', "watermelon"),
    ('\u{1F34B}', "lemon"),
    ('\u{1F951}', "avocado"),
    ('\u{1F955}', "carrot"),
    ('\u{1F354}', "hamburger burger"),
    ('\u{1F355}', "pizza"),
    ('\u{1F32E}', "taco"),
    ('\u{1F363}', "sushi"),
    ('\u{1F35C}', "noodles ramen"),
    ('\u{1F370}', "cake shortcake"),
    ('\u{1F36A}', "cookie"),
    ('\u{1F36B}', "chocolate bar"),
    ('\u{1F37F}', "popcorn"),
    ('\u{2615}', "coffee hot beverage tea"),
    ('\u{1F375}', "tea cup"),
    ('\u{1F37A}', "beer mug"),
    ('\u{1F37B}', "beers cheers clinking"),
    ('\u{1F377}', "wine glass"),
    ('\u{1F37E}', "champagne bottle"),
    ('\u{1F964}', "cup straw drink"),
    ('\u{1F9CA}', "ice cube"),
    ('\u{26BD}', "soccer football ball"),
    ('\u{1F3C0}', "basketball"),
    ('\u{1F3BE}', "tennis"),
    ('\u{1F3CB}', "weightlifting gym"),
    ('\u{1F6B4}', "cycling"),
    ('\u{1F3C3}', "running runner"),
    ('\u{1F9D8}', "yoga meditation lotus"),
    ('\u{1F6C0}', "bath"),
    ('\u{1F6CC}', "bed sleeping"),
    ('\u{1F9F9}', "broom clean sweep"),
    ('\u{1F527}', "wrench tool"),
    ('\u{1F528}', "hammer"),
    ('\u{2699}', "gear settings cog"),
    ('\u{1F6E0}', "tools hammer wrench"),
    ('\u{1F9EA}', "test tube experiment"),
    ('\u{1F52C}', "microscope science"),
    ('\u{1F4B0}', "money bag"),
    ('\u{1F4B5}', "dollar banknote cash"),
    ('\u{1F4B6}', "euro banknote cash"),
    ('\u{1F4B3}', "credit card"),
    ('\u{1F6D2}', "shopping cart"),
    ('\u{1F6A9}', "flag red triangular"),
    ('\u{1F3C1}', "chequered flag finish"),
    ('\u{1F3F3}', "white flag"),
    ('\u{1F4A3}', "bomb"),
    ('\u{1F52E}', "crystal ball"),
    ('\u{1F9F2}', "magnet"),
    ('\u{1F9E9}', "puzzle piece"),
    ('\u{1F451}', "crown king queen"),
    ('\u{1F48E}', "gem diamond"),
    ('\u{1F453}', "glasses"),
    ('\u{1F455}', "t-shirt shirt"),
    ('\u{1F45F}', "sneaker shoe"),
    ('\u{1F392}', "backpack school bag"),
    ('\u{1F4DA}', "books library"),
    ('\u{1F4D6}', "open book read"),
    ('\u{1F393}', "graduation cap"),
    ('\u{270F}', "pencil write"),
    ('\u{1F58A}', "pen"),
    ('\u{2702}', "scissors cut"),
    ('\u{1F5D1}', "wastebasket trash delete"),
    ('\u{1F6E1}', "shield security"),
    ('\u{1F9ED}', "compass"),
    ('\u{1F5FA}', "world map"),
    ('\u{1F4CD}', "round pushpin location pin"),
    ('\u{1F3F7}', "label tag"),
    ('\u{1F4E3}', "megaphone announcement"),
    ('\u{1F50A}', "speaker loud volume"),
    ('\u{1F507}', "muted speaker"),
    ('\u{1F6D1}', "stop sign"),
    ('\u{1F197}', "ok button"),
    ('\u{1F195}', "new button"),
    ('\u{1F198}', "sos help"),
    ('\u{2139}', "information info"),
    ('\u{00A9}', "copyright"),
    ('\u{2122}', "trademark tm"),
    ('\u{00AE}', "registered"),
    ('\u{2022}', "bullet dot"),
    ('\u{2192}', "right arrow"),
    ('\u{2190}', "left arrow"),
    ('\u{2191}', "up arrow"),
    ('\u{2193}', "down arrow"),
    ('\u{2194}', "left right arrow"),
    ('\u{2264}', "less than or equal"),
    ('\u{2265}', "greater than or equal"),
    ('\u{2260}', "not equal"),
    ('\u{2248}', "approximately equal"),
    ('\u{221E}', "infinity"),
    ('\u{00B0}', "degree"),
    ('\u{00B1}', "plus minus"),
    ('\u{00D7}', "times multiplication"),
    ('\u{00F7}', "division"),
    ('\u{03C0}', "pi"),
    ('\u{20AC}', "euro currency"),
    ('\u{00A3}', "pound currency"),
    ('\u{00A5}', "yen currency"),
];

/// Popular emoji for a bare `:`.
pub const POPULAR: usize = 12;

fn word_score(words: &[&str], tok: &str) -> u32 {
    words
        .iter()
        .map(|w| {
            if *w == tok {
                30
            } else if w.starts_with(tok) {
                20
            } else if tok.len() >= 3 && w.contains(tok) {
                10
            } else {
                0
            }
        })
        .max()
        .unwrap_or(0)
}

/// Emoji whose names match every word of `query`, best first; a bare `:` gives the popular ones.
/// Each result is the character and the name to show for it.
pub fn search(query: &str, limit: usize) -> Vec<(char, &'static str)> {
    let toks: Vec<String> = query.split_whitespace().map(str::to_lowercase).collect();
    if toks.is_empty() {
        return TABLE.iter().take(limit.min(POPULAR)).map(|(c, n)| (*c, primary(n))).collect();
    }
    let mut hits: Vec<(u32, usize)> = Vec::new();
    for (i, (_, names)) in TABLE.iter().enumerate() {
        let words: Vec<&str> = names.split_whitespace().collect();
        let mut total = 0;
        let mut all = true;
        for t in &toks {
            let s = word_score(&words, t);
            if s == 0 {
                all = false;
                break;
            }
            total += s;
        }
        // The first word is the emoji's name: a match there outranks one in the synonyms.
        if all {
            let first = u32::from(words.first().is_some_and(|w| toks.iter().any(|t| w.starts_with(t.as_str())))) * 5;
            hits.push((total + first, i));
        }
    }
    hits.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    hits.into_iter().take(limit).map(|(_, i)| (TABLE[i].0, primary(TABLE[i].1))).collect()
}

fn primary(names: &'static str) -> &'static str {
    names.split_whitespace().next().unwrap_or("")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fire_finds_the_flame_first() {
        let r = search("fire", 12);
        assert_eq!(r[0], ('\u{1F525}', "fire"));
        assert!(r.len() <= 12);
        assert_eq!(search("FIRE", 3)[0].0, '\u{1F525}');
    }

    #[test]
    fn prefixes_synonyms_and_several_words() {
        assert_eq!(search("flam", 5)[0].0, '\u{1F525}'); // prefix of a synonym
        assert_eq!(search("thumbs up", 5)[0].0, '\u{1F44D}');
        assert_eq!(search("thumbs", 5).len(), 2);
        assert!(search("heart", 12).iter().any(|(c, _)| *c == '\u{2764}'));
        assert_eq!(search("point left", 3)[0].0, '\u{1F448}');
        // all words must match
        assert!(search("fire zebra", 5).is_empty());
        assert!(search("qqqq", 5).is_empty());
    }

    #[test]
    fn a_name_match_beats_a_synonym_match() {
        // "star" is the name of the star, only a synonym of the glowing star and dizzy ones
        assert_eq!(search("star", 5)[0].0, '\u{2B50}');
    }

    #[test]
    fn bare_colon_lists_the_popular_ones() {
        let r = search("  ", 30);
        assert_eq!(r.len(), POPULAR);
        assert_eq!(r[0].0, '\u{1F600}');
        assert_eq!(search("", 3).len(), 3);
    }

    #[test]
    fn table_is_clean() {
        let mut seen = std::collections::HashSet::new();
        for (c, names) in TABLE {
            assert!(seen.insert(*c), "duplicate {c:?}");
            assert!(!names.is_empty() && names.chars().all(|x| x.is_ascii_lowercase() || x == ' ' || x == '-' || x.is_ascii_digit()), "{names}");
            assert!(*c as u32 > 0x7F, "plain ASCII is not an emoji: {names}");
        }
        assert!(TABLE.len() > 200);
    }
}
