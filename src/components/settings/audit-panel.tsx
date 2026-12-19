import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { getT } from "@/i18n/server";
import { fmtDate, fmtTime } from "@/lib/format";
import { auditSentence } from "@/server/audit-text";
import { db, schema } from "@/server/db";
import { AuditList } from "./audit-list";

/** Who did what, when — the "no more arguments" log. Read-only, newest first. */
export async function AuditPanel({ orgId }: { orgId: string }) {
  const { t, locale } = await getT();
  const rows = await db
    .select()
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.organizationId, orgId), ne(schema.auditLog.action, "demo_create")))
    .orderBy(desc(schema.auditLog.at))
    .limit(300);
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))];
  const users = actorIds.length
    ? await db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, actorIds))
    : [];
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  const describe = (action: string, entity: string, data: unknown) => auditSentence(t, action, entity, data);
  return (
    <div>
      <h2 className="text-section font-semibold">{t("Jurnal de activitate")}</h2>
      <p className="mt-1 mb-4 text-base text-muted-foreground">
        {t("Fiecare modificare din registru, cu cine a făcut-o și când. Jurnalul nu se poate edita sau șterge din aplicație.")}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-input px-5 py-8 text-center text-muted-foreground">{t("Nicio activitate încă.")}</p>
      ) : (
        <AuditList
          lines={rows.map((r) => ({
            id: r.id,
            when: `${fmtDate(r.at, locale)} ${fmtTime(r.at, locale)}`,
            actor: r.actorId
              ? (nameOf.get(r.actorId) ?? t("utilizator șters"))
              : r.action === "assisted_import"
                ? t("Echipa Răzeș")
                : ((r.data as { actor?: string } | null)?.actor ?? t("sistem")),
            text: describe(r.action, r.entity, r.data),
          }))}
        />
      )}
    </div>
  );
}
