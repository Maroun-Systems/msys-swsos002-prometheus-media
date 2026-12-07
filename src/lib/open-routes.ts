/* The written list of what answers before the gate (docs/MEDIA.md,
   section 9). The route guard (src/proxy.ts) and the gate
   test (scripts/check-gate.ts) both read this list, so they cannot drift
   apart. Nothing here names the product, an instance or a version. */

export const COOKIE_PREFIX = "pmedia";

export const OPEN_ROUTES: { path: string; match: "exact" | "prefix"; reason: string; returns: string }[] = [
  {
    path: "/login",
    match: "exact",
    reason: "The sign-in page itself",
    returns: "The sign-in form, titled Iniciar sesión, with no product name",
  },
  {
    path: "/acceso",
    match: "exact",
    reason: "Where a one-time access link sets a password",
    returns: "The password form for a valid link, or the notice that the link is not valid",
  },
  {
    path: "/api/auth/",
    match: "prefix",
    reason: "BetterAuth's sign-in endpoints, which must answer before a session exists",
    returns: "BetterAuth's own answers; sign-up is refused with 403",
  },
  {
    path: "/api/health",
    match: "exact",
    reason: "Health for the host and the tunnel",
    returns: '{"status":"ok"} with 200, or {"status":"unavailable"} with 503 when the database does not answer',
  },
  {
    path: "/_next/static/",
    match: "prefix",
    reason: "The compiled scripts and styles the sign-in pages load",
    returns: "Static build files",
  },
];

export function isOpen(pathname: string) {
  return OPEN_ROUTES.some((route) =>
    route.match === "exact" ? pathname === route.path : pathname.startsWith(route.path),
  );
}
