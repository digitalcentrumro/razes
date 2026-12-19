import type { Metadata } from "next";

/** Everything under /app is private: never indexed, links not followed. */
export const metadata: Metadata = { robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } } };

export default function AppRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
