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

| Command          | What it does                                                                  |
| ---------------- | ----------------------------------------------------------------------------- |
| `make dev`       | Run the app locally against the fake GitHub                                   |
| `make lint`      | EditorConfig, Prettier, ESLint, markdownlint, Ruff                            |
| `make typecheck` | TypeScript and mypy                                                           |
| `make arch`      | Architecture import rules (dependency-cruiser)                                |
| `make test`      | Vitest, speed checks and pytest, with coverage                                |
| `make build`     | Production build                                                              |
| `make e2e`       | End-to-end tests on iPhone (WebKit) and desktop (Chromium)                    |
| `make check`     | lint, typecheck, arch, test and build: run before every push                  |
| `make ci`        | check and e2e, as CI runs them (CI also runs actionlint, gitleaks, npm audit) |
| `make fix`       | Fix formatting and lint problems                                              |

## Configuration

The server reads these variables at each request. When one is missing or malformed (a short password or secret, a
repository not written `owner/name`), the request fails and the Vercel logs say `Accords settings are missing or wrong`
with its name. A token GitHub refuses (expired, or without the songs repository) shows as `github_refused` instead (see
below).

`.env.example` lists them. For a local run against the real songs, copy it to `.env.local` (ignored by git), set
`GITHUB_BRANCH=preview` and run `npm run dev`. `make dev` ignores `.env.local` and always uses the fake GitHub.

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
Preview deployments (one for every push to a branch other than `main`) use `GITHUB_BRANCH=preview`, a branch of
`accords-songs` that can be reset from `main` at any time, so trying a pull request never changes the real songs.

## Setup

Done once, on github.com and vercel.com; the full list is in [docs/PLAN.md § 9](docs/PLAN.md#9-one-time-setup-15-minutes-done-by-me-on-githubcom-and-vercelcom).

1. Create the private `accords-songs` repository with the songs, and a `preview` branch.
2. Create the fine-grained GitHub token: **Repository access → Only select repositories** → `accords-songs` (the form
   starts on _Public repositories_, and a token left on it gets 404 for the private songs), **Permissions → Contents:
   Read and write**, the longest expiration offered.
3. Import this repository as a Vercel project (Hobby plan). Its first deployment has no variables yet, so it fails at
   every request.
4. Add the variables above under **Settings → Environment Variables**: `GITHUB_BRANCH=main` for Production, `preview`
   for Preview. Then **Deployments** → the production deployment → **⋯ → Redeploy**, so it reads them.
5. **iPhone**: open the app's address in Safari → Share → **Add to Home Screen**, open it from there and log in.
6. **Desktop**: open the same address and log in. Chrome and Edge can install it as an app window (optional).

## Renewing the GitHub token

Fine-grained tokens expire. When the token has expired, or cannot reach the songs, the app says **Check the app's GitHub
settings**. Press **Refresh**, then look at the Vercel logs (**Project → Logs**; Hobby keeps them about an hour):
`github_refused` with

- `"github":401`: the token expired, or is wrong;
- `"github":404`: no access to the repository, or `GITHUB_REPO` or `GITHUB_BRANCH` names one that does not exist;
- `"github":403`: no permission on its contents (or read only, on a save).

The songs on each device stay, and changes wait. Editing the existing token's access on GitHub keeps its value, so
Vercel needs no change; only a regenerated token needs the steps below.

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens** → the token →
   **Regenerate token**, with the longest expiration offered (same repository and permission). The old token stops
   working at once, so do steps 2 and 3 right away.
2. Vercel → **Project → Settings → Environment Variables** → `GITHUB_TOKEN` → **Edit**, paste the new token for
   Production and Preview, save.
3. Vercel → **Deployments** → the latest production deployment → **⋯ → Redeploy**, so it reads the new token. Open
   previews keep the old one until their branch gets a new push.
4. Open the app, or bring it back to the screen, or press **Refresh** in the library: the waiting changes are sent.

## Rollback

- **The app**: Vercel → **Deployments** → the production deployment before the current one → **⋯ → Instant Rollback**
  (on Hobby, only that one). Production then stays on it: new deployments, a **Redeploy** too, no longer take its
  address until one is promoted (**⋯ → Promote**) once the fault is fixed. A deployment keeps the variables it was
  built with, so rolling back past a token renewal or a `SESSION_SECRET` change brings the old value back. The
  installed app offers **Reload** when it is next opened or comes back to the screen.
- **A song**: every change is a commit in `accords-songs`, so an old version can be brought back from its history on
  GitHub (or with `git revert`); each device takes it at its next sync (when the app opens or comes back to the screen,
  or on **Refresh**).
- **Log out every device**: change `SESSION_SECRET` (or `APP_PASSWORD`) on Vercel and redeploy.

## Song files

Plain UTF-8 text, the file name `Artist - Title.txt`. Optional first lines `Key: Am`, `Capo: 2` and `Tags: …`, then the
song: chords on their own lines over the words. The one-time repair of the old files (encodings, names, tags) is in
`scripts/songs_prep/`, described in [docs/SONGS-MIGRATION.md](docs/SONGS-MIGRATION.md).

Real songs never go into this repository: it is public, and the lyrics are not ours. Tests use invented lyrics and
public-domain songs.
