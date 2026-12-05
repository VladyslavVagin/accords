# Accords: repairing and renaming the song files (one time)

Before the songs go into the private repo `accords-songs`, a Python script repairs the text,
gives every file a clean `Artist - Title.txt` name and adds tags.
The original folder is **only read, never changed**.

---

## 1. What is in the folder now (checked)

The folder `accords/` has **381 files**: 377 `.txt`, 1 `.doc`, 1 `.docx`, 1 `.htm`, 1 `.gif` (1.8 MB).

| Finding                                                                                                                    | Files            | Can it be repaired?                                                            |
| -------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------ |
| Old Windows encoding **Windows-1251**: shows as unreadable symbols on iPhone, Mac and in VS Code                           | **320**          | **Yes, 100 %**: the bytes are intact, only the encoding is old                 |
| Already UTF-8 (fine), incl. 2 with Spanish / Italian accents                                                               | 55               | Nothing to repair                                                              |
| **Latin letters hidden inside Russian/Ukrainian words** (`пpoшy`, `Hа`, `своi`): look the same but search cannot find them | 41               | Yes                                                                            |
| ↳ and the reverse: **Cyrillic letters inside chords** (`Еm`, `Вb`, `Аm`): the app could not recognise them as chords       | (part of the 41) | Yes                                                                            |
| Ukrainian letters stored in an old KOI8-U position: `Oч¦ ц¦`, `твo§`, `нaгaдy¤` (`Ми будемо разом.txt`)                    | 1                | Yes: `¦→і`, `§→ї`, `¤→є`, `¶→І`                                                |
| A word garbled by a wrong code page: `Ñìàéë` (`Смайл-Сети.txt`)                                                            | 1                | Yes → `Смайл`                                                                  |
| Tabs used for spacing (chords move when tab width differs)                                                                 | 40               | Yes: tabs → spaces (8 columns, like Notepad)                                   |
| Windows line endings, trailing spaces                                                                                      | most             | Yes: LF, trimmed                                                               |
| **Empty files (0 bytes)**: `ni4ego-ne-govori-rock-ostrova.txt`, `splin-novie-lyidi.txt`                                    | 2                | **No**: there is nothing inside to recover. These 2 songs must be added again. |
| `Songs.doc` (Word 97, 2001) with **12 songs** inside                                                                       | 1                | Yes: exported with Word, split into 12 files                                   |
| `ДЗЫН ДЗЫ.docx` with _9-й вал_ and 5 more songs (also has Latin letters inside words)                                      | 1                | Yes: exported with Word, split into 6 files (one break added by hand)          |
| `url.htm` (a Google redirect to a greeting-card site), greeting-card `.gif`                                                | 2                | Not songs → skipped                                                            |

File dates: 2001–2018 → 339 files, 2021–2026 → 38 files (used for `old` / `new`).

**Answer to "can the broken text be recovered?": yes, for everything except the 2 empty files.**

---

## 2. Repairs, in order

| #   | Repair                                                                                                                                                                   | Example                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| 1   | Detect encoding: BOM (UTF-8 / UTF-16) → valid UTF-8 → otherwise Windows-1251                                                                                             | bytes `CA E0 EF EE` → `Капо`                                      |
| 2   | Fix words garbled by a wrong code page (runs of `À–ÿ ¨ ¸ ² ³ ¯ ¿ ª º ´ ¥` in a Cyrillic song)                                                                            | `Ñìàéë` → `Смайл`                                                 |
| 3   | Fix KOI8-U Ukrainian letters, in words and alone (`¦ ¤ §§` → `і є її`), but not a sign before a number (`§ 5`, `¶ 2`); only in files where one touches a Cyrillic letter | `Твo§ oч¦ ¦ ти` → `Твої очі і ти`                                 |
| 4   | Tabs → spaces, trailing spaces removed, LF line endings, no BOM                                                                                                          |                                                                   |
| 5   | **Chord lines**: look-alike Cyrillic letters in chords → Latin                                                                                                           | `Еm  Вb  Аm` → `Em  Bb  Am`                                       |
| 6   | **Lyric lines**: look-alike letters switched to the word's real alphabet                                                                                                 | `пpoшy тeбя` → `прошу тебя`, `Приспiв` → `Приспів`, `sоs` → `sos` |
| 7   | Add the tags line at the top                                                                                                                                             | `Tags: russian, old`                                              |

**How rule 6 decides** (per word that mixes alphabets):

- Letters that exist only in Cyrillic (`б д ж л п ш ы я …`) or only in Latin (`b d f g m s …`) show the word's real alphabet.
- Look-alike letters are switched to it: `A/А B/В C/С E/Е H/Н I/І K/К M/М O/О P/Р T/Т X/Х a/а c/с e/е o/о p/р x/х y/у i/і`.
- A word made only of look-alikes (`He`, `Ha`, `a`) follows the rest of the line when its other words use one
  alphabet (`He cтpaшeн` → `Не страшен`). On a line with both alphabets (`I love you, я люблю тебя`) it stays.
- A word with letters that exist only in Cyrillic and letters that exist only in Latin (`Жdo`) is left as it is.
- Chord lines are never changed this way (they are always Latin), only their label (`Приспiв: Am` → `Приспів: Am`).
  Rule 5 needs a chord with a Latin letter, digit or `#`, or two chords standing alone (`А  Е`),
  so `А-А-А!` and `В, С` stay lyrics.
- Small exception list: `Hey`, `OK`.
- Every changed word is listed in the report, so mistakes are easy to see.

---

## 3. Names

- Format: **`Artist - Title.txt`**, written in the **song's own language**:
  Russian/Ukrainian songs in Cyrillic, English songs in English.

  | Now                                                             | New                                              |
  | --------------------------------------------------------------- | ------------------------------------------------ |
  | `Agata Kristi - Kak na voyne.txt`                               | `Агата Кристи - Как на войне.txt`                |
  | `9 вал любэ.txt`                                                | `Любэ - 9-й вал.txt`                             |
  | `Let it be - beatles.txt`                                       | `The Beatles - Let It Be.txt`                    |
  | `А на том берегу - Малинин.txt` (title first)                   | `Малинин - А на том берегу.txt` (artist first)   |
  | `Ghjuekrf gj Jltcct.txt` (typed with the wrong keyboard layout) | `Прогулка по Одессе.txt` (artist added if known) |
  | `Cнежинка.txt` (Latin `C`)                                      | `Снежинка.txt`                                   |

- Junk removed: `(3)`, `Текстовый документ`, `-netflix`.
- Wrong keyboard layout: an all-Latin name of 6+ letters with under 25 % vowels that has 30 % or more
  after switching to the Russian layout (`Ghjuekrf gj Jltcct`; English names stay).
- If the artist is unknown: `Title.txt` (the app shows the song without an artist).
- Names follow the same Windows-safe rules as the app ([ARCHITECTURE.md §5](ARCHITECTURE.md#5-server-api)):
  `\ / : * ? " < > |` and control characters removed, no trailing dot or space, no reserved names like `CON`.
- **Duplicates** (same artist and title): same text → keep one; different text → keep both as `… (2).txt`
  and list them in the report for you to choose. Already seen, for example:
  `Agata Kristi - Kak na voyne` + `Агата Кристи - Как на войне`,
  `Aleksandr Ivanov - Moskovskaya Osen6` + `Московская осень ИВАНОВ`,
  `9 вал любэ` + _9-й вал_ in `ДЗЫН ДЗЫ.docx`, `Fairytale.txt` + _Fairytale_ in `Songs.doc`.

---

## 4. Tags

| Tag         | How it is set                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ukrainian` | Lyrics use Ukrainian-only letters `і ї є ґ` more than Russian-only ones                                                                                  |
| `russian`   | Cyrillic lyrics with Russian-only letters `ы э ъ ё`                                                                                                      |
| `english`   | At least a quarter of the lyric letters are Latin, without Spanish/Italian accents (those 2 songs get no language tag)                                   |
| `christmas` | Proposed when the song has words like _Christmas, Jingle, Santa, Рождество, Різдво, Новый год, Новий рік, ёлка, ялинка, коляда, Щедрик_; checked by hand |
| `new`       | File saved on the PC **in 2021 or later** (38 files)                                                                                                     |
| `old`       | File saved **before 2021** (339 files + the songs from the Word files)                                                                                   |

Chord lines are not counted. Cyrillic tags also need a quarter of the letters, so a song in two languages
can get both language tags. Tags are written as the first line of the file
(`Tags: ukrainian, new`); the app reads them for the filters and hides the line in the song view.

---

## 5. How the script is used

```text
1. scan   →  .work/songs-map.csv   (one row per song: source, artist, title, tags, action, notes)
2. Claude fills in artist/title (song's own language) and checks christmas candidates
3. You review the CSV (VS Code or Excel; UTF-8, comma-separated) and change anything you like
4. apply  →  new folder  ../accords-songs/   +   .work/report.md   (every change, per file)
5. You check the report and a few songs, then the folder is pushed to the private repo
```

Commands (run from `scripts/`):

```text
python -m songs_prep scan  ../accords
python -m songs_prep apply ../accords --map ../.work/songs-map.csv --out ../../accords-songs
```

`action` column: `keep` (default) · `skip` (not a song) · `duplicate` (same song as another row).

- `scan` proposes artist and title from the file name (or the first text line), the tags, and `duplicate` for a
  second file with the same text. `notes` has the song's first line and `christmas: check`.
- Word songs come from `.work/word/<file>.txt` and are named `Songs.doc #3` in `source`. A new song starts
  after 3+ blank lines, or after 2 when the next line is not chords. Where a song starts with no blank line
  before it, add 3 blank lines in the exported text by hand.
- `apply` reads `,` or `;` (Excel saves with the separator of the PC's region). Excel can turn values like `1-2`
  into dates, so check such titles or edit the file in VS Code.
- `apply` checks every row first: the action is one of the three above, every file is in the CSV exactly once
  and still exists, and the new name is not empty and at most 200 characters. Empty rows are ignored.
- `apply` follows the CSV order: when a name is already used, the same text is skipped and a different text
  is written as `… (2).txt`; both cases are in the report, with each song's `Tags:` line and changed words.

**Safety**

- The original folder `accords/` and the Word exports in `.work/word/` are only read; `--out` must be separate
  from both (not one of them, inside them or around them).
- `apply` refuses to write into a folder that is not empty; `--force` deletes its `.txt` files first
  (hidden entries like `.git` are kept).
- It can be re-run as often as needed after editing the CSV.
- `accords/` and `.work/` are in `.gitignore`: song files and names never go into the public app repo.

---

## 6. Code and checks

```text
scripts/
├── pyproject.toml           Python 3.13; settings for ruff, mypy, pytest; no runtime dependencies
├── requirements-dev.txt     ruff, mypy, pytest, pytest-cov
├── songs_prep/
│   ├── __main__.py          command line: scan / apply
│   ├── migrate.py           read the folder, scan → CSV, apply → songs + report (rules 1–7)
│   ├── decode.py            bytes → text, code-page repairs (rules 1–3)
│   ├── letters.py           look-alike letters (rules 5–6)
│   ├── chords.py            chord-line detection, same rules as src/domain/chords.ts
│   ├── names.py             Artist - Title, safe names, duplicates
│   ├── tags.py              language, christmas, old/new
│   ├── word_split.py        split the exported Word text into songs
│   └── report.py            report.md
└── tests/                   pytest: one test file per module
```

- Word files are exported once to UTF-8 text with Microsoft Word (installed on this PC) into `.work/word/`:
  open each file through Word automation and write `Document.Content.Text` as UTF-8
  (Word's own "save as text" waits on a hidden dialog when automated).
- Tests build broken files from normal strings (`"Прошу".encode("cp1251")`, KOI8-U letters, mixed alphabets),
  so **no real song is ever stored in the repo**.
- Chord-line test cases come from `tests/fixtures/chord-lines.json`, shared with the TypeScript tests.
- Checked in CI (jobs `lint` and `unit`): `ruff check`, `ruff format --check`, `mypy --strict`, `pytest` (coverage ≥ 90 %).
- After the migration the script and its checks can be removed to keep the repo small,
  unless more old files are expected (decided in the migration issue).
