import csv
import io
from dataclasses import astuple, dataclass, fields
from datetime import datetime
from pathlib import Path

from songs_prep.chords import is_chord_line
from songs_prep.decode import decode, fix_code_pages, normalize
from songs_prep.letters import fix_letters
from songs_prep.names import file_name, guess, unique
from songs_prep.report import Entry, render
from songs_prep.tags import tags
from songs_prep.word_split import split_songs

WORD = "Word"
ACTIONS = ("keep", "skip", "duplicate")
MAX_NAME = 200


@dataclass
class Row:
    source: str
    artist: str = ""
    title: str = ""
    tags: str = ""
    action: str = "keep"
    notes: str = ""


COLUMNS = [field.name for field in fields(Row)]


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


def _is_title(line: str) -> bool:
    if sum(char.isalpha() for char in line) < 2 or "|" in line:
        return False
    return not is_chord_line(line) and not line.endswith(":")


def scan(src: Path, word: Path) -> list[Row]:
    rows = []
    same_text: dict[str, list[Row]] = {}
    for source in read_sources(src, word):
        if source.skip:
            rows.append(Row(source.name, action="skip", notes=source.skip))
            continue
        text, _ = repair(source.text)
        lines = [line.strip() for line in text.split("\n") if line.strip()]
        first = lines[0] if lines else ""
        artist, title = (
            ("", "") if source.encoding == WORD else guess(Path(source.name).stem)
        )
        if not title:
            artist, title = guess(next(filter(_is_title, lines), first))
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


def _check_row(row: Row, sources: dict[str, Source]) -> None:
    if row.action not in ACTIONS:
        raise ValueError(f"{row.source}: unknown action {row.action}")
    source = sources.get(row.source)
    if source is None:
        raise ValueError(f"{row.source}: not found")
    if row.action != "keep":
        return
    if source.skip:
        raise ValueError(f"{row.source}: {source.skip}")
    if not row.title.strip():
        raise ValueError(f"{row.source}: title is empty")
    name = file_name(row.artist, row.title)
    if name == ".txt":
        raise ValueError(f"{row.source}: the file name is empty")
    if len(name) > MAX_NAME:
        raise ValueError(
            f"{row.source}: the file name is longer than {MAX_NAME} characters"
        )


def _prepare(
    folders: tuple[Path, ...],
    rows: list[Row],
    sources: dict[str, Source],
    out: Path,
    force: bool,
) -> None:
    out_folder = out.resolve()
    for folder in (path.resolve() for path in folders):
        if out_folder.is_relative_to(folder) or folder.is_relative_to(out_folder):
            raise ValueError(f"{out} must be separate from {folder}")
    listed: set[str] = set()
    for row in rows:
        if row.source in listed:
            raise ValueError(f"{row.source}: listed twice")
        listed.add(row.source)
        _check_row(row, sources)
    missing = [name for name in sources if name not in listed]
    if missing:
        raise ValueError(f"not in the CSV: {', '.join(missing)}")
    if out.exists() and any(not path.name.startswith(".") for path in out.iterdir()):
        if not force:
            raise ValueError(f"{out} is not empty: use --force to rebuild it")
        for path in out.glob("*.txt"):
            path.unlink()


def apply(
    src: Path, word: Path, rows: list[Row], out: Path, force: bool = False
) -> str:
    sources = {source.name: source for source in read_sources(src, word)}
    _prepare((src, word), rows, sources, out, force)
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
        song_tags = ", ".join(row.tags.replace(",", " ").split())
        content = f"Tags: {song_tags}\n{text}" if song_tags else text
        (out / name).write_bytes(content.encode())
        written[name.casefold()] = (row.source, text)
        entries.append(
            Entry(row.source, name, source.encoding, changes, note, song_tags)
        )
    return render(entries)


def write_map(rows: list[Row], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(COLUMNS)
        writer.writerows(astuple(row) for row in rows)


def read_map(path: Path) -> list[Row]:
    text = path.read_text(encoding="utf-8-sig", newline="")
    header = text.partition("\n")[0]
    delimiter = ";" if header.count(";") > header.count(",") else ","
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
    if next(reader, []) != COLUMNS:
        raise ValueError(f"{path}: the columns must be {', '.join(COLUMNS)}")
    rows = []
    for values in reader:
        if not any(values):
            continue
        if len(values) != len(COLUMNS):
            count = len(values)
            raise ValueError(f"{path}: line {reader.line_num} has {count} columns")
        rows.append(Row(*values))
    return rows
