/* The database-backed download store; replaced by src/lib/queue.ts.
   Commented out, not deleted: outside the core app since 0.2.0 (owner, 2026-11-15: no database and no
   login for now). */
export {};

// import { stat } from "node:fs/promises";
// import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
// // import { gt } from "drizzle-orm";
// import { db } from "./db";
// import { downloads, user } from "./db/schema";
// // import { audit } from "./db/schema";
// // import { auditRow } from "./audit";
// import { UserError } from "./errors";
// import { isId, removeJobDir, storedPath } from "./files";
// import { parseChoice } from "./media";
// import { requireMember, type Member } from "./members";
// import { USE } from "./roles";
// import { kick, stopRunning, sweep } from "./runner";
// import { checkUrl } from "./url-guard";
//
// /* Downloads as people see and use them (docs/MEDIA.md, sections 7 and 8).
//    An account sees and acts on its own downloads; the owner on all. The
//    record of each request, cancel, removal and delivery, and the summary
//    for Acerca, are outside the core app since 0.2.0 (owner, 2026-11-15)
//    and stay here as comments. */
//
// const PENDING_LIMIT = 20;
// const NOT_FOUND = "Esa descarga no existe.";
//
// type Input = { url: string; kind: string; quality?: string; audio?: string };
//
// export async function requestDownload(
//   actorId: string,
//   input: Input,
//   options: { allowPrivate?: boolean } = {},
// ) {
//   const me = await requireMember(actorId, USE);
//   const choice = parseChoice(input);
//   const url = await checkUrl(input.url, options);
//   const [pending] = await db
//     .select({ value: count() })
//     .from(downloads)
//     .where(and(eq(downloads.userId, me.id), inArray(downloads.state, ["queued", "running"])));
//   if ((pending?.value ?? 0) >= PENDING_LIMIT)
//     throw new UserError(
//       `Tienes ${PENDING_LIMIT} descargas pendientes. Espera a que terminen antes de pedir más.`,
//     );
//   const row = await db.transaction(async (tx) => {
//     const [created] = await tx
//       .insert(downloads)
//       .values({
//         userId: me.id,
//         url: url.href,
//         kind: choice.kind,
//         format: choice.format,
//         quality: choice.quality,
//       })
//       .returning({ id: downloads.id });
//     if (!created) throw new Error("Download not created");
// //     await tx.insert(audit).values(
// //       auditRow(me.id, "download.requested", created.id, {
// //         url: url.href,
// //         kind: choice.kind,
// //         format: choice.format,
// //         quality: choice.quality,
// //       }),
// //     );
//     return created;
//   });
//   kick();
//   return row;
// }
//
// async function ownRow(me: Member, id: string) {
//   if (!isId(id)) throw new UserError(NOT_FOUND);
//   const [row] = await db.select().from(downloads).where(eq(downloads.id, id));
//   if (!row || (me.role !== "owner" && row.userId !== me.id)) throw new UserError(NOT_FOUND);
//   return row;
// }
//
// export async function cancelDownload(actorId: string, id: string) {
//   const me = await requireMember(actorId, USE);
//   const row = await ownRow(me, id);
//   const [changed] = await db
//     .update(downloads)
//     .set({ state: "canceled", finishedAt: new Date() })
//     .where(and(eq(downloads.id, row.id), inArray(downloads.state, ["queued", "running"])))
//     .returning({ id: downloads.id });
//   if (!changed) throw new UserError("Esta descarga ya terminó.");
// //   await db.insert(audit).values(auditRow(me.id, "download.canceled", row.id));
//   stopRunning(row.id);
// }
//
// export async function removeFile(actorId: string, id: string) {
//   const me = await requireMember(actorId, USE);
//   const row = await ownRow(me, id);
//   const [changed] = await db
//     .update(downloads)
//     .set({ state: "expired", expiresAt: new Date() })
//     .where(and(eq(downloads.id, row.id), eq(downloads.state, "done")))
//     .returning({ id: downloads.id });
//   if (!changed) throw new UserError("Esta descarga no tiene un archivo en el servidor.");
//   await removeJobDir(row.id);
// //   await db.insert(audit).values(auditRow(me.id, "download.removed", row.id));
// }
//
// export async function repeatDownload(
//   actorId: string,
//   id: string,
//   options: { allowPrivate?: boolean } = {},
// ) {
//   const me = await requireMember(actorId, USE);
//   const row = await ownRow(me, id);
//   if (!["failed", "canceled", "expired"].includes(row.state))
//     throw new UserError("Esta descarga sigue en curso o ya está lista.");
//   return requestDownload(
//     actorId,
//     { url: row.url, kind: row.kind, quality: row.quality, audio: row.format },
//     options,
//   );
// }
//
// /* The file for the internal route that hands it to the browser. */
// export async function fileForDelivery(actorId: string, id: string) {
//   const me = await requireMember(actorId, USE);
//   const row = await ownRow(me, id);
//   if (row.state !== "done" || !row.fileName || !row.expiresAt || row.expiresAt <= new Date())
//     throw new UserError("El archivo ya no está en el servidor.");
//   const file = storedPath(row.id, row.fileName);
//   const info = await stat(file).catch(() => null);
//   if (!info?.isFile()) throw new UserError("El archivo ya no está en el servidor.");
//   await db
//     .update(downloads)
//     .set({ deliveries: sql`${downloads.deliveries} + 1` })
//     .where(eq(downloads.id, row.id));
// //   await db.insert(audit).values(auditRow(me.id, "download.delivered", row.id));
//   return { path: file, name: row.fileName, size: info.size };
// }
//
// export type DownloadRow = Awaited<ReturnType<typeof listDownloads>>["rows"][number];
//
// /* Descargas: the latest 200, newest first. Opening the screen also runs
//    the cleanup, so an expired file shows as gone. */
// export async function listDownloads(me: Member) {
//   await sweep();
//   const rows = await db
//     .select({
//       id: downloads.id,
//       url: downloads.url,
//       site: downloads.site,
//       title: downloads.title,
//       uploader: downloads.uploader,
//       durationSeconds: downloads.durationSeconds,
//       kind: downloads.kind,
//       format: downloads.format,
//       quality: downloads.quality,
//       state: downloads.state,
//       progress: downloads.progress,
//       error: downloads.error,
//       fileName: downloads.fileName,
//       fileSize: downloads.fileSize,
//       deliveries: downloads.deliveries,
//       createdAt: downloads.createdAt,
//       finishedAt: downloads.finishedAt,
//       expiresAt: downloads.expiresAt,
//       who: user.name,
//     })
//     .from(downloads)
//     .innerJoin(user, eq(user.id, downloads.userId))
//     .where(me.role === "owner" ? undefined : eq(downloads.userId, me.id))
//     .orderBy(desc(downloads.createdAt))
//     .limit(200);
//   return { rows, active: rows.some((row) => row.state === "queued" || row.state === "running") };
// }
//
// // /* Files on the server now, for Acerca. */
// // export async function storedSummary() {
// //   const [row] = await db
// //     .select({ files: count(), bytes: sql<string>`coalesce(sum(${downloads.fileSize}), 0)` })
// //     .from(downloads)
// //     .where(and(eq(downloads.state, "done"), gt(downloads.expiresAt, new Date())));
// //   return { files: row?.files ?? 0, bytes: Number(row?.bytes ?? 0) };
// // }
