"use client";
import Link from "next/link";

export default function Failure({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="auth">
      <h1>Página no disponible</h1>
      <p>No fue posible cargar esta página. Intenta de nuevo en unos segundos.</p>
      <button className="primary" onClick={reset}>
        Reintentar
      </button>
      <Link href="/">Volver al inicio</Link>
    </main>
  );
}
