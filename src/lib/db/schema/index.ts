export * from "./auth";
import {
  pgTable,
  text,
  timestamp,
  uuid,
  // integer,
  // bigint,
  // jsonb,
  // index,
  // check,
} from "drizzle-orm/pg-core";
// import { sql } from "drizzle-orm";
import { user } from "./auth";

/* The database holds the accounts and their sign-in (auth.ts) and the
   one-time access links. The downloads live in the server's memory
   (src/lib/queue.ts), so the downloads table and the record stay below as
   comments, outside the core app since 0.2.0 (owner, 2026-11-15). */

// /* The data model (docs/MEDIA.md, section 5). The database holds the
//    requests, their state and the record; the files themselves sit on the
//    data disk only until they expire. */
//
// export const downloads = pgTable(
//   "pmedia_downloads",
//   {
//     id: uuid("id").primaryKey().defaultRandom(),
//     userId: text("user_id")
//       .notNull()
//       .references(() => user.id),
//     url: text("url").notNull(),
//     site: text("site").notNull().default(""),
//     mediaId: text("media_id").notNull().default(""),
//     title: text("title").notNull().default(""),
//     uploader: text("uploader").notNull().default(""),
//     durationSeconds: integer("duration_seconds"),
//     kind: text("kind").notNull(),
//     format: text("format").notNull(),
//     quality: text("quality").notNull(),
//     state: text("state").notNull().default("queued"),
//     progress: integer("progress").notNull().default(0),
//     error: text("error"),
//     fileName: text("file_name"),
//     fileSize: bigint("file_size", { mode: "number" }),
//     deliveries: integer("deliveries").notNull().default(0),
//     createdAt: timestamp("created_at", { withTimezone: true })
//       .notNull()
//       .defaultNow(),
//     startedAt: timestamp("started_at", { withTimezone: true }),
//     finishedAt: timestamp("finished_at", { withTimezone: true }),
//     expiresAt: timestamp("expires_at", { withTimezone: true }),
//   },
//   (table) => [
//     check(
//       "pmedia_downloads_choice",
//       sql`(${table.kind} = 'video' and ${table.format} = 'mp4' and ${table.quality} in ('best','1080','720','480','360')) or (${table.kind} = 'audio' and ${table.format} in ('mp3','m4a','opus') and ${table.quality} = 'best')`,
//     ),
//     check(
//       "pmedia_downloads_state",
//       sql`${table.state} in ('queued','running','done','failed','canceled','expired')`,
//     ),
//     check(
//       "pmedia_downloads_progress",
//       sql`${table.progress} between 0 and 100`,
//     ),
//     index("pmedia_downloads_state_idx").on(table.state, table.createdAt),
//     index("pmedia_downloads_user_idx").on(table.userId, table.createdAt),
//   ],
// );

export const accessLinks = pgTable("pmedia_access_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// export const audit = pgTable(
//   "pmedia_audit",
//   {
//     id: uuid("id").primaryKey().defaultRandom(),
//     actorId: text("actor_id")
//       .notNull()
//       .references(() => user.id),
//     action: text("action").notNull(),
//     targetId: text("target_id").notNull(),
//     details: jsonb("details").notNull(),
//     createdAt: timestamp("created_at", { withTimezone: true })
//       .notNull()
//       .defaultNow(),
//   },
//   (table) => [index("pmedia_audit_created_idx").on(table.createdAt)],
// );
