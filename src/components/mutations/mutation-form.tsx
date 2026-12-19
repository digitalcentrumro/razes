"use client";
import { CheckCircleIcon, PlusIcon, TrashIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Help } from "@/components/app/help";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LocalityPicker } from "@/components/ui/place-picker";
import { Textarea } from "@/components/ui/textarea";
import { useLocale, useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { type Fraction, formatFraction, formatShare, isWhole, parseQuota, parseShare, percentOf, splitUnits, sumFractions } from "@/lib/domain/shares";
import { todayIso } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { correctionAction, inheritanceAction, transferAction } from "@/server/actions/mutations";
import { MemberPicker, type PickMember } from "./member-picker";

type Kind = "inheritance" | "transfer" | "correction";
type Heir = { key: number; mode: "new" | "existing"; existingId: string | null; fullName: string; locality: string; quota: string };

const KINDS: { value: Kind; title: string; text: string }[] = [
  { value: "inheritance", title: i18nKey("Moștenire"), text: i18nKey("Cota unui membru decedat trece la moștenitori, după certificat.") },
  { value: "transfer", title: i18nKey("Transfer"), text: i18nKey("Un membru cedează o parte din cotă altui membru (unde statutul permite).") },
  { value: "correction", title: i18nKey("Corecție"), text: i18nKey("Îndrepți o greșeală din registru, cu motivare.") },
];

export function MutationForm({
  members,
  unit,
  decimals,
  initialKind,
  initialMember,
}: {
  members: PickMember[];
  unit: string;
  decimals: number;
  initialKind: Kind;
  initialMember: string | null;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [pending, start] = useTransition();
  const [memberId, setMemberId] = useState<string | null>(initialMember);
  const [doc, setDoc] = useState({ docNumber: "", docDate: "", docIssuer: "", notes: "" });
  const [effectiveDate, setEffectiveDate] = useState(todayIso());
  const [deathDate, setDeathDate] = useState("");
  // One heir with the whole share to start with; "Adaugă moștenitor" adds the others and their parts.
  const [heirs, setHeirs] = useState<Heir[]>([{ key: 1, mode: "new", existingId: null, fullName: "", locality: "", quota: "1" }]);
  const [transfer, setTransfer] = useState({ toMode: "existing" as "existing" | "new", toId: null as string | null, toName: "", shares: "" });
  const [newShare, setNewShare] = useState("");
  const total = useMemo(() => members.reduce((a, m) => a + m.units, 0), [members]);
  const member = members.find((m) => m.id === memberId) ?? null;

  const quotas = heirs.map((h) => parseQuota(h.quota));
  const allValid = quotas.every((q): q is Fraction => !!q && q.num > 0n);
  const sum = allValid ? sumFractions(quotas as Fraction[]) : null;
  const sumOk = !!sum && isWhole(sum);
  const preview = member && allValid && sumOk ? splitUnits(member.units, quotas as Fraction[]) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!memberId) return void toast.error(t("Alege membrul."));
    start(async () => {
      const d = { ...doc, docDate: doc.docDate || null };
      const r =
        kind === "inheritance"
          ? await inheritanceAction({
              deceasedId: memberId,
              deathDate: deathDate || null,
              effectiveDate,
              doc: d,
              heirs: heirs.map((h) => ({
                existingId: h.mode === "existing" ? h.existingId : null,
                fullName: h.mode === "existing" ? members.find((m) => m.id === h.existingId)?.fullName : h.fullName,
                locality: h.locality || member?.locality,
                quota: h.quota,
              })),
            })
          : kind === "transfer"
            ? await transferAction({
                fromId: memberId,
                toId: transfer.toMode === "existing" ? transfer.toId : null,
                toName: transfer.toName,
                shares: transfer.shares,
                effectiveDate,
                doc: d,
              })
            : await correctionAction({ commonerId: memberId, shares: newShare, effectiveDate, doc: d });
      if (!r.ok) return void showError(r.error);
      toast.success(kind === "inheritance" ? t("Moștenirea a fost înregistrată. Totalul obștii a rămas neschimbat.") : t("Schimbarea a fost înregistrată."));
      router.push(`/app/membri/${memberId}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6 @min-[65rem]:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-8">
        <div>
          <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Schimbare nouă în registru")}</h1>
          <p className="mt-1.5 text-muted-foreground mobile:text-xs">
            {t(
              "Orice schimbare de cotă se face pe baza unui act. O schimbare înregistrată nu se șterge niciodată; dacă greșești, o anulezi cu o contra-înregistrare.",
            )}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 mobile:grid-cols-1 mobile:gap-2" role="radiogroup" aria-label={t("Tipul schimbării")}>
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              onClick={() => setKind(k.value)}
              className={cn(
                "flex flex-col justify-start rounded-lg border border-border p-3.5 text-left transition-colors hover:border-input mobile:p-3",
                kind === k.value && "border-brand bg-brand-soft/60",
              )}
            >
              <div className="font-medium">{t(k.title)}</div>
              <div className="mt-0.5 text-base text-muted-foreground">{t(k.text)}</div>
            </button>
          ))}
        </div>

        <section className="space-y-3">
          <h2 className="text-[1.0714rem] font-semibold">
            {kind === "inheritance" ? t("Membrul decedat") : kind === "transfer" ? t("Cine cedează") : t("Membrul")}
          </h2>
          <div className="grid grid-cols-[1fr_14.2857rem] gap-3 mobile:grid-cols-1">
            <div className="space-y-1.5">
              <Label htmlFor="member">{t("Membru")}</Label>
              <MemberPicker
                id="member"
                members={members}
                value={memberId}
                onChange={setMemberId}
                filter={kind === "correction" ? undefined : (m) => m.units > 0}
              />
            </div>
            {kind === "inheritance" && <Field label={t("Data decesului")} id="dd" type="date" value={deathDate} onChange={setDeathDate} />}
          </div>
          {member && (
            <p className="text-base text-muted-foreground">
              {t("Deține acum")}{" "}
              <b className="font-medium text-foreground tabular">
                {formatShare(member.units, decimals, locale)} {unit}
              </b>{" "}
              {t("({pct} % din obște).", { pct: percentOf(member.units, total).toFixed(3).replace(".", ",") })}
            </p>
          )}
        </section>

        {kind === "inheritance" && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between">
              <h2 className="flex items-center gap-2 text-[1.0714rem] font-semibold">
                {t("Moștenitorii, cu cotele din certificat")} <Help topic="fractii" />
              </h2>
              <span className={cn("flex items-center gap-1.5 text-base", sumOk ? "text-brand" : "text-[oklch(0.5_0.12_65)]")}>
                {sumOk ? <CheckCircleIcon weight="fill" className="size-4" /> : <WarningCircleIcon weight="fill" className="size-4" />}
                {t("Total cote: {sum}", { sum: sum ? formatFraction(sum) : "—" })} {sumOk ? t("(complet)") : t("(trebuie să fie 1)")}
              </span>
            </div>
            <div className="space-y-2">
              {heirs.map((h, i) => (
                <div
                  key={h.key}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3rem] items-end gap-3 rounded-lg bg-sidebar p-4 [&>:nth-child(2)]:col-span-2 mobile:grid-cols-[minmax(0,1fr)_3rem] mobile:p-3 mobile:[&>:not(:last-child):not(:nth-last-child(2))]:col-span-2"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor={`m${h.key}`}>{t("Moștenitor {n}", { n: i + 1 })}</Label>
                    <select
                      id={`m${h.key}`}
                      value={h.mode}
                      onChange={(e) => setHeirs(heirs.map((x) => (x.key === h.key ? { ...x, mode: e.target.value as Heir["mode"] } : x)))}
                      className="h-11 w-full rounded-md border border-input bg-background px-2 text-base"
                    >
                      <option value="new">{t("Persoană nouă")}</option>
                      <option value="existing">{t("Deja membru")}</option>
                    </select>
                  </div>
                  {h.mode === "new" ? (
                    <>
                      <div className="space-y-1.5">
                        <Label htmlFor={`n${h.key}`}>{t("Nume și prenume")}</Label>
                        <Input
                          id={`n${h.key}`}
                          value={h.fullName}
                          required
                          onChange={(e) => setHeirs(heirs.map((x) => (x.key === h.key ? { ...x, fullName: e.target.value } : x)))}
                        />
                      </div>
                      <LocalityPicker
                        id={`l${h.key}`}
                        label={t("Localitate")}
                        value={h.locality}
                        placeholder={member?.locality ?? ""}
                        onChange={(v) => setHeirs(heirs.map((x) => (x.key === h.key ? { ...x, locality: v } : x)))}
                      />
                    </>
                  ) : (
                    <div className="col-span-2 space-y-1.5">
                      <Label>{t("Membru existent")}</Label>
                      <MemberPicker
                        members={members}
                        value={h.existingId}
                        onChange={(id) => setHeirs(heirs.map((x) => (x.key === h.key ? { ...x, existingId: id } : x)))}
                        filter={(m) => m.id !== memberId}
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor={`q${h.key}`}>{t("Cota")}</Label>
                    <Input
                      id={`q${h.key}`}
                      value={h.quota}
                      aria-invalid={!quotas[i]}
                      onChange={(e) => setHeirs(heirs.map((x) => (x.key === h.key ? { ...x, quota: e.target.value } : x)))}
                      className="tabular"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("Scoate moștenitorul")}
                    disabled={heirs.length === 1}
                    onClick={() => setHeirs(heirs.filter((x) => x.key !== h.key))}
                  >
                    <TrashIcon />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3 mobile:flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setHeirs([...heirs, { key: Date.now(), mode: "new", existingId: null, fullName: "", locality: "", quota: "" }])}
              >
                <PlusIcon /> {t("Adaugă moștenitor")}
              </Button>
              <span className="text-xs text-muted-foreground">{t("Cotele se scriu ca în certificat: 1/2, 1/3, 25 % sau 0,25.")}</span>
            </div>
          </section>
        )}

        {kind === "transfer" && (
          <section className="space-y-3">
            <h2 className="text-[1.0714rem] font-semibold">{t("Către cine și cât")}</h2>
            <div className="grid grid-cols-3 items-end gap-3 mobile:grid-cols-1">
              <div className="space-y-1.5">
                <Label htmlFor="tm">{t("Destinatar")}</Label>
                <select
                  id="tm"
                  value={transfer.toMode}
                  onChange={(e) => setTransfer({ ...transfer, toMode: e.target.value as "existing" | "new" })}
                  className="h-11 w-full rounded-md border border-input bg-background px-2 text-base"
                >
                  <option value="existing">{t("Membru existent")}</option>
                  <option value="new">{t("Persoană nouă")}</option>
                </select>
              </div>
              {transfer.toMode === "existing" ? (
                <div className="space-y-1.5">
                  <Label>{t("Membru")}</Label>
                  <MemberPicker
                    members={members}
                    value={transfer.toId}
                    onChange={(id) => setTransfer({ ...transfer, toId: id })}
                    filter={(m) => m.id !== memberId}
                  />
                </div>
              ) : (
                <Field label={t("Nume și prenume")} id="tn" value={transfer.toName} onChange={(x) => setTransfer({ ...transfer, toName: x })} />
              )}
              <Field
                label={t("Cota cedată ({unit})", { unit })}
                id="ts"
                value={transfer.shares}
                onChange={(x) => setTransfer({ ...transfer, shares: x })}
                placeholder={t("ex. 1,5")}
              />
            </div>
          </section>
        )}

        {kind === "correction" && (
          <section className="space-y-3">
            <h2 className="text-[1.0714rem] font-semibold">{t("Cota corectă")}</h2>
            <div className="w-56 mobile:w-full">
              <Field
                label={t("Cota nouă ({unit})", { unit })}
                id="ns"
                value={newShare}
                onChange={setNewShare}
                placeholder={member ? formatShare(member.units, decimals, locale) : ""}
              />
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-[1.0714rem] font-semibold">{t("Actul pe baza căruia se face")}</h2>
          <div className="grid grid-cols-3 gap-3 mobile:grid-cols-1">
            <Field
              label={kind === "inheritance" ? t("Nr. certificat de moștenitor") : t("Nr. act")}
              id="dn"
              value={doc.docNumber}
              required={kind === "inheritance"}
              onChange={(x) => setDoc({ ...doc, docNumber: x })}
            />
            <Field label={t("Data actului")} id="ddt" type="date" value={doc.docDate} onChange={(x) => setDoc({ ...doc, docDate: x })} />
            <Field
              label={kind === "inheritance" ? t("Notarul / emitentul") : t("Emitent")}
              id="di"
              value={doc.docIssuer}
              onChange={(x) => setDoc({ ...doc, docIssuer: x })}
            />
          </div>
          <div className="grid grid-cols-[14.2857rem_1fr] gap-3 mobile:grid-cols-1">
            <Field label={t("Data intrării în vigoare")} id="ed" type="date" value={effectiveDate} onChange={setEffectiveDate} />
            <div className="space-y-1.5">
              <Label htmlFor="no">{kind === "correction" ? t("Note (obligatoriu fără act)") : t("Note")}</Label>
              <Textarea id="no" value={doc.notes} onChange={(e) => setDoc({ ...doc, notes: e.target.value })} className="min-h-8" />
            </div>
          </div>
        </section>
      </div>

      <aside className="@min-[65rem]:sticky top-20 h-fit space-y-4 rounded-lg border border-border bg-sidebar p-5">
        <h2 className="text-[1.0714rem] font-semibold">{t("Ce se va schimba")}</h2>
        {!member ? (
          <p className="text-base text-muted-foreground">{t("Alege membrul ca să vezi efectul asupra registrului.")}</p>
        ) : kind === "inheritance" ? (
          <div className="space-y-2.5 text-base">
            <Row name={member.fullName} before={member.units} after={0} unit={unit} dec={decimals} />
            {preview ? (
              heirs.map((h, i) => {
                const ex = h.mode === "existing" ? members.find((m) => m.id === h.existingId) : null;
                return (
                  <Row
                    key={h.key}
                    name={ex?.fullName ?? (h.fullName || t("Moștenitor {n}", { n: i + 1 }))}
                    before={ex?.units ?? 0}
                    after={(ex?.units ?? 0) + preview.parts[i]}
                    unit={unit}
                    dec={decimals}
                  />
                );
              })
            ) : (
              <p className="text-muted-foreground">{t("Completează cotele moștenitorilor (să însumeze 1).")}</p>
            )}
            {preview && (
              <p className="border-t border-border pt-2.5 text-xs text-muted-foreground">
                {t("Împărțire exactă, fără pierderi: suma noilor cote = {value} {unit}. Totalul obștii nu se schimbă.", {
                  value: formatShare(member.units, 6, locale),
                  unit,
                })}
              </p>
            )}
          </div>
        ) : kind === "transfer" ? (
          (() => {
            const u = parseShare(transfer.shares);
            const to = members.find((m) => m.id === transfer.toId);
            if (u === null) return <p className="text-base text-muted-foreground">{t("Scrie cota cedată.")}</p>;
            const over = u > member.units;
            return (
              <div className="space-y-2.5 text-base">
                <Row name={member.fullName} before={member.units} after={member.units - u} unit={unit} dec={decimals} warn={over} />
                <Row
                  name={to?.fullName ?? (transfer.toName || t("Destinatar"))}
                  before={to?.units ?? 0}
                  after={(to?.units ?? 0) + u}
                  unit={unit}
                  dec={decimals}
                />
                {over && <p className="text-destructive">{t("Cota cedată depășește cota deținută.")}</p>}
              </div>
            );
          })()
        ) : (
          (() => {
            const u = parseShare(newShare);
            return u === null ? (
              <p className="text-base text-muted-foreground">{t("Scrie cota corectă.")}</p>
            ) : (
              <div className="space-y-2.5 text-base">
                <Row name={member.fullName} before={member.units} after={u} unit={unit} dec={decimals} />
                <p className="text-xs text-muted-foreground">
                  {t("Totalul obștii se schimbă cu {delta} {unit}.", {
                    delta: `${u - member.units > 0 ? "+" : "−"}${formatShare(Math.abs(u - member.units), decimals, locale)}`,
                    unit,
                  })}
                </p>
              </div>
            );
          })()
        )}
        <Button type="submit" className="h-11 w-full" disabled={pending || !member || (kind === "inheritance" && !preview)}>
          {pending ? t("Se înregistrează…") : t("Înregistrează schimbarea")}
        </Button>
      </aside>
    </form>
  );
}

function Row({ name, before, after, unit, dec, warn }: { name: string; before: number; after: number; unit: string; dec: number; warn?: boolean }) {
  const d = after - before;
  const locale = useLocale();
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3">
      <span className="wrap-anywhere font-medium">{name}</span>
      <span className={cn("shrink-0 tabular", warn && "text-destructive")}>
        <span className="text-muted-foreground">{formatShare(before, dec, locale)} → </span>
        {formatShare(Math.max(0, after), dec, locale)} {unit}
        <span className={cn("ml-1.5 text-xs", d > 0 ? "text-brand" : "text-muted-foreground")}>
          {d === 0 ? "" : `${d > 0 ? "+" : "−"}${formatShare(Math.abs(d), dec, locale)}`}
        </span>
      </span>
    </div>
  );
}
