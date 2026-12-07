"use server";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
// Account management is outside the core app since 0.2.0 (owner,
// 2026-11-15); its imports and actions stay below as comments.
// import {
//   accessUrl,
//   createAccount,
//   issueAccessLink,
//   setActive,
//   setRole,
// } from "@/lib/access";
import type { ActionState } from "@/lib/action-state";
import { cancelDownload, removeFile, repeatDownload, requestDownload } from "@/lib/queue";
// import { cancelDownload, removeFile, repeatDownload, requestDownload } from "@/lib/downloads";
// import { env } from "@/lib/env";
import { UserError } from "@/lib/errors";
import { requireMember } from "@/lib/members";
import { USE } from "@/lib/roles";
import { actorId } from "@/lib/session";

/* Every server action (docs/MEDIA.md, section 7). Each one reads the
   session, then checks the account, its profile and its authenticator
   code on the server before the queue is touched. */

function failure(error: unknown): ActionState {
  if (error instanceof UserError) return { error: error.message };
  if (error instanceof ZodError) return { error: "Revisa los campos y sus límites." };
  console.error("Prometheus Media: an action failed.");
  return { error: "Servicio no disponible. Intenta nuevamente." };
}

async function run(work: () => Promise<ActionState | void>): Promise<ActionState> {
  const actor = await actorId();
  if (!actor) return { error: "Tu sesión terminó. Vuelve a iniciar sesión." };
  try {
    await requireMember(actor, USE);
    const result = await work();
    revalidatePath("/", "layout");
    return result ?? { ok: "Guardado." };
  } catch (error) {
    return failure(error);
  }
}

function text(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}

/* Downloads */

export async function requestDownloadAction(_: ActionState, data: FormData) {
  return run(async () => {
    await requestDownload({
      url: text(data, "url"),
      kind: text(data, "kind"),
      quality: text(data, "quality"),
      audio: text(data, "audio"),
    });
    return { ok: "En cola. La descarga aparece abajo con su avance." };
  });
}

export async function cancelDownloadAction(_: ActionState, data: FormData) {
  return run(async () => {
    cancelDownload(text(data, "id"));
    return { ok: "Cancelada." };
  });
}

export async function removeFileAction(_: ActionState, data: FormData) {
  return run(async () => {
    await removeFile(text(data, "id"));
    return { ok: "Archivo eliminado del servidor." };
  });
}

export async function repeatDownloadAction(_: ActionState, data: FormData) {
  return run(async () => {
    await repeatDownload(text(data, "id"));
    return { ok: "En cola de nuevo." };
  });
}

// --- Accounts, out of the core app (commented out) ---
// /* Accounts */
//
// export async function createAccountAction(_: ActionState, data: FormData) {
//   return run(async (actor) => {
//     const { token } = await createAccount(actor, {
//       name: text(data, "name"),
//       email: text(data, "email"),
//       role: text(data, "role"),
//     });
//     return {
//       ok: "Cuenta creada. Entrega este enlace a su titular: sirve una vez y vence en 72 horas. No se volverá a mostrar.",
//       link: accessUrl(env.origin, token),
//     };
//   });
// }
//
// export async function issueLinkAction(_: ActionState, data: FormData) {
//   return run(async (actor) => {
//     const token = await issueAccessLink(actor, text(data, "id"));
//     return {
//       ok: "Enlace nuevo. Sirve una vez y vence en 72 horas; el anterior dejó de funcionar.",
//       link: accessUrl(env.origin, token),
//     };
//   });
// }
//
// export async function setRoleAction(_: ActionState, data: FormData) {
//   return run(async (actor) => {
//     await setRole(actor, text(data, "id"), text(data, "role"));
//     return { ok: "Perfil actualizado." };
//   });
// }
//
// export async function setActiveAction(_: ActionState, data: FormData) {
//   return run(async (actor) => {
//     const active = text(data, "active") === "true";
//     await setActive(actor, text(data, "id"), active);
//     return { ok: active ? "Cuenta activada." : "Cuenta desactivada; sus sesiones terminaron." };
//   });
// }
