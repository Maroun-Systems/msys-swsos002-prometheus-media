import type { Metadata } from "next";
import "./globals.css";

/* No product name here: the sign-in pages answer before the gate
  . Pages behind the gate set their own titles. */
export const metadata: Metadata = {
  title: { default: "Acceso", template: "%s" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
