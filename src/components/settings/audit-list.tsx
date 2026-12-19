"use client";
import { Pagination, usePaged } from "@/components/app/pagination";

export type AuditLine = { id: string; when: string; actor: string; text: string };

const PAGE_SIZE = 25;

/** Client-side paging over the already formatted log lines (the server loads the latest 300). */
export function AuditList({ lines }: { lines: AuditLine[] }) {
  const { page, setPage, slice } = usePaged(lines, PAGE_SIZE);
  return (
    <div>
      <ol id="jurnal-lista" className="scroll-mt-20 divide-y divide-border rounded-lg border border-border text-base">
        {slice.map((r) => (
          <li key={r.id} className="grid @min-[48rem]/settings:grid-cols-[12rem_13rem_1fr] gap-x-4 gap-y-1 px-4 py-3 wrap-anywhere">
            <span className="tabular text-muted-foreground">{r.when}</span>
            <span className="font-semibold">{r.actor}</span>
            <span>{r.text}</span>
          </li>
        ))}
      </ol>
      <Pagination page={page} pageSize={PAGE_SIZE} total={lines.length} onPage={setPage} scrollTo="#jurnal-lista" />
    </div>
  );
}
