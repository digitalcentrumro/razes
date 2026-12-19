import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { isLocale, LOCALE_COOKIE } from "@/i18n/config";
import { CLIENT_IP_HEADER, clientIp } from "@/lib/client-ip";
import { NON_PAGE_CSP, newNonce, pageCsp } from "@/lib/csp";

const PROTECTED = ["/app", "/print"];
const CSP = "Content-Security-Policy";

/**
 * 1. Content Security Policy on every response: pages get a fresh nonce (Next.js reads it from the request's CSP header
 *    and puts it on its scripts, see lib/csp), API answers get a policy that allows nothing.
 * 2. `?lang=ro|hu` on any page (e.g. a razes.hu → razes.ro/?lang=hu redirect) stores the language in the
 *    cookie and drops the parameter. Print pages keep it: there it picks the document language only.
 * 3. Optimistic sign-in redirect for app pages; real checks happen in every page, layout and action.
 */
export function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  if (isApi) {
    const headers = new Headers(req.headers);
    // Better Auth (sign-in, 2FA, reset limits) reads the visitor's IP from this header, computed here and never taken from
    // the caller (see lib/client-ip).
    headers.set(CLIENT_IP_HEADER, clientIp(req.headers, process.env.NODE_ENV === "production"));
    const res = NextResponse.next({ request: { headers } });
    res.headers.set(CSP, NON_PAGE_CSP);
    return res;
  }
  const lang = searchParams.get("lang");
  if (isLocale(lang) && !pathname.startsWith("/print")) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("lang");
    const res = NextResponse.redirect(url);
    res.cookies.set(LOCALE_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return res;
  }
  // The public read-only demo has no sign-in page: every visitor enters through /demo.
  if (process.env.DEMO_READONLY === "true" && ["/autentificare", "/inregistrare", "/configurare", "/parola-uitata"].some((p) => pathname.startsWith(p)))
    return NextResponse.redirect(new URL("/demo", req.url));
  if (!getSessionCookie(req) && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (process.env.DEMO_READONLY === "true") {
      const url = new URL("/demo", req.url);
      url.searchParams.set("next", pathname + req.nextUrl.search);
      return NextResponse.redirect(url);
    }
    const url = new URL("/autentificare", req.url);
    // The query goes along, so the page opens as sent after signing in.
    url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  const https = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  const csp = pageCsp(newNonce(), { dev: process.env.NODE_ENV !== "production", https });
  const headers = new Headers(req.headers);
  headers.set(CSP, csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set(CSP, csp);
  return res;
}

// Everything except the build's static files: those are served before the proxy and carry no page to protect.
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
