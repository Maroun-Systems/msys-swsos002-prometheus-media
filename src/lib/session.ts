import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { memberOrNull, type Member } from "./members";
import { USE, type Role } from "./roles";

async function current() {
  return getAuth().api.getSession({ headers: await headers() });
}

/* Every page starts here: no session goes to sign-in, an account without
   a profile goes to the notice, an account without its authenticator code
   goes to Seguridad, and a profile without access to the
   page goes to Descargas. Seguridad itself passes allowSetup. */
export async function viewer(
  roles: readonly Role[] = USE,
  options: { allowSetup?: boolean } = {},
): Promise<Member> {
  const session = await current();
  if (!session?.user) redirect("/login");
  const found = await memberOrNull(session.user.id);
  if (!found) redirect("/sin-acceso");
  if (!found.twoFactorEnabled && !options.allowSetup) redirect("/seguridad");
  if (!roles.includes(found.role)) redirect("/descargas");
  return found;
}

/* Every server action and internal route starts here: the account behind
   the request, or null when there is none. The profile and the code are
   checked again in src/lib. */
export async function actorId(): Promise<string | null> {
  try {
    const session = await current();
    return session?.user.id ?? null;
  } catch {
    return null;
  }
}
