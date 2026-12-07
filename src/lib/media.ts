import { UserError } from "./errors";
import { env } from "./env";
import { TOOLS, cacheDir, runTool } from "./tools";

/* What a download asks yt-dlp for, and how its answers are read
   (docs/MEDIA.md, section 8). */

export const KINDS = ["video", "audio"] as const;
export type Kind = (typeof KINDS)[number];
export const VIDEO_QUALITIES = ["best", "1080", "720", "480", "360"] as const;
export const AUDIO_FORMATS = ["mp3", "m4a", "opus"] as const;

export type Choice =
  | { kind: "video"; format: "mp4"; quality: (typeof VIDEO_QUALITIES)[number] }
  | { kind: "audio"; format: (typeof AUDIO_FORMATS)[number]; quality: "best" };

export const qualityLabel: Record<(typeof VIDEO_QUALITIES)[number], string> = {
  best: "La mejor disponible",
  "1080": "Hasta 1080p",
  "720": "Hasta 720p",
  "480": "Hasta 480p",
  "360": "Hasta 360p",
};

export const audioLabel: Record<(typeof AUDIO_FORMATS)[number], string> = {
  mp3: "MP3",
  m4a: "M4A (AAC)",
  opus: "Opus",
};

export function describeChoice(row: { kind: string; format: string; quality: string }) {
  if (row.kind === "audio") {
    const format = AUDIO_FORMATS.find((value) => value === row.format);
    return `Audio ${format ? audioLabel[format] : row.format}`;
  }
  const quality = VIDEO_QUALITIES.find((value) => value === row.quality);
  return `Video MP4, ${(quality ? qualityLabel[quality] : row.quality).toLowerCase()}`;
}

export function parseChoice(input: { kind: string; quality?: string; audio?: string }): Choice {
  if (input.kind === "video") {
    const quality = VIDEO_QUALITIES.find((value) => value === input.quality);
    if (!quality) throw new UserError("Elige la calidad del video.");
    return { kind: "video", format: "mp4", quality };
  }
  if (input.kind === "audio") {
    const format = AUDIO_FORMATS.find((value) => value === input.audio);
    if (!format) throw new UserError("Elige el formato del audio.");
    return { kind: "audio", format, quality: "best" };
  }
  throw new UserError("Elige video o audio.");
}

/* Options every yt-dlp call carries: its own config files and remote
   script downloads stay off, playlists are never expanded, and the cache
   lives on the data disk. */
function baseArgs() {
  return [
    "--ignore-config",
    "--no-playlist",
    "--socket-timeout",
    "30",
    "--cache-dir",
    cacheDir(),
    "--js-runtimes",
    TOOLS.deno,
  ];
}

export type MediaInfo = {
  site: string;
  mediaId: string;
  title: string;
  uploader: string;
  durationSeconds: number | null;
};

/* The last "ERROR:" line yt-dlp printed, turned into a sentence a person
   can act on. The original line follows, for whoever has to look into it. */
export function explainFailure(stderr: string, fallback: string) {
  const errors = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("ERROR:"));
  const line = errors[errors.length - 1] ?? "";
  const detail = line ? ` Detalle: ${line.slice(0, 300)}` : "";
  let message = fallback;
  if (/DRM/i.test(line)) message = "Este contenido está protegido con DRM y no se descarga.";
  else if (/Unsupported URL/i.test(line)) message = "Ese sitio o enlace no es compatible.";
  else if (/max-filesize|larger than/i.test(line))
    message = `El archivo supera el máximo permitido (${env.maxFileMb} MB).`;
  else if (/sign in|log ?in|private|members|age[- ]restricted|cookies/i.test(line))
    message =
      "El sitio pide iniciar sesión para este contenido. Prometheus Media no usa cuentas de otros sitios.";
  else if (/unavailable|not available|removed|404|does not exist/i.test(line))
    message = "El contenido no está disponible.";
  else if (/live/i.test(line)) message = "Las transmisiones en vivo no se descargan.";
  return `${message}${detail}`;
}

type Info = {
  _type?: string;
  is_live?: boolean;
  live_status?: string;
  extractor_key?: string;
  extractor?: string;
  id?: string;
  title?: string;
  uploader?: string;
  channel?: string;
  duration?: number;
  formats?: { has_drm?: boolean | string }[];
};

/* Reads the address before anything is downloaded: one item only, not a
   list, not a live stream, not protected with DRM. */
export async function analyze(url: string): Promise<MediaInfo> {
  const result = await runTool(
    TOOLS.ytdlp,
    [...baseArgs(), "--skip-download", "--dump-single-json", "--no-warnings", "--", url],
    { timeoutMs: 120_000, maxOutputBytes: 32 * 1024 * 1024 },
  );
  if (result.timedOut) throw new UserError("El sitio tardó demasiado en responder.");
  if (result.code !== 0)
    throw new UserError(explainFailure(result.stderr, "No fue posible leer ese enlace."));
  let info: Info;
  try {
    info = JSON.parse(result.stdout) as Info;
  } catch {
    throw new UserError("No fue posible leer ese enlace.");
  }
  if (info._type === "playlist" || info._type === "multi_video")
    throw new UserError("Ese enlace es una lista. En esta versión se descarga un elemento a la vez.");
  if (info.is_live || info.live_status === "is_live" || info.live_status === "is_upcoming")
    throw new UserError("Las transmisiones en vivo no se descargan.");
  const formats = info.formats ?? [];
  if (formats.length && formats.every((format) => Boolean(format.has_drm)))
    throw new UserError("Este contenido está protegido con DRM y no se descarga.");
  const text = (value: unknown, max: number) =>
    typeof value === "string" ? value.trim().slice(0, max) : "";
  return {
    site: text(info.extractor_key ?? info.extractor, 80),
    mediaId: text(info.id, 200),
    title: text(info.title, 300) || "Sin título",
    uploader: text(info.uploader ?? info.channel, 200),
    durationSeconds:
      typeof info.duration === "number" && Number.isFinite(info.duration)
        ? Math.round(info.duration)
        : null,
  };
}

/* The download itself. Video: the best video and audio within the chosen
   height, H.264 and AAC preferred when the site offers them at that
   height, joined into MP4. Audio: the best audio, converted to the chosen
   format. DRM-protected formats are never selected (yt-dlp refuses them by
   default and no option here changes that). */
export function downloadArgs(url: string, choice: Choice, directory: string) {
  const pick =
    choice.kind === "video"
      ? [
          "-f",
          "bv*+ba/b",
          "-S",
          choice.quality === "best"
            ? "res,vcodec:h264,acodec:aac"
            : `res:${choice.quality},vcodec:h264,acodec:aac`,
          "--merge-output-format",
          "mp4",
          "--remux-video",
          "mp4",
        ]
      : ["-f", "ba/b", "-x", "--audio-format", choice.format, "--audio-quality", "0"];
  return [
    ...baseArgs(),
    ...pick,
    "--newline",
    "--progress",
    "--progress-template",
    "download:pmedia-progress %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s",
    "--no-mtime",
    "--embed-metadata",
    "--max-filesize",
    `${env.maxFileMb}M`,
    "--retries",
    "3",
    "--windows-filenames",
    "--trim-filenames",
    "180",
    "-P",
    directory,
    "-o",
    "%(title).150B [%(id)s].%(ext)s",
    "--",
    url,
  ];
}

/* A progress line in percent, or "processing" once yt-dlp moves on to
   joining or converting, or null for any other line. */
export function readProgress(line: string): number | "processing" | null {
  const match = /pmedia-progress (\S+) (\S+) (\S+)/.exec(line);
  if (match) {
    const done = Number(match[1]);
    const total = Number(match[2]) || Number(match[3]);
    if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return null;
    return Math.max(0, Math.min(99, Math.floor((done / total) * 100)));
  }
  if (/^\[(Merger|ExtractAudio|VideoRemuxer|VideoConvertor|Metadata|FixupM\w*)\]/.test(line))
    return "processing";
  return null;
}
