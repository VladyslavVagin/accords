# Accords

A songbook for guitar: lyrics with chords, on the iPhone home screen and on a desktop. The songs are plain `.txt` files in
a private GitHub repository; the app keeps a copy on each device, so it opens and plays without internet, and sends changes
back when it can.

- Search while typing (title, artist, lyrics, small typos), filters by artist, key, tags and favorites
- Chords drawn over the words, transpose, capo, text size, fit to width, auto-scroll with the screen kept on
- Edit as text, or create a song in chord mode by tapping letters
- Two panes and keyboard shortcuts on a desktop
- One password, no accounts; the GitHub token stays on the server

How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Plan and screens: [docs/PLAN.md](docs/PLAN.md).
Tests and checks: [docs/QUALITY.md](docs/QUALITY.md).

## Quick start

Needs Node.js 24, Python 3.13 (for the song scripts and their checks) and `make`.

```sh
make install   # packages, Playwright browsers, Python dev tools
make dev       # the app at http://localhost:3000 against a fake GitHub with sample songs
```

Log in with the password `dev-password`. No real token is needed: `make dev` runs a fake GitHub server on port 3001.

## Commands

| Command          | What it does                                                 |
| ---------------- | ------------------------------------------------------------ |
| `make dev`       | Run the app locally against the fake GitHub                  |
| `make lint`      | EditorConfig, Prettier, ESLint, markdownlint, Ruff           |
| `make typecheck` | TypeScript and mypy                                          |
| `make arch`      | Architecture import rules (dependency-cruiser)               |
| `make test`      | Vitest, speed checks and pytest, with coverage               |
| `make build`     | Production build                                             |
| `make e2e`       | End-to-end tests on iPhone (WebKit) and desktop (Chromium)   |
| `make check`     | lint, typecheck, arch, test and build: run before every push |
| `make ci`        | check and e2e: everything CI runs                            |
| `make fix`       | Fix formatting and lint problems                             |

## Configuration

The server reads these variables and refuses to start with a clear message if one is missing.
`.env.example` lists them; for a local run against the real songs, copy it to `.env.local` (ignored by git).

| Name             | Example                       | What                                                               |
| ---------------- | ----------------------------- | ------------------------------------------------------------------ |
| `GITHUB_TOKEN`   | `github_pat_…`                | Fine-grained token, only `accords-songs`, Contents: Read and write |
| `GITHUB_REPO`    | `<github-user>/accords-songs` | Songs repository                                                   |
| `GITHUB_BRANCH`  | `main`                        | Branch: `main` in Production, `preview` in Preview                 |
| `SONGS_FOLDER`   | _(empty)_                     | Optional sub-folder of the songs                                   |
| `GITHUB_API_URL` | `https://api.github.com`      | Default; tests point it to the fake GitHub                         |
| `APP_PASSWORD`   | 12+ random characters         | The login password                                                 |
| `SESSION_SECRET` | 32+ random characters         | Signs the login cookie                                             |

On Vercel, add them under **Project → Settings → Environment Variables**, the token and secrets as **Sensitive**.
Preview deployments (one for every pull request) use `GITHUB_BRANCH=preview`, a branch of `accords-songs` that can be
reset from `main` at any time, so trying a pull request never changes the real songs.

## Setup

Done once, on github.com and vercel.com; the full list is in [docs/PLAN.md § 9](docs/PLAN.md#9-one-time-setup-15-minutes-done-by-me-on-githubcom-and-vercelcom).

1. Import this repository as a Vercel project (Hobby plan) and add the variables above.
2. Create the private `accords-songs` repository with the songs, and a `preview` branch.
3. Create the fine-grained GitHub token: only `accords-songs`, **Contents: Read and write**.
4. **iPhone**: open the app's address in Safari → Share → **Add to Home Screen**, open it from there and log in.
5. **Desktop**: open the same address and log in. Chrome and Edge can install it as an app window (optional).

## Renewing the GitHub token

Fine-grained tokens expire. When the token has expired the app says **GitHub is not answering**, and the Vercel logs
(**Project → Logs**) show `github_unavailable` with `"github":401`. The songs on each device stay, and changes wait.

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens** → the token →
   **Regenerate token**, with the longest expiration offered (same repository and permission).
2. Vercel → **Project → Settings → Environment Variables** → `GITHUB_TOKEN` → **Edit**, paste the new token for
   Production and Preview, save.
3. Vercel → **Deployments** → the latest production deployment → **Redeploy**, so it reads the new token.
4. Open the app and press **Refresh** in the library, or wait for its next sync: the waiting changes are sent.

## Rollback

- **The app**: Vercel → **Deployments** → an earlier production deployment → **Promote to production**. It takes a
  moment; an open app offers **Reload** once it sees the version.
- **A song**: every change is a commit in `accords-songs`, so an old version can be brought back from its history on
  GitHub (or with `git revert`); the devices take it at their next sync.
- **Log out every device**: change `SESSION_SECRET` (or `APP_PASSWORD`) on Vercel and redeploy.

## Song files

Plain UTF-8 text, the file name `Artist - Title.txt`. Optional first lines `Key: Am`, `Capo: 2` and `Tags: …`, then the
song: chords on their own lines over the words. The one-time repair of the old files (encodings, names, tags) is in
`scripts/songs_prep/`, described in [docs/SONGS-MIGRATION.md](docs/SONGS-MIGRATION.md).

Real songs never go into this repository: it is public, and the lyrics are not ours. Tests use invented lyrics and
public-domain songs.
