# Prometheus Media

A self-hosted tool that downloads video and audio from public web addresses and hands the file to the browser. Paste an address, choose video (MP4) or audio (MP3, M4A or Opus), and save the finished file. It refuses lists, live streams, DRM-protected content, sites that ask for a sign-in, and addresses on private networks. One owner account, with a password and a required authenticator code.

Built on yt-dlp, Deno and FFmpeg, pinned in the image. Next.js, BetterAuth and PostgreSQL (for the account only). Spanish interface.

Full description, rules, settings and deploy notes: [docs/MEDIA.md](docs/MEDIA.md).

**Rule of use:** download only what you have the right to keep (your own content, public domain, a free license, or permission from whoever holds the rights). Each person answers for what they download.

Branches: `incubation` → `beta` → `main`. Tags are the version and nothing else (`v0.4.0`).

On GitHub, every push to `incubation`, `beta` or `main` runs the Check workflow (`.github/workflows/check.yml`): the type check and lint against this repository's lockfile, the product walk with the pinned yt-dlp, Deno and FFmpeg (`npm run check:media`), the build (`next build`), the migration and the gate test against the built server on a throwaway PostgreSQL, and the Docker image with its tools.

## License

MIT, see [LICENSE](LICENSE). Part of Maroun Systems' open-source series, beside [Global Time Atlas](https://github.com/Maroun-Systems/msys-swsos001-time-atlas) and [EasyFlowy](https://github.com/Maroun-Systems/msys-swsos004-easyflowy).

## Contributions

Contributions are closed for now: no changes, issues or pull requests are accepted or processed. You are free to fork the code under the MIT License.
