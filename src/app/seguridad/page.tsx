import { viewer } from "@/lib/session";
import SecurityPanel from "./security-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seguridad · Prometheus Media" };

/* Account security (docs/MEDIA.md, section 10): the authenticator code,
   required before anything else, and new backup codes. */
export default async function Security() {
  const me = await viewer(undefined, { allowSetup: true });
  return <SecurityPanel enabled={me.twoFactorEnabled} email={me.email} />;
}
