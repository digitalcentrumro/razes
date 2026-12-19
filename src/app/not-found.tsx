import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <LogoMark className="size-8" />
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Pagina nu există")}</h1>
      <p className="max-w-sm text-muted-foreground">{t("Poate a fost mutată sau ștearsă, sau linkul este greșit.")}</p>
      <Button render={<Link href="/app" />}>{t("Înapoi la registru")}</Button>
    </div>
  );
}
