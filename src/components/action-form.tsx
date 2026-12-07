"use client";
import { useActionState, useState } from "react";
import { Copy } from "lucide-react";
import type { ActionState } from "@/lib/action-state";

/* A form bound to a server action that answers with a message. A link in
   the answer is shown once, with a copy button, and never again. */
export default function ActionForm({
  action,
  submit,
  children,
  className,
  tone = "primary",
}: {
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  tone?: "primary" | "secondary" | "danger" | "quiet";
}) {
  const [state, run, pending] = useActionState(action, {});
  const [copied, setCopied] = useState(false);
  return (
    <form action={run} className={className}>
      {children}
      {state.error && (
        <p className="alert" role="alert">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="notice" role="status">
          {state.ok}
        </p>
      )}
      {state.link && (
        <div className="link-reveal">
          <code>{state.link}</code>
          <button
            type="button"
            className="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(state.link ?? "");
                setCopied(true);
              } catch {}
            }}
          >
            <Copy size={14} /> {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
      )}
      <button className={tone} disabled={pending}>
        {pending ? "Procesando…" : submit}
      </button>
    </form>
  );
}
