import json
from pathlib import Path
from typing import TypedDict

import pytest

from songs_prep.names import file_name, fix_layout, guess, unique


def test_guess_splits_artist_and_title() -> None:
    assert guess("Тестовий гурт - Ранок") == ("Тестовий гурт", "Ранок")
    assert guess("Ранок") == ("", "Ранок")


def test_guess_removes_junk() -> None:
    assert guess("Ранок (3)") == ("", "Ранок")
    assert guess("Ранок(2)") == ("", "Ранок")
    assert guess("Текстовый документ (4)") == ("", "")
    assert guess("Sunrise-Band-netflix") == ("", "Sunrise-Band")
    assert guess("Гурт_Ранок") == ("", "Гурт Ранок")


def test_guess_fixes_look_alike_letters() -> None:
    assert guess("Cнежинка") == ("", "Снежинка")


def test_guess_fixes_the_wrong_keyboard_layout() -> None:
    assert guess("Nb[bq dtxth") == ("", "Тихий вечер")


def test_fix_layout_leaves_real_latin_names() -> None:
    assert fix_layout("Nb[bq dtxth") == "Тихий вечер"
    assert fix_layout("Walking home tonight") is None
    assert fix_layout("Let it be better") is None
    assert fix_layout("Songs") is None
    assert fix_layout("Kak na voyne") is None
    assert fix_layout("BOND") is None
    assert fix_layout("Ранок") is None


class Case(TypedDict):
    artist: str
    title: str
    name: str


FIXTURE = Path(__file__).parents[2] / "tests" / "fixtures" / "file-names.json"
CASES: list[Case] = json.loads(FIXTURE.read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_file_names_match_the_shared_fixture(case: Case) -> None:
    assert file_name(case["artist"], case["title"]) == case["name"]


def test_unique_adds_a_number() -> None:
    assert unique("Ранок.txt", set()) == "Ранок.txt"
    assert unique("Ранок.txt", {"ранок.txt"}) == "Ранок (2).txt"
    assert unique("Ранок.txt", {"ранок.txt", "ранок (2).txt"}) == "Ранок (3).txt"
