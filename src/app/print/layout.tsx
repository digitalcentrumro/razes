import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FitDocumentsToScreen } from "@/components/print/fit-to-screen";
import { getT } from "@/i18n/server";
import { deletionScheduledAt, getSession } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Document de tipărit"), robots: { index: false } };
}

/** Documents of a commons scheduled for deletion are no longer printable (same rule as the app and the exports). */
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  const orgId = s?.session.activeOrganizationId;
  if (orgId && (await deletionScheduledAt(orgId))) notFound();
  return (
    <div className="document-preview min-h-screen bg-sidebar print:bg-white">
      {children}
      <FitDocumentsToScreen />
    </div>
  );
}
