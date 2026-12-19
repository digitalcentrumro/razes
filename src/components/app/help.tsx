"use client";
import { QuestionIcon } from "@phosphor-icons/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { cn } from "@/lib/utils";

/** Plain-language explanations for the few technical words of the register. Keys are i18n source strings. */
export const HELP = {
  cvorum: {
    title: i18nKey("Ce este cvorumul?"),
    text: i18nKey(
      "Cvorumul este partea minimă din obște care trebuie să fie prezentă (personal sau prin procură) ca adunarea să poată hotărî. Se numără fie pe cote, fie pe persoane, după statut. Dacă nu se întrunește, adunarea se convoacă a doua oară.",
    ),
  },
  schimbare: {
    title: i18nKey("Ce este o schimbare în registru?"),
    text: i18nKey(
      "Orice modificare a cotelor sau a listei de membri (moștenire, transfer, corecție, intrare sau ieșire) se scrie ca o schimbare, cu actul pe baza căruia s-a făcut, cine a scris-o și când. Așa se poate vedea oricând de unde vine fiecare cotă.",
    ),
  },
  contra: {
    title: i18nKey("Ce este o contra-înregistrare?"),
    text: i18nKey(
      "O greșeală nu se șterge din registru. Se adaugă o schimbare inversă, care readuce cotele cum erau. Ambele rămân la vedere, ca la un registru pe hârtie în care tai și scrii corect alături.",
    ),
  },
  cota: {
    title: i18nKey("Ce este cota?"),
    text: i18nKey(
      "Cota este partea fiecărui membru din proprietatea obștii, în unitatea din statut (stânjeni, hectare, drepturi). Din cote se calculează procentul fiecăruia, voturile la adunare și partea din lemne sau bani.",
    ),
  },
  fractii: {
    title: i18nKey("Cum scriu cotele moștenitorilor?"),
    text: i18nKey(
      "Scrieți partea fiecărui moștenitor exact ca în certificatul de moștenitor: 1/2, 1/3, 25 % sau 0,25. Împreună trebuie să dea întregul (1). Răzeș împarte cota celui decedat fără să piardă nimic la rotunjire.",
    ),
  },
  impartire: {
    title: i18nKey("Pe cote sau în părți egale?"),
    text: i18nKey(
      "Pe cote: fiecare primește proporțional cu cota lui (cine are dublu primește dublu). În părți egale: fiecare membru primește la fel, indiferent de cotă. Alegeți cum a hotărât adunarea generală.",
    ),
  },
  tabelAnual: {
    title: i18nKey("Ce este tabelul anual?"),
    text: i18nKey(
      "Este lista membrilor de drept a obștii, actualizată o dată pe an: intră cei care au împlinit 18 ani, ies cei decedați. După aprobarea în adunare, tabelul tipărit se depune la judecătorie.",
    ),
  },
} as const;

export type HelpTopic = keyof typeof HELP;

/** A small round "?" next to a term; opens a short explanation (click or keyboard). */
export function Help({ topic, className }: { topic: HelpTopic; className?: string }) {
  const t = useT();
  const h = HELP[topic];
  return (
    <Popover>
      <PopoverTrigger
        aria-label={t(h.title)}
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-background align-middle mobile:relative mobile:after:absolute mobile:after:-inset-2 mobile:after:content-[''] text-muted-foreground transition-colors hover:border-input hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
          className,
        )}
      >
        <QuestionIcon className="size-4" weight="bold" />
      </PopoverTrigger>
      <PopoverContent className="w-[22rem] text-base leading-relaxed">
        <div className="mb-1 font-semibold">{t(h.title)}</div>
        <p className="text-muted-foreground">{t(h.text)}</p>
      </PopoverContent>
    </Popover>
  );
}
