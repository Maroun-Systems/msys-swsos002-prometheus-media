"use client";
import Link from "next/link";
import { useActionState } from "react";
import { setPasswordAction } from "./actions";

/* The password twice. Once saved, the form gives way to the way in. */
export default function PasswordForm({ token, email }: { token: string; email: string }) {
  const [state, run, pending] = useActionState(setPasswordAction, {});
  if (state.ok)
    return (
      <div role="status" className="stack">
        <p className="notice">{state.ok}</p>
        <Link className="button primary" href="/login">
          Iniciar sesión
        </Link>
      </div>
    );
  return (
    <form action={run}>
      <input type="hidden" name="token" value={token} />
      <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      <label>
        Contraseña
        <input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </label>
      <label>
        Repite la contraseña
        <input name="repeat" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </label>
      {state.error && (
        <p className="alert" role="alert">
          {state.error}
        </p>
      )}
      <button className="primary" disabled={pending}>
        {pending ? "Procesando…" : "Guardar contraseña"}
      </button>
    </form>
  );
}
