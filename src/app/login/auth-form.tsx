"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BackupCodeField,
  CodeField,
  authPost,
  challengeEnded,
  twoFactorMessage,
} from "@/components/two-factor";

/* Sign-in (docs/MEDIA.md, section 10): email and password, then the
   authenticator code. It answers before the gate, so it names no product
  . An account that has not turned the code on yet
   signs in with its password and is sent to Seguridad to turn it on. */
export default function AuthForm() {
  const router = useRouter();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [challenge, setChallenge] = useState<null | "totp" | "backup">(null);
  const enter = () => {
    router.push("/descargas");
    router.refresh();
  };
  const verify = async (kind: "totp" | "backup", code: string) => {
    setError("");
    setBusy(true);
    try {
      const { ok, status, result } = await authPost(
        kind === "totp" ? "two-factor/verify-totp" : "two-factor/verify-backup-code",
        { code },
      );
      if (ok) return enter();
      if (challengeEnded(result.code)) setChallenge(null);
      setError(twoFactorMessage(status, result.code));
    } catch {
      setError("Credenciales inválidas o servicio no disponible.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="auth">
      <p className="eyebrow">ACCESO</p>
      <h1>{challenge ? "Verificación en dos pasos." : "Iniciar sesión."}</h1>
      <p>
        {challenge === "totp"
          ? "Escribe el código de 6 dígitos de tu aplicación de autenticación."
          : challenge === "backup"
            ? "Escribe uno de tus códigos de respaldo. Cada código sirve una sola vez."
            : "Entra con tu cuenta."}
      </p>
      {challenge ? (
        <form
          key={challenge}
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            void verify(
              challenge,
              String(fields.get(challenge === "totp" ? "code" : "backup") ?? "").trim(),
            );
          }}
        >
          {challenge === "totp" ? (
            <CodeField busy={busy} onCode={(code) => void verify("totp", code)} />
          ) : (
            <BackupCodeField busy={busy} />
          )}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Procesando…" : "Verificar"}
          </button>
          <div className="two-factor-links">
            <button
              type="button"
              className="link"
              onClick={() => {
                setError("");
                setChallenge(challenge === "totp" ? "backup" : "totp");
              }}
            >
              {challenge === "totp"
                ? "Usar un código de respaldo"
                : "Usar la aplicación de autenticación"}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                setError("");
                setChallenge(null);
              }}
            >
              Volver al acceso
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setBusy(true);
            const fields = new FormData(event.currentTarget);
            try {
              const response = await fetch("/api/auth/sign-in/email", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  email: fields.get("email"),
                  password: fields.get("password"),
                }),
              });
              const result = (await response.json().catch(() => ({}))) as {
                twoFactorRedirect?: unknown;
              };
              if (!response.ok) throw new Error();
              if (result.twoFactorRedirect === true) {
                setChallenge("totp");
                return;
              }
              enter();
            } catch {
              setError("Credenciales inválidas o servicio no disponible.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Correo electrónico
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              required
            />
          </label>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Procesando…" : "Entrar"}
          </button>
          <p className="meta">
            ¿Olvidaste tu contraseña? Pide un enlace de acceso nuevo a la persona propietaria de
            tu cuenta.
          </p>
        </form>
      )}
    </main>
  );
}
