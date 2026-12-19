/** Identity marker so `pnpm i18n:check` sees label keys; render them through t(). */
export const i18nKey = (s: string) => s;

export const statusLabel: Record<string, string> = {
  active: i18nKey("Activ"),
  deceased: i18nKey("Decedat"),
  succession: i18nKey("Succesiune în curs"),
  suspended: i18nKey("Suspendat"),
  minor: i18nKey("Minor, intră la 18 ani"),
  exited: i18nKey("Ieșit de pe tabel"),
};
export const mutationKindLabel: Record<string, string> = {
  import: i18nKey("Import"),
  initial: i18nKey("Înscriere"),
  inheritance: i18nKey("Moștenire"),
  transfer: i18nKey("Transfer"),
  correction: i18nKey("Corecție"),
  reversal: i18nKey("Anulare"),
  admission: i18nKey("Intrare pe tabel"),
  removal: i18nKey("Ieșire de pe tabel"),
};
export const majorityLabel: Record<string, string> = {
  simple: i18nKey("Majoritate simplă"),
  absolute: i18nKey("Majoritate absolută"),
  two_thirds: i18nKey("Două treimi"),
};
/** Statute quorum thresholds that are words rather than percentages (see thresholdMet in lib/domain/assembly). */
export const quorumWords: Record<number, string> = {
  51: i18nKey("50 % + 1 (majoritatea)"),
  67: i18nKey("două treimi (67 %)"),
  33: i18nKey("o treime (33 %)"),
};
export const mandateRoleLabel: Record<string, string> = {
  president: i18nKey("Președinte"),
  vice_president: i18nKey("Vicepreședinte"),
  council: i18nKey("Membru în consiliul de administrație"),
  auditor: i18nKey("Cenzor"),
  secretary: i18nKey("Secretar"),
  other: i18nKey("Altă funcție"),
};
/** A mandate's function as shown: its own title for "other" ("Casier"), else the translated role. */
export function mandateRoleText(t: (k: string) => string, m: { role: string; roleTitle: string | null }) {
  return m.role === "other" && m.roleTitle ? m.roleTitle : t(mandateRoleLabel[m.role] ?? m.role);
}
export const followStatusLabel: Record<string, string> = {
  todo: i18nKey("De făcut"),
  in_progress: i18nKey("În lucru"),
  done: i18nKey("Îndeplinită"),
};
export const assemblyStatusLabel: Record<string, string> = {
  draft: i18nKey("Pregătire"),
  open: i18nKey("În desfășurare"),
  closed: i18nKey("Încheiată"),
};
export const kindLabel: Record<string, string> = {
  composesorat: i18nKey("Composesorat"),
  obste: i18nKey("Obște de moșneni / răzeși"),
  urbarial: i18nKey("Asociație urbarială"),
  pasune: i18nKey("Asociație de pășune"),
  alta: i18nKey("Altă formă asociativă"),
};
export const registerModeLabel: Record<string, string> = {
  shares: i18nKey("Pe cote: fiecare membru are cota lui"),
  egalitarian: i18nKey("Egalitar: fiecare membru are un drept egal"),
};
export const removalReasonLabel: Record<string, string> = {
  death: i18nKey("Deces"),
  renounce: i18nKey("Renunțare"),
  other: i18nKey("Alt motiv"),
};
export const choiceLabel: Record<string, string> = { for: i18nKey("Pentru"), against: i18nKey("Împotrivă"), abstain: i18nKey("Abținere") };
