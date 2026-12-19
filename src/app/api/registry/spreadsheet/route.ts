import { NextResponse } from "next/server";
import { getT } from "@/i18n/server";
import { canWrite, errorText } from "@/server/actions/_run";
import { DomainError } from "@/server/repo";
import { orgContext } from "@/server/session";
import { IMPORT_MAX_FILE, sheetsOf } from "@/server/spreadsheet";

/**
 * "Adaugă membri → Introduc datele din Excel": reads an uploaded .xlsx / .csv in memory and returns its sheets as text
 * grids, so the user can match the columns before importing. Nothing is stored.
 */
export async function POST(req: Request) {
  const { t } = await getT();
  const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
  const ctx = await orgContext();
  if (!ctx) return fail(t("Sesiunea a expirat. Autentifică-te din nou."), 401);
  if (!canWrite(ctx.role)) return fail(t("Ai acces doar pentru citire în această obște. Cere unui administrator să facă modificarea."), 403);
  if (Number(req.headers.get("content-length") ?? 0) > IMPORT_MAX_FILE + 64 * 1024) return fail(t("Fișierul are peste 10 MB."), 413);
  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("file");
    if (f && typeof f === "object" && "arrayBuffer" in f) file = f;
  } catch {
    return fail(t("Fișierul nu a putut fi citit. Încercați din nou."));
  }
  if (!file || file.size === 0) return fail(t("Alegeți un fișier Excel (.xlsx) sau CSV."));
  if (file.size > IMPORT_MAX_FILE) return fail(t("Fișierul are peste 10 MB."), 413);
  try {
    const sheets = await sheetsOf({ name: file.name, data: Buffer.from(await file.arrayBuffer()) });
    if (!sheets.length) return fail(t("Fișierul nu are niciun rând."));
    return NextResponse.json({ ok: true, sheets: sheets.map((s) => ({ name: s.name, grid: s.grid.slice(0, 10001) })) });
  } catch (e) {
    if (e instanceof DomainError) return fail(await errorText(e));
    console.error("[spreadsheet]", e instanceof Error ? e.message : "unknown error");
    return fail(t("Fișierul nu a putut fi citit. Salvați-l din Excel ca .xlsx și încercați din nou."));
  }
}
