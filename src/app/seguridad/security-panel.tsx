"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Copy, ShieldCheck, ShieldAlert } from "lucide-react";
import { renderSVG } from "uqr";
import { Brand } from "@/components/brand";
import { BackupCodes, CodeField, authPost, twoFactorMessage } from "@/components/two-factor";

/* Account security (docs/MEDIA.md, section 10). The code is required, so
   this screen turns it on and issues new backup codes; it never turns it
   off. Every change asks for the password again; the server keeps the
   secret and the backup codes encrypted and never shows the secret after
   setup. */
type Step =
  | { name: "idle" }
  | { name: "enable-password" }
  | { name: "enable-scan"; uri: string; key: string; codes: string[] }
  | { name: "codes"; codes: string[]; first: boolean }
  | { name: "regenerate-password" };

function setupKey(uri: string) {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

export default function SecurityPanel({ enabled, email }: { enabled: boolean; email: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "idle" }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false);
  const go = (next: Step) => {
    setError("");
    setCopied(false);
    setStep(next);
  };
  const call = async (
    path: string,
    body: unknown,
    then: (result: Record<string, unknown>) => void,
  ) => {
    setError("");
    setBusy(true);
    try {
      const { ok, status, result } = await authPost(path, body);
      if (!ok) return setError(twoFactorMessage(status, result.code));
      then(result);
    } catch {
      setError("Servicio no disponible. Intenta nuevamente.");
    } finally {
      setBusy(false);
    }
  };
  const signOut = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } finally {
      router.push("/login");
      router.refresh();
    }
  };
  const password = (
    <label>
      Contraseña
      <input name="password" type="password" autoComplete="current-password" maxLength={128} required autoFocus />
    </label>
  );
  const cancel = (
    <button type="button" className="link" disabled={busy} onClick={() => go({ name: "idle" })}>
      Cancelar
    </button>
  );
  const alert = error && (
    <p className="alert" role="alert">
      {error}
    </p>
  );
  const confirmCode = (code: string) => {
    if (step.name !== "enable-scan" || busy) return;
    const codes = step.codes;
    void call("two-factor/verify-totp", { code }, () => go({ name: "codes", codes, first: true }));
  };
  let body: React.ReactNode = null;
  switch (step.name) {
    case "idle":
      body = enabled ? (
        <>
          <p className="badge">
            <ShieldCheck size={16} /> La verificación en dos pasos está activada.
          </p>
          <p>Cada inicio de sesión pide tu contraseña y el código de tu aplicación de autenticación.</p>
          <button className="primary" onClick={() => go({ name: "regenerate-password" })}>
            Generar nuevos códigos de respaldo
          </button>
          <p className="meta">
            Si pierdes tu aplicación de autenticación y tus códigos de respaldo, la persona a cargo
            del servidor la restablece con tu palabra y la de la persona propietaria.
          </p>
        </>
      ) : (
        <>
          <p className="badge">
            <ShieldAlert size={16} /> Falta activar la verificación en dos pasos.
          </p>
          <p>
            Antes de usar Prometheus Media, tu cuenta necesita un código de 6 dígitos de una
            aplicación de autenticación como Aegis. Desde entonces, cada inicio de sesión pide tu
            contraseña y ese código.
          </p>
          <button className="primary" onClick={() => go({ name: "enable-password" })}>
            Activar la verificación en dos pasos
          </button>
        </>
      );
      break;
    case "enable-password":
    case "regenerate-password":
      body = (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const value = String(new FormData(event.currentTarget).get("password") ?? "");
            if (step.name === "enable-password")
              void call("two-factor/enable", { password: value, method: "totp" }, (result) => {
                const uri = String(result.totpURI ?? "");
                go({
                  name: "enable-scan",
                  uri,
                  key: setupKey(uri),
                  codes: (result.backupCodes as string[]) ?? [],
                });
              });
            else
              void call("two-factor/generate-backup-codes", { password: value }, (result) =>
                go({ name: "codes", codes: (result.backupCodes as string[]) ?? [], first: false }),
              );
          }}
        >
          <p>
            {step.name === "enable-password"
              ? "Paso 1 de 3. Confirma tu contraseña para empezar."
              : "Confirma tu contraseña para continuar."}
          </p>
          {password}
          {alert}
          <button className="primary" disabled={busy}>
            {busy ? "Procesando…" : "Continuar"}
          </button>
          {cancel}
        </form>
      );
      break;
    case "enable-scan":
      body = (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const code = String(new FormData(event.currentTarget).get("code") ?? "");
            if (/^\d{6}$/.test(code)) confirmCode(code);
            else setError("El código no es válido.");
          }}
        >
          <p>
            Paso 2 de 3. Escanea el código QR con Aegis o tu aplicación de autenticación y escribe
            el código de 6 dígitos que muestra.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local data address, nothing to optimize */}
          <img
            className="two-factor-qr"
            alt="Código QR para la aplicación de autenticación"
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(
              renderSVG(step.uri, { ecc: "M", border: 2 }),
            )}`}
          />
          <a className="button secondary" href={step.uri}>
            Abrir en la app de autenticación
          </a>
          <dl className="two-factor-entry">
            <dt>Emisor</dt>
            <dd>Prometheus Media</dd>
            <dt>Cuenta</dt>
            <dd>{email}</dd>
            <dt>Clave de configuración</dt>
            <dd>
              <code>{step.key}</code>{" "}
              <button
                type="button"
                className="quiet"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(step.key.replace(/ /g, ""));
                    setCopied(true);
                  } catch {}
                }}
              >
                <Copy size={13} /> {copied ? "Copiada" : "Copiar"}
              </button>
            </dd>
          </dl>
          <p className="meta">
            Si no puedes escanear, escribe la clave en la aplicación: tipo TOTP, 6 dígitos, cada 30
            segundos.
          </p>
          <CodeField busy={busy} onCode={confirmCode} />
          {alert}
          <button className="primary" disabled={busy}>
            {busy ? "Procesando…" : "Verificar"}
          </button>
          {cancel}
        </form>
      );
      break;
    case "codes": {
      const first = step.first;
      body = (
        <BackupCodes
          codes={step.codes}
          email={email}
          onDone={() => {
            go({ name: "idle" });
            if (first) router.push("/descargas");
            router.refresh();
          }}
        />
      );
      break;
    }
  }
  return (
    <main className="auth wide">
      <Brand />
      <p className="eyebrow">SEGURIDAD DE LA CUENTA</p>
      <h1>Verificación en dos pasos</h1>
      {body}
      {step.name === "idle" &&
        (enabled ? (
          <Link href="/descargas">
            <ArrowLeft size={13} /> Volver a Descargas
          </Link>
        ) : (
          <button type="button" className="link" disabled={busy} onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        ))}
    </main>
  );
}
