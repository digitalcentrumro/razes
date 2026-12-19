import { describe, expect, it } from "vitest";
import { NON_PAGE_CSP, newNonce, pageCsp } from "@/lib/csp";

describe("csp", () => {
  it("makes a fresh 128-bit nonce each time", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(newNonce()).not.toBe(a);
  });

  it("allows only nonce-carrying scripts in production", () => {
    const csp = pageCsp("abc", { dev: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    expect(csp).toContain("frame-ancestors 'none'");
    // Over plain http (a computer or local network) nothing is upgraded; over https everything is.
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(pageCsp("abc", { dev: false, https: true })).toContain("upgrade-insecure-requests");
  });

  it("adds eval and websockets only in development", () => {
    const csp = pageCsp("abc", { dev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self' ws:");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("lets nothing run in API answers", () => {
    expect(NON_PAGE_CSP).toContain("default-src 'none'");
  });
});
