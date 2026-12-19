import Link from "next/link";
import { DocumentList, UploadDocument } from "@/components/documents/documents";
import { Tape } from "@/components/tape";
import { Button } from "@/components/ui/button";
import { getLocale, getT } from "@/i18n/server";
import { DOC_KINDS, docKindLabel, docKindOf, formatBytes } from "@/lib/documents";
import { matches } from "@/lib/search";
import { listDocuments, storageUse } from "@/server/documents";
import { listAssemblies, listCommoners } from "@/server/repo";

/** "Arhiva obștii": the scanned and digital documents, filterable by kind and searchable by title, number or name. */
export async function Archive({ orgId, writer, kind, q }: { orgId: string; writer: boolean; kind?: string; q?: string }) {
  const { t } = await getT();
  const locale = await getLocale();
  const [all, use, members, assemblies] = await Promise.all([listDocuments(orgId), storageUse(orgId), listCommoners(orgId), listAssemblies(orgId)]);
  const k = kind && (DOC_KINDS as readonly string[]).includes(kind) ? kind : "";
  const query = (q ?? "").trim();
  const docs = all
    .filter((d) => !k || docKindOf(d.kind) === k)
    .filter((d) => !query || matches([d.title, d.docNumber, d.fileName, d.commonerName, d.assemblyTitle, d.mutationSummary], query));
  const memberOpts = members.map((m) => ({ id: m.id, name: m.fullName, registryNo: m.registryNo }));
  const assemblyOpts = assemblies.map((a) => ({ id: a.id, title: a.title }));
  const pct = use.limit && !use.unlimited ? (use.used / use.limit) * 100 : 0;
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-56 flex-1">
          <div className="mb-1 flex justify-between gap-3 text-base text-muted-foreground">
            <span>{t("{n} documente", { n: use.count })}</span>
            <span>
              {use.unlimited
                ? t("{used} folosiți · spațiu nelimitat", { used: formatBytes(use.used, locale) })
                : t("{used} din {limit}", { used: formatBytes(use.used, locale), limit: formatBytes(use.limit, locale) })}
            </span>
          </div>
          {!use.unlimited && <Tape value={pct} size="sm" />}
        </div>
        {writer && <UploadDocument members={memberOpts} assemblies={assemblyOpts} free={Math.max(0, use.limit - use.used)} demo={use.demo} />}
      </div>
      {all.length > 0 && (
        <form method="get" className="mb-4 flex flex-wrap items-center gap-2">
          <select name="tip" defaultValue={k} aria-label={t("Tipul documentului")} className="h-10 rounded-md border border-input bg-background px-2 text-base">
            <option value="">{t("Toate tipurile")}</option>
            {DOC_KINDS.map((x) => (
              <option key={x} value={x}>
                {t(docKindLabel[x])}
              </option>
            ))}
          </select>
          <input
            name="q"
            defaultValue={query}
            placeholder={t("Caută după titlu, număr sau membru")}
            aria-label={t("Caută în arhivă")}
            className="h-10 min-w-56 flex-1 rounded-md border border-input bg-background px-3 text-base"
          />
          <Button type="submit" variant="outline">
            {t("Caută")}
          </Button>
          {(k || query) && (
            <Link href="/app/documente" className="text-base text-muted-foreground underline underline-offset-2 hover:text-foreground">
              {t("Toate documentele")}
            </Link>
          )}
        </form>
      )}
      <DocumentList
        docs={docs.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() }))}
        canEdit={writer}
        members={memberOpts}
        assemblies={assemblyOpts}
        local={use.demo ? {} : undefined}
        empty={
          all.length === 0
            ? t(
                "Arhiva e goală. Încărcați statutul, hotărârea judecătorească, certificatele de moștenitor sau procesele-verbale semnate, ca să fie la îndemână când e nevoie de ele.",
              )
            : t("Niciun document nu se potrivește căutării.")
        }
      />
    </section>
  );
}
