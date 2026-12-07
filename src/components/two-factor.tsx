"use client";
import { useState } from "react";
import { Copy, Download } from "lucide-react";

/* Shared pieces of the authenticator code (docs/MEDIA.md, section 10):
   the code field, the backup codes block and the messages for the
   server's answers. */
export async function authPost(path: string, body: unknown) {
  const response = await fetch(`/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let result: Record<string, unknown> = {};
  try {
    result = await response.json();
  } catch {}
  return { ok: response.ok, status: response.status, result };
}

/* The challenge is gone (expired, or its attempts are spent): the person
   starts again from the password. */
export function challengeEnded(code: unknown) {
  return code === "INVALID_TWO_FACTOR_COOKIE" || code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE";
}

export function twoFactorMessage(status: number, code: unknown) {
  if (code === "ACCOUNT_TEMPORARILY_LOCKED")
    return "La verificación en dos pasos está bloqueada por intentos fallidos. Intenta de nuevo en 15 minutos.";
  if (challengeEnded(code))
    return "La verificación expiró o superó los intentos. Inicia sesión de nuevo.";
  if (status === 429) return "Demasiados intentos. Espera unos segundos e intenta de nuevo.";
  if (code === "INVALID_PASSWORD") return "La contraseña no es correcta.";
  if (code === "SESSION_NOT_FRESH")
    return "Por seguridad, cierra sesión y vuelve a entrar antes de continuar.";
  if (code === "INVALID_CODE") return "El código no es válido.";
  if (code === "INVALID_BACKUP_CODE") return "El código de respaldo no es válido o ya se usó.";
  return "No fue posible completar la solicitud. Intenta de nuevo.";
}

/* Six digits from the authenticator app. Sends itself on the sixth digit. */
export function CodeField({ busy, onCode }: { busy: boolean; onCode: (code: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <label>
      Código de 6 dígitos
      <input
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        autoFocus
        readOnly={busy}
        value={value}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
          setValue(digits);
          if (digits.length === 6 && !busy) onCode(digits);
        }}
      />
    </label>
  );
}

export function BackupCodeField({ busy }: { busy: boolean }) {
  return (
    <label>
      Código de respaldo
      <input
        name="backup"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={11}
        required
        autoFocus
        readOnly={busy}
        placeholder="xxxxx-xxxxx"
      />
    </label>
  );
}

function codesText(codes: string[], email: string) {
  return [
    "Prometheus Media: códigos de respaldo",
    email,
    new Date().toISOString().slice(0, 10),
    "",
    "Cada código sirve una sola vez para entrar sin la aplicación de autenticación.",
    "",
    ...codes,
    "",
  ].join("\n");
}

/* Shown once. Listo stays off until the person confirms they kept them. */
export function BackupCodes({
  codes,
  email,
  onDone,
}: {
  codes: string[];
  email: string;
  onDone: () => void;
}) {
  const [saved, setSaved] = useState(false),
    [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <p>
        Guarda estos códigos en un lugar seguro. Cada uno sirve una sola vez si no tienes tu
        aplicación de autenticación. No se volverán a mostrar.
      </p>
      <ol className="backup-codes">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ol>
      <div className="two-factor-actions">
        <button
          type="button"
          className="quiet"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([codesText(codes, email)], { type: "text/plain" }),
            );
            const link = document.createElement("a");
            link.href = url;
            link.download = "prometheus-media-codigos.txt";
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download size={14} /> Descargar
        </button>
        <button
          type="button"
          className="quiet"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(codesText(codes, email));
              setCopied(true);
            } catch {}
          }}
        >
          <Copy size={14} /> {copied ? "Copiados" : "Copiar"}
        </button>
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} />
        Guardé mis códigos de respaldo
      </label>
      <button className="primary" disabled={!saved} onClick={onDone}>
        Listo
      </button>
    </div>
  );
}
