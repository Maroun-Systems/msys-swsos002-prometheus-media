import { z } from "zod";
import { resetTwoFactor } from "../src/lib/two-factor-reset";

/* Clears the authenticator code for one named account (docs/MEDIA.md,
   section 10). The host sysadmin runs it inside the container, only on
   the owner's word. Prints no secret. */
async function main() {
  const config = z
    .object({
      PMEDIA_RESET_TWO_FACTOR: z.literal("YES"),
      RESET_EMAIL: z.string().trim().min(3).max(320),
    })
    .parse(process.env);
  await resetTwoFactor(config.RESET_EMAIL);
  console.log(
    `Two-factor reset for ${config.RESET_EMAIL.toLowerCase()}. The account signs in with its password and must turn the code on again in Seguridad before it can download.`,
  );
  process.exit(0);
}
main().catch(() => {
  console.error("Two-factor reset refused or failed. Check the authorization and the email. Nothing was changed.");
  process.exit(1);
});
