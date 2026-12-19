"use client";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Ceva n-a mers")}</h1>
      <p className="max-w-sm text-muted-foreground">
        {t("Datele tale sunt în siguranță. Încearcă din nou; dacă problema persistă, spune-i administratorului instalării.")}
      </p>
      <Button onClick={reset}>{t("Încearcă din nou")}</Button>
    </div>
  );
}
