import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync } from "node:crypto";

/**
 * Off-site backup file format "RZB1": magic(4) | salt(16) | iv(12) | AES-256-GCM ciphertext | tag(16).
 * The key is derived from BACKUP_ENCRYPTION_KEY with scrypt and the per-file salt, so the same passphrase never reuses a key.
 * scripts/restore-offsite.mjs implements the same layout for decryption.
 */
const MAGIC = Buffer.from("RZB1");

export function encryptBackup(plain: Buffer, passphrase: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptSync(passphrase, salt, 32);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, body, cipher.getAuthTag()]);
}

export function decryptBackup(file: Buffer, passphrase: string): Buffer {
  if (!file.subarray(0, 4).equals(MAGIC)) throw new Error("Not a Răzeș backup file (RZB1)");
  const salt = file.subarray(4, 20);
  const iv = file.subarray(20, 32);
  const tag = file.subarray(file.length - 16);
  const key = scryptSync(passphrase, salt, 32);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(file.subarray(32, file.length - 16)), decipher.final()]);
}

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data).digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * AWS Signature Version 4 for S3-compatible storage (Cloudflare R2 uses region "auto").
 * Returns the headers to send: every header passed in, plus x-amz-date, x-amz-content-sha256 and Authorization.
 */
export function signS3(opts: {
  method: string;
  url: URL;
  headers?: Record<string, string>;
  body?: Buffer | string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  date?: Date;
  payloadHash?: string;
}): Record<string, string> {
  const region = opts.region ?? "auto";
  const amzDate = (opts.date ?? new Date()).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const payloadHash = opts.payloadHash ?? sha256(opts.body ?? "");
  const headers: Record<string, string> = { ...(opts.headers ?? {}), host: opts.url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  const names = Object.keys(headers)
    .map((h) => h.toLowerCase())
    .sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const canonicalHeaders = names.map((h) => `${h}:${lower[h]}\n`).join("");
  const signedHeaders = names.join(";");
  const path = opts.url.pathname
    .split("/")
    .map((p) => enc(decodeURIComponent(p)))
    .join("/");
  const query = [...opts.url.searchParams.entries()]
    .map(([k, v]) => [enc(k), enc(v)])
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const canonical = [opts.method, path || "/", query, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${day}/${region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${opts.secretAccessKey}`, day), region), "s3"), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(toSign).digest("hex");
  delete headers.host; // fetch sets it
  return { ...headers, Authorization: `AWS4-HMAC-SHA256 Credential=${opts.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}` };
}

/** Keys from a ListObjectsV2 XML response. */
export function listKeys(xml: string): string[] {
  return [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}

/** Which backups to delete: everything but the newest `keep` (keys sort by date: razes/backup-YYYY-MM-DD…). */
export function keysToPrune(keys: string[], keep = 8): string[] {
  return [...keys].sort().reverse().slice(keep);
}
