from songs_prep.tags import tags

UKRAINIAN = "Їде вітер через гай,\nє у мене рідний край.\n"
RUSSIAN = "Мы идём по тихой улице,\nэтот вечер с нами.\n"
ENGLISH = "Walking down the empty road\nunder the evening sky\n"
SPANISH = "Camino por la orilla del río,\nla canción está aquí.\n"


def test_language_from_the_lyrics() -> None:
    assert tags(UKRAINIAN, 2010) == ["ukrainian", "old"]
    assert tags(RUSSIAN, 2010) == ["russian", "old"]
    assert tags(ENGLISH, 2010) == ["english", "old"]


def test_a_song_in_two_languages_gets_both() -> None:
    assert tags(UKRAINIAN + ENGLISH, 2010) == ["ukrainian", "english", "old"]


def test_no_language_tag_for_spanish_or_unclear_cyrillic() -> None:
    assert tags(SPANISH, 2010) == ["old"]
    assert tags("Там за рекою\n", 2010) == ["old"]


def test_chord_lines_do_not_count() -> None:
    assert tags("Am  C  G  F\nEm  Am  Dm  E\n" + RUSSIAN, 2010) == ["russian", "old"]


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
