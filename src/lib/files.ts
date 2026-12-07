import { mkdir, readdir, rm, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/* Where each download's file waits (docs/MEDIA.md, section 8): one folder
   per download under <data>/jobs/<id>, removed when the file expires, is
   removed by its owner, or the download fails or is canceled. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function jobsDir() {
  return path.join(env.dataDir, "jobs");
}

export function jobDir(id: string) {
  if (!isId(id)) throw new Error("Invalid download id");
  return path.join(jobsDir(), id.toLowerCase());
}

export async function freshJobDir(id: string) {
  const directory = jobDir(id);
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
  return directory;
}

export async function removeJobDir(id: string) {
  try {
    await rm(jobDir(id), { recursive: true, force: true });
  } catch {
    console.error("Prometheus Media: a download folder could not be removed.");
  }
}

/* The finished file: the largest regular file in the folder, leaving out
   yt-dlp's partial and temporary files. */
export async function findOutput(id: string) {
  const directory = jobDir(id);
  let names: string[];
  try {
    names = await readdir(directory);
  } catch {
    return null;
  }
  let best: { name: string; size: number } | null = null;
  for (const name of names) {
    if (/\.(part|ytdl|temp|tmp)$|\.part-Frag\d+|\.info\.json$/i.test(name)) continue;
    const info = await stat(path.join(directory, name)).catch(() => null);
    if (!info?.isFile()) continue;
    if (!best || info.size > best.size) best = { name, size: info.size };
  }
  return best;
}

/* The path of a stored file, refusing any name that would leave its
   download's folder or name a folder: no separator of any system (a
   backslash is a plain character on Linux, a separator on Windows), and
   never "." or "..". */
export function storedPath(id: string, name: string) {
  if (!name || name === "." || name === ".." || /[\\/]/.test(name) || path.basename(name) !== name)
    throw new Error("Invalid file name");
  return path.join(jobDir(id), name);
}

export async function freeBytes() {
  try {
    await mkdir(env.dataDir, { recursive: true });
    const info = await statfs(env.dataDir);
    return Number(info.bavail) * Number(info.bsize);
  } catch {
    return null;
  }
}

export async function listJobFolders() {
  try {
    return (await readdir(jobsDir())).filter(isId);
  } catch {
    return [];
  }
}
