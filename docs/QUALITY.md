# Accords: tests, checks and CI/CD

Every change is checked automatically: on the PC before a commit, and in GitHub Actions on every push and pull request.
The app is deployed to production only from `main`, and `main` only accepts changes that passed all checks
(a ruleset set up in milestone 1; rulesets on GitHub Free need the repo to be public).

---

## 1. Test pyramid

| Level             | Tool                                 | What is tested                                                                                                                                                                                                                                                                                                       | Where                               | Speed   |
| ----------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------- |
| **Unit**          | Vitest                               | `domain/*`: chord recognition, transpose, line wrapping, chord mode editing, info lines, file names, language detection, search normalisation                                                                                                                                                                        | `src/**/*.test.ts` next to the code | < 5 s   |
| **Unit** (Python) | pytest                               | Song repair script: encodings, look-alike letters, renaming, tags, duplicates                                                                                                                                                                                                                                        | `scripts/tests/`                    | < 5 s   |
| **Integration**   | Vitest + MSW (fake network)          | Server: Route Handlers + songs service against a mocked GitHub (409 conflict and retry when another file was committed at the same moment, 422 create-existing, 404 delete-missing, conflict with our own text = success, writes one at a time, 401 without session, validation incl. Windows-unsafe names, retries) | `src/server/**/*.test.ts`           | < 10 s  |
| **Integration**   | Vitest + fake-indexeddb              | Client: repository, outbox, sync engine (offline → online, conflicts, deleted on GitHub, **edit while a sync pulls the same song**, **save again during an upload**, **save twice without closing the editor**)                                                                                                      | `src/client/**/*.test.ts`           | < 10 s  |
| **Component**     | Vitest + Testing Library (happy-dom) | Chord picker, chord mode, filter chips, conflict banner                                                                                                                                                                                                                                                              | `src/ui/**/*.test.tsx`              | < 10 s  |
| **End-to-end**    | Playwright                           | Whole app in a real browser: **iPhone (WebKit)** and **Desktop (Chromium, 1440×900)**, against the **fake GitHub server**                                                                                                                                                                                            | `tests/e2e/`                        | 2–4 min |
| **Accessibility** | axe-core in Playwright               | Every screen: contrast, labels, button names                                                                                                                                                                                                                                                                         | `expectAccessible()` in each spec   | in e2e  |
| **Performance**   | Vitest bench                         | Search ≤ 50 ms for 1,000 songs, index build ≤ 600 ms (built in 10 ms slices), filter facts ≤ 50 ms                                                                                                                                                                                                                   | `src/**/*.bench.ts`                 | < 10 s  |

### End-to-end scenarios

1. Login: wrong password refused, right password → library.
2. First sync: songs from the fake GitHub appear; Cyrillic names and Windows-1251 files display correctly.
3. Search while typing (title, artist, lyrics, small typo); filters (artist, key, tags, favorites) and their combination.
4. Open a song: chords highlighted, transpose +2, a second later −2 (each saved into the song: on a real songbook this
   changes it on GitHub), text size, fit to width, auto-scroll starts and stops; Refresh keeps the song open, Back
   returns to the list.
5. Create a song in chord mode: paste lyrics, tap letters, pick chords → saved file on the fake GitHub has the chords in the right columns.
6. Edit in text mode and save → new commit on the fake GitHub.
7. Offline: switch the browser offline → edit → "not uploaded" badge → online again → uploaded.
8. Conflict: change the file on the fake GitHub, then save on the phone → banner → "Keep mine" and "Use GitHub version" both work.
9. Delete a song.
10. Login expired (cookie removed) → login screen, local changes still there after login.
11. Offline start: reload with the network off → app and songs still open.
12. Desktop: library and song side by side; keyboard shortcuts (`/` search, `↑ ↓ Enter`, `[ ]` transpose, `Space` scroll,
    `E` edit, `Ctrl+S` save, `Esc`); chord mode with mouse clicks.

Tests that change songs on GitHub are in `*.changes.spec.ts`. They run after the others, which count on the songs as they
are, and each puts a song of its own on the fake GitHub first, so the iPhone and desktop runs never meet.

### Test data rules

- **Real songs never go into this repository** (it is public and lyrics are copyrighted).
- Tests use invented lyrics and public-domain songs (e.g. _Amazing Grace_, 1779).
- Broken-encoding fixtures are produced **inside the tests** from normal strings
  (`"Привет".encode("cp1251")`), so no binary files are needed.
- `tests/fixtures/chord-lines.json`: one list of "line → is it a chord line, which chords" cases,
  used by **both** Vitest and pytest, so the TypeScript app and the Python script agree.

### Coverage targets (CI fails below)

| Code                       | Lines covered                       |
| -------------------------- | ----------------------------------- |
| `src/domain`               | ≥ 95 %                              |
| `src/server`, `src/client` | ≥ 85 %                              |
| `scripts/songs_prep`       | ≥ 90 %                              |
| UI                         | measured, no limit (covered by e2e) |

---

## 2. Static checks

| Check                            | Tool                                                          | What it catches                                                                                                                                                                | Command                     |
| -------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| Types                            | TypeScript `strict`                                           | Wrong types, missing cases, `null` mistakes                                                                                                                                    | `npm run typecheck`         |
| **Architecture imports**         | dependency-cruiser                                            | Layer rules from [ARCHITECTURE.md §3](ARCHITECTURE.md#3-code-structure-and-layers), no circular imports, server code never reachable from client code, no test code in the app | `make arch`                 |
| Lint (TS/React)                  | ESLint (Next.js + typescript-eslint + react-hooks + jsx-a11y) | Bugs, bad hook use, accessibility mistakes                                                                                                                                     | `npm run lint`              |
| Format (TS, CSS, JSON, YAML, MD) | Prettier                                                      | Inconsistent formatting                                                                                                                                                        | `npm run format:check`      |
| Lint + format (Python)           | **Ruff** (`ruff check`, `ruff format --check`)                | Bugs, unused code, import order, old syntax, formatting                                                                                                                        | `make lint`                 |
| Types (Python)                   | mypy `--strict`                                               | Type mistakes in the repair script                                                                                                                                             | `make typecheck`            |
| Editor rules                     | **EditorConfig** + editorconfig-checker                       | Wrong line endings, tabs vs spaces, missing final newline, trailing spaces, non-UTF-8 files                                                                                    | `npm run lint:editorconfig` |
| Markdown                         | markdownlint-cli2                                             | Broken structure in docs                                                                                                                                                       | `npm run lint:md`           |
| CI files                         | actionlint                                                    | Mistakes in GitHub Actions workflows                                                                                                                                           | in CI                       |
| Secrets                          | gitleaks                                                      | Tokens or passwords committed by mistake                                                                                                                                       | in CI                       |
| Dependencies                     | `npm audit --omit=dev --audit-level=high`, Dependabot         | Known vulnerable packages                                                                                                                                                      | in CI / weekly              |
| Code security                    | CodeQL (free for public repos)                                | Injection, unsafe patterns (TS, Python, Actions)                                                                                                                               | in CI, weekly               |
| Build                            | `next build`                                                  | Anything that breaks the production build, bundle size budget                                                                                                                  | `npm run build`             |

### Makefile: one short command per task

| Command          | What it runs                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| `make install`   | `npm ci`, Python dev tools, Playwright browsers                                                                     |
| `make dev`       | The app locally against the fake GitHub server (no real token needed)                                               |
| `make lint`      | EditorConfig, Prettier check, ESLint, markdownlint, Ruff                                                            |
| `make typecheck` | TypeScript + mypy                                                                                                   |
| `make arch`      | Architecture import rules (dependency-cruiser)                                                                      |
| `make test`      | All fast tests: Vitest (unit, integration, component, benchmarks) + pytest, with coverage                           |
| `make e2e`       | Production build, then Playwright end-to-end (iPhone WebKit, Desktop Chromium), HTML report in `playwright-report/` |
| `make check`     | lint + typecheck + arch + test + build: **run before every push**                                                   |
| `make ci`        | check + e2e: all tests and checks of CI (CI additionally runs actionlint, gitleaks and npm audit)                   |
| `make fix`       | Auto-fix formatting and lint problems                                                                               |
| `make help`      | List all commands                                                                                                   |

The Makefile only calls npm scripts and Python tools, so the same commands work on the PC
(GNU Make installed with winget) and in GitHub Actions.

### Editor setup (in the repo)

- `.editorconfig`: UTF-8, LF, final newline, trim trailing spaces; 2 spaces for TS/JS/JSON/YAML/CSS/MD, 4 for Python.
- `.gitattributes`: `* text=auto eol=lf` so Windows does not turn LF into CRLF.
- `.vscode/extensions.json`: recommends ESLint, Prettier, EditorConfig, Ruff, Vitest, Playwright, markdownlint.
- `.vscode/settings.json`: format on save (Prettier for web files, Ruff for Python), ESLint fixes on save.

### Git hooks (husky + lint-staged)

| Hook         | Runs                                                                        | Time    |
| ------------ | --------------------------------------------------------------------------- | ------- |
| `pre-commit` | Prettier + ESLint on staged TS/JS/CSS/MD files, Ruff on staged Python files | seconds |
| `pre-push`   | typecheck + unit tests                                                      | < 30 s  |

CI runs everything again, so a skipped hook cannot let a problem through.

---

## 3. CI pipeline (GitHub Actions)

File: `.github/workflows/ci.yml`. Runs on every pull request and every push to `main`.
Older runs of the same pull request are cancelled when a new push arrives.

```text
push / pull request
        │
        ├──► lint        make lint · make typecheck · make arch · actionlint                     (~1 min)
        ├──► unit        make test (vitest + pytest, coverage, benchmarks)                       (~1 min)
        ├──► security    gitleaks · npm audit                                                   (<1 min)
        └──► e2e         make e2e (build, fake GitHub, iPhone WebKit, Desktop Chromium,
                         axe accessibility) · screenshots + report as artifacts                   (~4 min)
                     │
                     ▼
         all green ──► pull request can be merged into main
```

Separate workflows:

- `codeql.yml`: CodeQL for JavaScript/TypeScript, Python and Actions, on push to `main` and weekly.
- `.github/dependabot.yml`: weekly update PRs for npm, pip and GitHub Actions (grouped, so not too many PRs).
- Repository settings: Dependabot alerts and security updates, secret scanning with push protection.

Details:

- Node 24 and Python 3.13, with the npm and pip caches; Python dev tools from `scripts/requirements-dev.txt`.
- Playwright browsers installed with `npx playwright install --with-deps chromium webkit` (cached).
- E2E uses only the **fake GitHub server** and test secrets generated in the job. No real token is ever used in CI.
- Every job has a timeout (10 min) so a stuck test cannot burn minutes.
- Actions pinned to exact versions; workflow permissions `contents: read` by default.

---

## 4. Delivery (CD) with Vercel

```text
feature branch ──push──► CI + Vercel preview deploy (own test address, try it on the iPhone)
      │
      └──pull request──► all CI jobs green? ──merge──► main ──► Vercel production deploy
```

- **Vercel Git integration** (connected in milestone 1): every branch gets a preview address; `main` goes to production.
- Preview deployments read and write the `preview` branch of `accords-songs`, production the `main` branch,
  so trying a pull request never changes the real songs.
- **Ruleset on `main`** (free for public repos): changes only through pull requests; all CI jobs must pass;
  no force-push. So production only ever gets code that passed every check.
- Preview deployments are protected by Vercel login, and the app itself needs the password.
- Rollback: see the README (on Hobby, Instant Rollback to the previous production deployment only, then Promote the fix).

---

## 5. Cost of the checks

| Item                                                                  | Price                                      |
| --------------------------------------------------------------------- | ------------------------------------------ |
| GitHub Actions minutes                                                | Free and unlimited for public repositories |
| CodeQL, secret scanning, Dependabot, rulesets                         | Free for public repositories               |
| gitleaks                                                              | Free for personal accounts                 |
| All tools (Vitest, Playwright, ESLint, Prettier, Ruff, mypy, pytest…) | Free, open source                          |

If the `accords` repo were private on GitHub Free: 2,000 CI minutes per month (about 280 runs), no rulesets,
no CodeQL. This is why the plan keeps the **app repo public** and only the **songs repo private**.

---

## 6. How every issue is done

1. Take a GitHub issue → branch named after it, e.g. `12-transpose`.
2. **Test first**: a failing test, then the simplest code that makes it pass
   (superpowers skills: planning, test-driven development, debugging, verification).
3. **Keep it simple**: small plain functions, few dependencies, no clever tricks.
   No comments that repeat the code; only a short "why" comment where the reason is not obvious.
4. `make check` (plus `make e2e` when screens or flows change).
5. **Review before every push**: review the diff (code-review skill / superpowers review), simplify, fix real findings.
6. Push → pull request with `Closes #12` → CI green (and the Vercel preview checked on the iPhone when the UI changed) → merge.

---

## 7. Possible later

| Check                                   | Why later                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| Lighthouse CI on the preview address    | Needs login bypass for CI; useful once the UI is stable                      |
| Visual comparison of screenshots        | Fragile with fonts across systems; screenshots are kept as artifacts for now |
| Spell check (cspell)                    | Mixed English / Russian / Ukrainian text gives many false alarms             |
| Mutation testing (Stryker) for `domain` | Extra assurance for chord logic once it is stable                            |
