//! The boards this test app knows. Anything else is refused.

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Board {
    Uno,
    Esp32,
}

impl Board {
    pub fn parse(name: &str) -> Result<Self, String> {
        match name {
            "uno" => Ok(Self::Uno),
            "esp32" => Ok(Self::Esp32),
            _ => Err("That board type is not supported.".into()),
        }
    }

    pub fn id(self) -> &'static str {
        match self {
            Self::Uno => "uno",
            Self::Esp32 => "esp32",
        }
    }

    /// Guesses the board from its USB chip. A guess only: the screen asks the person to check it.
    pub fn from_usb(vid: u16, pid: u16) -> Option<Self> {
        match (vid, pid) {
            (0x2341 | 0x2a03, 0x0001 | 0x0043) => Some(Self::Uno),
            (0x10c4, 0xea60) => Some(Self::Esp32),
            // CH340 and FTDI chips are on both kinds of board, so say nothing.
            _ => None,
        }
    }

    pub fn project_file(self) -> &'static str {
        match self {
            Self::Uno => include_str!("../../projects/uno.ini"),
            Self::Esp32 => include_str!("../../projects/esp32.ini"),
        }
    }
}

pub const BLINK: &str = include_str!("../../projects/blink.cpp");

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_unknown_names() {
        for bad in ["", "UNO", "uno ", "uno&calc", "../uno"] {
            assert!(Board::parse(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn names_round_trip() {
        for b in [Board::Uno, Board::Esp32] {
            assert_eq!(Board::parse(b.id()), Ok(b));
        }
    }

    #[test]
    fn does_not_guess_shared_usb_chips() {
        assert_eq!(Board::from_usb(0x1a86, 0x7523), None);
    }
}
