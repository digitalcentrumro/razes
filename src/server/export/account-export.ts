import "server-only";
import { and, asc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import type { Locale } from "@/i18n/config";
import type { T } from "@/i18n/translate";
import { db, schema } from "../db";
import { buildFullExport, isoLocal, safeName } from "./full-export";
import { appendExport, zipWriter } from "./zip";

/** One archive of all the person's commons every 10 minutes at most: each one reads every document of every commons. */
export const ACCOUNT_EXPORT_EVERY_MIN = 10;
const EVERY_MS = ACCOUNT_EXPORT_EVERY_MIN * 60_000;

/**
 * The commons the person may export: those they own or administer. A commons waiting to be deleted is included only
 * for its owner (for the rest of the team it is already gone), so an owner whose account is being deleted still gets
 * the commons that go with it.
 */
export async function accountExportCommons(userId: string) {
  const rows = await db
    .select({
      orgId: schema.member.organizationId,
      role: schema.member.role,
      name: schema.organization.name,
      deletion: schema.commonsProfile.deletionScheduledAt,
    })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
    .leftJoin(schema.commonsProfile, eq(schema.commonsProfile.organizationId, schema.member.organizationId))
    .where(and(eq(schema.member.userId, userId), inArray(schema.member.role, ["owner", "admin"])))
    .orderBy(asc(schema.member.createdAt));
  return rows.filter((r) => !r.deletion || r.role === "owner");
}

/** Minutes left before the next archive may start (0: it may start now). */
export async function accountExportWait(userId: string, now = new Date()) {
  const [u] = await db.select({ at: schema.user.accountExportAt }).from(schema.user).where(eq(schema.user.id, userId));
  if (!u?.at) return 0;
  const left = u.at.getTime() + EVERY_MS - now.getTime();
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}

/** Takes the slot for an archive now; false when one started less than 10 minutes ago (atomic: two clicks get one). */
export async function claimAccountExport(userId: string, now = new Date()) {
  const [done] = await db
    .update(schema.user)
    .set({ accountExportAt: now })
    .where(and(eq(schema.user.id, userId), or(isNull(schema.user.accountExportAt), lt(schema.user.accountExportAt, new Date(now.getTime() - EVERY_MS)))))
    .returning({ id: schema.user.id });
  return !!done;
}

/** The account's own data, for contul-meu.json: who the person is and the commons they belong to. */
async function accountData(userId: string, _commons: { orgId: string }[]) {
  const [u] = await db.select().from(schema.user).where(eq(schema.user.id, userId));
  const memberships = await db
    .select({ name: schema.organization.name, role: schema.member.role, jobTitle: schema.member.jobTitle, since: schema.member.createdAt })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
    .where(eq(schema.member.userId, userId))
    .orderBy(asc(schema.member.createdAt));
  return {
    account: {
      name: u?.name ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      twoFactor: !!u?.twoFactorEnabled,
      createdAt: isoLocal(u?.createdAt),
      deletionScheduledAt: isoLocal(u?.deletionScheduledAt),
    },
    commons: memberships.map((m) => ({ name: m.name, role: m.role, jobTitle: m.jobTitle, since: isoLocal(m.since) })),
  };
}

/**
 * One zip with every commons the person owns or administers, each in its own folder (the same contents as the
 * commons' own export: Excel, JSON, documents, read-me), plus the account's own data and a read-me at the top.
 * Written while it downloads, one commons and one document at a time.
 */
export function accountZip(user: { id: string; name: string; email: string }, t: T, locale: Locale, commons: { orgId: string; name: string }[]) {
  const { zip, add } = zipWriter();
  const fill = async () => {
    try {
      const used = new Set<string>();
      const folders: { name: string; folder: string; missing: number }[] = [];
      for (const c of commons) {
        const base = safeName(c.name, 80);
        let folder = base;
        for (let i = 2; used.has(folder.toLowerCase()); i++) folder = `${base} (${i})`;
        used.add(folder.toLowerCase());
        const ex = await buildFullExport(c.orgId, t, locale, user.name || user.email);
        const missing = await appendExport(add, c.orgId, ex, t, `${folder}/`);
        folders.push({ name: c.name, folder, missing: missing.length });
      }
      await add(JSON.stringify(await accountData(user.id, commons), null, 2), `${t("contul-meu")}.json`);
      const when = new Intl.DateTimeFormat(locale === "hu" ? "hu-HU" : "ro-RO", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Bucharest" }).format(
        new Date(),
      );
      await add(
        [
          t("ARHIVA CONTULUI · Răzeș"),
          "",
          t("Contul {email}, exportat la {when}.", { email: user.email, when }),
          "",
          commons.length
            ? t("Câte un folder pentru fiecare obște pe care o administrați ({n}), cu toate datele ei:", { n: commons.length })
            : t("Nu administrați nicio obște; arhiva are doar datele contului."),
          ...folders.map(
            (f) =>
              `• ${f.folder}/${f.missing ? `  (${t("{n} documente nu s-au putut include; vezi {file} din folder", { n: f.missing, file: `${t("CITITI-MA")}.txt` })})` : ""}`,
          ),
          "",
          `• ${t("contul-meu")}.json`,
          `  ${t("Datele contului: numele, emailul, obștile și funcția în fiecare.")}`,
          "",
          t("Păstrați arhiva în siguranță: conține date personale ale membrilor obștilor."),
          "",
          "razes.ro",
        ].join("\r\n"),
        `${t("CITITI-MA")}.txt`,
      );
      await zip.finalize();
    } catch (e) {
      console.error("[export] account archive failed", e instanceof Error ? e.message : e);
      zip.abort();
    }
  };
  void fill();
  return zip;
}

export const accountZipName = (now = new Date()) => `razes-arhiva-cont-${now.toISOString().slice(0, 10)}`;
