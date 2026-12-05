import re

CHORD = re.compile(
    r"([A-H])([#b]?)((?:maj|min|m|M|dim|aug|sus|add|°|ø|\+|-|[0-9]|[#b](?=[0-9])|\(|\))*)"
    r"(?:/([A-H])([#b]?))?"
)
EXTRA = re.compile(
    r"[xх×*][0-9]+|[0-9]+[xх×]|n\.?c\.?|[|:]+|/+|[-–—~]+|\.+|…|%|[0-9]+", re.IGNORECASE
)
SEPARATOR = re.compile(r"([-–—|,])")


def _core(token: str) -> str:
    core = token.lstrip("([{")
    stripped = core.rstrip(")]},.;:!?")
    post = core[len(stripped) :]
    while post.startswith(")") and stripped.count("(") > stripped.count(")"):
        stripped += ")"
        post = post[1:]
    return stripped


def token_chords(token: str) -> list[str] | None:
    core = _core(token)
    if not core or EXTRA.fullmatch(core):
        return []
    if CHORD.fullmatch(core):
        return [core]
    found = []
    for piece in filter(None, SEPARATOR.split(core)):
        if CHORD.fullmatch(piece):
            found.append(piece)
        elif not SEPARATOR.fullmatch(piece):
            return None
    return found


def _chords_of(tokens: list[str]) -> list[str]:
    found: list[str] = []
    for token in tokens:
        parts = token_chords(token)
        if parts is None:
            return []
        found += parts
    return found


def chords(line: str) -> list[str]:
    tokens = line.split()
    found = _chords_of(tokens)
    if found:
        return found
    label_end = next(
        (i for i, token in enumerate(tokens[:4]) if token.endswith(":")), None
    )
    if label_end is not None and label_end < len(tokens) - 1:
        return _chords_of(tokens[label_end + 1 :])
    return []


def is_chord_line(line: str) -> bool:
    return bool(chords(line))
