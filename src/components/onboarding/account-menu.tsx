"use client";
import { CaretDownIcon, SignOutIcon, UserCircleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth-client";

/**
 * The signed-in email in the header of the setup pages, opening the account and sign-out: someone without a commons
 * (or who has not finished adding one) is never shut in.
 */
export function AccountMenu({ email }: { email: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-10 max-w-[24rem] items-center gap-2 rounded-md px-3 text-base text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 mobile:max-w-[11rem]">
        <UserCircleIcon className="size-5 shrink-0" />
        <span className="truncate">{email}</span>
        <CaretDownIcon aria-hidden className="size-3.5 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[16rem]">
        <DropdownMenuItem onClick={() => router.push("/app/cont")}>
          <UserCircleIcon className="size-4" /> {t("Contul meu")}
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
  );
}
