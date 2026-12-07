import { notFound } from "next/navigation";

/* Cuentas is outside the core app since 0.2.0 (owner, 2026-11-15: comment
   out what the core app does not need). The original screen is kept below
   as comments, not deleted; the route answers 404 meanwhile. */
export default function Accounts() {
  notFound();
}

// --- Cuentas, out of the core app (commented out) ---
// import ActionForm from "@/components/action-form";
// import Shell from "@/components/shell";
// import { listAccounts } from "@/lib/queries";
// import { OWNER, ROLES, isRole, roleHelp, roleLabel } from "@/lib/roles";
// import { viewer } from "@/lib/session";
// import { dateTime } from "@/lib/time";
// import { createAccountAction, issueLinkAction, setActiveAction, setRoleAction } from "../actions";
//
// export const dynamic = "force-dynamic";
// export const metadata = { title: "Cuentas · Prometheus Media" };
//
// /* Cuentas (docs/MEDIA.md, sections 7 and 10), owner only. Public sign-up
//    is closed: each account is created here and gets a one-time link. */
// export default async function Accounts() {
//   const me = await viewer(OWNER);
//   const accounts = await listAccounts();
//   return (
//     <Shell
//       me={me}
//       active="/cuentas"
//       title="Cuentas"
//       lead="Cada cuenta recibe un enlace de acceso de un solo uso, válido 72 horas, para elegir su contraseña. Al entrar por primera vez, activa la verificación en dos pasos antes de usar la aplicación."
//     >
//       <section className="card stack">
//         <h2>Nueva cuenta</h2>
//         <ActionForm action={createAccountAction} submit="Crear cuenta">
//           <div className="grid-2">
//             <label>
//               Nombre
//               <input name="name" required maxLength={120} />
//             </label>
//             <label>
//               Correo electrónico
//               <input name="email" type="email" required maxLength={320} />
//             </label>
//           </div>
//           <label>
//             Perfil
//             <select name="role" defaultValue="member">
//               {ROLES.map((role) => (
//                 <option key={role} value={role}>
//                   {roleLabel[role]}: {roleHelp[role]}
//                 </option>
//               ))}
//             </select>
//           </label>
//         </ActionForm>
//       </section>
//
//       <section className="card stack">
//         <h2>Cuentas</h2>
//         <table>
//           <thead>
//             <tr>
//               <th>Cuenta</th>
//               <th>Perfil</th>
//               <th>Dos pasos</th>
//               <th>Acciones</th>
//             </tr>
//           </thead>
//           <tbody>
//             {accounts.map((account) => {
//               const self = account.id === me.id;
//               return (
//                 <tr key={account.id}>
//                   <td>
//                     <strong>{account.name}</strong>
//                     <div className="meta">{account.email}</div>
//                     <div className="meta">
//                       Creada el {dateTime(account.createdAt)}
//                       {account.active ? "" : ". Desactivada"}
//                     </div>
//                   </td>
//                   <td>{isRole(account.role) ? roleLabel[account.role] : "Sin acceso"}</td>
//                   <td>{account.twoFactorEnabled ? "Activada" : "Pendiente"}</td>
//                   <td>
//                     {self ? (
//                       <span className="meta">Tu cuenta</span>
//                     ) : (
//                       <div className="stack">
//                         <ActionForm action={setRoleAction} submit="Cambiar perfil" tone="secondary" className="inline">
//                           <input type="hidden" name="id" value={account.id} />
//                           <select name="role" defaultValue={isRole(account.role) ? account.role : "member"}>
//                             {ROLES.map((role) => (
//                               <option key={role} value={role}>
//                                 {roleLabel[role]}
//                               </option>
//                             ))}
//                           </select>
//                         </ActionForm>
//                         <div className="row-actions">
//                           <ActionForm
//                             action={setActiveAction}
//                             submit={account.active ? "Desactivar" : "Activar"}
//                             tone={account.active ? "danger" : "secondary"}
//                             className="inline"
//                           >
//                             <input type="hidden" name="id" value={account.id} />
//                             <input type="hidden" name="active" value={account.active ? "false" : "true"} />
//                           </ActionForm>
//                           {account.active && (
//                             <ActionForm action={issueLinkAction} submit="Enlace de acceso nuevo" tone="secondary" className="inline">
//                               <input type="hidden" name="id" value={account.id} />
//                             </ActionForm>
//                           )}
//                         </div>
//                       </div>
//                     )}
//                   </td>
//                 </tr>
//               );
//             })}
//           </tbody>
//         </table>
//         <p className="meta">
//           Para tu propia cuenta, si olvidas la contraseña, la persona a cargo del servidor ejecuta
//           el comando de enlace de acceso con tu palabra.
//         </p>
//       </section>
//     </Shell>
//   );
// }
