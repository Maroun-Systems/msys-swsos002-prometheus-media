"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/* While a download of this list is waiting or running, the open page
   refreshes itself every 2 seconds to show its progress, and stops when
   none is left. It runs only in the person's open browser tab; the server
   has no timer (docs/MEDIA.md, section 8). */
export default function LiveRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), 2_000);
    return () => clearInterval(timer);
  }, [active, router]);
  return active ? (
    <p className="meta" role="status">
      Actualizando el avance cada 2 segundos.
    </p>
  ) : null;
}
