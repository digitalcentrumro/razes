import { Readable } from "node:stream";
import { getT } from "@/i18n/server";
import { db } from "@/server/db";
import { accountExportCommons, accountExportWait, accountZip, accountZipName, claimAccountExport } from "@/server/export/account-export";
import { audit } from "@/server/repo";
import { getSession } from "@/server/session";

export const dynamic = "force-dynamic";

/**
 * Everything the signed-in person can take with them: every commons they own or administer (a folder each) and the
 * account's own data, in one zip written while it downloads. Also during the 30 days before an account is deleted.
 * One archive every 10 minutes; each commons' journal records the export.
 */
export async function GET() {
  const s = await getSession();
  const { t, locale } = await getT();
  if (!s) return Response.json({ error: { code: "unauthorized", message: t("Autentifică-te.") } }, { status: 401 });
  if (!(await claimAccountExport(s.user.id))) {
    const n = Math.max(1, await accountExportWait(s.user.id));
    return new Response(t("Ați descărcat o arhivă acum câteva minute. O puteți descărca din nou peste {n} minute.", { n }), {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": String(n * 60), "Cache-Control": "no-store" },
    });
  }
  const commons = await accountExportCommons(s.user.id);
  for (const c of commons) await audit(db, c.orgId, s.user.id, "export", "organization", c.orgId, { scope: "account" });
  const name = accountZipName();
  return new Response(Readable.toWeb(accountZip(s.user, t, locale, commons)) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${name}.zip"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
