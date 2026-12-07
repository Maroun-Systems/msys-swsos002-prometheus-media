import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/* Health (docs/MEDIA.md, section 9): says only whether the app is up. No
   product name, version or setting, because it answers before the gate. */
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
