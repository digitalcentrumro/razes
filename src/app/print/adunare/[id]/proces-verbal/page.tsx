import { notFound } from "next/navigation";
import { DocShell, huArticle, Signatures } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { INTL_LOCALE } from "@/i18n/config";
import { majorityLabel, quorumWords } from "@/i18n/ro";
import { plural } from "@/i18n/translate";
import { type Choice, decision, type Majority, quorum, tally } from "@/lib/domain/assembly";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate, fmtDateLong, fmtFixed } from "@/lib/format";
import { getAssembly, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export default async function PrintMinutes({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getPrintT(searchParams);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [a, p] = await Promise.all([getAssembly(orgId, id), getProfile(orgId)]);
  if (!a || !p) notFound();
  const roll = a.roll.map((r) => ({ commonerId: r.commonerId, sharesUnits: r.sharesUnits, presence: r.presence as "absent" | "present" | "proxy" }));
  const q = quorum(roll, a.quorumBasis as "members" | "shares", a.quorumPct);
  const mode = a.votingMode as "equal" | "weighted";
  const sh = (n: number) => formatShare(n, p.shareDecimals, locale);
  const w = (n: number) => (mode === "equal" ? plural(locale, n, "1 vot", "{n} voturi", "{n} de voturi") : `${sh(n)} ${p.shareUnit}`);
  const members = (n: number) => plural(locale, n, "1 membru", "{n} membri", "{n} de membri");
  const proxies = a.roll.filter((r) => r.presence === "proxy").length;
  const date = fmtDateLong(a.heldAt, locale);
  const unit = p.shareUnit;
  const egal = p.registerMode === "egalitarian";
  const blank = "………………………";
  const quorumOk = q.met || a.quorumPct === 0;
  const threshold = quorumWords[a.quorumPct] ? t(quorumWords[a.quorumPct]) : `${a.quorumPct} %`;
  const opening = {
    date,
    location: a.location ?? "",
    kind: a.kind === "extraordinary" ? t("extraordinară") : t("ordinară"),
    org: p.legalName,
    art: huArticle(p.legalName),
    call: a.call === "second" ? t("la a doua convocare") : t("la prima convocare"),
  };
  return (
    <>
      <PrintToolbar title={t("Proces-verbal")} locale={locale} />
      <DocShell org={p} locale={locale} title={t("Proces-verbal")} subtitle={`${a.title} · ${date}`}>
        {a.status !== "closed" && (
          // Kept on paper too: a draft printed before closing must not look like the final minutes.
          <p className="mb-6 rounded-md border border-foreground/60 px-4 py-2 text-center text-[12.5px] font-semibold tracking-wide">
            {t("CIORNĂ — adunarea nu este încheiată; procesul-verbal se poate schimba.")}
          </p>
        )}
        <p>
          {a.location
            ? t("Astăzi, {date}, la {location}, a avut loc adunarea generală {kind} a membrilor {org}, {call}.", opening)
            : t("Astăzi, {date}, a avut loc adunarea generală {kind} a membrilor {org}, {call}.", opening)}
        </p>
        <p className="mt-3">
          {egal
            ? t(
                "Din cei {members} înscriși pe tabelul proprietarilor, au fost prezenți sau reprezentați {present} ({proxies} prin mandatar), adică {ratio} % din numărul membrilor.",
                {
                  members: members(q.totalMembers),
                  present: members(q.presentMembers),
                  proxies,
                  ratio: fmtFixed(q.ratioPct, 2, locale),
                },
              )
            : t(
                "Din cei {members} cu drept de vot, deținând împreună {totalShares} {unit}, au fost prezenți sau reprezentați {present} ({proxies} prin mandatar), deținând {presentShares} {unit}, adică {ratio} % {basis}.",
                {
                  members: members(q.totalMembers),
                  totalShares: sh(q.totalShares),
                  unit,
                  present: members(q.presentMembers),
                  proxies,
                  presentShares: sh(q.presentShares),
                  ratio: fmtFixed(q.ratioPct, 2, locale),
                  basis: a.quorumBasis === "shares" ? t("din totalul cotelor") : t("din numărul membrilor"),
                },
              )}{" "}
          {quorumOk
            ? t("Pragul statutar fiind {threshold}, adunarea este legal constituită.", { threshold })
            : t("Pragul statutar fiind {threshold}, adunarea NU întrunește cvorumul statutar.", { threshold })}
        </p>
        <p className="mt-3">
          {t("Lucrările au fost conduse de {chair}, în calitate de președinte de ședință; procesul-verbal a fost consemnat de {secretary}.", {
            chair: a.chair ?? blank,
            secretary: a.secretary ?? blank,
          })}{" "}
          {mode === "weighted" ? t("Votul s-a exprimat proporțional cu cotele deținute.") : t("Votul s-a exprimat după principiul un membru – un vot.")}
        </p>
        <h2 className="mt-8 mb-3 text-[14px] font-semibold">{t("Hotărâri")}</h2>
        {a.items.length === 0 && <p className="text-muted-foreground">{t("Nu este cazul.")}</p>}
        <ol className="space-y-4">
          {a.items.map((i) => {
            const r = tally(
              roll,
              a.votes.filter((v) => v.agendaItemId === i.id).map((v) => ({ commonerId: v.commonerId, choice: v.choice as Choice })),
              mode,
              i.majority as Majority,
            );
            const outcome = decision(r, quorumOk);
            return (
              <li key={i.id} className="break-inside-avoid">
                <div className="font-medium">
                  {i.position}. {i.title}
                </div>
                <div className="mt-1 text-[12.5px]">
                  {outcome !== "not_voted" ? (
                    <>
                      {t("Pentru: {for} · Împotrivă: {against} · Abțineri: {abstain}", { for: w(r.for), against: w(r.against), abstain: w(r.abstain) })}
                      {r.notVoted ? ` · ${t("Nu au votat: {n}", { n: w(r.notVoted) })}` : ""}.{" "}
                      {t("Majoritate cerută: {majority}.", { majority: t(majorityLabel[i.majority]).toLocaleLowerCase(INTL_LOCALE[locale]) })}{" "}
                      <b>
                        {outcome === "no_quorum"
                          ? t("Nu s-a putut hotărî: adunarea nu a întrunit cvorumul statutar.")
                          : outcome === "adopted"
                            ? t("Hotărârea a fost adoptată.")
                            : t("Hotărârea a fost respinsă.")}
                      </b>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t("Nu s-a votat.")}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-8 text-[12px] text-muted-foreground">
          {t("Lista de prezență, cu semnăturile membrilor și mandatele, se anexează. Hotărârile pot fi contestate potrivit legii și statutului.")}
          {a.closedAt ? ` ${t("Procesul-verbal a fost încheiat la {date}.", { date: fmtDate(a.closedAt, locale) })}` : ""}
        </p>
        <Signatures locale={locale} left={t("Președinte de ședință")} right={t("Secretar de ședință")} />
      </DocShell>
    </>
  );
}
