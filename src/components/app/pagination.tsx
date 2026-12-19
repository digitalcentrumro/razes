"use client";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { useLocale, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Client-side paging over an already loaded list. Jumps back to page 1 whenever `resetKey` changes (search, filter, sort). */
export function usePaged<T>(items: T[], pageSize: number, resetKey?: unknown) {
  const [page, setPage] = useState(1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on filter/search/sort changes only
  useEffect(() => setPage(1), [resetKey]);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages);
  const slice = useMemo(() => items.slice((current - 1) * pageSize, current * pageSize), [items, current, pageSize]);
  return { page: current, setPage, slice, offset: (current - 1) * pageSize, pages };
}

/** 1 … 4 5 [6] 7 8 … 20 */
function pageList(page: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  if (page <= 3) for (const p of [2, 3, 4]) set.add(p);
  if (page >= pages - 2) for (const p of [pages - 3, pages - 2, pages - 1]) set.add(p);
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

/**
 * "Afișez 51–100 din 186" with large previous / page / next buttons. Renders nothing when everything fits on one page.
 * Scrolls `scrollTo` (or the top of the list) into view after a page change, so the reader starts at the first row.
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  className,
  scrollTo,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  className?: string;
  scrollTo?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const nf = (n: number) => n.toLocaleString(locale === "hu" ? "hu-HU" : "ro-RO");
  const go = (p: number) => {
    onPage(p);
    // The list may exist twice (desktop table, phone list): scroll to the one that is shown.
    if (scrollTo)
      [...document.querySelectorAll<HTMLElement>(scrollTo)].find((el) => el.offsetParent !== null)?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const btn =
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md border border-border px-2.5 text-base font-medium tabular transition-colors";
  return (
    <nav className={cn("flex flex-wrap items-center justify-between gap-4 py-3 mobile:gap-2", className)} aria-label={t("Paginare")}>
      <p className="text-base text-muted-foreground tabular">
        {t("Afișez {from}–{to} din {total}", { from: nf((page - 1) * pageSize + 1), to: nf(Math.min(page * pageSize, total)), total: nf(total) })}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={cn(btn, "hover:bg-accent disabled:opacity-40")} disabled={page === 1} onClick={() => go(page - 1)}>
          <CaretLeftIcon className="size-4" /> <span className="mobile:sr-only">{t("Înapoi")}</span>
        </button>
        {pageList(page, pages).map((p, i) =>
          p === "gap" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity
            <span key={`gap-${i}`} className="px-1 text-muted-foreground mobile:hidden">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-current={p === page ? "page" : undefined}
              aria-label={t("Pagina {n}", { n: p })}
              className={cn(btn, p === page ? "border-brand bg-brand text-background" : "hover:bg-accent mobile:hidden")}
              onClick={() => go(p)}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className={cn(btn, "hover:bg-accent disabled:opacity-40")} disabled={page === pages} onClick={() => go(page + 1)}>
          <span className="mobile:sr-only">{t("Înainte")}</span> <CaretRightIcon className="size-4" />
        </button>
      </div>
    </nav>
  );
}
