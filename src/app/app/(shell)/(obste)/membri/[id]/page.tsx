import { ArrowDownRightIcon, ArrowUpRightIcon, EnvelopeSimpleIcon, PhoneIcon, PrinterIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/app/status-badge";
import { DocumentList, UploadDocument } from "@/components/documents/documents";
import { MemberActions } from "@/components/registry/member-actions";
import { Button } from "@/components/ui/button";
import { mutationKindLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { localizeSummary } from "@/i18n/summary";
import { adultFrom, ageOn, isAdultOn } from "@/lib/domain/egalitarian";
import { formatPct, formatShare, percentOf } from "@/lib/domain/shares";
import { fmtDate, fmtNum } from "@/lib/format";
import { cn } from "@/lib/utils";
import { canWrite } from "@/server/actions/_run";
import { listDocuments } from "@/server/documents";
import { getCommoner, getProfile, listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { orgId } = await requireOrg();
  const { t } = await getT();
  const id = (await params).id;
  const c = /^[0-9a-f-]{36}$/.test(id) ? await getCommoner(orgId, id).catch(() => null) : null;
  return { title: c?.fullName ?? t("Membru") };
}

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, role } = await requireOrg();
  const { t, locale } = await getT();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [c, profile, all, docs] = await Promise.all([
    getCommoner(orgId, id),
    getProfile(orgId),
    listCommoners(orgId),
    listDocuments(orgId, { commonerId: id }),
  ]);
  if (!c) notFound();
  const unit = profile?.shareUnit ?? t("cote");
  const dec = profile?.shareDecimals ?? 2;
  const pct = percentOf(c.units, c.totalUnits);
  const egalitarian = profile?.registerMode === "egalitarian";
  const today = new Date().toISOString().slice(0, 10);
  const lastExit = c.history.find((h) => h.kind === "removal" && !h.reversedById);
  const ranked = [...all].filter((r) => r.units > 0).sort((a, b) => b.units - a.units);
  const rank = ranked.findIndex((r) => r.id === c.id) + 1;

  return (
    <>
      <div className="mb-5 text-base text-muted-foreground mobile:mb-3 mobile:text-xs">
        <Link href="/app/membri" className="font-medium text-brand hover:underline">
          {t("Membri și cote")}
        </Link>{" "}
        / {t("Nr. {n}", { n: c.registryNo })}
      </div>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-6 mobile:mb-6 mobile:gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{c.fullName}</h1>
            <StatusBadge status={c.status} />
            {c.deletedAt && <span className="text-xs text-muted-foreground">{t("arhivat")}</span>}
          </div>
          <p className="mt-1 text-muted-foreground">
            {t("Nr. {n} în registru", { n: c.registryNo })}
            {c.locality ? ` · ${c.locality}` : ""}
          </p>
          {(c.phone || c.email) && (
            <div className="mt-3 flex flex-wrap gap-2 desk:hidden">
              {c.phone && (
                <Button variant="outline" size="sm" render={<a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} />}>
                  <PhoneIcon /> {t("Sună")}
                </Button>
              )}
              {c.email && (
                <Button variant="outline" size="sm" render={<a href={`mailto:${c.email}`} />}>
                  <EnvelopeSimpleIcon /> {t("Email")}
                </Button>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 mobile:w-full">
          <Button variant="outline" render={<Link href={`/print/membru/${c.id}`} target="_blank" />}>
            <PrinterIcon /> {t("Extras din registru")}
          </Button>
          {canWrite(role) && (
            <MemberActions
              member={{
                id: c.id,
                fullName: c.fullName,
                locality: c.locality,
                address: c.address,
                phone: c.phone,
                email: c.email,
                status: c.status,
                birthDate: c.birthDate,
                deathDate: c.deathDate,
                notes: c.notes,
                units: c.units,
                archived: !!c.deletedAt,
              }}
              egalitarian={egalitarian}
              canAdmit={c.status === "minor" && isAdultOn(c.birthDate, today)}
            />
          )}
        </div>
      </div>

      <div className="grid gap-8 @min-[52rem]:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className="space-y-6">
          {egalitarian ? (
            <div className="rounded-lg border border-border p-5">
              <div className="text-base text-muted-foreground">{t("Pe tabelul proprietarilor")}</div>
              <div className="mt-1 font-heading text-page font-semibold tracking-[-0.02em]">
                {c.units > 0 ? t("Drept egal pe tabel") : c.status === "minor" ? t("Minor") : t("Ieșit de pe tabel")}
              </div>
              <div className="mt-3 text-base text-muted-foreground">
                {c.units > 0
                  ? t("Unul din {n} membri cu drept egal.", { n: ranked.length })
                  : c.status === "minor"
                    ? c.birthDate
                      ? isAdultOn(c.birthDate, today)
                        ? t("A împlinit 18 ani pe {date}; poate intra pe tabel.", { date: fmtDate(adultFrom(c.birthDate), locale) })
                        : t("Intră pe tabel la 18 ani, pe {date}.", { date: fmtDate(adultFrom(c.birthDate), locale) })
                      : t("Completează data nașterii ca să știi când intră pe tabel.")
                    : lastExit
                      ? t("Scos de pe tabel pe {date}.", { date: fmtDate(lastExit.effectiveDate, locale) })
                      : ""}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border p-5 mobile:p-4">
              <div className="text-base text-muted-foreground">{t("Cotă deținută")}</div>
              <div className="mt-1 font-heading text-[2.4286rem] leading-none font-semibold tabular tracking-[-0.02em]">
                {formatShare(c.units, dec, locale)} <span className="text-lg font-medium text-muted-foreground">{unit}</span>
              </div>
              <div className="mt-3 text-base tabular">{t("{pct} din obște", { pct: formatPct(pct, 3, locale) })}</div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-brand" style={{ width: `${ranked[0] ? (c.units / ranked[0].units) * 100 : 0}%` }} />
              </div>
              <div className="mt-1.5 text-xs text-muted-foreground">
                {rank > 0 ? t("Locul {rank} din {total} după mărimea cotei", { rank, total: ranked.length }) : t("Nu deține cote")}
              </div>
            </div>
          )}
          <dl className="space-y-3 text-base">
            {egalitarian && (
              <Prop
                label={t("Data nașterii")}
                value={
                  c.birthDate ? `${fmtDate(c.birthDate, locale)}${c.status !== "deceased" ? ` · ${t("{n} ani", { n: ageOn(c.birthDate, today) })}` : ""}` : null
                }
              />
            )}
            <Prop label={t("Localitate")} value={c.locality} />
            <Prop label={t("Adresă")} value={c.address} />
            <Prop label={t("Telefon")} value={c.phone} />
            <Prop label={t("Email")} value={c.email} />
            {c.deathDate && <Prop label={t("Data decesului")} value={fmtDate(c.deathDate, locale)} />}
          </dl>
          {c.notes && <p className="rounded-md bg-secondary px-3 py-2 text-base text-muted-foreground">{c.notes}</p>}
        </aside>

        <div className="space-y-10">
          <section>
            <h2 className="mb-3 text-section font-semibold">{egalitarian ? t("Istoricul pe tabel") : t("Istoricul cotei")}</h2>
            {c.history.length === 0 ? (
              <p className="text-muted-foreground">{t("Nicio schimbare.")}</p>
            ) : (
              <ol className="relative space-y-0 border-l border-border pl-6">
                {c.history.map((h) => (
                  <li key={h.entryId} className="relative pb-5 last:pb-0">
                    <span
                      className={cn(
                        "absolute top-1 -left-[2.2143rem] flex size-[1.0714rem] items-center justify-center rounded-full border-2 border-background",
                        h.delta > 0 ? "bg-brand" : "bg-muted-foreground/60",
                      )}
                    />
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="min-w-0">
                        <div className="font-medium">
                          {t(mutationKindLabel[h.kind])} · {fmtDate(h.effectiveDate, locale)}
                          {h.reversedById && <span className="ml-2 text-xs font-normal text-muted-foreground">{t("(anulată ulterior)")}</span>}
                        </div>
                        <div className="text-base text-muted-foreground">{localizeSummary(h.summary, t)}</div>
                        <div className="text-xs text-muted-foreground">
                          {h.docType ?? t("Fără act")}
                          {h.docNumber ? ` ${t("nr.")} ${h.docNumber}` : ""}
                          {h.docDate ? ` ${t("din {date}", { date: fmtDate(h.docDate, locale) })}` : ""}
                        </div>
                      </div>
                      <div className={cn("flex shrink-0 items-center gap-1 font-medium tabular", h.delta > 0 ? "text-brand" : "text-muted-foreground")}>
                        {h.delta > 0 ? <ArrowUpRightIcon className="size-3.5" /> : <ArrowDownRightIcon className="size-3.5" />}
                        {egalitarian ? (
                          h.delta > 0 ? (
                            t("intră pe tabel")
                          ) : (
                            t("iese de pe tabel")
                          )
                        ) : (
                          <>
                            {h.delta > 0 ? "+" : "−"}
                            {formatShare(Math.abs(h.delta), dec, locale)} {unit}
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-section font-semibold">{t("Documente")}</h2>
              {canWrite(role) && !c.deletedAt && (
                <UploadDocument
                  commonerId={c.id}
                  defaultKind="inheritance"
                  variant="outline"
                  label={t("Atașează un act")}
                  demo={!!profile?.isDemo}
                  mutations={[...new Map(c.history.map((h) => [h.mutationId, h])).values()].map((h) => ({
                    id: h.mutationId,
                    label: `${t(mutationKindLabel[h.kind])} · ${fmtDate(h.effectiveDate, locale)}`,
                  }))}
                />
              )}
            </div>
            <DocumentList
              docs={docs.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() }))}
              canEdit={canWrite(role)}
              hide={{ member: true }}
              local={profile?.isDemo ? { commonerId: c.id } : undefined}
              empty={t("Niciun act atașat. Încărcați certificatul de moștenitor sau contractul, ca să fie lângă cota lui.")}
            />
          </section>
          <section>
            <h2 className="mb-3 text-section font-semibold">{t("Împărțiri primite")}</h2>
            {c.allocations.length === 0 ? (
              <p className="text-base text-muted-foreground">{t("Nu a primit încă nimic prin Răzeș.")}</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {c.allocations.map((a) => (
                  <li key={a.id} className="flex items-center justify-between px-4 py-2.5 text-base mobile:flex-wrap mobile:gap-x-3 mobile:gap-y-1 mobile:py-3">
                    <Link href={`/app/impartiri/${a.distributionId}`} className="font-medium hover:underline mobile:py-1">
                      {a.title}
                    </Link>
                    <span className="flex items-center gap-4 mobile:w-full mobile:justify-between">
                      <span className="tabular">
                        {fmtNum(a.kind === "money" ? a.net : a.amount, 2, locale)} {a.unit === "lei" ? t("lei") : a.unit}
                        {a.kind === "money" && <span className="text-muted-foreground"> {t("net")}</span>}
                      </span>
                      <span className={cn("w-28 text-right text-xs mobile:w-auto", a.deliveredAt ? "text-brand" : "text-muted-foreground")}>
                        {a.deliveredAt ? t("predat {date}", { date: fmtDate(a.deliveredAt, locale) }) : t("nepredat")}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Prop({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="grid grid-cols-[6.8571rem_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn(!value && "text-muted-foreground")}>{value || "—"}</dd>
    </div>
  );
}
