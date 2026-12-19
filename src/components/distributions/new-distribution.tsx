"use client";
import { ListChecksIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Help } from "@/components/app/help";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useLocale, usePlural, useT } from "@/i18n/client";
import { allocate, toHundredths } from "@/lib/domain/distribution";
import { fmtFixed } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { createDistributionAction } from "@/server/actions/distributions";

const toNum = (s: string) =>
  Number(
    s
      .replace(/\s/g, "")
      .replace(/\.(?=\d{3}(\D|$))/g, "")
      .replace(",", "."),
  );

/** Codul fiscal, art. 114 alin. (2) lit. f): wood given to each member of an associative form is non-taxable up to 20 m³ a year. */
const WOOD_TAX_FREE_HUNDREDTHS = 20 * 100;
export function NewDistributionButton({
  defaultOpen,
  recipients,
  egalitarian = false,
}: {
  defaultOpen?: boolean;
  recipients: { commonerId: string; sharesUnits: number }[];
  egalitarian?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const pl = usePlural();
  const router = useRouter();
  const [open, setOpen] = useState(!!defaultOpen);
  const [pending, start] = useTransition();
  const year = new Date().getFullYear();
  const [v, setV] = useState({
    title: t("Lemne de foc {year}", { year: year + 1 }),
    kind: "wood" as "wood" | "money",
    total: "",
    basis: (egalitarian ? "equal" : "shares") as "shares" | "equal",
    cap: "",
    taxPct: "10",
    decidedBy: "",
  });
  const unit = v.kind === "wood" ? "m³" : t("lei");

  const preview = useMemo(() => {
    const total = toNum(v.total);
    if (!total || total <= 0 || !recipients.length) return null;
    const cap = v.cap ? toNum(v.cap) : null;
    const r = allocate({
      total: toHundredths(total),
      recipients,
      basis: v.basis,
      cap: cap ? toHundredths(cap) : null,
      step: v.kind === "wood" ? 10 : 1,
      taxPct: v.kind === "money" ? toNum(v.taxPct || "0") : 0,
    });
    const amounts = r.allocations.map((a) => a.amount).filter((a) => a > 0);
    return {
      count: amounts.length,
      min: Math.min(...amounts) / 100,
      max: Math.max(...amounts) / 100,
      capped: cap ? r.allocations.filter((a) => a.amount >= toHundredths(cap)).length : 0,
      undistributed: r.undistributed / 100,
      tax: r.allocations.reduce((s, a) => s + a.tax, 0) / 100,
      // Codul fiscal art. 114 alin. (2) lit. f): wood given to each member is non-taxable up to 20 m³ a year.
      over20: v.kind === "wood" ? r.allocations.filter((a) => a.amount > WOOD_TAX_FREE_HUNDREDTHS).length : 0,
    };
  }, [v, recipients]);

  function close() {
    setOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("nou")) router.replace(url.pathname);
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <ListChecksIcon /> {t("Calculează o împărțire")}
      </Button>
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="sm:max-w-[45.7143rem]">
          <DialogHeader>
            <DialogTitle>{t("Calculează o împărțire")}</DialogTitle>
            <DialogDescription>
              {egalitarian
                ? pl(
                    recipients.length,
                    "Se împarte unui singur membru de pe tabelul proprietarilor. Minorii și cei ieșiți de pe tabel nu primesc.",
                    "Se împarte în părți egale între cei {n} membri de pe tabelul proprietarilor. Minorii și cei ieșiți de pe tabel nu primesc.",
                    "Se împarte în părți egale între cei {n} de membri de pe tabelul proprietarilor. Minorii și cei ieșiți de pe tabel nu primesc.",
                  )
                : pl(
                    recipients.length,
                    "Se împarte unui singur membru activ cu cote. Decedații fără moștenitori înscriși și suspendații nu primesc.",
                    "Se împarte între cei {n} membri activi cu cote. Decedații fără moștenitori înscriși și suspendații nu primesc.",
                    "Se împarte între cei {n} de membri activi cu cote. Decedații fără moștenitori înscriși și suspendații nu primesc.",
                  )}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await createDistributionAction(v);
                if (!r.ok) return void showError(r.error);
                toast.success(t("Tabelul de împărțire este gata."));
                router.push(`/app/impartiri/${r.data.id}`);
              });
            }}
          >
            <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1" role="radiogroup" aria-label={t("Ce se împarte")}>
              {(["wood", "money"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={v.kind === k}
                  onClick={() => setV({ ...v, kind: k, title: k === "wood" ? t("Lemne de foc {year}", { year: year + 1 }) : t("Dividende {year}", { year }) })}
                  className={cn(
                    "flex flex-col justify-start rounded-lg border border-border p-3 text-left hover:border-input",
                    v.kind === k && "border-brand bg-brand-soft/60",
                  )}
                >
                  <div className="font-medium">{k === "wood" ? t("Lemne de foc") : t("Dividende în bani")}</div>
                  <div className="text-base text-muted-foreground">
                    {k === "wood" ? t("în m³, rotunjit la 0,1 m³") : t("în lei, cu impozit reținut la sursă")}
                  </div>
                </button>
              ))}
            </div>
            <Field label={t("Titlu")} id="dt" required value={v.title} onChange={(x) => setV({ ...v, title: x })} />
            <div className="grid grid-cols-3 gap-3 mobile:grid-cols-1">
              <Field
                label={t("Total de împărțit ({unit})", { unit })}
                id="tot"
                required
                value={v.total}
                onChange={(x) => setV({ ...v, total: x })}
                placeholder={v.kind === "wood" ? (locale === "hu" ? "1 250" : "1.250") : locale === "hu" ? "184 000" : "184.000"}
              />
              <Field
                label={t("Plafon pe membru ({unit})", { unit })}
                id="cap"
                value={v.cap}
                onChange={(x) => setV({ ...v, cap: x })}
                placeholder={t("fără plafon")}
              />
              {v.kind === "money" ? (
                <Field
                  label={t("Impozit reținut (%)")}
                  id="tax"
                  value={v.taxPct}
                  onChange={(x) => setV({ ...v, taxPct: x })}
                  hint={t("Venituri din alte surse: 10% la sursă (Codul fiscal, art. 114–115). Verifică cu contabilul.")}
                />
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="b" className="gap-2">
                    {t("Regula")} <Help topic="impartire" />
                  </Label>
                  {egalitarian ? (
                    <EqualOnly id="b" />
                  ) : (
                    <select
                      id="b"
                      value={v.basis}
                      onChange={(e) => setV({ ...v, basis: e.target.value as "shares" | "equal" })}
                      className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
                    >
                      <option value="shares">{t("Proporțional cu cotele")}</option>
                      <option value="equal">{t("În părți egale")}</option>
                    </select>
                  )}
                </div>
              )}
            </div>
            {v.kind === "money" && (
              <div className="w-1/3 space-y-1.5">
                <Label htmlFor="b2" className="gap-2">
                  {t("Regula")} <Help topic="impartire" />
                </Label>
                {egalitarian ? (
                  <EqualOnly id="b2" />
                ) : (
                  <select
                    id="b2"
                    value={v.basis}
                    onChange={(e) => setV({ ...v, basis: e.target.value as "shares" | "equal" })}
                    className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
                  >
                    <option value="shares">{t("Proporțional cu cotele")}</option>
                    <option value="equal">{t("În părți egale")}</option>
                  </select>
                )}
              </div>
            )}
            <Field
              label={t("Hotărârea pe baza căreia se face")}
              id="dec"
              value={v.decidedBy}
              onChange={(x) => setV({ ...v, decidedBy: x })}
              placeholder={t("ex. Hotărârea AG din 22.03.2026, punctul 3")}
            />
            <div className="rounded-lg bg-sidebar px-4 py-3 text-base">
              {preview ? (
                <div className="grid grid-cols-3 gap-4 mobile:grid-cols-2 mobile:gap-3">
                  <div>
                    <div className="text-muted-foreground">{t("Beneficiari")}</div>
                    <div className="font-medium tabular">{preview.count}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">{t("Cel mai puțin / cel mai mult")}</div>
                    <div className="font-medium tabular">
                      {fmtFixed(preview.min, v.kind === "wood" ? 1 : 2, locale)} – {fmtFixed(preview.max, v.kind === "wood" ? 1 : 2, locale)} {unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">
                      {preview.undistributed > 0 ? t("Rămâne neîmpărțit") : v.kind === "money" ? t("Impozit reținut") : t("Ating plafonul")}
                    </div>
                    <div className="font-medium tabular">
                      {preview.undistributed > 0
                        ? `${fmtFixed(preview.undistributed, 2, locale)} ${unit}`
                        : v.kind === "money"
                          ? `${fmtFixed(preview.tax, 2, locale)} ${t("lei")}`
                          : pl(preview.capped, "1 membru", "{n} membri", "{n} de membri")}
                    </div>
                  </div>
                </div>
              ) : (
                <span className="text-muted-foreground">{t("Scrie totalul ca să vezi împărțirea.")}</span>
              )}
            </div>
            {preview && preview.over20 > 0 && (
              <p className="rounded-lg bg-warning-soft px-4 py-3 text-base text-warning">
                {t(
                  "Membri care primesc peste 20 m³: {n}. Codul fiscal scutește de impozit lemnul acordat fiecărui membru până la 20 m³ pe an; pentru ce trece de această limită, întreabă contabilul. Un plafon de 20 m³ evită situația.",
                  { n: preview.over20 },
                )}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={close}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending || !preview}>
                {pending ? t("Se calculează…") : t("Fă tabelul de împărțire")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Egalitarian commons: every member on the owners' table gets the same; the rule is fixed. */
function EqualOnly({ id }: { id: string }) {
  const t = useT();
  return (
    <div
      id={id}
      className="flex h-8 items-center rounded-md border border-input bg-muted/40 px-2 text-[1rem]"
      title={t("Într-o obște egalitară, fiecare membru de pe tabel primește la fel.")}
    >
      {t("În părți egale")}
    </div>
  );
}
