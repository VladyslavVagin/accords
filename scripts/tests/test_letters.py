from songs_prep.letters import fix_letters, fix_line


def test_rule_5_cyrillic_look_alikes_in_chords() -> None:
    assert fix_line("Еm  Вb  Аm") == (
        "Em  Bb  Am",
        [("Еm", "Em"), ("Вb", "Bb"), ("Аm", "Am")],
    )


def test_rule_5_keeps_the_label_and_repeats_of_a_chord_line() -> None:
    assert fix_line("Приспів: Аm Dm х2") == ("Приспів: Am Dm х2", [("Аm", "Am")])


def test_rule_6_latin_letters_inside_cyrillic_words() -> None:
    assert fix_line("пpoшy тeбя") == (
        "прошу тебя",
        [("пpoшy", "прошу"), ("тeбя", "тебя")],
    )
    assert fix_line("Приспiв") == ("Приспів", [("Приспiв", "Приспів")])


def test_rule_6_cyrillic_letters_inside_latin_words() -> None:
    assert fix_line("sоs, help") == ("sos, help", [("sоs", "sos")])


def test_rule_6_look_alike_words_follow_the_line() -> None:
    assert fix_line("He cтpaшeн") == (
        "Не страшен",
        [("He", "Не"), ("cтpaшeн", "страшен")],
    )
    assert fix_line("He was here") == ("He was here", [])


def test_rule_6_exceptions_and_unclear_words_stay() -> None:
    assert fix_line("Hey, OK, ходи") == ("Hey, OK, ходи", [])
    assert fix_line("Жdи") == ("Жdи", [])


def test_rule_6_never_changes_chord_lines() -> None:
    assert fix_line("C  E  A") == ("C  E  A", [])


def test_fix_letters_works_line_by_line() -> None:
    text = "Аm  E\nпpoшy\n"

    assert fix_letters(text) == ("Am  E\nпрошу\n", [("Аm", "Am"), ("пpoшy", "прошу")])
