/* Profiles (docs/MEDIA.md, section 7). The server checks the profile on
   every page and every change; "none" is an account without access. The
   core app has one profile, the owner. The second profile, Uso, is outside
   the core since 0.2.0 and stays here as comments (owner, 2026-11-15); the
   database still accepts it, so turning it back on needs no migration. */

export const ROLES = [
  "owner",
  // "member",
] as const;
export type Role = (typeof ROLES)[number];

export const roleLabel: Record<Role, string> = {
  owner: "Propietario",
  // member: "Uso",
};

export const roleHelp: Record<Role, string> = {
  owner: "Descarga y ve las descargas.",
  // owner: "Descarga, ve todas las descargas, administra cuentas y lee el registro.",
  // member: "Descarga y ve sus propias descargas.",
};

export function isRole(value: unknown): value is Role {
  return (
    typeof value === "string" && (ROLES as readonly string[]).includes(value)
  );
}

/* Who may download. */
export const USE: Role[] = [
  "owner",
  // "member",
];
/* Who may manage accounts. Outside the core with Cuentas; kept for the
   access-link functions that are commented out in access.ts. */
export const OWNER: Role[] = ["owner"];
