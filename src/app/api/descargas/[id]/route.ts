import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { UserError } from "@/lib/errors";
import { fileForDelivery } from "@/lib/queue";
// import { fileForDelivery } from "@/lib/downloads";
import { requireMember } from "@/lib/members";
import { USE } from "@/lib/roles";
import { actorId } from "@/lib/session";

/* Hands a finished file to the browser (docs/MEDIA.md, section 8). An
   internal route: it answers only a signed-in account with its
   authenticator code on. */
export const dynamic = "force-dynamic";

const types: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".opus": "audio/ogg",
  ".ogg": "audio/ogg",
};

function disposition(name: string) {
  const plain = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "no-store" };
  const actor = await actorId();
  if (!actor) return Response.json({ error: "Sesión requerida." }, { status: 401, headers });
  const { id } = await params;
  try {
    await requireMember(actor, USE);
    const file = await fileForDelivery(id);
    // const file = await fileForDelivery(actor, id);
    const body = Readable.toWeb(createReadStream(file.path)) as ReadableStream<Uint8Array>;
    return new Response(body, {
      headers: {
        ...headers,
        "Content-Type": types[path.extname(file.name).toLowerCase()] ?? "application/octet-stream",
        "Content-Length": String(file.size),
        "Content-Disposition": disposition(file.name),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof UserError)
      return Response.json({ error: error.message }, { status: 404, headers });
    console.error("Prometheus Media: a file could not be delivered.");
    return Response.json({ error: "Servicio no disponible." }, { status: 503, headers });
  }
}
