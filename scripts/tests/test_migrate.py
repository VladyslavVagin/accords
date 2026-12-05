import os
import runpy
import sys
from datetime import datetime
from pathlib import Path

import pytest

from songs_prep.__main__ import main
from songs_prep.migrate import Row, read_map, repair, write_map

OLD = datetime(2010, 5, 1).timestamp()
NEW = datetime(2022, 5, 1).timestamp()


def write(path: Path, data: bytes, mtime: float = OLD) -> None:
    path.write_bytes(data)
    os.utime(path, (mtime, mtime))


@pytest.fixture
def folders(tmp_path: Path) -> dict[str, Path]:
    src, word = tmp_path / "songs", tmp_path / "word"
    (src / "old").mkdir(parents=True)
    word.mkdir()
    ranok = "Ранок\r\n\r\nAm\tC\r\nпpoшy тeбя, мы\r\n".encode("cp1251")
    write(src / "Тестовий гурт - Ранок.txt", ranok)
    write(src / "Ранок (2).txt", ranok)
    write(src / "Sunrise.txt", b"Jingle bells on the empty road\n", NEW)
    write(src / "Nb[bq dtxth.txt", "Мы идём домой\n".encode())
    words = "Am  C\nВступ:\ne|-3--3-|\nx2\n1.\nЇде вітер\n"
    write(src / "Текстовый документ.txt", words.encode())
    write(src / "empty.txt", b"")
    write(src / "card.htm", b"<html></html>")
    write(src / "Songs.doc", b"\xd0\xcf\x11\xe0")
    write(src / "Other.docx", b"PK")
    (word / "Songs.txt").write_text("Вечір\n\nли-ли, мы\n\n\nНіч\n\nїде віз\n", "utf-8")
    return {
        "src": src,
        "word": word,
        "map": tmp_path / "work" / "songs-map.csv",
        "out": tmp_path / "out",
        "report": tmp_path / "work" / "report.md",
    }


def snapshot(folder: Path) -> dict[str, tuple[bytes, float]]:
    files = [path for path in folder.iterdir() if path.is_file()]
    return {path.name: (path.read_bytes(), path.stat().st_mtime) for path in files}


def scan(folders: dict[str, Path]) -> list[Row]:
    args = ["scan", str(folders["src"]), "--map", str(folders["map"])]
    assert main([*args, "--word", str(folders["word"])]) == 0
    return read_map(folders["map"])


def apply(folders: dict[str, Path], *extra: str) -> int:
    args = ["apply", str(folders["src"]), "--map", str(folders["map"])]
    args += ["--word", str(folders["word"]), "--out", str(folders["out"])]
    return main([*args, "--report", str(folders["report"]), *extra])


def test_repair_runs_rules_2_to_6() -> None:
    text = "Am\tC\r\nТво§ пpoшy\r\n"

    assert repair(text) == (
        "Am      C\nТвої прошу\n",
        [("Тво§", "Твої"), ("пpoшy", "прошу")],
    )


def test_scan_proposes_names_tags_and_actions(folders: dict[str, Path]) -> None:
    rows = {row.source: row for row in scan(folders)}

    assert list(rows) == [
        "card.htm",
        "empty.txt",
        "Nb[bq dtxth.txt",
        "Other.docx",
        "Songs.doc #1",
        "Songs.doc #2",
        "Sunrise.txt",
        "Ранок (2).txt",
        "Текстовый документ.txt",
        "Тестовий гурт - Ранок.txt",
    ]
    assert rows["Тестовий гурт - Ранок.txt"] == Row(
        "Тестовий гурт - Ранок.txt",
        "Тестовий гурт",
        "Ранок",
        "russian, old",
        "keep",
        "first line: Ранок",
    )
    assert rows["Ранок (2).txt"].action == "duplicate"
    assert rows["Ранок (2).txt"].notes == "same text as Тестовий гурт - Ранок.txt"
    assert rows["Sunrise.txt"] == Row(
        "Sunrise.txt",
        title="Sunrise",
        tags="english, christmas, new",
        notes="first line: Jingle bells on the empty road; christmas: check",
    )
    assert rows["Nb[bq dtxth.txt"].title == "Тихий вечер"
    assert rows["Текстовый документ.txt"].title == "Їде вітер"
    assert rows["Текстовый документ.txt"].notes == "first line: Am  C"
    assert (rows["Songs.doc #2"].title, rows["Songs.doc #2"].tags) == (
        "Ніч",
        "ukrainian, old",
    )
    assert (rows["empty.txt"].action, rows["empty.txt"].notes) == (
        "skip",
        "empty file: add this song again",
    )
    assert rows["card.htm"].notes == "not a song"
    assert rows["Other.docx"].notes.startswith("export it with Word into ")


def test_scan_writes_a_csv_for_excel(folders: dict[str, Path]) -> None:
    scan(folders)

    data = folders["map"].read_bytes()
    assert data.startswith("\ufeffsource,artist,title,tags,action,notes\r\n".encode())


def test_read_map_takes_either_separator_and_checks_columns(tmp_path: Path) -> None:
    path = tmp_path / "map.csv"
    path.write_text("source;artist;title;tags;action;notes\na.txt;;A;;keep;\n", "utf-8")
    assert read_map(path) == [Row("a.txt", title="A")]

    text = "source,artist,title,tags,action,notes\na.txt,,A,,keep,\n,,,,,\n\n"
    path.write_text(text, "utf-8")
    assert read_map(path) == [Row("a.txt", title="A")]

    breaks = Row("a.txt", title="A", notes=f"a{chr(12)}b{chr(0x2028)}c")
    write_map([breaks], path)
    assert read_map(path) == [breaks]

    path.write_text("name,title\na.txt,A\n", "utf-8")
    with pytest.raises(ValueError, match="columns must be source, artist"):
        read_map(path)

    path.write_text("source,artist,title,tags,action,notes\na.txt,,A\n", "utf-8")
    with pytest.raises(ValueError, match="line 2 has 3 columns"):
        read_map(path)


def test_apply_writes_clean_songs_and_a_report(folders: dict[str, Path]) -> None:
    rows = scan(folders)
    for row in rows:
        if row.source == "Songs.doc #1":
            row.artist, row.title = "Тестовий гурт", "Ранок"
        if row.source == "Тестовий гурт - Ранок.txt":
            row.tags = "russian\n old , ,"
    write_map(rows, folders["map"])
    before = snapshot(folders["src"])

    assert apply(folders) == 0

    out = folders["out"]
    assert {path.name for path in out.iterdir()} == {
        "Sunrise.txt",
        "Ніч.txt",
        "Тестовий гурт - Ранок (2).txt",
        "Тестовий гурт - Ранок.txt",
        "Тихий вечер.txt",
        "Їде вітер.txt",
    }
    song = (out / "Тестовий гурт - Ранок (2).txt").read_bytes().decode()
    assert song == "Tags: russian, old\nРанок\n\nAm      C\nпрошу тебя, мы\n"
    report = folders["report"].read_text(encoding="utf-8")
    assert "### Тестовий гурт - Ранок.txt\n\n- From `Songs.doc #1`, Word\n" in report
    assert (
        "### Тестовий гурт - Ранок (2).txt\n\n"
        "- From `Тестовий гурт - Ранок.txt`, cp1251\n"
        "- Tags: russian, old\n"
        "- same name as Songs.doc #1: check both\n"
        "- `пpoшy` → `прошу` (Cyrillic)\n"
    ) in report
    assert (
        "- `Ранок (2).txt`: duplicate: same text as Тестовий гурт - Ранок.txt\n"
        in report
    )
    assert snapshot(folders["src"]) == before


def test_apply_skips_a_song_with_the_same_name_and_text(
    folders: dict[str, Path],
) -> None:
    rows = scan(folders)
    for row in rows:
        if row.source == "Ранок (2).txt":
            row.artist, row.title, row.action = "Тестовий гурт", "Ранок", "keep"
    write_map(rows, folders["map"])

    assert apply(folders) == 0

    report = folders["report"].read_text(encoding="utf-8")
    assert "- `Тестовий гурт - Ранок.txt`: same text as Ранок (2).txt\n" in report
    assert not (folders["out"] / "Тестовий гурт - Ранок (2).txt").exists()


def test_apply_refuses_a_folder_that_is_not_empty(
    folders: dict[str, Path], capsys: pytest.CaptureFixture[str]
) -> None:
    scan(folders)
    folders["out"].mkdir()
    (folders["out"] / ".git").mkdir()
    (folders["out"] / "old.txt").write_text("old", encoding="utf-8")

    assert apply(folders) == 1
    assert "is not empty" in capsys.readouterr().err

    assert apply(folders, "--force") == 0
    assert not (folders["out"] / "old.txt").exists()
    assert (folders["out"] / ".git").is_dir()


def test_apply_never_writes_into_the_song_or_word_folder(
    folders: dict[str, Path], capsys: pytest.CaptureFixture[str]
) -> None:
    scan(folders)
    src, word = folders["src"], folders["word"]
    before = snapshot(src), snapshot(word)

    for out in (src, src / "clean", src.parent, word):
        folders["out"] = out
        assert apply(folders, "--force") == 1
        assert "must be separate from" in capsys.readouterr().err

    assert (snapshot(src), snapshot(word)) == before
    assert not (src / "clean").exists()


def test_apply_checks_every_row_before_writing(
    folders: dict[str, Path], capsys: pytest.CaptureFixture[str]
) -> None:
    rows = scan(folders)
    folders["out"].mkdir()
    (folders["out"] / "old.txt").write_text("old", encoding="utf-8")

    def error(*changed: Row) -> str:
        names = {row.source for row in changed}
        kept = [row for row in rows if row.source not in names]
        write_map([*kept, *changed], folders["map"])
        assert apply(folders, "--force") == 1
        return capsys.readouterr().err

    sunrise = Row("Sunrise.txt", title="Sunrise")
    assert "Sunrise.txt: title is empty" in error(Row("Sunrise.txt"))
    assert "Sunrise.txt: the file name is empty" in error(
        Row("Sunrise.txt", title="???")
    )
    assert "Sunrise.txt: the file name is longer than 200 characters" in error(
        Row("Sunrise.txt", title="B" * 197)
    )
    assert "Sunrise.txt: unknown action Keep" in error(
        Row("Sunrise.txt", title="Sunrise", action="Keep")
    )
    assert "Sunrise.txt: listed twice" in error(sunrise, sunrise)
    assert "card.htm: not a song" in error(Row("card.htm", title="Card"))
    assert "gone.htm: not found" in error(Row("gone.htm", action="skip"))

    write_map([row for row in rows if row.source != "Sunrise.txt"], folders["map"])
    assert apply(folders, "--force") == 1
    assert "not in the CSV: Sunrise.txt" in capsys.readouterr().err
    assert (folders["out"] / "old.txt").exists()


def test_module_runs_as_a_command(
    folders: dict[str, Path], monkeypatch: pytest.MonkeyPatch
) -> None:
    args = ["songs_prep", "scan", str(folders["src"]), "--map", str(folders["map"])]
    monkeypatch.setattr(sys, "argv", [*args, "--word", str(folders["word"])])
    monkeypatch.delitem(sys.modules, "songs_prep.__main__")

    with pytest.raises(SystemExit) as exit_info:
        runpy.run_module("songs_prep", run_name="__main__")

    assert exit_info.value.code == 0
    assert folders["map"].exists()
