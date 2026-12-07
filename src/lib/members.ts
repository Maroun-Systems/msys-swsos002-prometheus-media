import { eq } from "drizzle-orm";
import { db } from "./db";
import { user } from "./db/schema";
import { UserError } from "./errors";
import { isRole, type Role } from "./roles";

export type Member = {
  id: string;
  name: string;
  email: string;
  role: Role;
  twoFactorEnabled: boolean;
};

/* An active account with one of the allowed profiles. */
export async function memberOrNull(id: string | null | undefined): Promise<Member | null> {
  if (!id) return null;
  const [row] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      appRole: user.appRole,
      active: user.active,
      twoFactorEnabled: user.twoFactorEnabled,
    })
    .from(user)
    .where(eq(user.id, id));
  if (!row?.active || !isRole(row.appRole)) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.appRole,
    twoFactorEnabled: row.twoFactorEnabled === true,
  };
}

/* Every write in src/lib checks it again, whoever called. The gate is the
   sign-in with its authenticator code: an account that has
   not turned the code on can reach Seguridad and nothing else. */
export async function requireMember(id: string, roles: readonly Role[]) {
  const found = await memberOrNull(id);
  if (!found) throw new UserError("Esta cuenta no tiene acceso.");
  if (!found.twoFactorEnabled)
    throw new UserError("Activa la verificación en dos pasos antes de continuar.");
  if (!roles.includes(found.role))
    throw new UserError("Tu perfil no tiene acceso a esta función.");
  return found;
}
