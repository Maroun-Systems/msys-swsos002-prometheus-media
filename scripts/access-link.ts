import { z } from "zod";
import { accessUrl, issueAccessLinkFromHost } from "../src/lib/access";
import { env } from "../src/lib/env";

/* A one-time access link for one account (docs/MEDIA.md, section 10),
   for the owner's own forgotten password. The host sysadmin runs it inside
   the container, only on the owner's word, and hands the link over the
   way the owner and the sysadmin agree. */
async function main() {
  const config = z
    .object({
      PMEDIA_ACCESS_LINK: z.literal("YES"),
      ACCESS_EMAIL: z.string().trim().min(3).max(320),
    })
    .parse(process.env);
  const token = await issueAccessLinkFromHost(config.ACCESS_EMAIL);
  console.log(`One-time access link, valid 72 hours: ${accessUrl(env.origin, token)}`);
  process.exit(0);
}
main().catch(() => {
  console.error("Access link refused or failed. Check the authorization and the email. Nothing was changed.");
  process.exit(1);
});
