"""Retry policy and failure tracking for steps that read over the network.

Only network and I/O errors are retried, with bounded exponential backoff. Programming errors
(KeyError, TypeError, ...) propagate so they are never mistaken for a flaky connection.
Items that are skipped are recorded, so run.py can exit non-zero instead of reporting success.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from typing import TypeVar

log = logging.getLogger(__name__)

T = TypeVar("T")


class DataUnavailable(Exception):
    """A granule exists but cannot be used (no coverage of the area, missing layer). Not retried."""


def _network_errors() -> tuple[type[BaseException], ...]:
    # requests.RequestException and rasterio's RasterioIOError both subclass OSError
    errs: list[type[BaseException]] = [OSError, TimeoutError]
    try:
        import aiohttp  # used by fsspec under earthaccess.open

        errs += [aiohttp.ClientError]
    except ImportError:  # pragma: no cover
        pass
    return tuple(errs)


NETWORK_ERRORS = _network_errors()
# missing files are permanent: retrying will not make them appear
PERMANENT_ERRORS: tuple[type[BaseException], ...] = (FileNotFoundError, DataUnavailable)
SKIPPABLE_ERRORS = PERMANENT_ERRORS + NETWORK_ERRORS

_failures: list[str] = []


def with_retry(
    fn: Callable[[], T],
    what: str,
    attempts: int = 3,
    base_delay: float = 5.0,
    max_delay: float = 60.0,
    sleep: Callable[[float], None] | None = None,
) -> T:
    """Call fn(); on a network error wait base_delay * 2**n (capped) and try again, up to `attempts` times."""
    for attempt in range(attempts):
        try:
            return fn()
        except PERMANENT_ERRORS:
            raise
        except NETWORK_ERRORS as e:
            if attempt == attempts - 1:
                raise
            delay = min(max_delay, base_delay * 2**attempt)
            log.warning("%s: network trouble (%s), retrying in %.0f s", what, type(e).__name__, delay)
            (sleep or time.sleep)(delay)
    raise AssertionError("unreachable")  # pragma: no cover


def record_failure(what: str, err: BaseException) -> None:
    msg = f"{what}: {type(err).__name__}: {err}"
    log.warning("skipped %s", msg)
    _failures.append(msg)


def failures() -> list[str]:
    return list(_failures)


def reset_failures() -> None:
    _failures.clear()
