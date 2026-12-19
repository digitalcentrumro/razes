import type { Locale } from "@/i18n/config";
import type { T } from "@/i18n/translate";
import { formatShare } from "@/lib/domain/shares";
import { fmtDateLong } from "@/lib/format";
import type { getAssembly, getProfile } from "@/server/repo";
import { huArticle, rich } from "./doc";

type Assembly = NonNullable<Awaited<ReturnType<typeof getAssembly>>>;
type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/**
 * The convocation itself: who convenes what, when and where, the agenda, the quorum rule and the note on proxies. The
 * same words on the public notice (convocator) and in each member's letter (scrisori).
 */
export function ConvocationText({ a, p, t, locale }: { a: Assembly; p: Profile; t: T; locale: Locale }) {
  const total = a.roll.reduce((s, r) => s + r.sharesUnits, 0);
  const extra = a.kind === "extraordinary";
  const date = fmtDateLong(a.heldAt, locale);
  // Article helpers only appear in the Hungarian sentences ({Art}/{art}); Romanian ignores them.
  const org = { org: p.legalName, Art: huArticle(p.legalName, true), art: huArticle(p.legalName) };
  const kind = extra ? t("extraordinară") : t("ordinară");
  const egal = p.registerMode === "egalitarian";
  return (
    <>
      <p>
        {rich(
          a.location
            ? t("Consiliul de administrație al {org} convoacă adunarea generală {kind} a membrilor în ziua de {date}, la {location}, ora ______.", {
                ...org,
                kind,
              })
            : t("Consiliul de administrație al {org} convoacă adunarea generală {kind} a membrilor în ziua de {date}, ora ______.", { ...org, kind }),
          { date: <b>{date}</b>, location: <b>{a.location}</b> },
        )}
      </p>
      <div>
        <p className="font-semibold">{t("Ordinea de zi:")}</p>
        <ol className="mt-1 list-decimal space-y-1 pl-6">
          {a.items.map((i) => (
            <li key={i.id}>{i.title}</li>
          ))}
          <li>{t("Diverse.")}</li>
        </ol>
      </div>
      <p>
        {a.quorumBasis === "shares"
          ? t(
              "Adunarea este statutară dacă sunt prezenți sau reprezentați membri care dețin cel puțin {pct} % din totalul cotelor ({total} {unit}). În lipsa cvorumului, adunarea se reconvoacă în data de ______________, la aceeași oră și în același loc.",
              { pct: a.quorumPct, total: formatShare(total, p.shareDecimals, locale), unit: p.shareUnit },
            )
          : egal
            ? t(
                "Adunarea este statutară dacă sunt prezenți sau reprezentați cel puțin {pct} % din membrii înscriși pe tabelul proprietarilor; fiecare membru are un vot. În lipsa cvorumului, adunarea se reconvoacă în data de ______________, la aceeași oră și în același loc.",
                { pct: a.quorumPct },
              )
            : t(
                "Adunarea este statutară dacă sunt prezenți sau reprezentați cel puțin {pct} % din membrii cu drept de vot. În lipsa cvorumului, adunarea se reconvoacă în data de ______________, la aceeași oră și în același loc.",
                { pct: a.quorumPct },
              )}
      </p>
      <p>
        {egal
          ? t(
              "Membrii care nu pot participa se pot face reprezentați pe bază de procură scrisă, potrivit statutului. Cei care au împlinit 18 ani și nu sunt încă pe tabel sunt rugați să aducă actul de identitate, pentru înscriere.",
            )
          : t(
              "Membrii care nu pot participa se pot face reprezentați pe bază de procură scrisă, potrivit statutului. Moștenitorii membrilor decedați sunt rugați să aducă certificatul de moștenitor, pentru înscrierea în registru.",
            )}
      </p>
    </>
  );
}
