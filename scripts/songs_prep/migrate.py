import csv
from dataclasses import astuple, dataclass, fields
from datetime import datetime
from pathlib import Path

from songs_prep.decode import decode, fix_code_pages, normalize
from songs_prep.letters import fix_letters
from songs_prep.names import file_name, guess, unique
from songs_prep.report import Entry, render
from songs_prep.tags import tags
from songs_prep.word_split import split_songs

WORD = "Word"


@dataclass
class Row:
    source: str
    artist: str = ""
    title: str = ""
    tags: str = ""
    action: str = "keep"
    notes: str = ""


@dataclass
class Source:
    name: str
    text: str = ""
    encoding: str = ""
    year: int = 0
    skip: str = ""


def repair(text: str) -> tuple[str, list[tuple[str, str]]]:
    text, page_changes = fix_code_pages(text)
    text, letter_changes = fix_letters(normalize(text))
    return text, page_changes + letter_changes


def read_sources(src: Path, word: Path) -> list[Source]:
    sources = []
    for path in sorted(src.iterdir(), key=lambda path: path.name.casefold()):
        if not path.is_file():
            continue
        year = datetime.fromtimestamp(path.stat().st_mtime).year
        suffix = path.suffix.lower()
        if suffix in (".doc", ".docx"):
            export = word / f"{path.stem}.txt"
            if not export.is_file():
                sources.append(
                    Source(path.name, skip=f"export it with Word into {export}")
                )
                continue
            songs = split_songs(normalize(decode(export.read_bytes())[0]))
            for number, song in enumerate(songs, 1):
                sources.append(Source(f"{path.name} #{number}", song, WORD, year))
        elif suffix != ".txt":
            sources.append(Source(path.name, skip="not a song"))
        elif not (data := path.read_bytes()).strip():
            sources.append(Source(path.name, skip="empty file: add this song again"))
        else:
            text, encoding = decode(data)
            sources.append(Source(path.name, text, encoding, year))
    return sources


def scan(src: Path, word: Path) -> list[Row]:
    rows = []
    same_text: dict[str, list[Row]] = {}
    for source in read_sources(src, word):
        if source.skip:
            rows.append(Row(source.name, action="skip", notes=source.skip))
            continue
        text, _ = repair(source.text)
        first = next((line.strip() for line in text.split("\n") if line.strip()), "")
        artist, title = (
            ("", "") if source.encoding == WORD else guess(Path(source.name).stem)
        )
        if not title:
            artist, title = guess(first)
        song_tags = tags(text, source.year)
        notes = [f"first line: {first[:60]}"]
        if "christmas" in song_tags:
            notes.append("christmas: check")
        row = Row(
            source.name, artist, title, ", ".join(song_tags), notes="; ".join(notes)
        )
        rows.append(row)
        same_text.setdefault(text, []).append(row)
    for group in same_text.values():
        kept = max(group, key=lambda row: bool(row.artist))
        for row in group:
            if row is not kept:
                row.action, row.notes = "duplicate", f"same text as {kept.source}"
    return rows


def _check(rows: list[Row], sources: dict[str, Source], out: Path, force: bool) -> None:
    if out.exists() and any(not path.name.startswith(".") for path in out.iterdir()):
        if not force:
            raise ValueError(f"{out} is not empty: use --force to rebuild it")
        for path in out.glob("*.txt"):
            path.unlink()
    for row in rows:
        if row.action != "keep":
            continue
        source = sources.get(row.source)
        if source is None or source.skip:
            raise ValueError(f"{row.source}: not found")
        if not row.title.strip():
            raise ValueError(f"{row.source}: title is empty")


def apply(
    src: Path, word: Path, rows: list[Row], out: Path, force: bool = False
) -> str:
    sources = {source.name: source for source in read_sources(src, word)}
    _check(rows, sources, out, force)
    out.mkdir(parents=True, exist_ok=True)
    written: dict[str, tuple[str, str]] = {}
    entries = []
    for row in rows:
        if row.action != "keep":
            note = f"{row.action}: {row.notes}" if row.notes else row.action
            entries.append(Entry(row.source, note=note))
            continue
        source = sources[row.source]
        text, changes = repair(source.text)
        name = file_name(row.artist, row.title)
        note = ""
        if name.casefold() in written:
            first, first_text = written[name.casefold()]
            if first_text == text:
                entries.append(Entry(row.source, note=f"same text as {first}"))
                continue
            name, note = unique(name, set(written)), f"same name as {first}: check both"
        content = f"Tags: {row.tags}\n{text}" if row.tags.strip() else text
        (out / name).write_bytes(content.encode())
        written[name.casefold()] = (row.source, text)
        entries.append(Entry(row.source, name, source.encoding, changes, note))
    return render(entries)


def write_map(rows: list[Row], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file, delimiter=";")
        writer.writerow(field.name for field in fields(Row))
        writer.writerows(astuple(row) for row in rows)


def read_map(path: Path) -> list[Row]:
    with path.open(encoding="utf-8-sig", newline="") as file:
        return [Row(**row) for row in csv.DictReader(file, delimiter=";")]
