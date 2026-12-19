// Gives any account a temporary password, from the server (the way back in for an owner who forgot theirs; Răzeș sends
// no email). The person chooses their own password at the next sign-in; every session of that account is signed out.
//
//   pnpm reset-password ana@exemplu.ro
//
// With the built-in database (PGlite, a single computer), stop Răzeș first: only one program can open it at a time.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
function temporaryPassword() {
  const chars = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => ALPHABET[b % ALPHABET.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)].map((g) => g.join("")).join("-");
}

async function connect(url) {
  if (url.startsWith("pglite://")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = path.resolve(url.slice("pglite://".length));
    mkdirSync(path.dirname(dir), { recursive: true });
    const db = new PGlite(dir);
    return { query: async (sql, params) => (await db.query(sql, params)).rows, close: () => db.close() };
  }
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, { max: 1 });
  return { query: (q, params) => sql.unsafe(q, params), close: () => sql.end() };
}

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error("Folosire: pnpm reset-password <email>");
  process.exit(1);
}
loadEnv();
const db = await connect(
  process.env.DATABASE_URL || `pglite://${process.env.RAZES_DATA_DIR ? path.join(process.env.RAZES_DATA_DIR, "pglite") : "./.data/pglite"}`,
);
try {
  const [user] = await db.query(`select id, name from "user" where lower(email) = $1`, [email]);
  if (!user) {
    console.error(`Nu există niciun cont cu adresa ${email}.`);
    process.exitCode = 1;
  } else {
    const { hashPassword } = await import("better-auth/crypto");
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    const updated = await db.query(`update account set password = $1, updated_at = now() where user_id = $2 and provider_id = 'credential' returning id`, [
      hash,
      user.id,
    ]);
    if (!updated.length)
      await db.query(`insert into account (id, account_id, provider_id, user_id, password) values ($1, $2, 'credential', $2, $3)`, [
        crypto.randomUUID(),
        user.id,
        hash,
      ]);
    await db.query(`update "user" set password_temporary = true where id = $1`, [user.id]);
    await db.query(`delete from session where user_id = $1`, [user.id]);
    console.log(`Parola temporară pentru ${user.name} (${email}): ${password}`);
    console.log("La prima intrare în cont își alege o parolă nouă.");
  }
} finally {
  await db.close();
}
