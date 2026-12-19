import { redirect } from "next/navigation";

/** An installation has no presentation page: the address opens the app (or sign-in, see src/proxy.ts). */
export default function Home() {
  redirect("/app");
}
