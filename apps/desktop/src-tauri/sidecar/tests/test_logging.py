from __future__ import annotations

import logging

from sidecar.rpc import ScrubbingFormatter


def _record(message: str, exc_info: object = None) -> logging.LogRecord:
    return logging.LogRecord("see.test", logging.ERROR, __file__, 1, message, None, exc_info)


def test_formatter_masks_keys_in_messages() -> None:
    formatter = ScrubbingFormatter("%(message)s")
    line = formatter.format(_record("appel avec sk-abcdefghijklmnop1234 refusé"))
    assert "sk-abcdefghijklmnop1234" not in line
    assert "[REDACTED]" in line


def test_formatter_masks_keys_in_tracebacks() -> None:
    formatter = ScrubbingFormatter("%(message)s")
    try:
        raise RuntimeError("Authorization: Bearer abcdefghijklmnopqrstuvwxyz")
    except RuntimeError:
        import sys

        line = formatter.format(_record("échec", sys.exc_info()))
    assert "abcdefghijklmnopqrstuvwxyz" not in line
    assert "RuntimeError" in line
