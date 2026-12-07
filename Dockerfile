# Prometheus Media (docs/MEDIA.md, section 3). Node 22.23.4 on Debian 13,
# pinned by digest: yt-dlp and Deno need glibc, so the image is not Alpine.
FROM node:22.23.4-trixie-slim@sha256:be1e2a3dc2c4fd68cdfadad2a696a280e0d2749098bee509230174d72fb768c6 AS base
ENV NEXT_TELEMETRY_DISABLED=1

# Dependencies, from this repository's lockfile.
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev

# The production build.
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# The running image: the build, the host commands (migrations, first
# owner, access link, two-factor reset) and the three tools.
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PMEDIA_DATA_DIR=/app/data
COPY scripts/install-tools.sh /tmp/install-tools.sh
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl unzip ffmpeg \
 && sh /tmp/install-tools.sh /usr/local/bin \
 && apt-get purge -y curl unzip \
 && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/* /tmp/install-tools.sh \
 && groupadd --system --gid 1001 pmedia \
 && useradd --system --uid 1001 --gid pmedia --home-dir /app/data --no-create-home pmedia \
 && mkdir -p /app/data \
 && chown pmedia:pmedia /app/data
WORKDIR /app
COPY --from=builder --chown=pmedia:pmedia /app ./
USER pmedia
EXPOSE 3000
CMD ["node", ".next/standalone/server.js"]
