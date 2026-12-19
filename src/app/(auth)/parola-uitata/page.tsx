import type { Metadata } from "next";
import { ForgotHelp } from "@/components/auth/forms";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Parolă uitată") };
}
export default function Page() {
  return <ForgotHelp />;
}
