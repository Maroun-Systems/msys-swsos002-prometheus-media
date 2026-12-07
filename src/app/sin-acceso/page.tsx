import Link from "next/link";

export const metadata = { title: "Sin acceso" };

export default function NoAccess() {
  return (
    <main className="auth">
      <p className="eyebrow">ACCESO</p>
      <h1>Sin acceso</h1>
      <p>Esta cuenta no tiene un perfil activo. Pide acceso a la persona propietaria.</p>
      <Link href="/login">Volver al acceso</Link>
    </main>
  );
}
