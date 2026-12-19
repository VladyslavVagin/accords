# Accords: plan

A free app for the **iPhone and the desktop** to **view, search, create and edit my guitar songs** (lyrics with chords above).
Each song is a `.txt` file.

| Document                                 | What is in it                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| **PLAN.md** (this file)                  | What the app does, decisions, tools, steps, setup, costs                           |
| [ARCHITECTURE.md](ARCHITECTURE.md)       | How it is built: layers, data model, API, sync, offline, security, decisions       |
| [QUALITY.md](QUALITY.md)                 | Unit / integration / e2e tests, linters (incl. Ruff), editor rules, CI/CD pipeline |
| [SONGS-MIGRATION.md](SONGS-MIGRATION.md) | Repairing broken encodings, renaming and tagging the existing song files           |

**Decisions made**

| Question             | Decision                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------- |
| Devices              | **iPhone** (home-screen app from Safari) **and desktop** (any modern browser; installable from Chrome/Edge) |
| App technology       | **Next.js** (React + TypeScript), installable PWA                                                           |
| Hosting              | **Vercel, free Hobby plan**                                                                                 |
| Where the songs live | **Private GitHub repo `accords-songs`**, one `.txt` per song, named `Artist - Title.txt`                    |
| App code             | **Public GitHub repo `accords`** (no secrets in it): free unlimited CI, branch rules, security scans        |
| Login                | **One password**, the phone stays logged in                                                                 |
| Song format          | Chords on the line **above** the lyrics                                                                     |
| Search               | **Instant, on the phone**, works offline, plus **filters**                                                  |
| Creating songs       | **In the app**: type or paste lyrics, tap a letter to put a chord above it                                  |
| Tags                 | `english`, `russian`, `ukrainian`, `christmas`, `old`, `new`                                                |
| Quality              | **Unit + e2e tests, linters (ESLint, Prettier, Ruff, mypy), EditorConfig, all in GitHub Actions CI**        |
| Price                | **0**                                                                                                       |

---

## 1. What the app must do

| Need                                                                                   | Must have | Later (nice to have)                             |
| -------------------------------------------------------------------------------------- | --------- | ------------------------------------------------ |
| **Fast search** while typing: title, artist, lyrics; works offline                     | ✅        | Typing in Latin finds Cyrillic (`kino` → `Кино`) |
| **Filters**: favorites, recently opened, artist, key, tags, not uploaded               | ✅        | "Only songs with chords I can play"              |
| Open a song: chords highlighted above the lyrics, easy to read on a small screen       | ✅        | Tap a chord → finger diagram                     |
| Change the key (transpose up / down), saved into the song for every device             | ✅        | Show the capo position                           |
| Set the capo with one tap on the info line                                             | ✅        |                                                  |
| Bigger or smaller text (buttons and pinch)                                             | ✅        |                                                  |
| Auto-scroll while playing, screen stays on                                             | ✅        |                                                  |
| **Create a new song in the app**: type or paste lyrics, add chords by tapping a letter | ✅        |                                                  |
| Import a `.txt` file from the phone, duplicate a song                                  | ✅        |                                                  |
| Edit the text and chords on the phone and save                                         | ✅        | Rename a song                                    |
| Delete a song                                                                          | ✅        |                                                  |
| Works without internet (open, search, edit; uploads later)                             | ✅        |                                                  |
| **Works well on desktop**: list and song side by side, keyboard shortcuts, mouse       | ✅        |                                                  |
| Edit the same files from the PC                                                        | ✅        |                                                  |
| Only I can open and edit it (password)                                                 | ✅        |                                                  |
| Set lists for a concert                                                                |           | ✅                                               |
| **Costs nothing**                                                                      | ✅        |                                                  |

---

## 2. Tools

### 2.1 The app

| Tool                                                           | What for                                                                |
| -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Next.js** (App Router) + **React** + **TypeScript** (strict) | Screens on the phone and the small server API on Vercel, in one project |
| **Plain CSS** (CSS Modules)                                    | Look of the app: a warm songbook, light (cream paper) and dark (gold)   |
| **MiniSearch**                                                 | Instant search on the phone (unfinished words, small typos)             |
| **zod**                                                        | Checks every request the server receives                                |
| **idb** (tiny IndexedDB helper)                                | Songs and unsent edits stored on the phone                              |
| A small hand-written **service worker**                        | App opens without internet                                              |
| **GitHub REST API**                                            | Where songs are read from and saved to (called only by the server)      |

### 2.2 Online services (all free)

| Service                              | What for                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| **Vercel Hobby**                     | Hosting with HTTPS, preview address for every branch, production from `main` |
| **GitHub `accords`** (public)        | App code, GitHub Actions CI, Dependabot, CodeQL                              |
| **GitHub `accords-songs`** (private) | The songs, with the history of every change                                  |
| **GitHub fine-grained token**        | Lets the server read and write **only** `accords-songs`                      |

### 2.3 Quality and development (details in [QUALITY.md](QUALITY.md))

| Tool                                                                                    | What for                                                                                             |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Vitest** (+ Testing Library, MSW, fake-indexeddb)                                     | Unit, integration and component tests                                                                |
| **Playwright** (WebKit = iPhone engine, Chromium) + **axe**                             | End-to-end tests on iPhone and desktop screen sizes, accessibility checks                            |
| **Fake GitHub server**                                                                  | Tests save and delete songs without touching the real repo                                           |
| **Make** (`make test`, `make e2e`, `make arch`, `make check`…)                          | One short command per task, same on the PC and in CI                                                 |
| **dependency-cruiser**                                                                  | Architecture import rules: layers, no circular imports, server code never in the phone app           |
| **ESLint**, **Prettier**, **TypeScript**                                                | Lint, formatting, types                                                                              |
| **Ruff**, **mypy**, **pytest**                                                          | Lint/format, types and tests for the Python repair script                                            |
| **EditorConfig** (+ checker), `.vscode` settings                                        | Same formatting in every editor: UTF-8, LF, indentation                                              |
| **markdownlint**, **actionlint**, **gitleaks**, `npm audit`, **CodeQL**, **Dependabot** | Docs, CI files, secrets, vulnerable packages, code security, updates                                 |
| **husky + lint-staged**                                                                 | Quick checks before each commit and push                                                             |
| **GitHub Actions**                                                                      | Runs all of the above on every push and pull request                                                 |
| **GitHub Issues** + milestones                                                          | One issue per piece of work; each pull request closes its issue                                      |
| **Superpowers** (Claude Code plugin)                                                    | Development discipline: planning, test-first, debugging, code review before every push, verification |
| **Python 3.13** (standard library only)                                                 | One-time repair and renaming of the song files                                                       |
| **Microsoft Word** (on this PC)                                                         | One-time export of `Songs.doc` / `.docx` to text                                                     |

### 2.4 Not used

| Not used                          | Why                                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| Notion as storage                 | Chord columns break, only 7 days of history on the free plan, no API access from the browser |
| A database or search server       | GitHub stores the files and history; search runs on the phone                                |
| Login libraries (Auth.js, Clerk…) | One password and a signed cookie are enough for one person                                   |
| UI kits, Tailwind                 | A handful of screens; plain CSS has nothing to update                                        |
| App Store, Xcode                  | Cost money; a PWA installs from Safari for free                                              |

---

## 3. Where the songs live

A **private GitHub repo `accords-songs`**: plain `.txt` keeps chord columns exact, every save is a commit (full history,
nothing is ever lost), and the PC can edit the same files with VS Code or git.
It is separate from the app repo because every save from the phone is a commit, and in the app repo each commit would start a deploy.
Comparison with Notion, Google Drive etc.: [ARCHITECTURE.md § 12](ARCHITECTURE.md#12-decisions-short-records).

---

## 4. Your song files (checked)

381 files in `accords/`. Full details and repair rules: [SONGS-MIGRATION.md](SONGS-MIGRATION.md).

- **320 files are in the old Windows-1251 encoding**: this is the "broken text". **Fully recoverable.**
- 41 files have Latin letters hidden inside Russian/Ukrainian words or Cyrillic letters inside chords: **repairable**.
- 1 file with old KOI8-U Ukrainian letters, 1 file with a garbled word: **repairable**.
- `Songs.doc` has 12 songs, `ДЗЫН ДЗЫ.docx` 1 song: **exported and split into separate files**.
- **2 files are empty (0 bytes)**: `ni4ego-ne-govori-rock-ostrova.txt`, `splin-novie-lyidi.txt`. **Nothing to recover**: please add these 2 songs again.
- `url.htm` and the greeting-card `.gif` are not songs: skipped.
- The script renames to `Artist - Title.txt` in the song's own language, finds duplicates, and adds tags
  (language from the lyrics, `christmas` from keywords, `old`/`new` from the file date: 2021 or later = `new`).

`accords/` is now in `.gitignore`, so the song files can never be committed to the public app repo by mistake.

---

## 5. Search and filters

**Fast search**

- Runs on the phone over the songs already saved there: results change **with every letter**, works offline (≤ 50 ms for 1,000 songs).
- Searches title, artist, tags and lyrics (chord lines skipped, so `Am` does not match every song).
- Words in any order, unfinished words (`sweet gra`), small typos (`amazng`), ignores capitals and accents (`ё` = `е`).
- Ranked: title first, then artist, then lyrics; matched words highlighted; for lyrics matches the line is shown.

**Filters** (chips under the search box; combine with each other and with search)

| Filter                                                                          | Data from                                     |
| ------------------------------------------------------------------------------- | --------------------------------------------- |
| ★ Favorites                                                                     | Star button on a song (this phone)            |
| Recently opened                                                                 | This phone                                    |
| Artist                                                                          | File name or folder                           |
| Key                                                                             | `Key:` line, or the first chord of the song   |
| Tags (`english`, `russian`, `ukrainian`, `christmas`, `old`, `new`, + your own) | `Tags:` line in the file; editable in the app |
| Not uploaded / conflicts                                                        | Sync state                                    |

Sort: A–Z by title, by artist, recently opened. Counter `12 of 128 songs`, **Clear filters**. Last filters remembered.

---

## 6. Creating songs in the app

1. **+** → title and artist (→ `Artist - Title.txt`), optional key and tags.
   The tag `new` is filled in already; the language tag is added from the lyrics on save. Both can be changed.
2. Type or **paste** the lyrics.
3. Add chords:
   - **Chord mode**: tap a letter → chord picker → the chord appears exactly above that letter (the app writes the spaces).
     Tap a chord to change, move or delete it; the picker also puts a section title above the line tapped.
   - **Text mode**: edit the raw text in a fixed-width font, like on the PC.
4. Buttons for section titles (Verse, Chorus, Bridge, Intro / Куплет, Приспів…).
5. **Save** → on the phone at once, then uploaded to GitHub.

Chord picker: root (`C C# D Eb E F F# G Ab A Bb B/H`), type (`m 7 m7 maj7 sus2 sus4 dim aug 6 9 add9`),
bass (`/E /F# …`), and the chords already used in this song for one-tap repeats.
Also: **Import** a `.txt` from the iPhone Files app (its name gives the artist and title, and an old Windows-1251 file
reads correctly), **Duplicate** a song (the form filled in, the title with `(2)`). A name already taken is refused,
so no song is ever replaced by a new one.

---

## 7. Screens

1. **Login**: one password field.
2. **Library**: search box (× clears it), filter chips, sort, counter, song list, sync status, **+** (New song / Import).
3. **Song**: title, artist, info line (key, capo or "No capo", tags; a tap opens the frets No capo, 1 … 9, and one tap
   saves the capo into the song), `✎ Edit`, ★. Bottom toolbar: `Key − / +` · `A− / A+` · `▶ auto-scroll`.
   `Key − / +` moves the chords at once; a second after the last press they are saved into the song, so every device
   plays it in that key. Menu `⋮`: Fit to width, Edit tags, Duplicate, Delete. Conflict banner when needed.
4. **Edit / New song**: Chord mode ↔ Text mode, chord picker, section buttons, Cancel / Save. Leaving with changes not
   saved asks first: Cancel, Back, another song, and on a desktop closing or reloading the page. iOS asks nothing before
   it closes an app, so the text typed is kept there as a draft until saved or left.
5. **Settings** (from the library): theme (like the device / light / dark), the text size songs open with, "Download
   all songs again" (changes not sent yet go first and are kept), "Log out" (asks first; removes the songs, favorites and settings
   from this device).

The open screen is part of the address (e.g. `/#/song/…`), so Back, Refresh and bookmarks keep the song.

**On the desktop** (window wider than ~1024 px) the same app shows **two panes**: library with search and filters
on the left, the open song (or the editor) on the right. Text size with Ctrl + mouse wheel or the buttons.
Chord mode works with mouse clicks. Keyboard shortcuts:

| Key             | Action                      |
| --------------- | --------------------------- |
| `/` or `Ctrl+K` | Search                      |
| `↑` `↓` `Enter` | Move in the list, open song |
| `[` `]`         | Transpose down / up         |
| `-` `=` (`+`)   | Text smaller / bigger       |
| `Space`         | Auto-scroll start / stop    |
| `E`             | Edit                        |
| `Ctrl+S`        | Save (editor, New song)     |
| `Esc`           | Close editor / menu, back   |

Cmd works as Ctrl on a Mac, and the keys work on a Ukrainian keyboard too (`у` is `E`). The song open beside the
list is marked in it.

---

## 8. Steps

Quality comes first: the checks and CI exist **before** the features, so every step is tested from the start.

| #   | Step                                                                                                                                                                                                                                             | Checks added                                                                              | Result                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | **Repo setup**: Next.js + TypeScript strict, folder layers, ESLint, Prettier, EditorConfig, `.vscode`, husky, Vitest, Playwright, dependency-cruiser, **Makefile**, **CI workflow**, CodeQL, Dependabot, ruleset on `main`, **Vercel connected** | CI jobs `lint` (format, editorconfig, ESLint, typecheck, arch), `unit`, `security`, `e2e` | Empty app, `make ci` and all CI jobs green, preview address per pull request |
| 2   | **Song repair script** (Python) + run it: scan → CSV → your review → apply                                                                                                                                                                       | Ruff, mypy, pytest (in CI jobs `lint` and `unit`)                                         | Clean UTF-8 files `Artist - Title.txt` with tags, report                     |
| 3   | You create `accords-songs` (private) and the clean files are pushed there; GitHub variables added in Vercel                                                                                                                                      | –                                                                                         | Songs on GitHub                                                              |
| 4   | **Domain logic**: chords, transpose, wrapping, chord mode editing, info lines, names, language                                                                                                                                                   | Unit tests, shared fixtures with Python, coverage ≥ 95 %                                  | Logic done and proven                                                        |
| 5   | **Server**: config, login (checked in every API route), GitHub client, songs API                                                                                                                                                                 | Integration tests with mocked GitHub                                                      | Secure API                                                                   |
| 6   | **Phone data**: IndexedDB, outbox, sync engine, conflicts                                                                                                                                                                                        | Integration tests with fake IndexedDB                                                     | Offline-first sync                                                           |
| 7   | **Library + Song screens**, settings, **desktop two-pane layout + keyboard shortcuts**                                                                                                                                                           | Component tests, first e2e scenarios (phone + desktop)                                    | Usable app on iPhone and desktop                                             |
| 8   | **Search + filters**                                                                                                                                                                                                                             | Unit tests + speed benchmark                                                              | Instant search                                                               |
| 9   | **Create / edit**: text mode, chord mode, chord picker, import, duplicate                                                                                                                                                                        | Component + e2e tests                                                                     | Songs made on the phone                                                      |
| 10  | **PWA**: manifest, service worker, icons, offline start                                                                                                                                                                                          | e2e offline scenarios                                                                     | Home-screen app                                                              |
| 11  | **Hardening**: security headers, accessibility checks                                                                                                                                                                                            | Full e2e suite on iPhone (WebKit) + Desktop (Chromium)                                    | Ready for daily use                                                          |
| 12  | README; final check of the production app with the real songs; **you**: install on the iPhone and the desktop                                                                                                                                    | –                                                                                         | App on the home screen and the desktop                                       |

---

## 9. One-time setup (≈15 minutes, done by me on github.com and vercel.com)

During step 1:

1. **App repo `accords`**: make it **public** (Settings → General → Danger Zone → Change visibility).
2. **Vercel**: vercel.com → Sign up with GitHub (Hobby) → **Add New → Project** → import `accords` →
   add `APP_PASSWORD` and `SESSION_SECRET` → **Deploy**. From now on every pull request gets a preview address.
3. **Ruleset on `main`** (GitHub → Settings → Rules): require pull requests and passing CI checks.

During step 3:

1. **Songs repo**: github.com → New repository → `accords-songs` → **Private** → Create (empty);
   the cleaned song folder is pushed there, plus a `preview` branch (a copy for testing pull requests).
2. **GitHub token**: Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate:
   **Repository access → Only select repositories** → `accords-songs` (the form starts on _Public repositories_, and a
   token left on it gets 404 for the private songs), **Contents: Read and write**, longest expiration offered.
3. **Vercel variables** from [ARCHITECTURE.md § 10](ARCHITECTURE.md#10-configuration):
   Production with `GITHUB_BRANCH=main`, Preview with `GITHUB_BRANCH=preview`.

At the end (step 12):

1. **iPhone**: open the `https://accords-….vercel.app` address in Safari → Share → **Add to Home Screen** →
   open it from the home screen → log in.
2. **Desktop**: open the same address in any browser and log in. In Chrome or Edge, the install icon in the
   address bar adds it as an app window (optional).

---

## 10. Costs

| Item                                                                         | Price                |
| ---------------------------------------------------------------------------- | -------------------- |
| GitHub (public app repo, private songs repo, Actions CI, CodeQL, Dependabot) | Free                 |
| Vercel Hobby (hosting, HTTPS, preview + production deploys)                  | Free, no credit card |
| All development and test tools                                               | Free, open source    |
| App Store                                                                    | Not used             |
| **Total**                                                                    | **0**                |

---

## 11. How the work is tracked

- Every step above is split into **GitHub Issues** in `accords`, grouped by milestones (Foundation, Song migration,
  Core logic, Server, Phone data, Screens, Release). Each issue has tasks, acceptance criteria and its dependencies.
- One branch and one pull request per issue; the pull request closes the issue.
- Rules for every issue (test first, simple code, `make check`, review before every push): [QUALITY.md § 6](QUALITY.md#6-how-every-issue-is-done).

## 12. Open points

1. The **2 empty songs** (_Ничего не говори_, _Сплин – Новые люди_) need to be added again: later in the app, or as files now.
2. After the scan you get the **CSV with new names and tags** to review before anything is written.
