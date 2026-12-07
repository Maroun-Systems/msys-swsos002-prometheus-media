import { eq } from "drizzle-orm";
import { db } from "./db";
import { session, twoFactor, user } from "./db/schema";
// import { audit } from "./db/schema";
// import { auditRow } from "./audit";

/* Lost authenticator and lost backup codes (docs/MEDIA.md, section 10):
   clears the code for one account, signs it out everywhere. (Its record
   write is outside the core app since 0.2.0 and stays as a comment.) The account must turn the code on again before it
   can download. Run on the host on the owner's word, never from the app. */
export async function resetTwoFactor(email: string) {
  const target = email.trim().toLowerCase();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, target))
      .for("update");
    if (!row) throw new Error("No account with that email");
    await tx.delete(twoFactor).where(eq(twoFactor.userId, row.id));
    await tx
      .update(user)
      .set({ twoFactorEnabled: false, updatedAt: new Date() })
      .where(eq(user.id, row.id));
    await tx.delete(session).where(eq(session.userId, row.id));
//     await tx
//       .insert(audit)
//       .values(auditRow(row.id, "two-factor.reset", row.id, { by: "host command" }));
    return row.id;
  });
}
