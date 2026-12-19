"use client";
import { CaretDownIcon, CheckIcon, EnvelopeSimpleIcon, LockIcon, LockOpenIcon, PrinterIcon, UsersIcon, WarningCircleIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Help } from "@/components/app/help";
import { ListSearch } from "@/components/app/list-search";
import { Pagination, usePaged } from "@/components/app/pagination";
import { Field } from "@/components/registry/add-members";
import { Tape } from "@/components/tape";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLocale, useT } from "@/i18n/client";
import { assemblyStatusLabel, choiceLabel, majorityLabel } from "@/i18n/ro";
import { plural } from "@/i18n/translate";
import { type Choice, challengeDeadline, decision, type Majority, quorum, tally } from "@/lib/domain/assembly";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate, fmtDateLong, fmtFixed } from "@/lib/format";
import { matches } from "@/lib/search";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { closeAssemblyAction, fillVotesAction, setPresenceAction, setVoteAction } from "@/server/actions/assemblies";

type Presence = "absent" | "present" | "proxy";
type RollRow = {
  commonerId: string;
  fullName: string;
  registryNo: number;
  locality: string | null;
  sharesUnits: number;
  presence: Presence;
  proxyName: string | null;
};
type Item = { id: string; position: number; title: string; majority: Majority };
type Vote = { agendaItemId: string; commonerId: string; choice: Choice };
type A = {
  id: string;
  title: string;
  kind: string;
  heldAt: string;
  location: string | null;
  call: string;
  status: string;
  votingMode: "equal" | "weighted";
  quorumBasis: "members" | "shares";
  quorumPct: number;
  chair: string | null;
  secretary: string | null;
  closedAt: string | null;
};

const PAGE_SIZE = 50;

export function AssemblyRoom({
  assembly,
  roll: roll0,
  items,
  votes: votes0,
  unit,
  decimals,
  egalitarian = false,
  readOnly = false,
}: {
  egalitarian?: boolean;
  readOnly?: boolean;
  assembly: A;
  roll: RollRow[];
  items: Item[];
  votes: Vote[];
  unit: string;
  decimals: number;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [roll, setRoll] = useState(roll0);
  const [votes, setVotes] = useState(votes0);
  const [tab, setTab] = useState<"roll" | "vote">(assembly.status === "closed" ? "vote" : "roll");
  const [q, setQ] = useState("");
  const [onlyPresent, setOnlyPresent] = useState(false);
  const [itemId, setItemId] = useState(items[0]?.id ?? null);
  const [closing, setClosing] = useState(false);
  const [names, setNames] = useState({ chair: assembly.chair ?? "", secretary: assembly.secretary ?? "" });
  const [pending, start] = useTransition();
  const search = useRef<HTMLInputElement>(null);
  const closed = assembly.status === "closed";
  // A read-only colleague (and the public demo) sees everything but changes nothing: the same locks as a closed assembly.
  const locked = closed || readOnly;

  const qr = useMemo(() => quorum(roll, assembly.quorumBasis, assembly.quorumPct), [roll, assembly.quorumBasis, assembly.quorumPct]);
  // Without the statute quorum, votes are recorded but are not decisions of the commons (the minutes say so too).
  const quorumOk = qr.met || assembly.quorumPct === 0;
  const filtered = useMemo(() => {
    return roll.filter((r) => (!onlyPresent || r.presence !== "absent") && matches([r.registryNo, r.fullName, r.locality], q));
  }, [roll, q, onlyPresent]);
  // The search box always checks in against the whole list; only the visible table is paged.
  const rollPage = usePaged(filtered, PAGE_SIZE, `${q}|${onlyPresent}`);

  async function mark(r: RollRow, presence: Presence, proxyName?: string) {
    if (locked) return;
    const prev = roll;
    setRoll((rs) =>
      rs.map((x) => (x.commonerId === r.commonerId ? { ...x, presence, proxyName: presence === "proxy" ? (proxyName ?? x.proxyName) : null } : x)),
    );
    if (presence === "absent") setVotes((vs) => vs.filter((v) => v.commonerId !== r.commonerId));
    const res = await setPresenceAction({ assemblyId: assembly.id, commonerId: r.commonerId, presence, proxyName });
    if (!res.ok) {
      setRoll(prev);
      showError(res.error);
    }
  }

  async function castVote(itemId: string, commonerId: string, choice: Choice | null) {
    const prev = votes;
    setVotes((vs) => [
      ...vs.filter((v) => !(v.agendaItemId === itemId && v.commonerId === commonerId)),
      ...(choice ? [{ agendaItemId: itemId, commonerId, choice }] : []),
    ]);
    const res = await setVoteAction({ assemblyId: assembly.id, agendaItemId: itemId, commonerId, choice });
    if (!res.ok) {
      setVotes(prev);
      showError(res.error);
    }
  }

  const deadline = assembly.closedAt ? challengeDeadline(new Date(`${assembly.heldAt}T12:00:00`)) : null;
  const present = roll.filter((r) => r.presence !== "absent");
  // What closing would leave out of the minutes: items nobody voted on, and present members who did not vote.
  const voters = present.filter((r) => r.sharesUnits > 0);
  const gaps = items
    .map((it) => {
      const voted = new Set(votes.filter((v) => v.agendaItemId === it.id).map((v) => v.commonerId));
      return { it, missing: voters.filter((r) => !voted.has(r.commonerId)).length, none: voted.size === 0 };
    })
    .filter((g) => g.missing > 0);
  const warnings = !qr.met || gaps.length > 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 mobile:mb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3 mobile:gap-2">
            <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{assembly.title}</h1>
            <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", closed ? "bg-muted text-muted-foreground" : "bg-brand-soft text-brand")}>
              {t(assemblyStatusLabel[assembly.status])}
            </span>
          </div>
          <p className="mt-1 text-muted-foreground mobile:text-xs">
            {fmtDateLong(assembly.heldAt, locale)}
            {assembly.location ? ` · ${assembly.location}` : ""} · {assembly.votingMode === "weighted" ? t("vot pe cote") : t("un membru, un vot")} ·{" "}
            {assembly.call === "second" ? t("a doua convocare") : t("prima convocare")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 mobile:w-full">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="desk:hidden" />}>
              <PrinterIcon /> {t("Documente")} <CaretDownIcon className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuItem render={<Link href={`/print/adunare/${assembly.id}/convocator`} target="_blank" />}>{t("Convocator")}</DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`/print/adunare/${assembly.id}/convocare`} target="_blank" />}>{t("Lista de prezență")}</DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`/print/adunare/${assembly.id}/proces-verbal`} target="_blank" />}>{t("Proces-verbal")}</DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`/print/adunare/${assembly.id}/scrisori`} target="_blank" />}>
                {t("Scrisori de convocare")}
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`/print/etichete?adunare=${assembly.id}`} target="_blank" />}>
                {t("Etichete pentru plicuri")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" className="mobile:hidden" render={<Link href={`/print/adunare/${assembly.id}/convocator`} target="_blank" />}>
            <PrinterIcon /> {t("Convocator")}
          </Button>
          <Button variant="outline" className="mobile:hidden" render={<Link href={`/print/adunare/${assembly.id}/convocare`} target="_blank" />}>
            <PrinterIcon /> {t("Lista de prezență")}
          </Button>
          <Button variant="outline" className="mobile:hidden" render={<Link href={`/print/adunare/${assembly.id}/proces-verbal`} target="_blank" />}>
            <PrinterIcon /> {t("Proces-verbal")}
          </Button>
          {/* Convocation by post: a letter per member and the address labels for the envelopes. */}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="mobile:hidden" />}>
              <EnvelopeSimpleIcon /> {t("Prin poștă")} <CaretDownIcon className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuItem render={<Link href={`/print/adunare/${assembly.id}/scrisori`} target="_blank" />}>
                {t("Scrisori de convocare")}
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`/print/etichete?adunare=${assembly.id}`} target="_blank" />}>
                {t("Etichete pentru plicuri")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {readOnly ? null : closed ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await closeAssemblyAction({ assemblyId: assembly.id, reopen: true });
                  if (!r.ok) return void showError(r.error);
                  router.refresh();
                })
              }
            >
              <LockOpenIcon /> {t("Redeschide")}
            </Button>
          ) : (
            <Button onClick={() => setClosing(true)} className="mobile:flex-1">
              <LockIcon /> {t("Încheie adunarea")}
            </Button>
          )}
        </div>
      </div>

      <section className="mb-8 grid items-center gap-5 rounded-lg bg-sidebar px-5 py-5 @min-[64rem]:grid-cols-[minmax(0,1fr)_auto] mobile:mb-6 mobile:gap-4 mobile:px-4 mobile:py-4">
        <div>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-base text-muted-foreground">
              {assembly.quorumBasis === "shares"
                ? t("Cvorum după cote prezente · prag {pct} %", { pct: assembly.quorumPct })
                : t("Cvorum după membri prezenți · prag {pct} %", { pct: assembly.quorumPct })}
              <Help topic="cvorum" />
            </span>
            <span className={cn("text-base font-medium", qr.met ? "text-brand" : "text-[oklch(0.5_0.12_65)]")}>
              {qr.met ? t("Adunarea este statutară") : assembly.quorumPct === 0 ? t("Valabilă la a doua convocare") : t("Cvorumul nu este încă întrunit")}
            </span>
          </div>
          <Tape value={qr.ratioPct} threshold={assembly.quorumPct || undefined} size="lg" label={t("Cvorum")} />
        </div>
        <dl
          className={cn(
            "grid gap-4 text-right mobile:gap-3 mobile:text-left mobile:[&_dd]:[overflow-wrap:normal]",
            egalitarian ? "grid-cols-2" : "grid-cols-3",
          )}
        >
          <div>
            <dt className="text-xs text-muted-foreground">{t("Prezenți")}</dt>
            <dd className="font-heading text-page font-semibold tabular mobile:text-[1.5rem] mobile:leading-tight">{fmtFixed(qr.ratioPct, 1, locale)} %</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("Membri")}</dt>
            <dd className="text-[1.0714rem] font-medium tabular mobile:text-base mobile:leading-snug">
              {qr.presentMembers} <span className="text-muted-foreground">/ {qr.totalMembers}</span>
            </dd>
          </div>
          {!egalitarian && (
            <div>
              <dt className="text-xs text-muted-foreground">{t("Cote ({unit})", { unit })}</dt>
              <dd className="text-[1.0714rem] font-medium tabular mobile:text-base mobile:leading-snug">
                {formatShare(qr.presentShares, decimals, locale)}{" "}
                <span className="text-muted-foreground">/ {formatShare(qr.totalShares, decimals, locale)}</span>
              </dd>
            </div>
          )}
        </dl>
      </section>

      {closed && deadline && (
        <p className="-mt-4 mb-8 rounded-md bg-secondary px-4 py-2.5 text-base text-muted-foreground mobile:-mt-2 mobile:mb-6 mobile:text-xs">
          {t(
            "Încheiată pe {date}. Președinte: {chair}, secretar: {secretary}. Orientativ, hotărârile pot fi contestate în instanță în 15 zile de la ședință (OG 26/2000, art. 23), adică până pe",
            { date: fmtDate(assembly.closedAt, locale), chair: assembly.chair ?? "—", secretary: assembly.secretary ?? "—" },
          )}{" "}
          <b className="font-medium text-foreground">{fmtDate(deadline, locale)}</b>.{" "}
          <Link href="/app/adunari/hotarari" className="font-medium text-brand underline-offset-2 hover:underline">
            {t("Urmăriți aplicarea hotărârilor adoptate")}
          </Link>
        </p>
      )}

      <div className="mb-4 flex items-center gap-1 border-b border-border">
        {(["roll", "vote"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              "-mb-px border-b-2 border-transparent px-3 pb-2.5 text-[1rem] font-medium text-muted-foreground hover:text-foreground mobile:min-h-11 mobile:flex-1 mobile:px-1",
              tab === k && "border-brand text-foreground",
            )}
          >
            {k === "roll"
              ? t("Prezență ({present}/{total})", { present: present.length, total: roll.length })
              : plural(locale, items.length, "Vot (1 punct)", "Vot ({n} puncte)", "Vot ({n} de puncte)")}
          </button>
        ))}
      </div>

      {tab === "roll" ? (
        <div>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <ListSearch
              shortcut="Enter"
              ref={search}
              autoFocus={!locked}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                // Only with a name typed: Enter on an empty box must not toggle whoever happens to be first in the list.
                if (e.key === "Enter" && q.trim() && filtered[0] && !locked) {
                  e.preventDefault();
                  const r = filtered[0];
                  void mark(r, r.presence === "absent" ? "present" : "absent");
                  toast(r.presence === "absent" ? t("{name}: prezent", { name: r.fullName }) : t("{name}: absent", { name: r.fullName }), { duration: 1500 });
                  setQ("");
                }
              }}
              label={t("Scrie numele, apoi Enter = prezent")}
            />
            <label className="flex items-center gap-2 text-base text-muted-foreground mobile:min-h-11">
              <input type="checkbox" checked={onlyPresent} onChange={(e) => setOnlyPresent(e.target.checked)} className="accent-[var(--brand)] mobile:size-5" />{" "}
              {t("Doar prezenții")}
            </label>
          </div>
          <ul id="lista-prezenta-mobil" className="scroll-mt-20 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card desk:hidden">
            {rollPage.slice.map((r) => (
              <li key={r.commonerId} className={cn("px-3.5 py-3", r.presence !== "absent" && "bg-brand-soft/40")}>
                <div className="flex items-baseline gap-2.5">
                  <span className="w-7 shrink-0 text-right text-xs tabular text-muted-foreground">{r.registryNo}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium wrap-anywhere">{r.fullName}</span>
                    {r.locality && <span className="block text-xs text-muted-foreground">{r.locality}</span>}
                  </span>
                  {!egalitarian && (
                    <span className="shrink-0 tabular text-muted-foreground">
                      {formatShare(r.sharesUnits, decimals, locale)} <span className="text-xs">{unit}</span>
                    </span>
                  )}
                </div>
                <div
                  className="mt-2.5 grid grid-cols-3 gap-0.5 rounded-lg border border-border bg-background p-0.5"
                  role="radiogroup"
                  aria-label={t("Prezența pentru {name}", { name: r.fullName })}
                >
                  {(["absent", "present", "proxy"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={r.presence === p}
                      disabled={locked}
                      onClick={() => mark(r, p)}
                      className={cn(
                        "min-h-11 rounded-md px-1 text-[0.9375rem] leading-tight font-medium text-muted-foreground disabled:opacity-60",
                        r.presence === p && (p === "absent" ? "bg-accent text-foreground" : "bg-brand text-brand-foreground"),
                      )}
                    >
                      {p === "absent" ? t("Absent") : p === "present" ? t("Prezent") : t("Prin mandatar")}
                    </button>
                  ))}
                </div>
                {r.presence === "proxy" && (
                  <input
                    defaultValue={r.proxyName ?? ""}
                    disabled={locked}
                    placeholder={t("Numele mandatarului")}
                    aria-label={t("Numele mandatarului")}
                    onBlur={(e) => e.target.value !== (r.proxyName ?? "") && mark(r, "proxy", e.target.value)}
                    className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-base outline-none"
                  />
                )}
              </li>
            ))}
            {filtered.length === 0 && <li className="px-4 py-10 text-center text-muted-foreground">{t("Niciun membru pe listă nu se potrivește.")}</li>}
          </ul>
          <div id="lista-prezenta" className="scroll-mt-20 overflow-x-auto rounded-lg border border-border mobile:hidden">
            <table className="register">
              <thead className="border-b border-border">
                <tr className="border-b border-border">
                  <th className="w-16 px-3 py-2 text-right font-medium">{t("Nr.")}</th>
                  <th className="px-3 py-2 font-medium">{t("Membru")}</th>
                  {!egalitarian && <th className="w-[10rem] px-3 py-2 text-right font-medium">{t("Cotă ({unit})", { unit })}</th>}
                  <th className="w-[21.4286rem] px-3 py-2 font-medium">{t("Prezență")}</th>
                  <th className="w-[17.1429rem] px-3 py-2 font-medium">{t("Mandatar")}</th>
                </tr>
              </thead>
              <tbody>
                {rollPage.slice.map((r) => (
                  <tr key={r.commonerId} className={cn("h-11 border-b border-border last:border-0", r.presence !== "absent" && "bg-brand-soft/40")}>
                    <td className="px-3 text-right tabular text-muted-foreground">{r.registryNo}</td>
                    <td className="px-3">
                      <div className="font-medium">{r.fullName}</div>
                      {r.locality && <div className="text-xs text-muted-foreground">{r.locality}</div>}
                    </td>
                    {!egalitarian && <td className="px-3 text-right tabular">{formatShare(r.sharesUnits, decimals, locale)}</td>}
                    <td className="px-3">
                      <div
                        className="inline-flex rounded-md border border-border p-0.5"
                        role="radiogroup"
                        aria-label={t("Prezența pentru {name}", { name: r.fullName })}
                      >
                        {(["absent", "present", "proxy"] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            role="radio"
                            aria-checked={r.presence === p}
                            disabled={locked}
                            onClick={() => mark(r, p)}
                            className={cn(
                              "min-h-9 rounded-md px-2.5 text-base text-muted-foreground transition-colors enabled:hover:text-foreground disabled:opacity-60",
                              r.presence === p && (p === "absent" ? "bg-accent text-foreground" : "bg-brand text-brand-foreground"),
                            )}
                          >
                            {p === "absent" ? t("Absent") : p === "present" ? t("Prezent") : t("Prin mandatar")}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="px-3">
                      {r.presence === "proxy" && (
                        <input
                          defaultValue={r.proxyName ?? ""}
                          disabled={locked}
                          aria-label={t("Numele mandatarului")}
                          onBlur={(e) => e.target.value !== (r.proxyName ?? "") && mark(r, "proxy", e.target.value)}
                          className="h-11 w-full min-w-32 rounded-md border border-input bg-background px-2 text-base outline-none focus-visible:border-ring"
                        />
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={egalitarian ? 4 : 5} className="px-3 py-10 text-center text-muted-foreground">
                      {t("Niciun membru pe listă nu se potrivește.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={rollPage.page}
            pageSize={PAGE_SIZE}
            total={filtered.length}
            onPage={rollPage.setPage}
            scrollTo="#lista-prezenta, #lista-prezenta-mobil"
          />
        </div>
      ) : items.length === 0 ? (
        <p className="text-muted-foreground">{t("Adunarea nu are puncte pe ordinea de zi.")}</p>
      ) : (
        <div className="grid gap-6 @min-[56rem]:grid-cols-[20rem_minmax(0,1fr)]">
          <ol className="space-y-2">
            {items.map((it) => {
              const tl = tally(
                roll,
                votes.filter((v) => v.agendaItemId === it.id),
                assembly.votingMode,
                it.majority,
              );
              const outcome = decision(tl, quorumOk);
              return (
                <li key={it.id}>
                  <button
                    type="button"
                    onClick={() => setItemId(it.id)}
                    className={cn(
                      "w-full rounded-lg border border-border p-3.5 text-left transition-colors hover:border-input",
                      itemId === it.id && "border-brand bg-brand-soft/50",
                    )}
                  >
                    <div className="text-xs text-muted-foreground">
                      {t("Punctul {n}", { n: it.position })} · {t(majorityLabel[it.majority])}
                    </div>
                    <div className="mt-0.5 text-base leading-snug font-medium">{it.title}</div>
                    {outcome !== "not_voted" && (
                      <div
                        className={cn(
                          "mt-1.5 flex items-center gap-1 text-xs font-medium",
                          outcome === "adopted" ? "text-brand" : outcome === "no_quorum" ? "text-[oklch(0.5_0.13_65)]" : "text-destructive",
                        )}
                      >
                        {outcome === "adopted" ? <CheckIcon className="size-3.5" /> : null}
                        {outcome === "adopted" ? t("Adoptat") : outcome === "no_quorum" ? t("Fără cvorum") : t("Respins")}
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          {itemId && (
            <VotePanel
              item={items.find((i) => i.id === itemId)!}
              roll={roll}
              votes={votes.filter((v) => v.agendaItemId === itemId)}
              mode={assembly.votingMode}
              quorumOk={quorumOk}
              closed={locked}
              unit={unit}
              decimals={decimals}
              onVote={(cid, c) => castVote(itemId, cid, c)}
              onFill={(choice) =>
                start(async () => {
                  const r = await fillVotesAction({ assemblyId: assembly.id, agendaItemId: itemId, choice });
                  if (!r.ok) return void showError(r.error);
                  const voted = new Set(votes.filter((v) => v.agendaItemId === itemId).map((v) => v.commonerId));
                  setVotes((vs) => [
                    ...vs,
                    ...present.filter((p) => !voted.has(p.commonerId)).map((p) => ({ agendaItemId: itemId, commonerId: p.commonerId, choice })),
                  ]);
                  toast.success(
                    plural(
                      locale,
                      r.data.count,
                      "Am înregistrat „{choice}” pentru 1 membru care nu votase.",
                      "Am înregistrat „{choice}” pentru {n} membri care nu votaseră.",
                      "Am înregistrat „{choice}” pentru {n} de membri care nu votaseră.",
                    ).replace("{choice}", t(choiceLabel[choice])),
                  );
                })
              }
            />
          )}
        </div>
      )}

      <Dialog open={closing} onOpenChange={setClosing}>
        <DialogContent className="sm:max-w-[34.2857rem]">
          <DialogHeader>
            <DialogTitle>{t("Încheie adunarea")}</DialogTitle>
            <DialogDescription>
              {t("Prezența și voturile se blochează, iar procesul-verbal se generează cu aceste date. Poți redeschide adunarea dacă ai greșit.")}
            </DialogDescription>
          </DialogHeader>
          {warnings && (
            <div className="space-y-2 rounded-lg border border-[oklch(0.8_0.09_75)] bg-warning-soft/60 px-4 py-3 text-base">
              <div className="flex items-center gap-2 font-semibold">
                <WarningCircleIcon className="size-5 shrink-0 text-[oklch(0.55_0.13_65)]" weight="fill" /> {t("Verificați înainte de încheiere")}
              </div>
              {!qr.met && <p>{t("Cvorumul nu este întrunit: hotărârile adunării nu sunt valabile.")}</p>}
              {gaps.length > 0 && (
                <ul className="space-y-1">
                  {gaps.map(({ it, missing, none }) => (
                    <li key={it.id}>
                      <button
                        type="button"
                        className="text-left underline underline-offset-2"
                        onClick={() => {
                          setClosing(false);
                          setTab("vote");
                          setItemId(it.id);
                        }}
                      >
                        {t("Punctul {n}", { n: it.position })}: {it.title}
                      </button>
                      {" – "}
                      {none
                        ? t("nu s-a votat deloc; în procesul-verbal apare „Nu s-a votat”.")
                        : t("{n} dintre cei prezenți nu au votat; apar la „Nu au votat”.", { n: missing })}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="space-y-3">
            <Field label={t("Președintele de ședință")} id="chair" value={names.chair} onChange={(x) => setNames({ ...names, chair: x })} />
            <Field label={t("Secretarul de ședință")} id="sec" value={names.secretary} onChange={(x) => setNames({ ...names, secretary: x })} />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setClosing(false)}>
              {t("Renunță")}
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await closeAssemblyAction({ assemblyId: assembly.id, ...names });
                  if (!r.ok) return void showError(r.error);
                  setClosing(false);
                  toast.success(t("Adunarea a fost încheiată. Procesul-verbal este gata de tipărit."));
                  router.refresh();
                })
              }
            >
              {warnings ? t("Închei oricum") : t("Încheie adunarea")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function VotePanel({
  item,
  roll,
  votes,
  mode,
  quorumOk,
  closed,
  unit,
  decimals,
  onVote,
  onFill,
}: {
  item: Item;
  roll: RollRow[];
  votes: Vote[];
  quorumOk: boolean;
  mode: "equal" | "weighted";
  closed: boolean;
  unit: string;
  decimals: number;
  onVote: (commonerId: string, c: Choice | null) => void;
  onFill: (c: Choice) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const tl = tally(roll, votes, mode, item.majority);
  const present = roll.filter((r) => r.presence !== "absent");
  const votePage = usePaged(present, PAGE_SIZE, item.id);
  const byId = new Map(votes.map((v) => [v.commonerId, v.choice]));
  const fmt = (w: number) => (mode === "equal" ? `${w}` : `${formatShare(w, decimals, locale)} ${unit}`);
  const pct = (w: number) => (tl.presentWeight ? (w / tl.presentWeight) * 100 : 0);
  const rows: { key: Choice | "none"; label: string; w: number; cls: string }[] = [
    { key: "for", label: t("Pentru"), w: tl.for, cls: "bg-brand" },
    { key: "against", label: t("Împotrivă"), w: tl.against, cls: "bg-destructive/80" },
    { key: "abstain", label: t("Abțineri"), w: tl.abstain, cls: "bg-muted-foreground/50" },
    { key: "none", label: t("Nu au votat"), w: tl.notVoted, cls: "bg-border" },
  ];
  return (
    <div>
      <div className="mb-1 text-xs text-muted-foreground">
        {t("Punctul {n}", { n: item.position })} · {t(majorityLabel[item.majority])} · {mode === "weighted" ? t("vot pe cote") : t("un membru, un vot")}
      </div>
      <h2 className="text-[1.2857rem] leading-snug font-semibold mobile:text-section">{item.title}</h2>
      <div className="mt-4 rounded-lg border border-border p-4">
        <div className="flex h-3 overflow-hidden rounded-full bg-muted">
          {rows.map((r) => (
            <div key={r.key} className={r.cls} style={{ width: `${pct(r.w)}%` }} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-4 text-base mobile:grid-cols-2 mobile:gap-3">
          {rows.map((r) => (
            <div key={r.key}>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <span className={cn("size-2 rounded-full", r.cls)} /> {r.label}
              </div>
              <div className="font-medium tabular">
                {fmt(r.w)} <span className="font-normal text-muted-foreground">({fmtFixed(pct(r.w), 1, locale)} %)</span>
              </div>
            </div>
          ))}
        </div>
        <div
          className={cn(
            "mt-3 border-t border-border pt-3 text-base font-medium",
            !quorumOk ? "text-[oklch(0.5_0.13_65)]" : tl.passed ? "text-brand" : "text-destructive",
          )}
        >
          {tl.for + tl.against + tl.abstain === 0
            ? t("Nu s-a votat încă.")
            : !quorumOk
              ? t("Adunarea nu întrunește cvorumul: voturile nu devin hotărâri.")
              : tl.passed
                ? t("Hotărârea este adoptată.")
                : t("Hotărârea nu întrunește {majority}.", { majority: t(majorityLabel[item.majority]).toLowerCase() })}
        </div>
      </div>
      {!closed && (
        <div className="mt-4 flex items-center gap-2 mobile:flex-wrap">
          <span className="text-base text-muted-foreground mobile:w-full">{t("Cei care nu au votat încă:")}</span>
          {(["for", "against", "abstain"] as const).map((c) => (
            <Button key={c} variant="outline" size="sm" onClick={() => onFill(c)} disabled={tl.notVoted === 0}>
              {t("toți „{choice}”", { choice: t(choiceLabel[c]) })}
            </Button>
          ))}
        </div>
      )}
      <ul id={`vot-${item.id}-mobil`} className="mt-4 scroll-mt-20 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card desk:hidden">
        {votePage.slice.map((r) => {
          const c = byId.get(r.commonerId) ?? null;
          return (
            <li key={r.commonerId} className="px-3.5 py-3">
              <div className="flex items-baseline gap-2.5">
                <span className="w-7 shrink-0 text-right text-xs tabular text-muted-foreground">{r.registryNo}</span>
                <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                  {r.fullName}
                  {r.presence === "proxy" && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {r.proxyName ? t("prin {name}", { name: r.proxyName }) : t("prin mandatar")}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs tabular text-muted-foreground">
                  {mode === "weighted" ? `${formatShare(r.sharesUnits, decimals, locale)} ${unit}` : t("1 vot")}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-0.5 rounded-lg border border-border bg-background p-0.5">
                {(["for", "against", "abstain"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    disabled={closed}
                    aria-pressed={c === ch}
                    onClick={() => onVote(r.commonerId, c === ch ? null : ch)}
                    className={cn(
                      "min-h-11 rounded-md px-1 text-[0.9375rem] font-medium text-muted-foreground disabled:opacity-70",
                      c === ch &&
                        (ch === "for" ? "bg-brand text-brand-foreground" : ch === "against" ? "bg-destructive text-white" : "bg-accent text-foreground"),
                    )}
                  >
                    {t(choiceLabel[ch])}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
        {present.length === 0 && (
          <li className="px-4 py-10 text-center text-muted-foreground">
            <UsersIcon className="mx-auto mb-2 size-5" />
            {t("Marchează întâi prezența în fila „Prezență”.")}
          </li>
        )}
      </ul>
      <div id={`vot-${item.id}`} className="mt-4 scroll-mt-20 overflow-x-auto rounded-lg border border-border mobile:hidden">
        <table className="register">
          <tbody>
            {votePage.slice.map((r) => {
              const c = byId.get(r.commonerId) ?? null;
              return (
                <tr key={r.commonerId} className="h-10 border-b border-border last:border-0">
                  <td className="w-14 px-3 text-right tabular text-muted-foreground">{r.registryNo}</td>
                  <td className="px-3 font-medium">
                    {r.fullName}
                    {r.presence === "proxy" && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {r.proxyName ? t("prin {name}", { name: r.proxyName }) : t("prin mandatar")}
                      </span>
                    )}
                  </td>
                  <td className="w-28 px-3 text-right tabular text-muted-foreground">
                    {mode === "weighted" ? formatShare(r.sharesUnits, decimals, locale) : t("1 vot")}
                  </td>
                  <td className="w-[20rem] px-3">
                    <div className="inline-flex rounded-md border border-border p-0.5">
                      {(["for", "against", "abstain"] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          disabled={closed}
                          aria-pressed={c === ch}
                          onClick={() => onVote(r.commonerId, c === ch ? null : ch)}
                          className={cn(
                            "min-h-9 rounded-md px-2.5 text-base text-muted-foreground enabled:hover:text-foreground disabled:opacity-70",
                            c === ch &&
                              (ch === "for" ? "bg-brand text-brand-foreground" : ch === "against" ? "bg-destructive text-white" : "bg-accent text-foreground"),
                          )}
                        >
                          {t(choiceLabel[ch])}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
            {present.length === 0 && (
              <tr>
                <td className="px-3 py-10 text-center text-muted-foreground">
                  <UsersIcon className="mx-auto mb-2 size-5" />
                  {t("Marchează întâi prezența în fila „Prezență”.")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={votePage.page}
        pageSize={PAGE_SIZE}
        total={present.length}
        onPage={votePage.setPage}
        scrollTo={`#vot-${item.id}, #vot-${item.id}-mobil`}
      />
    </div>
  );
}
