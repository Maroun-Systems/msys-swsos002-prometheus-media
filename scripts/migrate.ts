import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

/* Applies database/migrations (docs/MEDIA.md, section 3). Refuses to run
   without PMEDIA_RUN_MIGRATIONS=YES and DATABASE_URL. Prints no secret. */
async function main() {
  if (process.env.PMEDIA_RUN_MIGRATIONS !== "YES" || !process.env.DATABASE_URL)
    throw new Error("Explicit authorization and target required");
  const client = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 10 });
  let locked = false;
  try {
    await client`set lock_timeout = '30s'`;
    await client`select pg_advisory_lock(1114202601)`;
    locked = true;
    await migrate(drizzle(client), { migrationsFolder: "./database/migrations" });
    console.log("Prometheus Media migrations applied. Verify schema, journal and runtime privileges separately.");
  } finally {
    try {
      if (locked) await client`select pg_advisory_unlock(1114202601)`;
    } finally {
      await client.end({ timeout: 5 });
    }
  }
}
main().catch(() => {
  console.error("Migration refused or failed. Review the authorized target and journal; no credentials are logged.");
  process.exitCode = 1;
});
