import { randomUUID } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { ZodError } from "zod";

/* Prometheus Media walked through the same functions the screen and the
   file route call (docs/MEDIA.md, section 11). The downloads live in
   memory; the sign-in in front of them is tested by scripts/check-gate.ts.
   The 0.1.0 walk with the downloads on PostgreSQL is kept, commented out,
   in scripts/check-media-db.ts.
   It refuses without PMEDIA_CHECK=YES. With the three tools present it
   downloads from a local test server through the real queue; with
   PMEDIA_CHECK_TOOLS=YES (as on GitHub) missing tools are a failure. A
   failed step exits with code 1. */

if (!process.env.PMEDIA_DATA_DIR)
  process.env.PMEDIA_DATA_DIR = path.join(os.tmpdir(), `pmedia-check-${randomUUID()}`);
const DATA_DIR = process.env.PMEDIA_DATA_DIR;

const failures: string[] = [];

function expect(condition: boolean, message: string) {
  console.log(`${condition ? "ok  " : "FAIL"} ${message}`);
  if (!condition) failures.push(message);
}

function skip(message: string) {
  console.log(`skip ${message}`);
}

async function main() {
  if (process.env.PMEDIA_CHECK !== "YES") throw new Error("PMEDIA_CHECK=YES required");

  const { UserError } = await import("../src/lib/errors");
  const files = await import("../src/lib/files");
  const media = await import("../src/lib/media");
  const queue = await import("../src/lib/queue");
  const tools = await import("../src/lib/tools");
  const guard = await import("../src/lib/url-guard");

  async function refuses(work: () => unknown, message: string) {
    try {
      await work();
      expect(false, message);
    } catch (error) {
      expect(error instanceof UserError || error instanceof ZodError, message);
    }
  }

  /* The pure rules: choices, progress, errors, addresses, file names. */
  expect(media.parseChoice({ kind: "video", quality: "720" }).quality === "720", "a video choice reads");
  expect(media.parseChoice({ kind: "audio", audio: "opus" }).format === "opus", "an audio choice reads");
  await refuses(() => media.parseChoice({ kind: "video", quality: "4320" }), "an unknown quality is refused");
  await refuses(() => media.parseChoice({ kind: "audio", audio: "flac" }), "an unknown audio format is refused");
  await refuses(() => media.parseChoice({ kind: "image" }), "an unknown kind is refused");
  expect(media.readProgress("pmedia-progress 512 1024 NA") === 50, "progress from the total");
  expect(media.readProgress("pmedia-progress 300 NA 1000") === 30, "progress from the estimate");
  expect(media.readProgress("pmedia-progress 2048 1024 NA") === 99, "progress never shows 100 before the end");
  expect(media.readProgress("pmedia-progress NA NA NA") === null, "no progress without sizes");
  expect(media.readProgress('[Merger] Merging formats into "x.mp4"') === "processing", "joining reads as processing");
  expect(media.readProgress("[youtube] abc: Downloading webpage") === null, "other lines are ignored");
  expect(
    media.explainFailure("ERROR: [x] abc: This video is DRM protected", "f").startsWith("Este contenido está protegido con DRM"),
    "a DRM error is explained",
  );
  expect(
    media.explainFailure("ERROR: Unsupported URL: https://x", "f").startsWith("Ese sitio o enlace no es compatible"),
    "an unsupported site is explained",
  );
  expect(
    media.explainFailure("ERROR: [y] abc: Sign in to confirm your age", "f").includes("no usa cuentas de otros sitios"),
    "a sign-in wall is explained",
  );
  expect(media.explainFailure("nothing", "Fallback.") === "Fallback.", "an unknown failure keeps the fallback");
  const args = media.downloadArgs("https://example.com/v", { kind: "video", format: "mp4", quality: "720" }, "/d");
  expect(args.at(-1) === "https://example.com/v" && args.at(-2) === "--", "the address comes last, after --");
  expect(
    args.includes("--ignore-config") && args.includes("--no-playlist") && !args.some((arg) => /unplayable|cookies|exec/.test(arg)),
    "config files off, playlists off, no DRM override, no cookies, no exec",
  );
  expect(args.includes("res:720,vcodec:h264,acodec:aac"), "the height limit and the H.264 preference");
  for (const address of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.0.10", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:192.168.1.1"])
    expect(guard.isPrivateAddress(address), `${address} is private`);
  for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])
    expect(!guard.isPrivateAddress(address), `${address} is public`);
  for (const [url, why] of [
    ["ftp://example.com/x", "another protocol"],
    ["http://localhost:3000/", "localhost"],
    ["http://intranet/", "a name without a dot"],
    ["http://10.0.0.5/a.mp4", "a private address"],
    ["http://[::1]/a", "the IPv6 loopback"],
    ["https://user:secret@example.com/", "credentials in the address"],
    ["not an address", "text that is not an address"],
  ] as const)
    await refuses(() => guard.checkUrl(url), `the address guard refuses ${why}`);
  expect((await guard.checkUrl("https://example.com/video")).hostname === "example.com", "a public address passes");
  expect(files.isId(randomUUID()) && !files.isId("../x"), "download ids are UUIDs only");
  for (const name of ["../x", "a/b", "..\\x", "a\\b", "..", ".", ""]) {
    let refused = false;
    try {
      files.storedPath(randomUUID(), name);
    } catch {
      refused = true;
    }
    expect(refused, `a stored name "${name}" cannot leave its folder`);
  }

  /* The queue refuses before anything is queued. */
  await refuses(
    () => queue.requestDownload({ url: "http://127.0.0.1:9/x.mp4", kind: "video", quality: "720" }),
    "a download from a private address is refused",
  );
  await refuses(() => queue.cancelDownload(randomUUID()), "an unknown download cannot be canceled");
  await refuses(() => queue.fileForDelivery("../x"), "a download id that is not a UUID is refused");
  expect((await queue.listDownloads()).rows.length === 0, "nothing was queued by refused requests");

  /* A folder left by an earlier run is removed at server start. */
  const leftover = randomUUID();
  await mkdir(files.jobDir(leftover), { recursive: true });
  await writeFile(path.join(files.jobDir(leftover), "left.bin"), "x");
  await queue.startRunner();
  expect(!existsSync(files.jobDir(leftover)), "a folder from an earlier run is removed at start");

  /* Real downloads through the queue, from a local test server. */
  const present = await tools.toolsPresent();
  if (!present) {
    if (process.env.PMEDIA_CHECK_TOOLS === "YES") expect(false, "yt-dlp, Deno and FFmpeg are installed");
    else skip("yt-dlp, Deno and FFmpeg are not installed here: the download steps run on GitHub");
  } else {
    const versions = await tools.toolVersions();
    console.log(`     tools: yt-dlp ${versions.ytdlp}; ${versions.deno}; ${versions.ffmpeg}`);
    const work = await mkdtemp(path.join(os.tmpdir(), "pmedia-media-"));
    const clip = path.join(work, "clip.mp4");
    const made = await tools.runTool(
      tools.TOOLS.ffmpeg,
      [
        "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", "testsrc=duration=3:size=320x240:rate=15",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
        "-movflags", "+faststart", clip,
      ],
      { timeoutMs: 120_000 },
    );
    expect(made.code === 0 && existsSync(clip), "FFmpeg makes the test clip");
    const clipSize = (await stat(clip)).size;
    const server = createServer((request, response) => {
      if (request.url === "/clip.mp4") {
        response.writeHead(200, { "content-type": "video/mp4", "content-length": clipSize });
        if (request.method === "HEAD") return response.end();
        createReadStream(clip).pipe(response);
      } else if (request.url === "/slow.mp4") {
        const total = 8 * 1024 * 1024;
        response.writeHead(200, { "content-type": "video/mp4", "content-length": total });
        if (request.method === "HEAD") return response.end();
        let sent = 0;
        const chunk = Buffer.alloc(32 * 1024);
        const timer = setInterval(() => {
          if (response.destroyed || sent >= total) {
            clearInterval(timer);
            if (!response.destroyed) response.end();
            return;
          }
          response.write(chunk);
          sent += chunk.length;
        }, 200);
        response.on("close", () => clearInterval(timer));
      } else {
        response.writeHead(404, { "content-type": "text/plain" });
        response.end("not found");
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const local = { allowPrivate: true };
    const read = (id: string) => queue.peek(id);

    const video = await queue.requestDownload({ url: `${base}/clip.mp4`, kind: "video", quality: "720" }, local);
    expect(await queue.settle(180_000), "the video download finishes");
    const videoRow = read(video.id);
    if (videoRow?.state !== "done") console.log(videoRow?.error);
    expect(videoRow?.state === "done" && videoRow.progress === 100, "the video is done");
    expect(Boolean(videoRow?.fileName?.endsWith(".mp4")) && (videoRow?.fileSize ?? 0) > 0, "an MP4 file waits on the server");
    expect(videoRow?.title === "clip" && (videoRow?.site.length ?? 0) > 0, "the title and the site were read before downloading");
    expect(Boolean(videoRow?.expiresAt && videoRow.expiresAt.getTime() > Date.now()), "the file has its deletion time");
    const delivered = await queue.fileForDelivery(video.id);
    expect((await stat(delivered.path)).size === delivered.size, "the file is taken");
    expect(read(video.id)?.deliveries === 1, "the delivery is counted");

    const audio = await queue.requestDownload({ url: `${base}/clip.mp4`, kind: "audio", audio: "mp3" }, local);
    expect(await queue.settle(180_000), "the audio download finishes");
    const audioRow = read(audio.id);
    if (audioRow?.state !== "done") console.log(audioRow?.error);
    expect(audioRow?.state === "done" && Boolean(audioRow.fileName?.endsWith(".mp3")), "the audio is an MP3");

    const lost = await queue.requestDownload({ url: `${base}/missing.mp4`, kind: "video", quality: "best" }, local);
    expect(await queue.settle(180_000), "the failing download ends");
    const lostRow = read(lost.id);
    expect(lostRow?.state === "failed" && (lostRow.error ?? "").length > 0, "a missing file fails with a reason");
    expect(!existsSync(files.jobDir(lost.id)), "a failed download leaves no folder");

    const listed = await queue.listDownloads();
    expect(listed.rows.length === 3 && listed.rows[0]?.id === lost.id, "the list holds every download, newest first");

    const again = await queue.repeatDownload(lost.id, local);
    expect(again.id !== lost.id, "a failed download can be repeated as a new one");
    expect(await queue.settle(180_000), "the repeat ends");

    const slow = await queue.requestDownload({ url: `${base}/slow.mp4`, kind: "video", quality: "best" }, local);
    let running = false;
    for (let i = 0; i < 240 && !running; i++) {
      const row = read(slow.id);
      running = row?.state === "running" && row.progress > 0;
      if (!running) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(running, "a slow download is running with progress");
    queue.cancelDownload(slow.id);
    expect(await queue.settle(30_000), "a canceled download stops its program");
    expect(read(slow.id)?.state === "canceled", "the canceled download stays canceled");
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(!existsSync(files.jobDir(slow.id)), "a canceled download leaves no folder");
    await refuses(() => queue.cancelDownload(slow.id), "a finished download cannot be canceled again");

    await queue.removeFile(audio.id);
    expect(read(audio.id)?.state === "expired" && !existsSync(files.jobDir(audio.id)), "a file is removed");
    await refuses(() => queue.fileForDelivery(audio.id), "a removed file cannot be taken");

    const row = read(video.id);
    if (row) row.expiresAt = new Date(Date.now() - 1000);
    await queue.sweep();
    expect(read(video.id)?.state === "expired" && !existsSync(files.jobDir(video.id)), "a file past its time is deleted");

    const orphan = randomUUID();
    await mkdir(files.jobDir(orphan), { recursive: true });
    await queue.sweep();
    expect(!existsSync(files.jobDir(orphan)), "a folder no download owns is removed");

    server.close();
    await rm(work, { recursive: true, force: true });
  }

  await rm(DATA_DIR!, { recursive: true, force: true });
  console.log(failures.length ? `\n${failures.length} check(s) failed.` : "\nAll checks passed.");
  process.exit(failures.length ? 1 : 0);
}

main().catch((error) => {
  console.error("The check stopped:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
