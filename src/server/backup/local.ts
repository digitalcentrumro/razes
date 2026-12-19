import "server-only";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir, readState, setState } from "../instance";
import { dump } from "./dump";

/**
 * Daily copy of the whole database into a folder (RAZES_BACKUP_DIR; the Windows installer points it at
 * Documente\Răzeș\Backup, otherwise <data>/backups). Keeps the newest 14 (RAZES_BACKUP_KEEP). RAZES_BACKUP=off turns
 * it off (e.g. Docker with its own volume backups). Restore: pnpm restore-backup <file> (docs/backup-si-restaurare.md).
 */
export const backupDir = () => path.resolve(process.env.RAZES_BACKUP_DIR || path.join(dataDir, "backups"));
const DAY = 24 * 60 * 60 * 1000;
const PREFIX = "razes-backup-";
const STATE = "local_backup_last";

export const localBackupOn = () => process.env.RAZES_BACKUP !== "off";

/** Writes one backup now and drops the oldest beyond the ones kept. Returns the file written. */
export async function backupNow(now = new Date()) {
  const dir = backupDir();
  await mkdir(dir, { recursive: true });
  const stamp = now.toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const file = path.join(dir, `${PREFIX}${stamp}.jsonl.gz`);
  await writeFile(file, await dump());
  const keep = Math.max(1, Number(process.env.RAZES_BACKUP_KEEP) || 14);
  const all = (await readdir(dir)).filter((f) => f.startsWith(PREFIX) && f.endsWith(".jsonl.gz")).sort();
  for (const old of all.slice(0, Math.max(0, all.length - keep))) await rm(path.join(dir, old), { force: true });
  await setState(STATE, now.toISOString());
  return file;
}

/** Runs from the job scheduler (every 6 hours): one backup a day at most. */
export async function runLocalBackupJob(now: Date) {
  if (!localBackupOn()) return;
  const last = await readState(STATE);
  if (last && now.getTime() - new Date(last).getTime() < DAY - 60 * 60 * 1000) return;
  const file = await backupNow(now);
  console.info(`[backup] ${file}`);
}

/** For Contul meu → Instalare: where backups go, when the last one ran, how many there are. */
export async function backupStatus() {
  const dir = backupDir();
  const last = await readState(STATE);
  let files: { name: string; size: number }[] = [];
  try {
    const names = (await readdir(dir))
      .filter((f) => f.startsWith(PREFIX))
      .sort()
      .reverse();
    files = await Promise.all(names.map(async (name) => ({ name, size: (await stat(path.join(dir, name))).size })));
  } catch {
    files = [];
  }
  return { on: localBackupOn(), dir, last, files };
}
