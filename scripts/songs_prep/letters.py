import re

from songs_prep.chords import chords, token_chords

LATIN_LOOK_ALIKES = "ABCEHKMOPTXaceopxyi"
CYRILLIC_LOOK_ALIKES = "АВСЕНКМОРТХасеорхуі"
TO_CYRILLIC = str.maketrans(LATIN_LOOK_ALIKES, CYRILLIC_LOOK_ALIKES)
TO_LATIN = str.maketrans(CYRILLIC_LOOK_ALIKES, LATIN_LOOK_ALIKES)
LOOK_ALIKES = set(LATIN_LOOK_ALIKES + CYRILLIC_LOOK_ALIKES)
EXCEPTIONS = {"Hey", "OK"}
WORD = re.compile(r"[^\W\d_]+")
TOKEN = re.compile(r"\S+")

Changes = list[tuple[str, str]]


def _is_cyrillic(letter: str) -> bool:
    return "Ѐ" <= letter <= "ӿ"


def _script(word: str) -> str | None:
    own = [_is_cyrillic(letter) for letter in word if letter not in LOOK_ALIKES]
    if own and all(own):
        return "cyrillic"
    if own and not any(own):
        return "latin"
    return None


def _fix_chord_line(line: str) -> str | None:
    def latin(match: re.Match[str]) -> str:
        token = match.group().translate(TO_LATIN)
        return token if token_chords(token) else match.group()

    fixed = TOKEN.sub(latin, line)
    return fixed if chords(fixed) else None


def _fix_words(line: str) -> tuple[str, Changes]:
    scripts = [script for word in WORD.findall(line) if (script := _script(word))]
    cyrillic = scripts.count("cyrillic")
    latin = len(scripts) - cyrillic
    line_script = (
        "cyrillic" if cyrillic > latin else "latin" if latin > cyrillic else None
    )
    changes: Changes = []

    def fix(match: re.Match[str]) -> str:
        word = match.group()
        script = _script(word) or line_script
        if word in EXCEPTIONS or script is None:
            return word
        fixed = word.translate(TO_CYRILLIC if script == "cyrillic" else TO_LATIN)
        if fixed != word:
            changes.append((word, fixed))
        return fixed

    return WORD.sub(fix, line), changes


def fix_line(line: str) -> tuple[str, Changes]:
    chord_line = _fix_chord_line(line)
    if chord_line is None:
        return _fix_words(line)
    pairs = zip(line.split(), chord_line.split(), strict=True)
    return chord_line, [(old, new) for old, new in pairs if old != new]


def fix_letters(text: str) -> tuple[str, Changes]:
    lines = []
    changes: Changes = []
    for line in text.split("\n"):
        fixed, line_changes = fix_line(line)
        lines.append(fixed)
        changes += line_changes
    return "\n".join(lines), changes
