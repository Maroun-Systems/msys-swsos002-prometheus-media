import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { COOKIE_PREFIX, isOpen } from "@/lib/open-routes";

/* The route guard (docs/MEDIA.md, section 9). A
   request without a session cookie reaches only the routes on the written
   list: a page goes to sign-in, anything under /api gets 401. This is the
   first check, not the only one: every page, action and internal route
   checks the session, the profile and the authenticator code again on
   the server. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isOpen(pathname)) return NextResponse.next();
  if (getSessionCookie(request, { cookiePrefix: COOKIE_PREFIX })) return NextResponse.next();
  if (pathname === "/api" || pathname.startsWith("/api/"))
    return NextResponse.json(
      { error: "Sesión requerida." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!_next/static/).*)"],
};
