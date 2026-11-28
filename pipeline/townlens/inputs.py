"""Checksums for the inputs that are fetched by hand into cache/ (JRC tiles, FABDEM, OSM homes).

  uv run python run.py hash-inputs    # record the sha256 of every input present in cache/ (after a re-fetch)

Caño Negro's manifest is pipeline/inputs.sha256 (sha256sum format, so `shasum -a 256 -c inputs.sha256` works too).
Every other site keeps its own in its cache folder (cache/<slug>/inputs.sha256), so hashing one site never
overwrites another's.
Steps call verify() on the inputs they read: a mismatch stops the step; a file with no manifest entry
only warns, so a fresh checkout can still run.
"""

from __future__ import annotations

import hashlib
import logging
import os
from pathlib import Path

from .config import CACHE, FLAGSHIP, ROOT
from .output import write_text

log = logging.getLogger(__name__)

MANIFEST = ROOT / "inputs.sha256" if FLAGSHIP else CACHE / "inputs.sha256"
KNOWN = (
    "jrc_occurrence_90W_20N.tif",
    "jrc_seasonality_90W_20N.tif",
    "N10W085_FABDEM_V1-2.tif",
    "osm_homes.json",
)


class InputMismatch(SystemExit):
    pass


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def read_manifest(manifest: Path = MANIFEST) -> dict[str, str]:
    if not manifest.exists():
        return {}
    out = {}
    for line in manifest.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        digest, name = line.split(maxsplit=1)
        out[Path(name.lstrip("*")).name] = digest
    return out


def write_manifest(cache: Path = CACHE, manifest: Path = MANIFEST) -> dict[str, str]:
    found = {name: sha256(cache / name) for name in KNOWN if (cache / name).exists()}
    lines = ["# sha256 of the hand-fetched inputs; regenerate with `uv run python run.py hash-inputs`"]
    rel = os.path.relpath(cache, manifest.parent)
    lines += [f"{digest}  {name if rel == '.' else f'{rel}/{name}'}" for name, digest in found.items()]
    write_text(manifest, "\n".join(lines) + "\n")
    return found


def verify(*names: str, cache: Path = CACHE, manifest: Path = MANIFEST) -> None:
    """Check each named input in cache/ against the manifest. Missing files are left to the step to report."""
    expected = read_manifest(manifest)
    for name in names:
        path = cache / name
        if not path.exists():
            continue
        want = expected.get(name)
        if want is None:
            log.warning("%s has no checksum in %s; run `run.py hash-inputs` to record it", name, manifest.name)
            continue
        got = sha256(path)
        if got != want:
            raise InputMismatch(
                f"{path} does not match {manifest.name} (expected {want[:12]}..., got {got[:12]}...). "
                "Re-download it, or run `run.py hash-inputs` if you updated it on purpose."
            )
