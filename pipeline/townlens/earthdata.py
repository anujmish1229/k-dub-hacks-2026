"""NASA Earthdata access. Needs a free Earthdata Login (urs.earthdata.nasa.gov).

Set ONE of these before running (never commit them):
  EARTHDATA_TOKEN                       a user token from urs.earthdata.nasa.gov > Generate Token
  EARTHDATA_USERNAME + EARTHDATA_PASSWORD
  or a ~/.netrc entry for urs.earthdata.nasa.gov
"""

from __future__ import annotations

import logging
import os
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import earthaccess

log = logging.getLogger(__name__)

_logged_in = False
HELP = "Set EARTHDATA_TOKEN (or EARTHDATA_USERNAME + EARTHDATA_PASSWORD, or ~/.netrc). See townlens/earthdata.py."


def login() -> None:
    global _logged_in
    if _logged_in:
        return
    strategy = "environment" if (os.getenv("EARTHDATA_TOKEN") or os.getenv("EARTHDATA_USERNAME")) else "netrc"
    try:
        auth = earthaccess.login(strategy=strategy)
    except Exception as e:  # earthaccess raises when no credentials are found
        # the upstream message is not echoed: it can include request details
        log.debug("earthaccess.login raised %s", type(e).__name__)
        raise SystemExit(f"Earthdata login failed ({type(e).__name__}, strategy {strategy}). {HELP}") from None
    if not auth or not auth.authenticated:
        raise SystemExit(f"Earthdata login failed (strategy {strategy}). {HELP}")
    _logged_in = True


@contextmanager
def open_granule(concept_id: str, name: str, suffix: str | None = None) -> Iterator[Any]:
    """Open one granule's file over HTTPS for range reads (no full download); closed on exit."""
    login()
    found = earthaccess.search_data(concept_id=concept_id, granule_name=name)
    if not found:
        raise FileNotFoundError(name)
    links = [u for u in found[0].data_links() if u.startswith("https")]
    if suffix:
        links = [u for u in links if u.endswith(suffix)]
    if not links:
        raise FileNotFoundError(f"{name}: no https link{' ending ' + suffix if suffix else ''}")
    f = earthaccess.open([links[0]])[0]
    try:
        yield f
    finally:
        f.close()
