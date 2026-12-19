import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/forms";
import { getT } from "@/i18n/server";
import { signupOpen, userCount } from "@/server/instance";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Autentificare") };
}

export default async function Page() {
  // A new installation has no account yet: its first visitor sets it up.
  if ((await userCount()) === 0) redirect("/configurare");
  return (
    <Suspense>
      <SignInForm signup={await signupOpen()} />
    </Suspense>
  );
}
