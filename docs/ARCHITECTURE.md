# Accords: architecture

How the app is built and why. Product goals and steps are in [PLAN.md](PLAN.md),
tests and CI in [QUALITY.md](QUALITY.md), the one-time song file repair in [SONGS-MIGRATION.md](SONGS-MIGRATION.md).

---

## 1. Goals and limits

| Goal                                | What it means for the design                                                                                      |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Works on stage without internet** | Offline-first: every song and every edit is kept on the phone first; the server is only for syncing.              |
| **Fast**                            | Search and filters run on the phone (no request per keystroke). Opening a song is instant (already on the phone). |
| **Safe for the songs**              | GitHub is the single source of truth with full history. No edit is lost or silently overwritten.                  |
| **Secret stays secret**             | The GitHub token lives only on the server (Vercel). The phone has only a login cookie.                            |
| **Free**                            | Vercel Hobby + GitHub Free + GitHub Actions (public repo). No database, no paid services.                         |
| **Simple to maintain**              | Few dependencies, one language for the app (TypeScript), strict layers, everything tested in CI.                  |
| **iPhone and desktop**              | One responsive app: phone layout (one screen at a time) and desktop layout (two panes) from the same code.        |

**Size:** about 400 songs, ~1.8 MB of text, one user, an iPhone and a desktop browser (+ the PC files through GitHub).

**Layouts**

| Width                              | Layout                                                      | Input                                                 |
| ---------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------- |
| < 768 px (phone)                   | One screen at a time, bottom toolbar                        | Touch, pinch to zoom                                  |
| 768–1023 px (tablet, small window) | One screen at a time, wider sheet                           | Touch or mouse                                        |
| ≥ 1024 px (desktop)                | **Two panes**: library left (~360 px), song or editor right | Mouse, keyboard shortcuts, Ctrl + wheel for text size |

Same components and state; only CSS (media queries) and a `useLayout()` hook decide one or two panes.
Keyboard shortcuts live in one hook (`useShortcuts`), each screen giving its own keys, and are ignored while typing in a
text field, except Ctrl/Cmd ones and Esc in the editor's or New song's own fields. A key a menu takes stays its own,
every key stays an open sheet's, and Space on a focused button or box presses it. Esc closes what is open first (the
frets, the tags), then the screen. A letter of another alphabet is known by its key's place (у is E on a Ukrainian
keyboard). The library's ↑ ↓ move from its search box down the songs.

**iPhone (Safari) limits that shape the design**

- Installed home-screen apps have their own storage and cookies → log in once inside the installed app.
- No edge-swipe "back" in a home-screen app → every screen has its own Back button.
- Inputs with text smaller than 16 px make Safari zoom in → all inputs use 16 px or more.
- Screen Wake Lock: Safari 16.4+, reliable in home-screen apps only on recent iOS → test on the real iPhone; if it fails, auto-scroll still works but the screen may dim.
- Browsers can delete site data (Safari deletes data of websites not used for 7 days; home-screen apps are not affected)
  → edits are uploaded as soon as the device is online, and "not uploaded" is shown until then.
  Everything already uploaded is safe on GitHub and is downloaded again.

**Desktop browsers**: Chrome, Edge, Firefox, Safari (current versions). Offline works the same way;
Chrome and Edge can install it as an app window. Each browser keeps its own local copy and login.

---

## 2. System overview

```text
                 ┌─────────────────────────────── iPhone ────────────────────────────────┐
                 │  Accords PWA (React, one page)                                        │
                 │   UI ──► Client data layer ──► IndexedDB (songs + outbox)             │
                 │              │         └────► Search index (MiniSearch, in memory)    │
                 │              │ fetch /api/* (cookie)                                  │
                 │   Service worker: app files cached for offline                        │
                 └──────────────┼────────────────────────────────────────────────────────┘
                                ▼ HTTPS
   ┌──────────────────── Vercel (Hobby, free) ─────────────────────┐
   │  Next.js                                                       │
   │   API routes check the login cookie (except /api/login)        │
   │   /api/login, /api/songs/* ── Route Handlers (Node runtime)    │
   │   Songs service ──► GitHub client (token from env)             │
   └───────────────────────────────┬────────────────────────────────┘
                                   ▼ GitHub REST API
   ┌──────────────────── GitHub (free) ─────────────────────────────┐        ┌──── PC ────┐
   │  accords-songs (private): Artist - Title.txt …  ◄───────────────┼──git──►│ VS Code    │
   │  accords (public): app code ──► GitHub Actions CI ──► Vercel    │        └────────────┘
   └─────────────────────────────────────────────────────────────────┘
```

Server role: a thin **backend-for-frontend**. It holds the secret, checks the password,
validates input and translates the app's small API into GitHub API calls. It stores nothing.

---

## 3. Code structure and layers

```text
accords/
├── src/
│   ├── app/                     Next.js routes only (thin)
│   │   ├── layout.tsx           html shell, theme, manifest link
│   │   ├── page.tsx             renders <AccordsApp/> (the whole client app, incl. the login screen)
│   │   ├── manifest.ts          PWA manifest
│   │   ├── sw.js/               service worker, made by the build from its files (route.ts)
│   │   └── api/
│   │       ├── login/route.ts   POST   → check password, set cookie
│   │       ├── logout/route.ts  POST   → clear cookie
│   │       └── songs/
│   │           ├── route.ts         GET    → list {path, sha}
│   │           ├── batch/route.ts   POST   → texts for up to 100 shas
│   │           └── file/route.ts    PUT / DELETE → save, create, delete
│   │
│   ├── domain/                  PURE TypeScript: no React, no Next, no browser, no network
│   │   ├── chords.ts            chord recognition, transpose
│   │   ├── sheet-layout.ts      lines → display blocks, wrap chord+lyric pairs at a column count
│   │   ├── chord-edit.ts        put / move / delete a chord above a letter (chord mode)
│   │   ├── meta.ts              Key / Capo / Tags info lines: read and write; the key as played, and the song moved to it; tags typed in
│   │   ├── song-name.ts         path ↔ artist + title, safe file names
│   │   ├── new-song.ts          the New song form: filled in from a song or a file, checked, turned into a file
│   │   ├── library.ts           library groups: by first letter, by artist, recently opened first
│   │   ├── filters.ts           which songs pass the filters (favorites, recent, not uploaded, …)
│   │   ├── language.ts          ukrainian / russian / english detection
│   │   └── search-text.ts       search text: folding (case, accents, apostrophes, ё=е), words, the words to mark
│   │
│   ├── shared/                  used by server AND client
│   │   ├── api.ts               API request/response types + zod schemas
│   │   └── text.ts              file bytes → text: BOM, UTF-8, else Windows-1251
│   │
│   ├── server/                  server only (`import 'server-only'`)
│   │   ├── config.ts            reads and validates env variables at each request
│   │   ├── session.ts           sign / verify login cookie (HMAC, Web Crypto); requireSession() for routes
│   │   ├── github-client.ts     GitHub REST calls, retries, timeouts, decoding
│   │   ├── songs-service.ts     list / batch read / save / delete, conflict detection
│   │   └── errors.ts            error codes → HTTP responses
│   │
│   ├── client/                  browser only (`import 'client-only'`)
│   │   ├── db.ts                IndexedDB schema + migrations (idb library)
│   │   ├── repository.ts        local songs: read, write, outbox
│   │   ├── sync-engine.ts       pull / push / conflicts, one sync at a time
│   │   ├── api-client.ts        typed fetch to /api/*
│   │   ├── search-index.ts      MiniSearch index over the songs on this device
│   │   ├── prefs.ts             favorites, recent, sort, filters, per-song key/speed, theme (localStorage)
│   │   ├── unsaved.ts           text typed and not saved, kept while the app is hidden (localStorage)
│   │   └── platform.ts          wake lock, persistent storage, online/offline events
│   │
│   └── ui/                      React
│       ├── AccordsApp.tsx       the frame: opens the store, syncs, login, one or two panes, toasts
│       ├── router.ts            the open screen in the address (#/song/<path>, #/edit/<path>, #/new), go / back, leave guard
│       ├── screens/             Login, Library, Song, Editor, NewSong, Settings
│       ├── components/          SearchBox, FilterChips, FilterSheet, SongList, SheetView, Menu,
│       │                        Toolbar, ChordPicker, ConflictBanner, Toast…
│       ├── hooks/               useSongs, usePrefs, useSearch, useAutoScroll, usePinchZoom, useLayout, useShortcuts…
│       └── styles/              CSS Modules + theme variables
│
├── public/                      icons (icon.svg; scripts/icons.mjs draws the PNGs from it)
├── scripts/songs_prep/          Python: one-time repair + rename of the song files
├── tests/
│   ├── fixtures/                shared test data (chord lines JSON, public-domain songs)
│   └── e2e/                     Playwright tests + fake GitHub server
└── docs/
```

### Dependency rules (checked by dependency-cruiser: `make arch`, and in CI)

```text
   ui ───────► client ───────► shared ───► domain
    │                             ▲           ▲
    └──────────────► domain       │           │
   app/api ─────────► server ─────┴───────────┘
```

| Layer    | May import                   | Must NOT import                                             |
| -------- | ---------------------------- | ----------------------------------------------------------- |
| `domain` | nothing (plain TypeScript)   | react, next, `server`, `client`, `ui`, browser or Node APIs |
| `shared` | `domain`, zod                | `server`, `client`, `ui`                                    |
| `server` | `domain`, `shared`           | `client`, `ui`, react                                       |
| `client` | `domain`, `shared`           | `server`                                                    |
| `ui`     | `client`, `domain`, `shared` | `server`                                                    |

Why: the important logic (`domain`) can be tested in milliseconds without a browser,
and the GitHub token can never end up in the phone's code (`server-only` makes the build fail if it is imported by client code).

---

## 4. Data model

### 4.1 Song file (in GitHub, the source of truth)

- Path = id: `Artist - Title.txt` (optionally inside folders).
- UTF-8, LF line endings, no BOM.
- Optional info lines at the top: `Tags: russian, old` / `Key: Am` / `Capo: 2`.
- Version = GitHub blob **sha** (changes whenever the content changes).

### 4.2 On the phone (IndexedDB, database `accords`, schema version 1)

Store `songs`, key = `path`:

| Field       | Meaning                                                                                                                                                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`      | id, e.g. `Океан Ельзи - Обійми.txt`                                                                                                                                                                                                 |
| `baseSha`   | last version known from GitHub (`null` for a new song)                                                                                                                                                                              |
| `text`      | current text on the phone                                                                                                                                                                                                           |
| `state`     | `synced` · `modified` · `new` · `deleted` · `conflict`                                                                                                                                                                              |
| `rev`       | +1 on every local change (a save, a delete, or a version pulled from GitHub); an upload marks the song `synced` only if `rev` and `text` did not change during the upload (a song forgotten and made again starts again at `rev` 1) |
| `remote`    | only in conflict: GitHub's `{sha, text}` (or `null` if deleted there)                                                                                                                                                               |
| `updatedAt` | time of the last local change                                                                                                                                                                                                       |

`modified`, `new`, `deleted` together form the **outbox**: changes waiting for upload, oldest first.

- Deleting a song that was never uploaded forgets it; any other song stays as `deleted` (hidden) until the delete is uploaded.
  A song in `conflict` is an exception: deleting it drops only the phone's version (section 6.2).
- Making a song again before its delete is uploaded is an edit (`modified`, same `baseSha`).
- Saving a song in `conflict` keeps the conflict and GitHub's version until it is resolved.

Schema changes later are done with IndexedDB version upgrades (migrations in `db.ts`);
an open tab of an older version closes its connection so the upgrade is not blocked.

### 4.3 Derived in memory (rebuilt from the store)

`SongSummary { path, title, artist, folder, tags[], key, capo, languages[] }`

- MiniSearch index over title, artist, tags and the lines sung (no chord lines or section labels): one per app, in
  `client/search-index.ts`.

### 4.4 Preferences (localStorage, this phone only)

favorites, recently opened, per-song `{ key, scrollSpeed, fitWidth }`,
theme, text size, last filters and sort. `key` is one chosen with `Key − / +` and not saved into the song yet: it is
saved a second after the last press (or after a save on its way), at once when the song is left, or else the next time
the song opens here (a conflict, the app closed first, or the song left while a save was on its way). It is kept as a
key, not as steps, so a version pulled or chosen meanwhile is moved to it, not past it; once the song is in it, or in a
key it cannot be moved from to it (major for minor), or the song is gone, it is let go. Versions before kept steps
(`transpose`): when the songs open, before the first sync, each becomes the key it played on this device's copy, so two
devices that kept the same change move a song once, as long as each updates before it pulls the key the other saved.

iOS may close an app in the background without a word, so while the app is hidden `accords.unsaved` keeps the
editor's text with the song as it was opened (a save still ends in a conflict if GitHub changed it since), or the New
song form with how it started. The app reads it once as it starts and opens that screen with it; opened at another
address, it leaves it for the next start, as a tab hidden meanwhile may still need it. A screen opened later in this
tab, or in a tab already open, starts as asked; a tab opened at the start address while another is hidden takes that
tab's text over. It is forgotten once the app shows again or the screen is left. A desktop closed or reloaded after
"Leave?" keeps it too, as a safety net.

---

## 5. Server API

All requests except `/api/login` need the login cookie: every Route Handler starts with `requireSession()` (401 otherwise).
Bodies are JSON, checked with zod.
Errors: `{ "error": "<code>", "message": "<text for humans>" }`; any route answers 502 `github_unavailable` when GitHub is down or busy, and 500 `github_refused` when it refuses the token, repository or branch (401, 403, 404), which the app shows as "Check the app's GitHub settings".
Song paths in the API are inside `SONGS_FOLDER` (`old/Song.txt`); the server adds the folder when it talks to GitHub.
The list leaves out files whose names break the path rules below, since the API could not save them; rename them on the PC.

| Method and path          | Request                           | Success                                  | Errors                                                   |
| ------------------------ | --------------------------------- | ---------------------------------------- | -------------------------------------------------------- |
| `POST /api/login`        | `{ password }`                    | 204 + cookie                             | 401 `wrong_password` (after 1 s delay)                   |
| `POST /api/logout`       | –                                 | 204, cookie removed                      |                                                          |
| `GET /api/songs`         | –                                 | `{ songs: [{ path, sha }] }`             | 502 `github_unavailable`, 500 `github_refused`           |
| `POST /api/songs/batch`  | `{ shas: [...] }` (max 100)       | `{ songs: [{ sha, text }] }`             | 400 `invalid_request`                                    |
| `PUT /api/songs/file`    | `{ path, text, baseSha \| null }` | `{ sha }`                                | **409 `conflict`** + `{ remote: { sha, text } \| null }` |
| `DELETE /api/songs/file` | `{ path, baseSha }`               | 204 (also when the file is already gone) | 409 `conflict`                                           |

Server-side checks on every write:

- `path`: ends with `.txt`, no `..`, Unicode NFC, max 200 characters, and the same Windows-safe
  name rules as `domain/song-name.ts` for every folder and the file name (no `\ : * ? " < > |` or control characters,
  no trailing dot or space, no reserved names like `CON`, also before a dot as in `CON.Live`),
  so the files can always be checked out on the PC (`isSafeSongPath`).
- `text`: max 256 KB.
- Mutating requests must have `Content-Type: application/json` and an `Origin` equal to the app's own address (CSRF protection on top of the SameSite cookie).

GitHub calls used by the server:

| Purpose          | GitHub REST call                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------ |
| List             | `GET /repos/{o}/{r}/git/trees/{branch}?recursive=1` (1 call for all files)                 |
| Read             | `GET /repos/{o}/{r}/git/blobs/{sha}` (8 in parallel for a batch)                           |
| Save / create    | `PUT /repos/{o}/{r}/contents/{path}` with `sha` → GitHub refuses if the file changed (409) |
| Delete           | `DELETE /repos/{o}/{r}/contents/{path}` with `sha`                                         |
| Conflict details | `GET /repos/{o}/{r}/contents/{path}`                                                       |

Rules for writes (GitHub's contents API does not allow parallel writes):

- Writes are sent **one at a time**, never in parallel.
- `409` from GitHub → read the file: if its sha is still `baseSha`, another file was committed at the same moment → retry once;
  otherwise → `conflict`.
- `422` when creating a file that already exists → `conflict`.
- An edit (with `sha`) first reads the file: GitHub would make a file deleted meanwhile again, so a missing one → `conflict`
  with nothing.
- `404` when deleting → the file is already gone → success.
- A conflict where GitHub already has exactly our text (e.g. a retried write that GitHub had saved) → success with GitHub's sha.

Retries: 2 retries with back-off for 5xx and rate-limit answers; 10 s timeout per call.
Text decoding on read: BOM first (UTF-8 / UTF-16), then UTF-8, else Windows-1251,
so even a file added later from an old PC shows correctly. A `.txt` imported in the app is read the same way.

---

## 6. Main flows

### 6.1 Sync (app start, back on the screen, back online, Refresh button)

```text
Phone (sync-engine)                     Server                      GitHub
  │ lock "accords-sync" (Web Locks: one sync at a time, also across tabs)
  │── push outbox, one at a time ──────►│── contents API + sha ─────►│
  │◄── ok {sha}  or  409 + remote ──────│◄───────────────────────────│
  │   ok → baseSha=sha, state=synced only if rev and text unchanged;  409 → state=conflict, remote saved
  │── GET /api/songs ──────────────────►│── git/trees ──────────────►│
  │◄── [{path, sha}] ───────────────────│◄───────────────────────────│
  │   compare with local: new or changed sha (only songs in state=synced; "Download all songs again": every synced one, same sha or not)
  │── POST /api/songs/batch (≤100) ────►│── git/blobs ×N ───────────►│
  │◄── texts ───────────────────────────│◄───────────────────────────│
  │   write to IndexedDB only if the song is still synced with the same rev (same transaction; rev + 1),
  │   remove songs deleted on GitHub (if not changed locally)
  │   update search index, UI refreshes
```

First start downloads ~400 songs in 4 batch requests.
Later syncs usually = 1 list request and nothing else.

The library shows the sync under its title: **Syncing…** while one runs, then how the last one ended, and how many
songs are not uploaded yet (each with a badge, conflicts too). **Refresh** starts one at once. A sync in the background
changes no screen until it ends.

### 6.2 Save an edit

1. The editor remembers the song it shows (its `seen`): the song as opened, then the one its last save, **Keep mine** or
   **Use GitHub version** returned; `save` requires it. Its saves run one after another. A refused save (`undefined`) leaves
   `seen` as it was and the text in the editor. When **Keep mine** or **Use GitHub version** answers `undefined` (another tab
   resolved the conflict first, or the song is gone), the editor opens the song again from the store, or closes if it is gone.
   Save with the text as opened only closes the editor: saving it would put back a version a sync replaced meanwhile.
   A new song (New song, Import, Duplicate) is stored with `create`, which refuses a name already on this device, also
   one that differs only in capitals (a PC keeps one file for both): the form says so at the title and keeps everything
   typed. The same name taken on GitHub but not pulled yet ends in a conflict on upload; one in other capitals is not
   caught there yet.
2. Save picks the `baseSha`: if the song's `rev` and text are still the editor's, the song's current `baseSha`
   (it already includes the editor's own earlier uploads); if a sync pulled a newer version meanwhile, the editor's remembered one.
   A change made on this phone that the editor has not seen (another tab: an edit or a delete not yet uploaded) is never
   saved over: the save is refused and the editor keeps its text. A song forgotten because it was deleted on GitHub is saved
   again from the editor's copy.
   Then it writes to IndexedDB: `state=new` while there is no `baseSha` yet, otherwise `modified`; `rev + 1` → the UI updates at once.
   The change is now safe on this device until it is uploaded.
3. If online: upload right away (same as the push step above). If offline: stays in the outbox, badge "not uploaded".
4. GitHub checks `baseSha`: if the file changed on the PC meanwhile (even if a background sync already pulled it),
   the answer is `409` → `conflict` → banner in the song: **Keep mine** (upload again with GitHub's sha) / **Use GitHub version**.
   Never a silent overwrite. The phone keeps its text, even if it was saved again during the upload.
   GitHub makes a file deleted meanwhile again from an update naming its old sha, so the server first checks that a song
   with a `baseSha` is still there; if not, the answer is the conflict with GitHub's side deleted. A delete at the same
   moment can still lose to the edit. A song made again on the phone after its own delete lost its answer also ends in
   this conflict; **Keep mine** uploads it.
   - **Keep mine**: uploads the phone's text over GitHub's version (as a new song if it was deleted there).
   - **Use GitHub version**: takes GitHub's text, or forgets the song if it was deleted there.
   - **A delete never wins over a newer version on GitHub**: a song deleted on the phone but edited on the PC
     comes back with the PC's version, unless that version is the phone's own (an answer was lost), which is then deleted.
     Deleting a song in conflict drops only the phone's version; delete it again to delete it on GitHub too.
   - A song the server refuses (`400` or `413`: a bad name or too large) stays waiting; the other songs are still uploaded.
   - A song deleted on GitHub while it is open in the editor is saved again from the editor's copy, so no text is lost.
     The upload then ends in a conflict with GitHub's side deleted, unless the editor's copy had no `baseSha` yet: then it is made again.
5. `ok` → `baseSha` = the sha GitHub returned (`null` after a delete). If the song still holds what was uploaded (same `rev` and text), it is `synced`
   (or forgotten after a delete). Otherwise the newer change stays in the outbox with that `baseSha` and is uploaded next:
   - an edit is `modified`, or `new` when `baseSha` is `null` (the song was made again while its delete was being uploaded);
   - a delete stays `deleted`, or is forgotten when `baseSha` is `null`;
   - a song that is gone (a new song deleted during its first upload) is stored as `deleted` with the new `baseSha`.

### 6.3 Login expired

API answers 401 → the app shows the login screen **without** clearing local songs or the outbox.
After login the sync continues where it stopped. The login screen takes the library's place, so a song open on stage
stays in front (Back, or the left pane on a desktop, shows the login); with no song open it takes the whole window.

**Log out** (Settings) is different: on a borrowed device the songs would stay readable, so after asking (and saying how
many changes not sent yet, conflicts too, would be lost) it ends the session, then removes this device's songs, favorites
and settings and opens the login. The songs go inside the sync lock: a sync running gets a 401 at its next request, so it
puts nothing back. A session ended already (a 401) counts as logged out; offline it changes nothing, as only the server
can end the session.

A sync ends with one of: `synced`, `offline` (no answer), `login` (401), `settings` (`github_refused`: GitHub refuses
the token, repository or branch), or `unavailable` (GitHub down, any other error, or an answer that cannot be read);
the songs and the outbox are kept in every case. A request gives up after 30 s (offline), so a stalled
one cannot hold the sync lock; a write the server still finished is then caught by the lost-answer rules (section 5).

### 6.4 Search keystroke

Search box → `search(songs, text)` of the app's one `searchIndex()` in `search-index.ts`, which first indexes again
only the songs whose text changed → MiniSearch (every word must match; prefix; a typo forgiven in words of 5+ letters)
→ ranked by the best field a word was found in without a typo (title, then artist, tags, lyrics; songs found only through
a typo last), MiniSearch's score within a rank → filters applied on the result → list re-renders. Chord lines and
section labels are not indexed. No network, no IndexedDB read. The index is built ahead once the library shows, in
10 ms slices one after another, so a tap never waits for it; a letter typed before the last slice finishes the rest at
once. The list follows the typing through `useDeferredValue` and is memoized, so the box shows each letter without the
list rendering again for it.

Filters (`domain/filters.ts`) apply to the songs found, or to every song while the box is empty. A song passes every
filter set: ★, recent, not uploaded; any of the artists or keys chosen; every tag chosen (capitals ignored). The key is
the song's own, named one way for every song whatever its notation (`Bb`, never `A#` or an H-notation `B`; `Db` but
`C#m`; `Am7` counts as `Am`). The song screen names a moved key in the song's own notation, as its chords are. The
artist, tags and key are read once for each text, and kept, so a sync or a Back from a song reads only what changed. The
Artist, Key and Tags sheets list each value with the songs it would leave once the other filters apply; a value chosen
stays listed even with none left.

### 6.5 Chord mode (create / edit)

Lyrics are shown with every letter tappable. Tap → `ChordPicker` → `domain/chord-edit.ts`
inserts the chord into the chord line above (creates the line if missing, keeps other chords in their columns)
→ the text is still plain `.txt`, so text mode and the PC see exactly the same thing.

---

## 7. Offline and caching

| What                                      | How it is cached                                      | Strategy                                                       |
| ----------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| App code `/_next/static/*` (hashed files) | Service worker precache                               | Cache first                                                    |
| App page `/` (holds no song data)         | Service worker precache, same build as the code files | Cache first; a new version arrives with the new service worker |
| Icons, manifest                           | Service worker precache                               | Cache first                                                    |
| Songs                                     | **IndexedDB** (by the app, not the service worker)    | Always local, synced in background                             |
| `/api/*`                                  | Not cached by the service worker                      | Network only                                                   |

The service worker (`/sw.js`) is hand-written, a few dozen lines: the build makes it from the files it made and those of
`public/`. Its version comes from their names and the deployment ID, so every build makes a new worker, which keeps
them in a cache named for its version and drops the old ones once it takes over. The build's chunks have their content
in their names, so the worker finds them also with `?dpl=…` after them (Skew Protection). Only a production build
registers it (a development build changes its files at every edit). Serwist was the first plan; its Turbopack route
bundles the worker with esbuild and SWC at build time: more than these rules need.
New version of the app: the new service worker waits; the app shows "A new version of Accords is ready." with **Reload**,
which lets it take over, and every tab reloads. A home-screen app may stay open for days, so the app looks for a new
version whenever it comes back to the screen.
`navigator.storage.persist()` is requested after the first successful sync (Firefox asks the user), so the browser keeps the data.
A newer version opened in another tab takes over the store: this tab closes its connection, stops syncing and offers
**Reload** (also when an old page finds the store already upgraded). If the browser drops the connection (WebKit after the
app was in the background), the app opens it again; if that fails, the songs on screen stay and the app offers
**Reload**. If the store cannot be opened at all at start (private browsing, a full disk), the app says so instead of
showing an empty library.

---

## 8. Security

| Threat                             | Protection                                                                                                                                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stranger opens the app address     | The page holds no songs. Every `/api/*` request needs the cookie (`requireSession()` in each Route Handler, 401 otherwise), so a stranger only sees the login screen                                                                        |
| Password guessing                  | A long random password (at least 12 characters, checked by `config.ts`) is the real protection: the 1 s delay before a wrong answer only slows a client that waits for it, not parallel requests or a script that stops waiting; HTTPS only |
| Stolen cookie                      | HttpOnly (no JavaScript access), Secure, SameSite=Lax; 180-day expiry; change `SESSION_SECRET` or `APP_PASSWORD` to log out all devices                                                                                                     |
| Cross-site requests (CSRF)         | SameSite cookie + JSON content type + `Origin` check on writes                                                                                                                                                                              |
| GitHub token leak                  | Only in Vercel env vars; `server-only` modules; never logged; token limited to `accords-songs`, Contents read/write                                                                                                                         |
| Bad input (path tricks, huge text) | zod schemas + path rules + size limits (section 5)                                                                                                                                                                                          |
| Malicious text in a song           | Rendered as text by React (no HTML injection); strict Content-Security-Policy                                                                                                                                                               |
| Secrets committed by mistake       | `.gitignore`, gitleaks in CI, GitHub secret scanning (public repo)                                                                                                                                                                          |
| Vulnerable packages                | Dependabot updates, `npm audit` and CodeQL in CI                                                                                                                                                                                            |

Security headers (`next.config.ts`, on every page and API answer): Content-Security-Policy `default-src 'self'` with
`script-src 'self' 'unsafe-inline'` and `style-src 'self' 'unsafe-inline'` (plus `'unsafe-eval'` for scripts in development
only), `object-src 'none'`, `base-uri` and `form-action 'self'`, `frame-ancestors 'none'`;
`X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy` (no camera, mic, location; the
screen wake lock stays allowed). Vercel redirects plain HTTP to HTTPS and sends Strict-Transport-Security itself.
Why `'unsafe-inline'`: Next.js puts small inline scripts and styles into the page; nonces would need a fresh page per request,
which does not fit the offline cache. The risk is low because song text is always rendered by React as text, never as HTML.

---

## 9. Performance budgets (checked in tests where possible)

| Metric                                       | Budget                                                                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| JavaScript for the first load (gzip)         | ≤ 200 KB                                                                                                                |
| Search result after a keystroke, 1,000 songs | ≤ 50 ms (Vitest benchmark)                                                                                              |
| Open a song (from IndexedDB, rendered)       | ≤ 100 ms                                                                                                                |
| First full download of 400 songs on 4G       | ≤ 10 s                                                                                                                  |
| Building the search index for 1,000 songs    | ≤ 600 ms in all, in 10 ms slices (Vitest benchmark); if it takes over a second on the iPhone, move it into a Web Worker |
| Reading artist, tags and key of 1,000 songs  | ≤ 50 ms (Vitest benchmark)                                                                                              |

---

## 10. Configuration

Environment variables, validated by `server/config.ts` at each request (when one is missing or wrong, the request fails
and the log names it):

| Name             | Example                       | What                                                               |
| ---------------- | ----------------------------- | ------------------------------------------------------------------ |
| `GITHUB_TOKEN`   | `github_pat_…`                | Fine-grained token, only `accords-songs`, Contents: Read and write |
| `GITHUB_REPO`    | `<github-user>/accords-songs` | Songs repository                                                   |
| `GITHUB_BRANCH`  | `main`                        | Branch                                                             |
| `SONGS_FOLDER`   | _(empty)_                     | Optional sub-folder                                                |
| `GITHUB_API_URL` | `https://api.github.com`      | Default; tests point it to the fake GitHub server                  |
| `APP_PASSWORD`   | 12+ random characters         | Login password; also part of the cookie key                        |
| `SESSION_SECRET` | 32+ random characters         | Signs the cookie (with the password)                               |

`.env.example` in the repo lists them without values; `.env.local` (ignored by git) has real values for local runs.

Vercel environments: **Production** uses `GITHUB_BRANCH=main`. **Preview** (every pull request) uses
`GITHUB_BRANCH=preview`, a branch of `accords-songs` that can be reset from `main` at any time,
so testing a pull request on the iPhone never changes the real songs.

---

## 11. Logging and errors

- Server: one JSON line per error (`code`, `status`, `route`, GitHub status); **never** the token, password, or song text. Visible in Vercel → Logs.
- Client: user-facing messages as toasts ("Saved", "Saved on phone – will upload when online", "Changed on GitHub too").
- No third-party analytics or trackers.

---

## 12. Decisions (short records)

| #   | Decision                                                                             | Why                                                                                                                          | Alternatives rejected                                                                          |
| --- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| D1  | Next.js on Vercel Hobby                                                              | Server for the secret + login, free hosting, auto deploys                                                                    | Plain PWA on GitHub Pages (token on phone), native app (cost)                                  |
| D2  | Songs as `.txt` in a private GitHub repo                                             | Plain text keeps chord columns; full history; PC editing                                                                     | Notion (alignment, 7-day history, no browser API), database                                    |
| D3  | Offline-first with IndexedDB + outbox                                                | Stage without internet; instant UI                                                                                           | Online-only (fails on stage)                                                                   |
| D4  | One page, client-side screens; the screen is kept in the URL hash (`/#/song/<path>`) | Works offline: the hash never reaches the server, so every address opens the cached `/`; Back and Refresh keep the open song | Next.js routes per screen (need the network), path or query URLs (miss the cached `/` offline) |
| D5  | Optimistic concurrency with GitHub sha                                               | No lost updates between phone and PC, no locking server                                                                      | Last write wins (silent data loss)                                                             |
| D6  | Search on the phone (MiniSearch)                                                     | Instant, offline, free                                                                                                       | Server search (slow, needs network)                                                            |
| D7  | One password + signed cookie                                                         | One user; nothing to set up                                                                                                  | Auth.js / GitHub OAuth (more setup)                                                            |
| D8  | `accords` repo **public**, songs repo private                                        | Free unlimited CI minutes, branch protection, CodeQL, secret scanning on GitHub Free; code has no secrets                    | Private app repo (2,000 CI min/month, no branch protection on Free)                            |
| D9  | Python for the one-time song repair                                                  | Best text-encoding tools in the standard library; runs once                                                                  | TypeScript (no Windows-1251 encoder built in)                                                  |

---

## 13. Risks

| Risk                                                              | Plan                                                                         |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Serwist may not support the newest Next.js build tool (Turbopack) | Done: a small hand-written service worker (section 7)                        |
| Wake Lock unreliable in iOS home-screen apps                      | Test on the iPhone; keep auto-scroll working without it                      |
| GitHub token expires                                              | Done: the app says "Check the app's GitHub settings"; renew steps in README  |
| Vercel Hobby limits change                                        | Usage is tiny; the app can move to any Node host (no Vercel-only APIs used)  |
| Big chord sheets with very long lines                             | Wrap + fit-to-width; tested with real-world-like fixtures                    |
| Testing a pull request changes the real songs                     | Preview deployments use the `preview` branch of `accords-songs` (section 10) |
