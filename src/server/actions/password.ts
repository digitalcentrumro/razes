"use server";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { temporaryPassword } from "@/lib/temp-password";
import { auth } from "../auth";
import { db, schema } from "../db";
import { readonlyDemo } from "../demo-mode";
import { audit, DomainError } from "../repo";
import { getSession } from "../session";
import { demoRefusal, type Result, run } from "./_run";

/**
 * Răzeș sends no email, so a forgotten password is replaced by a person: the commons' owner (anyone) or an
 * administrator (read-only colleagues) gives a temporary password, shown once, and the colleague chooses their own at
 * the next sign-in. Only for someone whose every commons this person also runs: an administrator of one commons can
 * never take over an account that holds another commons they do not manage.
 */
export async function temporaryPasswordAction(memberId: string): Promise<Result<{ password: string; name: string }>> {
  return run(
    async (ctx) => {
      const [m] = await db
        .select({ role: schema.member.role, userId: schema.member.userId, name: schema.user.name, email: schema.user.email })
        .from(schema.member)
        .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
        .where(and(eq(schema.member.organizationId, ctx.orgId), eq(schema.member.id, z.string().min(1).max(100).parse(memberId))));
      if (!m) throw new DomainError("Persoana nu mai face parte din echipă.");
      if (m.userId === ctx.user.id) throw new DomainError("Parola proprie se schimbă din Contul meu.");
      if (m.role === "owner") throw new DomainError("Parola proprietarului o poate reseta doar persoana care a instalat Răzeș, de pe server.");
      if (m.role === "admin" && ctx.role !== "owner") throw new DomainError("Doar proprietarul obștii poate da o parolă temporară unui administrator.");
      // Every other commons of that person must be one this person runs, with at least the same rights.
      const theirs = await db
        .select({ orgId: schema.member.organizationId, role: schema.member.role })
        .from(schema.member)
        .where(eq(schema.member.userId, m.userId));
      const mine = new Map(
        (
          await db.select({ orgId: schema.member.organizationId, role: schema.member.role }).from(schema.member).where(eq(schema.member.userId, ctx.user.id))
        ).map((r) => [r.orgId, r.role]),
      );
      const covered = theirs.every((r) => {
        const my = mine.get(r.orgId);
        if (my === "owner") return r.role !== "owner";
        return my === "admin" && r.role === "member";
      });
      if (!covered)
        throw new DomainError(
          "{name} face parte și din alte obști pe care nu le administrați. Parola o poate reseta persoana care a instalat Răzeș, de pe server.",
          { name: m.name },
        );
      const password = temporaryPassword();
      const hash = await hashPassword(password);
      await db.transaction(async (tx) => {
        const updated = await tx
          .update(schema.account)
          .set({ password: hash, updatedAt: new Date() })
          .where(and(eq(schema.account.userId, m.userId), eq(schema.account.providerId, "credential")))
          .returning({ id: schema.account.id });
        if (!updated.length)
          await tx.insert(schema.account).values({ id: crypto.randomUUID(), accountId: m.userId, providerId: "credential", userId: m.userId, password: hash });
        await tx.update(schema.user).set({ passwordTemporary: true }).where(eq(schema.user.id, m.userId));
        // Whoever was signed in as that person (a lost phone, a shared computer) is signed out.
        await tx.delete(schema.session).where(eq(schema.session.userId, m.userId));
      });
      await audit(db, ctx.orgId, ctx.user.id, "temp_password", "member", memberId, { email: m.email });
      return { password, name: m.name };
    },
    { adminOnly: true, noDemo: true },
  );
}

/** /app/parola-noua: the person replaces the temporary password with their own; other sessions are signed out. */
export async function chooseNewPasswordAction(input: { current: string; next: string }): Promise<Result> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const s = await getSession();
  if (!s) return { ok: false, error: t("Sesiunea a expirat. Autentifică-te din nou.") };
  if (input.next.length < 10) return { ok: false, error: t("Parola trebuie să aibă cel puțin 10 caractere.") };
  if (input.next === input.current) return { ok: false, error: t("Alegeți o parolă diferită de cea temporară.") };
  try {
    await auth.api.changePassword({ body: { currentPassword: input.current, newPassword: input.next, revokeOtherSessions: true }, headers: await headers() });
  } catch (e) {
    const code = (e as { body?: { code?: string } })?.body?.code;
    return {
      ok: false,
      error:
        code === "PASSWORD_COMPROMISED"
          ? t("Această parolă a apărut în scurgeri de date publice. Alegeți alta.")
          : code === "INVALID_PASSWORD"
            ? t("Parola temporară nu este corectă.")
            : t("Nu am putut schimba parola. Încercați din nou."),
    };
  }
  await db.update(schema.user).set({ passwordTemporary: false }).where(eq(schema.user.id, s.user.id));
  return { ok: true, data: null };
}
