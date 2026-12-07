import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
// import { count, ne } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
// import { z } from "zod";
import { db } from "./db";
import { accessLinks, account, session, user } from "./db/schema";
// import { audit } from "./db/schema";
// import { auditRow } from "./audit";
import { UserError } from "./errors";
// import { requireMember } from "./members";
// import { OWNER, isRole } from "./roles";

/* Access links (docs/MEDIA.md, section 10). The owner's first password,
   and any later forgotten one, is set through a one-time link valid 72
   hours, printed by the host command. Only the SHA-256 of the token is
   stored. Creating and managing other accounts from the app, and the
   record of these changes, are outside the core app since 0.2.0 (owner,
   2026-11-15) and stay below as comments. */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const LINK_HOURS = 72;
const INVALID =
  "Este enlace ya no es válido. Pide uno nuevo a la persona propietaria.";

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function newLink(tx: Tx, userId: string, createdBy: string) {
  const token = randomBytes(32).toString("base64url");
  await tx
    .delete(accessLinks)
    .where(and(eq(accessLinks.userId, userId), isNull(accessLinks.usedAt)));
  await tx.insert(accessLinks).values({
    userId,
    tokenHash: digest(token),
    expiresAt: new Date(Date.now() + LINK_HOURS * 3600 * 1000),
    createdBy,
  });
  return token;
}

export function accessUrl(origin: string, token: string) {
  return `${origin}/acceso?token=${encodeURIComponent(token)}`;
}

// export async function createAccount(
//   actorId: string,
//   input: { name: string; email: string; role: string },
// ) {
//   await requireMember(actorId, OWNER);
//   const data = z
//     .object({
//       name: z.string().trim().min(1).max(120),
//       email: z.string().trim().toLowerCase().pipe(z.email().max(320)),
//     })
//     .parse(input);
//   if (!isRole(input.role)) throw new UserError("Elige un perfil.");
//   const role = input.role;
//   return db.transaction(async (tx) => {
//     const [taken] = await tx.select({ id: user.id }).from(user).where(eq(user.email, data.email));
//     if (taken) throw new UserError("Ya existe una cuenta con ese correo.");
//     const id = randomUUID();
//     const now = new Date();
//     await tx.insert(user).values({
//       id,
//       name: data.name,
//       email: data.email,
//       appRole: role,
//       createdAt: now,
//       updatedAt: now,
//     });
//     const token = await newLink(tx, id, actorId);
//     await tx.insert(audit).values(
//       auditRow(actorId, "account.created", id, { email: data.email, role }),
//     );
//     return { id, token };
//   });
// }
//
// export async function issueAccessLink(actorId: string, userId: string) {
//   await requireMember(actorId, OWNER);
//   return db.transaction(async (tx) => {
//     const [target] = await tx
//       .select({ id: user.id, active: user.active })
//       .from(user)
//       .where(eq(user.id, userId));
//     if (!target) throw new UserError("La cuenta no existe.");
//     if (!target.active) throw new UserError("Activa la cuenta antes de enviarle un enlace.");
//     const token = await newLink(tx, target.id, actorId);
//     await tx.insert(audit).values(auditRow(actorId, "access-link.issued", target.id));
//     return token;
//   });
// }

/* For the host command (scripts/access-link.ts), on the owner's word: the
   record names the account itself, since no session made it. */
export async function issueAccessLinkFromHost(email: string) {
  const address = email.trim().toLowerCase();
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: user.id, active: user.active })
      .from(user)
      .where(eq(user.email, address));
    if (!target?.active) throw new UserError("No active account with that email.");
    const token = await newLink(tx, target.id, target.id);
//     await tx.insert(audit).values(
//       auditRow(target.id, "access-link.issued", target.id, { by: "host command" }),
//     );
    return token;
  });
}

/* What the access page shows before the password is set. */
export async function linkStatus(token: string | null) {
  if (!token || token.length > 200) return null;
  const [row] = await db
    .select({
      name: user.name,
      email: user.email,
      active: user.active,
      expiresAt: accessLinks.expiresAt,
      usedAt: accessLinks.usedAt,
    })
    .from(accessLinks)
    .innerJoin(user, eq(user.id, accessLinks.userId))
    .where(eq(accessLinks.tokenHash, digest(token)));
  if (!row || row.usedAt || !row.active || row.expiresAt.getTime() <= Date.now()) return null;
  return { name: row.name, email: row.email, expiresAt: row.expiresAt };
}

/* Sets the password through a link, once. Every session of the account
   ends, so a lost device is signed out by its new password. */
export async function redeemAccessLink(token: string, password: string) {
  if (password.length < 12 || password.length > 128)
    throw new UserError("La contraseña debe tener entre 12 y 128 caracteres.");
  if (!token || token.length > 200) throw new UserError(INVALID);
  const hashed = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [link] = await tx
      .select()
      .from(accessLinks)
      .where(eq(accessLinks.tokenHash, digest(token)))
      .for("update");
    const now = new Date();
    if (!link || link.usedAt || link.expiresAt.getTime() <= now.getTime())
      throw new UserError(INVALID);
    const [target] = await tx
      .select({ id: user.id, email: user.email, active: user.active })
      .from(user)
      .where(eq(user.id, link.userId));
    if (!target?.active) throw new UserError(INVALID);
    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, target.id), eq(account.providerId, "credential")));
    if (credential)
      await tx
        .update(account)
        .set({ password: hashed, updatedAt: now })
        .where(eq(account.id, credential.id));
    else
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: target.id,
        providerId: "credential",
        userId: target.id,
        password: hashed,
        createdAt: now,
        updatedAt: now,
      });
    await tx.update(accessLinks).set({ usedAt: now }).where(eq(accessLinks.id, link.id));
    await tx.delete(session).where(eq(session.userId, target.id));
//     await tx.insert(audit).values(auditRow(target.id, "access-link.used", target.id));
    return target.email;
  });
}

// async function otherOwners(tx: Tx, userId: string) {
//   const [row] = await tx
//     .select({ value: count() })
//     .from(user)
//     .where(and(eq(user.appRole, "owner"), eq(user.active, true), ne(user.id, userId)));
//   return row?.value ?? 0;
// }
//
// export async function setRole(actorId: string, userId: string, role: string) {
//   await requireMember(actorId, OWNER);
//   if (!isRole(role)) throw new UserError("Elige un perfil.");
//   if (actorId === userId) throw new UserError("No puedes cambiar tu propio perfil.");
//   await db.transaction(async (tx) => {
//     const [target] = await tx
//       .select({ role: user.appRole })
//       .from(user)
//       .where(eq(user.id, userId))
//       .for("update");
//     if (!target) throw new UserError("La cuenta no existe.");
//     if (target.role === "owner" && role !== "owner" && (await otherOwners(tx, userId)) === 0)
//       throw new UserError("Se necesita al menos una cuenta propietaria activa.");
//     await tx.update(user).set({ appRole: role, updatedAt: new Date() }).where(eq(user.id, userId));
//     await tx.insert(audit).values(auditRow(actorId, "account.role", userId, { role }));
//   });
// }
//
// export async function setActive(actorId: string, userId: string, active: boolean) {
//   await requireMember(actorId, OWNER);
//   if (actorId === userId) throw new UserError("No puedes desactivar tu propia cuenta.");
//   await db.transaction(async (tx) => {
//     const [target] = await tx
//       .select({ role: user.appRole })
//       .from(user)
//       .where(eq(user.id, userId))
//       .for("update");
//     if (!target) throw new UserError("La cuenta no existe.");
//     if (!active && target.role === "owner" && (await otherOwners(tx, userId)) === 0)
//       throw new UserError("Se necesita al menos una cuenta propietaria activa.");
//     await tx.update(user).set({ active, updatedAt: new Date() }).where(eq(user.id, userId));
//     if (!active) {
//       await tx.delete(session).where(eq(session.userId, userId));
//       await tx
//         .delete(accessLinks)
//         .where(and(eq(accessLinks.userId, userId), isNull(accessLinks.usedAt)));
//     }
//     await tx.insert(audit).values(
//       auditRow(actorId, active ? "account.enabled" : "account.disabled", userId),
//     );
//   });
// }
