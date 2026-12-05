from songs_prep.letters import fix_letters, fix_line


def test_rule_5_cyrillic_look_alikes_in_chords() -> None:
    assert fix_line("Еm  Вb  Аm") == (
        "Em  Bb  Am",
        [("Еm", "Em"), ("Вb", "Bb"), ("Аm", "Am")],
    )
    assert fix_line("Е7 А") == ("E7 A", [("Е7", "E7"), ("А", "A")])
    assert fix_line("А  Е  С") == ("A  E  C", [("А", "A"), ("Е", "E"), ("С", "C")])
    assert fix_line("Приспів: А Е") == ("Приспів: A E", [("А", "A"), ("Е", "E")])


def test_rule_5_keeps_the_label_and_repeats_of_a_chord_line() -> None:
    assert fix_line("Приспів: Аm Dm х2") == ("Приспів: Am Dm х2", [("Аm", "Am")])


def test_rule_5_leaves_cyrillic_lyrics_that_look_like_chords() -> None:
    assert fix_line("А-А-А!") == ("А-А-А!", [])
    assert fix_line("В, С") == ("В, С", [])


def test_rule_6_latin_letters_inside_cyrillic_words() -> None:
    assert fix_line("пpoшy тeбя") == (
        "прошу тебя",
        [("пpoшy", "прошу"), ("тeбя", "тебя")],
    )
    assert fix_line("Приспiв") == ("Приспів", [("Приспiв", "Приспів")])
    assert fix_line("пʼятa") == ("пʼята", [("пʼятa", "пʼята")])


def test_rule_6_cyrillic_letters_inside_latin_words() -> None:
    assert fix_line("sоs, help") == ("sos, help", [("sоs", "sos")])


def test_rule_6_look_alike_words_follow_the_line() -> None:
    assert fix_line("He cтpaшeн") == (
        "Не страшен",
        [("He", "Не"), ("cтpaшeн", "страшен")],
    )
    assert fix_line("I знову я тут") == ("І знову я тут", [("I", "І")])
    assert fix_line("He was here, I know") == ("He was here, I know", [])


def test_rule_6_look_alike_words_stay_on_lines_with_both_alphabets() -> None:
    assert fix_line("I love you, я люблю тебя") == ("I love you, я люблю тебя", [])


def test_rule_6_latin_capital_i_inside_cyrillic_words() -> None:
    assert fix_line("Iван прийшов") == ("Іван прийшов", [("Iван", "Іван")])
    assert fix_line("Iсус воскрес") == ("Ісус воскрес", [("Iсус", "Ісус")])


def test_rule_6_exceptions_and_mixed_words_stay() -> None:
    assert fix_line("Hey, OK, ходи") == ("Hey, OK, ходи", [])
    assert fix_line("Жdo тебя") == ("Жdo тебя", [])


def test_rule_6_fixes_the_label_of_a_chord_line() -> None:
    assert fix_line("Приспiв: Am Dm") == ("Приспів: Am Dm", [("Приспiв", "Приспів")])


def test_rule_6_never_changes_chord_lines() -> None:
    assert fix_line("C  E  A") == ("C  E  A", [])


def test_fix_letters_works_line_by_line() -> None:
    text = "Аm  E\nпpoшy\n"

    assert fix_letters(text) == ("Am  E\nпрошу\n", [("Аm", "Am"), ("пpoшy", "прошу")])
