import "server-only";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { count, eq } from "drizzle-orm";
import { db, schema } from "./db";

/**
 * Where this installation keeps what it owns: the built-in database (PGlite), the key that signs sessions, backups.
 * RAZES_DATA_DIR in the Windows installer and Docker image; ./.data when running from the source code.
 */
export const dataDir = path.resolve(process.env.RAZES_DATA_DIR || ".data");

/**
 * The key that signs sign-in sessions: BETTER_AUTH_SECRET when set (Docker, cloud), otherwise one generated on first
 * start and kept in the data folder, so whoever installs Răzeș never has to make one up. Deleting the file signs
 * everyone out; it is not needed to read the data.
 */
export function instanceSecret(): string {
  // `next build` loads this module too: nothing is written then (a Docker image must never carry a key).
  if (process.env.NEXT_PHASE === "phase-production-build") return "build-time-placeholder-never-used-to-sign-anything";
  const fromEnv = process.env.BETTER_AUTH_SECRET;
  if (fromEnv && fromEnv.length >= 32) return fromEnv;
  if (fromEnv) console.warn("[razes] BETTER_AUTH_SECRET is shorter than 32 characters; using the generated key from the data folder instead.");
  const file = path.join(dataDir, "secret.key");
  if (existsSync(file)) {
    const saved = readFileSync(file, "utf8").trim();
    if (saved.length >= 32) return saved;
  }
  mkdirSync(dataDir, { recursive: true });
  const key = randomBytes(32).toString("base64url");
  writeFileSync(file, `${key}\n`, { mode: 0o600 });
  return key;
}

/* ───────────── settings of the installation (system_state) ───────────── */

async function getState(key: string) {
  const [r] = await db.select({ value: schema.systemState.value }).from(schema.systemState).where(eq(schema.systemState.key, key)).limit(1);
  return r?.value ?? null;
}

export async function setState(key: string, value: string) {
  await db
    .insert(schema.systemState)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.systemState.key, set: { value, updatedAt: new Date() } });
}

export const readState = getState;

/** No account yet: the first visit opens the setup (/configurare), which creates the installation's administrator. */
export async function userCount() {
  const [r] = await db.select({ n: count() }).from(schema.user);
  return r?.n ?? 0;
}

/**
 * After the first account, new accounts come from invitations (a colleague invited into a commons). The installation's
 * administrator can open registration for everyone (Contul meu → Instalare), e.g. a server shared by several commons.
 */
export async function signupOpen() {
  return (await getState("signup_open")) === "true";
}

/** The installation's administrator: whoever created the first account at setup (user.role = "admin"). */
export function isInstanceAdmin(user: { role?: string | null } | null | undefined) {
  return user?.role === "admin";
}
