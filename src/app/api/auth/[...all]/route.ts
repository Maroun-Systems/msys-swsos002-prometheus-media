import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

/* BetterAuth's endpoints (docs/MEDIA.md, section 10). Sign-up is refused
   here as well as in the configuration. */
const headers = { "Cache-Control": "no-store" };
function unavailable() {
  return Response.json(
    { error: "Acceso no disponible. Intenta nuevamente." },
    { status: 503, headers },
  );
}
export async function GET(request: Request) {
  try {
    return await toNextJsHandler(getAuth()).GET(request);
  } catch {
    return unavailable();
  }
}
export async function POST(request: Request) {
  if (new URL(request.url).pathname.includes("/sign-up"))
    return Response.json(
      { error: "El registro público está deshabilitado." },
      { status: 403, headers },
    );
  try {
    return await toNextJsHandler(getAuth()).POST(request);
  } catch {
    return unavailable();
  }
}
