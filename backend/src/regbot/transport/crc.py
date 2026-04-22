"""Framed-line CRC: ';<NN><payload>' where NN = (sum(c>=' ') % 99) + 1.

Ported from the legacy GUI (`../regbot_gui/uusb.py`).
"""

from dataclasses import dataclass


def compute_crc(payload: str) -> int:
    """Return the 2-digit CRC (1..99) for a payload string."""
    s = sum(ord(c) for c in payload if ord(c) >= ord(" "))
    return (s % 99) + 1


def encode_framed_line(payload: str) -> bytes:
    """Wrap a payload in `;NN` framing and return UTF-8 bytes.

    The payload SHOULD end with `\\n`; callers are responsible for that since
    the Teensy terminates lines on LF.
    """
    crc = compute_crc(payload)
    return f";{crc:02d}{payload}".encode("ascii")


@dataclass(frozen=True, slots=True)
class FramedLine:
    source: str  # optional "source:" prefix (e.g. "drive", "front"), "" if none
    payload: str  # the command text after the CRC (and after the source prefix)


def decode_framed_line(line: str) -> FramedLine | None:
    """Verify framing + CRC on a received line.

    Returns a FramedLine with the source prefix split off, or None if the line is
    malformed or the CRC check fails.
    """
    if len(line) < 4 or line[0] != ";":
        return None
    try:
        got_crc = int(line[1:3])
    except ValueError:
        return None
    body = line[3:]
    computed = compute_crc(body)
    if computed != got_crc:
        return None

    # optional "source:" prefix (as in the old umain::decodeCommand — wifi bridge routes messages
    # from different nodes on the same link)
    colon = body.find(":", 0, 32)
    space = body.find(" ", 0, 32)
    if colon >= 0 and (space < 0 or space > colon):
        return FramedLine(source=body[:colon], payload=body[colon + 1 :])
    return FramedLine(source="", payload=body)


def verify_crc(line: str) -> bool:
    """True iff the line has a valid `;NN` frame and its CRC checks out."""
    return decode_framed_line(line) is not None
