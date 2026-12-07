import Link from "next/link";
import AccountMenu from "@/components/account-menu";
import { Brand } from "@/components/brand";
import type { Member } from "@/lib/members";
import { USE, type Role } from "@/lib/roles";
// import { OWNER } from "@/lib/roles";
import { VERSION } from "@/lib/version";

/* The core app has one screen. Cuentas, Registro and Acerca are outside the
   core since 0.2.0 and stay here as comments (owner, 2026-11-15). */
const nav: { href: string; label: string; roles: Role[] }[] = [
  { href: "/descargas", label: "Descargas", roles: USE },
  // { href: "/cuentas", label: "Cuentas", roles: OWNER },
  // { href: "/registro", label: "Registro", roles: OWNER },
  // { href: "/acerca", label: "Acerca", roles: USE },
];

/* The frame of every screen behind the gate (docs/MEDIA.md, section 7):
   the screens this profile may open and the account menu. */
export default function Shell({
  me,
  active,
  title,
  lead,
  children,
}: {
  me: Member;
  active: string;
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="app-top">
        <Brand />
        <nav>
          {nav
            .filter((item) => item.roles.includes(me.role))
            .map((item) => (
              <Link key={item.href} href={item.href} aria-current={item.href === active ? "page" : undefined}>
                {item.label}
              </Link>
            ))}
        </nav>
        <AccountMenu name={me.name} email={me.email} version={VERSION} />
      </header>
      <main className="app-main">
        <header>
          <h1>{title}</h1>
          {lead && <p>{lead}</p>}
        </header>
        {children}
      </main>
    </>
  );
}
