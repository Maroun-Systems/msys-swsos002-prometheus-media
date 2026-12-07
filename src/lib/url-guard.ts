import { lookup } from "node:dns/promises";
import net from "node:net";
import { UserError } from "./errors";

/* What a download may point at (docs/MEDIA.md, section 8). The server
   fetches the address itself, so an address on a private or internal
   network is refused: the tool must not become a way into the house's own
   network. The name is resolved here and every address it resolves to is
   checked. Limit, stated: a site that redirects to a private address after
   this check is not caught here; the server's own network placement is
   the second line (section 3). The product walk passes allowPrivate to
   reach its own local test server; nothing in the app passes it. */

const blocked = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(address, prefix, "ipv6");

export function isPrivateAddress(address: string) {
  const kind = net.isIP(address);
  if (kind === 4) return blocked.check(address, "ipv4");
  if (kind === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped?.[1]) return blocked.check(mapped[1], "ipv4");
    return blocked.check(address, "ipv6");
  }
  return true;
}

const INVALID = "Escribe una dirección completa que empiece con https:// o http://.";
const PRIVATE =
  "Esa dirección apunta a una red privada o interna. Solo se descargan direcciones públicas.";

export async function checkUrl(raw: string, options: { allowPrivate?: boolean } = {}) {
  const text = raw.trim();
  if (!text || text.length > 2048) throw new UserError(INVALID);
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new UserError(INVALID);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new UserError(INVALID);
  if (url.username || url.password)
    throw new UserError("La dirección no puede llevar usuario ni contraseña.");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) throw new UserError(INVALID);
  if (options.allowPrivate) return url;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    (!net.isIP(host) && !host.includes("."))
  )
    throw new UserError(PRIVATE);

  let addresses: string[];
  if (net.isIP(host)) addresses = [host];
  else {
    try {
      addresses = (await lookup(host, { all: true, verbatim: true })).map((entry) => entry.address);
    } catch {
      throw new UserError("No fue posible encontrar ese sitio. Revisa la dirección.");
    }
  }
  if (!addresses.length || addresses.some(isPrivateAddress)) throw new UserError(PRIVATE);
  return url;
}
