"use client";
import {
  ArrowSquareOutIcon,
  CalendarCheckIcon,
  CaretRightIcon,
  ChartBarIcon,
  ChatCircleTextIcon,
  CheckIcon,
  DotsThreeOutlineIcon,
  FilesIcon,
  GaugeIcon,
  GearSixIcon,
  GlobeHemisphereEastIcon,
  IdentificationBadgeIcon,
  ListChecksIcon,
  MagnifyingGlassIcon,
  PackageIcon,
  PlusIcon,
  ScrollIcon,
  SignOutIcon,
  UserCircleIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useLocale, useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { authClient } from "@/lib/auth-client";
import { PROJECT } from "@/lib/brand";
import { isDemoEmail } from "@/lib/demo-email";
import { fmtDateLong } from "@/lib/format";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { switchOrgAction } from "@/server/actions/account";
import { useCommandCenter } from "./command-center";
import { DisplaySettingsPanel } from "./display-settings";

type Props = {
  orgs: { id: string; name: string; deletionAt?: string | null }[];
  activeOrgId: string;
  user: { name: string; email: string };
  registerMode?: string;
  /** The open commons waits to be purged: its pages show the restore notice, so their links are left out. */
  deleting?: boolean;
};

/** The four places people go to on the road, plus "More". Shown only below 1024px. */
const TABS = [
  { href: "/app", label: i18nKey("Panou"), icon: GaugeIcon, exact: true },
  { href: "/app/membri", label: i18nKey("Membri"), icon: UsersThreeIcon },
  { href: "/app/adunari", label: i18nKey("Adunări"), icon: CalendarCheckIcon },
  { href: "/app/impartiri", label: i18nKey("Împărțiri"), icon: PackageIcon },
];

function useActive() {
  const pathname = usePathname();
  return (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
}

/**
 * Phone and tablet frame of the app: a slim bar on top (commons name, search) and a tab bar at the bottom, within
 * thumb reach. The desktop sidebar and top bar are hidden below 1024px; these are hidden from 1024px up.
 */
export function MobileTopbar({ orgs, activeOrgId }: Pick<Props, "orgs" | "activeOrgId">) {
  const t = useT();
  const { openPalette } = useCommandCenter();
  const active = orgs.find((o) => o.id === activeOrgId);
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/95 pr-2 pl-4 pt-[env(safe-area-inset-top)] backdrop-blur-sm desk:hidden">
      <Link href="/app" className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch" aria-label={t("Panou")}>
        <LogoMark className="size-7 shrink-0" />
        <span className="truncate font-heading text-[1.0625rem] font-semibold tracking-[-0.01em]">{active?.name ?? "Răzeș"}</span>
      </Link>
      <button
        type="button"
        onClick={openPalette}
        aria-label={t("Caută un membru sau o comandă…")}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-foreground active:bg-accent"
      >
        <MagnifyingGlassIcon className="size-[1.375rem]" />
      </button>
    </header>
  );
}

export function MobileTabbar(props: Props) {
  const t = useT();
  const isActive = useActive();
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  // Close the menu once the page it opened has loaded.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on navigation only
  useEffect(() => setMore(false), [pathname]);
  const tabs = props.deleting ? TABS.slice(0, 1) : TABS;
  const inTabs = tabs.some((tab) => isActive(tab.href, tab.exact));
  return (
    <>
      <nav
        aria-label={t("Navigare principală")}
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm desk:hidden"
      >
        <ul className={cn("mx-auto grid h-16 max-w-xl", props.deleting ? "grid-cols-2" : "grid-cols-5")}>
          {tabs.map((tab) => {
            const on = isActive(tab.href, tab.exact);
            return (
              <li key={tab.href} className="min-w-0">
                <Link
                  href={tab.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex h-full flex-col items-center justify-center gap-1 px-0.5 text-[0.75rem] leading-none font-medium text-muted-foreground",
                    on && "font-semibold text-brand",
                  )}
                >
                  <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", on && "bg-brand-soft")}>
                    <tab.icon className="size-[1.375rem]" weight={on ? "fill" : "regular"} />
                  </span>
                  <span className="max-w-full truncate">{t(tab.label)}</span>
                </Link>
              </li>
            );
          })}
          <li className="min-w-0">
            <button
              type="button"
              onClick={() => setMore(true)}
              aria-expanded={more}
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-1 px-0.5 text-[0.75rem] leading-none font-medium text-muted-foreground",
                !inTabs && "font-semibold text-brand",
              )}
            >
              <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", !inTabs && "bg-brand-soft")}>
                <DotsThreeOutlineIcon className="size-[1.375rem]" weight={inTabs ? "regular" : "fill"} />
              </span>
              <span className="max-w-full truncate">{t("Mai mult")}</span>
            </button>
          </li>
        </ul>
      </nav>
      <MoreSheet {...props} open={more} onOpenChange={setMore} />
    </>
  );
}

function MoreSheet({ open, onOpenChange, orgs, activeOrgId, user, registerMode, deleting }: Props & { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const isActive = useActive();
  const egal = registerMode === "egalitarian";
  const active = orgs.find((o) => o.id === activeOrgId);

  async function switchTo(id: string) {
    const r = await switchOrgAction(id);
    if (!r.ok) return showError(r.error);
    onOpenChange(false);
    router.push("/app");
    router.refresh();
  }

  const links = [
    ...(deleting
      ? []
      : [
          ...(egal ? [{ href: "/app/tabel-anual", label: i18nKey("Tabel anual"), icon: ListChecksIcon }] : []),
          { href: "/app/mutatii", label: i18nKey("Schimbări în registru"), icon: ScrollIcon },
          { href: "/app/conducere", label: i18nKey("Conducere"), icon: IdentificationBadgeIcon },
          { href: "/app/documente", label: i18nKey("Documente"), icon: FilesIcon },
          { href: "/app/rapoarte", label: i18nKey("Rapoarte"), icon: ChartBarIcon },
        ]),
    { href: "/app/setari", label: i18nKey("Setări"), icon: GearSixIcon },
    { href: "/app/setari?tab=cont", label: i18nKey("Contul meu"), icon: UserCircleIcon },
    { href: "/app/ajutor", label: i18nKey("Ajutor"), icon: ChatCircleTextIcon },
  ];
  const row = "flex min-h-13 w-full items-center gap-3.5 px-4 py-2.5 text-left text-base font-medium active:bg-accent";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[calc(100dvh-1rem)] gap-0 overflow-y-auto overscroll-contain rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))] desk:hidden"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border" aria-hidden />
        <div className="px-4 pt-3 pb-2">
          <SheetTitle className="text-section font-semibold">{t("Mai mult")}</SheetTitle>
          <p className="mt-0.5 text-muted-foreground">
            {active?.name}
            {deleting && ` · ${t("În curs de ștergere")}`}
          </p>
        </div>

        <ul className="divide-y divide-border border-y border-border">
          {links.map((l) => {
            const on = l.href.includes("?") ? false : isActive(l.href);
            return (
              <li key={l.href}>
                <Link href={l.href} onClick={() => onOpenChange(false)} aria-current={on ? "page" : undefined} className={cn(row, on && "text-brand")}>
                  <l.icon className={cn("size-[1.375rem] shrink-0", on ? "text-brand" : "text-muted-foreground")} weight={on ? "fill" : "regular"} />
                  <span className="flex-1">{t(l.label)}</span>
                  <CaretRightIcon className="size-4 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
          <li>
            <a href={PROJECT.site} target="_blank" rel="noopener" className={row}>
              <GlobeHemisphereEastIcon className="size-[1.375rem] shrink-0 text-muted-foreground" />
              <span className="flex-1">
                {t("Site")} <span className="font-normal text-muted-foreground">razes.ro</span>
              </span>
              <ArrowSquareOutIcon className="size-4 text-muted-foreground" aria-label={t("se deschide într-o filă nouă")} />
            </a>
          </li>
        </ul>

        <section className="px-4 pt-5" aria-labelledby="mobile-orgs">
          <h2 id="mobile-orgs" className="mb-2 font-sans text-base font-semibold tracking-normal text-muted-foreground">
            {t("Obștile tale")}
          </h2>
          <ul className="overflow-hidden rounded-lg border border-border">
            {orgs.map((o) => (
              <li key={o.id} className="border-b border-border last:border-0">
                <button
                  type="button"
                  onClick={() => o.id !== activeOrgId && switchTo(o.id)}
                  aria-current={o.id === activeOrgId ? "true" : undefined}
                  className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left text-base active:bg-accent"
                >
                  <span className={cn("min-w-0 flex-1 wrap-anywhere", o.id === activeOrgId && "font-semibold")}>
                    {o.name}
                    {o.deletionAt && (
                      <span className="block text-xs font-medium text-warning">
                        {t("În curs de ștergere · până pe {date}", { date: fmtDateLong(o.deletionAt, locale) })}
                      </span>
                    )}
                  </span>
                  {o.id === activeOrgId && <CheckIcon className="size-5 shrink-0 text-brand" />}
                </button>
              </li>
            ))}
            <li>
              <Link
                href="/app/start"
                onClick={() => onOpenChange(false)}
                className="flex min-h-12 items-center gap-3 px-3.5 py-2 text-base font-medium text-brand active:bg-accent"
              >
                <PlusIcon className="size-5" /> {t("Adaugă o obște")}
              </Link>
            </li>
          </ul>
        </section>

        <section className="space-y-4 px-4 pt-5 text-base">
          <DisplaySettingsPanel />
        </section>

        <div className="mt-5 flex items-center gap-3 border-t border-border px-4 pt-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-base font-semibold text-brand">
            {user.name
              .split(" ")
              .map((p) => p[0])
              .slice(0, 2)
              .join("")}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{isDemoEmail(user.email) ? t("Cont demo") : user.email}</span>
          </span>
          <button
            type="button"
            onClick={async () => {
              await authClient.signOut();
              router.push("/autentificare");
              router.refresh();
            }}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-border px-3 text-base font-medium active:bg-accent"
          >
            <SignOutIcon className="size-5" /> {t("Deconectare")}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
