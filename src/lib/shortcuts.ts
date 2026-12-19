import { i18nKey } from "@/i18n/ro";

export type Shortcut = { keys: string[]; label: string; href?: string; group: string };

export const SHORTCUTS: Shortcut[] = [
  { keys: ["g", "p"], label: i18nKey("Panou"), href: "/app", group: i18nKey("Navigare") },
  { keys: ["g", "m"], label: i18nKey("Membri și cote"), href: "/app/membri", group: i18nKey("Navigare") },
  { keys: ["g", "u"], label: i18nKey("Schimbări în registru"), href: "/app/mutatii", group: i18nKey("Navigare") },
  { keys: ["g", "a"], label: i18nKey("Adunări generale"), href: "/app/adunari", group: i18nKey("Navigare") },
  { keys: ["g", "c"], label: i18nKey("Conducere"), href: "/app/conducere", group: i18nKey("Navigare") },
  { keys: ["g", "t"], label: i18nKey("Tabel anual (obști egalitare)"), href: "/app/tabel-anual", group: i18nKey("Navigare") },
  { keys: ["g", "i"], label: i18nKey("Împărțiri"), href: "/app/impartiri", group: i18nKey("Navigare") },
  { keys: ["g", "d"], label: i18nKey("Documente"), href: "/app/documente", group: i18nKey("Navigare") },
  { keys: ["g", "r"], label: i18nKey("Rapoarte"), href: "/app/rapoarte", group: i18nKey("Navigare") },
  { keys: ["g", "s"], label: i18nKey("Setări"), href: "/app/setari", group: i18nKey("Navigare") },
  { keys: ["c"], label: i18nKey("Creează pe pagina curentă (membru, schimbare, adunare, împărțire)"), group: i18nKey("Acțiuni") },
  { keys: ["/"], label: i18nKey("Caută în tabel"), group: i18nKey("Acțiuni") },
  { keys: ["Ctrl", "K"], label: i18nKey("Paleta de comenzi"), group: i18nKey("General") },
  { keys: ["?"], label: i18nKey("Lista de scurtături"), group: i18nKey("General") },
  { keys: ["Esc"], label: i18nKey("Închide fereastra"), group: i18nKey("General") },
];

export function createHrefFor(pathname: string) {
  if (pathname.startsWith("/app/membri") || pathname.startsWith("/app/tabel-anual")) return "/app/membri?adauga=1";
  if (pathname.startsWith("/app/adunari")) return "/app/adunari?nou=1";
  if (pathname.startsWith("/app/impartiri")) return "/app/impartiri?nou=1";
  return "/app/mutatii/nou";
}
