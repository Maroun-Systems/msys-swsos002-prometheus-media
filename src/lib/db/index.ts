import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";
function connect() {
  /* The pool size stays postgres.js's default of 10; a run against a
     single-connection server asks for less with `?max=1` in DATABASE_URL. */
  return drizzle(postgres(env.databaseUrl, { connect_timeout: 10 }), {
    schema,
  });
}
export type DB = ReturnType<typeof connect>;
let connection: DB | undefined;
export function getDb() {
  return (connection ??= connect());
}
/* Connects on first use, so a build without DATABASE_URL never opens one. */
export const db = new Proxy({} as DB, {
  get(_target, property) {
    const client = getDb();
    const value = Reflect.get(client, property);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
