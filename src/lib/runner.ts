/* The database-backed download queue; replaced by src/lib/queue.ts, which holds the same queue in memory.
   Commented out, not deleted: outside the core app since 0.2.0 (owner, 2026-11-15: no database and no
   login for now). */
export {};

// import type { ChildProcess } from "node:child_process";
// import { mkdir } from "node:fs/promises";
// import { and, asc, eq, inArray, lt } from "drizzle-orm";
// import { db } from "./db";
// import { downloads } from "./db/schema";
// import { env } from "./env";
// import { UserError } from "./errors";
// import {
//   findOutput,
//   freeBytes,
//   freshJobDir,
//   jobsDir,
//   listJobFolders,
//   removeJobDir,
// } from "./files";
// import { analyze, downloadArgs, explainFailure, parseChoice, readProgress } from "./media";
// import { TOOLS, cacheDir, runTool, stopTree } from "./tools";
//
// /* The download queue (docs/MEDIA.md, section 8). Nothing runs on a timer.
//    The queue moves when something happens: a download is requested, a
//    download ends, or the server starts. Each step claims the oldest
//    waiting download with a row lock, so one download never runs twice. At
//    most PMEDIA_CONCURRENCY run at once (default 1). The app runs as one
//    replica: a cancel reaches the running program through this process. */
//
// const HOUR = 3_600_000;
// const MAX_RUN_MS = 3 * HOUR;
//
// const active = new Set<string>();
// const children = new Map<string, ChildProcess>();
// let pumping = false;
// let again = false;
//
// export function kick() {
//   void pump();
// }
//
// /* Stops a running download's program; the canceled state is already in
//    the database, written by the caller. */
// export function stopRunning(id: string) {
//   const child = children.get(id);
//   if (!child) return;
//   stopTree(child, "SIGTERM");
//   setTimeout(() => {
//     if (children.get(id) === child) stopTree(child, "SIGKILL");
//   }, 5_000).unref();
// }
//
// async function pump() {
//   if (pumping) {
//     again = true;
//     return;
//   }
//   pumping = true;
//   try {
//     do {
//       again = false;
//       while (active.size < env.concurrency) {
//         const job = await claimNext();
//         if (!job) break;
//         active.add(job.id);
//         void run(job)
//           .catch(() => console.error("Prometheus Media: a download stopped unexpectedly."))
//           .finally(() => {
//             active.delete(job.id);
//             children.delete(job.id);
//             void sweep();
//             kick();
//           });
//       }
//     } while (again);
//   } catch {
//     console.error("Prometheus Media: the download queue could not be read.");
//   } finally {
//     pumping = false;
//   }
// }
//
// type Job = typeof downloads.$inferSelect;
//
// async function claimNext(): Promise<Job | null> {
//   return db.transaction(async (tx) => {
//     const [next] = await tx
//       .select({ id: downloads.id })
//       .from(downloads)
//       .where(eq(downloads.state, "queued"))
//       .orderBy(asc(downloads.createdAt))
//       .limit(1)
//       .for("update", { skipLocked: true });
//     if (!next) return null;
//     const [claimed] = await tx
//       .update(downloads)
//       .set({ state: "running", startedAt: new Date(), progress: 0, error: null })
//       .where(and(eq(downloads.id, next.id), eq(downloads.state, "queued")))
//       .returning();
//     return claimed ?? null;
//   });
// }
//
// const whileRunning = (id: string) => and(eq(downloads.id, id), eq(downloads.state, "running"));
//
// async function stillRunning(id: string) {
//   const [row] = await db.select({ state: downloads.state }).from(downloads).where(eq(downloads.id, id));
//   return row?.state === "running";
// }
//
// async function fail(id: string, message: string) {
//   await db
//     .update(downloads)
//     .set({ state: "failed", error: message.slice(0, 1000), finishedAt: new Date() })
//     .where(whileRunning(id));
//   await removeJobDir(id);
// }
//
// async function run(job: Job) {
//   const choice = parseChoice({ kind: job.kind, quality: job.quality, audio: job.format });
//
//   const free = await freeBytes();
//   if (free !== null && free < env.minFreeMb * 1024 * 1024)
//     return fail(
//       job.id,
//       `No hay espacio suficiente en el servidor (se necesitan al menos ${env.minFreeMb} MB libres).`,
//     );
//
//   /* One item, not a list, not live, not DRM: checked before downloading. */
//   try {
//     const info = await analyze(job.url);
//     await db.update(downloads).set(info).where(whileRunning(job.id));
//   } catch (error) {
//     return fail(job.id, error instanceof UserError ? error.message : "No fue posible leer ese enlace.");
//   }
//   if (!(await stillRunning(job.id))) return removeJobDir(job.id);
//
//   const directory = await freshJobDir(job.id);
//   let shown = -1,
//     shownAt = 0;
//   const result = await runTool(TOOLS.ytdlp, downloadArgs(job.url, choice, directory), {
//     timeoutMs: MAX_RUN_MS,
//     onStart: (child) => children.set(job.id, child),
//     onLine: (line) => {
//       const read = readProgress(line);
//       if (read === null) return;
//       const value = read === "processing" ? 99 : read;
//       const now = Date.now();
//       if (value === shown || (now - shownAt < 1_000 && value !== 99)) return;
//       shown = value;
//       shownAt = now;
//       void db
//         .update(downloads)
//         .set({ progress: value })
//         .where(whileRunning(job.id))
//         .catch(() => {});
//     },
//   });
//   children.delete(job.id);
//
//   if (!(await stillRunning(job.id))) return removeJobDir(job.id);
//   if (result.timedOut) return fail(job.id, "La descarga superó el tiempo máximo de 3 horas.");
//   if (result.code !== 0) return fail(job.id, explainFailure(result.stderr, "La descarga falló."));
//   const output = await findOutput(job.id);
//   if (!output) return fail(job.id, "La descarga terminó sin dejar un archivo.");
//   const now = new Date();
//   await db
//     .update(downloads)
//     .set({
//       state: "done",
//       progress: 100,
//       fileName: output.name,
//       fileSize: output.size,
//       finishedAt: now,
//       expiresAt: new Date(now.getTime() + env.keepHours * HOUR),
//     })
//     .where(whileRunning(job.id));
// }
//
// /* Deletes files past their time, and folders no download owns (left by a
//    stop in the middle of a download). Runs at server start, after every
//    download, and when someone opens Descargas. */
// export async function sweep() {
//   try {
//     const expired = await db
//       .update(downloads)
//       .set({ state: "expired" })
//       .where(and(eq(downloads.state, "done"), lt(downloads.expiresAt, new Date())))
//       .returning({ id: downloads.id });
//     for (const row of expired) await removeJobDir(row.id);
//
//     const folders = await listJobFolders();
//     if (!folders.length) return;
//     const owned = await db
//       .select({ id: downloads.id, state: downloads.state })
//       .from(downloads)
//       .where(inArray(downloads.id, folders));
//     const keep = new Set(
//       owned
//         .filter((row) => row.state === "done" || row.state === "running")
//         .map((row) => row.id.toLowerCase()),
//     );
//     for (const folder of folders)
//       if (!keep.has(folder.toLowerCase()) && !active.has(folder)) await removeJobDir(folder);
//   } catch {
//     console.error("Prometheus Media: the cleanup could not finish.");
//   }
// }
//
// /* At server start: a download that was running when the server stopped
//    cannot resume, so it is marked failed and its folder removed; then the
//    cleanup runs and the queue moves. */
// export async function startRunner() {
//   try {
//     await mkdir(jobsDir(), { recursive: true });
//     await mkdir(cacheDir(), { recursive: true });
//     const stale = await db
//       .update(downloads)
//       .set({
//         state: "failed",
//         error: "El servidor se reinició durante la descarga. Usa Repetir.",
//         finishedAt: new Date(),
//       })
//       .where(eq(downloads.state, "running"))
//       .returning({ id: downloads.id });
//     for (const row of stale) await removeJobDir(row.id);
//     await sweep();
//     kick();
//   } catch {
//     console.error(
//       "Prometheus Media: the download queue did not start. Check DATABASE_URL and the data folder.",
//     );
//   }
// }
//
// /* For the product walk: waits until no download is waiting or running. */
// export async function settle(timeoutMs: number) {
//   const until = Date.now() + timeoutMs;
//   while (Date.now() < until) {
//     const [busy] = await db
//       .select({ id: downloads.id })
//       .from(downloads)
//       .where(inArray(downloads.state, ["queued", "running"]))
//       .limit(1);
//     if (!busy && active.size === 0) return true;
//     await new Promise((resolve) => setTimeout(resolve, 250));
//   }
//   return false;
// }
