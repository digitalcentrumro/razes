import { ArrowSquareOutIcon, BugIcon, CodeIcon, EnvelopeSimpleIcon, GlobeHemisphereEastIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { getT } from "@/i18n/server";
import { PROJECT } from "@/lib/brand";
import { requireOrg } from "@/server/session";
import { version } from "../../../../../package.json";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Ajutor") };
}

/** Help and "about": where the code lives, how to report a problem, who develops Răzeș. Nothing is sent from here. */
export default async function HelpPage() {
  await requireOrg();
  const { t } = await getT();
  const links = [
    {
      href: PROJECT.issues,
      icon: BugIcon,
      title: t("Raportează o problemă sau propune o idee"),
      text: t("Pe GitHub, unde se vede tot ce s-a cerut și ce s-a rezolvat. Nu scrieți acolo date ale membrilor."),
    },
    {
      href: PROJECT.repo,
      icon: CodeIcon,
      title: t("Codul sursă"),
      text: t("Răzeș este gratuit și open source, sub licența {license}. Oricine îl poate instala, verifica și îmbunătăți.", { license: PROJECT.license }),
    },
    {
      href: PROJECT.site,
      icon: GlobeHemisphereEastIcon,
      title: t("Site-ul Răzeș"),
      text: t("Prezentarea aplicației, ghiduri pentru adunarea generală și moșteniri, modele de documente."),
    },
    {
      href: `mailto:${PROJECT.email}`,
      icon: EnvelopeSimpleIcon,
      title: PROJECT.email,
      text: t("{developer} dezvoltă Răzeș. Scrieți-ne pentru instalare, adaptări sau alte proiecte.", { developer: PROJECT.developer }),
    },
  ];
  return (
    <>
      <PageHeader title={t("Ajutor")} description={t("Datele obștii rămân doar pe acest server. Nimeni din afară, nici dezvoltatorii Răzeș, nu le vede.")} />
      <ul className="grid max-w-[60rem] gap-3">
        {links.map((l) => (
          <li key={l.href}>
            <a
              href={l.href}
              target={l.href.startsWith("mailto:") ? undefined : "_blank"}
              rel="noopener"
              className="flex items-start gap-4 rounded-lg border border-border bg-card px-5 py-4 hover:border-brand/40 hover:bg-brand-soft/30"
            >
              <l.icon className="mt-0.5 size-6 shrink-0 text-brand" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{l.title}</span>
                <span className="mt-0.5 block text-muted-foreground">{l.text}</span>
              </span>
              {!l.href.startsWith("mailto:") && (
                <ArrowSquareOutIcon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-label={t("se deschide într-o filă nouă")} />
              )}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-base text-muted-foreground">{t("Răzeș, versiunea {version}.", { version })}</p>
    </>
  );
}
