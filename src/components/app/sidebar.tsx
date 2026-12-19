"use client";
import {
  ArrowSquareOutIcon,
  CalendarCheckIcon,
  CaretUpDownIcon,
  ChartBarIcon,
  ChatCircleTextIcon,
  CheckIcon,
  FilesIcon,
  GaugeIcon,
  GearSixIcon,
  GlobeHemisphereEastIcon,
  IdentificationBadgeIcon,
  ListChecksIcon,
  PackageIcon,
  PlusIcon,
  ScrollIcon,
  SignOutIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocale, useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { authClient } from "@/lib/auth-client";
import { PROJECT } from "@/lib/brand";
import { isDemoEmail } from "@/lib/demo-email";
import { fmtDateLong } from "@/lib/format";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { switchOrgAction } from "@/server/actions/account";

const NAV = [
  { href: "/app", label: i18nKey("Panou"), icon: GaugeIcon, exact: true },
  { href: "/app/membri", label: i18nKey("Membri și cote"), icon: UsersThreeIcon },
  { href: "/app/mutatii", label: i18nKey("Schimbări în registru"), icon: ScrollIcon },
  { href: "/app/adunari", label: i18nKey("Adunări generale"), icon: CalendarCheckIcon },
  { href: "/app/conducere", label: i18nKey("Conducere"), icon: IdentificationBadgeIcon },
  { href: "/app/impartiri", label: i18nKey("Împărțiri"), icon: PackageIcon },
  { href: "/app/documente", label: i18nKey("Documente"), icon: FilesIcon },
  { href: "/app/rapoarte", label: i18nKey("Rapoarte"), icon: ChartBarIcon },
];

/** Egalitarian commons: the register is the owners' table, plus the yearly update page. */
const NAV_EGAL = [
  NAV[0],
  { href: "/app/membri", label: i18nKey("Tabelul proprietarilor"), icon: UsersThreeIcon },
  { href: "/app/tabel-anual", label: i18nKey("Tabel anual"), icon: ListChecksIcon },
  ...NAV.slice(2),
];

export function Sidebar({
  orgs,
  activeOrgId,
  user,
  registerMode = "shares",
  deleting = false,
}: {
  orgs: { id: string; name: string; title?: string | null; deletionAt?: string | null }[];
  activeOrgId: string;
  user: { name: string; email: string; identity?: string | null };
  registerMode?: string;
  /** The open commons waits to be purged: its pages show the restore notice, so their links are left out. */
  deleting?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const active = orgs.find((o) => o.id === activeOrgId);

  async function switchTo(id: string) {
    const r = await switchOrgAction(id);
    if (!r.ok) return showError(r.error);
    router.push("/app");
    router.refresh();
  }

  return (
    <aside className="sticky top-0 flex h-dvh w-[17.5rem] mobile:hidden shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-sidebar-border bg-sidebar">
      <Link href="/app" className="flex min-h-16 w-fit items-center px-5" aria-label={t("Panou")}>
        <Logo />
      </Link>
      <div className="px-3 pb-4">
        <DropdownMenu>
          <DropdownMenuTrigger className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/40">
            <span className="min-w-0 flex-1">
              <span className="block wrap-anywhere text-base font-semibold leading-tight">{active?.name ?? t("Obște")}</span>
              {deleting && <span className="block text-xs font-medium text-warning">{t("În curs de ștergere")}</span>}
            </span>
            <CaretUpDownIcon className="size-4 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[21rem]">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t("Obștile tale")}</DropdownMenuLabel>
              {orgs.map((o) => (
                <DropdownMenuItem key={o.id} onClick={() => o.id !== activeOrgId && switchTo(o.id)}>
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {o.name}
                    {o.title && <span className="block text-xs text-muted-foreground">{o.title}</span>}
                    {o.deletionAt && (
                      <span className="block text-xs font-medium text-warning">
                        {t("În curs de ștergere · până pe {date}", { date: fmtDateLong(o.deletionAt, locale) })}
                      </span>
                    )}
                  </span>
                  {o.id === activeOrgId && <CheckIcon className="size-4 text-brand" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/app/start")}>
              <PlusIcon className="size-4" /> {t("Adaugă o obște")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label={t("Navigare principală")}>
        {(deleting ? [NAV[0]] : registerMode === "egalitarian" ? NAV_EGAL : NAV).map((n) => {
          const on = n.exact ? pathname === n.href : pathname.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-md px-3 py-2 text-base font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
                on && "bg-brand-soft font-semibold text-brand hover:bg-brand-soft hover:text-brand",
              )}
            >
              <n.icon className={cn("size-5 shrink-0", on ? "text-brand" : "text-muted-foreground")} weight={on ? "fill" : "regular"} />
              {t(n.label)}
            </Link>
          );
        })}
      </nav>
      <div className="mt-5 space-y-0.5 border-t border-sidebar-border px-2.5 py-2.5">
        <a
          href={PROJECT.site}
          target="_blank"
          rel="noopener"
          className="flex min-h-10 py-1.5 items-center gap-2.5 rounded-md px-2 text-base text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
        >
          <GlobeHemisphereEastIcon className="size-5 shrink-0" />
          <span className="flex-1">
            {t("Site")} <span className="text-muted-foreground">→ razes.ro</span>
          </span>
          <ArrowSquareOutIcon className="size-3.5" aria-label={t("se deschide într-o filă nouă")} />
        </a>
        <div className="!my-2 border-t border-sidebar-border" />
        <Link
          href="/app/setari"
          aria-current={pathname.startsWith("/app/setari") ? "page" : undefined}
          className={cn(
            "flex min-h-10 py-1.5 items-center gap-2.5 rounded-md px-2 text-base text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
            pathname.startsWith("/app/setari") && "bg-brand-soft font-semibold text-brand",
          )}
        >
          <GearSixIcon className="size-5 shrink-0" /> {t("Setări")}
        </Link>
        <Link
          href="/app/ajutor"
          aria-current={pathname.startsWith("/app/ajutor") ? "page" : undefined}
          className={cn(
            "flex min-h-10 py-1.5 items-center gap-2.5 rounded-md px-2 text-base text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
            pathname.startsWith("/app/ajutor") && "bg-brand-soft font-semibold text-brand",
          )}
        >
          <ChatCircleTextIcon className="size-5 shrink-0" /> {t("Ajutor")}
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger className="mt-1 flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left outline-none hover:bg-sidebar-accent">
            <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">
              {user.name
                .split(" ")
                .map((p) => p[0])
                .slice(0, 2)
                .join("")}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block wrap-anywhere text-base font-medium leading-tight">{user.name}</span>
              <span className="block wrap-anywhere text-xs text-muted-foreground">
                {user.identity ?? (isDemoEmail(user.email) ? t("Cont demo") : user.email)}
              </span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-[21rem]">
            <DropdownMenuItem onClick={() => router.push("/app/setari?tab=cont")}>
              <GearSixIcon className="size-4" /> {t("Contul meu")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={async () => {
                await authClient.signOut();
                router.push("/autentificare");
                router.refresh();
              }}
            >
              <SignOutIcon className="size-4" /> {t("Deconectare")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}
