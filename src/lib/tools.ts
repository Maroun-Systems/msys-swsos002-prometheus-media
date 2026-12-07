import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { env } from "./env";

/* The three outside programs (docs/MEDIA.md, section 3): yt-dlp reads the
   page and downloads, Deno runs the site's player scripts for yt-dlp, and
   FFmpeg joins and converts. They are called by name from PATH, through
   their command lines, never through a shell, so nothing in an address
   can become a command. They get a minimal environment: no database
   address, no sign-in secret, nothing of the app's settings. */

export const TOOLS = { ytdlp: "yt-dlp", deno: "deno", ffmpeg: "ffmpeg" } as const;

export function toolEnv(): NodeJS.ProcessEnv {
  const home = env.dataDir;
  mkdirSync(home, { recursive: true });
  return {
    NODE_ENV: process.env.NODE_ENV,
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    HOME: home,
    TMPDIR: os.tmpdir(),
    LANG: "C.UTF-8",
    LC_ALL: "C.UTF-8",
    PYTHONIOENCODING: "utf-8",
    NO_COLOR: "1",
  };
}

export function cacheDir() {
  return path.join(env.dataDir, "cache");
}

export type ToolResult = { code: number | null; stdout: string; stderr: string; timedOut: boolean };

/* On Linux each program starts its own process group, so stopping it also
   stops what it started (FFmpeg under yt-dlp). */
const ownGroup = process.platform !== "win32";

export function stopTree(child: ChildProcess, signal: NodeJS.Signals) {
  if (ownGroup && child.pid) {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {}
  }
  child.kill(signal);
}

/* Runs one program to its end. Output beyond the cap is dropped, so a
   misbehaving page cannot fill the server's memory. */
export function runTool(
  command: string,
  args: string[],
  options: {
    timeoutMs: number;
    maxOutputBytes?: number;
    onLine?: (line: string) => void;
    onStart?: (child: ChildProcess) => void;
  },
): Promise<ToolResult> {
  const cap = options.maxOutputBytes ?? 1024 * 1024;
  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = spawn(command, args, {
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
        env: toolEnv(),
        windowsHide: true,
        detached: ownGroup,
      });
    } catch {
      resolve({ code: null, stdout: "", stderr: `${command}: not available`, timedOut: false });
      return;
    }
    options.onStart?.(child);
    const out: Buffer[] = [],
      err: Buffer[] = [];
    let outSize = 0,
      errSize = 0,
      timedOut = false,
      pending = "";
    const lines = (chunk: Buffer) => {
      if (!options.onLine) return;
      pending += chunk.toString("utf8");
      const parts = pending.split(/\r?\n|\r/);
      pending = parts.pop() ?? "";
      for (const line of parts) if (line) options.onLine(line);
    };
    child.stdout?.on("data", (chunk: Buffer) => {
      lines(chunk);
      if (outSize < cap) {
        out.push(chunk);
        outSize += chunk.length;
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      lines(chunk);
      if (errSize < cap) {
        err.push(chunk);
        errSize += chunk.length;
      }
    });
    const timer = setTimeout(() => {
      timedOut = true;
      stopTree(child, "SIGKILL");
    }, options.timeoutMs);
    let done = false;
    const finish = (code: number | null, missing = false) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (pending && options.onLine) options.onLine(pending);
      resolve({
        code,
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: missing
          ? `${command}: not available`
          : Buffer.concat(err).toString("utf8"),
        timedOut,
      });
    };
    child.on("error", () => finish(null, true));
    child.on("close", (code) => finish(code));
  });
}

/* The version line of each program, read once per server start, for
   Acerca. "No disponible" when a program is missing. */
let versions: Promise<Record<keyof typeof TOOLS, string>> | undefined;
export function toolVersions() {
  return (versions ??= (async () => {
    const first = (text: string) => text.split(/\r?\n/)[0]?.trim() ?? "";
    const read = async (command: string, args: string[]) => {
      const result = await runTool(command, args, { timeoutMs: 20_000 });
      return result.code === 0 ? first(result.stdout) || first(result.stderr) : "No disponible";
    };
    const [ytdlp, deno, ffmpeg] = await Promise.all([
      read(TOOLS.ytdlp, ["--version"]),
      read(TOOLS.deno, ["--version"]),
      read(TOOLS.ffmpeg, ["-hide_banner", "-version"]),
    ]);
    return { ytdlp, deno, ffmpeg };
  })());
}

/* True when all three programs answer: the product walk downloads only
   then. */
export async function toolsPresent() {
  const found = await toolVersions();
  return Object.values(found).every((value) => value !== "No disponible");
}
