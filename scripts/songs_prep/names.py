import re
import unicodedata

from songs_prep.letters import fix_line

QWERTY = "qwertyuiop[]asdfghjkl;'zxcvbnm,.QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>"
JCUKEN = "йцукенгшщзхъфывапролджэячсмитьбюЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ"
TO_JCUKEN = str.maketrans(QWERTY, JCUKEN)
LATIN_VOWELS = set("aeiouyAEIOUY")
CYRILLIC_VOWELS = set("аеёиоуыэюяАЕЁИОУЫЭЮЯ")
JUNK = re.compile(r"\(\d+\)|текстовый документ|netflix", re.IGNORECASE)
UNSAFE = re.compile(r'[\\/:*?"<>|\x00-\x1f\x7f]')
RESERVED = {"CON", "PRN", "AUX", "NUL"} | {
    f"{device}{number}" for device in ("COM", "LPT") for number in range(1, 10)
}


def _vowel_share(text: str, vowels: set[str]) -> float:
    letters = [letter for letter in text if letter.isalpha()]
    return sum(letter in vowels for letter in letters) / len(letters)


def fix_layout(text: str) -> str | None:
    if not text.isascii() or sum(char.isalpha() for char in text) < 6:
        return None
    if _vowel_share(text, LATIN_VOWELS) >= 0.25:
        return None
    converted = text.translate(TO_JCUKEN)
    return converted if _vowel_share(converted, CYRILLIC_VOWELS) >= 0.3 else None


def guess(name: str) -> tuple[str, str]:
    text, _ = fix_line(fix_layout(name) or name)
    text = " ".join(JUNK.sub(" ", text).replace("_", " ").split()).strip(" -.,")
    artist, dash, title = text.partition(" - ")
    return (artist.strip(), title.strip()) if dash else ("", text)


def file_name(artist: str, title: str) -> str:
    stem = f"{artist} - {title}" if artist.strip() else title
    stem = UNSAFE.sub("", " ".join(stem.split()))
    stem = unicodedata.normalize("NFC", " ".join(stem.split())).rstrip(". ")
    if stem.upper() in RESERVED:
        stem += "_"
    return f"{stem}.txt"


def unique(name: str, taken: set[str]) -> str:
    stem = name.removesuffix(".txt")
    candidate, number = name, 1
    while candidate.casefold() in taken:
        number += 1
        candidate = f"{stem} ({number}).txt"
    return candidate
