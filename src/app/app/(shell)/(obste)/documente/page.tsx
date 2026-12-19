import { ArrowRightIcon, FileTextIcon, MicrosoftExcelLogoIcon, PrinterIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { assemblyStatusLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { fmtDate, todayIso } from "@/lib/format";
import { canWrite } from "@/server/actions/_run";
import { getProfile, listAssemblies, listDistributions } from "@/server/repo";
import { requireOrg } from "@/server/session";
import { Archive } from "./archive";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Documente") };
}

/** Every printable document and export of the commons in one place (they are otherwise spread over their pages). */
export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ tab?: string; tip?: string; q?: string }> }) {
  const { orgId, role } = await requireOrg();
  const sp = await searchParams;
  const tab = sp.tab === "tiparit" ? "tiparit" : "arhiva";
  const { t, locale } = await getT();
  const writer = canWrite(role);
  const [profile, assemblies, distributions] = await Promise.all([getProfile(orgId), listAssemblies(orgId), listDistributions(orgId)]);
  const egal = profile?.registerMode === "egalitarian";
  const year = Number(todayIso().slice(0, 4));

  return (
    <>
      <PageHeader
        title={t("Documente")}
        description={t(
          "Arhiva obștii (statutul, hotărârile, certificatele, procesele-verbale semnate) și tot ce se tipărește sau se exportă din Răzeș, într-un singur loc.",
        )}
      />
      <nav className="mb-6 flex gap-1 border-b border-border" aria-label={t("Documente")}>
        {(
          [
            ["arhiva", t("Arhiva obștii"), "/app/documente"],
            ["tiparit", t("De tipărit și exportat"), "/app/documente?tab=tiparit"],
          ] as const
        ).map(([k, label, href]) => (
          <Link
            key={k}
            href={href}
            aria-current={tab === k ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-base font-medium ${tab === k ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "arhiva" ? (
        <Archive orgId={orgId} writer={writer} kind={sp.tip} q={sp.q} />
      ) : (
        <>
          <p className="mb-6 max-w-[68ch] text-muted-foreground">
            {t("Documentele se deschid în format A4: le tipăriți sau le salvați ca PDF; fiecare se poate tipări și în maghiară.")}
          </p>

          <Group title={egal ? t("Tabelul proprietarilor") : t("Registrul membrilor")}>
            <Doc
              href="/print/membri"
              title={egal ? t("Tabelul proprietarilor, la zi") : t("Lista membrilor, cu cotele")}
              text={t("Pentru avizier sau pentru masa adunării.")}
            />
            {egal ? (
              <>
                <Doc
                  href={`/print/tabel-anual?an=${year}`}
                  title={t("Tabelul anual pentru judecătorie ({year})", { year })}
                  text={t("Intrări, ieșiri și tabelul complet, cu loc pentru hotărârea AGA, semnături și ștampilă.")}
                />
                <Doc
                  href={`/print/tabel-anual?an=${year - 1}`}
                  title={t("Tabelul anual pentru judecătorie ({year})", { year: year - 1 })}
                  text={t("Tabelul de la 31 decembrie al anului trecut.")}
                />
              </>
            ) : (
              <>
                <Doc href="/print/membri?stare=active" title={t("Doar membrii activi")} text={t("Cei care votează și primesc la împărțiri.")} />
                <Doc
                  href="/print/membri?stare=deceased"
                  title={t("Membrii decedați")}
                  text={t("Cotele lor așteaptă moștenitorii. Vedeți și raportul Moșteniri de înregistrat.")}
                />
              </>
            )}
            <Doc
              href="/print/extrase"
              title={t("Extrasele tuturor membrilor")}
              text={t("Câte o pagină pentru fiecare membru, cu cota și istoricul ei, de împărțit la adunare.")}
            />
            <Doc href="/print/etichete" title={t("Etichete pentru plicuri")} text={t("Nume și adresă pe coli A4 cu 24 de etichete (70 × 37 mm).")} />
            <Doc
              href="/app/membri"
              internal
              title={t("Extrasul unui membru")}
              text={t("Se tipărește din pagina membrului: Membri → numele → Extras din registru.")}
            />
          </Group>

          <Group title={t("Adunări generale")} empty={assemblies.length === 0 ? t("Nicio adunare încă.") : null}>
            {assemblies.slice(0, 12).map((a) => (
              <div key={a.id} className="rounded-lg border border-border px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <Link href={`/app/adunari/${a.id}`} className="font-medium hover:underline">
                    {a.title}
                  </Link>
                  <span className="text-base text-muted-foreground">
                    {fmtDate(a.heldAt, locale)} · {t(assemblyStatusLabel[a.status] ?? a.status)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-base">
                  <PrintLink href={`/print/adunare/${a.id}/convocator`}>{t("Convocator")}</PrintLink>
                  <PrintLink href={`/print/adunare/${a.id}/convocare`}>{t("Lista de prezență")}</PrintLink>
                  <PrintLink href={`/print/adunare/${a.id}/scrisori`}>{t("Scrisori de convocare")}</PrintLink>
                  <PrintLink href={`/print/etichete?adunare=${a.id}`}>{t("Etichete pentru plicuri")}</PrintLink>
                  <PrintLink href={`/print/adunare/${a.id}/proces-verbal`}>
                    {t("Proces-verbal")}
                    {a.status !== "closed" ? ` (${t("ciornă")})` : ""}
                  </PrintLink>
                </div>
              </div>
            ))}
          </Group>

          <Group title={t("Împărțiri")} empty={distributions.length === 0 ? t("Nicio împărțire încă.") : null}>
            {distributions.slice(0, 12).map((d) => (
              <div key={d.id} className="rounded-lg border border-border px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <Link href={`/app/impartiri/${d.id}`} className="font-medium hover:underline">
                    {d.title}
                  </Link>
                  <span className="text-base text-muted-foreground">
                    {fmtDate(d.createdAt, locale)} · {d.status === "final" ? t("aprobată") : t("propunere")}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-base">
                  <PrintLink href={`/print/impartire/${d.id}`}>{t("Tabel de semnături")}</PrintLink>
                  <ExcelLink href={`/api/export/xlsx?ce=impartire&id=${d.id}`}>{t("Excel")}</ExcelLink>
                </div>
              </div>
            ))}
          </Group>

          <Group title={t("Exporturi")}>
            <Doc
              href="/api/export/xlsx?ce=membri"
              excel
              title={egal ? t("Tabelul proprietarilor în Excel") : t("Registrul membrilor în Excel")}
              text={t("Toți membrii, cu cotele și datele de contact.")}
            />
            <Doc
              href="/api/export/xlsx?ce=mutatii"
              excel
              title={t("Schimbările din registru în Excel")}
              text={t("Fiecare moștenire, transfer, corecție și import, cu actul lui.")}
            />
            <Doc
              href="/app/rapoarte"
              internal
              title={t("Rapoarte")}
              text={t("Pe localități, moșteniri de înregistrat, date lipsă, prezența la adunări, dividende pe ani.")}
            />
            {writer && (
              <Doc
                href="/api/export"
                excel
                title={t("Toate datele obștii (JSON)")}
                text={t("Registrul, schimbările, adunările și împărțirile, într-un singur fișier. Datele sunt ale obștii.")}
              />
            )}
          </Group>
        </>
      )}
    </>
  );
}

function Group({ title, empty, children }: { title: string; empty?: string | null; children?: React.ReactNode }) {
  return (
    <section className="mb-10 mobile:mb-8">
      <h2 className="mb-3 text-section font-semibold">{title}</h2>
      {empty ? (
        <p className="rounded-lg border border-dashed border-input px-5 py-6 text-center text-base text-muted-foreground">{empty}</p>
      ) : (
        <div className="grid gap-3 @min-[56rem]:grid-cols-2">{children}</div>
      )}
    </section>
  );
}

/** A document card: print pages open in a new tab, exports download, app pages navigate. */
function Doc({ href, title, text, excel, internal }: { href: string; title: string; text: string; excel?: boolean; internal?: boolean }) {
  const Icon = excel ? MicrosoftExcelLogoIcon : internal ? FileTextIcon : PrinterIcon;
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-base text-muted-foreground">{text}</span>
      </span>
      {internal && <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />}
    </>
  );
  const cls = "flex items-center gap-4 rounded-lg border border-border px-4 py-3 transition-colors hover:border-brand hover:bg-brand-soft/40";
  if (internal)
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  return excel ? (
    <a href={href} download className={cls}>
      {body}
    </a>
  ) : (
    <a href={href} target="_blank" rel="noopener" className={cls}>
      {body}
    </a>
  );
}

function PrintLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-brand underline underline-offset-2">
      <PrinterIcon className="size-4" /> {children}
    </a>
  );
}

function ExcelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} download className="inline-flex items-center gap-1.5 text-brand underline underline-offset-2">
      <MicrosoftExcelLogoIcon className="size-4" /> {children}
    </a>
  );
}
