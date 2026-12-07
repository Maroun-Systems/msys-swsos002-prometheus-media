/* Cuentas and Registro are outside the core app since 0.2.0 (owner,
   2026-11-15); their queries stay below as comments. */
export {};

// import { desc, eq } from "drizzle-orm";
// import { db } from "./db";
// import { audit, user } from "./db/schema";
//
// /* Read-only lists for Cuentas and Registro (docs/MEDIA.md, section 7).
//    The pages that call them check the owner profile first. */
//
// export async function listAccounts() {
//   return db
//     .select({
//       id: user.id,
//       name: user.name,
//       email: user.email,
//       role: user.appRole,
//       active: user.active,
//       twoFactorEnabled: user.twoFactorEnabled,
//       createdAt: user.createdAt,
//     })
//     .from(user)
//     .orderBy(user.createdAt);
// }
//
// export async function listAudit() {
//   return db
//     .select({
//       id: audit.id,
//       action: audit.action,
//       targetId: audit.targetId,
//       details: audit.details,
//       createdAt: audit.createdAt,
//       who: user.name,
//       email: user.email,
//     })
//     .from(audit)
//     .innerJoin(user, eq(user.id, audit.actorId))
//     .orderBy(desc(audit.createdAt))
//     .limit(300);
// }
