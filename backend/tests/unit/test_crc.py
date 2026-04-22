"""CRC round-trip — proof that the framing logic ported from uusb.py is correct."""

from regbot.transport.crc import compute_crc, decode_framed_line, encode_framed_line


def test_round_trip_simple_payload():
    payload = "hbt 1.23 47 1234 12.1 0 5 3.2\n"
    frame = encode_framed_line(payload)
    # framed text starts with `;NN`
    assert frame.startswith(b";")
    decoded = decode_framed_line(frame.decode("ascii"))
    assert decoded is not None
    assert decoded.source == ""
    assert decoded.payload == payload


def test_source_prefix_is_extracted():
    framed = encode_framed_line("drive:hbt 1.23 47 1234 12.1 0 5 3.2\n")
    decoded = decode_framed_line(framed.decode("ascii"))
    assert decoded is not None
    assert decoded.source == "drive"
    assert decoded.payload == "hbt 1.23 47 1234 12.1 0 5 3.2\n"


def test_bad_crc_is_rejected():
    framed = encode_framed_line("hbt 1\n").decode("ascii")
    # flip one character after the framing
    corrupted = framed[:3] + "X" + framed[4:]
    assert decode_framed_line(corrupted) is None


def test_crc_in_expected_range():
    # Per uusb.py::191 the CRC is (sum % 99) + 1 → between 1 and 99
    for s in ["a", "ab", "abcdef", "some longer payload with spaces\n"]:
        crc = compute_crc(s)
        assert 1 <= crc <= 99
