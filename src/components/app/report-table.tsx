"use client";
import { Pagination, usePaged } from "@/components/app/pagination";

/** On screen, every report table shows this many rows a page; the Excel export always has every row. */
const PAGE_SIZE = 25;

/** A report table, paged on the client, 25 rows at a time. `id` names the table so a page change scrolls back to its first row. */
export function ReportTable({
  id,
  head,
  rows,
  right = [],
  mobileHide = [],
  empty,
}: {
  id: string;
  head: string[];
  rows: React.ReactNode[][];
  right?: number[];
  /** Columns left out on a phone (the page shows their content another way, e.g. under the name). */
  mobileHide?: number[];
  empty: string;
}) {
  const { page, setPage, slice, offset } = usePaged(rows, PAGE_SIZE);
  if (!rows.length) return <p className="rounded-lg border border-dashed border-input px-5 py-6 text-center text-base text-muted-foreground">{empty}</p>;
  const align = (i: number) => `${right.includes(i) ? "text-right tabular" : ""} ${mobileHide.includes(i) ? "mobile:hidden" : ""}`;
  return (
    <div>
      <div id={id} className="scroll-mt-20 overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-base">
          <thead className="bg-secondary/50 text-left text-xs text-muted-foreground">
            <tr>
              {head.map((h, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed columns
                <th key={i} className={`px-4 py-2 font-medium ${align(i)}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((r, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: report rows have no stable id in every report
              <tr key={offset + i} className="border-t border-border">
                {r.map((c, j) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed columns
                  <td key={j} className={`px-4 py-2 ${align(j)}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} scrollTo={`#${id}`} />
    </div>
  );
}
