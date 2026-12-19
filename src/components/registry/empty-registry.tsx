"use client";
import { useState } from "react";
import { Tape } from "@/components/tape";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { AddMembersDialog } from "./add-members";

export function EmptyRegistry({
  unit,
  openImport,
  canSend = true,
  egalitarian = false,
}: {
  unit: string;
  openImport?: boolean;
  canSend?: boolean;
  egalitarian?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(!!openImport);
  return (
    <div className="rounded-lg border border-dashed border-input px-10 py-16">
      <div className="mx-auto max-w-[40rem] text-center">
        <Tape value={0} size="md" showScale={false} className="mx-auto mb-8 max-w-[25.7143rem]" />
        <h2 className="text-xl font-semibold">{egalitarian ? t("Tabelul proprietarilor este gol") : t("Registrul este gol")}</h2>
        <p className="mt-2 text-muted-foreground">
          {egalitarian
            ? t(
                "Pornește de la tabelul proprietarilor depus la judecătorie: copiază din Excel numele, localitatea și data nașterii fiecărui membru. Fiecare are un drept egal; cei sub 18 ani apar ca minori și intră pe tabel la majorat.",
              )
            : t(
                "Pornește de la anexa validată de comisia județeană: copiază din Excel numele, localitatea și cota în {unit} a fiecărui membru. Răzeș calculează imediat procentul fiecăruia din obște.",
                { unit },
              )}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {canSend && <Button onClick={() => setOpen(true)}>{t("Introduc datele din Excel")}</Button>}
        </div>
      </div>
      <AddMembersDialog open={open} onOpenChange={setOpen} unit={unit} egalitarian={egalitarian} />
    </div>
  );
}
