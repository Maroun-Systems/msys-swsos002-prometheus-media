import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { user, account } from "../src/lib/db/schema/auth";

/* The first account (docs/MEDIA.md, section 3): the owner, with the email
   given in BOOTSTRAP_OWNER_EMAIL, on an empty database only. The values are
   removed from the server's settings afterwards. */
async function main() {
  const config = z
    .object({
      PMEDIA_BOOTSTRAP_OWNER: z.literal("YES"),
      DATABASE_URL: z.string().min(1),
      BOOTSTRAP_OWNER_EMAIL: z.string().trim().toLowerCase().pipe(z.email().max(320)),
      BOOTSTRAP_OWNER_NAME: z.string().trim().min(1).max(120),
      BOOTSTRAP_OWNER_PASSWORD: z.string().min(12).max(128),
    })
    .parse(process.env);
  const client = postgres(config.DATABASE_URL, { max: 1, connect_timeout: 10 });
  try {
    await drizzle(client).transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(1114202602)`);
      if ((await tx.select({ id: user.id }).from(user).limit(1)).length)
        throw new Error("Bootstrap requires an empty identity realm");
      const id = randomUUID(),
        now = new Date();
      await tx.insert(user).values({
        id,
        email: config.BOOTSTRAP_OWNER_EMAIL,
        name: config.BOOTSTRAP_OWNER_NAME,
        appRole: "owner",
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: id,
        providerId: "credential",
        userId: id,
        password: await hashPassword(config.BOOTSTRAP_OWNER_PASSWORD),
        createdAt: now,
        updatedAt: now,
      });
    });
    console.log(
      "Owner created. Remove all bootstrap values immediately. At first sign-in the owner turns on the authenticator code in Seguridad.",
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}
main().catch(() => {
  console.error(
    "Owner bootstrap refused or failed. Check private input and existing identity state. No existing account was overwritten.",
  );
  process.exitCode = 1;
});
