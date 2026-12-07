import { notFound } from "next/navigation";

/* Acerca is outside the core app since 0.2.0 (owner, 2026-11-15: comment
   out what the core app does not need). The original screen is kept below
   as comments, not deleted; the route answers 404 meanwhile. */
export default function About() {
  notFound();
}

// --- Acerca, out of the core app (commented out) ---
// import Shell from "@/components/shell";
// import { storedSummary } from "@/lib/downloads";
// import { env } from "@/lib/env";
// import { freeBytes } from "@/lib/files";
// import { viewer } from "@/lib/session";
// import { fileSize } from "@/lib/time";
// import { toolVersions } from "@/lib/tools";
// import { VERSION } from "@/lib/version";
//
// export const dynamic = "force-dynamic";
// export const metadata = { title: "Acerca · Prometheus Media" };
//
// /* Acerca (docs/MEDIA.md, section 7): the release, the tools it runs, the
//    limits in force and the rule of use. */
// export default async function About() {
//   const me = await viewer();
//   const [tools, stored, free] = await Promise.all([toolVersions(), storedSummary(), freeBytes()]);
//   return (
//     <Shell me={me} active="/acerca" title="Acerca de Prometheus Media">
//       <section className="card stack">
//         <h2>Cómo funciona</h2>
//         <p>
//           Prometheus Media corre en un servidor propio. Cuando pides una descarga, el servidor lee
//           la dirección, comprueba que sea un solo elemento, que no sea una transmisión en vivo y
//           que no esté protegido con DRM, y lo descarga con yt-dlp. FFmpeg une el video y el audio,
//           o convierte el audio al formato elegido. El archivo queda en el servidor hasta que lo
//           guardas en tu equipo, y se elimina solo a las {env.keepHours} horas.
//         </p>
//         <p>
//           No usa cuentas de otros sitios, no evita protecciones anticopia y no descarga direcciones
//           de redes privadas o internas.
//         </p>
//       </section>
//       <section className="card stack">
//         <h2>Uso responsable</h2>
//         <p>
//           Descarga solo lo que tienes derecho a guardar: contenido propio, de dominio público, con
//           licencia libre o con permiso de quien tiene sus derechos. Cada persona responde por lo
//           que descarga, y cada descarga queda en el registro con quién la pidió.
//         </p>
//       </section>
//       <section className="card stack">
//         <h2>Esta instalación</h2>
//         <dl className="facts">
//           <dt>Versión</dt>
//           <dd>{VERSION}</dd>
//           <dt>yt-dlp</dt>
//           <dd>{tools.ytdlp}</dd>
//           <dt>Deno</dt>
//           <dd>{tools.deno}</dd>
//           <dt>FFmpeg</dt>
//           <dd>{tools.ffmpeg}</dd>
//           <dt>Descargas a la vez</dt>
//           <dd>{env.concurrency}</dd>
//           <dt>Tamaño máximo por archivo</dt>
//           <dd>{env.maxFileMb.toLocaleString("es-CR")} MB</dd>
//           <dt>Tiempo en el servidor</dt>
//           <dd>{env.keepHours} horas</dd>
//           <dt>Archivos guardados ahora</dt>
//           <dd>
//             {stored.files} ({fileSize(stored.bytes) || "0 B"})
//           </dd>
//           <dt>Espacio libre</dt>
//           <dd>{free === null ? "No disponible" : fileSize(free)}</dd>
//         </dl>
//         <p className="meta">
//           Los sitios cambian a menudo. Cuando un sitio deja de funcionar, la solución suele ser una
//           versión nueva de yt-dlp, que llega con una versión nueva de Prometheus Media.
//         </p>
//       </section>
//     </Shell>
//   );
// }
