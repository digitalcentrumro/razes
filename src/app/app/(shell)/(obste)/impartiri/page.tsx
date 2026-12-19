import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { NewDistributionButton } from "@/components/distributions/new-distribution";
import { Tape } from "@/components/tape";
import { getT } from "@/i18n/server";
import { plural } from "@/i18n/translate";
import { fmtDate, fmtNum } from "@/lib/format";
import { cn } from "@/lib/utils";
import { eligibleForRoll, getProfile, listDistributions } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Împărțiri") };
}

export default async function DistributionsPage({ searchParams }: { searchParams: Promise<{ nou?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getT();
  const [rows, eligible, sp, profile] = await Promise.all([listDistributions(orgId), eligibleForRoll(orgId), searchParams, getProfile(orgId)]);
  const egal = profile?.registerMode === "egalitarian";
  return (
    <>
      <PageHeader
        title={t("Împărțiri")}
        description={
          egal
            ? t("Lemne de foc sau bani, împărțite în părți egale pentru fiecare membru de pe tabelul proprietarilor. Fiecare semnează la primire.")
            : t("Lemne de foc sau dividende, împărțite pe cote sau egal, cu plafon pe membru. Fiecare membru vede ce i se cuvine și semnează la primire.")
        }
        actions={
          <NewDistributionButton
            defaultOpen={sp.nou === "1"}
            recipients={eligible.map((e) => ({ commonerId: e.id, sharesUnits: e.units }))}
            egalitarian={egal}
          />
        }
      />
      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input px-10 py-14 text-center">
          <h2 className="text-lg font-semibold">{t("Nicio împărțire încă")}</h2>
          <p className="mx-auto mt-1.5 max-w-md text-muted-foreground">
            {t("Scrie cantitatea aprobată de adunare (ex. 1.250 m³) și regula de împărțire. Răzeș face tabelul nominal, gata de semnat.")}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((d) => (
            <li key={d.id}>
              <Link
                href={`/app/impartiri/${d.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-4 @min-[62rem]:grid-cols-[1fr_10rem_8rem_18rem] px-5 py-4 transition-colors hover:bg-accent/50 mobile:gap-x-3 mobile:gap-y-2 mobile:px-4 mobile:py-3.5 mobile:[&>:last-child]:col-span-full"
              >
                <div>
                  <div className="font-medium">{d.title}</div>
                  <div className="text-base text-muted-foreground">
                    {d.basis === "shares" ? t("pe cote") : t("în părți egale")} ·{" "}
                    {plural(locale, d.recipients, "1 beneficiar", "{n} beneficiari", "{n} de beneficiari")} ·{" "}
                    {t("creată {date}", { date: fmtDate(d.createdAt, locale) })}
                  </div>
                </div>
                <div className="text-right font-medium tabular">
                  {fmtNum(d.totalAmount, 2, locale)} {d.unit === "lei" ? t("lei") : d.unit}
                </div>
                <span
                  className={cn(
                    "w-fit rounded-full px-2 py-0.5 text-xs font-medium",
                    d.status === "final" ? "bg-brand-soft text-brand" : "bg-warning-soft text-[oklch(0.48_0.11_65)]",
                  )}
                >
                  {d.status === "final" ? t("Aprobată") : t("Propunere")}
                </span>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>{d.kind === "wood" ? t("Predate") : t("Plătite")}</span>
                    <span className="tabular">
                      {d.delivered} / {d.recipients}
                    </span>
                  </div>
                  <Tape value={d.recipients ? (d.delivered / d.recipients) * 100 : 0} size="sm" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
