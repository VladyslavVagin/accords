import re
import unicodedata
from collections import Counter

from songs_prep.chords import CHORD, chords, token_chords

LATIN_LOOK_ALIKES = "ABCEHIKMOPTXaceopxyi"
CYRILLIC_LOOK_ALIKES = "АВСЕНІКМОРТХасеорхуі"
TO_CYRILLIC = str.maketrans(LATIN_LOOK_ALIKES, CYRILLIC_LOOK_ALIKES)
TO_LATIN = str.maketrans(CYRILLIC_LOOK_ALIKES, LATIN_LOOK_ALIKES)
LOOK_ALIKES = set(LATIN_LOOK_ALIKES + CYRILLIC_LOOK_ALIKES)
EXCEPTIONS = {"Hey", "OK"}
WORD = re.compile(r"[^\W\d_]+")
TOKEN = re.compile(r"\S+")
LATIN_CHORD_MARK = re.compile(r"[A-Za-z0-9#]")

Changes = list[tuple[str, str]]


def _alphabet(word: str, line_alphabet: str | None = None) -> str | None:
    names = (
        unicodedata.name(letter, "") for letter in word if letter not in LOOK_ALIKES
    )
    own = {name.partition(" ")[0] for name in names} & {"CYRILLIC", "LATIN"}
    if not own:
        return None if "I" in word else line_alphabet
    return own.pop() if len(own) == 1 else None


def _line_alphabet(line: str) -> str | None:
    counts = Counter(_alphabet(word) for word in WORD.findall(line))
    cyrillic, latin = counts["CYRILLIC"], counts["LATIN"]
    return "CYRILLIC" if cyrillic > latin else "LATIN" if latin > cyrillic else None


def _fix_words(text: str, line_alphabet: str | None) -> tuple[str, Changes]:
    changes: Changes = []

    def fix(match: re.Match[str]) -> str:
        word = match.group()
        alphabet = _alphabet(word, line_alphabet)
        if word in EXCEPTIONS or alphabet is None:
            return word
        fixed = word.translate(TO_CYRILLIC if alphabet == "CYRILLIC" else TO_LATIN)
        if fixed != word:
            changes.append((word, fixed))
        return fixed

    return WORD.sub(fix, text), changes


def _fix_chord_line(line: str) -> tuple[str, Changes] | None:
    changes: Changes = []
    has_latin_chord = False
    bare_chords = 0

    def fix(match: re.Match[str]) -> str:
        nonlocal has_latin_chord, bare_chords
        token = match.group()
        latin = token.translate(TO_LATIN)
        if not token_chords(latin):
            fixed, word_changes = _fix_words(token, None)
            changes.extend(word_changes)
            return fixed
        has_latin_chord = has_latin_chord or bool(LATIN_CHORD_MARK.search(token))
        bare_chords += bool(CHORD.fullmatch(latin))
        if latin != token:
            changes.append((token, latin))
        return latin

    fixed = TOKEN.sub(fix, line)
    sure = has_latin_chord or bare_chords >= 2
    return (fixed, changes) if sure and chords(fixed) else None


def fix_line(line: str) -> tuple[str, Changes]:
    return _fix_chord_line(line) or _fix_words(line, _line_alphabet(line))


def fix_letters(text: str) -> tuple[str, Changes]:
    lines = []
    changes: Changes = []
    for line in text.split("\n"):
        fixed, line_changes = fix_line(line)
        lines.append(fixed)
        changes += line_changes
    return "\n".join(lines), changes
