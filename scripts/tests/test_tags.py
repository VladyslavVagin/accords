import json
from pathlib import Path
from typing import TypedDict

import pytest

from songs_prep.tags import tags


class Case(TypedDict):
    text: str
    languages: list[str]


FIXTURE = Path(__file__).parents[2] / "tests" / "fixtures" / "languages.json"
CASES: list[Case] = json.loads(FIXTURE.read_text(encoding="utf-8"))
LANGUAGES = {"ukrainian", "russian", "english"}
ENGLISH = "Walking down the empty road\nunder the evening sky\n"


@pytest.mark.parametrize("case", CASES, ids=[str(i) for i in range(len(CASES))])
def test_languages_match_the_shared_fixture(case: Case) -> None:
    found = [tag for tag in tags(case["text"], 2010) if tag in LANGUAGES]
    assert found == case["languages"]


def test_christmas_is_proposed() -> None:
    assert tags("Jingle bells on the road\n", 2010) == ["english", "christmas", "old"]
    assert tags("Мы ставим ёлку в зале\n", 2010) == ["russian", "christmas", "old"]
    assert tags("З Новим роком, рідний край!\n", 2010) == [
        "ukrainian",
        "christmas",
        "old",
    ]


def test_new_from_2021() -> None:
    assert tags(ENGLISH, 2020) == ["english", "old"]
    assert tags(ENGLISH, 2021) == ["english", "new"]
