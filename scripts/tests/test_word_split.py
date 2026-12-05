from songs_prep.word_split import split_songs


def test_songs_are_split_at_two_blank_lines() -> None:
    text = "Ранок\n\nAm C\nла-ла\n\n\nВечір\n\nли-ли\n"

    assert split_songs(text) == ["Ранок\n\nAm C\nла-ла\n", "Вечір\n\nли-ли\n"]


def test_a_part_starting_with_chords_continues_the_song() -> None:
    text = "Ранок\nла-ла\n\n\n\nAm C\nли-ли\n"

    assert split_songs(text) == ["Ранок\nла-ла\n\n\n\nAm C\nли-ли\n"]


def test_blank_lines_around_the_songs_are_dropped() -> None:
    assert split_songs("\n\nРанок\n\n\n") == ["Ранок\n"]
    assert split_songs("\n\n") == []
