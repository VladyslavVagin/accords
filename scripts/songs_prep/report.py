import unicodedata
from dataclasses import dataclass, field


@dataclass
class Entry:
    source: str
    target: str = ""
    encoding: str = ""
    changes: list[tuple[str, str]] = field(default_factory=list)
    note: str = ""
    tags: str = ""


def _alphabet(word: str) -> str:
    cyrillic = any(unicodedata.name(char, "").startswith("CYRILLIC") for char in word)
    return "Cyrillic" if cyrillic else "Latin"


def render(entries: list[Entry]) -> str:
    written = [entry for entry in entries if entry.target]
    skipped = [entry for entry in entries if not entry.target]
    lines = ["# Song migration report", ""]
    lines.append(f"{len(written)} written, {len(skipped)} skipped.")
    if written:
        lines += ["", "## Written"]
    for entry in written:
        lines += [
            "",
            f"### {entry.target}",
            "",
            f"- From `{entry.source}`, {entry.encoding}",
        ]
        if entry.tags:
            lines.append(f"- Tags: {entry.tags}")
        if entry.note:
            lines.append(f"- {entry.note}")
        lines += [
            f"- `{old}` → `{new}` ({_alphabet(new)})" for old, new in entry.changes
        ]
    if skipped:
        lines += ["", "## Skipped", ""]
    lines += [f"- `{entry.source}`: {entry.note}" for entry in skipped]
    return "\n".join(lines) + "\n"
