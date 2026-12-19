"use client";
import { ArrowCounterClockwiseIcon, ArrowLeftIcon, CheckIcon, MagnifyingGlassIcon, PrinterIcon, XIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Tape } from "@/components/tape";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale, useT } from "@/i18n/client";
import { fmtDate, fmtFixed, fmtTime } from "@/lib/format";
import { matches, normalizeSearch } from "@/lib/search";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { toggleDeliveredAction } from "@/server/actions/distributions";

export type DeliveryRow = {
  id: string;
  commonerId: string;
  fullName: string;
  registryNo: number;
  locality: string | null;
  amount: number;
  net: number;
  deliveredAt: string | null;
};

/** How many rows are drawn at once; the search narrows the rest down. */
const SHOWN = 80;

/**
 * "Predare": the screen for handing out firewood (or paying dividends) with a phone or tablet in hand. Search by name or
 * register number, one big row per member with the quantity, one big button. Ticks the same `deliveredAt` as the
 * table on the distribution page, so the paper signature sheet prints exactly as before.
 */
export function DeliveryMode({
  d,
  rows: rows0,
}: {
  d: { id: string; title: string; kind: "wood" | "money"; unit: string; status: string };
  rows: DeliveryRow[];
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [rows, setRows] = useState(rows0);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"todo" | "done" | "all">("todo");
  // Rows ticked or un-ticked here stay in view until the next search, so a mistake can be undone on the spot.
  const [recent, setRecent] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<Set<string>>(() => new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const money = d.kind === "money";
  const unit = d.unit === "lei" ? t("lei") : d.unit;
  const open = d.status === "final";

  // Another phone may be handing out at the same time: pick up its ticks when the screen comes back into view.
  useEffect(() => setRows(rows0), [rows0]);
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  const done = rows.filter((r) => r.deliveredAt).length;
  const shown = useMemo(() => {
    const nq = normalizeSearch(q);
    const list = rows.filter(
      (r) =>
        (recent.has(r.id) || filter === "all" || (filter === "todo" ? !r.deliveredAt : !!r.deliveredAt)) &&
        // A number alone finds that register number first; names match word by word, without diacritics.
        (/^\d+$/.test(nq) ? String(r.registryNo).startsWith(nq) : matches([r.registryNo, r.fullName, r.locality], q)),
    );
    if (/^\d+$/.test(nq)) list.sort((a, b) => Number(b.registryNo === Number(nq)) - Number(a.registryNo === Number(nq)) || a.registryNo - b.registryNo);
    return list;
  }, [rows, q, filter, recent]);

  async function mark(r: DeliveryRow, delivered: boolean) {
    if (busy.has(r.id)) return;
    setBusy((s) => new Set(s).add(r.id));
    setRecent((s) => new Set(s).add(r.id));
    const at = delivered ? new Date().toISOString() : null;
    setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, deliveredAt: at } : x)));
    const res = await toggleDeliveredAction(r.id, delivered);
    setBusy((s) => {
      const n = new Set(s);
      n.delete(r.id);
      return n;
    });
    if (!res.ok) {
      setRows((rs) => rs.map((x) => (x.id === r.id ? r : x)));
      return void showError(res.error);
    }
    if (delivered)
      toast.success(money ? t("{name}: plătit.", { name: r.fullName }) : t("{name}: predat.", { name: r.fullName }), {
        duration: 6000,
        action: { label: t("Anulează"), onClick: () => mark({ ...r, deliveredAt: at }, false) },
      });
  }

  const search = (v: string) => {
    setQ(v);
    setRecent(new Set());
  };
  const qty = (r: DeliveryRow) => (money ? `${fmtFixed(r.net, 2, locale)} ${t("lei")}` : `${fmtFixed(r.amount, 1, locale)} ${unit}`);
  const when = (iso: string) => {
    const at = new Date(iso);
    return fmtDate(at, locale) === fmtDate(new Date(), locale)
      ? t("azi, la {time}", { time: fmtTime(at, locale) })
      : t("pe {date}", { date: fmtDate(at, locale) });
  };

  return (
    <div className="mx-auto max-w-[44rem]">
      <Link
        href={`/app/impartiri/${d.id}`}
        className="mb-3 inline-flex min-h-11 items-center gap-2 text-base font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> {t("Înapoi la tabel")}
      </Link>
      <h1 className="text-page leading-tight font-semibold mobile:text-[1.5rem]">
        {money ? t("Plată: {title}", { title: d.title }) : t("Predare: {title}", { title: d.title })}
      </h1>

      <div className="mt-4 rounded-lg bg-sidebar px-4 py-3.5">
        <div className="mb-2 flex justify-between gap-3 text-base">
          <span className="font-medium">
            {money ? t("{done} din {total} plătiți", { done, total: rows.length }) : t("{done} din {total} au primit lemnele", { done, total: rows.length })}
          </span>
          <span className="tabular whitespace-nowrap text-muted-foreground">{rows.length ? Math.round((done / rows.length) * 100) : 0} %</span>
        </div>
        <Tape value={rows.length ? (done / rows.length) * 100 : 0} size="sm" showScale={false} label={money ? t("Plăți") : t("Predări")} />
      </div>

      {!open && (
        <div className="mt-4 rounded-lg bg-warning-soft px-4 py-3.5 text-base">
          {t("Împărțirea nu este aprobată încă. Predările se bifează după ce o marcați aprobată, din pagina împărțirii.")}
        </div>
      )}

      <div className="sticky top-16 z-10 -mx-1 mt-4 bg-background px-1 pt-1 pb-3 mobile:top-14">
        <div className="relative">
          <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            ref={searchRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            aria-label={t("Caută după nume sau număr")}
            placeholder={t("Nume sau nr. din registru")}
            value={q}
            onChange={(e) => search(e.target.value)}
            className="h-14 rounded-lg pr-12 pl-11 text-[1.125rem] md:text-[1.125rem]"
          />
          {q && (
            <button
              type="button"
              aria-label={t("Șterge căutarea")}
              onClick={() => {
                search("");
                searchRef.current?.focus();
              }}
              className="absolute top-1/2 right-1.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground active:bg-accent"
            >
              <XIcon className="size-5" />
            </button>
          )}
        </div>
        <div className="filters mt-3">
          {(["todo", "done", "all"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFilter(f);
                setRecent(new Set());
              }}
              aria-pressed={filter === f}
            >
              {f === "all" ? t("Toți") : f === "todo" ? (money ? t("Neplătite") : t("Nepredate")) : money ? t("Plătite") : t("Predate")}
            </button>
          ))}
        </div>
      </div>

      <ul className="space-y-3">
        {shown.slice(0, SHOWN).map((r) => (
          <li
            key={r.id}
            className={cn("rounded-lg border px-4 py-4", r.deliveredAt ? "border-brand/40 bg-brand-soft" : "border-border bg-card")}
            aria-busy={busy.has(r.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[1.25rem] leading-snug font-semibold wrap-anywhere">{r.fullName}</div>
                <div className="mt-0.5 text-base text-muted-foreground">
                  {t("Nr. {n}", { n: r.registryNo })}
                  {r.locality ? ` · ${r.locality}` : ""}
                </div>
              </div>
              <div className="shrink-0 text-right font-heading text-[1.5rem] leading-tight font-semibold whitespace-nowrap tabular">{qty(r)}</div>
            </div>
            {r.deliveredAt ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-[1.0625rem] font-medium text-brand">
                  <CheckIcon className="size-5" weight="bold" />
                  {money ? t("Plătit {when}", { when: when(r.deliveredAt) }) : t("Predat {when}", { when: when(r.deliveredAt) })}
                </span>
                <Button variant="outline" className="min-h-11 px-4 text-base" disabled={!open || busy.has(r.id)} onClick={() => mark(r, false)}>
                  <ArrowCounterClockwiseIcon /> {money ? t("Anulează plata") : t("Anulează predarea")}
                </Button>
              </div>
            ) : (
              <Button className="mt-3 min-h-14 w-full text-[1.125rem]" disabled={!open || busy.has(r.id)} onClick={() => mark(r, true)}>
                <CheckIcon weight="bold" /> {money ? t("Plătit") : t("Predat")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {shown.length === 0 && (
        <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-base text-muted-foreground">
          {q
            ? t("Nimeni nu se potrivește cu „{q}”.", { q })
            : filter === "todo"
              ? money
                ? t("Toți au fost plătiți.")
                : t("Toți și-au primit lemnele.")
              : t("Niciun rând aici.")}
        </p>
      )}
      {shown.length > SHOWN && (
        <p className="mt-4 text-center text-base text-muted-foreground">
          {t("Se văd primii {n} din {total}. Căutați un nume sau un număr pentru ceilalți.", { n: SHOWN, total: shown.length })}
        </p>
      )}
      <div className="mt-8 border-t border-border pt-5 text-base text-muted-foreground">
        <p>{t("Semnăturile se iau tot pe hârtie: tabelul de semnături arată cine a primit și când.")}</p>
        <Button variant="outline" className="mt-3 min-h-11" render={<Link href={`/print/impartire/${d.id}`} target="_blank" />}>
          <PrinterIcon /> {t("Tabel de semnături")}
        </Button>
      </div>
    </div>
  );
}
