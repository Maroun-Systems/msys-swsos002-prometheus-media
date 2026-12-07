import { notFound } from "next/navigation";

/* Registro is outside the core app since 0.2.0 (owner, 2026-11-15: comment
   out what the core app does not need). The original screen is kept below
   as comments, not deleted; the route answers 404 meanwhile. */
export default function AuditLog() {
  notFound();
}

// --- Registro, out of the core app (commented out) ---
// import Shell from "@/components/shell";
// import { listAudit } from "@/lib/queries";
// import { OWNER } from "@/lib/roles";
// import { viewer } from "@/lib/session";
// import { dateTime } from "@/lib/time";
//
// export const dynamic = "force-dynamic";
// export const metadata = { title: "Registro · Prometheus Media" };
//
// const actionLabel: Record<string, string> = {
//   "download.requested": "Pidió una descarga",
//   "download.canceled": "Canceló una descarga",
//   "download.removed": "Eliminó un archivo",
//   "download.delivered": "Guardó un archivo",
//   "account.created": "Creó una cuenta",
//   "account.role": "Cambió un perfil",
//   "account.enabled": "Activó una cuenta",
//   "account.disabled": "Desactivó una cuenta",
//   "access-link.issued": "Emitió un enlace de acceso",
//   "access-link.used": "Usó un enlace de acceso",
//   "two-factor.enabled": "Activó la verificación en dos pasos",
//   "two-factor.backup-codes": "Generó códigos de respaldo nuevos",
//   "two-factor.reset": "Restablecimiento de dos pasos desde el servidor",
// };
//
// function detail(details: unknown) {
//   if (!details || typeof details !== "object") return "";
//   const value = details as Record<string, unknown>;
//   return [value.url, value.email, value.role, value.by]
//     .filter((item): item is string => typeof item === "string" && item.length > 0)
//     .join(" · ");
// }
//
// /* Registro (docs/MEDIA.md, section 7), owner only: the last 300 changes. */
// export default async function AuditLog() {
//   const me = await viewer(OWNER);
//   const rows = await listAudit();
//   return (
//     <Shell me={me} active="/registro" title="Registro" lead="Los últimos 300 cambios: cuándo, quién y qué.">
//       <section className="card">
//         {rows.length === 0 ? (
//           <p className="meta">Todavía no hay cambios.</p>
//         ) : (
//           <table>
//             <thead>
//               <tr>
//                 <th>Cuándo</th>
//                 <th>Quién</th>
//                 <th>Qué</th>
//               </tr>
//             </thead>
//             <tbody>
//               {rows.map((row) => (
//                 <tr key={row.id}>
//                   <td>{dateTime(row.createdAt)}</td>
//                   <td>
//                     {row.who}
//                     <div className="meta">{row.email}</div>
//                   </td>
//                   <td>
//                     {actionLabel[row.action] ?? row.action}
//                     {detail(row.details) && <div className="meta">{detail(row.details)}</div>}
//                   </td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         )}
//       </section>
//     </Shell>
//   );
// }
