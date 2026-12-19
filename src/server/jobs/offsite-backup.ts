import "server-only";
import { eq } from "drizzle-orm";
import { encryptBackup, keysToPrune, listKeys, signS3 } from "../backup/crypto";
import { dump } from "../backup/dump";
import { db, dbHolder, schema } from "../db";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const STATE_KEY = "offsite_backup_last";
const PREFIX = "razes/backup-";

/** Configured only when every variable is present (and never on the embedded dev database). */
function config() {
  const e = process.env;
  if (!e.BACKUP_S3_ENDPOINT || !e.BACKUP_S3_BUCKET || !e.BACKUP_S3_ACCESS_KEY_ID || !e.BACKUP_S3_SECRET_ACCESS_KEY || !e.BACKUP_ENCRYPTION_KEY) return null;
  if (dbHolder.kind !== "postgres") return null;
  return {
    endpoint: e.BACKUP_S3_ENDPOINT.replace(/\/+$/, ""),
    bucket: e.BACKUP_S3_BUCKET,
    accessKeyId: e.BACKUP_S3_ACCESS_KEY_ID,
    secretAccessKey: e.BACKUP_S3_SECRET_ACCESS_KEY,
    passphrase: e.BACKUP_ENCRYPTION_KEY,
    region: e.BACKUP_S3_REGION || "auto",
  };
}

type Cfg = NonNullable<ReturnType<typeof config>>;

async function s3(cfg: Cfg, method: "GET" | "PUT" | "DELETE", key: string, opts: { query?: Record<string, string>; body?: Buffer } = {}) {
  const url = new URL(`${cfg.endpoint}/${cfg.bucket}/${key}`);
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);
  const headers = signS3({ method, url, body: opts.body, accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region });
  const res = await fetch(url, { method, headers, body: opts.body ? new Uint8Array(opts.body) : undefined, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`[offsite-backup] ${method} ${key || "(list)"} failed: HTTP ${res.status}`);
  return res;
}

/**
 * Weekly encrypted logical backup to S3-compatible storage outside Railway (Cloudflare R2), keeping the newest 8.
 * Complements Railway's own volume backups: a copy we can restore even if the hosting account is unavailable.
 */
export async function runOffsiteBackupJob(now: Date) {
  const cfg = config();
  if (!cfg) return;
  const [last] = await db.select().from(schema.systemState).where(eq(schema.systemState.key, STATE_KEY)).limit(1);
  if (last && now.getTime() - new Date(last.value).getTime() < WEEK) return;
  const started = Date.now();
  const file = encryptBackup(await dump(), cfg.passphrase);
  const key = `${PREFIX}${now.toISOString().slice(0, 19).replace(/[:T]/g, "-")}.rzb`;
  await s3(cfg, "PUT", key, { body: file });
  const listing = await (await s3(cfg, "GET", "", { query: { "list-type": "2", prefix: PREFIX } })).text();
  for (const old of keysToPrune(
    listKeys(listing).filter((k) => k.startsWith(PREFIX)),
    8,
  ))
    await s3(cfg, "DELETE", old);
  await db
    .insert(schema.systemState)
    .values({ key: STATE_KEY, value: now.toISOString() })
    .onConflictDoUpdate({ target: schema.systemState.key, set: { value: now.toISOString(), updatedAt: new Date() } });
  console.info(`[offsite-backup] uploaded ${key} (${Math.round(file.length / 1024)} KB) in ${Date.now() - started} ms`);
}
