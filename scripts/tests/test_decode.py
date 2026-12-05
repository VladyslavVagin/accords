import codecs

from songs_prep.decode import decode, fix_code_pages, normalize, read_text


def test_rule_1_utf8_with_bom() -> None:
    assert decode(codecs.BOM_UTF8 + "Капо 2".encode()) == "Капо 2"


def test_rule_1_utf16_with_bom() -> None:
    assert decode("Капо 2".encode("utf-16")) == "Капо 2"
    assert decode(codecs.BOM_UTF16_BE + "Капо 2".encode("utf-16-be")) == "Капо 2"


def test_rule_1_valid_utf8_stays_as_it_is() -> None:
    assert decode("Canción, Капо".encode()) == "Canción, Капо"


def test_rule_1_otherwise_windows_1251() -> None:
    assert decode(bytes.fromhex("CA E0 EF EE")) == "Капо"


def garbled(word: str) -> str:
    return word.encode("cp1251").decode("latin-1")


def test_rule_2_word_garbled_by_a_wrong_code_page() -> None:
    assert fix_code_pages(f"Привет, {garbled('Смайл')}!") == "Привет, Смайл!"
    assert (
        fix_code_pages(f"Ой, {garbled('ёлка')} і {garbled('Їжак')}")
        == "Ой, ёлка і Їжак"
    )


def test_rule_2_leaves_accents_alone() -> None:
    assert fix_code_pages(f"Hello {garbled('Смайл')}") == f"Hello {garbled('Смайл')}"
    assert fix_code_pages("Кафе café, aún") == "Кафе café, aún"


def test_rule_3_koi8u_letters_inside_words() -> None:
    assert fix_code_pages("Тво§ оч¦, нагаду¤ ¶ван") == "Твої очі, нагадує Іван"
    assert fix_code_pages("Твo§ oч¦") == "Твoї oчі"


def test_rule_3_leaves_signs_outside_words() -> None:
    assert fix_code_pages("Пункт § 5, ¶ 2") == "Пункт § 5, ¶ 2"


def test_rule_3_only_in_files_with_koi8u_letters() -> None:
    assert fix_code_pages("Tom§ love ¦Am¦C¦") == "Tom§ love ¦Am¦C¦"


def test_rule_4_tabs_line_endings_and_spaces() -> None:
    text = "\r\nAm\tC\r\nла-ла  \r\n\tG\r\n\r\n"

    assert normalize(text) == "Am      C\nла-ла\n        G\n"


def test_rule_4_empty_text_stays_empty() -> None:
    assert normalize(" \r\n\t") == ""


def test_read_text_runs_rules_1_to_4() -> None:
    data = "Am\tC\r\nТво§ день\r\n".encode("cp1251")

    assert read_text(data) == "Am      C\nТвої день\n"
