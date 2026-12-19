import "server-only";
import { listKeys, signS3 } from "./backup/crypto";

/**
 * Where archive files live: an S3-compatible bucket (Railway Storage Bucket in production) when DOCUMENTS_S3_* is set,
 * otherwise the database (document_file), which is what development and tests use. Each document records which one
 * holds its bytes, so changing the setting never makes older files unreadable.
 *
 * Railway buckets are private and use virtual-hosted URLs (https://<bucket>.<endpoint host>/<key>); set
 * DOCUMENTS_S3_PATH_STYLE=true for a provider that wants https://<endpoint>/<bucket>/<key> instead.
 */
type Cfg = { endpoint: URL; bucket: string; accessKeyId: string; secretAccessKey: string; region: string; pathStyle: boolean };

export function bucketConfig(env: Record<string, string | undefined> = process.env): Cfg | null {
  const e = env;
  if (!e.DOCUMENTS_S3_ENDPOINT || !e.DOCUMENTS_S3_BUCKET || !e.DOCUMENTS_S3_ACCESS_KEY_ID || !e.DOCUMENTS_S3_SECRET_ACCESS_KEY) return null;
  return {
    endpoint: new URL(e.DOCUMENTS_S3_ENDPOINT),
    bucket: e.DOCUMENTS_S3_BUCKET,
    accessKeyId: e.DOCUMENTS_S3_ACCESS_KEY_ID,
    secretAccessKey: e.DOCUMENTS_S3_SECRET_ACCESS_KEY,
    region: e.DOCUMENTS_S3_REGION || "auto",
    pathStyle: e.DOCUMENTS_S3_PATH_STYLE === "true",
  };
}

/** The object URL for a key, virtual-hosted unless path style is asked for. Each path segment is encoded. */
export function objectUrl(cfg: Cfg, key = ""): URL {
  const path = key
    .split("/")
    .map((p) => encodeURIComponent(p))
    .join("/");
  const base = cfg.endpoint.origin;
  return cfg.pathStyle ? new URL(`${base}/${cfg.bucket}/${path}`) : new URL(`${cfg.endpoint.protocol}//${cfg.bucket}.${cfg.endpoint.host}/${path}`);
}

async function s3(cfg: Cfg, method: "GET" | "PUT" | "DELETE", url: URL, body?: Buffer, headers: Record<string, string> = {}) {
  const signed = signS3({ method, url, body, headers, accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region });
  return fetch(url, { method, headers: signed, body: body ? new Uint8Array(body) : undefined, signal: AbortSignal.timeout(60_000) });
}

/** The key of a document's file: grouped per commons, so a deleted commons' files go with one prefix. */
export const documentKey = (orgId: string, documentId: string) => `documents/${orgId}/${documentId}`;

export async function putObject(key: string, data: Buffer, mime: string) {
  const cfg = bucketConfig();
  if (!cfg) throw new Error("[file-store] no bucket configured");
  const r = await s3(cfg, "PUT", objectUrl(cfg, key), data, { "content-type": mime });
  if (!r.ok) throw new Error(`[file-store] PUT ${key}: HTTP ${r.status}`);
}

export async function getObject(key: string): Promise<Buffer | null> {
  const cfg = bucketConfig();
  if (!cfg) throw new Error("[file-store] no bucket configured");
  const r = await s3(cfg, "GET", objectUrl(cfg, key));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`[file-store] GET ${key}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

export async function deleteObject(key: string) {
  const cfg = bucketConfig();
  if (!cfg) return;
  const r = await s3(cfg, "DELETE", objectUrl(cfg, key));
  if (!r.ok && r.status !== 404) throw new Error(`[file-store] DELETE ${key}: HTTP ${r.status}`);
}

/** Every key under a prefix (ListObjectsV2, followed page by page). */
export async function listObjects(prefix: string): Promise<string[]> {
  const cfg = bucketConfig();
  if (!cfg) return [];
  const keys: string[] = [];
  let token: string | null = null;
  do {
    const url = objectUrl(cfg);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("prefix", prefix);
    if (token) url.searchParams.set("continuation-token", token);
    const r = await s3(cfg, "GET", url);
    if (!r.ok) throw new Error(`[file-store] LIST ${prefix}: HTTP ${r.status}`);
    const xml = await r.text();
    keys.push(...listKeys(xml));
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? (/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1] ?? null) : null;
  } while (token);
  return keys;
}

/** All files of one commons, when the commons itself is deleted (demo expiry, deletion request). */
export async function deleteOrgFiles(orgId: string) {
  try {
    for (const key of await listObjects(`documents/${orgId}/`)) await deleteObject(key);
  } catch (e) {
    // The commons is gone from the database either way; a leftover file is unreachable and is retried on no schedule.
    console.error("[file-store] purge failed for", orgId, e instanceof Error ? e.message : e);
  }
}
