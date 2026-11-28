"""run.py exit codes: a failed or partial run must not look like success."""

from __future__ import annotations

import pytest

import run
from townlens import net


@pytest.fixture
def step(monkeypatch):
    def use(fn):
        monkeypatch.setitem(run.STEPS, "jrc", fn)

    return use


def test_success_is_zero(step, capsys):
    step(lambda rest: {"ok": 1})
    assert run.main(["jrc"]) == run.EXIT_OK
    assert '"ok": 1' in capsys.readouterr().out


def test_bad_command_line_is_2():
    assert run.main(["no-such-step"]) == run.EXIT_USAGE


def test_crash_is_1(step):
    def boom(rest):
        raise KeyError("measured")

    step(boom)
    assert run.main(["jrc"]) == run.EXIT_FAILED


def test_step_message_is_1(step):
    def missing(rest):
        raise SystemExit("missing cache/jrc_occurrence_90W_20N.tif")

    step(missing)
    assert run.main(["jrc"]) == run.EXIT_FAILED


def test_skipped_items_are_3(step):
    def partial(rest):
        net.record_failure("OPERA 2026-11-01", TimeoutError("read timed out"))
        return {"months": 10}

    step(partial)
    assert run.main(["jrc"]) == run.EXIT_PARTIAL
    # failures from one run don't leak into the next
    step(lambda rest: {})
    assert run.main(["jrc"]) == run.EXIT_OK


def test_step_options_reach_the_step(step):
    seen = []
    step(lambda rest: seen.append(rest))
    run.main(["-v", "jrc", "--last", "4"])
    assert seen == [["--last", "4"]]
