import "server-only";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { db, schema } from "../db";
import { readonlyDemo } from "../demo-mode";
import { DomainError } from "../repo";
import { getSession, orgContext } from "../session";

export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };
export type Ctx = NonNullable<Awaited<ReturnType<typeof orgContext>>>;

export const canWrite = (role: string) => role === "owner" || role === "admin";

/**
 * Every mutating server action goes through run():
 * session → active org membership → role (read-only members are refused) → optional demo guard → zod/DomainError mapping.
 */
/** The public demo changes nothing: every action that would write says so. */
export function demoRefusal(t: (k: string) => string): { ok: false; error: string } {
  return { ok: false, error: t("Demo-ul este doar de citit. Instalați Răzeș ca să lucrați cu obștea dumneavoastră.") };
}

/** Translate a DomainError (Romanian key + vars) into the request's language. */
export async function errorText(e: { message: string; vars?: Record<string, string | number> }) {
  const { t } = await getT();
  const vars = e.vars ? Object.fromEntries(Object.entries(e.vars).map(([k, v]) => [k, typeof v === "string" ? t(v) : v])) : undefined;
  return t(e.message, vars);
}

export async function run<T>(fn: (ctx: Ctx) => Promise<T>, opts: { adminOnly?: boolean; noDemo?: boolean } = {}): Promise<Result<T>> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const ctx = await orgContext();
  if (!ctx)
    return {
      ok: false,
      error: (await getSession())
        ? t("Această obște nu mai este disponibilă (este programată pentru ștergere sau nu mai faci parte din ea).")
        : t("Sesiunea a expirat. Autentifică-te din nou."),
    };
  if (!canWrite(ctx.role)) return { ok: false, error: t("Ai acces doar pentru citire în această obște. Cere unui administrator să facă modificarea.") };
  if (opts.adminOnly && !canWrite(ctx.role)) return { ok: false, error: t("Doar administratorii obștii pot face această modificare.") };
  if (opts.noDemo) {
    const [p] = await db
      .select({ isDemo: schema.commonsProfile.isDemo })
      .from(schema.commonsProfile)
      .where(eq(schema.commonsProfile.organizationId, ctx.orgId));
    if (p?.isDemo) return { ok: false, error: t("În demo nu se pot trimite invitații sau face plăți. Creează-ți un cont gratuit pentru asta.") };
  }
  try {
    const data = await fn(ctx);
    revalidatePath("/app", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: await errorText(e) };
    if (e && typeof e === "object" && "issues" in e) return { ok: false, error: t("Date invalide. Verifică câmpurile marcate.") };
    console.error("[action]", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: t("A apărut o eroare neașteptată. Încearcă din nou.") };
  }
}
