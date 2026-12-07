import type { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, stat } from "node:fs/promises";
import { env } from "./env";
import { UserError } from "./errors";
import {
  findOutput,
  freeBytes,
  freshJobDir,
  isId,
  jobsDir,
  listJobFolders,
  removeJobDir,
  storedPath,
} from "./files";
import {
  analyze,
  downloadArgs,
  explainFailure,
  parseChoice,
  readProgress,
  type Choice,
  type MediaInfo,
} from "./media";
import { TOOLS, cacheDir, runTool, stopTree } from "./tools";
import { checkUrl } from "./url-guard";

/* The downloads and their queue, held in the server's memory
   (docs/MEDIA.md, section 8). The database holds only the accounts and
   their sign-in (since 0.3.0): the list starts empty at each server start, and the
   files left by an earlier run are removed then. Nothing runs on a timer;
   the queue moves when a download is requested, when one ends and when the
   server starts. At most PMEDIA_CONCURRENCY run at once (default 1). One
   replica: everything lives in this one process.

   Next.js loads the server start hook and the pages as separate bundles,
   so the state sits on one global object that every bundle shares. */

const HOUR = 3_600_000;
const MAX_RUN_MS = 3 * HOUR;
const PENDING_LIMIT = 20;
const KEEP_ROWS = 200;
const NOT_FOUND = "Esa descarga no existe.";

export type State = "queued" | "running" | "done" | "failed" | "canceled" | "expired";

export type Download = MediaInfo & {
  id: string;
  url: string;
  kind: Choice["kind"];
  format: Choice["format"];
  quality: Choice["quality"];
  state: State;
  progress: number;
  error: string | null;
  fileName: string | null;
  fileSize: number | null;
  deliveries: number;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  expiresAt: Date | null;
};

type Store = {
  downloads: Map<string, Download>;
  active: Set<string>;
  children: Map<string, ChildProcess>;
  pumping: boolean;
  again: boolean;
};

const shared = globalThis as typeof globalThis & { __prometheusMedia?: Store };
const store: Store = (shared.__prometheusMedia ??= {
  downloads: new Map(),
  active: new Set(),
  children: new Map(),
  pumping: false,
  again: false,
});

const pending = (row: Download) => row.state === "queued" || row.state === "running";

function find(id: string) {
  if (!isId(id)) throw new UserError(NOT_FOUND);
  const row = store.downloads.get(id.toLowerCase());
  if (!row) throw new UserError(NOT_FOUND);
  return row;
}

/* Keeps the list bounded: the oldest finished downloads without a file
   leave memory first. */
function trim() {
  if (store.downloads.size <= KEEP_ROWS) return;
  const removable = [...store.downloads.values()]
    .filter((row) => !pending(row) && row.state !== "done")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const row of removable) {
    if (store.downloads.size <= KEEP_ROWS) break;
    store.downloads.delete(row.id);
  }
}

type Input = { url: string; kind: string; quality?: string; audio?: string };

export async function requestDownload(input: Input, options: { allowPrivate?: boolean } = {}) {
  const choice = parseChoice(input);
  const url = await checkUrl(input.url, options);
  const waiting = [...store.downloads.values()].filter(pending).length;
  if (waiting >= PENDING_LIMIT)
    throw new UserError(
      `Hay ${PENDING_LIMIT} descargas pendientes. Espera a que terminen antes de pedir más.`,
    );
  const row: Download = {
    id: randomUUID(),
    url: url.href,
    kind: choice.kind,
    format: choice.format,
    quality: choice.quality,
    site: "",
    mediaId: "",
    title: "",
    uploader: "",
    durationSeconds: null,
    state: "queued",
    progress: 0,
    error: null,
    fileName: null,
    fileSize: null,
    deliveries: 0,
    createdAt: new Date(),
    startedAt: null,
    finishedAt: null,
    expiresAt: null,
  };
  store.downloads.set(row.id, row);
  trim();
  kick();
  return { id: row.id };
}

export function cancelDownload(id: string) {
  const row = find(id);
  if (!pending(row)) throw new UserError("Esta descarga ya terminó.");
  row.state = "canceled";
  row.finishedAt = new Date();
  const child = store.children.get(row.id);
  if (child) {
    stopTree(child, "SIGTERM");
    setTimeout(() => {
      if (store.children.get(row.id) === child) stopTree(child, "SIGKILL");
    }, 5_000).unref();
  }
}

export async function removeFile(id: string) {
  const row = find(id);
  if (row.state !== "done") throw new UserError("Esta descarga no tiene un archivo en el servidor.");
  row.state = "expired";
  row.expiresAt = new Date();
  await removeJobDir(row.id);
}

export async function repeatDownload(id: string, options: { allowPrivate?: boolean } = {}) {
  const row = find(id);
  if (!["failed", "canceled", "expired"].includes(row.state))
    throw new UserError("Esta descarga sigue en curso o ya está lista.");
  return requestDownload({ url: row.url, kind: row.kind, quality: row.quality, audio: row.format }, options);
}

/* The file for the internal route that hands it to the browser. */
export async function fileForDelivery(id: string) {
  const row = find(id);
  if (row.state !== "done" || !row.fileName || !row.expiresAt || row.expiresAt <= new Date())
    throw new UserError("El archivo ya no está en el servidor.");
  const file = storedPath(row.id, row.fileName);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new UserError("El archivo ya no está en el servidor.");
  row.deliveries++;
  return { path: file, name: row.fileName, size: info.size };
}

export type DownloadRow = Download;

/* Descargas: newest first. Opening the screen also runs the cleanup, so an
   expired file shows as gone. */
export async function listDownloads() {
  await sweep();
  const rows = [...store.downloads.values()].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  return { rows, active: rows.some(pending) };
}

export function kick() {
  void pump();
}

async function pump() {
  if (store.pumping) {
    store.again = true;
    return;
  }
  store.pumping = true;
  try {
    do {
      store.again = false;
      while (store.active.size < env.concurrency) {
        const next = [...store.downloads.values()]
          .filter((row) => row.state === "queued")
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
        if (!next) break;
        next.state = "running";
        next.startedAt = new Date();
        next.progress = 0;
        next.error = null;
        store.active.add(next.id);
        void run(next)
          .catch(() => {
            if (next.state === "running") fail(next, "La descarga se detuvo de forma inesperada.");
          })
          .finally(() => {
            store.active.delete(next.id);
            store.children.delete(next.id);
            void sweep();
            kick();
          });
      }
    } while (store.again);
  } finally {
    store.pumping = false;
  }
}

function fail(row: Download, message: string) {
  if (row.state !== "running") return;
  row.state = "failed";
  row.error = message.slice(0, 1000);
  row.finishedAt = new Date();
  void removeJobDir(row.id);
}

async function run(row: Download) {
  const choice = parseChoice({ kind: row.kind, quality: row.quality, audio: row.format });

  const free = await freeBytes();
  if (free !== null && free < env.minFreeMb * 1024 * 1024)
    return fail(
      row,
      `No hay espacio suficiente en el servidor (se necesitan al menos ${env.minFreeMb} MB libres).`,
    );

  /* One item, not a list, not live, not DRM: checked before downloading. */
  try {
    const info = await analyze(row.url);
    if (row.state === "running") Object.assign(row, info);
  } catch (error) {
    return fail(row, error instanceof UserError ? error.message : "No fue posible leer ese enlace.");
  }
  if (row.state !== "running") return removeJobDir(row.id);

  const directory = await freshJobDir(row.id);
  let shownAt = 0;
  const result = await runTool(TOOLS.ytdlp, downloadArgs(row.url, choice, directory), {
    timeoutMs: MAX_RUN_MS,
    onStart: (child) => store.children.set(row.id, child),
    onLine: (line) => {
      const read = readProgress(line);
      if (read === null || row.state !== "running") return;
      const value = read === "processing" ? 99 : read;
      const now = Date.now();
      if (value === row.progress || (now - shownAt < 1_000 && value !== 99)) return;
      shownAt = now;
      row.progress = value;
    },
  });
  store.children.delete(row.id);

  if (row.state !== "running") return removeJobDir(row.id);
  if (result.timedOut) return fail(row, "La descarga superó el tiempo máximo de 3 horas.");
  if (result.code !== 0) return fail(row, explainFailure(result.stderr, "La descarga falló."));
  const output = await findOutput(row.id);
  if (!output) return fail(row, "La descarga terminó sin dejar un archivo.");
  const now = new Date();
  row.state = "done";
  row.progress = 100;
  row.fileName = output.name;
  row.fileSize = output.size;
  row.finishedAt = now;
  row.expiresAt = new Date(now.getTime() + env.keepHours * HOUR);
}

/* Deletes files past their time, and folders no download in memory owns.
   Runs at server start, after every download, and when someone opens
   Descargas. */
export async function sweep() {
  try {
    const now = Date.now();
    for (const row of store.downloads.values())
      if (row.state === "done" && row.expiresAt && row.expiresAt.getTime() < now) {
        row.state = "expired";
        await removeJobDir(row.id);
      }
    for (const folder of await listJobFolders()) {
      const row = store.downloads.get(folder.toLowerCase());
      if (!row || (row.state !== "done" && row.state !== "running" && !store.active.has(row.id)))
        await removeJobDir(folder);
    }
  } catch {
    console.error("Prometheus Media: the cleanup could not finish.");
  }
}

/* At server start: the list is empty, so every folder left by an earlier
   run is removed; then the queue is ready. */
export async function startRunner() {
  try {
    await mkdir(jobsDir(), { recursive: true });
    await mkdir(cacheDir(), { recursive: true });
    await sweep();
    kick();
  } catch {
    console.error("Prometheus Media: the download queue did not start. Check the data folder.");
  }
}

/* For the product walk: waits until no download is waiting or running. */
export async function settle(timeoutMs: number) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (![...store.downloads.values()].some(pending) && store.active.size === 0) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

/* For the product walk: a download as the server holds it. */
export function peek(id: string) {
  return store.downloads.get(id.toLowerCase());
}
