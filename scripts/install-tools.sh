#!/bin/sh
# Installs the two pinned download tools (docs/MEDIA.md, section 3):
# yt-dlp, the official standalone Linux build (it carries its own YouTube
# scripts, so nothing is fetched at run time), and Deno, the JavaScript
# runtime yt-dlp uses for YouTube. Each file is checked against the SHA-256
# its project publishes; a mismatch stops the install. FFmpeg comes from the
# distribution's packages, installed by the caller. Used by the Dockerfile
# and by the GitHub check, so both run the same versions.
#
# Usage: sh scripts/install-tools.sh <destination directory>
# Requires: curl, unzip, sha256sum, an x86_64 Linux host.
set -eu

YTDLP_VERSION=2026.10.26
YTDLP_SHA256=767ba9dce7052aa196f8b12652f433d76de128ba168966fa84b6394d5e6c6795
DENO_VERSION=2.9.8
DENO_SHA256=e890975bc2549807bbcc0b584ffafda72cc7c93349dd99c80483dd784f6c4609

dest=${1:?destination directory required}
if [ "$(uname -m)" != "x86_64" ]; then
  echo "install-tools: only x86_64 is pinned; found $(uname -m)" >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

curl -fsSL -o "$work/yt-dlp" \
  "https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp_linux"
echo "${YTDLP_SHA256}  $work/yt-dlp" | sha256sum -c -

curl -fsSL -o "$work/deno.zip" \
  "https://github.com/denoland/deno/releases/download/v${DENO_VERSION}/deno-x86_64-unknown-linux-gnu.zip"
echo "${DENO_SHA256}  $work/deno.zip" | sha256sum -c -
unzip -q "$work/deno.zip" -d "$work"

install -d "$dest"
install -m 0755 "$work/yt-dlp" "$dest/yt-dlp"
install -m 0755 "$work/deno" "$dest/deno"
echo "install-tools: yt-dlp ${YTDLP_VERSION} and Deno ${DENO_VERSION} in ${dest}"
