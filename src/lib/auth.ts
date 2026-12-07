import { eq } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
  isAPIError,
} from "better-auth/api";
import { twoFactor } from "better-auth/plugins/two-factor";
import { db, type DB } from "./db";
import * as schema from "./db/schema/auth";
// import { audit } from "./db/schema";
// import { auditRow } from "./audit";
import { env } from "./env";
import { COOKIE_PREFIX } from "./open-routes";
import { isRole } from "./roles";

/* Sign-in (docs/MEDIA.md, section 10): email and password, public sign-up
   closed, and the authenticator code with Fleet360's settings. The code is
   required: an account without it reaches Seguridad and nothing else, and
   it cannot be turned off from the app (a lost authenticator is the host
   command). There is no email: a forgotten password is a new access link
   from the owner, so the reset endpoints are off. */
export type TwoFactorEvent = "enabled" | "backup-codes";

const unusedPaths = [
  "/two-factor/get-totp-uri",
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
  "/two-factor/disable",
  "/request-password-reset",
  "/reset-password",
];

export function createAuth(
  database: DB,
  config: { secret: string; baseURL: string },
) {
  /* The record is outside the core app since 0.2.0 (owner, 2026-11-15):
     the write stays below as a comment and the hooks call a no-op. */
  const changed = async (account: { id: string }, event: TwoFactorEvent) => {
    void [account, event, database];
    // try {
    //   await database
    //     .insert(audit)
    //     .values(auditRow(account.id, `two-factor.${event}`, account.id));
    // } catch {
    //   console.error("Prometheus Media: two-factor change not written to the record.");
    // }
  };
  return betterAuth({
    appName: "Prometheus Media",
    secret: config.secret,
    baseURL: config.baseURL,
    trustedOrigins: [config.baseURL],
    database: drizzleAdapter(database, { provider: "pg", schema }),
    /* Behind the Cloudflare tunnel, CF-Connecting-IP carries the client's
       address; X-Forwarded-For carries more than one, which BetterAuth
       treats as unknown, so every client would share one rate-limit bucket. */
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
    },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
    disabledPaths: unusedPaths,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    user: {
      additionalFields: {
        appRole: {
          type: "string",
          required: false,
          defaultValue: "none",
          input: false,
        },
        active: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false,
        },
      },
    },
    /* Authenticator codes only (Aegis and any RFC 6238 app): six digits
       every 30 seconds, ten single-use backup codes stored encrypted. */
    plugins: [
      twoFactor({
        issuer: "Prometheus Media",
        totpOptions: { digits: 6, period: 30 },
        backupCodeOptions: {
          amount: 10,
          length: 10,
          storeBackupCodes: "encrypted",
        },
      }),
    ],
    hooks: {
      /* Every sign-in asks for the code: a request to trust the device is
         refused instead of silently ignored. */
      before: createAuthMiddleware(async (ctx) => {
        if (
          (ctx.path === "/two-factor/verify-totp" ||
            ctx.path === "/two-factor/verify-backup-code") &&
          (ctx.body as { trustDevice?: unknown } | undefined)?.trustDevice
        )
          throw new APIError("BAD_REQUEST", {
            message: "Trusted devices are not allowed.",
          });
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/two-factor/generate-backup-codes") return;
        const returned = ctx.context.returned;
        if (
          !returned ||
          isAPIError(returned) ||
          (returned as { status?: unknown }).status !== true
        )
          return;
        const current = await getSessionFromCtx(ctx);
        if (current) await changed(current.user, "backup-codes");
      }),
    },
    databaseHooks: {
      /* An account turned off, or without a profile, gets no session. */
      session: {
        create: {
          before: async (session) => {
            const [row] = await database
              .select({ active: schema.user.active, appRole: schema.user.appRole })
              .from(schema.user)
              .where(eq(schema.user.id, session.userId));
            if (!row?.active || !isRole(row.appRole)) return false;
          },
        },
      },
      user: {
        update: {
          after: async (account, context) => {
            if (
              context?.path === "/two-factor/verify-totp" &&
              account.twoFactorEnabled === true
            )
              await changed(account, "enabled");
          },
        },
      },
    },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return (instance ??= createAuth(db, {
    secret: env.secret,
    baseURL: env.origin,
  }));
}
