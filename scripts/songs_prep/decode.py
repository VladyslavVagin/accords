import codecs
import re

BOMS = (
    (codecs.BOM_UTF8, "utf-8-sig"),
    (codecs.BOM_UTF16_LE, "utf-16"),
    (codecs.BOM_UTF16_BE, "utf-16"),
)
CYRILLIC = re.compile(r"[\u0400-\u04ff]")
GARBLED = re.compile(r"(?<![^\W\d_])[À-ÿ¨¸²³¯¿ª´¥º]{2,}(?![^\W\d_])")
KOI8U_NEXT_TO_CYRILLIC = re.compile(r"[\u0400-\u04ff][¦§¤¶]|[¦§¤¶][\u0400-\u04ff]")
KOI8U_IN_WORD = re.compile(r"(?<=[^\W\d_])[¦§¤¶]|[¦§¤¶](?=[^\W\d_])")
KOI8U = str.maketrans("¦§¤¶", "іїєІ")


def decode(data: bytes) -> str:
    for bom, encoding in BOMS:
        if data.startswith(bom):
            return data.decode(encoding)
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1251")


def fix_code_pages(text: str) -> str:
    if CYRILLIC.search(text):
        text = GARBLED.sub(lambda m: m.group().encode("latin-1").decode("cp1251"), text)
    if KOI8U_NEXT_TO_CYRILLIC.search(text):
        text = KOI8U_IN_WORD.sub(lambda m: m.group().translate(KOI8U), text)
    return text


def normalize(text: str) -> str:
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    text = "\n".join(line.expandtabs(8).rstrip() for line in lines).strip("\n")
    return text + "\n" if text else ""


def read_text(data: bytes) -> str:
    return normalize(fix_code_pages(decode(data)))
