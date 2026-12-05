import json
from pathlib import Path
from typing import TypedDict

import pytest

from songs_prep.chords import chords, is_chord_line


class Case(TypedDict):
    line: str
    chords: list[str]


FIXTURE = Path(__file__).parents[2] / "tests" / "fixtures" / "chord-lines.json"
CASES: list[Case] = json.loads(FIXTURE.read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    "case", CASES, ids=[case["line"] or "(empty)" for case in CASES]
)
def test_chord_lines_match_the_shared_fixture(case: Case) -> None:
    assert chords(case["line"]) == case["chords"]
    assert is_chord_line(case["line"]) == bool(case["chords"])
