import Link from "next/link";
import { Flame } from "lucide-react";

/* The name and mark behind the gate. A placeholder mark until the owner
   gives the product its own. */
export function Brand({ href = "/descargas" }: { href?: string }) {
  return (
    <Link className="brand" href={href}>
      <Flame size={24} aria-hidden="true" />
      <span>
        Prometheus Media
        <small>Descargas propias</small>
      </span>
    </Link>
  );
}
