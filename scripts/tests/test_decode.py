import codecs

from songs_prep.decode import decode, fix_code_pages, normalize, read_text


def test_rule_1_utf8_with_bom() -> None:
    assert decode(codecs.BOM_UTF8 + "Капо 2".encode()) == "Капо 2"


def test_rule_1_utf16_with_bom() -> None:
    assert decode("Капо 2".encode("utf-16")) == "Капо 2"


def test_rule_1_valid_utf8_stays_as_it_is() -> None:
    assert decode("Canción, Капо".encode()) == "Canción, Капо"


def test_rule_1_otherwise_windows_1251() -> None:
    assert decode(bytes.fromhex("CA E0 EF EE")) == "Капо"


def test_rule_2_word_garbled_by_a_wrong_code_page() -> None:
    garbled = "Смайл".encode("cp1251").decode("latin-1")

    assert fix_code_pages(f"Привет, {garbled}!") == "Привет, Смайл!"


def test_rule_2_leaves_accents_alone() -> None:
    garbled = "Смайл".encode("cp1251").decode("latin-1")

    assert fix_code_pages(f"Hello {garbled}") == f"Hello {garbled}"
    assert fix_code_pages("Кафе café, aún") == "Кафе café, aún"


def test_rule_3_koi8u_letters_inside_words() -> None:
    assert fix_code_pages("Тво§ оч¦, нагаду¤ ¶ван") == "Твої очі, нагадує Іван"


def test_rule_3_leaves_signs_outside_words() -> None:
    assert fix_code_pages("§ 5, ¶ 2") == "§ 5, ¶ 2"


def test_rule_4_tabs_line_endings_and_spaces() -> None:
    text = "\r\nAm\tC\r\nла-ла  \r\n\tG\r\n\r\n"

    assert normalize(text) == "Am      C\nла-ла\n        G\n"


def test_rule_4_empty_text_stays_empty() -> None:
    assert normalize(" \r\n\t") == ""


def test_read_text_runs_rules_1_to_4() -> None:
    data = "Am\tC\r\nТво§ день\r\n".encode("cp1251")

    assert read_text(data) == "Am      C\nТвої день\n"
