"use server";
import { createHash } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { clientIp } from "@/lib/client-ip";
import { isPasswordBreached } from "@/lib/password";
import { temporaryPassword } from "@/lib/temp-password";
import { db, schema } from "../db";
import { readonlyDemo } from "../demo-mode";
import { getSession } from "../session";
import { demoRefusal, type Result } from "./_run";

/** Codes are typed by people, often from paper: compare them without dashes, spaces or capitals. */
const normalize = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");
const digest = (code: string) =>
  createHash("sha256")
    .update(`razes-recovery:${normalize(code)}`)
    .digest("hex");
const CODES = 8;

async function passwordMatches(userId: string, password: string) {
  const [acc] = await db
    .select({ password: schema.account.password })
    .from(schema.account)
    .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, "credential")));
  return !!acc?.password && (await verifyPassword({ hash: acc.password, password }));
}

/** New recovery codes (the old ones stop working), shown once. Needs the password: a session alone is not enough. */
export async function generateRecoveryCodesAction(input: { password: string }): Promise<Result<{ codes: string[] }>> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const s = await getSession();
  if (!s) return { ok: false, error: t("Sesiunea a expirat. Autentifică-te din nou.") };
  if (!(await passwordMatches(s.user.id, input.password))) return { ok: false, error: t("Parola nu este corectă.") };
  const codes = Array.from({ length: CODES }, () => temporaryPassword());
  await db.transaction(async (tx) => {
    await tx.delete(schema.recoveryCode).where(eq(schema.recoveryCode.userId, s.user.id));
    await tx.insert(schema.recoveryCode).values(codes.map((c) => ({ userId: s.user.id, codeHash: digest(c) })));
  });
  return { ok: true, data: { codes } };
}

/** A few tries per address and hour: a code is long enough that guessing needs millions. */
const g = globalThis as unknown as { __razesRecoveryTries?: Map<string, number[]> };
function allow(key: string) {
  g.__razesRecoveryTries ??= new Map();
  const now = Date.now();
  const recent = (g.__razesRecoveryTries.get(key) ?? []).filter((at) => now - at < 3600_000);
  if (recent.length >= 10) return false;
  g.__razesRecoveryTries.set(key, [...recent, now]);
  return true;
}

/** /parola-uitata: email + one recovery code + a new password. The code is spent and every session signed out. */
export async function recoverPasswordAction(input: { email: string; code: string; password: string }): Promise<Result> {
  const { t } = await getT();
  if (readonlyDemo) return demoRefusal(t);
  const ip = clientIp(await headers(), process.env.NODE_ENV === "production");
  if (!allow(ip)) return { ok: false, error: t("Prea multe încercări. Încercați din nou peste o oră.") };
  const parsed = z.object({ email: z.string().trim().email(), code: z.string().min(8).max(40), password: z.string() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: t("Completează câmpurile obligatorii.") };
  if (parsed.data.password.length < 10) return { ok: false, error: t("Parola trebuie să aibă cel puțin 10 caractere.") };
  const wrong = { ok: false as const, error: t("Adresa sau codul de recuperare nu sunt corecte.") };
  const [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, parsed.data.email.toLowerCase())).limit(1);
  if (!u) return wrong;
  const [c] = await db
    .select({ id: schema.recoveryCode.id })
    .from(schema.recoveryCode)
    .where(and(eq(schema.recoveryCode.userId, u.id), eq(schema.recoveryCode.codeHash, digest(parsed.data.code)), isNull(schema.recoveryCode.usedAt)))
    .limit(1);
  if (!c) return wrong;
  if (await isPasswordBreached(parsed.data.password)) return { ok: false, error: t("Această parolă a apărut în scurgeri de date publice. Alegeți alta.") };
  const hash = await hashPassword(parsed.data.password);
  await db.transaction(async (tx) => {
    await tx.update(schema.recoveryCode).set({ usedAt: new Date() }).where(eq(schema.recoveryCode.id, c.id));
    const updated = await tx
      .update(schema.account)
      .set({ password: hash, updatedAt: new Date() })
      .where(and(eq(schema.account.userId, u.id), eq(schema.account.providerId, "credential")))
      .returning({ id: schema.account.id });
    if (!updated.length)
      await tx.insert(schema.account).values({ id: crypto.randomUUID(), accountId: u.id, providerId: "credential", userId: u.id, password: hash });
    await tx.update(schema.user).set({ passwordTemporary: false }).where(eq(schema.user.id, u.id));
    await tx.delete(schema.session).where(eq(schema.session.userId, u.id));
  });
  return { ok: true, data: null };
}
