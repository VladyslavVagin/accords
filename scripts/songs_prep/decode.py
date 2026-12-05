import codecs
import re

BOMS = (
    (codecs.BOM_UTF8, "utf-8-sig", "utf-8"),
    (codecs.BOM_UTF16_LE, "utf-16", "utf-16"),
    (codecs.BOM_UTF16_BE, "utf-16", "utf-16"),
)
CYRILLIC = re.compile(r"[\u0400-\u04ff]")
GARBLED = re.compile(r"(?<![^\W\d_])[À-ÿ¨¸²³¯¿ª´¥º]{2,}(?![^\W\d_])")
KOI8U_NEXT_TO_CYRILLIC = re.compile(r"[\u0400-\u04ff][¦§¤¶]|[¦§¤¶][\u0400-\u04ff]")
KOI8U_WORD = re.compile(r"(?:[^\W\d_]|[¦§¤¶])*[¦§¤¶](?:[^\W\d_]|[¦§¤¶])*")
KOI8U_ONE_LETTER_WORD = re.compile(r"(?<![^\W\d_])[¦¤¶](?=[ \t]+[^\W\d_])")
KOI8U = str.maketrans("¦§¤¶", "іїєІ")


def decode(data: bytes) -> tuple[str, str]:
    for bom, codec, name in BOMS:
        if data.startswith(bom):
            return data.decode(codec), name
    try:
        return data.decode("utf-8"), "utf-8"
    except UnicodeDecodeError:
        return data.decode("cp1251"), "cp1251"


def fix_code_pages(text: str) -> tuple[str, list[tuple[str, str]]]:
    changes: list[tuple[str, str]] = []

    def garbled(match: re.Match[str]) -> str:
        fixed = match.group().encode("latin-1").decode("cp1251")
        changes.append((match.group(), fixed))
        return fixed

    def koi8u(match: re.Match[str]) -> str:
        fixed = match.group().translate(KOI8U)
        changes.append((match.group(), fixed))
        return fixed

    def koi8u_word(match: re.Match[str]) -> str:
        word = match.group()
        return koi8u(match) if any(letter.isalpha() for letter in word) else word

    if CYRILLIC.search(text):
        text = GARBLED.sub(garbled, text)
    if KOI8U_NEXT_TO_CYRILLIC.search(text):
        text = KOI8U_WORD.sub(koi8u_word, text)
        text = KOI8U_ONE_LETTER_WORD.sub(koi8u, text)
    return text, changes


def normalize(text: str) -> str:
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    text = "\n".join(line.expandtabs(8).rstrip() for line in lines).strip("\n")
    return text + "\n" if text else ""
