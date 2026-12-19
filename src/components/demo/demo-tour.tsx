import Link from "next/link";
import { getT } from "@/i18n/server";
import type { T } from "@/i18n/translate";
import { PROJECT } from "@/lib/brand";
import { getProfile, listAssemblies, listCommoners, listDistributions } from "@/server/repo";
import { requireOrg } from "@/server/session";

export type TourLinks = {
  heir?: string;
  succession?: string;
  nextAssembly?: string;
  nextYear?: number;
  pastAssembly?: string;
  pastYear?: number;
  wood?: string;
};
type Step = { problem: string; action: string; href: string; cta: string };

/** The demo answers the prospect's questions by itself: each step names the problem, then shows it solved. */
export async function DemoTour({ links, expanded }: { links: TourLinks; expanded: boolean }) {
  const { t } = await getT();
  const { orgId } = await requireOrg();
  const profile = await getProfile(orgId);
  const steps = profile?.registerMode === "egalitarian" ? await egalitarianSteps(orgId, t) : sharesSteps(links, t);
  return (
    <details key={String(expanded)} open={expanded} className="mb-6 rounded-lg border border-border bg-sidebar">
      <summary className="px-5 py-3 font-semibold text-brand">{t("Turul demo: 7 probleme pe care Răzeș le rezolvă")}</summary>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3">
        <p className="text-base text-muted-foreground">{t("Cam 5 minute. Datele sunt fictive, iar demo-ul este doar de citit.")}</p>
        <a href={PROJECT.site} target="_blank" rel="noopener" className="rounded-md border border-input px-3 py-1.5 text-base font-medium hover:bg-accent">
          {t("Instalează Răzeș pentru obștea ta")}
        </a>
      </div>
      <ol className="divide-y divide-border border-t bg-card">
        {steps.map((s, i) => (
          <li key={s.problem} className="grid grid-cols-[2rem_1fr] items-center gap-x-3 gap-y-1 @min-[52rem]:grid-cols-[2rem_1fr_14rem] px-5 py-3.5">
            <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-base font-semibold text-brand tabular">{i + 1}</span>
            <p className="text-base font-medium">{s.problem}</p>
            <p className="col-start-2 text-base text-muted-foreground">{s.action}</p>
            <Link
              href={s.href}
              target={s.href.startsWith("/print") ? "_blank" : undefined}
              className="col-start-2 justify-self-start py-2 font-semibold text-brand underline underline-offset-4 @min-[52rem]:col-start-3 @min-[52rem]:row-span-2 @min-[52rem]:row-start-1 @min-[52rem]:justify-self-end"
            >
              {s.cta}
            </Link>
          </li>
        ))}
      </ol>
    </details>
  );
}

const journal = (t: T): Step => ({
  problem: t("Nimeni nu știe cine a modificat registrul."),
  action: t("Jurnalul arată fiecare modificare: cine, ce și când. Nimic nu se șterge."),
  href: "/app/setari?tab=jurnal",
  cta: t("Vezi jurnalul"),
});

function sharesSteps(links: TourLinks, t: T): Step[] {
  return [
    {
      problem: t("„Cine deține cât?” se ceartă la fiecare adunare."),
      action: t("Deschide registrul: fiecare membru, cota lui și procentul din obște, cu totalul verificat."),
      href: "/app/membri",
      cta: t("Vezi registrul"),
    },
    {
      problem: t("Cotele se schimbă „pe sub mână”, fără acte."),
      action: t("Uită-te la istoria unei cote moștenite: fiecare schimbare are certificatul, data și cine a înregistrat-o."),
      href: links.heir ? `/app/membri/${links.heir}` : "/app/mutatii",
      cta: t("Vezi o cotă moștenită"),
    },
    {
      problem: t("Moștenitorii vin cu certificatul, iar împărțirea pe 1/3 e greu de calculat."),
      action: t("Vezi moștenirile înregistrate: cotele din certificat, împărțite exact, fără resturi pierdute la rotunjire."),
      href: "/app/mutatii",
      cta: t("Vezi schimbările din registru"),
    },
    {
      problem: t("La adunare nu se știe dacă există cvorum, iar procesul-verbal e contestat."),
      action: t("Deschide adunarea: lista de prezență înghețată la convocare, ruleta care arată cvorumul și voturile pe fiecare punct."),
      href: links.pastAssembly ? `/app/adunari/${links.pastAssembly}` : "/app/adunari",
      cta: links.pastYear ? t("Vezi adunarea {year}", { year: links.pastYear }) : t("Vezi adunarea"),
    },
    {
      problem: t("Procesul-verbal se scrie de mână, cu cifre greșite."),
      action: links.pastYear
        ? t("Deschide procesul-verbal generat pentru adunarea din {year}, gata de semnat.", { year: links.pastYear })
        : t("Deschide procesul-verbal generat pentru ultima adunare, gata de semnat."),
      href: links.pastAssembly ? `/print/adunare/${links.pastAssembly}/proces-verbal` : "/app/adunari",
      cta: t("Vezi procesul-verbal"),
    },
    {
      problem: t("Lemnele de foc ajung la cine nu trebuie."),
      action: t("Tabelul de împărțire: 1.250 m³ pe cote, cu plafon de 20 m³, și cine și-a ridicat deja lemnele."),
      href: links.wood ? `/app/impartiri/${links.wood}` : "/app/impartiri",
      cta: t("Vezi împărțirea lemnelor"),
    },
    journal(t),
  ];
}

/** Obște devălmașă: the owners' table, entries at 18, deaths, the yearly table for the court, one member – one vote, equal wood. */
async function egalitarianSteps(orgId: string, t: T): Promise<Step[]> {
  const year = new Date().getFullYear();
  const [members, assemblies, distributions] = await Promise.all([listCommoners(orgId), listAssemblies(orgId), listDistributions(orgId)]);
  const living = members.find((m) => m.status === "active" && m.units > 0 && m.registryNo > 20);
  const next = assemblies.find((a) => a.status !== "closed");
  const nextYear = next ? Number(String(next.heldAt).slice(0, 4)) : year + 1;
  const wood = distributions.find((d) => d.kind === "wood");
  return [
    {
      problem: t("Tabelul proprietarilor e pe hârtie și nimeni nu știe care e ultima variantă."),
      action: t("Deschide tabelul: toți membrii cu drept egal, cu data nașterii și satul fiecăruia."),
      href: "/app/membri",
      cta: t("Vezi tabelul"),
    },
    {
      problem: t("La fiecare adunare se caută de mână cine a împlinit 18 ani."),
      action: t("Răzeș găsește singur tinerii care împlinesc 18 ani anul acesta, ca să fie trecuți pe tabel după hotărârea adunării."),
      href: "/app/tabel-anual",
      cta: t("Vezi intrările la 18 ani"),
    },
    {
      problem: t("Cei decedați rămân pe listă ani de zile."),
      action: t("Un deces se trece cu certificatul: membrul iese de pe tabel, iar istoricul lui rămâne în registru."),
      href: living ? `/app/membri/${living.id}` : "/app/membri",
      cta: t("Vezi fișa unui membru"),
    },
    {
      problem: t("Tabelul pentru judecătorie se scrie de mână în fiecare an."),
      action: t("Tipărește tabelul anual: cine a intrat, cine a ieșit și lista completă, gata de depus."),
      href: `/print/tabel-anual?an=${year}`,
      cta: t("Vezi tabelul pentru judecătorie"),
    },
    {
      problem: t("La adunare se numără greu cine e prezent și dacă există cvorum."),
      action: t("Prezența se face pe nume: Răzeș numără cvorumul pe persoane, un membru – un vot, și scoate procesul-verbal."),
      href: next ? `/app/adunari/${next.id}` : "/app/adunari",
      cta: t("Vezi adunarea {year}", { year: nextYear }),
    },
    {
      problem: t("Lemnele nu ajung la fel la toți."),
      action: t("Tabelul de împărțire: câte 2 m³ pentru fiecare membru de pe tabel, cu semnătura la predare."),
      href: wood ? `/app/impartiri/${wood.id}` : "/app/impartiri",
      cta: t("Vezi împărțirea lemnelor"),
    },
    journal(t),
  ];
}
