/**
 * Content Security Policy for HTML pages, built per request by src/proxy.ts.
 *
 * Scripts run only when they carry this request's nonce (Next.js puts it on its own scripts, read from the request's
 * CSP header) or are loaded by one that does ('strict-dynamic'). An injected <script> or inline handler never runs.
 * Styles keep 'unsafe-inline': React style attributes and the UI libraries need it, and a nonce cannot cover attributes.
 * JSON-LD blocks (type="application/ld+json") are data, not scripts, so they need no nonce.
 */

/** A fresh, unguessable nonce (128 bits, base64). One per request. */
export function newNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export function pageCsp(nonce: string, opts: { dev: boolean; https?: boolean }) {
  return [
    "default-src 'self'",
    // React needs eval in development only (server error stacks in the browser).
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${opts.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${opts.dev ? " ws:" : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
    // Only over https: a computer or local network without a certificate serves everything over http.
    ...(opts.https && !opts.dev ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** For everything that is not an HTML page (API answers, downloads): nothing may run or be framed. */
export const NON_PAGE_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
