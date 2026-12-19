"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { PROJECT } from "@/lib/brand";
import { version } from "../../../package.json";
import { backupNow } from "../backup/local";
import { newerVersion } from "../installation";
import { isInstanceAdmin, setState } from "../instance";
import { getSession } from "../session";
import type { Result } from "./_run";

async function admin() {
  const s = await getSession();
  return s && isInstanceAdmin(s.user as { role?: string }) ? s : null;
}

export async function setSignupOpenAction(open: boolean): Promise<Result> {
  const { t } = await getT();
  if (!(await admin())) return { ok: false, error: t("Doar administratorul instalării poate schimba asta.") };
  await setState("signup_open", open ? "true" : "false");
  revalidatePath("/app", "layout");
  return { ok: true, data: null };
}

export async function backupNowAction(): Promise<Result<{ file: string }>> {
  const { t } = await getT();
  if (!(await admin())) return { ok: false, error: t("Doar administratorul instalării poate schimba asta.") };
  try {
    const file = await backupNow();
    revalidatePath("/app", "layout");
    return { ok: true, data: { file } };
  } catch (e) {
    console.error("[backup]", e instanceof Error ? e.message : e);
    return { ok: false, error: t("Backup-ul nu a reușit. Verificați că folderul există și se poate scrie în el.") };
  }
}

/** Asks GitHub for the latest release (the only request Răzeș makes on its own; off with RAZES_UPDATE_CHECK=off). */
export async function checkUpdateAction(): Promise<Result<{ current: string; latest: string | null; newer: boolean; url: string }>> {
  const { t } = await getT();
  if (!(await admin())) return { ok: false, error: t("Doar administratorul instalării poate schimba asta.") };
  if (process.env.RAZES_UPDATE_CHECK === "off") return { ok: false, error: t("Verificarea versiunilor noi este oprită pe această instalare.") };
  try {
    const api = PROJECT.repo.replace("https://github.com/", "https://api.github.com/repos/");
    const res = await fetch(`${api}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (res.status === 404) return { ok: true, data: { current: version, latest: null, newer: false, url: `${PROJECT.repo}/releases` } };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const r = (await res.json()) as { tag_name?: string; html_url?: string };
    const latest = r.tag_name ?? null;
    return { ok: true, data: { current: version, latest, newer: !!latest && newerVersion(latest, version), url: r.html_url ?? `${PROJECT.repo}/releases` } };
  } catch {
    return { ok: false, error: t("Nu am putut verifica. Calculatorul are acces la internet?") };
  }
}
