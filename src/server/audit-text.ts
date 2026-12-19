import { i18nKey } from "@/i18n/ro";
import type { T } from "@/i18n/translate";

/** The journal's sentences ("a înregistrat o moștenire"), shared by the Jurnal tab and the full export. */
const ACTION: Record<string, string> = {
  import: i18nKey("a înscris membri în registru"),
  inheritance: i18nKey("a înregistrat o moștenire"),
  transfer: i18nKey("a înregistrat un transfer de cote"),
  correction: i18nKey("a corectat o cotă"),
  reverse: i18nKey("a anulat o schimbare din registru"),
  update: i18nKey("a modificat"),
  archive: i18nKey("a arhivat un membru"),
  restore: i18nKey("a scos din arhivă"),
  anonymize: i18nKey("a anonimizat un membru (GDPR)"),
  create: i18nKey("a creat"),
  close: i18nKey("a încheiat adunarea"),
  reopen: i18nKey("a redeschis adunarea"),
  delete: i18nKey("a șters"),
  finalize: i18nKey("a aprobat împărțirea"),
  unfinalize: i18nKey("a readus împărțirea la propunere"),
  invite: i18nKey("a invitat un coleg"),
  admission: i18nKey("a înscris pe tabel"),
  removal: i18nKey("a scos de pe tabel"),
  remove_from_register: i18nKey("a scos membri din registru"),
  sheet_update: i18nKey("a actualizat datele membrilor din Excel"),
  schedule_delete: i18nKey("a cerut ștergerea obștii"),
  cancel_delete: i18nKey("a anulat ștergerea obștii"),
  invite_cancel: i18nKey("a anulat o invitație"),
  team_remove: i18nKey("a scos un coleg din echipă"),
  temp_password: i18nKey("a dat o parolă temporară unui coleg"),
  team_role: i18nKey("a schimbat rolul unui coleg"),
  export: i18nKey("a exportat toate datele"),
};

/** Whole sentences for "did X to Y", so each language can order the words its own way. */
const ACTION_ON: Record<string, string> = {
  "export:xlsx": i18nKey("a exportat un tabel Excel"),
  "update:commoner": i18nKey("a modificat datele unui membru"),
  "update:profile": i18nKey("a modificat datele obștii"),
  "update:assembly": i18nKey("a modificat o adunare"),
  "update:distribution": i18nKey("a modificat o împărțire"),
  "update:organization": i18nKey("a modificat obștea"),
  "create:commoner": i18nKey("a creat datele unui membru"),
  "create:profile": i18nKey("a creat datele obștii"),
  "create:assembly": i18nKey("a creat o adunare"),
  "create:distribution": i18nKey("a creat o împărțire"),
  "create:organization": i18nKey("a creat obștea"),
  "delete:commoner": i18nKey("a șters datele unui membru"),
  "delete:assembly": i18nKey("a șters o adunare"),
  "delete:distribution": i18nKey("a șters o împărțire"),
  "delete:organization": i18nKey("a șters obștea"),
  "create:mandate": i18nKey("a adăugat un mandat în conducere"),
  "update:mandate": i18nKey("a modificat un mandat din conducere"),
  "delete:mandate": i18nKey("a șters un mandat din conducere"),
  "end:mandate": i18nKey("a încheiat un mandat din conducere"),
  "resume:mandate": i18nKey("a anulat încheierea unui mandat"),
  "follow:decision": i18nKey("a actualizat stadiul unei hotărâri"),
  "upload:document": i18nKey("a încărcat un document în arhivă"),
  "update:document": i18nKey("a modificat detaliile unui document"),
  "delete:document": i18nKey("a șters un document din arhivă"),
};

/** One journal line as a sentence in the reader's language. */
export function auditSentence(t: T, action: string, entity: string, data: unknown) {
  if (action === "assisted_import") {
    const d = (data ?? {}) as { count?: number; requestedBy?: string };
    return t("a importat {n} membri la cererea lui {name}", { n: d.count ?? 0, name: d.requestedBy ?? "—" });
  }
  // Done by the platform team at the owner's request (a deletion asked for by email).
  if ((data as { by?: string } | null)?.by === "platform") {
    if (action === "schedule_delete") return t("echipa Răzeș a programat ștergerea, la cererea proprietarului");
    if (action === "cancel_delete") return t("echipa Răzeș a anulat ștergerea obștii");
  }
  const key = ACTION_ON[`${action}:${entity}`] ?? ACTION[action];
  return key ? t(key) : action;
}
