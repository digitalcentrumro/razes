"use client";
import { UserMinusIcon, UserPlusIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { MemberPicker, type PickMember } from "@/components/mutations/member-picker";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "@/i18n/client";
import { adultFrom, isAdultOn } from "@/lib/domain/egalitarian";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AdmitDialog, RemovalDialog } from "./dialogs";

type Candidate = { id: string; registryNo: number; fullName: string; locality: string | null; birthDate: string | null };

/** Minors who reach 18 this year (or earlier and were not admitted yet): pick them and put them on the table in one act. */
export function AdmitList({ candidates, year }: { candidates: Candidate[]; year: number }) {
  const t = useT();
  const locale = useLocale();
  const today = new Date().toISOString().slice(0, 10);
  const ready = useMemo(() => candidates.filter((c) => isAdultOn(c.birthDate, today)).map((c) => c.id), [candidates, today]);
  const [sel, setSel] = useState<Set<string>>(() => new Set(ready));
  const [open, setOpen] = useState(false);
  const people = candidates.filter((c) => sel.has(c.id));
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (!candidates.length)
    return (
      <p className="rounded-lg border border-dashed border-input px-5 py-6 text-center text-base text-muted-foreground">
        {t("Nimeni din evidența minorilor nu împlinește 18 ani în {year}.", { year })}{" "}
        <Link href="/app/membri?adauga=1" className="font-medium text-foreground underline underline-offset-2">
          {t("Adaugă minori cu data nașterii")}
        </Link>
      </p>
    );

  return (
    <div className="rounded-lg border border-border">
      <div className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-base mobile:flex-wrap mobile:px-3.5">
        <button
          type="button"
          className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline mobile:min-h-11"
          onClick={() => setSel(new Set(sel.size === candidates.length ? [] : candidates.map((c) => c.id)))}
        >
          {sel.size === candidates.length ? t("Deselectează tot") : t("Selectează tot")}
        </button>
        <span className="text-muted-foreground">{t("{n} selectați", { n: sel.size })}</span>
        <Button className="ml-auto mobile:ml-0 mobile:w-full" size="sm" disabled={!sel.size} onClick={() => setOpen(true)}>
          <UserPlusIcon /> {t("Înscrie pe tabel ({n})", { n: sel.size })}
        </Button>
      </div>
      <ul className="divide-y divide-border">
        {candidates.map((c) => {
          const adult = isAdultOn(c.birthDate, today);
          return (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-base hover:bg-accent/50 mobile:flex-wrap mobile:gap-x-2.5 mobile:gap-y-0.5 mobile:px-3.5 mobile:py-3">
                <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} className="size-4 accent-[var(--brand)] mobile:size-5" />
                <span className="w-10 text-right text-xs tabular text-muted-foreground">{c.registryNo}</span>
                <Link href={`/app/membri/${c.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                  {c.fullName}
                </Link>
                <span className="text-muted-foreground">{c.locality ?? ""}</span>
                <span className={cn("ml-auto text-xs tabular mobile:ml-0 mobile:w-full mobile:pl-7.5", adult ? "text-brand" : "text-muted-foreground")}>
                  {c.birthDate
                    ? adult
                      ? t("18 ani împliniți pe {date}", { date: fmtDate(adultFrom(c.birthDate), locale) })
                      : t("împlinește 18 ani pe {date}", { date: fmtDate(adultFrom(c.birthDate), locale) })
                    : t("fără dată de naștere")}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <AdmitDialog open={open} onOpenChange={setOpen} people={people} onDone={() => setSel(new Set())} />
    </div>
  );
}

/** Pick a member on the table and record the death (or another exit). */
export function RecordExit({ members }: { members: PickMember[] }) {
  const t = useT();
  const [id, setId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const m = members.find((x) => x.id === id) ?? null;
  return (
    <div className="flex items-center gap-2 mobile:w-full mobile:flex-col mobile:items-stretch">
      <div className="w-[21.4286rem] mobile:w-full">
        <MemberPicker members={members} value={id} onChange={setId} placeholder={t("Alege membrul decedat…")} hideUnits />
      </div>
      <Button variant="outline" disabled={!m} onClick={() => setOpen(true)}>
        <UserMinusIcon /> {t("Înregistrează decesul")}
      </Button>
      <RemovalDialog open={open} onOpenChange={setOpen} member={m} onDone={() => setId(null)} />
    </div>
  );
}
