"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, ShieldCheck, UserRound } from "lucide-react";

/* The account menu in the top bar: who is signed in, the running
   release, account security and sign out. WAI-ARIA menu button: Enter,
   Space or the arrows open it, the arrows, Home and End move inside it,
   Escape closes it and returns to the button. */
export default function AccountMenu({
  name,
  email,
  version,
}: {
  name: string;
  email: string;
  version: string;
}) {
  const router = useRouter(),
    id = useId(),
    trigger = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null),
    [open, setOpen] = useState(false),
    [first, setFirst] = useState<"first" | "last">("first"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const items = () =>
    Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const show = (where: "first" | "last") => {
    setError("");
    setFirst(where);
    setOpen(true);
  };
  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const list = Array.from(
      menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    (first === "last" ? list[list.length - 1] : list[0])?.focus();
  }, [open, first]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const onMenuKey = (event: React.KeyboardEvent) => {
    const list = items(),
      at = list.indexOf(document.activeElement as HTMLElement),
      move = (index: number) => list[(index + list.length) % list.length]?.focus();
    switch (event.key) {
      case "ArrowDown":
        move(at + 1);
        break;
      case "ArrowUp":
        move(at - 1);
        break;
      case "Home":
        move(0);
        break;
      case "End":
        move(list.length - 1);
        break;
      case "Escape":
        close();
        break;
      case "Tab":
        close();
        return;
      default:
        return;
    }
    event.preventDefault();
  };
  async function signOut() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) {
        setError("No fue posible cerrar la sesión.");
        return;
      }
      setOpen(false);
      router.push("/login");
      router.refresh();
    } catch {
      setError("No fue posible cerrar la sesión. Intenta nuevamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="account">
      <button
        ref={trigger}
        id={`${id}-button`}
        type="button"
        className="quiet account-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => (open ? close(false) : show("first"))}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            show(event.key === "ArrowUp" ? "last" : "first");
          }
        }}
      >
        <UserRound size={15} />
        Cuenta
        <ChevronDown size={14} />
      </button>
      {open && (
        <div
          ref={menu}
          id={`${id}-menu`}
          role="menu"
          aria-labelledby={`${id}-button`}
          className="account-menu"
          onKeyDown={onMenuKey}
        >
          <div className="account-who">
            <strong>{name || email}</strong>
            {name && <span>{email}</span>}
            <span>Prometheus Media {version}</span>
          </div>
          <div role="separator" />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              close();
              router.push("/seguridad");
            }}
          >
            <ShieldCheck size={15} />
            Seguridad de la cuenta
          </button>
          <div role="separator" />
          {error && (
            <p className="account-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            aria-disabled={busy || undefined}
            onClick={() => void signOut()}
          >
            <ArrowUpRight size={15} />
            {busy ? "Cerrando sesión…" : "Cerrar sesión"}
          </button>
        </div>
      )}
    </div>
  );
}
