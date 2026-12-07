import path from "node:path";

/* Settings (docs/MEDIA.md, section 4). DATABASE_URL, BETTER_AUTH_SECRET
   and BETTER_AUTH_URL are required; the rest fall back to their default
   when missing or out of range. */

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing configuration: ${name}`);
  return value;
}

function whole(name: string, fallback: number, min: number, max: number) {
  const raw = process.env[name]?.trim();
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const value = Number(raw);
  return value >= min && value <= max ? value : fallback;
}

export const env = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get secret() {
    const value = required("BETTER_AUTH_SECRET");
    if (value.length < 32)
      throw new Error("BETTER_AUTH_SECRET requires at least 32 characters");
    return value;
  },
  get origin() {
    const value = required("BETTER_AUTH_URL");
    const url = new URL(value);
    /* Plain http is accepted in production only on this machine's own
       loopback, which is where the gate test runs the built server. */
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if (
      url.origin !== value ||
      !["https:", "http:"].includes(url.protocol) ||
      (process.env.NODE_ENV === "production" && url.protocol !== "https:" && !loopback)
    )
      throw new Error(
        "BETTER_AUTH_URL must be a canonical origin, HTTPS in production",
      );
    return url.origin;
  },
  /* Where downloads are written while they wait to be taken, and the
     tools' cache. Absolute in the image (/app/data). */
  get dataDir() {
    /* A folder chosen at run time, not a source file: the build must not
       trace it into the server bundle. */
    return path.resolve(/*turbopackIgnore: true*/ process.env.PMEDIA_DATA_DIR?.trim() || "data");
  },
  /* Hours a finished file stays on the server before it is deleted. */
  get keepHours() {
    return whole("PMEDIA_KEEP_HOURS", 24, 1, 720);
  },
  /* Largest single file yt-dlp may download, in MB. */
  get maxFileMb() {
    return whole("PMEDIA_MAX_FILE_MB", 4096, 10, 65536);
  },
  /* A download does not start when the data disk has less free space. */
  get minFreeMb() {
    return whole("PMEDIA_MIN_FREE_MB", 2048, 0, 1048576);
  },
  /* Downloads that run at the same time. */
  get concurrency() {
    return whole("PMEDIA_CONCURRENCY", 1, 1, 4);
  },
};
