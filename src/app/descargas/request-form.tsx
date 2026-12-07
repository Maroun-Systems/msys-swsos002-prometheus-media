"use client";
import { useActionState, useState } from "react";
import { Download } from "lucide-react";
import type { ActionState } from "@/lib/action-state";
import { requestDownloadAction } from "../actions";

/* The request (docs/MEDIA.md, section 7): the address, video or audio,
   and the quality or the audio format. The address stays when the
   request is refused, so it can be corrected, and clears once it is
   queued. */
export default function RequestForm({
  qualities,
  formats,
}: {
  qualities: { value: string; label: string }[];
  formats: { value: string; label: string }[];
}) {
  const [url, setUrl] = useState("");
  const [kind, setKind] = useState<"video" | "audio">("video");
  const [state, run, pending] = useActionState(
    async (previous: ActionState, data: FormData) => {
      const result = await requestDownloadAction(previous, data);
      if (result.ok) setUrl("");
      return result;
    },
    {},
  );
  return (
    <form action={run}>
      <label>
        Dirección del video o del audio
        <input
          name="url"
          type="url"
          inputMode="url"
          placeholder="https://"
          autoComplete="off"
          maxLength={2048}
          required
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
      </label>
      <div className="choices" role="radiogroup" aria-label="Qué descargar">
        <label className="choice">
          <input
            type="radio"
            name="kind"
            value="video"
            checked={kind === "video"}
            onChange={() => setKind("video")}
          />
          Video (MP4)
        </label>
        <label className="choice">
          <input
            type="radio"
            name="kind"
            value="audio"
            checked={kind === "audio"}
            onChange={() => setKind("audio")}
          />
          Solo audio
        </label>
      </div>
      {kind === "video" ? (
        <label>
          Calidad
          <select name="quality" defaultValue="1080">
            {qualities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          Formato
          <select name="audio" defaultValue="mp3">
            {formats.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {state.error && (
        <p className="alert" role="alert">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="notice" role="status">
          {state.ok}
        </p>
      )}
      <button className="primary" disabled={pending}>
        <Download size={16} /> {pending ? "Procesando…" : "Descargar"}
      </button>
    </form>
  );
}
