/* The 0.1.0 product walk, on PostgreSQL with the sign-in, moved here from
   scripts/check-media.ts. Commented out, not deleted: outside the core app
   since 0.2.0 (owner, 2026-11-15: no database and no login for now). */
export {};

// import { createHmac, randomUUID } from "node:crypto";
// import { createReadStream, existsSync } from "node:fs";
// import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
// import { createServer } from "node:http";
// import type { AddressInfo } from "node:net";
// import os from "node:os";
// import path from "node:path";
// import { hashPassword } from "better-auth/crypto";
// import { count, eq, is, sql } from "drizzle-orm";
// import { PgTable, getTableConfig } from "drizzle-orm/pg-core";
// import { migrate } from "drizzle-orm/postgres-js/migrator";
// import { ZodError } from "zod";
//
// /* Prometheus Media walked on an empty database (docs/MEDIA.md, section
//    11), through the same functions the screens and routes call. It runs on
//    GitHub (.github/workflows/check.yml) against a throwaway Postgres, never
//    on a card: it refuses without PMEDIA_CHECK=YES and refuses a database
//    that already has accounts. With the three tools present it downloads
//    from a local test server through the real queue; with
//    PMEDIA_CHECK_TOOLS=YES (as on GitHub) missing tools are a failure. A
//    failed step exits with code 1. */
//
// if (!process.env.PMEDIA_DATA_DIR)
//   process.env.PMEDIA_DATA_DIR = path.join(os.tmpdir(), `pmedia-check-${randomUUID()}`);
// const DATA_DIR = process.env.PMEDIA_DATA_DIR;
//
// const failures: string[] = [];
//
// function expect(condition: boolean, message: string) {
//   console.log(`${condition ? "ok  " : "FAIL"} ${message}`);
//   if (!condition) failures.push(message);
// }
//
// function skip(message: string) {
//   console.log(`skip ${message}`);
// }
//
// async function refuses(work: () => Promise<unknown>, message: string) {
//   try {
//     await work();
//     expect(false, message);
//   } catch (error) {
//     const { UserError } = await import("../src/lib/errors");
//     expect(error instanceof UserError || error instanceof ZodError, message);
//   }
// }
//
// /* RFC 6238 with the authenticator's settings: SHA-1, six digits, 30
//    seconds. */
// function totp(secret: string, at = Date.now()) {
//   const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
//   let bits = "";
//   for (const char of secret.replace(/=+$/, "").toUpperCase())
//     bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
//   const key = Buffer.alloc(Math.floor(bits.length / 8));
//   for (let i = 0; i < key.length; i++) key[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
//   const counter = Buffer.alloc(8);
//   counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
//   const digest = createHmac("sha1", key).update(counter).digest();
//   const offset = digest[digest.length - 1]! & 0xf;
//   const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
//   return String(value).padStart(6, "0");
// }
//
// async function main() {
//   if (process.env.PMEDIA_CHECK !== "YES" || !process.env.DATABASE_URL)
//     throw new Error("PMEDIA_CHECK=YES and DATABASE_URL required");
//
//   const { db } = await import("../src/lib/db");
//   const schema = await import("../src/lib/db/schema");
//   const { account, audit, downloads, user } = schema;
//   const access = await import("../src/lib/access");
//   const { getAuth } = await import("../src/lib/auth");
//   const store = await import("../src/lib/downloads");
//   const files = await import("../src/lib/files");
//   const media = await import("../src/lib/media");
//   const runner = await import("../src/lib/runner");
//   const tools = await import("../src/lib/tools");
//   const guard = await import("../src/lib/url-guard");
//   const { resetTwoFactor } = await import("../src/lib/two-factor-reset");
//   const { isOpen } = await import("../src/lib/open-routes");
//   const { memberOrNull } = await import("../src/lib/members");
//
//   /* Migrations, on an empty database only. */
//   await migrate(db, { migrationsFolder: "./database/migrations" });
//   const [existing] = await db.select({ value: count() }).from(user);
//   if ((existing?.value ?? 0) > 0) throw new Error("Refused: the database already has accounts");
//
//   /* The migrated schema equals the code: every table, column, type and
//      nullability. */
//   const expected = new Set<string>();
//   for (const value of Object.values(schema)) {
//     if (!is(value, PgTable)) continue;
//     const config = getTableConfig(value);
//     for (const column of config.columns)
//       expected.add(`${config.name}.${column.name} ${column.getSQLType()} ${column.notNull ? "not null" : "null"}`);
//   }
//   const rows = await db.execute<{
//     table_name: string;
//     column_name: string;
//     data_type: string;
//     is_nullable: string;
//   }>(
//     sql`select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema = 'public'`,
//   );
//   const actual = new Set<string>();
//   for (const row of rows)
//     actual.add(`${row.table_name}.${row.column_name} ${row.data_type} ${row.is_nullable === "NO" ? "not null" : "null"}`);
//   const missing = [...expected].filter((line) => !actual.has(line));
//   const extra = [...actual].filter((line) => !expected.has(line));
//   if (missing.length || extra.length) console.log({ missing, extra });
//   expect(missing.length === 0 && extra.length === 0, `migration 0000 equals the code (${expected.size} columns)`);
//
//   /* The pure rules: choices, progress, errors, addresses, file names, the
//      open-route list. */
//   expect(media.parseChoice({ kind: "video", quality: "720" }).quality === "720", "a video choice reads");
//   expect(media.parseChoice({ kind: "audio", audio: "opus" }).format === "opus", "an audio choice reads");
//   await refuses(async () => media.parseChoice({ kind: "video", quality: "4320" }), "an unknown quality is refused");
//   await refuses(async () => media.parseChoice({ kind: "audio", audio: "flac" }), "an unknown audio format is refused");
//   await refuses(async () => media.parseChoice({ kind: "image" }), "an unknown kind is refused");
//   expect(media.readProgress("pmedia-progress 512 1024 NA") === 50, "progress from the total");
//   expect(media.readProgress("pmedia-progress 300 NA 1000") === 30, "progress from the estimate");
//   expect(media.readProgress("pmedia-progress 2048 1024 NA") === 99, "progress never shows 100 before the end");
//   expect(media.readProgress("pmedia-progress NA NA NA") === null, "no progress without sizes");
//   expect(media.readProgress('[Merger] Merging formats into "x.mp4"') === "processing", "joining reads as processing");
//   expect(media.readProgress("[youtube] abc: Downloading webpage") === null, "other lines are ignored");
//   expect(
//     media.explainFailure("ERROR: [x] abc: This video is DRM protected", "f").startsWith("Este contenido está protegido con DRM"),
//     "a DRM error is explained",
//   );
//   expect(
//     media.explainFailure("ERROR: Unsupported URL: https://x", "f").startsWith("Ese sitio o enlace no es compatible"),
//     "an unsupported site is explained",
//   );
//   expect(
//     media.explainFailure("ERROR: [y] abc: Sign in to confirm your age", "f").includes("no usa cuentas de otros sitios"),
//     "a sign-in wall is explained",
//   );
//   expect(media.explainFailure("nothing", "Fallback.") === "Fallback.", "an unknown failure keeps the fallback");
//   const args = media.downloadArgs("https://example.com/v", { kind: "video", format: "mp4", quality: "720" }, "/d");
//   expect(args.at(-1) === "https://example.com/v" && args.at(-2) === "--", "the address comes last, after --");
//   expect(
//     args.includes("--ignore-config") && args.includes("--no-playlist") && !args.some((arg) => /unplayable|cookies|exec/.test(arg)),
//     "config files off, playlists off, no DRM override, no cookies, no exec",
//   );
//   expect(args.includes("res:720,vcodec:h264,acodec:aac"), "the height limit and the H.264 preference");
//   for (const address of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.0.10", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:192.168.1.1"])
//     expect(guard.isPrivateAddress(address), `${address} is private`);
//   for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])
//     expect(!guard.isPrivateAddress(address), `${address} is public`);
//   for (const [url, why] of [
//     ["ftp://example.com/x", "another protocol"],
//     ["http://localhost:3000/", "localhost"],
//     ["http://intranet/", "a name without a dot"],
//     ["http://10.0.0.5/a.mp4", "a private address"],
//     ["http://[::1]/a", "the IPv6 loopback"],
//     ["https://user:secret@example.com/", "credentials in the address"],
//     ["not an address", "text that is not an address"],
//   ] as const)
//     await refuses(() => guard.checkUrl(url), `the address guard refuses ${why}`);
//   expect((await guard.checkUrl("https://example.com/video")).hostname === "example.com", "a public address passes");
//   expect(files.isId(randomUUID()) && !files.isId("../x"), "download ids are UUIDs only");
//   for (const name of ["../x", "a/b", "..\\x", "a\\b", "..", ".", ""]) {
//     let refused = false;
//     try {
//       files.storedPath(randomUUID(), name);
//     } catch {
//       refused = true;
//     }
//     expect(refused, `a stored name "${name}" cannot leave its folder`);
//   }
//   expect(isOpen("/login") && isOpen("/api/auth/sign-in/email") && isOpen("/api/health"), "the open list holds the sign-in pieces");
//   expect(!isOpen("/api") && !isOpen("/api/descargas/x") && !isOpen("/descargas") && !isOpen("/login/x"), "nothing else is open");
//
//   /* Accounts: the owner as the host command makes it. */
//   const ownerId = randomUUID();
//   const now = new Date();
//   await db.insert(user).values({
//     id: ownerId,
//     name: "Propietario de prueba",
//     email: "owner@media.example",
//     appRole: "owner",
//     createdAt: now,
//     updatedAt: now,
//   });
//   await db.insert(account).values({
//     id: randomUUID(),
//     accountId: ownerId,
//     providerId: "credential",
//     userId: ownerId,
//     password: await hashPassword("owner-password-123"),
//     createdAt: now,
//     updatedAt: now,
//   });
//
//   /* The gate: without the authenticator code nothing works. */
//   await refuses(
//     () => store.requestDownload(ownerId, { url: "https://example.com/v", kind: "video", quality: "720" }),
//     "an account without its authenticator code cannot download",
//   );
//   // --- Account management, out of the core app since 0.2.0 (commented out) ---
// //   await refuses(
// //     () => access.createAccount(ownerId, { name: "X", email: "x@media.example", role: "member" }),
// //     "an account without its authenticator code cannot manage accounts",
// //   );
//
//   /* Turning the code on through BetterAuth's own endpoints, as Seguridad
//      does. */
//   const origin = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3050").origin;
//   const jar = new Map<string, string>();
//   const call = async (route: string, body: unknown) => {
//     const response = await getAuth().handler(
//       new Request(`${origin}/api/auth/${route}`, {
//         method: "POST",
//         headers: {
//           "content-type": "application/json",
//           origin,
//           cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
//         },
//         body: JSON.stringify(body),
//       }),
//     );
//     for (const line of response.headers.getSetCookie()) {
//       const [pair] = line.split(";");
//       const at = pair?.indexOf("=") ?? -1;
//       if (pair && at > 0) jar.set(pair.slice(0, at), pair.slice(at + 1));
//     }
//     const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
//     return { status: response.status, json };
//   };
//   const first = await call("sign-in/email", { email: "owner@media.example", password: "owner-password-123" });
//   expect(first.status === 200 && first.json.twoFactorRedirect !== true, "the owner signs in with the password before the code exists");
//   const enable = await call("two-factor/enable", { password: "owner-password-123" });
//   const uri = typeof enable.json.totpURI === "string" ? enable.json.totpURI : "";
//   expect(enable.status === 200 && uri.startsWith("otpauth://totp/"), "turning the code on returns the setup address");
//   expect(
//     Array.isArray(enable.json.backupCodes) && enable.json.backupCodes.length === 10,
//     "ten backup codes come with it",
//   );
//   const secret = uri ? (new URL(uri).searchParams.get("secret") ?? "") : "";
//   const trusted = await call("two-factor/verify-totp", { code: totp(secret), trustDevice: true });
//   expect(trusted.status >= 400, "a request to trust the device is refused");
//   const verified = await call("two-factor/verify-totp", { code: totp(secret) });
//   expect(verified.status === 200, "the code from the authenticator confirms it");
//   const [ownerRow] = await db.select({ on: user.twoFactorEnabled }).from(user).where(eq(user.id, ownerId));
//   expect(ownerRow?.on === true, "the account now has the code on");
//   const disable = await call("two-factor/disable", { password: "owner-password-123" });
//   expect(disable.status === 404, "the code cannot be turned off from the app");
//   jar.clear();
//   const second = await call("sign-in/email", { email: "owner@media.example", password: "owner-password-123" });
//   expect(second.json.twoFactorRedirect === true, "the next sign-in asks for the code");
//   let signUpOpen = false;
//   try {
//     signUpOpen = (await call("sign-up/email", { name: "N", email: "n@media.example", password: "nobody-password-1" })).status === 200;
//   } catch {
//     signUpOpen = false;
//   }
//   expect(!signUpOpen, "public sign-up is refused");
//
//   /* The owner's password through a one-time access link, as the host
//      command prints it for the first sign-in. */
//   const token = await access.issueAccessLinkFromHost(" Owner@Media.Example ");
//   expect((await access.linkStatus(token))?.email === "owner@media.example", "the access link opens, email normalized");
//   await access.redeemAccessLink(token, "owner-password-456");
//   await refuses(() => access.redeemAccessLink(token, "another-password-1"), "a used link is refused");
//   expect((await access.linkStatus(token)) === null, "a used link no longer opens");
//   jar.clear();
//   const third = await call("sign-in/email", { email: "owner@media.example", password: "owner-password-456" });
//   expect(third.status === 200 && third.json.twoFactorRedirect === true, "the new password signs in, and still asks for the code");
//
//   // --- A member and account management, out of the core app since 0.2.0 (commented out) ---
// //   /* A member, created by the owner through an access link. */
// //   const created = await access.createAccount(ownerId, {
// //     name: "Uso de prueba",
// //     email: " Member@Media.Example ",
// //     role: "member",
// //   });
// //   const memberId = created.id;
// //   expect((await access.linkStatus(created.token))?.email === "member@media.example", "the access link opens, email normalized");
// //   await access.redeemAccessLink(created.token, "member-password-123");
// //   await refuses(() => access.redeemAccessLink(created.token, "another-password-1"), "a used link is refused");
// //   await refuses(
// //     () => store.requestDownload(memberId, { url: "https://example.com/v", kind: "audio", audio: "mp3" }),
// //     "a new member cannot download before turning the code on",
// //   );
// //   await db.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, memberId));
// //   await refuses(
// //     () => access.createAccount(memberId, { name: "X", email: "x@media.example", role: "member" }),
// //     "a member cannot create accounts",
// //   );
// //   await refuses(() => access.setRole(ownerId, ownerId, "member"), "the owner cannot change their own profile");
//
//   /* Requests the guard refuses before anything is queued. */
//   await refuses(
//     () => store.requestDownload(ownerId, { url: "http://127.0.0.1:9/x.mp4", kind: "video", quality: "720" }),
//     "a download from a private address is refused",
//   );
//   const [queuedNothing] = await db.select({ value: count() }).from(downloads);
//   expect((queuedNothing?.value ?? 0) === 0, "nothing was queued by refused requests");
//
//   /* Real downloads through the queue, from a local test server. */
//   const present = await tools.toolsPresent();
//   if (!present) {
//     if (process.env.PMEDIA_CHECK_TOOLS === "YES") expect(false, "yt-dlp, Deno and FFmpeg are installed");
//     else skip("yt-dlp, Deno and FFmpeg are not installed here: the download steps run on GitHub");
//   } else {
//     const versions = await tools.toolVersions();
//     console.log(`     tools: yt-dlp ${versions.ytdlp}; ${versions.deno}; ${versions.ffmpeg}`);
//     const work = await mkdtemp(path.join(os.tmpdir(), "pmedia-media-"));
//     const clip = path.join(work, "clip.mp4");
//     const made = await tools.runTool(
//       tools.TOOLS.ffmpeg,
//       [
//         "-hide_banner", "-loglevel", "error",
//         "-f", "lavfi", "-i", "testsrc=duration=3:size=320x240:rate=15",
//         "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
//         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
//         "-movflags", "+faststart", clip,
//       ],
//       { timeoutMs: 120_000 },
//     );
//     expect(made.code === 0 && existsSync(clip), "FFmpeg makes the test clip");
//     const clipSize = (await stat(clip)).size;
//     const server = createServer((request, response) => {
//       if (request.url === "/clip.mp4") {
//         response.writeHead(200, { "content-type": "video/mp4", "content-length": clipSize });
//         if (request.method === "HEAD") return response.end();
//         createReadStream(clip).pipe(response);
//       } else if (request.url === "/slow.mp4") {
//         const total = 8 * 1024 * 1024;
//         response.writeHead(200, { "content-type": "video/mp4", "content-length": total });
//         if (request.method === "HEAD") return response.end();
//         let sent = 0;
//         const chunk = Buffer.alloc(32 * 1024);
//         const timer = setInterval(() => {
//           if (response.destroyed || sent >= total) {
//             clearInterval(timer);
//             if (!response.destroyed) response.end();
//             return;
//           }
//           response.write(chunk);
//           sent += chunk.length;
//         }, 200);
//         response.on("close", () => clearInterval(timer));
//       } else {
//         response.writeHead(404, { "content-type": "text/plain" });
//         response.end("not found");
//       }
//     });
//     await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
//     const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
//     const local = { allowPrivate: true };
//     const read = async (id: string) =>
//       (await db.select().from(downloads).where(eq(downloads.id, id)))[0];
//
//     const video = await store.requestDownload(ownerId, { url: `${base}/clip.mp4`, kind: "video", quality: "720" }, local);
//     expect(await runner.settle(180_000), "the video download finishes");
//     const videoRow = await read(video.id);
//     if (videoRow?.state !== "done") console.log(videoRow?.error);
//     expect(videoRow?.state === "done" && videoRow.progress === 100, "the video is done");
//     expect(Boolean(videoRow?.fileName?.endsWith(".mp4")) && (videoRow?.fileSize ?? 0) > 0, "an MP4 file waits on the server");
//     expect(videoRow?.title === "clip" && videoRow?.site.length > 0, "the title and the site were read before downloading");
//     expect(
//       Boolean(videoRow?.expiresAt && videoRow.expiresAt.getTime() > Date.now()),
//       "the file has its deletion time",
//     );
//     const delivered = await store.fileForDelivery(ownerId, video.id);
//     expect((await stat(delivered.path)).size === delivered.size, "the owner takes the file");
//     expect((await read(video.id))?.deliveries === 1, "the delivery is counted");
//     // --- Another account, out of the core app since 0.2.0 (commented out) ---
// //     await refuses(() => store.fileForDelivery(memberId, video.id), "another account cannot take the file");
// //     await refuses(() => store.removeFile(memberId, video.id), "another account cannot remove the file");
//
//     const audio = await store.requestDownload(ownerId, { url: `${base}/clip.mp4`, kind: "audio", audio: "mp3" }, local);
//     expect(await runner.settle(180_000), "the audio download finishes");
//     const audioRow = await read(audio.id);
//     if (audioRow?.state !== "done") console.log(audioRow?.error);
//     expect(audioRow?.state === "done" && Boolean(audioRow.fileName?.endsWith(".mp3")), "the audio is an MP3");
//
//     const lost = await store.requestDownload(ownerId, { url: `${base}/missing.mp4`, kind: "video", quality: "best" }, local);
//     expect(await runner.settle(180_000), "the failing download ends");
//     const lostRow = await read(lost.id);
//     expect(lostRow?.state === "failed" && (lostRow.error ?? "").length > 0, "a missing file fails with a reason");
//     expect(!existsSync(files.jobDir(lost.id)), "a failed download leaves no folder");
//
//     const ownerView = await store.listDownloads((await memberOrNull(ownerId))!);
//     expect(ownerView.rows.length === 3, "the owner sees every download");
//     // --- A member's view, out of the core app since 0.2.0 (commented out) ---
// //     const memberView = await store.listDownloads((await memberOrNull(memberId))!);
// //     const ownerView = await store.listDownloads((await memberOrNull(ownerId))!);
// //     expect(memberView.rows.length === 1 && memberView.rows[0]?.id === lost.id, "a member sees only their own downloads");
// //     expect(ownerView.rows.length === 3, "the owner sees every download");
//
//     const again = await store.repeatDownload(ownerId, lost.id, local);
//     expect(again.id !== lost.id, "a failed download can be repeated as a new one");
//     expect(await runner.settle(180_000), "the repeat ends");
//
//     const slow = await store.requestDownload(ownerId, { url: `${base}/slow.mp4`, kind: "video", quality: "best" }, local);
//     let running = false;
//     for (let i = 0; i < 240 && !running; i++) {
//       const row = await read(slow.id);
//       running = row?.state === "running" && row.progress > 0;
//       if (!running) await new Promise((resolve) => setTimeout(resolve, 250));
//     }
//     expect(running, "a slow download is running with progress");
//     await store.cancelDownload(ownerId, slow.id);
//     expect(await runner.settle(30_000), "a canceled download stops its program");
//     const slowRow = await read(slow.id);
//     expect(slowRow?.state === "canceled", "the canceled download stays canceled");
//     expect(!existsSync(files.jobDir(slow.id)), "a canceled download leaves no folder");
//     await refuses(() => store.cancelDownload(ownerId, slow.id), "a finished download cannot be canceled again");
//
//     await store.removeFile(ownerId, audio.id);
//     expect((await read(audio.id))?.state === "expired" && !existsSync(files.jobDir(audio.id)), "the owner removes a file");
//     await refuses(() => store.fileForDelivery(ownerId, audio.id), "a removed file cannot be taken");
//
//     await db.update(downloads).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(downloads.id, video.id));
//     await runner.sweep();
//     expect((await read(video.id))?.state === "expired" && !existsSync(files.jobDir(video.id)), "a file past its time is deleted");
//
//     const orphan = randomUUID();
//     await mkdir(files.jobDir(orphan), { recursive: true });
//     await writeFile(path.join(files.jobDir(orphan), "left.bin"), "x");
//     await runner.sweep();
//     expect(!existsSync(files.jobDir(orphan)), "a folder no download owns is removed");
//
//     const [stale] = await db
//       .insert(downloads)
//       .values({ userId: ownerId, url: `${base}/clip.mp4`, kind: "video", format: "mp4", quality: "720", state: "running" })
//       .returning({ id: downloads.id });
//     await mkdir(files.jobDir(stale!.id), { recursive: true });
//     await runner.startRunner();
//     const staleRow = await read(stale!.id);
//     expect(staleRow?.state === "failed" && (staleRow.error ?? "").includes("reinició"), "a download cut by a restart is marked failed");
//     expect(!existsSync(files.jobDir(stale!.id)), "and its folder is removed");
//
//     server.close();
//     await rm(work, { recursive: true, force: true });
//   }
//
//   /* The host command for a lost authenticator. */
//   await resetTwoFactor("owner@media.example");
//   const [ownerAfter] = await db.select({ on: user.twoFactorEnabled }).from(user).where(eq(user.id, ownerId));
//   expect(ownerAfter?.on === false, "the host reset turns the owner's code off");
//   await refuses(
//     () => store.requestDownload(ownerId, { url: "https://example.com/v", kind: "audio", audio: "mp3" }),
//     "and the owner cannot download until it is on again",
//   );
//   const [recorded] = await db.select({ value: count() }).from(audit);
//   expect((recorded?.value ?? 0) === 0, "the core app writes no record (Registro is commented out)");
//
//   // --- The record and the member, out of the core app since 0.2.0 (commented out) ---
// //   /* The record and the host commands. */
// //   const actions = (await db.select({ action: audit.action }).from(audit)).map((row) => row.action);
// //   const needed = ["account.created", "access-link.used", "two-factor.enabled"];
// //   if (present) needed.push("download.requested", "download.delivered", "download.canceled", "download.removed");
// //   for (const action of needed) expect(actions.includes(action), `the record holds ${action}`);
// //   await resetTwoFactor("member@media.example");
// //   const [memberAfter] = await db.select({ on: user.twoFactorEnabled }).from(user).where(eq(user.id, memberId));
// //   expect(memberAfter?.on === false, "the host reset turns the member's code off");
// //   await refuses(
// //     () => store.requestDownload(memberId, { url: "https://example.com/v", kind: "audio", audio: "mp3" }),
// //     "and the member cannot download until it is on again",
// //   );
//
//   await rm(DATA_DIR!, { recursive: true, force: true });
//   console.log(failures.length ? `\n${failures.length} check(s) failed.` : "\nAll checks passed.");
//   process.exit(failures.length ? 1 : 0);
// }
//
// main().catch((error) => {
//   console.error("The check stopped:", error instanceof Error ? error.message : "unknown error");
//   /* Drizzle wraps the database error; its own message names the real fault. */
//   const cause = error instanceof Error ? error.cause : undefined;
//   if (cause instanceof Error) console.error("Cause:", cause.message);
//   process.exit(1);
// });
