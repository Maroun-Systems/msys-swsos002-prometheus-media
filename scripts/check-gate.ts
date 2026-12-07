import { randomUUID } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { isOpen } from "../src/lib/open-routes";

/* The gate test (docs/MEDIA.md, section 9). It calls
   every route of the app with no credential against a running build and
   expects a refusal, or exactly what the written list in
   src/lib/open-routes.ts says. Routes come from src/app, so a new page or
   route is tested the day it is added. PMEDIA_GATE_URL is the running
   server (default http://127.0.0.1:3050). */

const base = (process.env.PMEDIA_GATE_URL ?? "http://127.0.0.1:3050").replace(/\/$/, "");
const failures: string[] = [];

function expect(condition: boolean, message: string) {
  console.log(`${condition ? "ok  " : "FAIL"} ${message}`);
  if (!condition) failures.push(message);
}

/* Every page.tsx and route.ts under src/app, as a URL path. Dynamic
   segments get a value that exists nowhere. */
function routes(directory = path.join("src", "app"), prefix = ""): { path: string; kind: "page" | "route" }[] {
  const found: { path: string; kind: "page" | "route" }[] = [];
  for (const name of readdirSync(directory)) {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) {
      const segment = name.startsWith("[...")
        ? "get-session"
        : name.startsWith("[")
          ? randomUUID()
          : name.startsWith("(")
            ? ""
            : name;
      found.push(...routes(full, segment ? `${prefix}/${segment}` : prefix));
    } else if (name === "page.tsx") found.push({ path: prefix || "/", kind: "page" });
    else if (name === "route.ts") found.push({ path: prefix || "/", kind: "route" });
  }
  return found;
}

async function get(route: string, init: RequestInit = {}) {
  return fetch(`${base}${route}`, { redirect: "manual", ...init });
}

function toLogin(response: Response) {
  const location = response.headers.get("location") ?? "";
  return [301, 302, 303, 307, 308].includes(response.status) && new URL(location, base).pathname === "/login";
}

async function main() {
  const health = await get("/api/health");
  if (!health.ok) throw new Error(`The server at ${base} is not answering /api/health`);

  for (const route of routes()) {
    const response = await get(route.path);
    const body = await response.text();
    if (route.path === "/api/health") {
      expect(response.status === 200 && body === '{"status":"ok"}', "/api/health says only that the app is up");
    } else if (route.path.startsWith("/api/auth/")) {
      expect(response.status === 200 && !/prometheus/i.test(body), `${route.path} answers before the gate without naming the product`);
    } else if (isOpen(route.path)) {
      expect(response.status === 200, `${route.path} is on the list and answers`);
      expect(!/prometheus/i.test(body), `${route.path} does not name the product`);
    } else if (route.path === "/api" || route.path.startsWith("/api/")) {
      expect(response.status === 401, `${route.path} refuses with 401`);
    } else {
      expect(toLogin(response), `${route.path} sends to sign-in`);
    }
  }

  /* Paths that are not routes, and the parts Next.js adds itself. */
  expect((await get("/api")).status === 401, "/api refuses with 401");
  expect((await get("/api/anything")).status === 401, "an unknown /api path refuses with 401");
  expect(toLogin(await get("/no-such-page")), "an unknown page sends to sign-in, revealing nothing");
  expect(toLogin(await get("/_next/image?url=%2Fx&w=64&q=75")), "the image optimizer is behind the gate");
  expect(
    (await get("/api/descargas/" + randomUUID(), { headers: { cookie: "pmedia.session_token=forged" } })).status === 401,
    "a forged session cookie gets nothing from an internal route",
  );
  const signUp = await get("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ name: "N", email: "n@gate.example", password: "nobody-password-1" }),
  });
  expect(signUp.status === 403, "public sign-up is refused");

  console.log(failures.length ? `\n${failures.length} check(s) failed.` : "\nAll gate checks passed.");
  process.exit(failures.length ? 1 : 0);
}

main().catch((error) => {
  console.error("The gate check stopped:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
