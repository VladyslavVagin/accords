import codecs

from songs_prep.decode import decode, fix_code_pages, normalize


def test_rule_1_utf8_with_bom() -> None:
    assert decode(codecs.BOM_UTF8 + "Капо 2".encode()) == ("Капо 2", "utf-8")


def test_rule_1_utf16_with_bom() -> None:
    assert decode("Капо 2".encode("utf-16")) == ("Капо 2", "utf-16")
    assert decode(codecs.BOM_UTF16_BE + "Капо 2".encode("utf-16-be"))[0] == "Капо 2"


def test_rule_1_valid_utf8_stays_as_it_is() -> None:
    assert decode("Canción, Капо".encode()) == ("Canción, Капо", "utf-8")


def test_rule_1_otherwise_windows_1251() -> None:
    assert decode(bytes.fromhex("CA E0 EF EE")) == ("Капо", "cp1251")


def garbled(word: str) -> str:
    return word.encode("cp1251").decode("latin-1")


def fixed(text: str) -> str:
    return fix_code_pages(text)[0]


def test_rule_2_word_garbled_by_a_wrong_code_page() -> None:
    assert fixed(f"Привет, {garbled('Смайл')}!") == "Привет, Смайл!"
    assert fixed(f"Ой, {garbled('ёлка')} і {garbled('Їжак')}") == "Ой, ёлка і Їжак"
    words = "річка ґанок Єва Ёж Ґава"
    assert fixed(f"Ой, {garbled(words)}") == f"Ой, {words}"


def test_rule_2_leaves_accents_alone() -> None:
    assert fixed(f"Hello {garbled('Смайл')}") == f"Hello {garbled('Смайл')}"
    assert fixed("Кафе café, aún") == "Кафе café, aún"


def test_rule_3_koi8u_letters_inside_words() -> None:
    assert fixed("Тво§ оч¦, нагаду¤ ¶ван") == "Твої очі, нагадує Іван"
    assert fixed("Твo§ oч¦") == "Твoї oчі"


def test_rule_3_koi8u_letters_standing_alone() -> None:
    text = "Тво§ ¦\tти, ¶ ми, §§ ¦ ¤.\r\nВ мене ¤\r\n"
    assert fixed(text) == "Твої і\tти, І ми, її і є.\r\nВ мене є\r\n"
    text = "Тво§ ¦ 2, §§ 5, ¤ 5, так ¶\r\n2."
    assert fixed(text) == "Твої і 2, її 5, є 5, так І\r\n2."


def test_rule_3_leaves_a_sign_before_a_number() -> None:
    assert fixed("Тво§ § 5, ¶ 2, ¶\t2, §  12") == "Твої § 5, ¶ 2, ¶\t2, §  12"


def test_rule_3_only_in_files_with_koi8u_letters() -> None:
    assert fixed("Tom§ love ¦Am¦C¦ ¦ me") == "Tom§ love ¦Am¦C¦ ¦ me"


def test_code_page_changes_are_listed() -> None:
    assert fix_code_pages(f"{garbled('Смайл')} тво§ оч¦ ¦ ти") == (
        "Смайл твої очі і ти",
        [(garbled("Смайл"), "Смайл"), ("тво§", "твої"), ("оч¦", "очі"), ("¦", "і")],
    )


def test_rule_4_tabs_line_endings_and_spaces() -> None:
    text = "\r\nAm\tC\r\nла-ла  \r\n\tG\r\n\r\n"

    assert normalize(text) == "Am      C\nла-ла\n        G\n"


def test_rule_4_empty_text_stays_empty() -> None:
    assert normalize(" \r\n\t") == ""
