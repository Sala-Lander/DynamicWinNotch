//! Caret editing for single-line text fields. The caret is a character index (0 ..= chars in the
//! string), so multi-byte characters are never split. Pure logic, unit tested.

/// Number of characters in `s`.
pub fn len(s: &str) -> usize {
    s.chars().count()
}

/// Byte offset of the caret position `caret` in `s` (clamped to the end of the string).
pub fn byte_at(s: &str, caret: usize) -> usize {
    s.char_indices().nth(caret).map_or(s.len(), |(i, _)| i)
}

/// The caret moved one character left (never below 0).
pub fn left(caret: usize) -> usize {
    caret.saturating_sub(1)
}

/// The caret moved one character right, stopping at the end of `s`.
pub fn right(s: &str, caret: usize) -> usize {
    (caret + 1).min(len(s))
}

/// Inserts `c` at the caret and moves the caret past it.
pub fn insert(s: &mut String, caret: &mut usize, c: char) {
    let at = byte_at(s, *caret);
    s.insert(at, c);
    *caret += 1;
}

/// Removes the character before the caret. False when the caret is at the start.
pub fn backspace(s: &mut String, caret: &mut usize) -> bool {
    if *caret == 0 {
        return false;
    }
    let start = byte_at(s, *caret - 1);
    let end = byte_at(s, *caret);
    s.replace_range(start..end, "");
    *caret -= 1;
    true
}

/// Removes the character after the caret (the Delete key). False when the caret is at the end.
pub fn delete(s: &mut String, caret: usize) -> bool {
    if caret >= len(s) {
        return false;
    }
    let start = byte_at(s, caret);
    let end = byte_at(s, caret + 1);
    s.replace_range(start..end, "");
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn insert_goes_where_the_caret_is() {
        let mut s = String::from("helo");
        let mut c = 3;
        insert(&mut s, &mut c, 'l');
        assert_eq!(s, "hello");
        assert_eq!(c, 4);
        let mut s = String::new();
        let mut c = 0;
        insert(&mut s, &mut c, 'a');
        assert_eq!((s.as_str(), c), ("a", 1));
    }

    #[test]
    fn backspace_removes_the_character_before_the_caret() {
        let mut s = String::from("hxello");
        let mut c = 2;
        assert!(backspace(&mut s, &mut c));
        assert_eq!((s.as_str(), c), ("hello", 1));
        let mut at_start = 0;
        assert!(!backspace(&mut s, &mut at_start), "nothing before the start");
        assert_eq!(s, "hello");
    }

    #[test]
    fn delete_removes_the_character_after_the_caret() {
        let mut s = String::from("helllo");
        assert!(delete(&mut s, 3));
        assert_eq!(s, "hello");
        assert!(!delete(&mut s, 5), "caret at the end: nothing after it");
    }

    #[test]
    fn multibyte_characters_are_whole_units() {
        let mut s = String::from("caf\u{e9}");
        assert_eq!(len(&s), 4);
        let mut c = 4;
        assert!(backspace(&mut s, &mut c));
        assert_eq!(s, "caf");
        let mut s = String::from("\u{e9}t\u{e9}");
        let mut c = 1;
        insert(&mut s, &mut c, 'x');
        assert_eq!(s, "\u{e9}xt\u{e9}");
    }

    #[test]
    fn movement_stays_inside_the_text() {
        assert_eq!(left(0), 0);
        assert_eq!(left(3), 2);
        assert_eq!(right("abc", 3), 3);
        assert_eq!(right("abc", 1), 2);
        assert_eq!(byte_at("ab", 9), 2, "past the end clamps to the end");
    }
}
