import { ArrowsLeftRightIcon, CalendarCheckIcon, IdentificationBadgeIcon, ListChecksIcon, ScrollIcon, UsersThreeIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Onboarding } from "@/components/dashboard/onboarding";
import { DemoTour, type TourLinks } from "@/components/demo/demo-tour";
import { Tape } from "@/components/tape";
import { Button } from "@/components/ui/button";
import { mandateRoleText, mutationKindLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { localizeSummary } from "@/i18n/summary";
import { plural } from "@/i18n/translate";
import { daysLeft, isOverdue, mandateState, needsAttention } from "@/lib/domain/governance";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate, fmtDateLong, fmtNum, todayIso } from "@/lib/format";
import { canWrite } from "@/server/actions/_run";
import { listDecisions, listMandates } from "@/server/governance";
import { annualTable, getProfile, listAssemblies, listCommoners, listDistributions, listMutations, registryTotals } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Panou") };
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ tur?: string }> }) {
  const { orgId, user, role } = await requireOrg();
  const { t, locale } = await getT();
  const [profile, totals, mutations, assemblies, distributions, mandates, decisionGroups] = await Promise.all([
    getProfile(orgId),
    registryTotals(orgId),
    listMutations(orgId, 10),
    listAssemblies(orgId),
    listDistributions(orgId),
    listMandates(orgId),
    listDecisions(orgId),
  ]);
  const unit = profile?.shareUnit ?? t("cote");
  const today = new Date().toISOString().slice(0, 10);
  const egalitarian = profile?.registerMode === "egalitarian";
  const year = Number(today.slice(0, 4));
  const annual = egalitarian ? await annualTable(orgId, year) : null;
  const next = [...assemblies].filter((a) => a.status !== "closed" && a.heldAt >= today).sort((a, b) => a.heldAt.localeCompare(b.heldAt))[0];
  // Whole calendar days in Romania: 0 on the day itself (never "peste -0 de zile").
  const daysTo = next ? Math.round((Date.parse(`${String(next.heldAt).slice(0, 10)}T00:00:00Z`) - Date.parse(`${todayIso()}T00:00:00Z`)) / 86400000) : null;
  const onboarding = profile?.onboarding ?? {};
  let tour: TourLinks | null = null;
  if (profile?.isDemo) {
    const members = await listCommoners(orgId);
    tour = {
      heir: members.find((m) => m.fullName === "Oltean Rodica")?.id ?? members.find((m) => m.registryNo > 186)?.id,
      succession: members.find((m) => m.status === "active" && m.units > 0 && m.registryNo > 20)?.id,
      nextAssembly: assemblies.find((a) => a.status !== "closed")?.id,
      nextYear: yearOf(assemblies.find((a) => a.status !== "closed")?.heldAt),
      pastAssembly: assemblies.find((a) => a.status === "closed")?.id,
      pastYear: yearOf(assemblies.find((a) => a.status === "closed")?.heldAt),
      wood: distributions.find((d) => d.kind === "wood")?.id,
    };
  }
  const showOnboarding =
    canWrite(role) && !profile?.isDemo && !onboarding.dismissed && ["profile", "registry", "mutation", "assembly", "distribution"].some((k) => !onboarding[k]);
  // Leadership terms ending within two months or already over, and adopted decisions still to carry out.
  const todayRo = todayIso();
  const mandateAlerts = needsAttention(mandates, todayRo).map((m) => ({ ...m, state: mandateState(m, todayRo), left: daysLeft(m, todayRo) }));
  const decisions = decisionGroups.flatMap((g) => g.decisions);
  const openDecisions = decisions.filter((d) => d.status !== "done").length;
  const overdueDecisions = decisions.filter((d) => isOverdue(d, todayRo)).length;
  const openDist = distributions.filter((d) => d.status === "final" && d.delivered < d.recipients).slice(0, 3);

  return (
    <>
      <PageHeader
        eyebrow={[profile?.county && t("jud. {county}", { county: profile.county }), profile?.locality].filter(Boolean).join(" · ") || undefined}
        title={profile?.legalName ?? t("Panou")}
        description={t("Bună, {name}. Aici vezi starea registrului și ce urmează.", { name: user.name.split(" ")[0] })}
        actions={
          !canWrite(role) ? undefined : egalitarian ? (
            <Button render={<Link href="/app/tabel-anual" />}>
              <ListChecksIcon /> {t("Actualizarea anuală a tabelului")}
            </Button>
          ) : (
            <Button render={<Link href="/app/mutatii/nou?tip=mostenire" />}>
              <ScrollIcon /> {t("Înregistrează o moștenire")}
            </Button>
          )
        }
      />
      {tour && <DemoTour links={tour} expanded={(await searchParams).tur === "1"} />}
      {showOnboarding && <Onboarding done={onboarding} egalitarian={egalitarian} />}
      {annual ? (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border @min-[58rem]:grid-cols-4">
          <Stat
            label={t("Pe tabel")}
            value={annual.table.length.toLocaleString(locale === "hu" ? "hu-HU" : "ro-RO")}
            sub={t("fiecare cu un drept egal")}
            href="/app/membri?stare=active"
            icon={<UsersThreeIcon />}
          />
          <Stat
            label={t("Intră la 18 ani în {year}", { year })}
            value={String(annual.upcoming.length)}
            sub={annual.upcoming.length ? t("De înscris pe tabel după hotărârea AGA") : t("Nimeni de înscris anul acesta")}
            href="/app/tabel-anual"
            icon={<ListChecksIcon />}
            warn={annual.upcoming.length > 0}
          />
          <Stat
            label={t("Ieșiri în {year}", { year })}
            value={String(annual.left.length)}
            sub={t("Decese și alte ieșiri de pe tabel")}
            href="/app/tabel-anual#iesiri"
          />
          <Stat
            label={t("Următoarea adunare")}
            value={next ? fmtDate(next.heldAt, locale) : "—"}
            sub={
              next
                ? daysTo !== null && daysTo >= 0
                  ? `${daysTo === 0 ? t("azi") : plural(locale, daysTo, "peste o zi", "peste {n} zile", "peste {n} de zile")} · ${next.title}`
                  : next.title
                : t("Nicio adunare programată")
            }
            href={next ? `/app/adunari/${next.id}` : "/app/adunari?nou=1"}
            icon={<CalendarCheckIcon />}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border @min-[58rem]:grid-cols-4">
          <Stat
            label={t("Membri cu cote")}
            value={totals.holders.toLocaleString(locale === "hu" ? "hu-HU" : "ro-RO")}
            sub={plural(locale, totals.members, "1 înscris în registru", "{n} înscriși în registru", "{n} de înscriși în registru")}
            href="/app/membri"
            icon={<UsersThreeIcon />}
          />
          <Stat
            label={t("Total cote ({unit})", { unit })}
            value={formatShare(totals.totalUnits, profile?.shareDecimals ?? 2, locale)}
            sub={t("Suma tuturor cotelor = 100 %")}
            href="/app/membri"
          />
          <Stat
            label={t("Succesiuni în curs")}
            value={String(totals.pendingSuccession)}
            sub={totals.pendingSuccession ? t("Membri decedați fără certificat depus") : t("Nicio succesiune nerezolvată")}
            href="/app/membri?stare=succession"
            warn={totals.pendingSuccession > 0}
          />
          <Stat
            label={t("Următoarea adunare")}
            value={next ? fmtDate(next.heldAt, locale) : "—"}
            sub={
              next
                ? daysTo !== null && daysTo >= 0
                  ? `${daysTo === 0 ? t("azi") : plural(locale, daysTo, "peste o zi", "peste {n} zile", "peste {n} de zile")} · ${next.title}`
                  : next.title
                : t("Nicio adunare programată")
            }
            href={next ? `/app/adunari/${next.id}` : "/app/adunari?nou=1"}
            icon={<CalendarCheckIcon />}
          />
        </div>
      )}
      <div className="mt-8 grid @min-[52rem]:grid-cols-[1.25fr_1fr] gap-8 mobile:mt-6">
        <section>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-section font-semibold">{t("Ultimele schimbări în registru")}</h2>
            <Link href="/app/mutatii" className="text-base text-muted-foreground hover:text-foreground mobile:-my-2 mobile:py-2">
              {t("Toate schimbările")}
            </Link>
          </div>
          {mutations.length === 0 ? (
            <p className="rounded-lg border border-dashed border-input px-5 py-8 text-center text-muted-foreground">{t("Nicio schimbare încă.")}</p>
          ) : (
            <ol className="divide-y divide-border border-y border-border">
              {mutations.map((m) => (
                <li key={m.id} className="flex items-start gap-3 px-4 py-3 mobile:px-0">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                    {m.kind === "transfer" ? <ArrowsLeftRightIcon className="size-4" /> : <ScrollIcon className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="wrap-anywhere font-medium">{localizeSummary(m.summary, t)}</div>
                    <div className="text-base text-muted-foreground mobile:text-xs">
                      {t(mutationKindLabel[m.kind])} · {m.docType ? `${m.docType}${m.docNumber ? ` ${t("nr.")} ${m.docNumber}` : ""}` : t("fără act")} ·{" "}
                      {fmtDate(m.effectiveDate, locale)}
                    </div>
                  </div>
                  {m.reversedById && <span className="text-xs text-muted-foreground">{t("anulată")}</span>}
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="space-y-8">
          {(mandateAlerts.length > 0 || openDecisions > 0) && (
            <div>
              <h2 className="mb-3 text-section font-semibold">{t("Conducere și hotărâri")}</h2>
              <div className="divide-y divide-border rounded-lg border border-border">
                {mandateAlerts.map((m) => (
                  <Link key={m.id} href="/app/conducere" className="flex items-start gap-3 p-4 transition-colors hover:bg-accent/40">
                    <IdentificationBadgeIcon className="mt-0.5 size-5 shrink-0 text-[oklch(0.5_0.12_65)]" />
                    <div className="min-w-0">
                      <div className="font-medium">
                        {mandateRoleText(t, m)}: {m.personName}
                      </div>
                      <div className={`text-base ${m.state === "expired" ? "text-destructive" : "text-muted-foreground"}`}>
                        {m.state === "expired"
                          ? t("Mandat expirat pe {date}", { date: fmtDate(m.endDate ?? "", locale) })
                          : m.left === 0
                            ? t("Mandatul se încheie azi")
                            : plural(
                                locale,
                                m.left ?? 0,
                                "Mandatul se încheie mâine",
                                "Mandatul se încheie peste {n} zile",
                                "Mandatul se încheie peste {n} de zile",
                              )}
                      </div>
                    </div>
                  </Link>
                ))}
                {openDecisions > 0 && (
                  <Link href="/app/adunari/hotarari" className="flex items-start gap-3 p-4 transition-colors hover:bg-accent/40">
                    <ListChecksIcon className="mt-0.5 size-5 shrink-0 text-brand" />
                    <div className="min-w-0">
                      <div className="font-medium">
                        {plural(locale, openDecisions, "1 hotărâre de aplicat", "{n} hotărâri de aplicat", "{n} de hotărâri de aplicat")}
                      </div>
                      <div className={`text-base ${overdueDecisions ? "text-destructive" : "text-muted-foreground"}`}>
                        {overdueDecisions
                          ? plural(locale, overdueDecisions, "1 cu termen depășit", "{n} cu termen depășit", "{n} cu termen depășit")
                          : t("Adoptate de adunările generale, încă neîndeplinite")}
                      </div>
                    </div>
                  </Link>
                )}
              </div>
            </div>
          )}
          {next && (
            <div>
              <h2 className="mb-3 text-section font-semibold">{t("Adunarea care urmează")}</h2>
              <Link href={`/app/adunari/${next.id}`} className="block rounded-lg border border-border p-4 transition-colors hover:border-input">
                <div className="font-medium">{next.title}</div>
                <div className="text-base text-muted-foreground">
                  {fmtDateLong(next.heldAt, locale)} ·{" "}
                  {plural(locale, next.rollCount, "1 membru pe lista de prezență", "{n} membri pe lista de prezență", "{n} de membri pe lista de prezență")}
                </div>
                <div className="mt-3 text-xs text-muted-foreground">
                  {next.quorumBasis === "shares"
                    ? t("Cvorum necesar: {pct} % din cote", { pct: next.quorumPct })
                    : t("Cvorum necesar: {pct} % din membri", { pct: next.quorumPct })}
                </div>
                <Tape value={next.rollCount ? (next.presentCount / next.rollCount) * 100 : 0} threshold={next.quorumPct} size="sm" className="mt-1.5" />
              </Link>
            </div>
          )}
          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-section font-semibold">{t("Împărțiri de predat")}</h2>
              <Link href="/app/impartiri" className="text-base text-muted-foreground hover:text-foreground mobile:-my-2 mobile:py-2">
                {t("Toate")}
              </Link>
            </div>
            {openDist.length === 0 ? (
              <p className="rounded-lg border border-dashed border-input px-5 py-6 text-center text-base text-muted-foreground">{t("Nimic de predat acum.")}</p>
            ) : (
              <div className="space-y-3">
                {openDist.map((d) => (
                  <Link key={d.id} href={`/app/impartiri/${d.id}`} className="block rounded-lg border border-border p-4 transition-colors hover:border-input">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{d.title}</span>
                      <span className="text-base tabular text-muted-foreground">{t("{done}/{total} predate", { done: d.delivered, total: d.recipients })}</span>
                    </div>
                    <div className="mb-2 text-base text-muted-foreground">
                      {fmtNum(d.totalAmount, 2, locale)} {d.unit === "lei" ? t("lei") : d.unit}
                    </div>
                    <Tape value={d.recipients ? (d.delivered / d.recipients) * 100 : 0} size="sm" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

const yearOf = (d?: string | null) => (d ? Number(String(d).slice(0, 4)) : undefined);

function Stat({ label, value, sub, href, icon, warn }: { label: string; value: string; sub: string; href: string; icon?: React.ReactNode; warn?: boolean }) {
  return (
    <Link href={href} className="group bg-background px-5 py-4 transition-colors hover:bg-accent/40 mobile:px-3.5 mobile:py-3">
      <div className="flex items-center justify-between text-base text-muted-foreground mobile:items-start mobile:gap-2 mobile:text-xs">
        {label}
        <span className="text-brand [&_svg]:size-4">{icon}</span>
      </div>
      <div
        className={`mt-1.5 font-heading text-[2rem] leading-tight wrap-anywhere font-semibold tabular tracking-[-0.02em] mobile:mt-1 mobile:text-[1.5rem] ${warn ? "text-[oklch(0.5_0.12_65)]" : ""}`}
      >
        {value}
      </div>
      <div className="mt-2 text-base text-muted-foreground mobile:mt-1 mobile:text-xs">{sub}</div>
    </Link>
  );
}
