import { Readable } from "node:stream";
import { getT } from "@/i18n/server";
import { db } from "@/server/db";
import { buildFullExport } from "@/server/export/full-export";
import { exportZip } from "@/server/export/zip";
import { audit } from "@/server/repo";
import { orgContext } from "@/server/session";

export const dynamic = "force-dynamic";

/**
 * GDPR portability and the commons' own archive: one zip with the read-me, the Excel workbook, the scanned documents
 * in folders and a JSON file for programs, written while it downloads. Owners/admins only; every export is audited.
 */
export async function GET() {
  const ctx = await orgContext();
  const { t, locale } = await getT();
  if (!ctx) return Response.json({ error: { code: "unauthorized", message: t("Autentifică-te.") } }, { status: 401 });
  if (!["owner", "admin"].includes(ctx.role))
    return Response.json({ error: { code: "forbidden", message: t("Doar administratorii pot exporta datele.") } }, { status: 403 });
  const ex = await buildFullExport(ctx.orgId, t, locale, ctx.user.name || ctx.user.email);
  await audit(db, ctx.orgId, ctx.user.id, "export", "organization", ctx.orgId);
  return new Response(Readable.toWeb(exportZip(ctx.orgId, ex, t)) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${ex.name}.zip"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
