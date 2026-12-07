import { redirect } from "next/navigation";

/* The home is Descargas; the guard sends anyone signed out to sign-in. */
export default function Home() {
  redirect("/descargas");
}
