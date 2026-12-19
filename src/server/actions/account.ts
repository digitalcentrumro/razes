"use server";
import { verifyPassword } from "better-auth/crypto";
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { auth } from "../auth";
import { db, schema } from "../db";
import { cancelAccountDeletion, cancelCommonsDeletion, scheduleAccountDeletion, scheduleCommonsDeletion } from "../deletion";
import { readonlyDemo } from "../demo-mode";
import { accountExportCommons, accountExportWait } from "../export/account-export";
import { audit, DomainError, getProfile } from "../repo";
import { deletionScheduledAt, getSession, orgContext } from "../session";
import { demoRefusal, errorText, type Result, run } from "./_run";

const profileSchema = z.object({
  name: z.string().trim().min(3).max(160),
  legalName: z.string().trim().min(3).max(200),
  kind: z.enum(["composesorat", "obste", "urbarial", "pasune", "alta"]),
  cif: z.string().trim().max(30).optional().nullable(),
  county: z.string().trim().max(60).optional().nullable(),
  locality: z.string().trim().max(120).optional().nullable(),
  registryInfo: z.string().trim().max(300).optional().nullable(),
  forestOffice: z.string().trim().max(200).optional().nullable(),
  registerMode: z.enum(["shares", "egalitarian"]).default("shares"),
  shareUnit: z.string().trim().min(1).max(40),
  shareDecimals: z.coerce.number().int().min(0).max(4),
  votingMode: z.enum(["equal", "weighted"]),
  quorumBasis: z.enum(["members", "shares"]),
  quorumPct: z.coerce.number().int().min(1).max(100),
  secondCallQuorumPct: z.coerce.number().int().min(0).max(100),
});

/** An egalitarian commons votes one member – one vote, counts quorum on people and holds one "drept" per member. */
function egalitarianDefaults<T extends z.output<typeof profileSchema>>(v: T): T {
  if (v.registerMode !== "egalitarian") return v;
  return { ...v, votingMode: "equal", quorumBasis: "members", shareDecimals: 0, shareUnit: v.shareUnit || "drepturi" };
}

export async function createObsteAction(input: z.input<typeof profileSchema>): Promise<Result<{ id: string }>> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const s = await getSession();
  if (!s) return { ok: false, error: t("Autentifică-te întâi.") };
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t("Completează câmpurile obligatorii.") };
  const v = egalitarianDefaults(parsed.data);
  const slug = `${v.name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)}-${crypto.randomUUID().slice(0, 6)}`;
  const h = await headers();
  const org = await auth.api.createOrganization({ body: { name: v.name, slug }, headers: h });
  if (!org) return { ok: false, error: t("Nu am putut crea obștea.") };
  await db.insert(schema.commonsProfile).values({
    organizationId: org.id,
    kind: v.kind,
    legalName: v.legalName,
    cif: v.cif || null,
    county: v.county || null,
    locality: v.locality || null,
    registryInfo: v.registryInfo || null,
    forestOffice: v.forestOffice || null,
    registerMode: v.registerMode,
    shareUnit: v.shareUnit,
    shareDecimals: v.shareDecimals,
    votingMode: v.votingMode,
    quorumBasis: v.quorumBasis,
    quorumPct: v.quorumPct,
    secondCallQuorumPct: v.secondCallQuorumPct,
    onboarding: { profile: true },
  });
  await auth.api.setActiveOrganization({ body: { organizationId: org.id }, headers: h });
  await audit(db, org.id, s.user.id, "create", "organization", org.id);
  return { ok: true, data: { id: org.id } };
}

export async function updateProfileAction(input: z.input<typeof profileSchema>) {
  return run(
    async (ctx) => {
      const v = egalitarianDefaults(profileSchema.parse(input));
      const current = await getProfile(ctx.orgId);
      if (current && current.registerMode !== v.registerMode) {
        const [n] = await db
          .select({ n: count() })
          .from(schema.commoner)
          .where(and(eq(schema.commoner.organizationId, ctx.orgId), isNull(schema.commoner.deletedAt)));
        if ((n?.n ?? 0) > 0) throw new DomainError("Felul registrului (pe cote sau egalitar) se poate schimba doar cât timp registrul e gol.");
      }
      const { name, ...rest } = v;
      await db.update(schema.organization).set({ name }).where(eq(schema.organization.id, ctx.orgId));
      await db
        .update(schema.commonsProfile)
        .set({
          ...rest,
          cif: rest.cif || null,
          county: rest.county || null,
          locality: rest.locality || null,
          registryInfo: rest.registryInfo || null,
          forestOffice: rest.forestOffice || null,
        })
        .where(eq(schema.commonsProfile.organizationId, ctx.orgId));
      await audit(db, ctx.orgId, ctx.user.id, "update", "profile", ctx.orgId);
      return null;
    },
    { adminOnly: true },
  );
}

export async function switchOrgAction(organizationId: string): Promise<Result> {
  const { t } = await getT();
  const s = await getSession();
  if (!s) return { ok: false, error: t("Autentifică-te întâi.") };
  try {
    await auth.api.setActiveOrganization({ body: { organizationId: z.string().parse(organizationId) }, headers: await headers() });
  } catch {
    return { ok: false, error: t("Nu ai acces la această obște.") };
  }
  return { ok: true, data: null };
}

/**
 * Invite a colleague to the open commons, or to several of the commons the inviter manages (owner/admin) at once.
 * Nothing is emailed: the inviter gets one link to send however they like; the invitation page lists every commons and
 * accepts them together. Commons where the person is already a member or already invited are skipped and reported back.
 */
export async function inviteAction(input: { email: string; role: "admin" | "member"; orgIds?: string[]; jobTitle?: string }) {
  return run(
    async (ctx) => {
      const email = z.string().trim().email().parse(input.email);
      const role = z.enum(["admin", "member"]).parse(input.role);
      const jobTitle = jobTitleSchema.parse(input.jobTitle ?? "");
      const ids = [...new Set(z.array(z.string().min(1)).max(100).optional().parse(input.orgIds) ?? [ctx.orgId])];
      if (!ids.length) throw new DomainError("Alegeți cel puțin o obște.");
      const mine = await db
        .select({ orgId: schema.member.organizationId, role: schema.member.role, name: schema.organization.name, isDemo: schema.commonsProfile.isDemo })
        .from(schema.member)
        .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
        .leftJoin(schema.commonsProfile, eq(schema.commonsProfile.organizationId, schema.member.organizationId))
        .where(and(eq(schema.member.userId, ctx.user.id), inArray(schema.member.organizationId, ids)));
      const byId = new Map(mine.map((m) => [m.orgId, m]));
      for (const id of ids) {
        const m = byId.get(id);
        if (!m || (m.role !== "owner" && m.role !== "admin") || m.isDemo) throw new DomainError("Puteți invita doar în obștile pe care le administrați.");
      }
      const h = await headers();
      const invited: string[] = [];
      const skipped: string[] = [];
      let invitationId: string | null = null;
      for (const id of ids) {
        const name = byId.get(id)?.name ?? "";
        try {
          const inv = await auth.api.createInvitation({ body: { email, role, organizationId: id }, headers: h });
          if (jobTitle && inv?.id) await db.update(schema.invitation).set({ jobTitle }).where(eq(schema.invitation.id, inv.id));
          invitationId ??= inv?.id ?? null;
          invited.push(name);
          await audit(db, id, ctx.user.id, "invite", "invitation", null, { email, role });
        } catch (e) {
          console.warn("[invite] skipped", e instanceof Error ? e.message : e);
          skipped.push(name);
        }
      }
      if (!invited.length) throw new DomainError("{email} este deja în echipă sau a fost deja invitat în obștile alese.", { email });
      return { invited, skipped, invitationId };
    },
    { adminOnly: true, noDemo: true },
  );
}

const jobTitleSchema = z
  .string()
  .trim()
  .max(80)
  .transform((x) => x || null);

/**
 * What someone is in the open commons (Președinte, Cenzor, Contabil…), in free text. It only describes the person; access
 * stays the role. Admins set anyone's; everyone can set their own.
 */
export async function setJobTitleAction(input: { memberId: string; jobTitle: string }): Promise<Result> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const ctx = await orgContext();
  if (!ctx) return { ok: false, error: t("Sesiunea a expirat. Autentifică-te din nou.") };
  const parsed = jobTitleSchema.safeParse(input.jobTitle);
  if (!parsed.success) return { ok: false, error: t("Funcția poate avea cel mult 80 de caractere.") };
  const [m] = await db
    .select({ id: schema.member.id, userId: schema.member.userId })
    .from(schema.member)
    .where(and(eq(schema.member.id, z.string().min(1).parse(input.memberId)), eq(schema.member.organizationId, ctx.orgId)));
  if (!m) return { ok: false, error: t("Persoana nu mai face parte din echipă.") };
  if (m.userId !== ctx.user.id && ctx.role !== "owner" && ctx.role !== "admin")
    return { ok: false, error: t("Doar administratorii obștii pot face această modificare.") };
  await db.update(schema.member).set({ jobTitle: parsed.data }).where(eq(schema.member.id, m.id));
  await audit(db, ctx.orgId, ctx.user.id, "job_title", "member", m.id, { jobTitle: parsed.data });
  return { ok: true, data: null };
}

/**
 * Team management (Settings → Echipă). The raw Better Auth organization endpoints are closed (auth.ts disabledPaths),
 * so these are the only way to change the team: the owner is never removed or demoted, nobody removes themselves here,
 * and only the owner can remove or change an administrator.
 */
async function teamTarget(orgId: string, memberId: string) {
  const [m] = await db
    .select({ id: schema.member.id, role: schema.member.role, userId: schema.member.userId, email: schema.user.email })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
    .where(and(eq(schema.member.organizationId, orgId), eq(schema.member.id, z.string().min(1).max(100).parse(memberId))));
  if (!m) throw new DomainError("Persoana nu mai face parte din echipă.");
  return m;
}

export async function removeTeamMemberAction(memberId: string) {
  return run(async (ctx) => {
    const m = await teamTarget(ctx.orgId, memberId);
    if (m.role === "owner") throw new DomainError("Proprietarul obștii nu poate fi scos din echipă.");
    if (m.userId === ctx.user.id) throw new DomainError("Nu vă puteți scoate singur din echipă.");
    if (m.role === "admin" && ctx.role !== "owner") throw new DomainError("Doar proprietarul obștii poate scoate un administrator.");
    await db.delete(schema.member).where(and(eq(schema.member.organizationId, ctx.orgId), eq(schema.member.id, m.id)));
    await audit(db, ctx.orgId, ctx.user.id, "team_remove", "member", m.id, { email: m.email, role: m.role });
    return null;
  });
}

export async function setTeamRoleAction(memberId: string, role: "admin" | "member") {
  return run(async (ctx) => {
    const next = z.enum(["admin", "member"]).parse(role);
    if (ctx.role !== "owner") throw new DomainError("Doar proprietarul obștii poate schimba rolurile.");
    const m = await teamTarget(ctx.orgId, memberId);
    if (m.role === "owner") throw new DomainError("Rolul proprietarului nu se schimbă.");
    if (m.role === next) return null;
    await db
      .update(schema.member)
      .set({ role: next })
      .where(and(eq(schema.member.organizationId, ctx.orgId), eq(schema.member.id, m.id)));
    await audit(db, ctx.orgId, ctx.user.id, "team_role", "member", m.id, { email: m.email, from: m.role, to: next });
    return null;
  });
}

export async function cancelInvitationAction(invitationId: string) {
  return run(async (ctx) => {
    const id = z.string().min(1).max(100).parse(invitationId);
    const [inv] = await db
      .update(schema.invitation)
      .set({ status: "canceled" })
      .where(and(eq(schema.invitation.organizationId, ctx.orgId), eq(schema.invitation.id, id), eq(schema.invitation.status, "pending")))
      .returning({ email: schema.invitation.email });
    if (!inv) throw new DomainError("Invitația nu mai este în așteptare.");
    await audit(db, ctx.orgId, ctx.user.id, "invite_cancel", "invitation", id, { email: inv.email });
    return null;
  });
}

/** Re-authentication for destructive actions: a stolen session alone must not be enough. */
async function passwordMatches(userId: string, password: string) {
  const [acc] = await db
    .select({ password: schema.account.password })
    .from(schema.account)
    .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, "credential")));
  return !!acc?.password && (await verifyPassword({ hash: acc.password, password }));
}

/**
 * Owner deletes the commons: nothing is erased now. It disappears for the whole team and is purged after 30 days
 * (src/server/jobs/deletion.ts) unless the owner cancels. Demo sandboxes expire on their own and are refused here.
 */
export async function scheduleCommonsDeletionAction(input: { name: string; password: string }): Promise<Result<{ date: string }>> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const ctx = await orgContext();
  if (!ctx) return { ok: false, error: t("Autentifică-te întâi.") };
  if (ctx.role !== "owner") return { ok: false, error: t("Doar proprietarul obștii o poate șterge.") };
  const profile = await getProfile(ctx.orgId);
  if (!profile || profile.isDemo) return { ok: false, error: t("Obștea demo se șterge singură după 24 de ore.") };
  const [org] = await db.select({ name: schema.organization.name }).from(schema.organization).where(eq(schema.organization.id, ctx.orgId));
  if (!org || input.name.trim() !== org.name.trim()) return { ok: false, error: t("Scrie exact numele obștii pentru confirmare.") };
  if (!(await passwordMatches(ctx.user.id, input.password))) return { ok: false, error: t("Parola nu este corectă.") };
  try {
    const when = await scheduleCommonsDeletion(ctx.orgId, { userId: ctx.user.id, name: ctx.user.name });
    return { ok: true, data: { date: when.toISOString() } };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: await errorText(e) };
    throw e;
  }
}

/** Owner changes their mind within the 30 days: everything comes back exactly as it was. */
export async function cancelCommonsDeletionAction(): Promise<Result> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const s = await getSession();
  const orgId = s?.session.activeOrganizationId;
  if (!s || !orgId) return { ok: false, error: t("Autentifică-te întâi.") };
  const [m] = await db
    .select({ role: schema.member.role })
    .from(schema.member)
    .where(and(eq(schema.member.organizationId, orgId), eq(schema.member.userId, s.user.id)));
  if (m?.role !== "owner") return { ok: false, error: t("Doar proprietarul obștii poate anula ștergerea.") };
  if (!(await deletionScheduledAt(orgId))) return { ok: true, data: null };
  await cancelCommonsDeletion(orgId, s.user.id);
  return { ok: true, data: null };
}

export async function deleteAccountAction(input: { email: string; password: string }): Promise<Result> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const s = await getSession();
  if (!s) return { ok: false, error: t("Autentifică-te întâi.") };
  if (input.email.trim().toLowerCase() !== s.user.email.toLowerCase()) return { ok: false, error: t("Scrie exact adresa ta de email pentru confirmare.") };
  // Re-authenticate: a stolen session alone must not be able to erase data.
  if (!(await passwordMatches(s.user.id, input.password))) return { ok: false, error: t("Parola nu este corectă.") };
  try {
    // The account waits 30 days (like a commons), so a mistaken or stolen-session deletion can still be undone by
    // signing in again. After that the deletion job purges it (src/server/jobs/deletion.ts).
    await scheduleAccountDeletion(s.user.id, { userId: s.user.id, name: s.user.name });
    return { ok: true, data: null };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: await errorText(e) };
    throw e;
  }
}

/** Signing in during the 30 days: the account and the commons scheduled with it come back as they were. */
export async function cancelAccountDeletionAction(): Promise<Result> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const s = await getSession();
  if (!s) return { ok: false, error: t("Autentifică-te întâi.") };
  await cancelAccountDeletion(s.user.id);
  return { ok: true, data: null };
}

/**
 * Before the archive of all the person's commons starts downloading: how many commons it holds, or how long until the
 * next one may start (one every 10 minutes). Works during the 30 days before an account is deleted, too.
 */
export async function accountArchiveCheckAction(): Promise<Result<{ commons: number }>> {
  const { t } = await getT();
  const s = await getSession();
  if (!s) return { ok: false, error: t("Autentifică-te întâi.") };
  const wait = await accountExportWait(s.user.id);
  if (wait > 0) return { ok: false, error: t("Ați descărcat o arhivă acum câteva minute. O puteți descărca din nou peste {n} minute.", { n: wait }) };
  return { ok: true, data: { commons: (await accountExportCommons(s.user.id)).length } };
}
