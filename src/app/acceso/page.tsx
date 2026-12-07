import Link from "next/link";
import { linkStatus } from "@/lib/access";
import { dateTime } from "@/lib/time";
import PasswordForm from "./password-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Acceso" };

/* The page an access link opens (docs/MEDIA.md, section 10). It answers
   before the gate: the token is the only credential, and nothing here
   names the product. */
export default async function Access({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : null;
  const link = await linkStatus(value).catch(() => null);
  return (
    <main className="auth">
      <p className="eyebrow">ACCESO</p>
      {link && value ? (
        <>
          <h1>Hola, {link.name}.</h1>
          <p>
            Elige la contraseña de tu cuenta ({link.email}), de 12 a 128 caracteres. Este enlace
            sirve una vez y vence el {dateTime(link.expiresAt)}. Al guardarla, se cierran las
            sesiones abiertas de tu cuenta.
          </p>
          <PasswordForm token={value} email={link.email} />
        </>
      ) : (
        <>
          <h1>Este enlace ya no es válido.</h1>
          <p>
            Puede que haya vencido, que ya se haya usado o que se haya emitido uno más nuevo. Pide
            un enlace nuevo a la persona propietaria de tu cuenta.
          </p>
          <Link href="/login">Ir al acceso</Link>
        </>
      )}
    </main>
  );
}
