from songs_prep.report import Entry, render


def test_report_lists_every_change_and_skip() -> None:
    report = render(
        [
            Entry(
                "old.txt",
                "Гурт - Ранок.txt",
                "cp1251",
                [("пpoшy", "прошу"), ("Еm", "Em")],
                tags="russian, old",
            ),
            Entry("card.htm", note="not a song"),
        ]
    )

    assert report == (
        "# Song migration report\n"
        "\n"
        "1 written, 1 skipped.\n"
        "\n"
        "## Written\n"
        "\n"
        "### Гурт - Ранок.txt\n"
        "\n"
        "- From `old.txt`, cp1251\n"
        "- Tags: russian, old\n"
        "- `пpoшy` → `прошу` (Cyrillic)\n"
        "- `Еm` → `Em` (Latin)\n"
        "\n"
        "## Skipped\n"
        "\n"
        "- `card.htm`: not a song\n"
    )


def test_report_notes_on_written_songs() -> None:
    report = render([Entry("a.txt", "Ранок (2).txt", "utf-8", note="name taken")])

    assert "- From `a.txt`, utf-8\n- name taken\n" in report
    assert "## Skipped" not in report
