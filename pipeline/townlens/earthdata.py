"""NASA Earthdata access. Needs a free Earthdata Login (urs.earthdata.nasa.gov).

Set ONE of these before running (never commit them):
  EARTHDATA_TOKEN                       a user token from urs.earthdata.nasa.gov > Generate Token
  EARTHDATA_USERNAME + EARTHDATA_PASSWORD
  or a ~/.netrc entry for urs.earthdata.nasa.gov
"""
import os

import earthaccess

_logged_in = False


def login():
    global _logged_in
    if _logged_in:
        return
    strategy = "environment" if (os.getenv("EARTHDATA_TOKEN") or os.getenv("EARTHDATA_USERNAME")) else "netrc"
    try:
        auth = earthaccess.login(strategy=strategy)
    except Exception as e:  # earthaccess raises when no credentials are found
        raise SystemExit(f"Earthdata login failed ({e}). Set EARTHDATA_TOKEN, or username/password, or ~/.netrc. See townlens/earthdata.py.")
    if not auth or not auth.authenticated:
        raise SystemExit("Earthdata login failed. Set EARTHDATA_TOKEN (or username/password, or ~/.netrc). See townlens/earthdata.py.")
    _logged_in = True


def open_granule(concept_id: str, name: str, suffix: str | None = None):
    """Open one granule's file over HTTPS for range reads (no full download)."""
    login()
    found = earthaccess.search_data(concept_id=concept_id, granule_name=name)
    if not found:
        raise FileNotFoundError(name)
    links = [u for u in found[0].data_links() if u.startswith("https")]
    if suffix:
        links = [u for u in links if u.endswith(suffix)]
    if not links:
        raise FileNotFoundError(f"{name}: no https link{' ending ' + suffix if suffix else ''}")
    return earthaccess.open([links[0]])[0]
