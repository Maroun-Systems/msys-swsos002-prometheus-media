# Prometheus Media

A self-hosted tool that downloads video and audio from public web addresses and hands the file to the browser. Open source under the MIT License (see `LICENSE`), part of Maroun Systems' open-source series beside Global Time Atlas and EasyFlowy. This document describes release 0.4.0.

## Executive brief

**Step 1: Home `Maroun-Systems/msys-swsos002-prometheus-media`, MIT. It runs on its owner's own server: one application container and one PostgreSQL database, reached through the owner's own hostname.**

**Step 2: The core app only, behind a sign-in with password and authenticator code. Everything else built in 0.1.0 is commented out in the code, not deleted (section 7).**

**Step 3: One screen, Descargas. Paste an address, choose video (MP4 up to a chosen height) or audio (MP3, M4A or Opus), press Descargar. The server downloads it in a queue with progress; then Guardar archivo hands the file to the browser.**

**Step 4: Before downloading, the server reads the address and refuses a list, a live stream, content protected with DRM, a site that asks for a sign-in, and any address on a private or internal network.**

**Step 5: The engine is three outside programs, pinned in the image: yt-dlp 2026.10.26, Deno 2.9.8 (the JavaScript runtime yt-dlp needs for YouTube) and FFmpeg from Debian 13. The app must be built from the root `Dockerfile`; a buildpack build (such as Nixpacks) has none of the three.**

**Step 6: The queue lives in the server's memory; PostgreSQL holds only the account and its sign-in. A finished file stays on the server 24 hours by default, then it is deleted. A restart empties the list and removes the files of the earlier run.**

**Step 7: One owner account, created on the server with the email the owner chooses, password plus required authenticator code. Every page sends to sign-in and every internal route refuses without them.**

**Test 1: Every push to `incubation`, `beta` or `main` runs the GitHub check: type check, lint, the product walk with real downloads from a local test clip, the build, the migration and the gate test against the built server on a throwaway PostgreSQL, and the Docker image with its tools.**

**Test 2: Once deployed (section 3), the owner signs in, turns on the authenticator code, pastes the address of a video they have the right to keep, downloads it as video and as audio, and saves both files.**

## 1. Scope

What it is:

- A web app on the owner's own server that downloads one item at a time from a public address and keeps it until it is saved to a device.
- A queue that shows each download's state and progress.

What it is not, in this release:

- It does not download lists, live streams or anything that needs a sign-in on the other site. It uses no cookies or accounts of other sites.
- It does not bypass protection: content protected with DRM is refused, and no option to change that exists.
- It has one account, the owner's: no other accounts, no public sign-up, no public API and no MCP server.

## 2. References and how this compares

Researched 2026-11-14 before design. Sources in section 14.

| Practice | Where it comes from | Here |
|---|---|---|
| Build on yt-dlp and FFmpeg; do not write an extractor | Every maintained tool in this space (Parabolic, Stacher, VidBee) is a front end over yt-dlp and FFmpeg | Same: yt-dlp and FFmpeg, pinned, called through their command lines |
| A JavaScript runtime is required for YouTube since yt-dlp 2025.11.12; Deno is the default and the recommended one; the official Linux build carries its own player scripts | yt-dlp's EJS documentation | Deno 2.9.8 in the image; the official `yt-dlp_linux` build; no remote script download at run time |
| Ad-funded converter sites copy the content on their own servers and carry malicious advertising | Sites such as Y2Mate | No ads, no outside services; the server is the owner's |
| The tool that held its ground did what a browser does and broke no encryption | The youtube-dl takedown of 2020 and its reinstatement after the EFF's letter; a German court ruled the other way in 2017 | DRM refused by yt-dlp's default, which no option here changes |
| A desktop app meets Smart App Control on Windows | Microsoft's Smart App Control documentation; unsigned programs are blocked | A web app on a server: nothing to install on the workstation |

## 3. Where it runs

- **Host:** any x86_64 server that runs containers, behind the owner's own hostname with HTTPS.
- **Branches:** `incubation` → `beta` → `main`; tags are the version and nothing else (`v0.4.0`).
- **Two services:** the application container (one replica: the queue and a cancel live in the one process) and a PostgreSQL database, for the account and its sign-in only.
- **Network placement:** the server downloads from the internet itself. The address guard refuses private and internal addresses before anything is fetched (section 8); a site that redirects to a private address afterwards is not caught by the guard, so the host's own placement is the second line.

### Build and start

- **Build type: Dockerfile** (root `Dockerfile`, context `.`), not Nixpacks. yt-dlp and Deno need glibc, and the three tools are installed by the Dockerfile; a Nixpacks build runs the app with none of them, so every download would fail.
- **Base image:** `node:22.23.4-trixie-slim`, pinned by digest. Node 22.23.4 is also pinned in `.nvmrc` and `engines`.
- **Tools:** `scripts/install-tools.sh` downloads yt-dlp 2026.10.26 (`yt-dlp_linux`) and Deno 2.9.8 from their GitHub releases and checks each against its published SHA-256; a mismatch stops the build. The builder needs outbound HTTPS to github.com. FFmpeg comes from Debian's packages. The same script installs the same versions on GitHub for the check. x86_64 only.
- **Start:** `node .next/standalone/server.js`, as user `pmedia` (uid 1001), on `0.0.0.0:3000`.
- **Data folder:** `/app/data` (`PMEDIA_DATA_DIR`), writable by uid 1001: files waiting to be saved and yt-dlp's cache. Temporary only; it works inside the container. A mounted volume must be writable by uid 1001.
- **Health:** `GET /api/health` answers `{"status":"ok"}` (200), or `{"status":"unavailable"}` (503) when the database does not answer, and nothing else (section 9).

### When a site stops working

Sites change often, and yt-dlp follows them with new releases. A new yt-dlp is a new pin in `scripts/install-tools.sh` and a new version of Prometheus Media: pushed, checked, then deployed by the owner. The app never updates its own tools.

### Deploying it

1. Create a PostgreSQL database, version 16 or newer.
2. Build the application from the root `Dockerfile` and give it the required settings (section 4): `DATABASE_URL`, `BETTER_AUTH_SECRET` (generated on the server, never shared) and `BETTER_AUTH_URL` (the public HTTPS origin).
3. Apply the migrations and create the owner account with the host commands below. One-time values are set for the command only and never left in the app's settings.
4. Start the app and check `GET /api/health` answers 200 and `/descargas` sends to sign-in.
5. Print a one-time access link for the owner (`npm run access:link`), set the password through it, turn on the authenticator code in Seguridad and run Test 2.

### Host commands

- **PostgreSQL:** 16 or newer; nothing in the schema needs a newer version.
- **Migrations:** `database/migrations` (one migration, `0000_pmedia_base`: the sign-in tables and the access links), applied by `npm run db:migrate`, which refuses to run without `PMEDIA_RUN_MIGRATIONS=YES` and `DATABASE_URL`.
- **Runtime grants:** `database/runtime-grants.sql`, for a runtime role separate from the owner of the schema.
- **First account:** `npm run owner:create` with `PMEDIA_BOOTSTRAP_OWNER=YES`, `BOOTSTRAP_OWNER_EMAIL` (the owner's email), `BOOTSTRAP_OWNER_NAME` and `BOOTSTRAP_OWNER_PASSWORD` (12 to 128 characters). It refuses a database that already has an account.
- **Access link for the first sign-in:** `npm run access:link` with `PMEDIA_ACCESS_LINK=YES` and `ACCESS_EMAIL` prints a one-time link valid 72 hours; setting the password through it replaces the bootstrap password and signs the account out everywhere.
- **Lost authenticator:** `npm run two-factor:reset` with `PMEDIA_RESET_TWO_FACTOR=YES` and `RESET_EMAIL`, on the owner's word.
- The image holds these commands (`/app`, run with the container's own environment).

## 4. Settings

Values are never written here.

| Kind | Names |
|---|---|
| Required | `DATABASE_URL`, `BETTER_AUTH_SECRET` (32 characters or more), `BETTER_AUTH_URL` (the public origin; https wherever the image runs, since it sets `NODE_ENV=production` at every stage) |
| Optional, defaults in code | `PMEDIA_KEEP_HOURS` (hours a finished file stays, default 24, 1 to 720), `PMEDIA_MAX_FILE_MB` (largest file, default 4096), `PMEDIA_MIN_FREE_MB` (a download does not start below this free space, default 2048), `PMEDIA_CONCURRENCY` (downloads at once, default 1, at most 4), `PMEDIA_TIMEZONE` (default `America/Costa_Rica`) |
| Set by the image | `PMEDIA_DATA_DIR` (`/app/data`), `PORT`, `HOSTNAME`, `NODE_ENV` |
| One-time, host only | `PMEDIA_RUN_MIGRATIONS`, `PMEDIA_BOOTSTRAP_OWNER`, `BOOTSTRAP_OWNER_EMAIL`, `BOOTSTRAP_OWNER_NAME`, `BOOTSTRAP_OWNER_PASSWORD`, `PMEDIA_ACCESS_LINK`, `ACCESS_EMAIL`, `PMEDIA_RESET_TWO_FACTOR`, `RESET_EMAIL` |

No external credential is needed: no email provider, no storage bucket, no AI provider.

## 5. Data

PostgreSQL holds the account and its sign-in (BetterAuth's `user`, `account`, `session`, `verification`, `rate_limit`, `two_factor`) and the one-time access links (`pmedia_access_links`, the SHA-256 of each token only). The downloads are not in it: each download lives in the server's memory while the server runs: address, choice, what the site said (site, id, title, author, length), state (`queued`, `running`, `done`, `failed`, `canceled`, `expired`), progress, the reason of a failure, the file's name and size, and when it was asked, started, finished and will be deleted. The list keeps the latest 200.

Each file waits in `<data>/jobs/<download id>/` until it is deleted.

The 0.1.0 migration also created a downloads table and the record. It was never applied anywhere; it is kept, unused, in `database/unused-0.1.0/`, and those two tables stay as comments in `src/lib/db/schema/index.ts` (section 7).

## 6. Look

Spanish, charcoal and ember, light and dark following the device. The mark is a flame from the icon set until the owner gives the product its own.

## 7. The screen, and what is commented out

| Screen | What it does |
|---|---|
| Iniciar sesión (`/login`) | Email, password, then the authenticator code |
| Seguridad (`/seguridad`) | Turning on the authenticator code (required before anything else) and new backup codes |
| Acceso (`/acceso`) | The password set through a one-time access link |
| Descargas (`/descargas`, the home) | The request (address, video or audio, quality or format) and the list, newest first: title, address, choice, site, author, length, size, state, progress bar while running, the reason of a failure, the deletion time. Actions: Guardar archivo, Cancelar, Eliminar archivo, Repetir |

While a download of the list is waiting or running, the open page refreshes itself every 2 seconds and says so; it stops when none is left. That runs in the browser tab, not on the server.

The rule of use, on Descargas: download only what you have the right to keep (your own content, public domain, a free license, or permission from whoever holds the rights). Each person answers for what they download.

Limit: 20 downloads waiting or running at once.

### Commented out, not deleted (since 0.2.0)

Since 0.2.0 everything outside the core app stays in the code as comments, each marked as outside the core app since 0.2.0. A route whose screen is commented out answers 404 once signed in. The sign-in, its database, access links and the route guard came back in 0.3.0.

| Piece | Where it stays |
|---|---|
| The downloads table and the record in the database, and their grants | `src/lib/db/schema/index.ts`, `database/runtime-grants.sql`, `database/unused-0.1.0/` |
| The download store and queue on the database | `src/lib/downloads.ts`, `src/lib/runner.ts` (replaced by `src/lib/queue.ts`) |
| The second profile (Uso) and account management from the app | `src/lib/roles.ts`, `src/lib/access.ts` |
| Cuentas, Registro and its record, Acerca | `src/app/cuentas/`, `src/app/registro/`, `src/app/acerca/`, `src/lib/queries.ts`, `src/lib/audit.ts` |
| The 0.1.0 product walk on PostgreSQL | `scripts/check-media-db.ts` |

## 8. How a download runs

1. **Request.** The server checks the choice and the address:
   - only `http` or `https`, at most 2048 characters, no user or password in it;
   - the name resolves, and every address it resolves to is public. Loopback, private ranges (10/8, 172.16/12, 192.168/16, 100.64/10), link-local, documentation and multicast ranges, `localhost`, names ending in `.local`, `.internal` or `.lan`, and names without a dot are refused, in IPv4 and IPv6.

   Then the download joins the queue as `queued`.
2. **Start.** The queue takes the oldest waiting download. At most `PMEDIA_CONCURRENCY` run at once.
3. **Space.** Below `PMEDIA_MIN_FREE_MB` free on the data disk, the download fails with that reason.
4. **Read.** yt-dlp reads the address without downloading (`--dump-single-json`). A list, a live stream or content whose formats are all DRM-protected is refused; the site, id, title, author and length are kept, so the list shows the title while downloading.
5. **Download.** yt-dlp runs with:
   - its own config files ignored, playlists never expanded, no remote scripts;
   - the cache on the data disk, Deno as the runtime;
   - the chosen format: for video, the best video and audio within the height, H.264 and AAC preferred, joined and remuxed into MP4; for audio, the best audio converted to the format;
   - metadata embedded, the size limit, three retries;
   - safe file names: the title cut to 150 bytes plus the site's id.

   The address is the last argument, after `--`. No shell is involved, and the program gets a minimal environment with none of the app's settings.
6. **Progress.** yt-dlp prints its progress on its own lines; the server keeps it at most once a second. Joining and converting show as Procesando.
7. **End.** The largest finished file in the folder is the result: `done`, with name, size and deletion time. A non-zero exit is `failed` with a sentence a person can act on, followed by yt-dlp's own error line. More than 3 hours is `failed`.
8. **Cancel.** The download is marked `canceled` first; then the program and everything it started (its process group) get a stop signal, and a forced stop 5 seconds later if still running. The folder is removed.
9. **Saving the file.** `/api/descargas/<id>`, for the signed-in owner with the code on, streams the file to the browser with its name, while it is `done` and before its deletion time.
10. **Cleanup.** At server start, after each download, and when someone opens Descargas: files past their time are deleted and their downloads become `expired`; folders that belong to no download in memory are removed. At server start the list is empty, so every folder of the earlier run is removed.

## 9. The gate

- **Model:** no public API. `/api` holds the app's internal routes for its own screens. No MCP server.
- **Gate:** the app's own sign-in with its authenticator code, required for the account.
- **Dataflow:** everyone reaches the app through the owner's hostname, over HTTPS.

The route guard (`src/proxy.ts`) refuses every request without a session cookie except the written list below: a page goes to `/login`, anything under `/api` gets 401. Every page, action and internal route then checks the session, the profile and the code on the server; a cookie alone gets nothing.

The written list (`src/lib/open-routes.ts`, the one source for the guard and its test):

| Route | Reason | Returns |
|---|---|---|
| `/login` | The sign-in page itself | The sign-in form, titled "Iniciar sesión", no product name |
| `/acceso` | Where a one-time access link sets a password | The password form for a valid link, or the notice that the link is not valid |
| `/api/auth/*` | BetterAuth's sign-in endpoints, which must answer before a session exists | BetterAuth's own answers; sign-up is refused with 403 |
| `/api/health` | Health for the host and its proxy | `{"status":"ok"}` (200) or `{"status":"unavailable"}` (503) |
| `/_next/static/*` | The compiled scripts and styles the sign-in pages load | Static build files |

Nothing on the list names the product, an instance or a version. The test that proves it is section 11.

## 10. Accounts and security

- **Sign-in:** BetterAuth email and password.
  - Public sign-up is refused at the route and in configuration.
  - Sign-in is rate limited per address through `CF-Connecting-IP` (the app expects to sit behind Cloudflare), with the limits stored in the database.
- **Authenticator code:**
  - Six digits every 30 seconds, ten encrypted backup codes.
  - No trusted devices: every sign-in asks for the code.
  - Required: an account without it reaches Seguridad and nothing else.
  - It cannot be turned off from the app.
- **Access links:** valid 72 hours, once; setting the password through one signs the account out everywhere; only the SHA-256 of the token is stored. Printed by the host command `npm run access:link`, on the owner's word.
- **Lost authenticator:** the host command `npm run two-factor:reset`, on the owner's word. It signs the account out; the account turns the code on again before it can download.
- **Server actions and the file route:** each checks the session, the profile and the code on the server before it touches the queue.
- **Downloads:** the address guard against private and internal networks (section 8); no shell, a minimal environment for the tools, the address after `--`, no DRM override, no cookies or accounts of other sites; stored file names cannot leave their folder; download ids are UUIDs only.
- **Container:** runs as uid 1001, not root.
- **Headers:** `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `X-Robots-Tag: noindex`; no `X-Powered-By`.

## 11. Tests

The GitHub check (`.github/workflows/check.yml`) runs on every push to a stage branch and every pull request:

1. `npm ci --include=dev` against this repository's lockfile.
2. `npm run typecheck`, `npm run lint`.
3. FFmpeg from the runner's packages, then `scripts/install-tools.sh`: the same yt-dlp and Deno as the image.
4. `npm run check:media` (`scripts/check-media.ts`) with `PMEDIA_CHECK=YES` and `PMEDIA_CHECK_TOOLS=YES`. It walks the rules of section 8 through the same functions the screen and the file route call. It makes a test clip with FFmpeg, serves it locally and downloads it through the real queue as MP4 and as MP3, takes the file, fails on a missing file, repeats it, cancels a slow download mid-way, removes a file, deletes an expired one and removes folders no download owns.
5. `npm run build`.
6. `npm run db:migrate` on the check's own PostgreSQL 16 service.
7. The gate test (`npm run check:gate`, `scripts/check-gate.ts`) against the built server: every page and route under `src/app` is called with no credential and must send to sign-in or refuse, except exactly what the written list says; a forged session cookie gets nothing; public sign-up is refused.
8. The image: `docker build` from the root `Dockerfile`, then yt-dlp, Deno and FFmpeg answer inside it as its own user, the data folder is writable and the server file is in place.

A red check means the release is not deployed until it is fixed.

Locally the same steps run inside the repository before a commit. Where the three tools cannot run (for example on Windows with Smart App Control), the walk marks the download steps as skipped; on GitHub they are required. The migration and the gate test run locally against PGlite through `@electric-sql/pglite-socket`, installed with `--no-save` and removed afterwards.

What no test covers yet: a real YouTube download. GitHub's machines cannot be relied on to reach YouTube; the first one is Test 2 on a deployed server.

## 12. Release order

- 0.1.0 (2026-11-14): the first build, with the database and the sign-in.
- 0.2.0 (2026-11-15): the core app, everything else commented out.
- 0.3.0 (2026-11-16): the sign-in with password and authenticator code back; PostgreSQL for the account only; the downloads stay in memory.
- 0.4.0 (2026-12-06): published under the MIT License; the owner's email is a setting of the first-account command, not part of the code.
- Contributions are closed for now: changes, issues and pull requests are not accepted or processed.

## 13. Not in this phase

Each is named so its absence is a decision, not a gap.

| Item | Why not now | What it needs |
|---|---|---|
| Reading the video first and offering its own formats | The format is chosen with the address | The owner's word |
| A public download site or a published image | The source is published; a hosted service is not | Not planned |
| Other accounts (the Uso profile, Cuentas) | One person uses it | The owner's word; the code is commented out (section 7) |
| Lists and channels | One item at a time keeps the queue and the disk bounded | A limit on items per list and the owner's word |
| Subtitles, thumbnails, chapters | Not asked for | The owner's word |
| Sign-in on other sites (cookies) | It would carry the owner's accounts on other sites into the server | Not planned |
| Updating the tools from inside the app | Breaks the pinned build: the running image would differ from the reviewed one | Not planned; a new pin is a new release (section 3) |
| ARM servers | The image is built for x86_64 | Checksums for the ARM builds in `scripts/install-tools.sh` |

## 14. Sources

- yt-dlp releases: https://github.com/yt-dlp/yt-dlp/releases (2026.10.26 and its `SHA2-256SUMS`, read 2026-11-14)
- yt-dlp, EJS (the JavaScript runtime requirement): https://github.com/yt-dlp/yt-dlp/wiki/EJS
- yt-dlp requires a JavaScript runtime (Gigazine, 2025-11-13): https://gigazine.net/gsc_news/en/20251113-yt-dlp-required-deno-javascript-runtime/
- Deno releases: https://github.com/denoland/deno/releases (v2.9.8 and its `.sha256sum`, read 2026-11-14)
- Node 22.23.4 trixie-slim image: https://hub.docker.com/_/node (digest read 2026-11-14)
- Parabolic, a yt-dlp front end: https://www.linuxfordevices.com/tutorials/linux/parabolic-gui-frontend-for-yt-dlp
- VidBee and Stacher comparison (published by VidBee): https://vidbee-landing.pages.dev/compare/stacher/
- Smart App Control: https://textslashplain.com/2026/04/28/smart-app-control/ and https://learn.microsoft.com/windows/apps/develop/smart-app-control/test-your-app-with-smart-app-control
- EFF, GitHub reinstates youtube-dl: https://www.eff.org/deeplinks/2020/11/github-reinstates-youtube-dl-after-riaas-abuse-dmca
- TorrentFreak, the reinstatement and the 2017 German ruling: https://torrentfreak.com/eff-and-githubs-support-for-youtube-rippers-is-bad-news-for-riaa-lawsuits-201121/
- Ley 6683 (WIPO Lex): https://www.wipo.int/wipolex/es/legislation/details/9150
