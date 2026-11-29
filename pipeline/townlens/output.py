"""Writing the files the web and iOS apps read: valid JSON only, and never a half-written file.

Every output goes to a temporary file in the same folder and is then moved into place with
os.replace, which is atomic on the same file system. A crash mid-write leaves the old file intact.
"""

from __future__ import annotations

import json
import os
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any


@contextmanager
def atomic_path(path: Path | str) -> Iterator[Path]:
    """Yield a temporary path next to `path`; move it into place only if the block succeeds."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    os.close(fd)
    tmp = Path(tmp_name)
    try:
        yield tmp
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def write_text(path: Path | str, text: str) -> None:
    with atomic_path(path) as tmp:
        tmp.write_text(text, encoding="utf-8")


def write_bytes(path: Path | str, data: bytes) -> None:
    with atomic_path(path) as tmp:
        tmp.write_bytes(data)


def write_json(path: Path | str, obj: Any, **dumps_kw: Any) -> None:
    """Write JSON atomically. NaN and Infinity raise ValueError: JSON.parse and Swift's decoder reject them."""
    write_text(path, json.dumps(obj, allow_nan=False, **dumps_kw))


def save_png(image: Any, path: Path | str) -> None:
    """Save a PIL image as PNG atomically."""
    with atomic_path(path) as tmp:
        image.save(tmp, format="PNG", optimize=True)
