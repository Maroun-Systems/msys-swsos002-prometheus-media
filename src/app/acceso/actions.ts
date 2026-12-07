"use server";
import { redeemAccessLink } from "@/lib/access";
import type { ActionState } from "@/lib/action-state";
import { UserError } from "@/lib/errors";

/* The password set through an access link (docs/MEDIA.md, section 10). */
export async function setPasswordAction(_: ActionState, data: FormData): Promise<ActionState> {
  const token = String(data.get("token") ?? "");
  const password = String(data.get("password") ?? "");
  if (password !== String(data.get("repeat") ?? ""))
    return { error: "Las dos contraseñas no coinciden." };
  try {
    await redeemAccessLink(token, password);
    return { ok: "Tu contraseña quedó guardada. Ya puedes iniciar sesión." };
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    console.error("Prometheus Media: an access link could not be used.");
    return { error: "Servicio no disponible. Intenta nuevamente." };
  }
}
