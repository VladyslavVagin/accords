import re
import unicodedata

from songs_prep.chords import is_chord_line

UKRAINIAN_ONLY = set("іїєґІЇЄҐ")
RUSSIAN_ONLY = set("ыэъёЫЭЪЁ")
ROMANCE = set("áéíóúñàèìòùÁÉÍÓÚÑÀÈÌÒÙ")
CHRISTMAS = re.compile(
    r"\b(?:christmas|jingle|santa\b|рождеств|різдв|нов\w*\s+(?:год|рок|рік)"
    r"|[её]л[ко]|ялин|коляд|щедрик|щедрівк)",
    re.IGNORECASE,
)
NEW_FROM = 2021


def tags(text: str, year: int) -> list[str]:
    lyrics = "\n".join(line for line in text.split("\n") if not is_chord_line(line))
    letters = [char for char in lyrics if char.isalpha()]
    alphabets = [unicodedata.name(letter).partition(" ")[0] for letter in letters]
    share = len(letters) / 4
    found = []
    if letters and alphabets.count("CYRILLIC") >= share:
        ukrainian = sum(letter in UKRAINIAN_ONLY for letter in letters)
        russian = sum(letter in RUSSIAN_ONLY for letter in letters)
        if ukrainian > russian:
            found.append("ukrainian")
        elif russian:
            found.append("russian")
    latin = alphabets.count("LATIN")
    romance = sum(letter in ROMANCE for letter in letters)
    if letters and latin >= share and romance < latin / 200:
        found.append("english")
    if CHRISTMAS.search(lyrics):
        found.append("christmas")
    found.append("new" if year >= NEW_FROM else "old")
    return found
