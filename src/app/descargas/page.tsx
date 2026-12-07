import ActionForm from "@/components/action-form";
import Shell from "@/components/shell";
import { listDownloads, type DownloadRow } from "@/lib/queue";
// import { listDownloads, type DownloadRow } from "@/lib/downloads";
import { env } from "@/lib/env";
import {
  AUDIO_FORMATS,
  VIDEO_QUALITIES,
  audioLabel,
  describeChoice,
  qualityLabel,
} from "@/lib/media";
import { viewer } from "@/lib/session";
import { dateTime, duration, fileSize } from "@/lib/time";
import { cancelDownloadAction, removeFileAction, repeatDownloadAction } from "../actions";
import LiveRefresh from "./live-refresh";
import RequestForm from "./request-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Descargas · Prometheus Media" };

const stateLabel: Record<string, string> = {
  queued: "En cola",
  running: "Descargando",
  done: "Listo",
  failed: "Falló",
  canceled: "Cancelada",
  expired: "Archivo eliminado",
};

function Item({ row }: { row: DownloadRow }) {
  const running = row.state === "running";
  const label = running && row.progress >= 99 ? "Procesando" : stateLabel[row.state] ?? row.state;
  return (
    <article className="download">
      <div className="download-head">
        <span className="download-title">{row.title || "Leyendo el enlace…"}</span>
        <span className={`pill state-${row.state}`}>
          {label}
          {running && row.progress < 99 ? ` ${row.progress}%` : ""}
        </span>
      </div>
      <div className="download-url">{row.url}</div>
      <div className="meta">
        {[
          describeChoice(row),
          row.site,
          row.uploader,
          duration(row.durationSeconds),
          row.state === "done" ? fileSize(row.fileSize) : "",
          // showWho ? `Pedida por ${row.who}` : "",
          dateTime(row.createdAt),
        ]
          .filter(Boolean)
          .join(" · ")}
      </div>
      {running && (
        <div className="bar" aria-hidden="true">
          <span style={{ width: `${Math.max(row.progress, 2)}%` }} />
        </div>
      )}
      {row.state === "done" && row.expiresAt && (
        <div className="meta">El archivo se elimina del servidor el {dateTime(row.expiresAt)}.</div>
      )}
      {row.state === "failed" && row.error && <div className="error-text">{row.error}</div>}
      <div className="row-actions">
        {row.state === "done" && (
          <a className="button primary" href={`/api/descargas/${row.id}`} download>
            Guardar archivo
          </a>
        )}
        {(row.state === "queued" || running) && (
          <ActionForm action={cancelDownloadAction} submit="Cancelar" tone="secondary" className="inline">
            <input type="hidden" name="id" value={row.id} />
          </ActionForm>
        )}
        {row.state === "done" && (
          <ActionForm action={removeFileAction} submit="Eliminar archivo" tone="quiet" className="inline">
            <input type="hidden" name="id" value={row.id} />
          </ActionForm>
        )}
        {(row.state === "failed" || row.state === "canceled" || row.state === "expired") && (
          <ActionForm action={repeatDownloadAction} submit="Repetir" tone="secondary" className="inline">
            <input type="hidden" name="id" value={row.id} />
          </ActionForm>
        )}
      </div>
    </article>
  );
}

/* Descargas (docs/MEDIA.md, section 7): the request and the list, behind
   the sign-in with its authenticator code. */
export default async function Downloads() {
  const me = await viewer();
  const { rows, active } = await listDownloads();
  return (
    <Shell
      me={me}
      active="/descargas"
      title="Descargas"
      lead={`Pega la dirección, elige video o audio y descarga. El archivo queda listo en el servidor durante ${env.keepHours} horas para guardarlo en tu equipo.`}
    >
      <section className="card stack">
        <RequestForm
          qualities={VIDEO_QUALITIES.map((value) => ({ value, label: qualityLabel[value] }))}
          formats={AUDIO_FORMATS.map((value) => ({ value, label: audioLabel[value] }))}
        />
        <p className="meta">
          Descarga solo lo que tienes derecho a guardar: contenido propio, de dominio público, con
          licencia libre o con permiso de quien tiene sus derechos. Cada persona responde por lo
          que descarga.
        </p>
      </section>
      <section className="card">
        <h2>Descargas</h2>
        <LiveRefresh active={active} />
        {rows.length === 0 ? (
          <p className="meta">Todavía no hay descargas.</p>
        ) : (
          rows.map((row) => <Item key={row.id} row={row} />)
        )}
      </section>
    </Shell>
  );
}
