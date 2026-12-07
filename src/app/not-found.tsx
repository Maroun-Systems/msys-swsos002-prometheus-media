import Link from "next/link";

export default function NotFound() {
  return (
    <main className="auth">
      <h1>Página no encontrada</h1>
      <p>La dirección no existe.</p>
      <Link href="/">Volver al inicio</Link>
    </main>
  );
}
