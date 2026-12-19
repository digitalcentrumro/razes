import "server-only";
import { runLocalBackupJob } from "../backup/local";
import { runAccountDeletionJob, runDeletionJob } from "./deletion";
import { runOffsiteBackupJob } from "./offsite-backup";

const g = globalThis as unknown as { __razesJobs?: ReturnType<typeof setInterval> };
const EVERY = 6 * 60 * 60 * 1000;

/** Runs every job once; one failing job never stops the others. */
export async function runJobs(now = new Date()) {
  for (const [name, job] of [
    ["deletion", runDeletionJob],
    ["account-deletion", runAccountDeletionJob],
    ["local-backup", runLocalBackupJob],
    ["offsite-backup", runOffsiteBackupJob],
  ] as const) {
    try {
      await job(now);
    } catch (e) {
      console.error(`[jobs] ${name} failed`, e);
    }
  }
}

/** In-process scheduler (one process per installation): first run 2 minutes after start, then every 6 hours. */
export function scheduleJobs() {
  if (g.__razesJobs || process.env.NEXT_PHASE === "phase-production-build" || process.env.JOBS === "off") return;
  setTimeout(() => void runJobs(), 2 * 60 * 1000).unref?.();
  g.__razesJobs = setInterval(() => void runJobs(), EVERY);
  g.__razesJobs.unref?.();
}
