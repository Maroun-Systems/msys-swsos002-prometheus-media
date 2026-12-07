# Changelog

## 0.4.0 - 2026-12-06

First public release, under the MIT License.

- `LICENSE` (MIT) and a public README; contributions are closed for now (no changes, issues or pull requests are accepted or processed).
- The first-account command takes the owner's email from `BOOTSTRAP_OWNER_EMAIL`; it no longer accepts only one fixed address.
- docs/MEDIA.md describes a generic deployment (any container host and PostgreSQL 16 or newer) instead of one server.

## 0.3.0 - 2026-11-16

The sign-in is back, with password and authenticator code. The 0.2.0 no-login exception ends here.

- Sign-in with password and the required authenticator code, uncommented from 0.1.0: Iniciar sesión, Seguridad, Acceso (one-time access link), the account menu, BetterAuth with public sign-up refused.
- The route guard (`src/proxy.ts`) and its written list of open routes; every page sends to sign-in and every internal route refuses without a session. Descargas, its actions and the file route check the account, its profile and its code on the server.
- PostgreSQL returns for the account and its sign-in only. New migration `0000_pmedia_base` with the sign-in tables and the access links; the 0.1.0 migration (never applied) is kept unused in `database/unused-0.1.0/`. The downloads stay in the server's memory.
- Required settings again: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`. Health answers 503 when the database does not answer.
- Host commands back: migrations, the first owner, an access link, the authenticator reset.
- The check: PostgreSQL 16 service, the migration and the gate test against the built server in place of the 0.2.0 smoke test.

## 0.2.0 - 2026-11-15

The core app only. Nothing is deleted: each piece stays in the code as comments, marked as outside the core app since 0.2.0 (docs/MEDIA.md, section 7).

- One screen, Descargas. The download queue lives in the server's memory (`src/lib/queue.ts`); a restart empties the list and removes the earlier run's files.
- No database and no login. Commented out: PostgreSQL and its schema, the database queue and store, sign-in with the authenticator code, accounts and profiles, access links, the route guard and its open-route list, Cuentas, Registro and its record, Acerca, and the host commands that served them. Their routes answer 404.
- No setting is required; `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are no longer read.
- No login, as the owner's recorded exception for this release.
- The walk runs without a database; the gate test is commented out; the check adds a smoke test of the built server.

## 0.1.0 - 2026-11-14

First release (docs/MEDIA.md), for internal testing.

- Descargas: paste an address, choose video (MP4 up to a height) or audio (MP3, M4A, Opus), and download. A queue with state and progress, cancel, repeat, remove, and the finished file saved from the browser. Files stay on the server 24 hours by default, then they are deleted.
- Before downloading, the server refuses lists, live streams, DRM-protected content, sites that ask for a sign-in, and addresses on private or internal networks.
- Engine: yt-dlp 2026.10.26, Deno 2.9.8 and FFmpeg, pinned in the image and checked against their published SHA-256.
- Sign-in with password and the required authenticator code, public sign-up closed, accounts created by the owner with one-time access links, two profiles (Propietario, Uso), every change in the record.
- The gate: a written list of what answers before sign-in, a route guard over every page and `/api`, and a test that calls every route with no credential.
- Acerca: how it works, the rule of use, tool versions, limits and disk space.
- Host commands: migrations, the first owner, an access link, the authenticator reset.
- Migration `0000_pmedia_base`.
