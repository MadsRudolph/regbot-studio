"""Layer 1 — transport. Raw bytes in/out to the Teensy over USB or Wi-Fi bridge."""

from regbot.transport.crc import decode_framed_line, encode_framed_line, verify_crc

__all__ = ["encode_framed_line", "decode_framed_line", "verify_crc"]
