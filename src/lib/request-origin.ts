/**
 * The origins a request was sent to, as the browser sees them: its Host header and, behind a proxy, X-Forwarded-Host,
 * each with http and https. Used when Răzeș has no fixed address (BETTER_AUTH_URL), so sign-in works on localhost, the
 * local network or a name, while a page of another site (whose Origin differs) is still refused. A browser cannot set
 * either header on a request from another site.
 */
export function requestOrigins(request: Request | undefined): string[] {
  if (!request) return [];
  const hosts = [request.headers.get("host"), ...(request.headers.get("x-forwarded-host") ?? "").split(",")]
    .map((h) => h?.trim().toLowerCase())
    .filter((h): h is string => !!h && /^[a-z0-9.:[\]-]+$/.test(h));
  return [...new Set(hosts)].flatMap((h) => [`http://${h}`, `https://${h}`]);
}
